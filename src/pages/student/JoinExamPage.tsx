import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, BookOpen, ShieldCheck } from 'lucide-react';
import { getDataService } from '@/services/dataService';
import type { Exam } from '@/types/domain';

export const JoinExamPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialCode = searchParams.get('code') ?? '';

  const [examCode, setExamCode] = useState(initialCode);
  const [matchedExam, setMatchedExam] = useState<Exam | null>(null);
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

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
    if (!examCode.trim()) {
      setError('Please enter an examination code.');
      return;
    }
    if (!acceptedRules) {
      setError('Please acknowledge the examination instructions and integrity guidelines before starting.');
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

  return (
    <div style={{ maxWidth: 760, margin: '0 auto' }}>
      <div className="page-header">
        <div>
          <h1>Join Examination</h1>
          <p className="page-subtitle">Enter your examination code and review official instructions before starting.</p>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          <AlertCircle size={18} /> <span>{error}</span>
        </div>
      )}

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
          <span className="form-hint">Available demo code: <code>SSC-GEOM-40</code></span>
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
              {matchedExam.instructions || 'Answer all questions carefully. The timer continues on the server even if the page is refreshed.'}
            </pre>
          </div>
        )}

        <div className="alert alert-info">
          <ShieldCheck size={18} />
          <div style={{ fontSize: '0.86rem' }}>
            <strong>Academic Integrity &amp; Privacy Notice:</strong> Tab switches, window visibility changes, and
            fullscreen exits are logged for faculty review. No camera, microphone, or background device monitoring is
            performed. Integrity events are reviewed fairly and do not automatically establish misconduct.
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
            I have read and understood the examination instructions, server-authoritative timing, and integrity policy.
          </span>
        </label>

        <button type="submit" className="btn btn-primary" disabled={starting}>
          <BookOpen size={16} /> {starting ? 'Starting Examination...' : 'Start / Resume Examination'}
        </button>
      </form>
    </div>
  );
};
