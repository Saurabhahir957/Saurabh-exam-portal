import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSupabaseClient } from '@/services/supabaseClient';
import { getDataService } from '@/services/dataService';
import { checkGoogleProvider, clearGoogleFlow, portalRoot, type GoogleFlow } from '@/services/googleOAuth';
import { isAdminRole } from '@/types/domain';
import { useAuth } from '@/context/AuthContext';

export const GoogleOAuthFlow: React.FC<{ phase: GoogleFlow; onDone: () => void }> = ({phase,onDone}) => {
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();
  const once = useRef(false);
  const [error,setError] = useState('');
  function returnToLogin() {
    clearGoogleFlow();
    onDone();
    navigate('/login',{replace:true});
  }
  useEffect(() => {
    if (once.current) return;
    once.current=true;
    void (async () => {
      try {
        if (phase==='failed') throw new Error('Google sign-in was cancelled or unsuccessful. Please try again.');
        const sb = getSupabaseClient();
        if (!sb) throw new Error('Google sign-in is available on the live portal.');
        if (phase==='start') {
          await checkGoogleProvider();
          const {data,error:oauthError} = await sb.auth.signInWithOAuth({
            provider:'google',
            options:{redirectTo:portalRoot(window.location.href),queryParams:{prompt:'select_account'},skipBrowserRedirect:true},
          });
          if (oauthError || !data.url) throw new Error('Google sign-in could not start. Please try again or use your existing login.');
          // SDK-generated authorization URL on the existing trusted Supabase origin.
          window.location.assign(data.url);
          return;
        }
        const {error:initError}=await sb.auth.initialize();
        if (initError || new URL(window.location.href).searchParams.has('code')) throw new Error('Google sign-in could not be verified. Please restart sign-in from the portal.');
        const session=await getDataService().getCurrentSession();
        if (!session) {
          await sb.auth.signOut({scope:'local'});
          throw new Error('Your account is not active or its profile is unavailable. Please contact the portal administrator.');
        }
        // Never create, overwrite or merge profiles here. Supabase Auth links verified
        // identities; roles and exam records continue to use the original profile ID.
        await refreshProfile();
        clearGoogleFlow();
        onDone();
        navigate(isAdminRole(session.user.role)?'/admin/dashboard':'/student/dashboard',{replace:true});
      } catch (err) {
        clearGoogleFlow();
        setError(err instanceof Error?err.message:'Google sign-in failed. Please try again.');
      }
    })();
    // The flow is consumed once per full-page OAuth journey, including in StrictMode.
  }, [phase,navigate,refreshProfile,onDone]);
  return <div className="page-container" style={{maxWidth:460}}>
    <div className="card" role={error?'alert':'status'}>
      <h1>{error?'Google sign-in unavailable':phase==='start'?'Connecting to Google':'Completing sign-in'}</h1>
      <p className="page-subtitle">{error || 'Please wait while we securely verify your account.'}</p>
      {error && <button type="button" className="btn btn-primary" style={{marginTop:'1rem'}} onClick={returnToLogin}>Return to sign in</button>}
    </div>
  </div>;
};
