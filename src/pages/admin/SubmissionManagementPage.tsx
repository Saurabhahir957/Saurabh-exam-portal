import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getDataService, type SubmissionSummary } from '@/services/dataService';

export const SubmissionManagementPage: React.FC = () => {
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await getDataService().listAllSubmissions();
        if (active) setSubmissions(list);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <div className="card">Loading submissions...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Submission &amp; Integrity Management</h1>
          <p className="page-subtitle">Review student attempts, integrity logs, and launch manual evaluation.</p>
        </div>
      </div>

      <div className="card">
        {submissions.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No examination submissions yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Examination</th>
                  <th>Status</th>
                  <th>Score</th>
                  <th>Integrity Events</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((s) => (
                  <tr key={s.attempt.id}>
                    <td>
                      <strong>{s.student?.full_name ?? s.attempt.student_id}</strong>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{s.student?.email}</div>
                    </td>
                    <td>{s.exam.title}</td>
                    <td>
                      <span className="badge badge-navy">
                        {s.result?.evaluation_status?.replace('_', ' ') ?? s.attempt.status}
                      </span>
                    </td>
                    <td>
                      {s.result ? `${s.result.marks} / ${s.result.total_marks}` : '-'}
                    </td>
                    <td>
                      <span className={`badge ${s.integrityCount > 0 ? 'badge-warning' : 'badge-success'}`}>
                        {s.integrityCount} events
                      </span>
                    </td>
                    <td>
                      <Link to={`/admin/evaluate/${s.attempt.id}`} className="btn btn-primary btn-sm">
                        Evaluate &amp; Review
                      </Link>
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
