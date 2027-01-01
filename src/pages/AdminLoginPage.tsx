import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { isAdminRole } from '@/types/domain';
import { loginSchema } from '@/validation/schemas';

export const AdminLoginPage: React.FC = () => {
  const { login, logout, mode } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid credentials');
      return;
    }

    setSubmitting(true);
    try {
      const profile = await login(parsed.data.email, parsed.data.password);
      if (!isAdminRole(profile.role)) {
        await logout();
        setError('Access denied: this account does not have administrator privileges.');
        return;
      }
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator sign in failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-container" style={{ maxWidth: 460 }}>
      <div className="card" style={{ borderTop: '4px solid var(--navy-900)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
          <Shield size={20} color="#0f294a" />
          <h1 style={{ margin: 0 }}>Administrator Sign In</h1>
        </div>
        <p className="page-subtitle" style={{ marginBottom: '1.25rem' }}>
          Restricted to authorized faculty and examination administrators.
        </p>

        {error && <div className="alert alert-danger" role="alert">{error}</div>}

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="admin-email" className="form-label">Administrator Email</label>
            <input
              id="admin-email"
              type="email"
              className="form-control"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div className="form-group">
            <label htmlFor="admin-password" className="form-label">Password</label>
            <input
              id="admin-password"
              type="password"
              className="form-control"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Verifying...' : 'Sign In as Administrator'}
          </button>
        </form>

        <div style={{ marginTop: '1rem', fontSize: '0.86rem', color: 'var(--text-muted)' }}>
          Student account? <Link to="/login">Go to Student Login</Link>
        </div>

        {mode === 'local' && (
          <div className="alert alert-info" style={{ marginTop: '1rem', marginBottom: 0, flexDirection: 'column', gap: '0.35rem' }}>
            <strong>Local Dev Testing Admin (Synthetic Adapter Only):</strong>
            <span style={{ fontSize: '0.82rem' }}>
              Email: <code>admin.demo@saurabh-portal.local</code> | Password: <code>Admin@1234</code>
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setEmail('admin.demo@saurabh-portal.local');
                setPassword('Admin@1234');
              }}
            >
              Fill Local Test Admin
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
