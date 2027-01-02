import { chapterPerformance } from '@/utils/chapterPerformance';
import { LoadingPanel } from '@/components/LoadingPanel';
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, Download, FileText } from 'lucide-react';
import { MathText } from '@/components/MathText';
import { PrintPreview, QuestionPaper } from '@/components/PrintPreview';
import { getDataService } from '@/services/dataService';
import { canDownloadStudentPaper, responseText } from '@/utils/standards';
import type { Exam, ExamResult, Question, StudentResponse, ConstructionSubmission } from '@/types/domain';

interface ResultDetail {
  result:ExamResult;exam:Exam;questions:Question[];responses:StudentResponse[];constructions:ConstructionSubmission[];
}

const ResultReport:React.FC<{detail:ResultDetail}>=({detail})=>{
  const {result:r,exam,questions,responses,constructions}=detail;
  const byId=new Map(responses.map(response=>[response.question_id,response]));
  return <article className="result-report paper-sheet">
    <header className="report-heading">
      <div><p>SAURABH EXAM PORTAL</p><h1>Examination result</h1><h2>{exam.title}</h2><span>{exam.board} · {exam.class_level} · {exam.subject}</span></div>
      <span className={'badge '+(r.passed?'badge-success':'badge-warning')}>{r.passed?'PASSED':'NEEDS IMPROVEMENT'}</span>
    </header>
    <div className="report-identity">
      <div><small>Student name</small><strong>{r.student_name||'Student'}</strong></div>
      <div><small>Roll / seat number</small><strong>{r.roll_number||'Not assigned'}</strong></div>
      <div><small>Published on</small><strong>{r.published_at?new Date(r.published_at).toLocaleDateString():'—'}</strong></div>
      <div><small>Time taken</small><strong>{Math.floor(r.time_taken_seconds/60)}m {r.time_taken_seconds%60}s</strong></div>
    </div>
    <div className="report-score-grid">
      <div className="report-score"><small>Total score</small><strong>{r.marks} <span>/ {r.total_marks}</span></strong><div className="score-track" role="progressbar" aria-label="Score percentage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100,Math.max(0,r.percentage))}><span style={{width:Math.min(100,Math.max(0,r.percentage))+'%'}}/></div></div>
      <div className="report-metric"><small>Percentage</small><strong>{r.percentage}%</strong></div>
      <div className="report-metric"><small>Passing marks</small><strong>{exam.passing_marks}</strong></div>
      {r.grade&&<div className="report-metric"><small>Grade</small><strong>{r.grade}</strong></div>}
    </div>
    <div className="report-counts performance-breakdown">
      <div><span>Correct</span><strong>{r.correct_count}</strong></div>
      <div><span>Incorrect</span><strong>{r.incorrect_count}</strong></div>
      <div><span>Unanswered</span><strong>{r.unanswered_count}</strong></div>
    </div>
    {r.admin_feedback&&<section className="report-feedback"><h3>Examiner feedback</h3><p>{r.admin_feedback}</p></section>}
    {questions.length>0&&<section className="chapter-insights">
      <h2 className="report-section-heading">Chapter-wise performance</h2>
      <p>Start your revision with the lowest scoring chapters.</p>
      {chapterPerformance(questions,responses).map(c=><div className="chapter-row" key={c.chapter}>
        <div><strong>{c.chapter}</strong><span>{Number(c.earned.toFixed(2))} / {c.possible} · {c.percent}%</span></div>
        <div className="score-track" role="progressbar" aria-label={c.chapter} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.max(0,Math.min(100,c.percent))}><span style={{width:Math.max(0,Math.min(100,c.percent))+'%'}}/></div>
        <small>{c.percent<50?'Revise the basics':c.percent<75?'Practise more questions':'Strong performance'}</small>
      </div>)}
    </section>}
    <h2 className="report-section-heading">Question-wise performance</h2>
    {questions.length===0?<p>No question-wise details are available.</p>:questions.map((q,i)=>{
      const response=byId.get(q.id);
      const awarded=response?.awarded_marks??response?.manual_marks??response?.auto_marks??0;
      const construction=constructions.find(c=>c.question_id===q.id);
      const label=!response?.is_answered&&!construction?'Unanswered':awarded>=q.marks?'Full marks':awarded>0?'Partial marks':'No marks';
      return <section className="report-question" key={q.id}>
        <div className="report-question-head"><strong>Q{i+1}. {q.title}</strong><span className={'badge '+(awarded>=q.marks?'badge-success':'badge-muted')}>{awarded} / {q.marks} · {label}</span></div>
        <p className="paper-prose"><MathText text={q.prompt}/></p>
        <div className="report-answer"><small>Your submitted answer</small><div className="paper-prose"><MathText text={construction?'Construction submitted':responseText(q,response)}/></div>
          {construction?.preview_svg&&<img className="paper-diagram" alt="Your construction" src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(construction.preview_svg)}/>}
          {construction?.uploaded_image_path&&<img className="paper-diagram" src={construction.uploaded_image_path} alt="Your uploaded construction"/>}
        </div>
        {response?.evaluator_comment&&<p className="report-comment"><strong>Feedback:</strong> {response.evaluator_comment}</p>}
      </section>;
    })}
    <footer className="paper-footer">Private student result · {r.attempt_id}</footer>
  </article>;
};

