import { useEffect,useState } from 'react';
import { Link } from 'react-router-dom';
import { getDataService,type SubmissionSummary } from '@/services/dataService';
import { useExamClock } from '@/hooks/useExamClock';

export function LiveExamControl(){
  const [items,setItems]=useState<SubmissionSummary[]>([]);
  const [updated,setUpdated]=useState<number|null>(null);
  const [error,setError]=useState('');
  const [examId,setExamId]=useState('all');
  const now=useExamClock();
  useEffect(()=>{
    let active=true;let pending=false;
    async function refresh(){
      if(pending||document.hidden)return;pending=true;
      try{const rows=await getDataService().listAllSubmissions();if(active){setItems(rows);setUpdated(Date.now());setError('');}}
      catch(e){if(active)setError(e instanceof Error?e.message:'Live status unavailable');}
      finally{pending=false;}
    }
    void refresh();const id=window.setInterval(()=>void refresh(),15000);
    return()=>{active=false;clearInterval(id);};
  },[]);
  const exams=[...new Map(items.map(s=>[s.exam.id,s.exam.title])).entries()];
  const rows=items.filter(s=>examId==='all'||s.exam.id===examId);
  const ongoing=rows.filter(s=>s.attempt.status==='in_progress');
  const status=(s:SubmissionSummary)=>{
    if(s.attempt.status!=='in_progress')return 'Submitted';
    if(!s.attempt.last_heartbeat_at)return 'Awaiting heartbeat';
    return now-Date.parse(s.attempt.last_heartbeat_at)>25000?'Heartbeat delayed':'Connected';
  };
  return <section className="card control-room" style={{marginBottom:'1.25rem'}}>
    <div className="card-header"><div><h2>Live exam control room</h2><p className="muted-copy">Refreshes every 15 seconds. Connection delays and integrity alerts require review.</p></div>
      <select aria-label="Filter control room by exam" className="form-control" style={{maxWidth:240}} value={examId} onChange={e=>setExamId(e.target.value)}><option value="all">All exams</option>{exams.map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></div>
    {error&&<p className="alert alert-warning">{error} — showing last available data.</p>}
    <div className="grid-3"><div><small>In progress</small><h2>{ongoing.length}</h2></div><div><small>Submitted</small><h2>{rows.length-ongoing.length}</h2></div><div><small>With integrity warnings</small><h2>{rows.filter(s=>s.integrityCount>0).length}</h2></div></div>
    <p className="muted-copy">{updated?'Last checked '+new Date(updated).toLocaleTimeString():'Loading live status…'}</p>
    {rows.length===0?<p>No attempts found.</p>:<div className="table-scroll"><table className="table"><thead><tr><th>Student</th><th>Exam</th><th>Connection / status</th><th>Time left</th><th>Warnings</th></tr></thead><tbody>{rows.slice(0,100).map(s=>{
      const active=s.attempt.status==='in_progress';const left=Math.max(0,Math.ceil((Date.parse(s.attempt.server_deadline_at)-now)/1000));
      return <tr key={s.attempt.id}><td>{s.student?.full_name||'Student'}</td><td>{s.exam.title}</td><td><span className={'badge '+(status(s)==='Connected'?'badge-success':status(s)==='Heartbeat delayed'?'badge-warning':'badge-muted')}>{status(s)}</span></td><td>{active?Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'—'}</td><td>{s.integrityCount} {!active&&<Link to="/admin/submissions">Review</Link>}</td></tr>;
    })}</tbody></table>{rows.length>100&&<p>Showing 100 most recent attempts. Choose an exam to narrow results.</p>}</div>}
  </section>;
}
