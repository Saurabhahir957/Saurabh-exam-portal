import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, HelpCircle, Lock, ShieldAlert } from 'lucide-react';

export const PrivacyPolicyPage: React.FC = () => (
  <div className="page-container" style={{ maxWidth: 820 }}>
    <div className="card">
      <h1>Privacy Policy</h1>
      <p className="page-subtitle" style={{ marginBottom: '1rem' }}>
        SAURABH EXAM PORTAL — Data Minimization &amp; Candidate Privacy Notice
      </p>
      <h3>1. Data Collected</h3>
      <p>
        We collect only the information necessary for academic assessment: candidate name, email address, optional roll
        number, class/board, examination responses, geometric construction submissions, and result records.
      </p>
      <h3>2. Integrity Monitoring Transparency</h3>
      <p>
        During active examinations, the portal records browser-reported page departures, fullscreen and focus changes,
        possible reduced-window layouts, orientation changes, blocked shortcut reports, and gaps in server heartbeats.
        These signals can have innocent causes and are not proof of cheating. We never access webcams, microphones,
        clipboard contents, screenshots, local files, or other applications. Monitoring stops when the attempt ends.
      </p>
      <h3>3. Data Access &amp; Security</h3>
      <p>
        Student records and results are isolated by Row Level Security. Answer keys are never exposed to candidates
        before authorized result publication.
      </p>
    </div>
  </div>
);

export const TermsOfUsePage: React.FC = () => (
  <div className="page-container" style={{ maxWidth: 820 }}>
    <div className="card">
      <h1>Terms of Use</h1>
      <p className="page-subtitle" style={{ marginBottom: '1rem' }}>
        Academic Conduct &amp; Platform Usage Guidelines
      </p>
      <h3>1. Academic Honesty</h3>
      <p>
        Candidates must complete assessments independently unless explicitly permitted. Integrity events are reviewed
        fairly by faculty and do not automatically establish misconduct.
      </p>
      <h3>2. Examination Timing</h3>
      <p>
        Examination timers are server-authoritative. Refreshing the browser does not reset remaining time. Answers are
        automatically saved and submitted when time expires. Where enabled and disclosed before the test, three prolonged page departures
        or five seconds outside an activated desktop fullscreen session can submit an attempt. The server timer does not pause on interruptions.
      </p>
      <h3>3. Evaluation &amp; Re-evaluation</h3>
      <p>
        Objective questions are evaluated automatically; proofs, descriptive answers, and geometric constructions are
        reviewed manually by authorized faculty before final result publication.
      </p>
    </div>
  </div>
);

export const HelpInstructionsPage: React.FC = () => (
  <div className="page-container" style={{ maxWidth: 820 }}>
    <div className="card">
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <HelpCircle size={22} color="#0f294a" />
        <h1 style={{ margin: 0 }}>Help &amp; Examination Instructions</h1>
      </div>
      <p className="page-subtitle" style={{ marginBottom: '1.25rem' }}>
        Essential guidance for candidates and faculty using SAURABH EXAM PORTAL.
      </p>
      <h3>Joining an Examination</h3>
      <p>
        Sign in to your student account, open <strong>Join Examination</strong>, and enter the examination code
        provided by your instructor (for example, <code>SSC-GEOM-40</code> for the 40-mark SSC Geometry assessment).
      </p>
      <h3>During the Examination</h3>
      <ul>
        <li>Your answers are saved automatically as you work and whenever you click <strong>Save &amp; Next</strong>.</li>
        <li>Use <strong>Mark for Review</strong> to flag questions you wish to revisit via the Question Palette.</li>
        <li>If your internet connection drops briefly, keep the page open; responses will sync once reconnected.</li>
        <li>For Geometry Construction questions, use the embedded interactive workspace or upload a clear photo.</li>
      </ul>
      <h3>Accessibility Accommodations</h3>
      <p>
        Candidates can enable High Contrast mode or Larger Text in their Student Profile. Extra time accommodations are
        configured by administrators and automatically applied to the server deadline.
      </p>
    </div>
  </div>
);

export const UnauthorizedPage: React.FC = () => (
  <div className="page-container" style={{ maxWidth: 560 }}>
    <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
      <Lock size={36} color="#991b1b" style={{ marginBottom: '0.75rem' }} />
      <h1>Unauthorized Access</h1>
      <p style={{ color: 'var(--text-secondary)' }}>
        You do not have permission to view this page. Administrator pages require an active faculty administrator
        account.
      </p>
      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', marginTop: '1rem' }}>
        <Link to="/" className="btn btn-primary">Return Home</Link>
        <Link to="/login" className="btn btn-secondary">Switch Account</Link>
      </div>
    </div>
  </div>
);

export const NotFoundPage: React.FC = () => (
  <div className="page-container" style={{ maxWidth: 560 }}>
    <div className="card" style={{ textAlign: 'center', padding: '2rem' }}>
      <AlertTriangle size={36} color="#0f294a" style={{ marginBottom: '0.75rem' }} />
      <h1>404 — Page Not Found</h1>
      <p style={{ color: 'var(--text-secondary)' }}>
        The requested route does not exist on SAURABH EXAM PORTAL.
      </p>
      <Link to="/" className="btn btn-primary" style={{ marginTop: '0.75rem' }}>
        Back to Home
      </Link>
    </div>
  </div>
);

export const ConfigErrorScreen: React.FC<{ message: string }> = ({ message }) => (
  <div className="page-container" style={{ maxWidth: 640 }}>
    <div className="card" style={{ borderTop: '4px solid #991b1b' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
        <ShieldAlert size={24} color="#991b1b" />
        <h1 style={{ margin: 0 }}>Configuration Required</h1>
      </div>
      <p>{message}</p>
      <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
        Production builds never fall back to synthetic test data. Configure <code>VITE_SUPABASE_URL</code> and{' '}
        <code>VITE_SUPABASE_ANON_KEY</code> (or set <code>VITE_APP_MODE=local</code> for local testing) and rebuild.
      </p>
    </div>
  </div>
);
