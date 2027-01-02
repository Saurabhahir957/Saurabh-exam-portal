import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { RubricAssistant } from '@/components/RubricAssistant';
import { MathText } from '@/components/MathText';
import { clampMarks } from '@/services/evaluationEngine';
import { getDataService } from '@/services/dataService';
import type { ConstructionSubmission, Exam, ExamResult, IntegrityEvent, Question, StudentResponse } from '@/types/domain';

export const ManualEvaluationPage: React.FC = () => {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();

  const [exam, setExam] = useState<Exam | null>(null);
  const [result, setResult] = useState<ExamResult | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [responses, setResponses] = useState<StudentResponse[]>([]);
  const [constructions, setConstructions] = useState<ConstructionSubmission[]>([]);
  const [integrityEvents, setIntegrityEvents] = useState<IntegrityEvent[]>([]);
  const [marksMap, setMarksMap] = useState<Record<string, number>>({});
  const [commentsMap, setCommentsMap] = useState<Record<string, string>>({});
  const [overallFeedback, setOverallFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!attemptId) return;
    let active = true;
    (async () => {
      try {
        const d = await getDataService().getResultDetail(attemptId);
        if (!d || !active) return;
        setExam(d.exam);
        setResult(d.result);
        setQuestions(d.questions);
        setResponses(d.responses);
        setConstructions(d.constructions);
        setIntegrityEvents(d.integrityEvents);
        setOverallFeedback(d.result.admin_feedback ?? '');

        const mMap: Record<string, number> = {};
        const cMap: Record<string, string> = {};
        for (const q of d.questions) {
          const r = d.responses.find((resp) => resp.question_id === q.id);
          mMap[q.id] = r?.manual_marks ?? r?.awarded_marks ?? r?.auto_marks ?? 0;
          cMap[q.id] = r?.evaluator_comment ?? '';
        }
        setMarksMap(mMap);
        setCommentsMap(cMap);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load evaluation');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [attemptId]);

  const handleSave = async (publish: boolean) => {
    if (!attemptId) return;
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const updated = await getDataService().saveManualEvaluation({
        attemptId,
        questionMarks: questions.map((q) => ({
          questionId: q.id,
          manualMarks: clampMarks(marksMap[q.id] ?? 0, q.marks),
          comment: commentsMap[q.id] ?? '',
        })),
        overallFeedback,
        publish,
      });
      setResult(updated);
      setMessage(publish ? 'Evaluation saved and result published to student.' : 'Evaluation draft saved.');
      if (publish) {
        setTimeout(() => navigate('/admin/results'), 900);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save evaluation');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="card">Loading evaluation workspace...</div>;
  if (error || !exam || !result) return <div className="alert alert-danger">{error ?? 'Submission not found'}</div>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Manual Evaluation &amp; Construction Review</h1>
          <p className="page-subtitle">
            {exam.title} — Current Total: {result.marks} / {result.total_marks} ({result.evaluation_status.replace('_', ' ')})
          </p>
        </div>
        <Link to="/admin/submissions" className="btn btn-secondary">Back to Submissions</Link>
      </div>

      {message && <div className="alert alert-success">{message}</div>}

      {/* Integrity Events Summary */}
      <div className="card" style={{ marginBottom: '1rem' }}>
        <h3>Integrity Review Log ({integrityEvents.length})</h3>
        <p className="muted-copy">Browser reports and connection gaps are review indicators, not proof of misconduct. Review circumstances before making any academic decision.</p>
        {integrityEvents.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No integrity warnings or visibility events recorded.</p>
        ) : (
          <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.86rem' }}>
            {integrityEvents.map((ev) => (
              <li key={ev.id}>
                <strong>{ev.event_type.replaceAll('_',' ')}</strong> — {new Date(ev.created_at).toLocaleString()}
                {Boolean(ev.duration_ms)&&<span> · {Math.round((ev.duration_ms??0)/100)/10}s</span>}
                {ev.confidence&&<span> · {ev.confidence} confidence</span>}
                {ev.details?.counted===true&&<span> · counted departure</span>}
                {typeof ev.details?.reason==='string'&&<div>{ev.details.reason}</div>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {questions.map((q, idx) => {
        const resp = responses.find((r) => r.question_id === q.id);
        const construction = constructions.find((c) => c.question_id === q.id);
        return (
          <div key={q.id} className="card" style={{ marginBottom: '1rem' }}>
            <div className="card-header">
              <strong>Q{idx + 1}. {q.title} ({q.kind})</strong>
              <span className="badge badge-navy">Max Marks: {q.marks}</span>
            </div>

            <div style={{ marginBottom: '0.75rem' }}>
              <MathText text={q.prompt} />
            </div>

            <div className="grid-2" style={{ marginBottom: '0.75rem' }}>
              <div style={{ background: 'var(--bg-muted)', padding: '0.75rem', borderRadius: 6, border: '1px solid var(--border-color)' }}>
                <strong style={{ fontSize: '0.84rem' }}>Student Submission:</strong>
                <div style={{ marginTop: '0.35rem', fontSize: '0.9rem' }}>
                  {resp?.response?.text ? (
                    <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'var(--font-sans)', margin: 0 }}>{resp.response.text}</pre>
                  ) : resp?.response?.value !== undefined ? (
                    <code>{JSON.stringify(resp.response.value)}</code>
                  ) : construction ? (
                    <span>Geometric Construction Submitted</span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)' }}>No response submitted</span>
                  )}
                </div>

                {construction?.preview_svg && (
                  <img alt="Student construction preview" style={{ maxWidth: '100%', marginTop: '0.5rem' }}
                    src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(construction.preview_svg)}`}
                  />
                )}
                {construction?.uploaded_image_path && (
                  <img
                    src={construction.uploaded_image_path}
                    alt="Student handwritten construction"
                    style={{ maxWidth: '100%', maxHeight: 220, marginTop: '0.5rem', borderRadius: 4 }}
                  />
                )}
              </div>

              <div style={{ background: 'var(--bg-muted)', padding: '0.75rem', borderRadius: 6, border: '1px solid var(--border-color)' }}>
                <strong style={{ fontSize: '0.84rem' }}>Reference Solution &amp; Rubric:</strong>
                <div style={{ marginTop: '0.35rem', fontSize: '0.88rem' }}>
                  <MathText text={q.explanation || 'No reference explanation'} />
                </div>
                {q.rubric && (
                  <div style={{ marginTop: '0.5rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    <strong>Rubric:</strong> {q.rubric}
                  </div>
                )}
              </div>
            </div>

            <RubricAssistant question={q} answer={resp?.response.text??String(resp?.response.value??'')} onApply={(marks,comment)=>{setMarksMap(prev=>({...prev,[q.id]:marks}));setCommentsMap(prev=>({...prev,[q.id]:comment}));}}/>
            <div className="grid-2">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Awarded Marks (0 to {q.marks})</label>
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={q.marks}
                  className="form-control"
                  value={marksMap[q.id] ?? 0}
                  onChange={(e) =>
                    setMarksMap((prev) => ({
                      ...prev,
                      [q.id]: clampMarks(Number(e.target.value), q.marks),
                    }))
                  }
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Evaluator Comment</label>
                <input
                  type="text"
                  className="form-control"
                  value={commentsMap[q.id] ?? ''}
                  onChange={(e) => setCommentsMap((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  placeholder="Optional question feedback..."
                />
              </div>
            </div>
          </div>
        );
      })}

      <div className="card">
        <div className="form-group">
          <label htmlFor="overall-fb" className="form-label">Overall Examiner Feedback</label>
          <textarea
            id="overall-fb"
            rows={3}
            className="form-control"
            value={overallFeedback}
            onChange={(e) => setOverallFeedback(e.target.value)}
            placeholder="Overall remarks for the student's report card..."
          />
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => void handleSave(false)}>
            Save Evaluation Draft
          </button>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void handleSave(true)}>
            Save &amp; Publish Result
          </button>
        </div>
      </div>
    </div>
  );
};
