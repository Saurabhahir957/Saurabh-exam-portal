import { AdminStandardSelect } from '@/components/StandardPicker';
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getDataService } from '@/services/dataService';
import { examFormSchema } from '@/validation/schemas';
import type { ExamStatus, ResultReleaseMode } from '@/types/domain';

export const ExamEditorPage: React.FC = () => {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();
  const isEdit = Boolean(examId);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState('Mathematics Part II — Geometry');
  const [board, setBoard] = useState('Maharashtra State Board');
  const [classLevel, setClassLevel] = useState('10th SSC');
  const [examCode, setExamCode] = useState(`SSC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`);
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [totalMarks, setTotalMarks] = useState(40);
  const [passingMarks, setPassingMarks] = useState(14);
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [randomizeQuestions, setRandomizeQuestions] = useState(false);
  const [randomizeOptions, setRandomizeOptions] = useState(true);
  const [autoSubmit, setAutoSubmit] = useState(true);
  const [warningLimit, setWarningLimit] = useState(3);
  const [autoSubmitOnViolation, setAutoSubmitOnViolation] = useState(true);
  const [releaseMode, setReleaseMode] = useState<ResultReleaseMode>('after_manual_evaluation');
  const [instructions, setInstructions] = useState('');
  const [status, setStatus] = useState<ExamStatus>('draft');
  const [startAt, setStartAt] = useState('');
  const [endAt, setEndAt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!examId) return;
    let active = true;
    (async () => {
      const ex = await getDataService().getExamById(examId);
      if (ex && active) {
        setTitle(ex.title);
        setDescription(ex.description);
        setSubject(ex.subject);
        setBoard(ex.board);
        setClassLevel(ex.class_level);
        setExamCode(ex.exam_code);
        setDurationMinutes(ex.duration_minutes);
        setTotalMarks(ex.total_marks);
        setPassingMarks(ex.passing_marks);
        setMaxAttempts(ex.max_attempts);
        setRandomizeQuestions(ex.randomize_questions);
        setRandomizeOptions(ex.randomize_options);
        setAutoSubmit(ex.auto_submit);
        setWarningLimit(ex.integrity_warning_limit);
        setAutoSubmitOnViolation(ex.auto_submit_on_violation);
        setReleaseMode(ex.result_release_mode);
        setInstructions(ex.instructions);
        setStatus(ex.status);
        setStartAt(ex.start_at ? ex.start_at.slice(0, 16) : '');
        setEndAt(ex.end_at ? ex.end_at.slice(0, 16) : '');
      }
    })();
    return () => {
      active = false;
    };
  }, [examId]);

  const handleSave = async (e: React.FormEvent, targetStatus?: ExamStatus) => {
    e.preventDefault();
    setError(null);

    const parsed = examFormSchema.safeParse({
      title,
      description,
      subject,
      board,
      class_level: classLevel,
      exam_code: examCode,
      duration_minutes: durationMinutes,
      total_marks: totalMarks,
      passing_marks: passingMarks,
      max_attempts: maxAttempts,
      randomize_questions: randomizeQuestions,
      randomize_options: randomizeOptions,
      auto_submit: autoSubmit,
      integrity_warning_limit: warningLimit,
      auto_submit_on_violation: autoSubmitOnViolation,
      result_release_mode: releaseMode,
      instructions,
      start_at: startAt ? new Date(startAt).toISOString() : null,
      end_at: endAt ? new Date(endAt).toISOString() : null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Validation failed');
      return;
    }

    setSaving(true);
    try {
      const svc = getDataService();
      if (isEdit && examId) {
        await svc.updateExam(examId, { ...parsed.data, status: targetStatus ?? status });
        navigate('/admin/exams');
      } else {
        const created = await svc.createExam({
          ...parsed.data,
          status: 'draft',
        });
        navigate(`/admin/questions?exam=${created.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save examination');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 860 }}>
      <div className="page-header">
        <div>
          <h1>{isEdit ? 'Edit Examination' : 'Create Examination'}</h1>
          <p className="page-subtitle">Configure examination metadata, timing, randomization, and integrity rules.</p>
        </div>
        {isEdit && examId && (
          <Link to={`/admin/questions?exam=${examId}`} className="btn btn-secondary">
            Manage Questions
          </Link>
        )}
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <form onSubmit={(e) => void handleSave(e)} className="card">
        <div className="form-group">
          <label htmlFor="ex-title" className="form-label">Examination Title</label>
          <input id="ex-title" className="form-control" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>

        <div className="form-group">
          <label htmlFor="ex-desc" className="form-label">Description</label>
          <textarea id="ex-desc" rows={2} className="form-control" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>

        <div className="grid-3">
          <div className="form-group">
            <label htmlFor="ex-subject" className="form-label">Subject</label>
            <input id="ex-subject" className="form-control" value={subject} onChange={(e) => setSubject(e.target.value)} required />
          </div>
          <div className="form-group">
            <label htmlFor="ex-board" className="form-label">Board</label>
            <input id="ex-board" className="form-control" value={board} onChange={(e) => setBoard(e.target.value)} required />
          </div>
          <div className="form-group">
            <label htmlFor="ex-class" className="form-label">Publish to Standard</label>
            <AdminStandardSelect id="ex-class" value={classLevel} onChange={setClassLevel} />
            <small className="form-hint">Students find this test under the selected standard.</small>
          </div>
        </div>

        <div className="grid-3">
          <div className="form-group">
            <label htmlFor="ex-code" className="form-label">Unique Exam Code</label>
            <input id="ex-code" className="form-control" value={examCode} onChange={(e) => setExamCode(e.target.value.toUpperCase())} required />
          </div>
          <div className="form-group">
            <label htmlFor="ex-dur" className="form-label">Duration (Minutes)</label>
            <input id="ex-dur" type="number" className="form-control" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} min={1} max={480} />
          </div>
          <div className="form-group">
            <label htmlFor="ex-att" className="form-label">Max Attempts</label>
            <input id="ex-att" type="number" className="form-control" value={maxAttempts} onChange={(e) => setMaxAttempts(Number(e.target.value))} min={1} max={20} />
          </div>
        </div>

        <div className="grid-3">
          <div className="form-group">
            <label htmlFor="ex-total" className="form-label">Total Marks</label>
            <input id="ex-total" type="number" className="form-control" value={totalMarks} onChange={(e) => setTotalMarks(Number(e.target.value))} min={1} />
          </div>
          <div className="form-group">
            <label htmlFor="ex-pass" className="form-label">Passing Marks</label>
            <input id="ex-pass" type="number" className="form-control" value={passingMarks} onChange={(e) => setPassingMarks(Number(e.target.value))} min={0} />
          </div>
          <div className="form-group">
            <label htmlFor="ex-warn" className="form-label">Integrity Warning Limit</label>
            <input id="ex-warn" type="number" className="form-control" value={warningLimit} readOnly min={3} max={3} />
          </div>
        </div>

        <div className="grid-2">
          <div className="form-group">
            <label htmlFor="ex-start" className="form-label">Schedule Start (Optional)</label>
            <input id="ex-start" type="datetime-local" className="form-control" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="ex-end" className="form-label">Schedule End (Optional)</label>
            <input id="ex-end" type="datetime-local" className="form-control" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="ex-release" className="form-label">Result Release Mode</label>
          <select id="ex-release" className="form-control" value={releaseMode} onChange={(e) => setReleaseMode(e.target.value as ResultReleaseMode)}>
            <option value="immediate">Immediate (Objective Exams)</option>
            <option value="after_manual_evaluation">After Manual Evaluation</option>
            <option value="manual_publish">Manual Administrator Publish</option>
          </select>
        </div>

        <div style={{ display: 'grid', gap: '0.45rem', marginBottom: '1rem' }}>
          <label><input type="checkbox" checked={randomizeQuestions} onChange={(e) => setRandomizeQuestions(e.target.checked)} /> Randomize Question Order per Attempt</label>
          <label><input type="checkbox" checked={randomizeOptions} onChange={(e) => setRandomizeOptions(e.target.checked)} /> Randomize MCQ Option Order per Attempt</label>
          <label><input type="checkbox" checked={autoSubmit} disabled /> Automatically Submit When Timer Expires</label>
          <label><input type="checkbox" checked={autoSubmitOnViolation} onChange={(e) => setAutoSubmitOnViolation(e.target.checked)} /> Auto-submit after three prolonged page departures or a five-second desktop fullscreen exit (reported signals, not proof of cheating)</label>
        </div>

        <div className="form-group">
          <label htmlFor="ex-inst" className="form-label">Candidate Instructions</label>
          <textarea id="ex-inst" rows={4} className="form-control" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Save Draft & Add Questions'}
          </button>
          <Link to="/admin/exams" className="btn btn-secondary">Cancel</Link>
        </div>
      </form>
    </div>
  );
};
