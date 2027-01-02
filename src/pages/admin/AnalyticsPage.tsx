import { LoadingPanel } from '@/components/LoadingPanel';
import React, { useEffect, useState } from 'react';
import { getDataService, type SubmissionSummary } from '@/services/dataService';
import type { Exam } from '@/types/domain';

export const AnalyticsPage: React.FC = () => {
  const [exams, setExams] = useState<Exam[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const svc = getDataService();
        const [ex, subs] = await Promise.all([svc.listExams(true), svc.listAllSubmissions()]);
        if (active) {
          setExams(ex);
          setSubmissions(subs);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingPanel label="Loading analytics..."/>;

  const evaluated = submissions.filter((s) => s.result);
  const avgPct = evaluated.length
    ? Number((evaluated.reduce((sum, s) => sum + (s.result?.percentage ?? 0), 0) / evaluated.length).toFixed(1))
    : 0;
  const passCount = evaluated.filter((s) => s.result?.passed).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Reports &amp; Analytics</h1>
          <p className="page-subtitle">Aggregated examination performance derived strictly from database records.</p>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Total Examinations</div>
          <div className="stat-value">{exams.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Evaluated Attempts</div>
          <div className="stat-value">{evaluated.length}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Average Score (%)</div>
          <div className="stat-value">{avgPct}%</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Pass Rate</div>
          <div className="stat-value">{evaluated.length ? Math.round((passCount / evaluated.length) * 100) : 0}%</div>
        </div>
      </div>

      <div className="card">
        <h2>Examination-wise Breakdown</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Examination</th>
                <th>Code</th>
                <th>Attempts</th>
                <th>Avg %</th>
                <th>Pass Count</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((ex) => {
                const exSubs = evaluated.filter((s) => s.exam.id === ex.id);
                const exAvg = exSubs.length
                  ? (exSubs.reduce((sum, s) => sum + (s.result?.percentage ?? 0), 0) / exSubs.length).toFixed(1)
                  : '-';
                const exPass = exSubs.filter((s) => s.result?.passed).length;
                return (
                  <tr key={ex.id}>
                    <td>{ex.title}</td>
                    <td><code>{ex.exam_code}</code></td>
                    <td>{exSubs.length}</td>
                    <td>{exAvg === '-' ? '-' : `${exAvg}%`}</td>
                    <td>{exPass}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
