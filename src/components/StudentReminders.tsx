import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { getDataService } from '@/services/dataService';
import { standardOf,examMatchesStandard,examAvailability } from '@/utils/standards';
import { useExamClock } from '@/hooks/useExamClock';
import type { Exam,ExamResult,CertificateRecord } from '@/types/domain';

export function StudentReminders(){
  const {user}=useAuth();
  const now=useExamClock();
  const [data,setData]=useState<{exams:Exam[];results:ExamResult[];certificates:CertificateRecord[]}|null>(null);
  const [error,setError]=useState('');
  useEffect(()=>{
    let alive=true;let pending=false;
    async function load(){
      if(pending||document.hidden)return;pending=true;
      try{
        const svc=getDataService();const [exams,results,certificates]=await Promise.all([svc.listExams(false),svc.listStudentResults(),svc.listCertificates()]);
        if(alive){setData({exams,results,certificates});setError('');}
      }catch(e){if(alive)setError(e instanceof Error?e.message:'Reminders unavailable');}
      finally{pending=false;}
    }
    void load();const id=window.setInterval(()=>void load(),60000);
    return()=>{alive=false;clearInterval(id);};
  },[user?.id]);
  if(!data)return error?<div className="alert alert-warning">{error}</div>:null;
  const standard=standardOf(user?.board_class);
  const within=(date:string|null|undefined,days=7)=>Boolean(date&&Date.parse(date)>=now-days*86400000&&Date.parse(date)<=now);
  const exams=data.exams.filter(e=>examMatchesStandard(e,standard)&&e.status==='published'&&(examAvailability(e,now)==='open'||(e.start_at&&Date.parse(e.start_at)>now&&Date.parse(e.start_at)<now+7*86400000))).sort((a,b)=>Date.parse(a.start_at||'1970-01-01')-Date.parse(b.start_at||'1970-01-01'));
  const results=data.results.filter(r=>r.evaluation_status==='published'&&within(r.published_at));
  const certs=data.certificates.filter(c=>c.status==='active'&&within(c.issued_at));
  return <section className="card" style={{marginBottom:'1rem'}}>
    <h2>My exam reminders</h2><p className="muted-copy">Your class, recent results and certificates. Updated while this page is open.</p>
    {error&&<p className="muted-copy">Showing last available reminders.</p>}
    {!exams.length&&!results.length&&!certs.length?<p>No recent or upcoming updates.</p>:<ul className="reminder-list">
      {exams.map(e=><li key={e.id}><Link to={'/student/join?standard='+standard+'&code='+encodeURIComponent(e.exam_code)}>{e.title}</Link><span>{examAvailability(e,now)==='open'?'Open now':new Date(e.start_at!).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST'}</span></li>)}
      {results.map(r=><li key={r.attempt_id}><Link to={'/student/results?attempt='+r.attempt_id}>{r.exam_title||'Examination'} — result published</Link><span>Open marksheet</span></li>)}
      {certs.map(c=><li key={c.id}><Link to="/student/certificates">{c.exam_title} — certificate available</Link><span>View certificate</span></li>)}
    </ul>}
  </section>;
}
