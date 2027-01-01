import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getDataService } from '@/services/dataService';
import type { RecheckingRequest } from '@/types/domain';

export const AdminRecheckingPage: React.FC = () => {
  const [requests, setRequests] = useState<RecheckingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await getDataService().listRecheckingRequests(true);
      setRequests(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleReview = async (id: string, status: 'approved' | 'rejected') => {
    const response = window.prompt(`Enter response for ${status} rechecking request:`, status === 'approved' ? 'Approved for re-evaluation.' : 'Reviewed and confirmed original marks.');
    if (response === null) return;
    await getDataService().reviewRecheckingRequest(id, status, response);
    setMessage(`Rechecking request marked ${status}.`);
    await load();
  };

  if (loading) return <div className="card">Loading rechecking requests...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Rechecking Requests</h1>
          <p className="page-subtitle">Review student re-evaluation requests and update marks where justified.</p>
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}

      <div className="card">
        {requests.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No rechecking requests submitted.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Examination</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td>{r.student_name ?? r.student_id}</td>
                    <td>{r.exam_title ?? r.attempt_id}</td>
                    <td>{r.reason}</td>
                    <td>
                      <span className={`badge ${r.status === 'approved' ? 'badge-success' : r.status === 'rejected' ? 'badge-danger' : 'badge-warning'}`}>
                        {r.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <Link to={`/admin/evaluate/${r.attempt_id}`} className="btn btn-secondary btn-sm">Open Attempt</Link>
                        {r.status === 'pending' && (
                          <>
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleReview(r.id, 'approved')}>
                              Approve
                            </button>
                            <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleReview(r.id, 'rejected')}>
                              Reject
                            </button>
                          </>
                        )}
                      </div>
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
