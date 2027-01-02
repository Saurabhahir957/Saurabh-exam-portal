import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Trophy } from 'lucide-react';
import { downloadCsv } from '@/services/csvService';
import { getDataService, type SubmissionSummary } from '@/services/dataService';
import { generateResultPdf } from '@/services/pdfService';

export const ResultManagementPage: React.FC = () => {
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const list = await getDataService().listAllSubmissions();
      setSubmissions(list.filter((s) => Boolean(s.result)));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handlePublish = async (attemptId: string) => {
    await getDataService().publishResult(attemptId);
    setMessage('Result published to student.');
    await load();
  };

  const handleDownloadPdf = async (attemptId: string) => {
    const d = await getDataService().getResultDetail(attemptId);
    if (d) generateResultPdf(d.result, d.questions, d.responses);
  };

  const handleExportCsv = () => {
    downloadCsv(
      'saurabh-exam-portal-results.csv',
      ['Student', 'Email', 'Roll Number', 'Exam', 'Marks', 'Total Marks', 'Percentage', 'Status', 'Published At'],
      filtered.map((s) => [
        s.student?.full_name ?? '',
        s.student?.email ?? '',
        s.student?.roll_number ?? '',
        s.exam.title,
        s.result?.marks ?? 0,
        s.result?.total_marks ?? 0,
        `${s.result?.percentage ?? 0}%`,
        s.result?.evaluation_status ?? '',
        s.result?.published_at ?? '',
      ])
    );
  };

  const filtered = submissions.filter((s) => {
    const q = search.toLowerCase();
    return (
      !q ||
      (s.student?.full_name ?? '').toLowerCase().includes(q) ||
      s.exam.title.toLowerCase().includes(q)
    );
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Result Management &amp; Exports</h1>
          <p className="page-subtitle">Publish evaluated results, export CSV summaries, and generate PDF report cards.</p>
        </div>
        <div className="student-page-actions">
          <Link to="/admin/leaderboard" className="btn btn-secondary"><Trophy size={16}/> Ranking History</Link>
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv} disabled={filtered.length === 0}>
            <Download size={16} /> Export CSV
          </button>
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <input
          type="search"
          className="form-control"
          style={{ maxWidth: 340 }}
          placeholder="Filter by student or examination..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="card">
        {loading ? (
          <p>Loading results...</p>
        ) : filtered.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No result records available yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Examination</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.attempt.id}>
                    <td>{s.student?.full_name ?? s.attempt.student_id}</td>
                    <td>{s.exam.title}</td>
                    <td>
                      <strong>{s.result?.marks}</strong> / {s.result?.total_marks} ({s.result?.percentage}%)
                    </td>
                    <td>
                      <span className={`badge ${s.result?.evaluation_status === 'published' ? 'badge-success' : 'badge-warning'}`}>
                        {s.result?.evaluation_status.replace('_', ' ')}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <Link to={`/admin/evaluate/${s.attempt.id}`} className="btn btn-secondary btn-sm">
                          Re-evaluate
                        </Link>
                        {s.result?.evaluation_status !== 'published' && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => void handlePublish(s.attempt.id)}>
                            Publish
                          </button>
                        )}
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleDownloadPdf(s.attempt.id)}>
                          PDF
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
    </div>
  );
};
