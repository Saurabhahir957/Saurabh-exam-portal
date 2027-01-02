import { standardOf } from './standards';
import type { Attempt, Exam, ExamResult, Profile } from '@/types/domain';

export interface ClassRank { rank: number; full_name: string }
export interface RankingCatalogEntry { exam_id: string; subject: string; exam_title: string; published_at: string }
export interface RankingFilters { standard: string; subject?: string; examId?: string; visibleOnly?: boolean }
const subjectLabel = (subject: string | undefined) => subject?.trim() || 'Other';
export const subjectKey = (subject: string) => subject.trim().toLowerCase();
const resultIsPublished = (result: ExamResult) => result.evaluation_status === 'published' && Boolean(result.published_at) && result.total_marks > 0;
const examIsRankable = (exam: Exam, standard: string) => standardOf(exam.class_level) === standard && ['published','closed','archived'].includes(exam.status);

export function catalogSubjects(catalog: RankingCatalogEntry[]): string[] {
  const unique = new Map<string,string>();
  for (const entry of catalog) if (!unique.has(subjectKey(entry.subject))) unique.set(subjectKey(entry.subject),entry.subject);
  return [...unique.values()].sort((a,b) => a.localeCompare(b));
}

export function rankingCatalog(exams: Exam[], attempts: Attempt[], results: ExamResult[], standard: string): RankingCatalogEntry[] {
  const byExam = new Map(exams.filter(e => examIsRankable(e,standard)).map(e => [e.id,e]));
  const byAttempt = new Map(attempts.map(a => [a.id,a]));
  const dates = new Map<string,string>();
  for (const result of results) {
    const attempt = byAttempt.get(result.attempt_id);
    if (!attempt || !byExam.has(attempt.exam_id) || !resultIsPublished(result)) continue;
    const date = result.published_at!;
    if (!dates.has(attempt.exam_id) || Date.parse(date) > Date.parse(dates.get(attempt.exam_id)!)) dates.set(attempt.exam_id,date);
  }
  return [...dates].map(([exam_id,published_at]) => ({exam_id,published_at,subject:subjectLabel(byExam.get(exam_id)!.subject),exam_title:byExam.get(exam_id)!.title})).sort((a,b) => Date.parse(b.published_at)-Date.parse(a.published_at) || a.exam_title.localeCompare(b.exam_title));
}


// Only used by the explicitly synthetic local-dev adapter. Production ranking runs in SQL.
export function rankConsentingStudents(standard: string, profiles: Profile[], exams: Exam[], attempts: Attempt[], results: ExamResult[], consent: ReadonlySet<string>, filters: {subject?: string; examId?: string; includeAll?: boolean} = {}): ClassRank[] {
  const eligible = new Map(profiles.filter(p => p.role === 'student' && p.full_name.trim() && (filters.includeAll || (p.status === 'active' && standardOf(p.board_class) === standard && consent.has(p.id)))).map(p => [p.id, p]));
  const eligibleExams = new Set(exams.filter(e => examIsRankable(e,standard) && (!filters.subject || subjectKey(subjectLabel(e.subject)) === subjectKey(filters.subject)) && (!filters.examId || e.id === filters.examId)).map(e => e.id));
  const attemptById = new Map(attempts.map(a => [a.id, a]));
  const best = new Map<string, Map<string, number>>();
  for (const r of results) {
    const a = attemptById.get(r.attempt_id);
    if (!a || !eligible.has(a.student_id) || !eligibleExams.has(a.exam_id) || !resultIsPublished(r)) continue;
    const scores = best.get(a.student_id) ?? new Map<string, number>();
    const score = r.marks / r.total_marks * 100;
    if (!Number.isFinite(score)) continue;
    scores.set(a.exam_id, Math.max(scores.get(a.exam_id) ?? -Infinity, score));
    best.set(a.student_id, scores);
  }
  const sorted = [...best].map(([id, scores]) => ({ full_name: eligible.get(id)!.full_name, score: Math.round([...scores.values()].reduce((a,b) => a+b,0)/scores.size*100)/100 }))
    .sort((a,b) => b.score-a.score || a.full_name.localeCompare(b.full_name));
  let rank = 0;
  return sorted.map((row,i) => {
    if (i === 0 || row.score !== sorted[i-1].score) rank = i+1;
    return {rank, full_name: row.full_name};
  });
}
