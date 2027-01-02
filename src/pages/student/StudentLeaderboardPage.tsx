import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Award, RefreshCw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getDataService } from '@/services/dataService';
import { StandardSelect } from '@/components/StandardPicker';
import { LoadingPanel } from '@/components/LoadingPanel';
import { STANDARDS, standardLabel, standardOf } from '@/utils/standards';
import type { ClassRank } from '@/utils/classLeaderboard';

export function StudentLeaderboardPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const ownStandard = standardOf(user?.board_class);
  const requested = params.get('standard') ?? '';
  const [standard, setStandard] = useState(STANDARDS.includes(requested) ? requested : ownStandard);
  const [consent, setConsent] = useState<boolean | null>(null);
  const [rows, setRows] = useState<ClassRank[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState('');
  const eligible = Boolean(standard && standard === ownStandard);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError('');
    setRows([]);
    setConsent(null);
    const svc = getDataService();
    Promise.all([svc.getLeaderboardConsent(), eligible ? svc.listClassLeaderboard(standard) : Promise.resolve([])])
      .then(([allowed, ranks]) => { if (current) { setConsent(allowed); setRows(ranks); } })
      .catch(() => { if (current) setError('Could not load the leaderboard. Please retry.'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [standard, eligible, version, user?.id]);
  async function changeConsent() {
    if (consent === null || busy) return;
    setBusy(true); setNotice(''); setError('');
    try {
      await getDataService().setLeaderboardConsent(!consent);
      setConsent(!consent);
      setNotice(consent ? 'Your name and rank are now hidden.' : 'Your name and rank may now appear in your class leaderboard.');
      setRows([]);
      setVersion(v => v+1);
    } catch { setError('Could not save your privacy choice. Please try again.'); }
    finally { setBusy(false); }
  }

  return <div className="student-leaderboard">
    <div className="page-header">
      <div><h1>Class leaderboard</h1><p className="page-subtitle">See ranks of students who have chosen to appear in your standard.</p></div>
      <Link className="btn btn-secondary" to="/student/dashboard">Back to dashboard</Link>
    </div>
    <section className="card leaderboard-controls">
      <label className="form-label" htmlFor="leaderboard-standard">Select standard</label>
      <StandardSelect id="leaderboard-standard" value={standard} onChange={v => {setStandard(v);setNotice('');}}/>
      {!eligible && <p className="alert alert-info">You can view the leaderboard for your recorded standard only. <Link to="/student/profile">Check your profile</Link>.</p>}
      <div className="leaderboard-consent">
        <div><h3>Your privacy</h3><p className="muted-copy">Optional: allow classmates to see your full name and rank. Your marks, contact details and report remain private. You can hide your name at any time.</p></div>
        <button type="button" className="btn btn-secondary" aria-pressed={consent === true} onClick={() => void changeConsent()} disabled={consent === null || busy || loading}>{busy ? 'Saving…' : consent ? 'Hide my name and rank' : 'Show my name and rank'}</button>
      </div>
      {notice && <div className="alert alert-success" role="status">{notice}</div>}
      {error && <div className="alert alert-danger" role="alert">{error} <button type="button" className="btn btn-secondary btn-sm" onClick={() => setVersion(v => v+1)}>Retry</button></div>}
    </section>
    {eligible && <section className="card">
      <div className="card-header leaderboard-heading"><h2><Award size={21} aria-hidden="true"/> {standardLabel(standard)} rankings</h2><button type="button" className="btn btn-secondary btn-sm" disabled={loading || busy} onClick={() => setVersion(v => v+1)}><RefreshCw size={16}/> Refresh</button></div>
      <p className="muted-copy">Based on average of the best published result percentage per test. Equal averages share a rank.</p>
      {loading ? <LoadingPanel label="Loading ranks…"/> : error ? null : rows.length === 0 ? <p className="alert alert-info">No consenting students with published results yet.</p> : <div className="table-wrap"><table className="data-table leaderboard-table"><thead><tr><th scope="col">Rank</th><th scope="col">Student name</th></tr></thead><tbody>{rows.map((row,i) => <tr key={i}><td><span className={'rank-no'+(row.rank<=3?' rank-top':'')}>{row.rank}</span></td><td>{row.full_name}</td></tr>)}</tbody></table></div>}
    </section>}
  </div>;
}
