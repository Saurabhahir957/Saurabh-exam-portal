import type { Exam, Question } from '@/types/domain';
import { standardOf } from '@/utils/standards';

export function matchingQuestionPool(bank: Question[], exams: Exam[], filter: {board:string; classLevel:string; subject:string; chapter:string; difficulty:string}): Question[] {
  const normalized = (s:string) => s.trim().toLowerCase().replace(/\s+/g,' ');
  const eligible = new Set(exams.filter(e => normalized(e.board)===normalized(filter.board) &&
    standardOf(e.class_level)===standardOf(filter.classLevel) && normalized(e.subject)===normalized(filter.subject)).map(e=>e.id));
  return bank.filter(q=> eligible.has(q.exam_id) &&
    (filter.chapter==='all'||q.chapter_tag===filter.chapter) &&
    (filter.difficulty==='all'||q.difficulty===filter.difficulty));
}

// Bounded subset sum; exact hundredths of a mark (not floating-point comparisons).
export function selectExactPaper(pool: Question[], target: number): Question[] | null {
  const limit = Math.round(target*100);
  if (!Number.isFinite(target)||limit<=0||limit>20000||Math.abs(limit-target*100)>1e-6) return null;
  const seen = new Set<string>();
  const eligible = pool.filter(q=>{
    const key=q.prompt.trim().toLowerCase().replace(/\s+/g,' ');
    const marks=Math.round(q.marks*100);
    if(!key||seen.has(key)||!Number.isFinite(q.marks)||marks<=0||marks>limit||Math.abs(marks-q.marks*100)>1e-6)return false;
    seen.add(key);return true;
  });
  const paths: Array<{q:Question;previous:number}|undefined> = Array(limit+1);
  for(const q of eligible){
    const marks=Math.round(q.marks*100);
    for(let sum=limit;sum>=marks;sum--){
      if(!paths[sum]&&(sum===marks||paths[sum-marks])) paths[sum]={q,previous:sum-marks};
    }
    if(paths[limit])break;
  }
  if(!paths[limit])return null;
  const selected:Question[]=[];
  for(let sum=limit;sum>0;){const step=paths[sum]!;selected.push(step.q);sum=step.previous;}
  return selected.reverse();
}
