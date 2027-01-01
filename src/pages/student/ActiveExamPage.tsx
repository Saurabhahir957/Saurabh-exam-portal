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
  const [warningCount, setWarningCount] = useState(0);
  const [integrityNotice, setIntegrityNotice] = useState<string | null>(null);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const pendingQueueRef = useRef<Array<{ questionId: string; patch: Partial<StudentResponse> }>>([]);
  const autoSubmittedRef = useRef(false);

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
        setWarningCount(session.attempt.integrity_warnings_count);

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
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Submission failed. Please retry.');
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
      if (secs <= 0 && !autoSubmittedRef.current && exam?.auto_submit) {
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

  // Deduplicated privacy-respecting integrity monitoring + split-screen protection
  const lastViolationAtRef = useRef<number>(0);
  const initialWidthRef = useRef<number>(typeof window !== 'undefined' ? window.innerWidth : 1280);

  useEffect(() => {
    if (!attemptId || !exam || attempt?.status !== 'in_progress') return;

    const maxWarnings = exam.integrity_warning_limit || 3;

    const recordVerifiedViolation = async (
      type: 'visibility_hidden' | 'fullscreen_exit' | 'window_blur' | 'split_screen_resize',
      msg: string,
      confidence: 'low' | 'medium' | 'high' = 'medium'
    ) => {
      const now = Date.now();
      // Deduplicate related signals within 1.5s (e.g. blur + visibilitychange)
      if (now - lastViolationAtRef.current < 1500) return;
      lastViolationAtRef.current = now;

      const count = await getDataService().logIntegrityEvent(attemptId, exam.id, type, {
        confidence,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
      });
      setWarningCount(count);
      const remaining = Math.max(0, maxWarnings - count);

      if (count === 1) {
        setIntegrityNotice(`Warning (1/${maxWarnings}): ${msg}. ${remaining} warnings remaining before mandatory auto-submission.`);
      } else if (count === 2) {
        setIntegrityNotice(`Final Warning (2/${maxWarnings}): ${msg}. Next violation triggers mandatory automatic submission.`);
      } else {
        setIntegrityNotice(`Violation limit (${maxWarnings}) reached: ${msg}. Finalizing submission...`);
      }

      if (count >= maxWarnings && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        await getDataService().logIntegrityEvent(attemptId, exam.id, 'mandatory_auto_submit', {
          reason: msg,
          warnings: count,
        });
        void handleFinalizeSubmission(true);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        void recordVerifiedViolation('visibility_hidden', 'Tab switch or page hidden detected', 'high');
      }
    };
    const onWindowBlur = () => {
      void recordVerifiedViolation('window_blur', 'Browser window lost focus', 'medium');
    };
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        void recordVerifiedViolation('fullscreen_exit', 'Exited fullscreen mode', 'high');
      }
    };
    const onResize = () => {
      // Differentiate virtual keyboard / orientation from suspicious split-screen width drop (>28%)
      const baseW = initialWidthRef.current;
      const curW = window.innerWidth;
      if (baseW >= 768 && curW < baseW * 0.72) {
        void recordVerifiedViolation('split_screen_resize', 'Suspicious split-screen or floating-window resize detected', 'medium');
      }
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('resize', onResize);
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [attemptId, exam, attempt?.status, handleFinalizeSubmission]);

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

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser may block fullscreen without gesture or in headless mode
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
    <div>
      {/* Sticky Exam Header Bar */}
      <div
        className="card"
        style={{
          marginBottom: '1rem',
          background: 'var(--navy-900)',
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

          <button type="button" className="btn btn-secondary btn-sm" onClick={toggleFullscreen}>
            <Maximize2 size={13} /> Fullscreen
          </button>

          <div className={`timer-pill ${remainingSec <= 300 ? 'urgent' : ''}`} aria-live="polite">
            Time Left: {formatSeconds(remainingSec)}
          </div>
        </div>
      </div>

      {integrityNotice && (
        <div className="alert alert-warning" role="alert">
          <AlertTriangle size={18} />
          <span>
            {integrityNotice} Integrity events are logged for fair faculty review.
          </span>
        </div>
      )}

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

          <h2 style={{ fontSize: '1.1rem', marginBottom: '0.5rem' }}>{currentQuestion.title}</h2>
          <div className="protected-prompt" style={{ fontSize: '1rem', marginBottom: '0.75rem' }}>
            <MathText text={currentQuestion.prompt} />
          </div>
          {currentQuestion.description && (
            <p className="protected-prompt" style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              <MathText text={currentQuestion.description} />
            </p>
          )}

          {currentQuestion.diagram_svg && (
            <div
              style={{
                margin: '0.75rem 0',
                padding: '0.75rem',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                background: '#ffffff',
                maxWidth: 320,
              }}
              dangerouslySetInnerHTML={{ __html: currentQuestion.diagram_svg }}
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
                        background: checked ? 'var(--navy-50)' : '#ffffff',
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
                        background: checked ? 'var(--navy-50)' : '#ffffff',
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
              currentQuestion.kind === 'diagram' ||
              currentQuestion.kind === 'image') && (
              <div className="form-group">
                <label htmlFor="descriptive-answer" className="form-label">
                  Your Answer / Mathematical Proof
                </label>
                <textarea
                  id="descriptive-answer"
                  rows={currentQuestion.kind === 'long_answer' || currentQuestion.kind === 'proof' ? 7 : 4}
                  className="form-control"
                  value={currentResp?.response?.text ?? ''}
                  onChange={(e) => {
                    const text = e.target.value;
                    void persistResponse(currentQuestion.id, {
                      is_answered: text.trim().length > 0,
                      response: { ...currentResp?.response, text },
                    });
                  }}
                  placeholder="Write your step-by-step solution here..."
                />
              </div>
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
            <span>Integrity Events: <strong>{warningCount}</strong></span>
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
