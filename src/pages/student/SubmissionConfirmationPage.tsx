import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';

export const SubmissionConfirmationPage: React.FC = () => {
  const { attemptId } = useParams<{ attemptId: string }>();

  return (
    <div style={{ maxWidth: 620, margin: '0 auto' }}>
      <div className="card submission-success" style={{ textAlign: 'center', padding: '2rem' }}>
        <CheckCircle2 className="submission-check" size={44} color="var(--success-text)" style={{ marginBottom: '0.75rem' }} />
        <h1>Examination Submitted</h1>
        <p style={{ color: 'var(--text-secondary)' }}>
          Your responses have been recorded securely. Reference Attempt ID: <code>{attemptId}</code>
        </p>
        <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
          Objective questions are evaluated automatically. Examinations containing proofs or geometric constructions
          will display <strong>Pending Evaluation</strong> until faculty review is completed and results are published.
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', marginTop: '1.25rem', flexWrap: 'wrap' }}>
          <Link to="/student/results" className="btn btn-primary">
            View My Results
          </Link>
          <Link to="/student/dashboard" className="btn btn-secondary">
            Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
};
