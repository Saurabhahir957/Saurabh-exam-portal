import { describe, it, expect } from 'vitest';
import { rankConsentingStudents } from '@/utils/classLeaderboard';
import type { Attempt, Exam, ExamResult, Profile } from '@/types/domain';

const profile = (id: string, board_class = '9th SSC', status = 'active'): Profile => ({ id, full_name: 'Student '+id, board_class, status, role: 'student' } as Profile);
const exam = (id: string, class_level = 'Std 9'): Exam => ({ id,class_level,status:'closed' } as Exam);
const attempt = (id: string,student_id: string,exam_id:string): Attempt => ({id,student_id,exam_id} as Attempt);
const result = (id:string,marks:number,total_marks=100,published=true): ExamResult => ({attempt_id:id,marks,total_marks,evaluation_status:published?'published':'pending_evaluation',published_at:published?'2027-01-02':null} as ExamResult);

describe('class leaderboard privacy and ranking', () => {
  const profiles=[profile('A'),profile('B'),profile('C'),profile('D','10th SSC'),profile('E','9th SSC','suspended'),profile('F')];
  const exams=[exam('e1'),exam('e2'),exam('other','Std 10')];
  const attempts=[attempt('a1','A','e1'),attempt('a2','A','e1'),attempt('a3','A','e2'),attempt('b1','B','e1'),attempt('c1','C','e1'),attempt('d1','D','other'),attempt('e1','E','e1'),attempt('f1','F','e1'),attempt('x','A','other')];
  const results=[result('a1',20),result('a2',90),result('a3',35,50),result('b1',80),result('c1',100),result('d1',100),result('e1',100),result('f1',100,100,false),result('x',100)];
  it('returns only rank and full name of opted-in active students with final published results in the standard',()=>{
    expect(rankConsentingStudents('9',profiles,exams,attempts,results,new Set(['A','B','D','E','F']))).toEqual([{rank:1,full_name:'Student A'},{rank:1,full_name:'Student B'}]);
  });
  it('excludes students without consent and re-ranks after opting out',()=>{
    expect(rankConsentingStudents('9',profiles,exams,attempts,results,new Set(['B','C']))).toEqual([{rank:1,full_name:'Student C'},{rank:2,full_name:'Student B'}]);
    expect(rankConsentingStudents('9',profiles,exams,attempts,results,new Set())).toEqual([]);
  });
  it('does not compare with unrelated standards',()=>{
    expect(rankConsentingStudents('10',profiles,exams,attempts,results,new Set(['A','B','C','D']))).toEqual([{rank:1,full_name:'Student D'}]);
  });
});
