import { useEffect, useRef, useState } from 'react';
import { getDataService, type ExamFullscreenState } from '@/services/dataService';
import type { Attempt, Exam, IntegrityEventType } from '@/types/domain';
import { BLUR_GRACE_MS, canRequestDesktopFullscreen, DEPARTURE_COUNT_MS, enterDesktopFullscreen, FULLSCREEN_GRACE_MS, HEARTBEAT_MS, isEditable, isPhoneOrTablet, narrowDesktopViewport, PHONE_BACKGROUND_REVIEW_MS, possibleMobileWindowResize, restrictedShortcut } from '@/utils/examGuard';

export function useExamGuard(exam:Exam|null, attempt:Attempt|null, onEnded:()=>void){
  const [mobile]=useState(()=>isPhoneOrTablet());
  const [fullscreenSupported]=useState(()=>canRequestDesktopFullscreen());
  const [fullscreen,setFullscreen]=useState(()=>Boolean(document.fullscreenElement));
  const [armed,setArmed]=useState(false);
  const [graceMs,setGraceMs]=useState<number|null>(null);
  const [notice,setNotice]=useState<string|null>(null);
  const [warningCount,setWarningCount]=useState(0);
  const [heartbeat,setHeartbeat]=useState<'connecting'|'online'|'retrying'>('connecting');
  const [background,setBackground]=useState(false);
  const [focusAway,setFocusAway]=useState(false);
  const [narrow,setNarrow]=useState(false);
  const [landscape,setLandscape]=useState(false);
  const onEndedRef=useRef(onEnded);onEndedRef.current=onEnded;
  const attemptId=attempt?.id, examId=exam?.id, status=attempt?.status, auto=exam?.auto_submit_on_violation;
  useEffect(()=>{
    if(!attemptId||!examId||status!=='in_progress')return;
    const service=getDataService();
    const desktop=fullscreenSupported&&!mobile;
    let active=true,ended=false,hiddenAt:number|null=null,hiddenReported=false,blurAt:number|null=null,blurReported=false;
    let hiddenTimer=0,blurTimer=0,fullTimer=0,resizeTimer=0,lastShortcut=0;
    let tickBusy=false,tickAgain=false,wasNarrow=false;
    let resetFullscreenGrace:'hidden'|'focus'|null=null;
    const orientation=()=>screen.orientation?.type?.startsWith('landscape')??(window.innerWidth>window.innerHeight);
    let previousLandscape=orientation();
    let referenceWidth=window.innerWidth,referenceHeight=window.innerHeight;
    let fullscreenArmed=desktop&&Boolean(document.fullscreenElement);
    setWarningCount(attempt?.integrity_warnings_count??0);
    setArmed(fullscreenArmed);
    setFullscreen(Boolean(document.fullscreenElement));
    setBackground(document.hidden);

    const report=async(type:IntegrityEventType,duration=0)=>{
      if(!active||ended)return;
      try{
        const count=await service.logIntegrityEvent(attemptId,examId,type,{duration_ms:duration});
        if(!active)return;
        setWarningCount(count);
        if(type==='visibility_hidden'&&duration>=DEPARTURE_COUNT_MS){
          setNotice(auto?'Page departure recorded ('+count+'/3). Three prolonged departures trigger automatic submission.':'Page departure recorded for examiner review.');
        }
        if(type==='visibility_hidden'&&duration<DEPARTURE_COUNT_MS)setNotice('Short background interruption recorded for review.');
        if(auto&&count>=3){void tick();}
      }catch{if(active)setNotice('Could not sync an integrity event. The server deadline remains active.');}
    };
    const clearFullTimer=()=>{window.clearTimeout(fullTimer);fullTimer=0;};
    async function tick(){
      if(!active||ended)return;
      if(tickBusy){tickAgain=true;return;}
      tickBusy=true;
      try{
        if(resetFullscreenGrace&&!document.hidden){
          const reason=resetFullscreenGrace;resetFullscreenGrace=null;
          await service.monitorExam(attemptId!,reason==='focus','unavailable');
          if(!active||ended)return;
        }
        const state:ExamFullscreenState=desktop&&document.hasFocus()?(document.fullscreenElement?'active':'inactive'):'unavailable';
        const result=await service.monitorExam(attemptId!,!document.hidden,state);
        if(!active||ended)return;
        setHeartbeat('online');setWarningCount(result.warning_count);
        if(result.status!=='in_progress'){
          ended=true;clearFullTimer();onEndedRef.current();return;
        }
        if(!document.hidden&&document.hasFocus()&&desktop&&!document.fullscreenElement&&fullscreenArmed){
          setGraceMs(result.fullscreen_grace_ms);
          if(result.fullscreen_grace_ms!==null&&result.fullscreen_grace_ms>0){
            clearFullTimer();fullTimer=window.setTimeout(()=>void tick(),result.fullscreen_grace_ms+100);
          }
        }else setGraceMs(null);
      }catch{if(active)setHeartbeat('retrying');}
      finally{
        tickBusy=false;
        if(active&&!ended&&tickAgain){tickAgain=false;void tick();}
      }
    }
    const fullChange=()=>{
      const full=Boolean(document.fullscreenElement);
      setFullscreen(full);clearFullTimer();
      if(!desktop)return;
      if(full){fullscreenArmed=true;setArmed(true);setGraceMs(null);setNotice(null);}
      else if(fullscreenArmed&&!document.hidden){
        setGraceMs(FULLSCREEN_GRACE_MS);
        setNotice('Fullscreen exited. Return to fullscreen within five seconds.');
      }
      void tick();
    };
    const reportHidden=()=>{
      if(hiddenAt===null||hiddenReported)return;
      const duration=Date.now()-hiddenAt;
      if(duration>=DEPARTURE_COUNT_MS){hiddenReported=true;void report('visibility_hidden',duration);}
    };
    const visibility=()=>{
      setBackground(document.hidden);
      if(document.hidden){
        if(hiddenAt!==null)return;
        hiddenAt=Date.now();hiddenReported=false;window.clearTimeout(blurTimer);clearFullTimer();
        setNotice('Exam left the foreground. Return to the exam. The server timer continues.');
        hiddenTimer=window.setTimeout(reportHidden,DEPARTURE_COUNT_MS+20);
      }else{
        window.clearTimeout(hiddenTimer);
        if(hiddenAt!==null&&!hiddenReported){
          const duration=Date.now()-hiddenAt;
          if(duration>=(mobile?PHONE_BACKGROUND_REVIEW_MS:BLUR_GRACE_MS))void report('visibility_hidden',duration);
        }
        if(hiddenAt!==null)resetFullscreenGrace='hidden';
        hiddenAt=null;hiddenReported=false;
      }
      void tick();
    };
    const blur=()=>{
      if(blurAt!==null)return;blurAt=Date.now();blurReported=false;
      clearFullTimer();void tick();
      blurTimer=window.setTimeout(()=>{
        if(document.hidden||blurAt===null||blurReported)return;
        blurReported=true;setFocusAway(true);setNotice('Window focus left the exam. Return to the exam window.');
        void report('window_blur',Date.now()-blurAt);
      },BLUR_GRACE_MS+20);
    };
    const focus=()=>{
      setFocusAway(false);
      window.clearTimeout(blurTimer);
      if(blurAt!==null&&!blurReported&&!document.hidden&&Date.now()-blurAt>=BLUR_GRACE_MS)void report('window_blur',Date.now()-blurAt);
      if(blurAt!==null&&!resetFullscreenGrace)resetFullscreenGrace='focus';
      blurAt=null;blurReported=false;void tick();
    };
    const checkViewport=()=>{
      const isLandscape=orientation();
      const rotated=!isEditable(document.activeElement)&&isLandscape!==previousLandscape;
      if(mobile&&rotated){
        previousLandscape=isLandscape;referenceWidth=window.innerWidth;referenceHeight=window.innerHeight;
        if(isLandscape)void report('orientation_change');
      }
      setLandscape(mobile&&isLandscape&&!isEditable(document.activeElement));
      const possible=mobile?possibleMobileWindowResize({width:window.innerWidth,height:window.innerHeight,referenceWidth,referenceHeight,editing:isEditable(document.activeElement),rotated}):
        narrowDesktopViewport(window.innerWidth,screen.availWidth||screen.width);
      if(mobile&&!isEditable(document.activeElement)&&!rotated){referenceWidth=Math.max(referenceWidth,window.innerWidth);referenceHeight=Math.max(referenceHeight,window.innerHeight);}
      setNarrow(possible);
      if(possible&&!wasNarrow){
        setNotice('Possible reduced-window layout. Maximize the exam window. This is a review signal, not proof of cheating.');
        void report('split_screen_resize');
      }
      wasNarrow=possible;
    };
    const resize=()=>{window.clearTimeout(resizeTimer);resizeTimer=window.setTimeout(checkViewport,650);};
    const blocked=(event:Event)=>{
      event.preventDefault();
      if(Date.now()-lastShortcut>10000){
        lastShortcut=Date.now();
        setNotice('Clipboard, printing and inspection shortcuts are restricted during this examination.');
        void report('restricted_shortcut');
      }
    };
    const keys=(event:KeyboardEvent)=>{if(restrictedShortcut(event))blocked(event);};
    const beforeUnload=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue='';};
    window.addEventListener('blur',blur);window.addEventListener('focus',focus);window.addEventListener('resize',resize);window.addEventListener('orientationchange',resize);
    window.addEventListener('beforeunload',beforeUnload);
    document.addEventListener('fullscreenchange',fullChange);document.addEventListener('visibilitychange',visibility);
    document.addEventListener('keydown',keys,true);
    for(const type of ['contextmenu','copy','cut','paste'])document.addEventListener(type,blocked,true);
    if(document.hidden)visibility();
    checkViewport();void tick();
    const interval=window.setInterval(()=>{void tick();checkViewport();},HEARTBEAT_MS);
    return ()=>{
      active=false;window.clearInterval(interval);clearFullTimer();window.clearTimeout(hiddenTimer);window.clearTimeout(blurTimer);window.clearTimeout(resizeTimer);
      window.removeEventListener('blur',blur);window.removeEventListener('focus',focus);window.removeEventListener('resize',resize);window.removeEventListener('orientationchange',resize);
      window.removeEventListener('beforeunload',beforeUnload);
      document.removeEventListener('fullscreenchange',fullChange);document.removeEventListener('visibilitychange',visibility);document.removeEventListener('keydown',keys,true);
      for(const type of ['contextmenu','copy','cut','paste'])document.removeEventListener(type,blocked,true);
    };
  },[attemptId,examId,status,auto,fullscreenSupported,mobile,attempt?.integrity_warnings_count]);
  const countdownActive=graceMs!==null&&graceMs>0;
  useEffect(()=>{
    if(!countdownActive)return;
    const id=window.setInterval(()=>setGraceMs(ms=>ms===null?null:Math.max(0,ms-100)),100);
    return ()=>window.clearInterval(id);
  },[countdownActive]);
  const requestFullscreen=async()=>{
    const ok=await enterDesktopFullscreen();
    if(!ok)setNotice('Fullscreen was unavailable or declined. Continue with the available integrity controls; contact your examiner if needed.');
    return ok;
  };
  return {mobile,fullscreenSupported,fullscreen,armed,graceMs,notice,warningCount,heartbeat,background,focusAway,narrow,landscape,requestFullscreen};
}
