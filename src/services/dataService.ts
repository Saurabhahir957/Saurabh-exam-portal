import { rankConsentingStudents, rankingCatalog, type ClassRank, type RankingCatalogEntry, type RankingFilters } from '@/utils/classLeaderboard';
import { standardOf } from '@/utils/standards';
import { getEnvConfig } from '@/config/env';
import { getSupabaseClient } from '@/services/supabaseClient';
import { clampMarks, computeLetterGrade, evaluateObjectiveQuestion, isObjectiveQuestionKind } from '@/services/evaluationEngine';
import {
  SSC_GEOMETRY_ANSWER_KEYS,
  SSC_GEOMETRY_EXAM,
  SSC_GEOMETRY_QUESTIONS,
} from '@/seeds/ssc-geometry-40m';
import {
  isAdminRole,
  isOwnerRole,
  type AccountStatus,
  type AnswerKey,
  type AppSettings,
  type Attempt,
  type AuditLogEntry,
  type CertificateRecord,
  type ConstructionScene,
  type ConstructionSubmission,
  type EvaluationJob,
  type Exam,
  type ExamResult,
  type ExamStatus,
  type IntegrityEvent,
  type IntegrityEventType,
  type PortalNotification,
  type PortalStats,
  type Profile,
  type Question,
  type RecheckingRequest,
  type StudentResponse,
  type UserRole,
} from '@/types/domain';

export interface AuthSession {
  user: Profile;
}

export type ExamFullscreenState = 'active' | 'inactive' | 'unavailable';
export interface ExamRemovalResult {
  action: 'deleted' | 'archived';
  attempt_count: number;
  certificate_count: number;
}

export interface ExamMonitorResult {
  status: Attempt['status'];
  warning_count: number;
  fullscreen_grace_ms: number | null;
}

export interface JoinExamPayload {
  exam: Exam;
  attempt: Attempt;
  questions: Question[];
  responses: StudentResponse[];
  resumed: boolean;
}

export interface SubmissionSummary {
  attempt: Attempt;
  exam: Exam;
  student?: Profile;
  result?: ExamResult;
  integrityCount: number;
}

export interface IDataService {
  getMode(): 'local' | 'supabase';
  getCurrentSession(): Promise<AuthSession | null>;
  login(email: string, password: string): Promise<AuthSession>;
  registerStudent(input: {
    full_name: string;
    email: string;
    password: string;
    roll_number?: string;
    board_class?: string;
  }): Promise<AuthSession>;
  requestPasswordReset(email: string): Promise<void>;
  logout(): Promise<void>;
  updateOwnProfile(updates: Partial<Pick<Profile, 'full_name' | 'roll_number' | 'board_class' | 'accessibility_accommodations'>>): Promise<Profile>;

  // Exams
  listExams(includeNonPublished?: boolean): Promise<Exam[]>;
  getExamById(examId: string): Promise<Exam | null>;
  createExam(input: Omit<Exam, 'id' | 'created_at' | 'version'>): Promise<Exam>;
  updateExam(examId: string, updates: Partial<Exam>): Promise<Exam>;
  duplicateExam(examId: string): Promise<Exam>;
  setExamStatus(examId: string, status: ExamStatus): Promise<Exam>;
  deleteExam(examId: string): Promise<ExamRemovalResult>;

  // Questions & Answer Keys
  listQuestions(examId: string): Promise<Question[]>;
  listAllQuestions(): Promise<Question[]>;
  getAnswerKeys(examId: string): Promise<AnswerKey[]>;
  upsertQuestion(question: Omit<Question, 'id'> & { id?: string }, answerKey?: Omit<AnswerKey, 'question_id'>): Promise<Question>;
  deleteQuestion(questionId: string): Promise<void>;
  bulkImportQuestions(examId: string, items: Array<Omit<Question, 'id' | 'exam_id'> & { answer?: unknown; reference_solution?: string }>): Promise<Question[]>;

  // Student Exam Engine
  joinExamByCode(examCode: string): Promise<JoinExamPayload>;
  getAttemptSession(attemptId: string): Promise<JoinExamPayload>;
  saveResponse(attemptId: string, questionId: string, patch: Partial<StudentResponse>): Promise<StudentResponse>;
  saveConstruction(attemptId: string, questionId: string, scene: ConstructionScene, previewSvg: string, uploadedImageData?: string): Promise<ConstructionSubmission>;
  getConstruction(attemptId: string, questionId: string): Promise<ConstructionSubmission | null>;
  logIntegrityEvent(attemptId: string, examId: string, eventType: IntegrityEventType, details?: Record<string, unknown>): Promise<number>;
  submitAttempt(attemptId: string, autoSubmitted?: boolean): Promise<ExamResult>;

  monitorExam(attemptId: string, visible: boolean, fullscreen: ExamFullscreenState): Promise<ExamMonitorResult>;

  // Results & History
  getLeaderboardConsent(): Promise<boolean>;
  setLeaderboardConsent(enabled: boolean): Promise<void>;
  listClassLeaderboard(standard: string): Promise<ClassRank[]>;
  listRankingCatalog(standard: string): Promise<RankingCatalogEntry[]>;
  listRankingHistory(filters: RankingFilters): Promise<ClassRank[]>;
  listStudentResults(): Promise<ExamResult[]>;
  listStudentAttempts(): Promise<Array<{ attempt: Attempt; exam: Exam; result?: ExamResult }>>;
  getResultDetail(attemptId: string): Promise<{ result: ExamResult; exam: Exam; questions: Question[]; responses: StudentResponse[]; constructions: ConstructionSubmission[]; integrityEvents: IntegrityEvent[] } | null>;

  // Admin Management
  getPortalStats(): Promise<PortalStats>;
  listStudents(): Promise<Profile[]>;
  updateStudentStatus(studentId: string, status: AccountStatus): Promise<Profile>;
  listAllSubmissions(): Promise<SubmissionSummary[]>;
  listIntegrityEvents(attemptId?: string): Promise<IntegrityEvent[]>;
  saveManualEvaluation(input: {
    attemptId: string;
    questionMarks: Array<{ questionId: string; manualMarks: number; comment: string }>;
    overallFeedback: string;
    publish: boolean;
  }): Promise<ExamResult>;
  publishResult(attemptId: string): Promise<ExamResult>;
  listAuditLogs(): Promise<AuditLogEntry[]>;

  // Certificates & QR Verification
  listCertificates(allForAdmin?: boolean): Promise<CertificateRecord[]>;
  getCertificateByVerificationCode(code: string): Promise<CertificateRecord | null>;
  issueCertificate(attemptId: string, type?: 'achievement' | 'participation'): Promise<CertificateRecord>;
  revokeCertificate(certificateId: string, reason: string): Promise<CertificateRecord>;

  // Notifications
  listNotifications(): Promise<PortalNotification[]>;
  markNotificationRead(notificationId: string): Promise<void>;
  sendNotification(input: { userId?: string; title: string; message: string; category?: string; link?: string }): Promise<void>;

  // Rechecking & Evaluation Queue
  listRecheckingRequests(allForAdmin?: boolean): Promise<RecheckingRequest[]>;
  submitRecheckingRequest(attemptId: string, reason: string, questionId?: string): Promise<RecheckingRequest>;
  reviewRecheckingRequest(requestId: string, status: 'approved' | 'rejected', adminResponse: string): Promise<RecheckingRequest>;
  listEvaluationJobs(): Promise<EvaluationJob[]>;

  // Owner Role & App Settings
  listAllUsers(): Promise<Profile[]>;
  updateUserRoleAndStatus(userId: string, role: UserRole, status: AccountStatus): Promise<Profile>;
  getAppSettings(): Promise<AppSettings>;
  updateAppSettings(updates: Partial<AppSettings>): Promise<AppSettings>;
}

// ==============================================================================
// LOCAL DEVELOPMENT & TESTING ADAPTER (Synthetic Test Data Only)
// ==============================================================================
const LOCAL_STORAGE_KEY = 'saurabh_exam_portal_local_db_v1';
const LOCAL_SESSION_KEY = 'saurabh_exam_portal_local_session_v1';

interface LocalDbState {
  profiles: Profile[];
  credentials: Record<string, string>;
  exams: Exam[];
  questions: Question[];
  answerKeys: AnswerKey[];
  attempts: Attempt[];
  responses: StudentResponse[];
  results: ExamResult[];
  constructions: ConstructionSubmission[];
  integrityEvents: IntegrityEvent[];
  auditLogs: AuditLogEntry[];
  certificates?: CertificateRecord[];
  notifications?: PortalNotification[];
  recheckingRequests?: RecheckingRequest[];
  evaluationJobs?: EvaluationJob[];
  appSettings?: AppSettings;
}

function createInitialLocalDb(): LocalDbState {
  return {
    profiles: [
      {
        id: 'local-student-01',
        email: 'student.demo@saurabh-portal.local',
        full_name: 'Aarav Kulkarni (Synthetic Test Student)',
        roll_number: 'SSC-2027-014',
        board_class: '10th SSC',
        role: 'student',
        status: 'active',
        accessibility_accommodations: { extraTimeMinutes: 0, highContrast: false, largeText: false },
        created_at: '2027-01-01T00:00:00.000Z',
      },
      {
        id: 'local-admin-01',
        email: 'admin.demo@saurabh-portal.local',
        full_name: 'Prof. Saurabh (Local Dev Admin)',
        roll_number: 'FACULTY-01',
        board_class: 'Administration',
        role: 'admin',
        status: 'active',
        accessibility_accommodations: { extraTimeMinutes: 0, highContrast: false, largeText: false },
        created_at: '2027-01-01T00:00:00.000Z',
      },
    ],
    credentials: {
      'student.demo@saurabh-portal.local': 'Student@1234',
      'admin.demo@saurabh-portal.local': 'Admin@1234',
    },
    exams: [SSC_GEOMETRY_EXAM],
    questions: SSC_GEOMETRY_QUESTIONS,
    answerKeys: SSC_GEOMETRY_ANSWER_KEYS,
    attempts: [],
    responses: [],
    results: [],
    constructions: [],
    integrityEvents: [],
    auditLogs: [
      {
        id: 'audit-seed-1',
        actor_id: 'local-admin-01',
        actor_role: 'admin',
        action: 'seed_initial_exam',
        resource_type: 'exam',
        resource_id: SSC_GEOMETRY_EXAM.id,
        metadata: { title: SSC_GEOMETRY_EXAM.title, total_marks: 40 },
        created_at: '2027-01-01T00:00:00.000Z',
      },
    ],
  };
}

