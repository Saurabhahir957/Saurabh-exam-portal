import type { Question,StudentResponse } from '@/types/domain';
export function chapterPerformance(questions:Question[],responses:StudentResponse[]){
  const responseMap=new Map(responses.map(r=>[r.question_id,r]));
  const groups=new Map<string,{chapter:string;earned:number;possible:number;questions:number}>();
  for(const q of questions){
    const key=q.chapter_tag?.trim()||'Other / untagged questions';
    const data=groups.get(key)??{chapter:key,earned:0,possible:0,questions:0};
    const r=responseMap.get(q.id);
    data.earned+=r?.awarded_marks??r?.manual_marks??r?.auto_marks??0;
    data.possible+=q.marks;data.questions++;
    groups.set(key,data);
  }
  return [...groups.values()].map(data=>({...data,percent:data.possible>0?Math.round(data.earned/data.possible*100):0})).sort((a,b)=>a.percent-b.percent);
}
