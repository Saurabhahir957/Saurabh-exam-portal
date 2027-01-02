import { beforeEach, describe, expect, it } from 'vitest';
import { getDataService, resetLocalDevDatabase } from '@/services/dataService';
describe('Owner exam removal',()=>{
  beforeEach(()=>resetLocalDevDatabase());
  it('deletes an unused exam and its questions',async()=>{
    const svc=getDataService();
    await svc.login('admin.demo@saurabh-portal.local','Admin@1234');
    const exam=(await svc.listExams(true))[0];
    expect((await svc.listQuestions(exam.id)).length).toBeGreaterThan(0);
    const result=await svc.deleteExam(exam.id);
    expect(result.action).toBe('deleted');
    expect(await svc.getExamById(exam.id)).toBeNull();
    expect(await svc.listQuestions(exam.id)).toHaveLength(0);
  });
  it('archives an attempted exam without deleting the attempt, answers or result',async()=>{
    const svc=getDataService();
    await svc.login('student.demo@saurabh-portal.local','Student@1234');
    const {exam,attempt,questions}=await svc.joinExamByCode('SSC-GEOM-40');
    await svc.saveResponse(attempt.id,questions[0].id,{response:{value:'B'},is_answered:true});
    await svc.submitAttempt(attempt.id);
    await svc.logout();
    await svc.login('admin.demo@saurabh-portal.local','Admin@1234');
    const result=await svc.deleteExam(exam.id);
    expect(result.action).toBe('archived');
    expect(result.attempt_count).toBe(1);
    expect((await svc.getExamById(exam.id))?.status).toBe('archived');
    const detail=await svc.getResultDetail(attempt.id);
    expect(detail?.result.attempt_id).toBe(attempt.id);
    expect(detail?.responses[0]?.response.value).toBe('B');
    expect((await svc.listQuestions(exam.id)).length).toBe(questions.length);
  });
  it('rejects removal by students',async()=>{
    const svc=getDataService();
    await svc.login('student.demo@saurabh-portal.local','Student@1234');
    const exam=(await svc.listExams(false))[0];
    await expect(svc.deleteExam(exam.id)).rejects.toThrow();
    expect(await svc.getExamById(exam.id)).not.toBeNull();
  });
});