export const StudentResultsPage:React.FC=()=>{
  const [searchParams,setSearchParams]=useSearchParams();
  const selectedAttempt=searchParams.get('attempt');
  const [results,setResults]=useState<ExamResult[]>([]);
  const [detail,setDetail]=useState<ResultDetail|null>(null);
  const [loading,setLoading]=useState(true);
  const [detailLoading,setDetailLoading]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [print,setPrint]=useState<'result'|'paper'|null>(null);
  const [recheckBusy,setRecheckBusy]=useState(false);
  useEffect(()=>{
    let active=true;
    async function refresh(){
      try{const list=await getDataService().listStudentResults();if(active)setResults(list);}
      catch(err){if(active)setError(err instanceof Error?err.message:'Unable to load results.');}
      finally{if(active)setLoading(false);}
    }
    void refresh();const timer=window.setInterval(refresh,20000);
    return ()=>{active=false;window.clearInterval(timer);};
  },[]);
  const selectedStatus=results.find(r=>r.attempt_id===selectedAttempt)?.evaluation_status;
  useEffect(()=>{
    setDetail(null);setNotice('');setPrint(null);
    if(!selectedAttempt)return;
    if(selectedStatus&&selectedStatus!=='published'){setDetailLoading(false);return;}
    let active=true;setDetailLoading(true);setError('');
    getDataService().getResultDetail(selectedAttempt).then(d=>{
      if(!active)return;
      if(d?.result.evaluation_status==='published')setDetail(d);
      else if(selectedStatus==='published')setError('Published report is unavailable. Please refresh.');
    }).catch(err=>{if(active)setError(err instanceof Error?err.message:'Unable to open result.');})
      .finally(()=>{if(active)setDetailLoading(false);});
    return ()=>{active=false;};
  },[selectedAttempt,selectedStatus]);
  async function recheck(){
    if(!detail)return;
    const reason=window.prompt('Enter the reason for rechecking this result:');
    if(!reason?.trim())return;
    setRecheckBusy(true);setNotice('');setError('');
    try{await getDataService().submitRecheckingRequest(detail.result.attempt_id,reason.trim());setNotice('Rechecking request submitted.');}
    catch(err){setError(err instanceof Error?err.message:'Could not submit rechecking request.');}
    finally{setRecheckBusy(false);}
  }
  if (loading) return <LoadingPanel label="Loading results…"/>;
  return <div className="results-page">
    {error&&<div className="alert alert-danger" role="alert">{error}</div>}
    {notice&&<div className="alert alert-success" role="status">{notice}</div>}
    {selectedAttempt?<>
      <button className="btn btn-secondary btn-sm" type="button" onClick={()=>{setSearchParams({});setError('');}}><ArrowLeft size={14}/> All results</button>
      {detailLoading?<div className="card" style={{marginTop:'1rem'}}>Loading your report…</div>:detail&&detail.result.attempt_id===selectedAttempt?<>
        <div className="result-actions">
          <button className="btn btn-primary" type="button" onClick={()=>setPrint('result')}><Download size={15}/> Result PDF</button>
          {canDownloadStudentPaper(detail.exam,detail.result.evaluation_status)?<button type="button" className="btn btn-secondary" onClick={()=>setPrint('paper')}><FileText size={15}/> Question paper PDF</button>:<span className="muted-copy">Question paper PDF available after the examiner closes the test.</span>}
          <button className="btn btn-secondary" disabled={recheckBusy} type="button" onClick={()=>void recheck()}>Request rechecking</button>
        </div>
        <ResultReport detail={detail}/>
        {print&&<PrintPreview title={print==='result'?'Result report':'Question paper'} onClose={()=>setPrint(null)}>
          {print==='result'?<ResultReport detail={detail}/>:<QuestionPaper exam={detail.exam} questions={detail.questions}/>}
        </PrintPreview>}
      </>:<div className="card" style={{marginTop:'1rem'}}>{selectedStatus&&selectedStatus!=='published'?'Your result is being evaluated. This page updates automatically.':'No published report found for this attempt.'}</div>}
    </>:<>
      <div className="page-header"><div><h1>My results</h1><p className="page-subtitle">Open a published result for your complete marksheet and answer review.</p></div></div>
      {results.length===0?<div className="card">No examination results yet.</div>:<div className="result-list">
        {results.map(r=><article key={r.attempt_id} className="card result-list-card">
          <div className="result-list-top"><span className={'result-status-icon '+(r.evaluation_status==='published'?'published':'')}>{r.evaluation_status==='published'?<CheckCircle2 size={20}/>:<Clock size={20}/>}</span>
            <div><h2>{r.exam_title||'Examination'}</h2><span className="muted-copy">{r.evaluation_status==='published'?'Published':'Awaiting evaluation / publication'}</span></div>
          </div>
          {r.evaluation_status==='published'?<><div className="result-list-score"><strong>{r.marks} / {r.total_marks}</strong><span>{r.percentage}%</span><span className={'badge '+(r.passed?'badge-success':'badge-warning')}>{r.passed?'Passed':'Needs improvement'}</span></div>
            <button className="btn btn-primary" type="button" onClick={()=>setSearchParams({attempt:r.attempt_id})}>View complete result</button></>:<p className="muted-copy">Your score will appear when the result is published.</p>}
        </article>)}
      </div>}
    </>}
  </div>;
};
