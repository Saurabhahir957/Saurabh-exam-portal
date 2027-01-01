import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Clock, Compass, FileCheck2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getDataService } from '@/services/dataService';
import type { Attempt, Exam, ExamResult } from '@/types/domain';

export const StudentDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [exams, setExams] = useState<Exam[]>([]);
  const [attempts, setAttempts] = useState<Array<{ attempt: Attempt; exam: Exam; result?: ExamResult }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const svc = getDataService();
        const [exList, attList] = await Promise.all([svc.listExams(false), svc.listStudentAttempts()]);
        if (active) {
          setExams(exList.filter((e) => e.status === 'published'));
          setAttempts(attList);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load student dashboard');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <div className="card">Loading student dashboard...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Student Dashboard</h1>
          <p className="page-subtitle">
            Welcome, {user?.full_name || user?.email} {user?.roll_number ? `(${user.roll_number})` : ''} — {user?.board_class || '10th SSC'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Link to="/student/join" className="btn btn-primary">
            <BookOpen size={16} /> Join with Exam Code
          </Link>
          <Link to="/student/geometry" className="btn btn-secondary">
            <Compass size={16} /> Geometry Workspace
          </Link>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Available Exams</div>
          <div className="stat-value">{exams.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">My Attempts</div>
          <div className="stat-value">{attempts.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Published Results</div>
          <div className="stat-value">
            {attempts.filter((a) => a.result?.evaluation_status === 'published').length}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Pending Evaluation</div>
          <div className="stat-value">
            {attempts.filter((a) => a.result && a.result.evaluation_status !== 'published').length}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="card-header">
          <h2 style={{ margin: 0 }}>Published Examinations</h2>
          <Link to="/student/join" className="btn btn-secondary btn-sm">Enter Exam Code</Link>
        </div>
        {exams.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No examinations are currently published.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {exams.map((exam) => (
              <div
                key={exam.id}
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: '0.95rem 1rem',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <strong>{exam.title}</strong>
                    <span className="badge badge-navy">{exam.exam_code}</span>
                  </div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                    {exam.board} • {exam.class_level} • {exam.subject}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.25rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                    <span><Clock size={13} style={{ verticalAlign: 'middle' }} /> {exam.duration_minutes} mins</span>
                    <span>Total Marks: {exam.total_marks}</span>
                    <span>Passing: {exam.passing_marks}</span>
                  </div>
                </div>
                <Link to={`/student/join?code=${encodeURIComponent(exam.exam_code)}`} className="btn btn-primary btn-sm">
                  View Instructions &amp; Start
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-header">
          <h2 style={{ margin: 0 }}>Recent Submissions</h2>
          <Link to="/student/results" className="btn btn-secondary btn-sm">
            <FileCheck2 size={14} /> View All Results
          </Link>
        </div>
        {attempts.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>You have not attempted any examinations yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Examination</th>
                  <th>Attempt #</th>
                  <th>Status</th>
                  <th>Result</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {attempts.slice(0, 5).map(({ attempt, exam, result }) => (
                  <tr key={attempt.id}>
                    <td>{exam.title}</td>
                    <td>#{attempt.attempt_number}</td>
                    <td>
                      <span className={`badge ${attempt.status === 'in_progress' ? 'badge-warning' : 'badge-navy'}`}>
                        {attempt.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td>
                      {!result ? (
                        'In Progress'
                      ) : result.evaluation_status === 'published' ? (
                        `${result.marks} / ${result.total_marks} (${result.percentage}%)`
                      ) : (
                        <span className="badge badge-warning">Pending Evaluation</span>
                      )}
                    </td>
                    <td>
                      {attempt.status === 'in_progress' ? (
                        <Link to={`/student/exam/${attempt.id}`} className="btn btn-primary btn-sm">
                          Resume
                        </Link>
                      ) : result?.evaluation_status === 'published' ? (
                        <Link to={`/student/results?attempt=${attempt.id}`} className="btn btn-secondary btn-sm">
                          View Report
                        </Link>
                      ) : (
                        <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Awaiting Faculty</span>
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
