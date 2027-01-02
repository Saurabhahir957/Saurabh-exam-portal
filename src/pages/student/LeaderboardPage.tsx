import { useEffect, useState } from 'react';
import { StandardSelect } from '@/components/StandardPicker';
import { getSupabaseClient } from '@/services/supabaseClient';
import { standardLabel } from '@/utils/standards';
type Entry = { rank: number; full_name: string };
export function LeaderboardPage() {
  const [standard, setStandard] = useState('');
  const [rows, setRows] = useState<Entry[]>([]);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    if (!standard) { setRows([]); setState('idle'); return; }
    setRows([]); setState('loading');
    const client = getSupabaseClient();
    if (!client) { setState('error'); return; }
    void (async () => {
      try {
        const { data, error } = await client.rpc('get_class_leaderboard', { p_standard: standard });
        if (error) throw error;
        if (!cancelled) { setRows((data ?? []) as Entry[]); setState('ready'); }
      } catch { if (!cancelled) setState('error'); }
    })();
    return () => { cancelled = true; };
  }, [standard, retry]);
  return <div>
    <div className="page-header"><div><h1>Leaderboard</h1><p className="page-subtitle">Select a standard to view rankings.</p></div></div>
    <section className="card">
      <label className="form-label" htmlFor="rank-standard">Select standard</label>
      <StandardSelect id="rank-standard" value={standard} onChange={setStandard}/>
      <div aria-live="polite" style={{marginTop:'1rem'}}>
        {state === 'loading' && <p>Loading rankings…</p>}
        {state === 'error' && <div role="alert"><p>Rankings are unavailable right now.</p><button type="button" className="btn btn-secondary" onClick={() => setRetry(v => v + 1)}>Try again</button></div>}
        {state === 'ready' && <><h2>{standardLabel(standard)} rankings</h2>{rows.length === 0 ? <p>No published rankings yet.</p> :
          <div style={{overflowX:'auto'}}><table className="leaderboard-table"><thead><tr><th scope="col">Rank</th><th scope="col">Full name</th></tr></thead><tbody>
            {rows.map((row, i) => <tr key={i}><td>{row.rank}</td><td>{row.full_name}</td></tr>)}
          </tbody></table></div>}</>}
      </div>
      <p className="muted-copy">Only approved participants with published results are included. Rankings use the average of each participant's best result per exam.</p>
    </section>
  </div>;
}
