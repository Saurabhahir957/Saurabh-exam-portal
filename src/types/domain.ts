export type UserRole = 'student' | 'staff' | 'owner_admin' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'pending';

export function isAdminRole(role?: UserRole | null): boolean {
  return role === 'owner_admin' || role === 'admin' || role === 'staff';
}

export function isOwnerRole(role?: UserRole | null): boolean {
  return role === 'owner_admin' || role === 'admin';
}

export interface AccessibilityAccommodations {
  extraTimeMinutes: number;
  highContrast: boolean;
  largeText: boolean;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  roll_number?: string;
  board_class?: string;
  role: UserRole;
  status: AccountStatus;
  accessibility_accommodations: AccessibilityAccommodations;
  created_at: string;
  updated_at?: string;
}

export type ExamStatus = 'draft' | 'published' | 'closed' | 'archived';
export type ResultReleaseMode = 'immediate' | 'after_manual_evaluation' | 'manual_publish';

export interface Exam {
  id: string;
  title: string;
  description: string;
  subject: string;
  board: string;
  class_level: string;
  exam_code: string;
  duration_minutes: number;
  total_marks: number;
  passing_marks: number;
  negative_marking_ratio?: number;
  invited_only?: boolean;
  enforce_profile_class?: boolean;
  invited_emails?: string[];
  status: ExamStatus;
  start_at?: string | null;
  end_at?: string | null;
  max_attempts: number;
  randomize_questions: boolean;
  randomize_options: boolean;
  auto_submit: boolean;
  integrity_warning_limit: number;
  auto_submit_on_violation: boolean;
  result_release_mode: ResultReleaseMode;
  instructions: string;
  version: number;
  created_by?: string;
  created_at: string;
  updated_at?: string;
}

export type QuestionKind =
  | 'mcq'
  | 'multiple_mcq'
  | 'true_false'
  | 'fill_blank'
  | 'numeric'
  | 'short_answer'
  | 'long_answer'
  | 'equation'
  | 'theorem'
  | 'proof'
  | 'construction'
  | 'diagram'
  | 'image'
  | 'match_following';

export type DifficultyLevel = 'easy' | 'medium' | 'hard';

export interface QuestionOption {
  id: string;
  label: string;
  text: string;
}

export interface Question {
  id: string;
  exam_id: string;
  title: string;
  prompt: string;
  description: string;
  kind: QuestionKind;
  options: QuestionOption[];
  marks: number;
  position: number;
  math_notation?: string;
  image_url?: string | null;
  diagram_svg?: string | null;
  explanation: string;
  rubric: string;
  partial_marks_enabled: boolean;
  numerical_tolerance: number;
  alternative_answers?: string[];
  difficulty: DifficultyLevel;
  subject_tag: string;
  chapter_tag: string;
}

export interface AnswerKey {
  question_id: string;
  answer: {
    value: string | number | string[] | boolean;
  };
  tolerance: number;
  reference_solution: string;
  alternative_answers?: string[];
}

export type AttemptStatus = 'in_progress' | 'submitted' | 'auto_submitted' | 'evaluated';

export interface Attempt {
  id: string;
  exam_id: string;
  student_id: string;
  attempt_number: number;
  exam_version: number;
  started_at: string;
  submitted_at?: string | null;
  server_deadline_at: string;
  status: AttemptStatus;
  submission_reason?: string;
  question_order: string[];
  option_orders: Record<string, string[]>;
  integrity_warnings_count: number;
  last_heartbeat_at?: string;
}

export interface ExamSession {
  id: string;
  attempt_id: string;
  student_id: string;
  session_token: string;
  is_active: boolean;
  last_seen_at: string;
  revoked_at?: string | null;
  revoked_reason?: string | null;
}

export interface StudentResponse {
  attempt_id: string;
  question_id: string;
  response: {
    value?: string | number | string[] | boolean | Record<string, string> | null;
    text?: string;
    construction_id?: string;
    uploaded_image_data?: string;
  };
  is_marked_for_review: boolean;
  is_answered: boolean;
  saved_at: string;
  auto_marks?: number | null;
  manual_marks?: number | null;
  awarded_marks?: number | null;
  evaluator_comment?: string;
  evaluated_by?: string | null;
  evaluated_at?: string | null;
}

