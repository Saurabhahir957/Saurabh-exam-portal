import { LiveExamControl } from '@/components/LiveExamControl';
import { LoadingPanel } from '@/components/LoadingPanel';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ClipboardCheck, PlusCircle, Trophy, Users } from 'lucide-react';
import { getDataService, type SubmissionSummary } from '@/services/dataService';
import type { AuditLogEntry, PortalStats } from '@/types/domain';

export const AdminDashboardPage: React.FC = () => {
  const [stats, setStats] = useState<PortalStats | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const svc = getDataService();
        const [st, subs, logs] = await Promise.all([
          svc.getPortalStats(),
          svc.listAllSubmissions(),
          svc.listAuditLogs(),
        ]);
        if (active) {
          setStats(st);
          setSubmissions(subs);
          setAuditLogs(logs);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingPanel label="Loading administrator dashboard..."/>;
  if (error || !stats) return <div className="alert alert-danger">{error ?? 'Dashboard unavailable'}</div>;

  const evalStatusCounts = {
    published: stats.publishedResults,
    pending: stats.pendingEvaluations,
    totalSubs: stats.totalSubmissions,
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Administrator Dashboard</h1>
          <p className="page-subtitle">Real-time institutional overview of examinations, candidates, and evaluations.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Link to="/admin/exams/new" className="btn btn-primary">
            <PlusCircle size={16} /> Create Examination
          </Link>
          <Link to="/admin/submissions" className="btn btn-secondary">
            <ClipboardCheck size={16} /> Review Submissions
          </Link>
          <Link to="/admin/leaderboard" className="btn btn-secondary">
            <Trophy size={16} /> Leaderboard
          </Link>
        </div>
      </div>

      <LiveExamControl/>
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Students</div>
          <div className="stat-value">{stats.totalStudents}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Examinations</div>
          <div className="stat-value">{stats.totalExams}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Active Examinations</div>
          <div className="stat-value">{stats.activeExams}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Upcoming</div>
          <div className="stat-value">{stats.upcomingExams}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Completed</div>
          <div className="stat-value">{stats.completedExams}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Total Submissions</div>
          <div className="stat-value">{stats.totalSubmissions}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Pending Evaluations</div>
          <div className="stat-value">{stats.pendingEvaluations}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Published Results</div>
          <div className="stat-value">{stats.publishedResults}</div>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: '1.25rem' }}>
        <div className="card">
          <div className="card-header">
            <h2 style={{ margin: 0 }}>Evaluation Pipeline</h2>
            <Link to="/admin/analytics" className="btn btn-secondary btn-sm">Analytics</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                <span>Published Results</span>
                <strong>{evalStatusCounts.published}</strong>
              </div>
              <div style={{ height: 10, background: 'var(--bg-muted)', borderRadius: 4, overflow: 'hidden', marginTop: 4 }}>
                <div
                  style={{
                    height: '100%',
                    width: `${evalStatusCounts.totalSubs ? (evalStatusCounts.published / evalStatusCounts.totalSubs) * 100 : 0}%`,
                    background: '#065f46',
                  }}
                />
              </div>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                <span>Pending Manual Evaluation</span>
                <strong>{evalStatusCounts.pending}</strong>
              </div>
              <div style={{ height: 10, background: 'var(--bg-muted)', borderRadius: 4, overflow: 'hidden', marginTop: 4 }}>
                <div
                  style={{
                    height: '100%',
                    width: `${evalStatusCounts.totalSubs ? (evalStatusCounts.pending / evalStatusCounts.totalSubs) * 100 : 0}%`,
                    background: '#d97706',
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 style={{ margin: 0 }}>Quick Actions</h2>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <Link to="/admin/exams" className="btn btn-secondary btn-sm"><BookOpen size={14} /> Manage Exams</Link>
            <Link to="/admin/questions" className="btn btn-secondary btn-sm">Question Bank &amp; JSON Import</Link>
            <Link to="/admin/students" className="btn btn-secondary btn-sm"><Users size={14} /> Manage Students</Link>
            <Link to="/admin/results" className="btn btn-secondary btn-sm">Result Reports &amp; CSV</Link>
            <Link to="/admin/leaderboard" className="btn btn-secondary btn-sm"><Trophy size={14}/> Ranking History</Link>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 style={{ margin: 0 }}>Recent Submissions</h2>
            <Link to="/admin/submissions" className="btn btn-secondary btn-sm">View All</Link>
          </div>
          {submissions.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>No student submissions recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Exam</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {submissions.slice(0, 5).map((s) => (
                    <tr key={s.attempt.id}>
                      <td>{s.student?.full_name ?? s.attempt.student_id}</td>
                      <td>{s.exam.exam_code}</td>
                      <td><span className="badge badge-navy">{s.result?.evaluation_status ?? s.attempt.status}</span></td>
                      <td>
                        <Link to={`/admin/evaluate/${s.attempt.id}`} className="btn btn-secondary btn-sm">
                          Evaluate
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h2 style={{ margin: 0 }}>Recent Audit Activity</h2>
          </div>
          {auditLogs.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>No audit entries recorded yet.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.86rem' }}>
              {auditLogs.slice(0, 6).map((log) => (
                <li key={log.id} style={{ marginBottom: '0.4rem' }}>
                  <strong>{log.action}</strong> ({log.resource_type}) —{' '}
                  <span style={{ color: 'var(--text-muted)' }}>{new Date(log.created_at).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
