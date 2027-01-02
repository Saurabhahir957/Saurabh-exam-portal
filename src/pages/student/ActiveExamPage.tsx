import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  Maximize2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useExamGuard } from '@/hooks/useExamGuard';
import { WrittenAnswer } from '@/components/WrittenAnswer';
import { GeometryWorkspace } from '@/components/GeometryWorkspace';
import { MathText } from '@/components/MathText';
import { useAuth } from '@/context/AuthContext';
import { getDataService } from '@/services/dataService';
import type { Attempt, ConstructionScene, Exam, Question, StudentResponse } from '@/types/domain';

function formatSeconds(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const ActiveExamPage: React.FC = () => {
  const { attemptId } = useParams<{ attemptId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [exam, setExam] = useState<Exam | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [responses, setResponses] = useState<Record<string, StudentResponse>>({});
  const [constructions, setConstructions] = useState<Record<string, { scene: ConstructionScene; image?: string }>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveBanner, setSaveBanner] = useState<string>('All answers saved');
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const pendingQueueRef = useRef<Array<{ questionId: string; patch: Partial<StudentResponse> }>>([]);
  const autoSubmittedRef = useRef(false);
  const guard=useExamGuard(exam,attempt,()=>{
    autoSubmittedRef.current=true;
    navigate('/student/submitted/'+attemptId,{replace:true});
    if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
  });

  useEffect(() => {
    if (!attemptId) return;
    let active = true;
    (async () => {
      try {
        const session = await getDataService().getAttemptSession(attemptId);
        if (!active) return;
        if (session.attempt.status !== 'in_progress') {
          navigate(`/student/submitted/${attemptId}`, { replace: true });
          return;
        }
        setExam(session.exam);
        setAttempt(session.attempt);
        setQuestions(session.questions);

        const map: Record<string, StudentResponse> = {};
        for (const r of session.responses) {
          map[r.question_id] = r;
        }
        setResponses(map);

        // Load saved constructions if any
        for (const q of session.questions) {
          if (q.kind === 'construction') {
            const c = await getDataService().getConstruction(attemptId, q.id);
            if (c && active) {
              setConstructions((prev) => ({
                ...prev,
                [q.id]: { scene: c.construction_json, image: c.uploaded_image_path ?? undefined },
              }));
            }
          }
        }

        const diff = Math.max(
          0,
          Math.floor((new Date(session.attempt.server_deadline_at).getTime() - Date.now()) / 1000)
        );
        setRemainingSec(diff);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load examination');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [attemptId, navigate]);

  const handleFinalizeSubmission = useCallback(
    async (isAuto: boolean) => {
      if (!attemptId || submitting) return;
      setSubmitting(true);
      try {
        await getDataService().submitAttempt(attemptId, isAuto);
        navigate(`/student/submitted/${attemptId}`, { replace: true });
        if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Submission failed. Please retry.');
        autoSubmittedRef.current = false;
        setSubmitting(false);
      }
    },
    [attemptId, navigate, submitting]
  );

  // Server-authoritative countdown based on server_deadline_at (refresh cannot reset)
  useEffect(() => {
    if (!attempt || attempt.status !== 'in_progress') return;
    const timer = window.setInterval(() => {
      const secs = Math.max(
        0,
        Math.floor((new Date(attempt.server_deadline_at).getTime() - Date.now()) / 1000)
      );
      setRemainingSec(secs);
      if (secs <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void handleFinalizeSubmission(true);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, exam, handleFinalizeSubmission]);

  // Network status & offline queue flush
  useEffect(() => {
    const onOnline = async () => {
      setIsOnline(true);
      setSaveBanner('Connection restored — syncing answers...');
      if (attemptId && exam) {
        void getDataService().logIntegrityEvent(attemptId, exam.id, 'network_reconnect');
      }
      const queued = [...pendingQueueRef.current];
      pendingQueueRef.current = [];
      for (const item of queued) {
        if (attemptId) {
          await getDataService().saveResponse(attemptId, item.questionId, item.patch);
        }
      }
      setSaveBanner('All answers synced');
    };
    const onOffline = () => {
      setIsOnline(false);
      setSaveBanner('Offline — answers cached locally until reconnected');
      if (attemptId && exam) {
        void getDataService().logIntegrityEvent(attemptId, exam.id, 'network_disconnect');
      }
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [attemptId, exam]);

  const currentQuestion = questions[currentIndex];

  const persistResponse = async (questionId: string, patch: Partial<StudentResponse>) => {
    if (!attemptId) return;
    setResponses((prev) => {
      const existing = prev[questionId] ?? {
        attempt_id: attemptId,
        question_id: questionId,
        response: {},
        is_marked_for_review: false,
        is_answered: false,
        saved_at: new Date().toISOString(),
      };
      return { ...prev, [questionId]: { ...existing, ...patch, saved_at: new Date().toISOString() } };
    });

    if (!navigator.onLine) {
      pendingQueueRef.current.push({ questionId, patch });
      setSaveBanner('Offline — queued for sync');
      return;
    }

    setSaveBanner('Saving...');
    try {
      await getDataService().saveResponse(attemptId, questionId, patch);
      setSaveBanner('Saved');
    } catch {
      pendingQueueRef.current.push({ questionId, patch });
      setSaveBanner('Temporary save error — queued for retry');
    }
  };

  const summaryCounts = useMemo(() => {
    let answered = 0;
    let review = 0;
    for (const q of questions) {
      const r = responses[q.id];
      if (r?.is_answered) answered++;
      if (r?.is_marked_for_review) review++;
    }
    return { answered, review, unanswered: questions.length - answered };
  }, [questions, responses]);

  if (loading) return <div className="card">Loading examination session...</div>;
  if (error || !exam || !attempt || !currentQuestion) {
    return <div className="alert alert-danger">{error ?? 'Examination unavailable'}</div>;
  }

  const currentResp = responses[currentQuestion.id];
  const currentValue = currentResp?.response?.value;

  return (
    <div className="strict-exam">
      {/* Sticky Exam Header Bar */}
      <div
        className="card"
        style={{
          marginBottom: '1rem',
          background: 'var(--brand-ink)',
          color: '#ffffff',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: '1.05rem' }}>{exam.title}</div>
          <div style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>
            Candidate: {user?.full_name} • Total Marks: {exam.total_marks} • Attempt #{attempt.attempt_number}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <span
            className="badge"
            style={{
              background: isOnline ? 'rgba(22, 163, 74, 0.25)' : 'rgba(185, 28, 28, 0.35)',
              color: '#ffffff',
              borderColor: 'rgba(255,255,255,0.2)',
            }}
          >
            {isOnline ? <Wifi size={13} style={{ marginRight: 4 }} /> : <WifiOff size={13} style={{ marginRight: 4 }} />}
            {saveBanner}
          </span>

          <span className="badge" style={{background:'rgba(255,255,255,.16)',color:'white'}}>{guard.mobile?'Phone mode':'Computer mode'} · {guard.heartbeat==='online'?'Server connected':guard.heartbeat==='retrying'?'Sync retrying':'Connecting'}</span>
          {guard.fullscreenSupported&&(!guard.fullscreen?<button type="button" className="btn btn-secondary btn-sm" onClick={()=>void guard.requestFullscreen()}><Maximize2 size={13}/> Enter fullscreen</button>:<span className="badge" style={{background:'rgba(22,163,74,.25)',color:'white'}}>Fullscreen active</span>)}

          <div className={`timer-pill ${remainingSec <= 300 ? 'urgent' : ''}`} aria-live="polite">
            <span className="timer-dial" aria-hidden="true" style={{'--timer-progress': Math.max(0,Math.min(100,remainingSec / Math.max(1,exam.duration_minutes * 60) * 100))+'%'} as React.CSSProperties}/><span>Time Left: {formatSeconds(remainingSec)}</span>
          </div>
        </div>
      </div>

      {guard.notice && (
        <div className="alert alert-warning" role="alert">
          <AlertTriangle size={18} />
          <span>
            {guard.notice} Integrity events are logged for fair faculty review.
          </span>
        </div>
      )}

      {guard.narrow&&<div className="alert alert-warning">Use the full browser window. A reduced window is a review signal only.</div>}
      {guard.landscape&&<div className="alert alert-info">Portrait is recommended on phones. Rotate back if you can.</div>}
      {guard.armed&&!guard.fullscreen&&!guard.background&&exam.auto_submit_on_violation&&<div className="exam-guard-overlay" role="alertdialog" aria-modal="true" aria-label="Return to fullscreen">
        <div className="exam-guard-card">
          <AlertTriangle size={32}/>
          <h2>Return to fullscreen</h2>
          {exam.auto_submit_on_violation?<p>The exam will be submitted if fullscreen remains exited after the server's five-second grace period.</p>:<p>Fullscreen has been exited. Re-enter to continue. Automatic integrity submission is disabled for this test.</p>}
          {exam.auto_submit_on_violation&&<div className="guard-countdown">{guard.graceMs===null?'Waiting for server':Math.ceil(guard.graceMs/1000)+'s'}</div>}
          <button type="button" className="btn btn-primary" onClick={()=>void guard.requestFullscreen()}>Return to fullscreen</button>
          <p className="muted-copy">The examination timer keeps running. The event is recorded for review.</p>
        </div>
      </div>}
      {guard.focusAway&&!guard.background&&!guard.mobile&&<div className="exam-guard-overlay" role="alert"><div className="exam-guard-card"><h2>Return to the exam window</h2><p>Click the exam window to continue. Your server timer is still running.</p></div></div>}
      <div className="exam-layout">
        {/* Question Panel */}
        <div className="card">
          <div className="card-header">
            <div>
              <span className="badge badge-navy" style={{ marginRight: '0.5rem' }}>
                Question {currentIndex + 1} of {questions.length}
              </span>
              <span className="badge badge-muted">{currentQuestion.kind.replace('_', ' ').toUpperCase()}</span>
            </div>
            <span style={{ fontWeight: 700, color: 'var(--navy-900)' }}>
              {currentQuestion.marks} {currentQuestion.marks === 1 ? 'Mark' : 'Marks'}
            </span>
          </div>

          <h2 className="exam-question-title">{currentQuestion.title}</h2>
          <div className="protected-prompt question-prompt">
            <MathText text={currentQuestion.prompt} />
          </div>
          {currentQuestion.description && (
            <p className="protected-prompt" style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              <MathText text={currentQuestion.description} />
            </p>
          )}

          {currentQuestion.diagram_svg && (
            <img alt="Question diagram"
              style={{
                margin: '0.75rem 0',
                padding: '0.75rem',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                background: '#ffffff',
                maxWidth: 'min(100%, 320px)',
              }}
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(currentQuestion.diagram_svg)}`}
            />
          )}

          {currentQuestion.image_url && (
            <img
              src={currentQuestion.image_url}
              alt={currentQuestion.title}
              style={{ maxWidth: '100%', maxHeight: 280, marginBottom: '0.75rem', borderRadius: 6 }}
            />
          )}

          {/* Answer Inputs by Question Kind */}
          <div style={{ marginTop: '1rem', marginBottom: '1.25rem' }}>
            {['mcq','true_false','multiple_mcq'].includes(currentQuestion.kind) && <p className="answer-hint">{currentQuestion.kind==='multiple_mcq'?'Select all answers that apply.':'Choose one answer.'}</p>}
            {currentQuestion.kind === 'fill_blank' && (
              <div className="form-group" style={{ maxWidth: 420 }}>
                <label htmlFor="blank-answer" className="form-label">Fill in the Blank</label>
                <input
                  id="blank-answer"
                  type="text"
                  className="form-control"
                  value={currentValue !== undefined && currentValue !== null ? String(currentValue) : ''}
                  onPaste={(e) => e.preventDefault()}
                  onChange={(e) => {
                    const val = e.target.value;
                    void persistResponse(currentQuestion.id, {
                      is_answered: val.trim() !== '',
                      response: { value: val },
                    });
                  }}
                  placeholder="Type your answer..."
                />
              </div>
            )}
            {(currentQuestion.kind === 'mcq' || currentQuestion.kind === 'true_false') && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {currentQuestion.options.map((opt) => {
                  const checked = String(currentValue ?? '') === opt.id;
                  return (
                    <label
                      key={opt.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.65rem',
                        padding: '0.7rem 0.9rem',
                        border: `1px solid ${checked ? 'var(--navy-700)' : 'var(--border-color)'}`,
                        background: checked ? 'var(--navy-50)' : 'var(--bg-surface)',
                        borderRadius: 'var(--radius-md)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="radio"
                        name={`q-${currentQuestion.id}`}
                        checked={checked}
                        onChange={() =>
                          void persistResponse(currentQuestion.id, {
                            is_answered: true,
                            response: { value: opt.id },
                          })
                        }
                      />
                      <span>
                        <strong>{opt.label}.</strong> <MathText text={opt.text} />
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {currentQuestion.kind === 'multiple_mcq' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {currentQuestion.options.map((opt) => {
                  const arr = Array.isArray(currentValue) ? currentValue.map(String) : [];
                  const checked = arr.includes(opt.id);
                  return (
                    <label
                      key={opt.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.65rem',
                        padding: '0.7rem 0.9rem',
                        border: `1px solid ${checked ? 'var(--navy-700)' : 'var(--border-color)'}`,
                        background: checked ? 'var(--navy-50)' : 'var(--bg-surface)',
                        borderRadius: 'var(--radius-md)',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...arr, opt.id]
                            : arr.filter((x) => x !== opt.id);
                          void persistResponse(currentQuestion.id, {
                            is_answered: next.length > 0,
                            response: { value: next },
                          });
                        }}
                      />
                      <span>
                        <strong>{opt.label}.</strong> <MathText text={opt.text} />
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {currentQuestion.kind === 'numeric' && (
              <div className="form-group" style={{ maxWidth: 280 }}>
                <label htmlFor="numeric-answer" className="form-label">Numerical Answer</label>
                <input
                  id="numeric-answer"
                  type="number"
                  step="any"
                  className="form-control"
                  value={currentValue !== undefined && currentValue !== null ? String(currentValue) : ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    void persistResponse(currentQuestion.id, {
                      is_answered: val.trim() !== '',
                      response: { value: val },
                    });
                  }}
                  placeholder="Enter number..."
                />
              </div>
            )}

            {(currentQuestion.kind === 'short_answer' ||
              currentQuestion.kind === 'long_answer' ||
              currentQuestion.kind === 'equation' ||
              currentQuestion.kind === 'proof' ||
              currentQuestion.kind === 'theorem' ||
              currentQuestion.kind === 'diagram' ||
              currentQuestion.kind === 'image') && (
              <WrittenAnswer key={currentQuestion.id} kind={currentQuestion.kind} value={currentResp?.response?.text ?? ''} onChange={text=>{
                void persistResponse(currentQuestion.id, {
                  is_answered: text.trim().length > 0,
                  response: {...currentResp?.response, text},
                });
              }} />
            )}

            {currentQuestion.kind === 'construction' && (
              <GeometryWorkspace
                key={currentQuestion.id}
                initialScene={constructions[currentQuestion.id]?.scene}
                initialImageData={constructions[currentQuestion.id]?.image}
                onSave={async (scene, previewSvg, imgData) => {
                  setConstructions((prev) => ({ ...prev, [currentQuestion.id]: { scene, image: imgData } }));
                  await getDataService().saveConstruction(attemptId!, currentQuestion.id, scene, previewSvg, imgData);
                  setResponses((prev) => ({
                    ...prev,
                    [currentQuestion.id]: {
                      ...(prev[currentQuestion.id] ?? {
                        attempt_id: attemptId!,
                        question_id: currentQuestion.id,
                        response: {},
                        is_marked_for_review: false,
                        saved_at: new Date().toISOString(),
                      }),
                      is_answered: true,
                      saved_at: new Date().toISOString(),
                    },
                  }));
                  setSaveBanner('Construction saved');
                }}
              />
            )}
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  void persistResponse(currentQuestion.id, {
                    is_marked_for_review: !currentResp?.is_marked_for_review,
                  })
                }
              >
                <Flag size={14} /> {currentResp?.is_marked_for_review ? 'Unmark Review' : 'Mark for Review'}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  void persistResponse(currentQuestion.id, {
                    is_answered: false,
                    response: {},
                  })
                }
              >
                Clear Response
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              >
                <ChevronLeft size={14} /> Previous
              </button>
              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                >
                  Save &amp; Next <ChevronRight size={14} />
                </button>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowSubmitModal(true)}>
                  <CheckCircle2 size={14} /> Review &amp; Submit
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Question Palette Sidebar */}
        <aside className="card">
          <h3 style={{ marginBottom: '0.65rem' }}>Question Palette</h3>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '0.75rem', display: 'grid', gap: '0.25rem' }}>
            <span>Answered: <strong>{summaryCounts.answered}</strong></span>
            <span>Unanswered: <strong>{summaryCounts.unanswered}</strong></span>
            <span>Marked for Review: <strong>{summaryCounts.review}</strong></span>
            <span>Prolonged departures: <strong>{guard.warningCount}</strong></span>
          </div>

          <div className="palette-grid" style={{ marginBottom: '1rem' }}>
            {questions.map((q, idx) => {
              const r = responses[q.id];
              const cls = [
                'palette-btn',
                idx === currentIndex ? 'current' : '',
                r?.is_marked_for_review ? 'review' : r?.is_answered ? 'answered' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <button
                  key={q.id}
                  type="button"
                  className={cls}
                  onClick={() => setCurrentIndex(idx)}
                  aria-label={`Go to question ${idx + 1}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%' }}
            onClick={() => setShowSubmitModal(true)}
          >
            Submit Examination
          </button>
        </aside>
      </div>

      {/* Submission Confirmation Modal */}
      {showSubmitModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(9, 26, 50, 0.55)',
            display: 'grid',
            placeItems: 'center',
            zIndex: 60,
            padding: '1rem',
          }}
        >
          <div className="card" style={{ maxWidth: 460, width: '100%' }}>
            <h2>Confirm Examination Submission</h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              Once submitted, you cannot modify your answers for this attempt.
            </p>
            <ul>
              <li>Total Questions: <strong>{questions.length}</strong></li>
              <li>Answered: <strong>{summaryCounts.answered}</strong></li>
              <li>Unanswered: <strong>{summaryCounts.unanswered}</strong></li>
              <li>Marked for Review: <strong>{summaryCounts.review}</strong></li>
            </ul>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowSubmitModal(false)}>
                Return to Exam
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting}
                onClick={() => void handleFinalizeSubmission(false)}
              >
                {submitting ? 'Submitting...' : 'Confirm Final Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
