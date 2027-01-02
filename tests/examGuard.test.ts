import { afterEach, describe, expect, it, vi } from 'vitest';
import { HEARTBEAT_MS, FULLSCREEN_GRACE_MS, narrowDesktopViewport, possibleMobileWindowResize, restrictedShortcut } from '@/utils/examGuard';
import { getDataService, resetLocalDevDatabase } from '@/services/dataService';

afterEach(()=>{vi.useRealTimers();resetLocalDevDatabase();localStorage.clear();});
describe('strict exam controls',()=>{
  it('uses eight-second heartbeat and five-second grace',()=>{
    expect(HEARTBEAT_MS).toBe(8000);expect(FULLSCREEN_GRACE_MS).toBe(5000);
  });
  it('classifies narrow desktop windows without claiming cheating',()=>{
    expect(narrowDesktopViewport(879,1000)).toBe(true);
    expect(narrowDesktopViewport(880,1000)).toBe(false);
    expect(narrowDesktopViewport(0,1000)).toBe(false);
  });
  it('ignores mobile resize caused by editing or rotation',()=>{
    const size={width:390,height:380,referenceWidth:390,referenceHeight:800,editing:false,rotated:false};
    expect(possibleMobileWindowResize(size)).toBe(true);
    expect(possibleMobileWindowResize({...size,editing:true})).toBe(false);
    expect(possibleMobileWindowResize({...size,rotated:true})).toBe(false);
  });
  it('preserves server deadline and resets visible fullscreen grace when restored',async()=>{
    resetLocalDevDatabase();
    const service=getDataService();
    await service.login('admin.demo@saurabh-portal.local','Admin@1234');
    const exam=(await service.listExams(true))[0];
    await service.updateExam(exam.id,{auto_submit_on_violation:true});
    await service.logout();
    await service.login('student.demo@saurabh-portal.local','Student@1234');
    const {attempt}=await service.joinExamByCode('SSC-GEOM-40');
    vi.useFakeTimers();
    const start=Date.now();
    await service.monitorExam(attempt.id,true,'active');
    expect((await service.monitorExam(attempt.id,true,'inactive')).fullscreen_grace_ms).toBe(5000);
    vi.setSystemTime(start+3000);
    expect((await service.monitorExam(attempt.id,true,'inactive')).fullscreen_grace_ms).toBe(2000);
    expect((await service.monitorExam(attempt.id,true,'active')).fullscreen_grace_ms).toBeNull();
    expect((await service.getAttemptSession(attempt.id)).attempt.server_deadline_at).toBe(attempt.server_deadline_at);
    await service.monitorExam(attempt.id,true,'inactive');
    vi.setSystemTime(start+8100);
    const result=await service.monitorExam(attempt.id,true,'inactive');
    expect(result.status).not.toBe('in_progress');
  });
  it('does not submit when switching background or losing heartbeat alone',async()=>{
    resetLocalDevDatabase();
    const service=getDataService();
    await service.login('admin.demo@saurabh-portal.local','Admin@1234');
    const exam=(await service.listExams(true))[0];
    await service.updateExam(exam.id,{auto_submit_on_violation:true});
    await service.logout();
    await service.login('student.demo@saurabh-portal.local','Student@1234');
    const {attempt}=await service.joinExamByCode('SSC-GEOM-40');
    vi.useFakeTimers();
    const now=Date.now();
    await service.monitorExam(attempt.id,true,'active');
    await service.monitorExam(attempt.id,false,'unavailable');
    vi.setSystemTime(now+25000);
    const result=await service.monitorExam(attempt.id,true,'inactive');
    expect(result.status).toBe('in_progress');
    expect(result.fullscreen_grace_ms).toBe(5000);
  });
  it('restricts shortcuts but preserves selection in answer inputs',()=>{
    const fields={key:'a',ctrlKey:true,metaKey:false,shiftKey:false,altKey:false,target:null};
    expect(restrictedShortcut(fields)).toBe(true);
    expect(restrictedShortcut({...fields,target:document.createElement('textarea')})).toBe(false);
    expect(restrictedShortcut({...fields,key:'v'})).toBe(true);
    expect(restrictedShortcut({...fields,key:'F12',ctrlKey:false})).toBe(true);
    expect(restrictedShortcut({...fields,key:'Tab',ctrlKey:false,altKey:true})).toBe(false);
  });
});
