import type { Exam, Question, StudentResponse } from '@/types/domain';
export const STANDARDS = Array.from({length:12}, (_,i)=>String(i+1));
export const standardLabel = (s:string) => s==='10'?'Std 10 (SSC)':s==='12'?'Std 12 (HSC)':'Std '+s;
export function standardOf(value:string|null|undefined):string {
  return value?.trim().match(/(?:^|\D)(1[0-2]|[1-9])(?=\D|$)/)?.[1] ?? '';
}
export function examMatchesStandard(exam:Pick<Exam,'class_level'>, standard:string):boolean {
  return Boolean(standard && standardOf(exam.class_level)===standard);
}
export function browseExams(exams:Exam[], standard:string):Exam[] {
  return exams.filter(e=>e.status==='published'&&examMatchesStandard(e,standard));
}
export function examAvailability(exam:Exam,now=Date.now()):'open'|'upcoming'|'closed' {
  if(exam.status!=='published'||(exam.end_at&&Date.parse(exam.end_at)<=now))return 'closed';
  if(exam.start_at&&Date.parse(exam.start_at)>now)return 'upcoming';
  return 'open';
}
export function canDownloadStudentPaper(exam:Exam,resultStatus:string):boolean {
  return resultStatus==='published'&&(exam.status==='closed'||exam.status==='archived');
}
export function responseText(q:Question,r?:StudentResponse):string {
  if(!r?.is_answered)return 'Not answered';
  if(r.response.text?.trim())return r.response.text;
  const v=r.response.value;
  const label=(value:string)=>q.options.find(o=>o.id===value)?.text??value;
  if(Array.isArray(v))return v.map(x=>label(String(x))).join('\n');
  if(v!=null&&typeof v==='object')return Object.entries(v).map(([k,x])=>k+' → '+x).join('\n');
  if(v!=null)return label(String(v));
  return q.kind==='construction'?'Construction submitted':'Answer submitted';
}
