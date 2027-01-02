import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { getDataService } from '@/services/dataService';
import { isAdminRole } from '@/types/domain';
import { loginSchema } from '@/validation/schemas';

export const StudentLoginPage: React.FC = () => {
  const { login, mode } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/student/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resetMode, setResetMode] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (resetMode) {
      if (!email.trim().includes('@')) {
        setError('Please enter your registered email address.');
        return;
      }
      setSubmitting(true);
      try {
        await getDataService().requestPasswordReset(email.trim());
        setInfo('If an account exists for this email, password reset instructions have been sent.');
        setResetMode(false);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to send password reset email.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid credentials');
      return;
    }

    setSubmitting(true);
    try {
      const profile = await login(parsed.data.email, parsed.data.password);
      if (isAdminRole(profile.role)) {
        navigate('/admin/dashboard', { replace: true });
      } else {
        navigate(from, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-container" style={{ maxWidth: 460 }}>
      <div className="card">
        <h1>{resetMode ? 'Reset Password' : 'Student Sign In'}</h1>
        <p className="page-subtitle" style={{ marginBottom: '1.25rem' }}>
          {resetMode
            ? 'Enter your registered email address to receive reset instructions.'
            : 'Access your scheduled examinations, geometry workspace, and published results.'}
        </p>

        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {info && <div className="alert alert-success" role="status">{info}</div>}

        {mode==='supabase' && !resetMode && <GoogleSignInButton disabled={submitting}/>}
        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="student-email" className="form-label">Email Address</label>
            <input
              id="student-email"
              type="email"
              className="form-control"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.com"
              required
              autoComplete="email"
            />
          </div>

          {!resetMode && (
            <div className="form-group">
              <label htmlFor="student-password" className="form-label">Password</label>
              <input
                id="student-password"
                type="password"
                className="form-control"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
          )}

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Please wait...' : resetMode ? 'Send Reset Instructions' : 'Sign In'}
          </button>
        </form>

        <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
          <button
            type="button"
            onClick={() => {
              setResetMode((r) => !r);
              setError(null);
            }}
            style={{ background: 'none', border: 'none', color: 'var(--navy-700)', cursor: 'pointer', padding: 0 }}
          >
            {resetMode ? 'Back to Sign In' : 'Forgot password?'}
          </button>
          <Link to="/register">Register as Student</Link>
        </div>

        {mode === 'local' && !resetMode && (
          <div className="alert alert-info" style={{ marginTop: '1rem', marginBottom: 0, flexDirection: 'column', gap: '0.35rem' }}>
            <strong>Local Dev Synthetic Test Student:</strong>
            <span style={{ fontSize: '0.82rem' }}>
              Email: <code>student.demo@saurabh-portal.local</code> | Password: <code>Student@1234</code>
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setEmail('student.demo@saurabh-portal.local');
                setPassword('Student@1234');
              }}
            >
              Fill Local Test Student
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
