import React, { useEffect, useState } from 'react';
import { Award, Download } from 'lucide-react';
import { generateCertificatePdf } from '@/services/certificateService';
import { getDataService, type SubmissionSummary } from '@/services/dataService';
import type { CertificateRecord } from '@/types/domain';

export const AdminCertificatesPage: React.FC = () => {
  const [certs, setCerts] = useState<CertificateRecord[]>([]);
  const [eligible, setEligible] = useState<SubmissionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const svc = getDataService();
      const [certList, subs] = await Promise.all([svc.listCertificates(true), svc.listAllSubmissions()]);
      setCerts(certList);
      setEligible(subs.filter((s) => s.result?.evaluation_status === 'published'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleIssue = async (attemptId: string, type: 'achievement' | 'participation') => {
    setError(null);
    try {
      const created = await getDataService().issueCertificate(attemptId, type);
      setMessage(`Issued certificate ${created.verification_code}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to issue certificate');
    }
  };

  const handleRevoke = async (certId: string) => {
    const reason = window.prompt('Enter revocation reason:', 'Administrative review');
    if (reason === null) return;
    await getDataService().revokeCertificate(certId, reason);
    setMessage('Certificate revoked.');
    await load();
  };

  if (loading) return <div className="card">Loading certificates...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Certificate Management</h1>
          <p className="page-subtitle">Issue, download, verify, and revoke institutional assessment certificates.</p>
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <h2>Published Results Eligible for Issuance</h2>
        {eligible.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No published results available yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Examination</th>
                  <th>Score</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {eligible.map((s) => (
                  <tr key={s.attempt.id}>
                    <td>{s.student?.full_name ?? s.attempt.student_id}</td>
                    <td>{s.exam.title}</td>
                    <td>{s.result?.marks}/{s.result?.total_marks} ({s.result?.percentage}%)</td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleIssue(s.attempt.id, 'achievement')}>
                          <Award size={13} /> Issue Achievement
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleIssue(s.attempt.id, 'participation')}>
                          Issue Participation
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Issued Certificates ({certs.length})</h2>
        {certs.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No certificates issued yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Verification Code</th>
                  <th>Student</th>
                  <th>Exam</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {certs.map((c) => (
                  <tr key={c.id}>
                    <td><code>{c.verification_code}</code></td>
                    <td>{c.student_name}</td>
                    <td>{c.exam_title}</td>
                    <td>
                      <span className={`badge ${c.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                        {c.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void generateCertificatePdf(c)}>
                          <Download size={13} /> PDF
                        </button>
                        {c.status === 'active' && (
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleRevoke(c.id)}>
                            Revoke
                          </button>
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
