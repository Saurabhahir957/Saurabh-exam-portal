import { standardOf } from './standards';
import type { Attempt, Exam, ExamResult, Profile } from '@/types/domain';

export interface ClassRank { rank: number; full_name: string }

// Only used by the explicitly synthetic local-dev adapter. Production ranking runs in SQL.
export function rankConsentingStudents(standard: string, profiles: Profile[], exams: Exam[], attempts: Attempt[], results: ExamResult[], consent: ReadonlySet<string>): ClassRank[] {
  const eligible = new Map(profiles.filter(p => p.role === 'student' && p.status === 'active' && standardOf(p.board_class) === standard && consent.has(p.id) && p.full_name.trim()).map(p => [p.id, p]));
  const eligibleExams = new Set(exams.filter(e => standardOf(e.class_level) === standard && ['published','closed','archived'].includes(e.status)).map(e => e.id));
  const attemptById = new Map(attempts.map(a => [a.id, a]));
  const best = new Map<string, Map<string, number>>();
  for (const r of results) {
    const a = attemptById.get(r.attempt_id);
    if (!a || !eligible.has(a.student_id) || !eligibleExams.has(a.exam_id) || r.evaluation_status !== 'published' || !r.published_at || !(r.total_marks > 0)) continue;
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
