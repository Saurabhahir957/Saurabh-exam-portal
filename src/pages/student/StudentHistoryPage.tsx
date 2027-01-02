import { LoadingPanel } from '@/components/LoadingPanel';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getDataService } from '@/services/dataService';
import type { Attempt, Exam, ExamResult } from '@/types/domain';

export const StudentHistoryPage: React.FC = () => {
  const [items, setItems] = useState<Array<{ attempt: Attempt; exam: Exam; result?: ExamResult }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await getDataService().listStudentAttempts();
        if (active) setItems(list);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingPanel label="Loading examination history..."/>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Examination History</h1>
          <p className="page-subtitle">Complete log of your examination attempts and timestamps.</p>
        </div>
      </div>

      <div className="card">
        {items.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No examination attempts recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Examination</th>
                  <th>Attempt #</th>
                  <th>Started</th>
                  <th>Submitted</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map(({ attempt, exam, result }) => (
                  <tr key={attempt.id}>
                    <td>{exam.title}</td>
                    <td>#{attempt.attempt_number}</td>
                    <td>{new Date(attempt.started_at).toLocaleString()}</td>
                    <td>{attempt.submitted_at ? new Date(attempt.submitted_at).toLocaleString() : '-'}</td>
                    <td>
                      <span className="badge badge-navy">{attempt.status.replace('_', ' ')}</span>
                    </td>
                    <td>
                      {attempt.status === 'in_progress' ? (
                        <Link to={`/student/exam/${attempt.id}`} className="btn btn-primary btn-sm">Resume</Link>
                      ) : result?.evaluation_status === 'published' ? (
                        <Link to={`/student/results?attempt=${attempt.id}`} className="btn btn-secondary btn-sm">View Result</Link>
                      ) : (
                        <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Pending Evaluation</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
