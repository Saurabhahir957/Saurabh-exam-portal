import { describe,it,expect } from 'vitest';
import { selectExactPaper,matchingQuestionPool } from '@/utils/paperSelection';
import { parseRubric } from '@/utils/rubric';
import { chapterPerformance } from '@/utils/chapterPerformance';
import { SSC_GEOMETRY_QUESTIONS,SSC_GEOMETRY_EXAM } from '@/seeds/ssc-geometry-40m';
import type { StudentResponse } from '@/types/domain';

describe('portal upgrades',()=>{
 const template=SSC_GEOMETRY_QUESTIONS[0];
 const q=(id:string,marks:number,prompt=id)=>({...template,id,marks,prompt});
 it('finds exact totals when greedy selection fails',()=>{
   expect(selectExactPaper([q('a',4),q('b',3),q('c',3)],6)?.map(x=>x.id)).toEqual(['b','c']);
 });
 it('does not duplicate the same prompt or approximate a target',()=>{
   expect(selectExactPaper([q('a',2,'same'),q('b',2,' SAME ')],4)).toBeNull();
   expect(selectExactPaper([q('a',2.5),q('b',3)],5.5)?.length).toBe(2);
 });
 it('requires matching standard, subject and board',()=>{
   const e=SSC_GEOMETRY_EXAM;
   const pool=matchingQuestionPool(SSC_GEOMETRY_QUESTIONS,[e],{board:e.board,classLevel:e.class_level,subject:e.subject,chapter:'all',difficulty:'all'});
   expect(pool.length).toBeGreaterThan(0);
   expect(matchingQuestionPool(pool,[e],{board:e.board,classLevel:'Std 9',subject:e.subject,chapter:'all',difficulty:'all'})).toEqual([]);
   expect(matchingQuestionPool(pool,[e],{board:e.board,classLevel:e.class_level,subject:'History',chapter:'all',difficulty:'all'})).toEqual([]);
 });
 it('only parses a safe explicitly scored rubric',()=>{
   expect(parseRubric('1 mark for the setup, 1.5 marks for the final answer.',2.5)).toEqual([{marks:1,text:'the setup'},{marks:1.5,text:'the final answer'}]);
   expect(parseRubric('2 marks for setup; 2 marks for reasoning',3)).toEqual([]);
   expect(parseRubric('Review calculation',3)).toEqual([]);
 });
 it('aggregates only the supplied student responses, using awarded marks first',()=>{
   const qs=[{...q('a',4),chapter_tag:'Triangles'},{...q('b',6),chapter_tag:'Triangles'}];
   const result=chapterPerformance(qs,[{question_id:'a',awarded_marks:2,auto_marks:4} as StudentResponse]);
   expect(result).toEqual([{chapter:'Triangles',earned:2,possible:10,questions:2,percent:20}]);
 });
});
