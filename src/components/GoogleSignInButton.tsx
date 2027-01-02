import React, { useState } from 'react';
import { beginGoogleFlow } from '@/services/googleOAuth';

export const GoogleSignInButton: React.FC<{ disabled?: boolean }> = ({ disabled }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  function start() {
    setBusy(true);
    setError('');
    try { beginGoogleFlow(); }
    catch { setError('Google sign-in could not start. Allow browser session storage, then try again.'); setBusy(false); }
  }
  return <div style={{ marginBottom: '1.15rem' }}>
    <button type="button" className="btn btn-secondary" style={{ width:'100%', minHeight:42 }} onClick={start} disabled={busy || disabled}>
      <span aria-hidden="true" style={{color:'#4285f4',fontWeight:800,fontSize:'1.2rem',lineHeight:1}}>G</span>
      {busy ? 'Opening Google…' : 'Continue with Google'}
    </button>
    <p className="form-hint" style={{margin:'.5rem 0 0',textAlign:'center'}}>Already registered? Choose the same verified email to keep your exam history.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div style={{display:'flex',alignItems:'center',gap:'.75rem',marginTop:'1rem',color:'var(--text-muted)',fontSize:'.84rem'}}>
      <span style={{flex:1,borderTop:'1px solid var(--border-color)'}}/>or use email and password<span style={{flex:1,borderTop:'1px solid var(--border-color)'}}/>
    </div>
  </div>;
};