export type EvaluationStatus = 'pending_evaluation' | 'evaluated' | 'published';

export type EvaluationJobStatus =
  | 'submitted'
  | 'queued'
  | 'evaluating'
  | 'partially_evaluated'
  | 'manual_review_required'
  | 'evaluation_completed'
  | 'result_published'
  | 'evaluation_failed';

export interface EvaluationJob {
  id: string;
  attempt_id: string;
  status: EvaluationJobStatus;
  retry_count: number;
  confidence_score?: number | null;
  error_message?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
  updated_at: string;
}

export interface ExamResult {
  attempt_id: string;
  marks: number;
  total_marks: number;
  percentage: number;
  passed: boolean;
  grade?: string;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  time_taken_seconds: number;
  evaluation_status: EvaluationStatus;
  admin_feedback: string;
  published_at?: string | null;
  evaluated_at?: string | null;
  submission_type?: 'manual' | 'auto_timeout' | 'mandatory_auto_violation';
  student_name?: string;
  student_email?: string;
  roll_number?: string;
  exam_title?: string;
  exam_id?: string;
}

export type IntegrityEventType =
  | 'tab_switch'
  | 'visibility_hidden'
  | 'fullscreen_exit'
  | 'window_blur'
  | 'split_screen_resize'
  | 'multi_window_suspicion'
  | 'session_conflict'
  | 'network_disconnect'
  | 'network_reconnect'
  | 'mandatory_auto_submit'
  | 'heartbeat_gap'
  | 'orientation_change'
  | 'restricted_shortcut';

export interface IntegrityEvent {
  id: string;
  attempt_id: string;
  exam_id: string;
  student_id: string;
  event_type: IntegrityEventType;
  duration_ms?: number;
  confidence?: 'low' | 'medium' | 'high';
  details: Record<string, unknown>;
  created_at: string;
}

export interface ConstructionPoint {
  id: string;
  x: number;
  y: number;
  label: string;
}

export interface ConstructionElement {
  id: string;
  type: 'point' | 'segment' | 'line' | 'ray' | 'circle' | 'arc' | 'angle' | 'triangle' | 'text';
  points: string[];
  radius?: number;
  startAngle?: number;
  endAngle?: number;
  color: string;
  dashed?: boolean;
  label?: string;
  measurement?: string;
}

export interface ConstructionScene {
  version: number;
  gridSize: number;
  snapToGrid: boolean;
  points: ConstructionPoint[];
  elements: ConstructionElement[];
  zoom: number;
  panX: number;
  panY: number;
}

export interface ConstructionSubmission {
  id: string;
  attempt_id: string;
  question_id: string;
  student_id: string;
  construction_json: ConstructionScene;
  preview_svg: string;
  uploaded_image_path?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecheckingRequest {
  id: string;
  attempt_id: string;
  student_id: string;
  student_name?: string;
  exam_title?: string;
  question_id?: string | null;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  admin_response: string;
  reviewed_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResultRevision {
  id: string;
  attempt_id: string;
  previous_marks: number;
  new_marks: number;
  reason: string;
  changed_by?: string | null;
  created_at: string;
}

export interface CertificateRecord {
  id: string;
  verification_code: string;
  attempt_id: string;
  student_id: string;
  exam_id: string;
  certificate_type: 'achievement' | 'participation';
  status: 'active' | 'revoked';
  student_name: string;
  exam_title: string;
  subject: string;
  class_level: string;
  marks: number;
  total_marks: number;
  percentage: number;
  grade: string;
  issued_at: string;
  revoked_at?: string | null;
  revocation_reason?: string | null;
}

export interface PortalNotification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  category: string;
  is_read: boolean;
  link?: string | null;
  created_at: string;
}

export interface AppSettings {
  id: string;
  portal_name: string;
  institution_subtitle: string;
  maintenance_mode: boolean;
  maintenance_message: string;
  allow_student_registration: boolean;
  default_warning_limit: number;
  certificate_min_percentage: number;
}

export interface AuditLogEntry {
  id: string;
  actor_id?: string | null;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id?: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface PortalStats {
  totalStudents: number;
  totalExams: number;
  activeExams: number;
  upcomingExams: number;
  completedExams: number;
  totalSubmissions: number;
  pendingEvaluations: number;
  publishedResults: number;
}
