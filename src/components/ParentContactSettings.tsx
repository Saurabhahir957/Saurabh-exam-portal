import { useEffect, useState } from 'react';
import { getSupabaseClient } from '@/services/supabaseClient';
export function ParentContactSettings() {
  const [phone,setPhone] = useState('');
  const [whatsapp,setWhatsapp] = useState('');
  const [ranking,setRanking] = useState(false);
  const [enabled,setEnabled] = useState(false);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [message,setMessage] = useState('');
  useEffect(() => {
    let active = true;
    const client = getSupabaseClient();
    if (!client) { setMessage('Parent contact settings require a live connection.'); setLoading(false); return; }
    void (async () => {
      try {
        const {data,error} = await client.from('student_sharing_preferences').select('parent_phone,parent_whatsapp,whatsapp_requested,leaderboard_requested').maybeSingle();
        if (error) throw error;
        if (active && data) { setPhone(data.parent_phone ?? ''); setWhatsapp(data.parent_whatsapp ?? ''); setEnabled(data.whatsapp_requested); setRanking(data.leaderboard_requested); }
      } catch { if (active) setMessage('Settings could not be loaded.'); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, []);
  async function save() {
    const client=getSupabaseClient(); if (!client) return;
    const p=phone.replace(/[\s()-]/g,''); const w=whatsapp.replace(/[\s()-]/g,'');
    if ((p && !/^\+[1-9]\d{7,14}$/.test(p)) || (w && !/^\+[1-9]\d{7,14}$/.test(w)) || (enabled && !w)) {
      setMessage('Enter a valid number with country code, for example +91 followed by the 10-digit number.'); return;
    }
    setSaving(true); setMessage('');
    try {
      const {error}=await client.rpc('save_student_sharing_preferences',{p_phone:p||null,p_whatsapp:w||null,p_whatsapp_requested:enabled,p_leaderboard_requested:ranking});
      if(error) throw error;
      setMessage('Preferences saved. Parent verification and consent are required before delivery or public ranking.');
    } catch {setMessage('Could not save settings. Please try again.');}
    finally {setSaving(false);}
  }
  return <section className="card" style={{marginTop:'1rem'}}>
    <h2>Parent contact and sharing</h2>
    <p className="muted-copy">Contact numbers are private. Results are sent only after publication and verified parent permission.</p>
    <fieldset disabled={loading || saving} style={{border:0,padding:0,margin:0}}>
      <div className="form-group"><label className="form-label" htmlFor="parent-phone">Parent contact number</label><input id="parent-phone" type="tel" autoComplete="off" className="form-control" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+91"/></div>
      <div className="form-group"><label className="form-label" htmlFor="parent-wa">Parent WhatsApp number</label><input id="parent-wa" type="tel" autoComplete="off" className="form-control" value={whatsapp} onChange={e=>setWhatsapp(e.target.value)} placeholder="+91"/></div>
      <label style={{display:'flex',gap:'.5rem',marginBottom:'.75rem'}}><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/> Request result images on parent WhatsApp</label>
      <label style={{display:'flex',gap:'.5rem',marginBottom:'.75rem'}}><input type="checkbox" checked={ranking} onChange={e=>setRanking(e.target.checked)}/> Request inclusion of my full name and rank on the leaderboard</label>
      <button type="button" className="btn btn-primary" onClick={()=>void save()}> {saving?'Saving…':'Save sharing preferences'} </button>
    </fieldset>
    {message && <p role="status">{message}</p>}
  </section>;
}