function shuffleIds(ids: string[]): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

class LocalDevDataService implements IDataService {
  private readonly examMonitor = new Map<string, {armed: boolean; exited: number | null; seen: number; visible: boolean}>();
  getMode(): 'local' | 'supabase' {
    return 'local';
  }

  private readDb(): LocalDbState {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const initial = createInitialLocalDb();
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    try {
      return JSON.parse(raw) as LocalDbState;
    } catch {
      const initial = createInitialLocalDb();
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
  }

  private writeDb(db: LocalDbState): void {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(db));
  }

  private requireUser(): Profile {
    const userId = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!userId) throw new Error('Authentication required');
    const db = this.readDb();
    const profile = db.profiles.find((p) => p.id === userId);
    if (!profile) throw new Error('Session expired. Please sign in again.');
    if (profile.status === 'suspended') throw new Error('This account has been suspended by an administrator.');
    return profile;
  }

  private requireAdmin(): Profile {
    const user = this.requireUser();
    if (!isAdminRole(user.role)) throw new Error('Forbidden: administrator privileges required.');
    return user;
  }

  private requireOwner(): Profile {
    const user = this.requireUser();
    if (!isOwnerRole(user.role)) throw new Error('Forbidden: Owner Admin privileges required.');
    return user;
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    const userId = localStorage.getItem(LOCAL_SESSION_KEY);
    if (!userId) return null;
    const db = this.readDb();
    const user = db.profiles.find((p) => p.id === userId);
    if (!user) return null;
    return { user };
  }

  async login(email: string, password: string): Promise<AuthSession> {
    const db = this.readDb();
    const normEmail = email.trim().toLowerCase();
    const expected = db.credentials[normEmail];
    if (!expected || expected !== password) {
      throw new Error('Invalid email or password');
    }
    const profile = db.profiles.find((p) => p.email.toLowerCase() === normEmail);
    if (!profile) throw new Error('Profile not found');
    if (profile.status === 'suspended') throw new Error('Account is suspended. Contact administration.');
    localStorage.setItem(LOCAL_SESSION_KEY, profile.id);
    return { user: profile };
  }

  async registerStudent(input: {
    full_name: string;
    email: string;
    password: string;
    roll_number?: string;
    board_class?: string;
  }): Promise<AuthSession> {
    const db = this.readDb();
    const normEmail = input.email.trim().toLowerCase();
    if (db.profiles.some((p) => p.email.toLowerCase() === normEmail)) {
      throw new Error('An account with this email already exists');
    }
    const newProfile: Profile = {
      id: `local-stu-${crypto.randomUUID().slice(0, 8)}`,
      email: normEmail,
      full_name: input.full_name.trim(),
      roll_number: input.roll_number?.trim() || undefined,
      board_class: input.board_class?.trim() || '10th SSC',
      role: 'student',
      status: 'active',
      accessibility_accommodations: { extraTimeMinutes: 0, highContrast: false, largeText: false },
      created_at: new Date().toISOString(),
    };
    db.profiles.push(newProfile);
    db.credentials[normEmail] = input.password;
    this.writeDb(db);
    localStorage.setItem(LOCAL_SESSION_KEY, newProfile.id);
    return { user: newProfile };
  }

  async requestPasswordReset(email: string): Promise<void> {
    if (!email.includes('@')) throw new Error('Valid email required');
  }

  async logout(): Promise<void> {
    localStorage.removeItem(LOCAL_SESSION_KEY);
  }

  async updateOwnProfile(updates: Partial<Pick<Profile, 'full_name' | 'roll_number' | 'board_class' | 'accessibility_accommodations'>>): Promise<Profile> {
    const current = this.requireUser();
    const db = this.readDb();
    const idx = db.profiles.findIndex((p) => p.id === current.id);
    if (idx === -1) throw new Error('Profile not found');
    db.profiles[idx] = {
      ...db.profiles[idx],
      ...updates,
      updated_at: new Date().toISOString(),
    };
    this.writeDb(db);
    return db.profiles[idx];
  }

  async listExams(includeNonPublished = false): Promise<Exam[]> {
    const db = this.readDb();
    if (includeNonPublished) return [...db.exams];
    return db.exams.filter((e) => e.status === 'published' || e.status === 'closed');
  }

  async getExamById(examId: string): Promise<Exam | null> {
    const db = this.readDb();
    return db.exams.find((e) => e.id === examId) ?? null;
  }

  async createExam(input: Omit<Exam, 'id' | 'created_at' | 'version'>): Promise<Exam> {
    const admin = this.requireAdmin();
    const db = this.readDb();
    if (db.exams.some((e) => e.exam_code.toUpperCase() === input.exam_code.toUpperCase())) {
      throw new Error(`Examination code "${input.exam_code}" is already in use`);
    }
    const created: Exam = {
      ...input,
      enforce_profile_class:input.enforce_profile_class??true,
      id: `exam-${crypto.randomUUID().slice(0, 8)}`,
      version: 1,
      created_by: admin.id,
      created_at: new Date().toISOString(),
    };
    db.exams.unshift(created);
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      actor_id: admin.id,
      actor_role: 'admin',
      action: 'create_exam',
      resource_type: 'exam',
      resource_id: created.id,
      metadata: { title: created.title },
      created_at: new Date().toISOString(),
    });
    this.writeDb(db);
    return created;
  }

  async updateExam(examId: string, updates: Partial<Exam>): Promise<Exam> {
    const admin = this.requireAdmin();
    const db = this.readDb();
    const idx = db.exams.findIndex((e) => e.id === examId);
    if (idx === -1) throw new Error('Examination not found');
    const current = db.exams[idx];
    const nextVersion = current.status === 'published' ? current.version + 1 : current.version;
    db.exams[idx] = {
      ...current,
      ...updates,
      version: nextVersion,
      updated_at: new Date().toISOString(),
    };
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      actor_id: admin.id,
      actor_role: 'admin',
      action: 'update_exam',
      resource_type: 'exam',
      resource_id: examId,
      metadata: { version: nextVersion },
      created_at: new Date().toISOString(),
    });
    this.writeDb(db);
    return db.exams[idx];
  }

  async duplicateExam(examId: string): Promise<Exam> {
    const admin = this.requireAdmin();
    const db = this.readDb();
    const src = db.exams.find((e) => e.id === examId);
    if (!src) throw new Error('Examination not found');
    const newId = `exam-${crypto.randomUUID().slice(0, 8)}`;
    const copy: Exam = {
      ...src,
      id: newId,
      title: `${src.title} (Copy)`,
      exam_code: `${src.exam_code}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      status: 'draft',
      version: 1,
      created_by: admin.id,
      created_at: new Date().toISOString(),
    };
    db.exams.unshift(copy);
    const srcQuestions = db.questions.filter((q) => q.exam_id === examId);
    for (const q of srcQuestions) {
      const qNewId = `q-${crypto.randomUUID().slice(0, 8)}`;
      db.questions.push({ ...q, id: qNewId, exam_id: newId });
      const ak = db.answerKeys.find((a) => a.question_id === q.id);
      if (ak) db.answerKeys.push({ ...ak, question_id: qNewId });
    }
    this.writeDb(db);
    return copy;
  }

  async setExamStatus(examId: string, status: ExamStatus): Promise<Exam> {
    const admin = this.requireAdmin();
    const db = this.readDb();
    const idx = db.exams.findIndex((e) => e.id === examId);
    if (idx === -1) throw new Error('Examination not found');
    if (status === 'published') {
      const qCount = db.questions.filter((q) => q.exam_id === examId).length;
      if (qCount === 0) throw new Error('Cannot publish an examination with zero questions');
    }
    db.exams[idx] = { ...db.exams[idx], status, updated_at: new Date().toISOString() };
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      actor_id: admin.id,
      actor_role: 'admin',
      action: `exam_status_${status}`,
      resource_type: 'exam',
      resource_id: examId,
      metadata: { status },
      created_at: new Date().toISOString(),
    });
    this.writeDb(db);
    return db.exams[idx];
  }

  async deleteExam(examId: string): Promise<ExamRemovalResult> {
    const user=this.requireAdmin();
    if(!isOwnerRole(user.role))throw new Error('Owner admin required to remove a test');
    const db=this.readDb();
    const exam=db.exams.find(e=>e.id===examId);
    if(!exam)throw new Error('Test not found or already removed');
    const attempt_count=db.attempts.filter(a=>a.exam_id===examId).length;
    const certificate_count=(db.certificates??[]).filter(c=>c.exam_id===examId).length;
    const action=attempt_count>0||certificate_count>0?'archived':'deleted';
    if(action==='archived'){
      exam.status='archived';exam.updated_at=new Date().toISOString();
    }else{
      db.exams=db.exams.filter(e=>e.id!==examId);
      const qIds=new Set(db.questions.filter(q=>q.exam_id===examId).map(q=>q.id));
      db.questions=db.questions.filter(q=>q.exam_id!==examId);
      db.answerKeys=db.answerKeys.filter(a=>!qIds.has(a.question_id));
    }
    db.auditLogs.unshift({id:'audit-'+crypto.randomUUID(),actor_id:user.id,actor_role:user.role,action:'exam_'+action,resource_type:'exam',resource_id:examId,metadata:{attempt_count,certificate_count},created_at:new Date().toISOString()});
    this.writeDb(db);
    return {action,attempt_count,certificate_count};
  }

  async listQuestions(examId: string): Promise<Question[]> {
    const db = this.readDb();
    return db.questions.filter((q) => q.exam_id === examId).sort((a, b) => a.position - b.position);
  }

  async listAllQuestions(): Promise<Question[]> {
    const db = this.readDb();
    return [...db.questions].sort((a, b) => a.position - b.position);
  }

  async getAnswerKeys(examId: string): Promise<AnswerKey[]> {
    this.requireAdmin();
    const db = this.readDb();
    const qIds = new Set(db.questions.filter((q) => q.exam_id === examId).map((q) => q.id));
    return db.answerKeys.filter((a) => qIds.has(a.question_id));
  }

  async upsertQuestion(
    question: Omit<Question, 'id'> & { id?: string },
    answerKey?: Omit<AnswerKey, 'question_id'>
  ): Promise<Question> {
    this.requireAdmin();
    const db = this.readDb();
    const qId = question.id || `q-${crypto.randomUUID().slice(0, 8)}`;
    const saved: Question = { ...question, id: qId };
    const idx = db.questions.findIndex((q) => q.id === qId);
    if (idx >= 0) db.questions[idx] = saved;
    else db.questions.push(saved);

    if (answerKey) {
      const akIdx = db.answerKeys.findIndex((a) => a.question_id === qId);
      const akRow: AnswerKey = { ...answerKey, question_id: qId };
      if (akIdx >= 0) db.answerKeys[akIdx] = akRow;
      else db.answerKeys.push(akRow);
    }
    this.writeDb(db);
    return saved;
  }

  async deleteQuestion(questionId: string): Promise<void> {
    this.requireAdmin();
    const db = this.readDb();
    db.questions = db.questions.filter((q) => q.id !== questionId);
    db.answerKeys = db.answerKeys.filter((a) => a.question_id !== questionId);
    this.writeDb(db);
  }

  async bulkImportQuestions(
    examId: string,
    items: Array<Omit<Question, 'id' | 'exam_id'> & { answer?: unknown; reference_solution?: string }>
  ): Promise<Question[]> {
    this.requireAdmin();
    const db = this.readDb();
    const existingCount = db.questions.filter((q) => q.exam_id === examId).length;
    const added: Question[] = [];
    items.forEach((item, i) => {
      const qId = `q-${crypto.randomUUID().slice(0, 8)}`;
      const q: Question = {
        id: qId,
        exam_id: examId,
        title: item.title || `Imported Question ${existingCount + i + 1}`,
        prompt: item.prompt,
        description: item.description ?? '',
        kind: item.kind,
        options: item.options ?? [],
        marks: item.marks,
        position: item.position ?? existingCount + i + 1,
        math_notation: item.math_notation ?? '',
        diagram_svg: item.diagram_svg ?? null,
        image_url: item.image_url ?? null,
        explanation: item.explanation ?? '',
        rubric: item.rubric ?? '',
        partial_marks_enabled: Boolean(item.partial_marks_enabled),
        numerical_tolerance: Number(item.numerical_tolerance ?? 0),
        difficulty: item.difficulty ?? 'medium',
        subject_tag: item.subject_tag ?? 'Geometry',
        chapter_tag: item.chapter_tag ?? '',
      };
      db.questions.push(q);
      if (item.answer !== undefined) {
        db.answerKeys.push({
          question_id: qId,
          answer: { value: item.answer as string | number | string[] | boolean },
          tolerance: q.numerical_tolerance,
          reference_solution: item.reference_solution ?? item.explanation ?? '',
        });
      }
      added.push(q);
    });
    this.writeDb(db);
    return added;
  }

  async joinExamByCode(examCode: string): Promise<JoinExamPayload> {
    const user = this.requireUser();
    const db = this.readDb();
    const exam = db.exams.find((e) => e.exam_code.toUpperCase() === examCode.trim().toUpperCase());
    if (!exam) throw new Error(`No examination found with code "${examCode.trim()}"`);
    if (exam.status !== 'published') throw new Error(`Examination is currently ${exam.status} and cannot be started.`);

    const now = Date.now();
    if (exam.start_at && now < new Date(exam.start_at).getTime()) {
      throw new Error('This examination has not started yet.');
    }
    if (exam.end_at && now > new Date(exam.end_at).getTime()) {
      throw new Error('The submission window for this examination has closed.');
    }

    const active = db.attempts.find(
      (a) => a.exam_id === exam.id && a.student_id === user.id && a.status === 'in_progress'
    );
    if (active) {
      return this.getAttemptSession(active.id);
    }

    if(exam.enforce_profile_class && (!standardOf(user.board_class)||standardOf(user.board_class)!==standardOf(exam.class_level)))throw new Error('Your profile standard must match this examination.');
    const priorCount = db.attempts.filter((a) => a.exam_id === exam.id && a.student_id === user.id).length;
    if (priorCount >= exam.max_attempts) {
      throw new Error(`Maximum attempts (${exam.max_attempts}) reached for this examination.`);
    }

    const examQuestions = db.questions.filter((q) => q.exam_id === exam.id).sort((a, b) => a.position - b.position);
    const questionOrder = exam.randomize_questions
      ? shuffleIds(examQuestions.map((q) => q.id))
      : examQuestions.map((q) => q.id);

    const optionOrders: Record<string, string[]> = {};
    if (exam.randomize_options) {
      for (const q of examQuestions) {
        if (q.options.length > 1 && q.kind !== 'true_false') {
          optionOrders[q.id] = shuffleIds(q.options.map((o) => o.id));
        }
      }
    }

    const extraMins = user.accessibility_accommodations?.extraTimeMinutes ?? 0;
    const deadlineMs = Date.now() + (exam.duration_minutes + Math.max(0, extraMins)) * 60_000;

    const newAttempt: Attempt = {
      id: `att-${crypto.randomUUID().slice(0, 8)}`,
      exam_id: exam.id,
      student_id: user.id,
      attempt_number: priorCount + 1,
      exam_version: exam.version,
      started_at: new Date().toISOString(),
      server_deadline_at: new Date(deadlineMs).toISOString(),
      status: 'in_progress',
      question_order: questionOrder,
      option_orders: optionOrders,
      integrity_warnings_count: 0,
      last_heartbeat_at: new Date().toISOString(),
    };

    db.attempts.push(newAttempt);
    this.writeDb(db);

    const orderedQuestions = this.applyAttemptOrder(examQuestions, newAttempt);
    return {
      exam,
      attempt: newAttempt,
      questions: orderedQuestions,
      responses: [],
      resumed: false,
    };
  }

  private applyAttemptOrder(questions: Question[], attempt: Attempt): Question[] {
    const map = new Map(questions.map((q) => [q.id, q]));
    const ordered = attempt.question_order.length
      ? attempt.question_order.map((id) => map.get(id)).filter((q): q is Question => Boolean(q))
      : questions;

    return ordered.map((q) => {
      const optOrder = attempt.option_orders?.[q.id];
      if (!optOrder || optOrder.length === 0) return q;
      const optMap = new Map(q.options.map((o) => [o.id, o]));
      const sortedOpts = optOrder.map((id) => optMap.get(id)).filter((o): o is Question['options'][0] => Boolean(o));
      return sortedOpts.length === q.options.length ? { ...q, options: sortedOpts } : q;
    });
  }

  async getAttemptSession(attemptId: string): Promise<JoinExamPayload> {
    const user = this.requireUser();
    const db = this.readDb();
    const attempt = db.attempts.find((a) => a.id === attemptId);
    if (!attempt) throw new Error('Examination attempt not found');
    if (attempt.student_id !== user.id && user.role !== 'admin') {
      throw new Error('Unauthorized attempt access');
    }
    const exam = db.exams.find((e) => e.id === attempt.exam_id);
    if (!exam) throw new Error('Examination not found');
    const examQuestions = db.questions.filter((q) => q.exam_id === exam.id).sort((a, b) => a.position - b.position);
    const responses = db.responses.filter((r) => r.attempt_id === attemptId);

    return {
      exam,
      attempt,
      questions: this.applyAttemptOrder(examQuestions, attempt),
      responses,
      resumed: true,
    };
  }

  async saveResponse(attemptId: string, questionId: string, patch: Partial<StudentResponse>): Promise<StudentResponse> {
    const user = this.requireUser();
    const db = this.readDb();
    const attempt = db.attempts.find((a) => a.id === attemptId);
    if (!attempt || attempt.student_id !== user.id) throw new Error('Unauthorized attempt');
    if (attempt.status !== 'in_progress') throw new Error('This attempt has already been submitted');

    const idx = db.responses.findIndex((r) => r.attempt_id === attemptId && r.question_id === questionId);
    const base: StudentResponse =
      idx >= 0
        ? db.responses[idx]
        : {
            attempt_id: attemptId,
            question_id: questionId,
            response: {},
            is_marked_for_review: false,
            is_answered: false,
            saved_at: new Date().toISOString(),
          };

    const updated: StudentResponse = {
      ...base,
      ...patch,
      saved_at: new Date().toISOString(),
    };
    if (idx >= 0) db.responses[idx] = updated;
    else db.responses.push(updated);

    attempt.last_heartbeat_at = new Date().toISOString();
    this.writeDb(db);
    return updated;
  }

  async saveConstruction(
    attemptId: string,
    questionId: string,
    scene: ConstructionScene,
    previewSvg: string,
    uploadedImageData?: string
  ): Promise<ConstructionSubmission> {
    const user = this.requireUser();
    const db = this.readDb();
    const now = new Date().toISOString();
    const idx = db.constructions.findIndex((c) => c.attempt_id === attemptId && c.question_id === questionId);
    const record: ConstructionSubmission = {
      id: idx >= 0 ? db.constructions[idx].id : `con-${crypto.randomUUID().slice(0, 8)}`,
      attempt_id: attemptId,
      question_id: questionId,
      student_id: user.id,
      construction_json: scene,
      preview_svg: previewSvg,
      uploaded_image_path: uploadedImageData ?? db.constructions[idx]?.uploaded_image_path ?? null,
      created_at: idx >= 0 ? db.constructions[idx].created_at : now,
      updated_at: now,
    };
    if (idx >= 0) db.constructions[idx] = record;
    else db.constructions.push(record);

    // Also mark response as answered
    await this.saveResponse(attemptId, questionId, {
      is_answered: true,
      response: {
        construction_id: record.id,
        uploaded_image_data: uploadedImageData,
      },
    });
    const latestDb = this.readDb();
    const cIdx = latestDb.constructions.findIndex((c) => c.attempt_id === attemptId && c.question_id === questionId);
    if (cIdx >= 0) latestDb.constructions[cIdx] = record;
    else latestDb.constructions.push(record);
    this.writeDb(latestDb);
    return record;
  }

  async getConstruction(attemptId: string, questionId: string): Promise<ConstructionSubmission | null> {
    const db = this.readDb();
    return db.constructions.find((c) => c.attempt_id === attemptId && c.question_id === questionId) ?? null;
  }

  async logIntegrityEvent(
    attemptId: string,
    examId: string,
    eventType: IntegrityEventType,
    details: Record<string, unknown> = {}
  ): Promise<number> {
    const user = this.requireUser();
    const db = this.readDb();
    const attempt = db.attempts.find((a) => a.id === attemptId);
    if (!attempt) return 0;

    db.integrityEvents.push({
      id: `int-${crypto.randomUUID().slice(0, 8)}`,
      attempt_id: attemptId,
      exam_id: examId,
      student_id: user.id,
      event_type: eventType,
      details,
      created_at: new Date().toISOString(),
    });
    if (eventType === 'visibility_hidden' && Number(details.duration_ms ?? 0) >= 5000) {
      attempt.integrity_warnings_count += 1;
    }
    this.writeDb(db);
    return attempt.integrity_warnings_count;
  }

  async monitorExam(attemptId: string, visible: boolean, fullscreen: ExamFullscreenState): Promise<ExamMonitorResult> {
    const user=this.requireUser();
    const db=this.readDb();
    const attempt=db.attempts.find(a=>a.id===attemptId&&a.student_id===user.id);
    if(!attempt)throw new Error('Unauthorized attempt');
    if(attempt.status!=='in_progress')return {status:attempt.status,warning_count:attempt.integrity_warnings_count,fullscreen_grace_ms:null};
    const exam=db.exams.find(e=>e.id===attempt.exam_id);
    const now=Date.now();
    const state=this.examMonitor.get(attemptId)??{armed:false,exited:null,seen:now,visible:true};
    if(now-state.seen>=24000){state.exited=null;}
    if(visible&&fullscreen==='active'){state.armed=true;state.exited=null;}
    else if(!visible||fullscreen==='unavailable'){state.exited=null;}
    else if(state.armed&&state.exited===null){state.exited=now;}
    state.seen=now;state.visible=visible;this.examMonitor.set(attemptId,state);
    attempt.last_heartbeat_at=new Date(now).toISOString();this.writeDb(db);
    const grace=state.exited===null?null:Math.max(0,5000-(now-state.exited));
    if(now>=Date.parse(attempt.server_deadline_at)||(grace===0&&exam?.auto_submit_on_violation)){
      await this.submitAttempt(attemptId,true);
      return {status:'auto_submitted',warning_count:attempt.integrity_warnings_count,fullscreen_grace_ms:null};
    }
    return {status:attempt.status,warning_count:attempt.integrity_warnings_count,fullscreen_grace_ms:grace};
  }

  async submitAttempt(attemptId: string, autoSubmitted = false): Promise<ExamResult> {
    const user = this.requireUser();
    const db = this.readDb();
    const attempt = db.attempts.find((a) => a.id === attemptId);
    if (!attempt) throw new Error('Attempt not found');
    if (attempt.student_id !== user.id && user.role !== 'admin') throw new Error('Unauthorized');

    // Idempotent check: prevent duplicate submission
    const existingResult = db.results.find((r) => r.attempt_id === attemptId);
    if (attempt.status !== 'in_progress' && existingResult) {
      return existingResult;
    }

    const exam = db.exams.find((e) => e.id === attempt.exam_id)!;
    const questions = db.questions.filter((q) => q.exam_id === exam.id);
    const student = db.profiles.find((p) => p.id === attempt.student_id);

    let totalObtained = 0;
    let totalMarks = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;
    let needsManual = false;

    for (const q of questions) {
      totalMarks += q.marks;
      const resp = db.responses.find((r) => r.attempt_id === attemptId && r.question_id === q.id);
      if (!isObjectiveQuestionKind(q.kind) && exam.result_release_mode === 'after_manual_evaluation') {
        needsManual = true;
      }
      if (!resp || !resp.is_answered) {
        unansweredCount += 1;
        continue;
      }

      if (isObjectiveQuestionKind(q.kind)) {
        const key = db.answerKeys.find((a) => a.question_id === q.id);
        const evalOut = evaluateObjectiveQuestion(q, resp, key);
        const awarded = evalOut.awardedMarks ?? 0;
        resp.auto_marks = awarded;
        resp.awarded_marks = awarded;
        totalObtained += awarded;
        if (evalOut.isCorrect) correctCount += 1;
        else incorrectCount += 1;
      } else {
        needsManual = true;
      }
    }

    const evalStatus = needsManual
      ? 'pending_evaluation'
      : exam.result_release_mode === 'immediate'
        ? 'published'
        : 'evaluated';

    const publishedAt = evalStatus === 'published' ? new Date().toISOString() : null;
    const timeTaken = Math.max(
      0,
      Math.round((Date.now() - new Date(attempt.started_at).getTime()) / 1000)
    );

    attempt.submitted_at = new Date().toISOString();
    attempt.status = autoSubmitted ? 'auto_submitted' : 'submitted';

    const result: ExamResult = {
      attempt_id: attemptId,
      marks: Number(totalObtained.toFixed(2)),
      total_marks: totalMarks,
      percentage: totalMarks > 0 ? Number(((totalObtained / totalMarks) * 100).toFixed(2)) : 0,
      passed: totalObtained >= exam.passing_marks,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      unanswered_count: unansweredCount,
      time_taken_seconds: timeTaken,
      evaluation_status: evalStatus,
      admin_feedback: '',
      published_at: publishedAt,
      student_name: student?.full_name,
      student_email: student?.email,
      roll_number: student?.roll_number,
      exam_title: exam.title,
      exam_id: exam.id,
    };

    db.results.push(result);
    this.writeDb(db);
    return result;
  }

  async getLeaderboardConsent(): Promise<boolean> {
    const user = this.requireUser();
    return localStorage.getItem('sep_local_rank_consent_' + user.id) === 'true';
  }

  async setLeaderboardConsent(enabled: boolean): Promise<void> {
    const user = this.requireUser();
    if (user.role !== 'student' || user.status !== 'active') throw new Error('Active student required');
    localStorage.setItem('sep_local_rank_consent_' + user.id, String(enabled));
  }

  async listClassLeaderboard(standard: string): Promise<ClassRank[]> {
    const user = this.requireUser();
    if (user.role !== 'student' || user.status !== 'active' || !standard || standardOf(user.board_class) !== standard) throw new Error('Choose your own recorded standard');
    const db = this.readDb();
    const consent = new Set(db.profiles.filter(p => localStorage.getItem('sep_local_rank_consent_' + p.id) === 'true').map(p => p.id));
    return rankConsentingStudents(standard, db.profiles, db.exams, db.attempts, db.results, consent);
  }

  private rankingContext(standard: string) {
    const user = this.requireUser();
    const admin = isAdminRole(user.role);
    if (user.status !== 'active' || !/^(1[0-2]|[1-9])$/.test(standard) || (!admin && (user.role !== 'student' || standardOf(user.board_class) !== standard))) throw new Error('Ranking access denied');
    const db = this.readDb();
    const exams = db.exams.filter(e => admin || !e.invited_only || db.attempts.some(a => a.exam_id === e.id && a.student_id === user.id));
    return { db, exams, admin };
  }

  async listRankingCatalog(standard: string): Promise<RankingCatalogEntry[]> {
    const { db, exams } = this.rankingContext(standard);
    return rankingCatalog(exams, db.attempts, db.results, standard);
  }

  async listRankingHistory(filters: RankingFilters): Promise<ClassRank[]> {
    const { db, exams, admin } = this.rankingContext(filters.standard);
    const consent = new Set(db.profiles.filter(p => localStorage.getItem('sep_local_rank_consent_' + p.id) === 'true').map(p => p.id));
    return rankConsentingStudents(filters.standard, db.profiles, exams, db.attempts, db.results, consent, { subject: filters.subject, examId: filters.examId, includeAll: admin && filters.visibleOnly === false });
  }

  async listStudentResults(): Promise<ExamResult[]> {
    const user = this.requireUser();
    const db = this.readDb();
    const myAttemptIds = new Set(db.attempts.filter((a) => a.student_id === user.id).map((a) => a.id));
    return db.results
      .filter((r) => myAttemptIds.has(r.attempt_id))
      .map((r) => {
        if (r.evaluation_status !== 'published') {
          // Never expose un-published marks to student
          return {
            ...r,
            marks: 0,
            percentage: 0,
            passed: false,
          };
        }
        return r;
      });
  }

  async listStudentAttempts(): Promise<Array<{ attempt: Attempt; exam: Exam; result?: ExamResult }>> {
    const user = this.requireUser();
    const db = this.readDb();
    return db.attempts
      .filter((a) => a.student_id === user.id)
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
      .map((attempt) => ({
        attempt,
        exam: db.exams.find((e) => e.id === attempt.exam_id)!,
        result: db.results.find((r) => r.attempt_id === attempt.id),
      }))
      .filter((item) => Boolean(item.exam));
  }

  async getResultDetail(attemptId: string) {
    const user = this.requireUser();
    const db = this.readDb();
    const attempt = db.attempts.find((a) => a.id === attemptId);
    if (!attempt) return null;
    if (attempt.student_id !== user.id && user.role !== 'admin') {
      throw new Error('Unauthorized access to result');
    }
    const result = db.results.find((r) => r.attempt_id === attemptId);
    const exam = db.exams.find((e) => e.id === attempt.exam_id);
    if (!result || !exam) return null;
    if (user.role !== 'admin' && result.evaluation_status !== 'published') {
      throw new Error('This result is currently Pending Evaluation and has not been published yet.');
    }

    const questions = db.questions.filter((q) => q.exam_id === exam.id).sort((a, b) => a.position - b.position);
    const responses = db.responses.filter((r) => r.attempt_id === attemptId);
    const constructions = db.constructions.filter((c) => c.attempt_id === attemptId);
    const integrityEvents = db.integrityEvents.filter((e) => e.attempt_id === attemptId);

    return { result, exam, questions, responses, constructions, integrityEvents };
  }

  async getPortalStats(): Promise<PortalStats> {
    this.requireAdmin();
    const db = this.readDb();
    const now = Date.now();
    return {
      totalStudents: db.profiles.filter((p) => p.role === 'student').length,
      totalExams: db.exams.length,
      activeExams: db.exams.filter((e) => e.status === 'published').length,
      upcomingExams: db.exams.filter((e) => e.start_at && new Date(e.start_at).getTime() > now).length,
      completedExams: db.exams.filter((e) => e.status === 'closed').length,
      totalSubmissions: db.attempts.filter((a) => a.status !== 'in_progress').length,
      pendingEvaluations: db.results.filter((r) => r.evaluation_status === 'pending_evaluation').length,
      publishedResults: db.results.filter((r) => r.evaluation_status === 'published').length,
    };
  }

  async listStudents(): Promise<Profile[]> {
    this.requireAdmin();
    const db = this.readDb();
    return db.profiles.filter((p) => p.role === 'student');
  }

  async updateStudentStatus(studentId: string, status: AccountStatus): Promise<Profile> {
    const admin = this.requireAdmin();
    const db = this.readDb();
    const idx = db.profiles.findIndex((p) => p.id === studentId);
    if (idx === -1) throw new Error('Student not found');
    db.profiles[idx] = { ...db.profiles[idx], status, updated_at: new Date().toISOString() };
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      actor_id: admin.id,
      actor_role: 'admin',
      action: `student_status_${status}`,
      resource_type: 'profile',
      resource_id: studentId,
      metadata: { status },
      created_at: new Date().toISOString(),
    });
    this.writeDb(db);
    return db.profiles[idx];
  }

  async listAllSubmissions(): Promise<SubmissionSummary[]> {
    this.requireAdmin();
    const db = this.readDb();
    return db.attempts
      .slice()
      .sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())
      .map((attempt) => ({
        attempt,
        exam: db.exams.find((e) => e.id === attempt.exam_id)!,
        student: db.profiles.find((p) => p.id === attempt.student_id),
        result: db.results.find((r) => r.attempt_id === attempt.id),
        integrityCount: db.integrityEvents.filter((ev) => ev.attempt_id === attempt.id).length,
      }))
      .filter((s) => Boolean(s.exam));
  }

  async listIntegrityEvents(attemptId?: string): Promise<IntegrityEvent[]> {
    this.requireAdmin();
    const db = this.readDb();
    return attemptId
      ? db.integrityEvents.filter((e) => e.attempt_id === attemptId)
      : [...db.integrityEvents];
  }

  async saveManualEvaluation(input: {
    attemptId: string;
    questionMarks: Array<{ questionId: string; manualMarks: number; comment: string }>;
    overallFeedback: string;
    publish: boolean;
  }): Promise<ExamResult> {
    const admin = this.requireAdmin();
    const db = this.readDb();
    const attempt = db.attempts.find((a) => a.id === input.attemptId);
    if (!attempt) throw new Error('Attempt not found');
    const exam = db.exams.find((e) => e.id === attempt.exam_id)!;
    const questions = db.questions.filter((q) => q.exam_id === exam.id);
    const qMap = new Map(questions.map((q) => [q.id, q]));

    for (const item of input.questionMarks) {
      const q = qMap.get(item.questionId);
      if (!q) continue;
      const clamped = clampMarks(item.manualMarks, q.marks);
      const rIdx = db.responses.findIndex(
        (r) => r.attempt_id === input.attemptId && r.question_id === item.questionId
      );
      if (rIdx >= 0) {
        db.responses[rIdx] = {
          ...db.responses[rIdx],
          manual_marks: clamped,
          awarded_marks: clamped,
          evaluator_comment: item.comment,
          evaluated_by: admin.id,
          evaluated_at: new Date().toISOString(),
        };
      } else {
        db.responses.push({
          attempt_id: input.attemptId,
          question_id: item.questionId,
          response: {},
          is_marked_for_review: false,
          is_answered: false,
          saved_at: new Date().toISOString(),
          manual_marks: clamped,
          awarded_marks: clamped,
          evaluator_comment: item.comment,
          evaluated_by: admin.id,
          evaluated_at: new Date().toISOString(),
        });
      }
    }

    const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);
    const obtained = db.responses
      .filter((r) => r.attempt_id === input.attemptId)
      .reduce((sum, r) => sum + (r.awarded_marks ?? r.manual_marks ?? r.auto_marks ?? 0), 0);

    const resIdx = db.results.findIndex((r) => r.attempt_id === input.attemptId);
    if (resIdx === -1) throw new Error('Result record not found');

    const evalStatus = input.publish ? 'published' : 'evaluated';
    db.results[resIdx] = {
      ...db.results[resIdx],
      marks: Number(obtained.toFixed(2)),
      total_marks: totalMarks,
      percentage: totalMarks > 0 ? Number(((obtained / totalMarks) * 100).toFixed(2)) : 0,
      passed: obtained >= exam.passing_marks,
      evaluation_status: evalStatus,
      admin_feedback: input.overallFeedback,
      evaluated_at: new Date().toISOString(),
      published_at: input.publish ? new Date().toISOString() : db.results[resIdx].published_at ?? null,
    };

    attempt.status = 'evaluated';
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      actor_id: admin.id,
      actor_role: 'admin',
      action: input.publish ? 'evaluate_and_publish' : 'save_manual_evaluation',
      resource_type: 'attempt',
      resource_id: input.attemptId,
      metadata: { marks: obtained, totalMarks },
      created_at: new Date().toISOString(),
    });
    this.writeDb(db);
    return db.results[resIdx];
  }

  async publishResult(attemptId: string): Promise<ExamResult> {
    const admin = this.requireAdmin();
    const db = this.readDb();
    const idx = db.results.findIndex((r) => r.attempt_id === attemptId);
    if (idx === -1) throw new Error('Result not found');
    db.results[idx] = {
      ...db.results[idx],
      evaluation_status: 'published',
      published_at: new Date().toISOString(),
    };
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      actor_id: admin.id,
      actor_role: 'admin',
      action: 'publish_result',
      resource_type: 'result',
      resource_id: attemptId,
      metadata: {},
      created_at: new Date().toISOString(),
    });
    this.writeDb(db);
    return db.results[idx];
  }

  async listAuditLogs(): Promise<AuditLogEntry[]> {
    this.requireAdmin();
    return [...this.readDb().auditLogs];
  }

  async listCertificates(allForAdmin = false): Promise<CertificateRecord[]> {
    const user = this.requireUser();
    const db = this.readDb();
    const certs = db.certificates ?? [];
    if (allForAdmin && isAdminRole(user.role)) return [...certs];
    return certs.filter((c) => c.student_id === user.id);
  }

  async getCertificateByVerificationCode(code: string): Promise<CertificateRecord | null> {
    const db = this.readDb();
    return (db.certificates ?? []).find((c) => c.verification_code.toLowerCase() === code.trim().toLowerCase()) ?? null;
  }

  async issueCertificate(attemptId: string, type: 'achievement' | 'participation' = 'achievement'): Promise<CertificateRecord> {
    const admin = this.requireAdmin();
    const db = this.readDb();
    db.certificates = db.certificates ?? [];
    const existing = db.certificates.find((c) => c.attempt_id === attemptId && c.status === 'active');
    if (existing) return existing;

    const attempt = db.attempts.find((a) => a.id === attemptId);
    const result = db.results.find((r) => r.attempt_id === attemptId);
    if (!attempt || !result) throw new Error('Published result required before issuing certificate');
    const exam = db.exams.find((e) => e.id === attempt.exam_id);
    const student = db.profiles.find((p) => p.id === attempt.student_id);
    if (!exam || !student) throw new Error('Exam or student record not found');

    const code = `SEP-${crypto.randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;
    const cert: CertificateRecord = {
      id: `cert-${crypto.randomUUID().slice(0, 8)}`,
      verification_code: code,
      attempt_id: attemptId,
      student_id: student.id,
      exam_id: exam.id,
      certificate_type: type,
      status: 'active',
      student_name: student.full_name,
      exam_title: exam.title,
      subject: exam.subject,
      class_level: exam.class_level,
      marks: result.marks,
      total_marks: result.total_marks,
      percentage: result.percentage,
      grade: computeLetterGrade(result.percentage),
      issued_at: new Date().toISOString(),
    };
    db.certificates.unshift(cert);
    db.notifications = db.notifications ?? [];
    db.notifications.unshift({
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      user_id: student.id,
      title: 'Certificate Issued',
      message: `Your ${type} certificate for "${exam.title}" is now available.`,
      category: 'certificate',
      is_read: false,
      link: '/student/certificates',
      created_at: new Date().toISOString(),
    });
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      actor_id: admin.id,
      actor_role: admin.role,
      action: 'issue_certificate',
      resource_type: 'certificate',
      resource_id: cert.id,
      metadata: { verification_code: code },
      created_at: new Date().toISOString(),
    });
    this.writeDb(db);
    return cert;
  }

  async revokeCertificate(certificateId: string, reason: string): Promise<CertificateRecord> {
    const admin = this.requireAdmin();
    const db = this.readDb();
    db.certificates = db.certificates ?? [];
    const idx = db.certificates.findIndex((c) => c.id === certificateId);
    if (idx === -1) throw new Error('Certificate not found');
    db.certificates[idx] = {
      ...db.certificates[idx],
      status: 'revoked',
      revoked_at: new Date().toISOString(),
      revocation_reason: reason.trim() || 'Revoked by administrator',
    };
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      actor_id: admin.id,
      actor_role: admin.role,
      action: 'revoke_certificate',
      resource_type: 'certificate',
      resource_id: certificateId,
      metadata: { reason },
      created_at: new Date().toISOString(),
    });
    this.writeDb(db);
    return db.certificates[idx];
  }

  async listNotifications(): Promise<PortalNotification[]> {
    const user = this.requireUser();
    const db = this.readDb();
    return (db.notifications ?? []).filter((n) => n.user_id === user.id || (isAdminRole(user.role) && n.user_id === 'all_admins'));
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    const user = this.requireUser();
    const db = this.readDb();
    db.notifications = (db.notifications ?? []).map((n) =>
      n.id === notificationId && (n.user_id === user.id || isAdminRole(user.role)) ? { ...n, is_read: true } : n
    );
    this.writeDb(db);
  }

  async sendNotification(input: { userId?: string; title: string; message: string; category?: string; link?: string }): Promise<void> {
    this.requireAdmin();
    const db = this.readDb();
    db.notifications = db.notifications ?? [];
    const targets = input.userId
      ? [input.userId]
      : db.profiles.filter((p) => p.role === 'student').map((p) => p.id);

    const now = new Date().toISOString();
    for (const uid of targets) {
      db.notifications.unshift({
        id: `notif-${crypto.randomUUID().slice(0, 8)}`,
        user_id: uid,
        title: input.title,
        message: input.message,
        category: input.category ?? 'announcement',
        is_read: false,
        link: input.link ?? null,
        created_at: now,
      });
    }
    this.writeDb(db);
  }

  async listRecheckingRequests(allForAdmin = false): Promise<RecheckingRequest[]> {
    const user = this.requireUser();
    const db = this.readDb();
    const list = db.recheckingRequests ?? [];
    if (allForAdmin && isAdminRole(user.role)) return [...list];
    return list.filter((r) => r.student_id === user.id);
  }

  async submitRecheckingRequest(attemptId: string, reason: string, questionId?: string): Promise<RecheckingRequest> {
    const user = this.requireUser();
    const db = this.readDb();
    const attempt = db.attempts.find((a) => a.id === attemptId);
    if (!attempt || attempt.student_id !== user.id) throw new Error('Unauthorized attempt');
    const exam = db.exams.find((e) => e.id === attempt.exam_id);
    db.recheckingRequests = db.recheckingRequests ?? [];
    const req: RecheckingRequest = {
      id: `rec-${crypto.randomUUID().slice(0, 8)}`,
      attempt_id: attemptId,
      student_id: user.id,
      student_name: user.full_name,
      exam_title: exam?.title,
      question_id: questionId ?? null,
      reason: reason.trim(),
      status: 'pending',
      admin_response: '',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    db.recheckingRequests.unshift(req);
    this.writeDb(db);
    return req;
  }

  async reviewRecheckingRequest(requestId: string, status: 'approved' | 'rejected', adminResponse: string): Promise<RecheckingRequest> {
    const admin = this.requireAdmin();
    const db = this.readDb();
    db.recheckingRequests = db.recheckingRequests ?? [];
    const idx = db.recheckingRequests.findIndex((r) => r.id === requestId);
    if (idx === -1) throw new Error('Rechecking request not found');
    db.recheckingRequests[idx] = {
      ...db.recheckingRequests[idx],
      status,
      admin_response: adminResponse.trim(),
      reviewed_by: admin.id,
      updated_at: new Date().toISOString(),
    };
    db.notifications = db.notifications ?? [];
    db.notifications.unshift({
      id: `notif-${crypto.randomUUID().slice(0, 8)}`,
      user_id: db.recheckingRequests[idx].student_id,
      title: `Rechecking Request ${status === 'approved' ? 'Approved' : 'Reviewed'}`,
      message: adminResponse.trim() || `Your rechecking request was marked ${status}.`,
      category: 'rechecking',
      is_read: false,
      link: '/student/results',
      created_at: new Date().toISOString(),
    });
    this.writeDb(db);
    return db.recheckingRequests[idx];
  }

  async listEvaluationJobs(): Promise<EvaluationJob[]> {
    this.requireAdmin();
    const db = this.readDb();
    return db.results.map((r) => ({
      id: `job-${r.attempt_id}`,
      attempt_id: r.attempt_id,
      status:
        r.evaluation_status === 'published'
          ? 'result_published'
          : r.evaluation_status === 'evaluated'
            ? 'evaluation_completed'
            : 'manual_review_required',
      retry_count: 0,
      confidence_score: r.evaluation_status === 'pending_evaluation' ? 0.6 : 1,
      updated_at: r.evaluated_at ?? r.published_at ?? new Date().toISOString(),
    }));
  }

  async listAllUsers(): Promise<Profile[]> {
    this.requireOwner();
    return [...this.readDb().profiles];
  }

  async updateUserRoleAndStatus(userId: string, role: UserRole, status: AccountStatus): Promise<Profile> {
    const owner = this.requireOwner();
    const db = this.readDb();
    const idx = db.profiles.findIndex((p) => p.id === userId);
    if (idx === -1) throw new Error('User not found');
    if (db.profiles[idx].id === owner.id && !isOwnerRole(role)) {
      throw new Error('Cannot demote your own Owner Admin account');
    }
    db.profiles[idx] = { ...db.profiles[idx], role, status, updated_at: new Date().toISOString() };
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      actor_id: owner.id,
      actor_role: owner.role,
      action: 'update_user_role_status',
      resource_type: 'profile',
      resource_id: userId,
      metadata: { role, status },
      created_at: new Date().toISOString(),
    });
    this.writeDb(db);
    return db.profiles[idx];
  }

  async getAppSettings(): Promise<AppSettings> {
    const db = this.readDb();
    return (
      db.appSettings ?? {
        id: 'default',
        portal_name: 'SAURABH EXAM PORTAL',
        institution_subtitle: 'Institutional Academic Examination Platform',
        maintenance_mode: false,
        maintenance_message: 'The portal is undergoing scheduled maintenance.',
        allow_student_registration: true,
        default_warning_limit: 3,
        certificate_min_percentage: 35,
      }
    );
  }

  async updateAppSettings(updates: Partial<AppSettings>): Promise<AppSettings> {
    const owner = this.requireOwner();
    const db = this.readDb();
    const current = await this.getAppSettings();
    const next: AppSettings = { ...current, ...updates };
    db.appSettings = next;
    db.auditLogs.unshift({
      id: `audit-${crypto.randomUUID().slice(0, 8)}`,
      actor_id: owner.id,
      actor_role: owner.role,
      action: 'update_app_settings',
      resource_type: 'app_settings',
      resource_id: 'default',
      metadata: updates,
      created_at: new Date().toISOString(),
    });
    this.writeDb(db);
    return next;
  }
}

