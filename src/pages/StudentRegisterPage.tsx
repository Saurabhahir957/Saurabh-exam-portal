import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { GoogleSignInButton } from '@/components/GoogleSignInButton';
import { registerSchema } from '@/validation/schemas';

export const StudentRegisterPage: React.FC = () => {
  const { registerStudent, mode } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [boardClass, setBoardClass] = useState('10th SSC');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = registerSchema.safeParse({
      full_name: fullName,
      email,
      roll_number: rollNumber,
      board_class: boardClass,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check your registration details.');
      return;
    }

    setSubmitting(true);
    try {
      await registerStudent({
        full_name: parsed.data.full_name,
        email: parsed.data.email,
        password: parsed.data.password,
        roll_number: parsed.data.roll_number,
        board_class: parsed.data.board_class,
      });
      navigate('/student/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-container" style={{ maxWidth: 500 }}>
      <div className="card">
        <h1>Student Registration</h1>
        <p className="page-subtitle" style={{ marginBottom: '1.25rem' }}>
          Create your student account. Administrator privileges are managed separately by institutional staff.
        </p>

        {error && <div className="alert alert-danger" role="alert">{error}</div>}

        {mode==='supabase' && <GoogleSignInButton disabled={submitting}/>}
        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="reg-name" className="form-label">Full Name</label>
            <input
              id="reg-name"
              type="text"
              className="form-control"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g., Aarav Kulkarni"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="reg-email" className="form-label">Email Address</label>
            <input
              id="reg-email"
              type="email"
              className="form-control"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.com"
              required
            />
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label htmlFor="reg-roll" className="form-label">Roll / Seat Number (Optional)</label>
              <input
                id="reg-roll"
                type="text"
                className="form-control"
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value)}
                placeholder="SSC-2027-001"
              />
            </div>

            <div className="form-group">
              <label htmlFor="reg-class" className="form-label">Class / Board</label>
              <input
                id="reg-class"
                type="text"
                className="form-control"
                value={boardClass}
                onChange={(e) => setBoardClass(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label htmlFor="reg-pass" className="form-label">Password</label>
              <input
                id="reg-pass"
                type="password"
                className="form-control"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
            </div>

            <div className="form-group">
              <label htmlFor="reg-pass2" className="form-label">Confirm Password</label>
              <input
                id="reg-pass2"
                type="password"
                className="form-control"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Creating Account...' : 'Create Student Account'}
          </button>
        </form>

        <div style={{ marginTop: '1rem', textAlign: 'center', fontSize: '0.88rem' }}>
          Already registered? <Link to="/login">Sign in here</Link>
        </div>
      </div>
    </div>
  );
};
