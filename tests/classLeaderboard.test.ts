import { describe, it, expect } from 'vitest';
import { rankConsentingStudents, rankingCatalog, catalogSubjects } from '@/utils/classLeaderboard';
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

describe('historical rankings by subject and test', () => {
  const geo={...exam('geo'),subject:'Geography',title:'Geography chapter test',status:'archived'} as Exam;
  const maths={...exam('math'),subject:'Maths',title:'Maths chapter test'} as Exam;
  const science={...exam('science'),subject:'Science',title:'Science upcoming test'} as Exam;
  const users=[profile('A'),profile('B'),profile('C','10th SSC')];
  const entries=[attempt('a1','A','geo'),attempt('b1','B','geo'),attempt('a2','A','math'),attempt('b2','B','math'),attempt('c1','C','math'),attempt('s1','A','science')];
  const scores=[result('a1',95),result('b1',70),result('a2',50),result('b2',80),result('c1',100),result('s1',100,100,false)];
  it('lists subjects and past exams only when a final result has been published',()=>{
    const catalog=rankingCatalog([geo,maths,science],entries,scores,'9');
    expect(catalogSubjects(catalog)).toEqual(['Geography','Maths']);
    expect(catalog.map(e=>e.exam_id).sort()).toEqual(['geo','math']);
    expect(rankingCatalog([geo,maths,science],entries,scores,'10')).toEqual([]);
  });
  it('filters by subject or specific test and retains historical archived exams',()=>{
    const consent=new Set(['A','B']);
    expect(rankConsentingStudents('9',users,[geo,maths,science],entries,scores,consent,{subject:'geography'})).toEqual([{rank:1,full_name:'Student A'},{rank:2,full_name:'Student B'}]);
    expect(rankConsentingStudents('9',users,[geo,maths,science],entries,scores,consent,{examId:'math'})).toEqual([{rank:1,full_name:'Student B'},{rank:2,full_name:'Student A'}]);
  });
  it('admin full history includes former class students without sharing them in the student view',()=>{
    expect(rankConsentingStudents('9',users,[geo,maths],entries,scores,new Set(['A']),{examId:'math',includeAll:true})).toEqual([{rank:1,full_name:'Student C'},{rank:2,full_name:'Student B'},{rank:3,full_name:'Student A'}]);
    expect(rankConsentingStudents('9',users,[geo,maths],entries,scores,new Set(['A']),{examId:'math'})).toEqual([{rank:1,full_name:'Student A'}]);
  });
});