// ==============================================================================
// SUPABASE PRODUCTION DATA ADAPTER
// ==============================================================================
function orderQuestions(questions: Question[], attempt: Attempt): Question[] {
  const order = attempt.question_order ?? [];
  const ordered = order.length ? order.map(id => questions.find(q => q.id === id)).filter((q): q is Question => !!q) : questions;
  return ordered.map(q => {
    const ids = attempt.option_orders?.[q.id];
    const options = ids?.map(id => q.options?.find(o => o.id === id)).filter((o): o is Question['options'][number] => !!o);
    return options?.length === q.options?.length ? { ...q, options: options ?? q.options } : q;
  });
}

class SupabaseDataService implements IDataService {
  getMode(): 'local' | 'supabase' {
    return 'supabase';
  }

  private client() {
    const c = getSupabaseClient();
    if (!c) {
      throw new Error(
        getEnvConfig().configurationError ||
          'Supabase client is not configured. Please check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
      );
    }
    return c;
  }

  async getCurrentSession(): Promise<AuthSession | null> {
    const sb = this.client();
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) return null;
    const { data: profile, error } = await sb
      .from('profiles')
      .select('*')
      .eq('id', authData.user.id)
      .single();
    if (error || !profile || profile.status !== 'active') return null;
    return { user: profile as Profile };
  }

  async login(email: string, password: string): Promise<AuthSession> {
    const sb = this.client();
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data.user) throw new Error(error?.message || 'Sign in failed');
    const { data: profile, error: pErr } = await sb
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();
    if (pErr || !profile) throw new Error('User profile not found');
    if (profile.status !== 'active') {
      await sb.auth.signOut();
      throw new Error('This account is suspended. Please contact administration.');
    }
    return { user: profile as Profile };
  }

  async registerStudent(input: {
    full_name: string;
    email: string;
    password: string;
    roll_number?: string;
    board_class?: string;
  }): Promise<AuthSession> {
    const sb = this.client();
    const { data, error } = await sb.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: {
          full_name: input.full_name,
          roll_number: input.roll_number,
          board_class: input.board_class,
        },
      },
    });
    if (error || !data.user) throw new Error(error?.message || 'Registration failed');
    if (!data.session) throw new Error('Registration received. Check your email to confirm your account, then sign in.');
    const { data: profile } = await sb
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .maybeSingle();
    return {
      user: (profile as Profile) ?? {
        id: data.user.id,
        email: input.email,
        full_name: input.full_name,
        roll_number: input.roll_number,
        board_class: input.board_class ?? '10th SSC',
        role: 'student',
        status: 'active',
        accessibility_accommodations: { extraTimeMinutes: 0, highContrast: false, largeText: false },
        created_at: new Date().toISOString(),
      },
    };
  }

  async requestPasswordReset(email: string): Promise<void> {
    const sb = this.client();
    const { error } = await sb.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}${window.location.pathname}#/login`,
    });
    if (error) throw new Error(error.message);
  }

  async logout(): Promise<void> {
    const sb = this.client();
    await sb.auth.signOut();
  }

  async updateOwnProfile(updates: Partial<Pick<Profile, 'full_name' | 'roll_number' | 'board_class' | 'accessibility_accommodations'>>): Promise<Profile> {
    const sb = this.client();
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw new Error('Authentication required');
    const { data, error } = await sb
      .from('profiles')
      .update(updates)
      .eq('id', authData.user.id)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data as Profile;
  }

  async listExams(includeNonPublished = false): Promise<Exam[]> {
    const sb = this.client();
    let q = sb.from('exams').select('*').order('created_at', { ascending: false });
    if (!includeNonPublished) q = q.in('status', ['published', 'closed']);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data ?? []) as Exam[];
  }

  async getExamById(examId: string): Promise<Exam | null> {
    const sb = this.client();
    const { data, error } = await sb.from('exams').select('*').eq('id', examId).maybeSingle();
    if (error) throw new Error(error.message);
    return data as Exam | null;
  }

  async createExam(input: Omit<Exam, 'id' | 'created_at' | 'version'>): Promise<Exam> {
    const sb = this.client();
    const { data, error } = await sb.from('exams').insert(input).select().single();
    if (error) throw new Error(error.message);
    return data as Exam;
  }

  async updateExam(examId: string, updates: Partial<Exam>): Promise<Exam> {
    const sb = this.client();
    const { data, error } = await sb.from('exams').update(updates).eq('id', examId).select().single();
    if (error) throw new Error(error.message);
    return data as Exam;
  }

  async duplicateExam(examId: string): Promise<Exam> {
    const exam = await this.getExamById(examId);
    if (!exam) throw new Error('Examination not found');
    const { id: _id, created_at: _c, version: _v, ...rest } = exam;
    const copy = await this.createExam({
      ...rest,
      enforce_profile_class:true,
      title: `${exam.title} (Copy)`,
      exam_code: `${exam.exam_code}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      status: 'draft',
    });
    const qs = await this.listQuestions(examId);
    if (qs.length > 0) {
      const keys = await this.getAnswerKeys(examId);
      await this.bulkImportQuestions(copy.id, qs.map(({ id, exam_id: _eId, ...q }) => {
        const key = keys.find(k => k.question_id === id);
        return { ...q, answer: key?.answer.value, reference_solution: key?.reference_solution };
      }));
    }
    return copy;
  }

  async setExamStatus(examId: string, status: ExamStatus): Promise<Exam> {
    return this.updateExam(examId, { status });
  }

  async deleteExam(examId: string): Promise<ExamRemovalResult> {
    const {data,error}=await this.client().rpc('remove_exam',{p_exam_id:examId});
    if(error)throw new Error(error.message);
    if(data?.action!=='deleted'&&data?.action!=='archived')throw new Error('The server did not confirm test removal.');
    return data as ExamRemovalResult;
  }

  async listQuestions(examId: string): Promise<Question[]> {
    const sb = this.client();
    const { data, error } = await sb.rpc('get_exam_questions', { p_exam_id: examId });
    if (error) throw new Error(error.message);
    return (data ?? []) as Question[];
  }

  async listAllQuestions(): Promise<Question[]> {
    const sb = this.client();
    const { data, error } = await sb.from('questions').select('*').order('position');
    if (error) throw new Error(error.message);
    return (data ?? []) as Question[];
  }

  async getAnswerKeys(examId: string): Promise<AnswerKey[]> {
    const sb = this.client();
    const qs = await this.listQuestions(examId);
    if (qs.length === 0) return [];
    const { data, error } = await sb.from('answer_keys').select('*').in('question_id', qs.map((q) => q.id));
    if (error) throw new Error(error.message);
    return (data ?? []) as AnswerKey[];
  }

  async upsertQuestion(question: Omit<Question, 'id'> & { id?: string }, answerKey?: Omit<AnswerKey, 'question_id'>): Promise<Question> {
    const sb = this.client();
    const { data, error } = await sb.from('questions').upsert(question).select().single();
    if (error) throw new Error(error.message);
    if (answerKey) {
      const { error: keyError } = await sb.from('answer_keys').upsert({ ...answerKey, question_id: data.id });
      if (keyError) throw new Error(keyError.message);
    }
    return data as Question;
  }

  async deleteQuestion(questionId: string): Promise<void> {
    const sb = this.client();
    const { error } = await sb.from('questions').delete().eq('id', questionId);
    if (error) throw new Error(error.message);
  }

  async bulkImportQuestions(
    examId: string,
    items: Array<Omit<Question, 'id' | 'exam_id'> & { answer?: unknown; reference_solution?: string }>
  ): Promise<Question[]> {
    const added: Question[] = [];
    for (let i = 0; i < items.length; i++) {
      const { answer, reference_solution, ...q } = items[i];
      const saved = await this.upsertQuestion(
        { ...q, exam_id: examId, position: q.position ?? i + 1 },
        answer !== undefined
          ? {
              answer: { value: answer as string | number | string[] | boolean },
              tolerance: q.numerical_tolerance ?? 0,
              reference_solution: reference_solution ?? q.explanation ?? '',
            }
          : undefined
      );
      added.push(saved);
    }
    return added;
  }

  async joinExamByCode(examCode: string): Promise<JoinExamPayload> {
    const sb = this.client();
    const { data, error } = await sb.rpc('join_exam_by_code', { p_exam_code: examCode });
    if (error) throw new Error(error.message);
    const payload = data as { attempt: Attempt; exam: Exam; resumed: boolean };
    const questions = orderQuestions(await this.listQuestions(payload.exam.id), payload.attempt);
    const { data: respData } = await sb.from('responses').select('*').eq('attempt_id', payload.attempt.id);
    return {
      exam: payload.exam,
      attempt: payload.attempt,
      questions,
      responses: (respData ?? []) as StudentResponse[],
      resumed: payload.resumed,
    };
  }

  async getAttemptSession(attemptId: string): Promise<JoinExamPayload> {
    const sb = this.client();
    const { data: attempt, error } = await sb.from('attempts').select('*').eq('id', attemptId).single();
    if (error || !attempt) throw new Error('Attempt not found');
    const exam = await this.getExamById(attempt.exam_id);
    if (!exam) throw new Error('Exam not found');
    if(attempt.status!=='in_progress')return {exam,attempt:attempt as Attempt,questions:[],responses:[],resumed:true};
    const questions = orderQuestions(await this.listQuestions(exam.id), attempt as Attempt);
    const { data: respData } = await sb.from('responses').select('*').eq('attempt_id', attemptId);
    return {
      exam,
      attempt: attempt as Attempt,
      questions,
      responses: (respData ?? []) as StudentResponse[],
      resumed: true,
    };
  }

  async saveResponse(attemptId: string, questionId: string, patch: Partial<StudentResponse>): Promise<StudentResponse> {
    const sb = this.client();
    const { response, is_answered, is_marked_for_review } = patch;
    const { data, error } = await sb.rpc('save_exam_response', {
      p_attempt_id: attemptId, p_question_id: questionId,
      p_patch: { response, is_answered, is_marked_for_review },
    });
    if (error) throw new Error(error.message);
    return data as StudentResponse;
  }

  async saveConstruction(
    attemptId: string,
    questionId: string,
    scene: ConstructionScene,
    previewSvg: string,
    uploadedImageData?: string
  ): Promise<ConstructionSubmission> {
    const sb = this.client();
    const { data, error } = await sb.rpc('save_exam_construction', {
      p_attempt_id: attemptId, p_question_id: questionId, p_scene: scene,
      p_preview: previewSvg, p_image: uploadedImageData ?? null,
    });
    if (error) throw new Error(error.message);
    return data as ConstructionSubmission;
  }

  async getConstruction(attemptId: string, questionId: string): Promise<ConstructionSubmission | null> {
    const sb = this.client();
    const { data } = await sb
      .from('construction_submissions')
      .select('*')
      .eq('attempt_id', attemptId)
      .eq('question_id', questionId)
      .maybeSingle();
    return data as ConstructionSubmission | null;
  }

  async logIntegrityEvent(attemptId: string, examId: string, eventType: IntegrityEventType, details: Record<string, unknown> = {}): Promise<number> {
    void examId;
    const { data, error } = await this.client().rpc('record_exam_integrity', {
      p_attempt_id: attemptId, p_event: eventType,
      p_duration_ms: Math.max(0, Math.round(Number(details.duration_ms ?? 0))),
    });
    if (error) throw new Error(error.message);
    return Number(data ?? 0);
  }

  async monitorExam(attemptId: string, visible: boolean, fullscreen: ExamFullscreenState): Promise<ExamMonitorResult> {
    const {data,error}=await this.client().rpc('exam_monitor_tick',{
      p_attempt_id:attemptId,p_visible:visible,p_fullscreen:fullscreen,
    });
    if(error)throw new Error(error.message);
    return data as ExamMonitorResult;
  }

  async submitAttempt(attemptId: string, autoSubmitted = false): Promise<ExamResult> {
    const sb = this.client();
    const { error } = await sb.rpc('submit_and_evaluate_attempt', {
      p_attempt_id: attemptId,
      p_auto_submitted: autoSubmitted,
    });
    if (error) throw new Error(error.message);
    const { data: res } = await sb.from('results').select('*').eq('attempt_id', attemptId).maybeSingle();
    return (res as ExamResult) ?? {
      attempt_id: attemptId,
      marks: 0,
      total_marks: 0,
      percentage: 0,
      passed: false,
      correct_count: 0,
      incorrect_count: 0,
      unanswered_count: 0,
      time_taken_seconds: 0,
      evaluation_status: 'pending_evaluation',
      admin_feedback: '',
    };
  }

  async getLeaderboardConsent(): Promise<boolean> {
    const sb = this.client();
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) throw new Error('Please sign in again');
    const { data, error } = await sb.from('leaderboard_preferences').select('show_name_and_rank').eq('student_id', auth.user.id).maybeSingle();
    if (error) throw new Error(error.message);
    return data?.show_name_and_rank === true;
  }

  async setLeaderboardConsent(enabled: boolean): Promise<void> {
    const sb = this.client();
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) throw new Error('Please sign in again');
    const { error } = await sb.from('leaderboard_preferences').upsert({ student_id: auth.user.id, show_name_and_rank: enabled }, { onConflict: 'student_id' });
    if (error) throw new Error(error.message);
  }

  async listClassLeaderboard(standard: string): Promise<ClassRank[]> {
    const { data, error } = await this.client().rpc('get_class_leaderboard', { p_standard: standard });
    if (error) throw new Error(error.message);
    return ((data ?? []) as ClassRank[]).map(row => ({ rank: Number(row.rank), full_name: String(row.full_name) }));
  }

  async listRankingCatalog(standard: string): Promise<RankingCatalogEntry[]> {
    const { data, error } = await this.client().rpc('get_ranking_catalog', { p_standard: standard });
    if (error) throw new Error(error.message);
    return (data ?? []) as RankingCatalogEntry[];
  }

  async listRankingHistory(filters: RankingFilters): Promise<ClassRank[]> {
    const { data, error } = await this.client().rpc('get_ranking_history', {
      p_standard: filters.standard, p_subject: filters.subject || null, p_exam_id: filters.examId || null, p_visible_only: filters.visibleOnly !== false,
    });
    if (error) throw new Error(error.message);
    return ((data ?? []) as ClassRank[]).map(row => ({rank:Number(row.rank),full_name:String(row.full_name)}));
  }

  async listStudentResults(): Promise<ExamResult[]> {
    const { data, error } = await this.client().rpc('get_my_exam_results');
    if (error) throw new Error(error.message);
    return (data ?? []) as ExamResult[];
  }

  async listStudentAttempts(): Promise<Array<{ attempt: Attempt; exam: Exam; result?: ExamResult }>> {
    const sb = this.client();
    const { data, error } = await sb
      .from('attempts')
      .select('*, exams(*), results(*)')
      .order('started_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row: Record<string, unknown>) => ({
      attempt: row as unknown as Attempt,
      exam: row.exams as Exam,
      result: (Array.isArray(row.results) ? row.results[0] : row.results) as ExamResult | undefined,
    }));
  }

  async getResultDetail(attemptId: string) {
    const sb = this.client();
    const { data: result } = await sb.from('results').select('*').eq('attempt_id', attemptId).maybeSingle();
    const { data: attempt } = await sb.from('attempts').select('*').eq('id', attemptId).maybeSingle();
    if (!result || !attempt) return null;
    const exam = await this.getExamById(attempt.exam_id);
    if (!exam) return null;
    const questions = await this.listQuestions(exam.id);
    const { data: responses } = await sb.from('responses').select('*').eq('attempt_id', attemptId);
    const { data: constructions } = await sb.from('construction_submissions').select('*').eq('attempt_id', attemptId);
    const { data: integrityEvents } = await sb.from('integrity_events').select('*').eq('attempt_id', attemptId);
    const { data: profile } = await sb.from('profiles').select('full_name,email,roll_number').eq('id', attempt.student_id).maybeSingle();
    return {
      result: { ...result, student_name: profile?.full_name, student_email: profile?.email, roll_number: profile?.roll_number, exam_title: exam.title, exam_id: exam.id } as ExamResult,
      exam,
      questions,
      responses: (responses ?? []) as StudentResponse[],
      constructions: (constructions ?? []) as ConstructionSubmission[],
      integrityEvents: (integrityEvents ?? []) as IntegrityEvent[],
    };
  }

  async getPortalStats(): Promise<PortalStats> {
    const sb = this.client();
    const [students, exams, attempts, results] = await Promise.all([
      sb.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student'),
      sb.from('exams').select('id, status, start_at'),
      sb.from('attempts').select('id, status'),
      sb.from('results').select('attempt_id, evaluation_status'),
    ]);
    const examRows = exams.data ?? [];
    const resRows = results.data ?? [];
    const now = Date.now();
    return {
      totalStudents: students.count ?? 0,
      totalExams: examRows.length,
      activeExams: examRows.filter((e) => e.status === 'published').length,
      upcomingExams: examRows.filter((e) => e.start_at && new Date(e.start_at).getTime() > now).length,
      completedExams: examRows.filter((e) => e.status === 'closed').length,
      totalSubmissions: (attempts.data ?? []).filter((a) => a.status !== 'in_progress').length,
      pendingEvaluations: resRows.filter((r) => r.evaluation_status === 'pending_evaluation').length,
      publishedResults: resRows.filter((r) => r.evaluation_status === 'published').length,
    };
  }

  async listStudents(): Promise<Profile[]> {
    const sb = this.client();
    const { data, error } = await sb.from('profiles').select('*').eq('role', 'student').order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as Profile[];
  }

  async updateStudentStatus(studentId: string, status: AccountStatus): Promise<Profile> {
    const sb = this.client();
    const { data, error } = await sb.from('profiles').update({ status }).eq('id', studentId).select().single();
    if (error) throw new Error(error.message);
    return data as Profile;
  }

  async listAllSubmissions(): Promise<SubmissionSummary[]> {
    const sb = this.client();
    const { data, error } = await sb
      .from('attempts')
      .select('*, exams(*), profiles(*), results(*)')
      .order('started_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((row: Record<string, unknown>) => ({
      attempt: row as unknown as Attempt,
      exam: row.exams as Exam,
      student: row.profiles as Profile,
      result: (Array.isArray(row.results) ? row.results[0] : row.results) as ExamResult | undefined,
      integrityCount: Number(row.integrity_warnings_count ?? 0),
    }));
  }

  async listIntegrityEvents(attemptId?: string): Promise<IntegrityEvent[]> {
    const sb = this.client();
    let q = sb.from('integrity_events').select('*').order('created_at', { ascending: false });
    if (attemptId) q = q.eq('attempt_id', attemptId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data ?? []) as IntegrityEvent[];
  }

  async saveManualEvaluation(input: {
    attemptId: string;
    questionMarks: Array<{ questionId: string; manualMarks: number; comment: string }>;
    overallFeedback: string;
    publish: boolean;
  }): Promise<ExamResult> {
    const sb = this.client();
    const { data, error } = await sb.rpc('finalize_manual_evaluation', {
      p_attempt_id: input.attemptId,
      p_marks: input.questionMarks.map((q) => ({ question_id: q.questionId, awarded_marks: q.manualMarks, comment: q.comment })),
      p_feedback: input.overallFeedback, p_publish: input.publish,
    });
    if (error) throw new Error(error.message);
    return data as ExamResult;
  }

  async publishResult(attemptId: string): Promise<ExamResult> {
    const sb = this.client();
    const { data, error } = await sb.rpc('publish_exam_result', { p_attempt_id: attemptId });
    if (error) throw new Error(error.message);
    return data as ExamResult;
  }

  async listAuditLogs(): Promise<AuditLogEntry[]> {
    const sb = this.client();
    const { data, error } = await sb.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []) as AuditLogEntry[];
  }

  async listCertificates(allForAdmin = false): Promise<CertificateRecord[]> {
    const sb = this.client();
    let q = sb.from('certificates').select('*').order('issued_at', { ascending: false });
    if (!allForAdmin) {
      const { data: authData } = await sb.auth.getUser();
      if (authData.user) q = q.eq('student_id', authData.user.id);
    }
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data ?? []) as CertificateRecord[];
  }

  async getCertificateByVerificationCode(code: string): Promise<CertificateRecord | null> {
    const sb = this.client();
    const { data, error } = await sb.rpc('get_certificate_verification', { p_code: code });
    if (error || !data) return null;
    return data as CertificateRecord;
  }

  async issueCertificate(attemptId: string, type: 'achievement' | 'participation' = 'achievement'): Promise<CertificateRecord> {
    const sb = this.client();
    const { data, error } = await sb.rpc('issue_exam_certificate', { p_attempt_id: attemptId, p_type: type });
    if (error) throw new Error(error.message);
    return data as CertificateRecord;
  }

  async revokeCertificate(certificateId: string, reason: string): Promise<CertificateRecord> {
    const sb = this.client();
    const { data, error } = await sb
      .from('certificates')
      .update({ status: 'revoked', revoked_at: new Date().toISOString(), revocation_reason: reason })
      .eq('id', certificateId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data as CertificateRecord;
  }

  async listNotifications(): Promise<PortalNotification[]> {
    const sb = this.client();
    const {data:session,error:authError}=await sb.auth.getSession();
    if(authError)throw new Error(authError.message);
    const userId=session.session?.user.id;
    if(!userId)return [];
    // Keep the inbox personal and put unread items ahead of old read entries.
    const { data, error } = await sb.from('notifications').select('*').eq('user_id',userId).order('is_read',{ascending:true}).order('created_at', { ascending: false }).limit(50);
    if (error) throw new Error(error.message);
    return (data ?? []) as PortalNotification[];
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    const sb = this.client();
    const {data:session,error:authError}=await sb.auth.getSession();
    if(authError||!session.session?.user.id)throw new Error('Please sign in again.');
    const {data,error}=await sb.from('notifications').update({is_read:true}).eq('id',notificationId).eq('user_id',session.session.user.id).select('id').maybeSingle();
    if(error)throw new Error(error.message);
    if(!data)throw new Error('Notification is unavailable.');
  }

  async sendNotification(input: { userId?: string; title: string; message: string; category?: string; link?: string }): Promise<void> {
    const sb = this.client();
    const title=input.title.trim(),message=input.message.trim();
    if(!title||!message||title.length>180||message.length>4000)throw new Error('Enter a valid announcement title and message.');
    // Existing RLS permits only admins to insert; no public/privileged key involved.
    const targets:string[]=[];
    if(input.userId)targets.push(input.userId);
    else {
      for(let offset=0;;offset+=500){
        const {data,error}=await sb.from('profiles').select('id').eq('role','student').eq('status','active').order('id').range(offset,offset+499);
        if(error)throw new Error(error.message);
        targets.push(...(data??[]).map(row=>String(row.id)));
        if((data??[]).length<500)break;
      }
    }
    if(!targets.length)throw new Error('No active student recipients found.');
    const {error}=await sb.from('notifications').insert([...new Set(targets)].map(user_id=>({user_id,title,message,category:input.category??'announcement',link:input.link??null})));
    if(error)throw new Error(error.message);
  }

  async listRecheckingRequests(allForAdmin = false): Promise<RecheckingRequest[]> {
    const sb = this.client();
    let q = sb.from('rechecking_requests').select('*').order('created_at', { ascending: false });
    if (!allForAdmin) {
      const { data: authData } = await sb.auth.getUser();
      if (authData.user) q = q.eq('student_id', authData.user.id);
    }
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return (data ?? []) as RecheckingRequest[];
  }

  async submitRecheckingRequest(attemptId: string, reason: string, questionId?: string): Promise<RecheckingRequest> {
    const sb = this.client();
    const { data: authData } = await sb.auth.getUser();
    if (!authData.user) throw new Error('Authentication required');
    const { data, error } = await sb
      .from('rechecking_requests')
      .insert({ attempt_id: attemptId, student_id: authData.user.id, question_id: questionId ?? null, reason })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data as RecheckingRequest;
  }

  async reviewRecheckingRequest(requestId: string, status: 'approved' | 'rejected', adminResponse: string): Promise<RecheckingRequest> {
    const sb = this.client();
    const { data, error } = await sb
      .from('rechecking_requests')
      .update({ status, admin_response: adminResponse, updated_at: new Date().toISOString() })
      .eq('id', requestId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data as RecheckingRequest;
  }

  async listEvaluationJobs(): Promise<EvaluationJob[]> {
    const sb = this.client();
    const { data, error } = await sb.from('evaluation_jobs').select('*').order('updated_at', { ascending: false });
    if (error) return [];
    return (data ?? []) as EvaluationJob[];
  }

  async listAllUsers(): Promise<Profile[]> {
    const sb = this.client();
    const { data, error } = await sb.from('profiles').select('*').order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as Profile[];
  }

  async updateUserRoleAndStatus(userId: string, role: UserRole, status: AccountStatus): Promise<Profile> {
    const sb = this.client();
    const { data, error } = await sb.from('profiles').update({ role, status }).eq('id', userId).select().single();
    if (error) throw new Error(error.message);
    return data as Profile;
  }

  async getAppSettings(): Promise<AppSettings> {
    const sb = this.client();
    const { data } = await sb.from('app_settings').select('*').eq('id', 'default').maybeSingle();
    return (
      (data as AppSettings | null) ?? {
        id: 'default',
        portal_name: 'SAURABH EXAM PORTAL',
        institution_subtitle: 'Institutional Academic Examination Platform',
        maintenance_mode: false,
        maintenance_message: 'The portal is undergoing scheduled maintenance.',
        allow_student_registration: true,
        default_warning_limit: 3,
        certificate_min_percentage: 35,
      }
    );
  }

  async updateAppSettings(updates: Partial<AppSettings>): Promise<AppSettings> {
    const sb = this.client();
    const { data, error } = await sb.from('app_settings').update(updates).eq('id', 'default').select().single();
    if (error) throw new Error(error.message);
    return data as AppSettings;
  }
}

let serviceInstance: IDataService | null = null;

export function getDataService(): IDataService {
  if (!serviceInstance) {
    const env = getEnvConfig();
    serviceInstance = (import.meta.env.DEV || import.meta.env.MODE === 'test') && env.mode === 'local' ? new LocalDevDataService() : new SupabaseDataService();
  }
  return serviceInstance;
}

export function resetLocalDevDatabase(): void {
  localStorage.removeItem(LOCAL_STORAGE_KEY);
  localStorage.removeItem(LOCAL_SESSION_KEY);
}
