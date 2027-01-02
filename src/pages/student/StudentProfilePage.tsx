import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { getDataService } from '@/services/dataService';

export const StudentProfilePage: React.FC = () => {
  const { user, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [rollNumber, setRollNumber] = useState(user?.roll_number ?? '');
  const [boardClass, setBoardClass] = useState(user?.board_class ?? '10th SSC');
  const [highContrast, setHighContrast] = useState(Boolean(user?.accessibility_accommodations?.highContrast));
  const [largeText, setLargeText] = useState(Boolean(user?.accessibility_accommodations?.largeText));
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    try {
      await getDataService().updateOwnProfile({
        full_name: fullName.trim(),
        roll_number: rollNumber.trim() || undefined,
        board_class: boardClass.trim(),
        accessibility_accommodations: {
          extraTimeMinutes: user?.accessibility_accommodations?.extraTimeMinutes ?? 0,
          highContrast,
          largeText,
        },
      });
      await refreshProfile();
      setSavedMsg('Profile and accessibility preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 680 }}>
      <div className="page-header">
        <div>
          <h1>Student Profile &amp; Accessibility</h1>
          <p className="page-subtitle">Manage your candidate details and visual accessibility preferences.</p>
        </div>
      </div>

      {savedMsg && <div className="alert alert-success">{savedMsg}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <form onSubmit={handleSave} className="card">
        <div className="form-group">
          <label className="form-label">Email Address</label>
          <input type="email" className="form-control" value={user?.email ?? ''} disabled />
        </div>

        <div className="form-group">
          <label htmlFor="prof-name" className="form-label">Full Name</label>
          <input
            id="prof-name"
            type="text"
            className="form-control"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        </div>

        <div className="grid-2">
          <div className="form-group">
            <label htmlFor="prof-roll" className="form-label">Roll / Seat Number</label>
            <input
              id="prof-roll"
              type="text"
              className="form-control"
              value={rollNumber}
              onChange={(e) => setRollNumber(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label htmlFor="prof-class" className="form-label">Class / Board</label>
            <small className="muted-copy">New exams are matched to your recorded standard.</small>
            <input
              id="prof-class"
              type="text"
              className="form-control"
              value={boardClass}
              onChange={(e) => setBoardClass(e.target.value)}
            />
          </div>
        </div>

        <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '1rem 0' }} />
        <h3>Leaderboard privacy</h3>
        <p className="muted-copy">Choose whether classmates can see your name and rank. <Link to="/student/leaderboard">Manage leaderboard visibility</Link>.</p>
        <h3>Accessibility Accommodations</h3>
        <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
          Assigned Extra Time: <strong>{user?.accessibility_accommodations?.extraTimeMinutes ?? 0} minutes</strong> (configured by administration).
        </p>

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={highContrast} onChange={(e) => setHighContrast(e.target.checked)} />
          <span>Enable High Contrast Mode</span>
        </label>

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={largeText} onChange={(e) => setLargeText(e.target.checked)} />
          <span>Enable Larger Interface Text</span>
        </label>

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </div>
  );
};
