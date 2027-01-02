import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, RefreshCw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getDataService } from '@/services/dataService';
import { StandardSelect } from '@/components/StandardPicker';
import { LoadingPanel } from '@/components/LoadingPanel';
import { STANDARDS, standardLabel, standardOf } from '@/utils/standards';
import { catalogSubjects, subjectKey, type ClassRank, type RankingCatalogEntry } from '@/utils/classLeaderboard';

const displayDate = (date: string) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

export function StudentLeaderboardPage() { return <RankingHistoryPage adminMode={false}/>; }
export function AdminLeaderboardPage() { return <RankingHistoryPage adminMode/>; }

function RankingHistoryPage({ adminMode }: { adminMode: boolean }) {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const ownStandard = standardOf(user?.board_class);
  const requested = params.get('standard') ?? '';
  const [standard, setStandard] = useState(STANDARDS.includes(requested) ? requested : adminMode ? '' : ownStandard);
  const [subject, setSubject] = useState('');
  const [examId, setExamId] = useState('');
  const [catalog, setCatalog] = useState<RankingCatalogEntry[]>([]);
  const [consent, setConsent] = useState<boolean | null>(null);
  const [visibleOnly, setVisibleOnly] = useState(!adminMode);
  const [rows, setRows] = useState<ClassRank[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [rankLoading, setRankLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [catalogError, setCatalogError] = useState('');
  const [rankError, setRankError] = useState('');
  const [consentError, setConsentError] = useState('');
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState('');
  const eligible = Boolean(standard && (adminMode || standard === ownStandard));
  const subjects = useMemo(() => catalogSubjects(catalog),[catalog]);
  const tests = useMemo(() => catalog.filter(e => !subject || subjectKey(e.subject) === subjectKey(subject)),[catalog,subject]);
  const selectedTest = tests.find(e => e.exam_id === examId);

  useEffect(() => {
    if (adminMode) return;
    let current = true;
    getDataService().getLeaderboardConsent().then(allowed => { if (current) {setConsent(allowed);setConsentError('');} })
      .catch(() => { if (current) setConsentError('Could not load your privacy choice. Refresh to retry.'); });
    return () => {current=false;};
  }, [adminMode,user?.id,version]);

  useEffect(() => {
    let current = true;
    setCatalog([]); setRows([]); setCatalogError('');
    if (!eligible) {setCatalogLoading(false);return;}
    setCatalogLoading(true);
    getDataService().listRankingCatalog(standard).then(entries => {
      if (current) {
        setCatalog(entries);
        setSubject(old => !old || entries.some(e => subjectKey(e.subject)===subjectKey(old)) ? old : '');
        setExamId(old => !old || entries.some(e => e.exam_id===old) ? old : '');
      }
    }).catch(() => {if(current)setCatalogError('Could not load published tests. Refresh to retry.');})
      .finally(() => {if(current)setCatalogLoading(false);});
    return () => {current=false;};
  }, [standard,eligible,version,user?.id]);

  useEffect(() => {
    let current = true;
    setRows([]); setRankError('');
    if (!eligible || catalogLoading || !catalog.length || (examId && !selectedTest)) {setRankLoading(false);return;}
    setRankLoading(true);
    getDataService().listRankingHistory({standard,subject:subject || undefined,examId:examId || undefined,visibleOnly:adminMode ? visibleOnly : true})
      .then(ranks => {if(current)setRows(ranks);})
      .catch(() => {if(current)setRankError('Could not load rankings. Refresh to retry.');})
      .finally(() => {if(current)setRankLoading(false);});
    return () => {current=false;};
  }, [standard,subject,examId,selectedTest,catalogLoading,catalog,eligible,visibleOnly,adminMode,user?.id]);

  async function changeConsent() {
    if (consent === null || busy) return;
    setBusy(true);setNotice('');setConsentError('');
    try {
      await getDataService().setLeaderboardConsent(!consent);
      setConsent(!consent);
      setNotice(consent ? 'Your name and rank are hidden from classmates.' : 'Your name and rank may now appear in your class rankings.');
      setRows([]);setVersion(v => v+1);
    } catch {setConsentError('Could not save your privacy choice. Please try again.');}
    finally {setBusy(false);}
  }
  function changeStandard(value: string) {
    setStandard(value);setSubject('');setExamId('');setRows([]);setCatalog([]);setNotice('');
  }
  function changeSubject(value: string) {
    setSubject(value);
    setExamId(value ? catalog.find(test=>subjectKey(test.subject)===subjectKey(value))?.exam_id ?? '' : '');
    setRows([]);
  }
  const loading = catalogLoading || rankLoading;
  const title = selectedTest?.exam_title || (subject ? subject+' overall rankings' : standardLabel(standard)+' overall rankings');

  return <div className="student-leaderboard">
    <div className="page-header">
      <div><h1>{adminMode ? 'Ranking history' : 'Class leaderboard'}</h1><p className="page-subtitle">{adminMode ? 'View published test rankings across standards, including previous examinations.' : 'Choose a subject or a previously held test to view your class rankings.'}</p></div>
      <Link className="btn btn-secondary" to={adminMode?'/admin/dashboard':'/student/dashboard'}>Back to dashboard</Link>
    </div>
    <section className="card leaderboard-controls">
      <div className="ranking-filters">
        <div><label className="form-label" htmlFor="leaderboard-standard">Standard</label><StandardSelect id="leaderboard-standard" value={standard} onChange={changeStandard}/></div>
        <div><label className="form-label" htmlFor="leaderboard-subject">Subject</label><select className="form-control" id="leaderboard-subject" value={subject} disabled={!eligible || catalogLoading || !subjects.length} onChange={e=>changeSubject(e.target.value)}><option value="">All published subjects</option>{subjects.map(s=><option key={subjectKey(s)} value={s}>{s}</option>)}</select></div>
        <div><label className="form-label" htmlFor="leaderboard-test">Test / history</label><select className="form-control" id="leaderboard-test" value={examId} disabled={!eligible || catalogLoading || !tests.length} onChange={e=>{setExamId(e.target.value);setRows([]);}}><option value="">All matching tests</option>{tests.map(test=><option key={test.exam_id} value={test.exam_id}>{test.exam_title} — {displayDate(test.published_at)}</option>)}</select></div>
      </div>
      {standard && !eligible && <p className="alert alert-info">You can view only your recorded standard. <Link to="/student/profile">Check your profile</Link>.</p>}
      {eligible && !catalogLoading && !!catalog.length && <p className="muted-copy ranking-catalog-note">{tests.length} published {tests.length===1?'test':'tests'} · latest first. Only subjects with published results appear here.</p>}
      {adminMode ? <label className="ranking-visibility"><input type="checkbox" checked={visibleOnly} onChange={e=>{setRows([]);setVisibleOnly(e.target.checked);}}/><span><strong>Student-visible names only</strong><small>Unchecked shows confidential rankings for all students with published results. Checked uses the same opt-in rule as the student leaderboard.</small></span></label> : <div className="leaderboard-consent">
        <div><h3>Your privacy</h3><p className="muted-copy">Share your full name and rank with classmates only if you choose. Marks, contact details and reports stay private.</p></div>
        <button type="button" className="btn btn-secondary" aria-pressed={consent===true} onClick={()=>void changeConsent()} disabled={consent===null || busy}>{busy?'Saving…':consent?'Hide my name and rank':'Show my name and rank'}</button>
      </div>}
      {notice && <div className="alert alert-success" role="status">{notice}</div>}
      {consentError && <div className="alert alert-danger" role="alert">{consentError}</div>}
      {catalogError && <div className="alert alert-danger" role="alert">{catalogError}</div>}
      {(catalogError || consentError) && <button type="button" className="btn btn-secondary" onClick={()=>setVersion(v=>v+1)}>Retry</button>}
    </section>
    {eligible ? <section className="card">
      <div className="card-header leaderboard-heading"><h2><Award size={21} aria-hidden="true"/> {title}</h2><button type="button" className="btn btn-secondary btn-sm" disabled={loading || busy} onClick={()=>setVersion(v=>v+1)}><RefreshCw size={16}/> Refresh</button></div>
      {selectedTest ? <p className="muted-copy">{selectedTest.subject} · Results published {displayDate(selectedTest.published_at)} · Best published attempt</p> : <p className="muted-copy">Average of each student's best published result per matching test. Equal averages share a rank.</p>}
      {loading ? <LoadingPanel label="Loading rankings…"/> : rankError ? <div className="alert alert-danger" role="alert">{rankError} <button className="btn btn-secondary btn-sm" onClick={()=>setVersion(v=>v+1)}>Retry</button></div> : catalogError ? null : !catalog.length ? <p className="alert alert-info">No tests with published results for this standard yet.</p> : !rows.length ? <p className="alert alert-info">{adminMode && !visibleOnly?'No published results match these filters.':'No consenting students with published results in this selection yet.'}</p> : <div className="table-wrap"><table className="data-table leaderboard-table"><thead><tr><th scope="col">Rank</th><th scope="col">Student name</th></tr></thead><tbody>{rows.map((row,i)=><tr key={i}><td><span className={'rank-no'+(row.rank<=3?' rank-top':'')}>{row.rank}</span></td><td>{row.full_name}</td></tr>)}</tbody></table></div>}
    </section> : !standard && <p className="alert alert-info">Select a standard to view ranking history.</p>}
  </div>;
}
