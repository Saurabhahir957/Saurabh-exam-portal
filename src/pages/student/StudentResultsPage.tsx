import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import { MathText } from '@/components/MathText';
import { getDataService } from '@/services/dataService';
import { generateResultPdf } from '@/services/pdfService';
import type { ExamResult, Question, StudentResponse } from '@/types/domain';

export const StudentResultsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedAttempt = searchParams.get('attempt');

  const [results, setResults] = useState<ExamResult[]>([]);
  const [detail, setDetail] = useState<{
    result: ExamResult;
    questions: Question[];
    responses: StudentResponse[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const refreshResults = async () => {
      try {
        const list = await getDataService().listStudentResults();
        if (active) setResults(list);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load results');
      } finally {
        if (active) setLoading(false);
      }
    };
    void refreshResults();
    const timer = window.setInterval(refreshResults, 20000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!selectedAttempt) {
      setDetail(null);
      return;
    }
    let active = true;
    (async () => {
      try {
        const d = await getDataService().getResultDetail(selectedAttempt);
        if (active && d) setDetail({ result: d.result, questions: d.questions, responses: d.responses });
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to open result details');
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedAttempt]);

  if (loading) return <div className="card">Loading results...</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Examination Results</h1>
          <p className="page-subtitle">View evaluation status, published scores, question-wise breakdown and PDF reports. Status updates automatically.</p>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        {results.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No examination results available yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Examination</th>
                  <th>Status</th>
                  <th>Marks</th>
                  <th>Percentage</th>
                  <th>Outcome</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.attempt_id}>
                    <td>{r.exam_title ?? r.exam_id}</td>
                    <td>
                      <span className={`badge ${r.evaluation_status === 'published' ? 'badge-success' : 'badge-warning'}`}>
                        {r.evaluation_status.replace('_', ' ')}
                      </span>
                    </td>
                    <td>
                      {r.evaluation_status === 'published' ? `${r.marks} / ${r.total_marks}` : 'Pending'}
                    </td>
                    <td>{r.evaluation_status === 'published' ? `${r.percentage}%` : '-'}</td>
                    <td>
                      {r.evaluation_status === 'published' ? (
                        <span className={`badge ${r.passed ? 'badge-success' : 'badge-danger'}`}>
                          {r.passed ? 'PASS' : 'NEEDS IMPROVEMENT'}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td>
                      {r.evaluation_status === 'published' ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setSearchParams({ attempt: r.attempt_id })}
                        >
                          View Details
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Awaiting Publication</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detail && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 style={{ margin: 0 }}>{detail.result.exam_title}</h2>
              <span style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                Score: {detail.result.marks} / {detail.result.total_marks} ({detail.result.percentage}%)
              </span>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => generateResultPdf(detail.result, detail.questions, detail.responses)}
            >
              <Download size={14} /> Download PDF Report
            </button>
          </div>

          {detail.result.admin_feedback && (
            <div className="alert alert-info">
              <strong>Examiner Feedback:</strong> {detail.result.admin_feedback}
            </div>
          )}

          <div style={{ marginBottom: '1rem', display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={async () => {
                const reason = window.prompt('Enter reason for rechecking / re-evaluation:');
                if (!reason || !reason.trim()) return;
                await getDataService().submitRecheckingRequest(detail.result.attempt_id, reason.trim());
                window.alert('Rechecking request submitted to faculty.');
              }}
            >
              Request Rechecking
            </button>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Question</th>
                  <th>Awarded</th>
                  <th>Examiner Comment</th>
                </tr>
              </thead>
              <tbody>
                {detail.questions.map((q, idx) => {
                  const resp = detail.responses.find((r) => r.question_id === q.id);
                  const awarded = resp?.awarded_marks ?? resp?.manual_marks ?? resp?.auto_marks ?? 0;
                  return (
                    <tr key={q.id}>
                      <td>{idx + 1}</td>
                      <td>
                        <strong>{q.title}</strong>
                        <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                          <MathText text={q.prompt} />
                        </div>
                      </td>
                      <td><strong>{awarded}</strong> / {q.marks}</td>
                      <td>{resp?.evaluator_comment || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
