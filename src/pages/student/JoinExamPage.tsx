import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, BookOpen, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getDataService } from '@/services/dataService';
import type { Exam } from '@/types/domain';

export const JoinExamPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const initialCode = searchParams.get('code') ?? '';

  const [examCode, setExamCode] = useState(initialCode);
  const [matchedExam, setMatchedExam] = useState<Exam | null>(null);
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    if (!examCode.trim()) {
      setMatchedExam(null);
      return;
    }
    let active = true;
    (async () => {
      try {
        const list = await getDataService().listExams(false);
        const found = list.find((e) => e.exam_code.toUpperCase() === examCode.trim().toUpperCase()) ?? null;
        if (active) setMatchedExam(found);
      } catch {
        if (active) setMatchedExam(null);
      }
    })();
    return () => {
      active = false;
    };
  }, [examCode]);

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isOnline) {
      setError('An active internet connection is required to start the examination.');
      return;
    }
    if (!examCode.trim()) {
      setError('Please enter an examination code.');
      return;
    }
    if (!acceptedRules) {
      setError('Please acknowledge the examination instructions, integrity monitoring, and mandatory auto-submission rules.');
      return;
    }
    setStarting(true);
    try {
      const session = await getDataService().joinExamByCode(examCode.trim());
      navigate(`/student/exam/${session.attempt.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start examination');
    } finally {
      setStarting(false);
    }
  };

  const extraTime = user?.accessibility_accommodations?.extraTimeMinutes ?? 0;

  return (
    <div style={{ maxWidth: 780, margin: '0 auto' }}>
      <div className="page-header">
        <div>
          <h1>Examination Pre-Check &amp; Join</h1>
          <p className="page-subtitle">Complete system pre-checks and acknowledge examination rules before starting.</p>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          <AlertCircle size={18} /> <span>{error}</span>
        </div>
      )}

      {/* System Pre-Check Panel */}
      <div className="card" style={{ marginBottom: '1rem' }}>
        <h3 style={{ marginBottom: '0.6rem' }}>System &amp; Eligibility Pre-Check</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.5rem', fontSize: '0.86rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={15} color="#065f46" />
            <span>Authenticated: <strong>{user?.full_name}</strong></span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={15} color={isOnline ? '#065f46' : '#991b1b'} />
            <span>Connection: <strong>{isOnline ? 'Online' : 'Offline'}</strong></span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={15} color="#065f46" />
            <span>Viewport: <strong>{window.innerWidth}×{window.innerHeight}</strong></span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={15} color="#065f46" />
            <span>Extra Time Accommodation: <strong>{extraTime} min</strong></span>
          </div>
        </div>
      </div>

      <form onSubmit={handleStart} className="card">
        <div className="form-group">
          <label htmlFor="exam-code-input" className="form-label">Examination Code</label>
          <input
            id="exam-code-input"
            type="text"
            className="form-control"
            value={examCode}
            onChange={(e) => setExamCode(e.target.value.toUpperCase())}
            placeholder="e.g., SSC-GEOM-40"
            required
          />
          <span className="form-hint">Enter the code provided by your examiner.</span>
        </div>

        {matchedExam && (
          <div
            style={{
              background: 'var(--bg-muted)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-md)',
              padding: '1rem',
              marginBottom: '1rem',
            }}
          >
            <h2 style={{ marginBottom: '0.35rem' }}>{matchedExam.title}</h2>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
              {matchedExam.description}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', fontSize: '0.86rem', marginBottom: '0.75rem' }}>
              <span><strong>Duration:</strong> {matchedExam.duration_minutes} minutes</span>
              <span><strong>Total Marks:</strong> {matchedExam.total_marks}</span>
              <span><strong>Passing Marks:</strong> {matchedExam.passing_marks}</span>
              <span><strong>Max Attempts:</strong> {matchedExam.max_attempts}</span>
            </div>
            <h3>Examination Instructions</h3>
            <pre
              style={{
                whiteSpace: 'pre-wrap',
                fontFamily: 'var(--font-sans)',
                fontSize: '0.88rem',
                margin: 0,
                color: 'var(--text-primary)',
              }}
            >
              {matchedExam.instructions || 'Answer all questions carefully. The timer is server-authoritative.'}
            </pre>
          </div>
        )}

        <div className="alert alert-info">
          <ShieldCheck size={18} />
          <div style={{ fontSize: '0.86rem' }}>
            <strong>Integrity Monitoring &amp; Mandatory Auto-Submission Policy:</strong>
            <ul style={{ margin: '0.35rem 0 0 1.1rem', padding: 0 }}>
              <li>The portal records prolonged page departures. Resize, rotation, fullscreen exit and network interruptions are not counted as cheating.</li>
              <li>If enabled for this exam, three reported page departures of at least five seconds cause server-side automatic submission. These reports are not proof of cheating.</li>
              <li>No hidden camera, microphone, or personal file access is used. Faculty can review reported events. The server deadline is enforced even if you close the page.</li>
            </ul>
          </div>
        </div>

        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '1rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={acceptedRules}
            onChange={(e) => setAcceptedRules(e.target.checked)}
            style={{ marginTop: '0.2rem' }}
          />
          <span style={{ fontSize: '0.9rem' }}>
            I acknowledge the examination rules, privacy-respecting integrity monitoring, and mandatory automatic submission policy.
          </span>
        </label>

        <button type="submit" className="btn btn-primary" disabled={starting || !isOnline}>
          <BookOpen size={16} /> {starting ? 'Starting Examination...' : 'Start / Resume Examination'}
        </button>
      </form>
    </div>
  );
};
