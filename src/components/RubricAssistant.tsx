import { useState } from 'react';
import { isObjectiveQuestionKind } from '@/services/evaluationEngine';
import type { Question } from '@/types/domain';

import { parseRubric } from '@/utils/rubric';
export function RubricAssistant({question,answer,onApply}:{question:Question;answer:string;onApply:(marks:number,comment:string)=>void}){
  const [selected,setSelected]=useState<number[]>([]);
  if(isObjectiveQuestionKind(question.kind))return null;
  const criteria=parseRubric(question.rubric,question.marks);
  const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
  const exact=Boolean(answer.trim()&&question.explanation.trim()&&normalize(answer)===normalize(question.explanation));
  const marks=criteria.filter((_,i)=>selected.includes(i)).reduce((total,c)=>total+c.marks,0);
  return <section className="rubric-assist" aria-label="Rubric review assistant">
    <h3>Rubric review assistant</h3>
    <p>{exact?'The written response exactly matches the reference text. Verify the reasoning before awarding marks.':'Select the criteria demonstrated by the submitted work. The assistant totals partial marks; the examiner makes the final decision.'}</p>
    {!criteria.length?<p className="muted-copy">No compatible mark-by-mark rubric. Review the reference solution and assign marks manually.</p>: <>
      {criteria.map((c,i)=><label key={i} className="rubric-choice"><input type="checkbox" checked={selected.includes(i)} onChange={e=>setSelected(old=>e.target.checked?[...old,i]:old.filter(n=>n!==i))}/><span>{c.text}</span><strong>{c.marks} marks</strong></label>)}
      <button type="button" className="btn btn-secondary btn-sm" onClick={()=>onApply(marks,criteria.filter((_,i)=>selected.includes(i)).map(c=>c.text).join('; ')||'No rubric criteria confirmed')}>Apply reviewed marks ({marks}/{question.marks})</button>
    </>}
  </section>;
}
