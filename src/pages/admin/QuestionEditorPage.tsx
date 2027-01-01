import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { MathText } from '@/components/MathText';
import { getDataService } from '@/services/dataService';
import type { DifficultyLevel, Exam, QuestionKind, QuestionOption } from '@/types/domain';

export const QuestionEditorPage: React.FC = () => {
  const { questionId } = useParams<{ questionId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [exams, setExams] = useState<Exam[]>([]);
  const [examId, setExamId] = useState(searchParams.get('exam') ?? '');
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<QuestionKind>('mcq');
  const [marks, setMarks] = useState(1);
  const [position, setPosition] = useState(1);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');
  const [subjectTag, setSubjectTag] = useState('Geometry');
  const [chapterTag, setChapterTag] = useState('');
  const [tolerance, setTolerance] = useState(0);
  const [partialMarks, setPartialMarks] = useState(false);
  const [options, setOptions] = useState<QuestionOption[]>([
    { id: 'A', label: 'A', text: '' },
    { id: 'B', label: 'B', text: '' },
    { id: 'C', label: 'C', text: '' },
    { id: 'D', label: 'D', text: '' },
  ]);
  const [answerValue, setAnswerValue] = useState('');
  const [explanation, setExplanation] = useState('');
  const [rubric, setRubric] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const svc = getDataService();
      const exList = await svc.listExams(true);
      if (!active) return;
      setExams(exList);
      if (!examId && exList.length > 0) setExamId(exList[0].id);

      if (questionId) {
        const allQ = await svc.listAllQuestions();
        const found = allQ.find((q) => q.id === questionId);
        if (found && active) {
          setExamId(found.exam_id);
          setTitle(found.title);
          setPrompt(found.prompt);
          setDescription(found.description);
          setKind(found.kind);
          setMarks(found.marks);
          setPosition(found.position);
          setDifficulty(found.difficulty);
          setSubjectTag(found.subject_tag);
          setChapterTag(found.chapter_tag);
          setTolerance(found.numerical_tolerance);
          setPartialMarks(found.partial_marks_enabled);
          if (found.options.length > 0) setOptions(found.options);
          setExplanation(found.explanation);
          setRubric(found.rubric);

          const keys = await svc.getAnswerKeys(found.exam_id);
          const key = keys.find((k) => k.question_id === found.id);
          if (key) {
            setAnswerValue(
              Array.isArray(key.answer.value) ? key.answer.value.join(',') : String(key.answer.value ?? '')
            );
          }
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [questionId, examId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!examId || !prompt.trim()) {
      setError('Examination and question prompt are required.');
      return;
    }
    setSaving(true);
    try {
      const finalOptions =
        kind === 'true_false'
          ? [
              { id: 'true', label: 'True', text: 'True' },
              { id: 'false', label: 'False', text: 'False' },
            ]
          : kind === 'mcq' || kind === 'multiple_mcq'
            ? options.filter((o) => o.text.trim().length > 0)
            : [];

      const parsedAnswer =
        kind === 'multiple_mcq'
          ? answerValue.split(',').map((s) => s.trim()).filter(Boolean)
          : kind === 'numeric'
            ? Number(answerValue)
            : answerValue;

      await getDataService().upsertQuestion(
        {
          id: questionId,
          exam_id: examId,
          title: title.trim() || 'Question',
          prompt: prompt.trim(),
          description: description.trim(),
          kind,
          options: finalOptions,
          marks,
          position,
          explanation,
          rubric,
          partial_marks_enabled: partialMarks,
          numerical_tolerance: tolerance,
          difficulty,
          subject_tag: subjectTag,
          chapter_tag: chapterTag,
        },
        answerValue.trim()
          ? {
              answer: { value: parsedAnswer },
              tolerance,
              reference_solution: explanation,
            }
          : undefined
      );
      navigate(`/admin/questions?exam=${examId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save question');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ maxWidth: 880 }}>
      <div className="page-header">
        <div>
          <h1>{questionId ? 'Edit Question' : 'Create Question'}</h1>
          <p className="page-subtitle">Configure question content, KaTeX notation, answer key, and marking rubric.</p>
        </div>
        <Link to="/admin/questions" className="btn btn-secondary">Back to Question Bank</Link>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <form onSubmit={handleSave} className="card">
        <div className="grid-2">
          <div className="form-group">
            <label htmlFor="q-exam" className="form-label">Target Examination</label>
            <select id="q-exam" className="form-control" value={examId} onChange={(e) => setExamId(e.target.value)} required>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="q-kind" className="form-label">Question Type</label>
            <select id="q-kind" className="form-control" value={kind} onChange={(e) => setKind(e.target.value as QuestionKind)}>
              <option value="mcq">Single-Answer MCQ</option>
              <option value="multiple_mcq">Multiple-Answer MCQ</option>
              <option value="true_false">True or False</option>
              <option value="numeric">Numerical Answer</option>
              <option value="short_answer">Short Answer</option>
              <option value="long_answer">Long Answer</option>
              <option value="equation">Mathematical Equation</option>
              <option value="proof">Geometry Proof</option>
              <option value="construction">Geometry Construction</option>
              <option value="diagram">Diagram-based Question</option>
              <option value="image">Image-based Question</option>
            </select>
          </div>
        </div>

        <div className="form-group">
          <label htmlFor="q-title" className="form-label">Question Title</label>
          <input id="q-title" className="form-control" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>

        <div className="form-group">
          <label htmlFor="q-prompt" className="form-label">Question Prompt (supports $LaTeX$ KaTeX)</label>
          <textarea id="q-prompt" rows={3} className="form-control" value={prompt} onChange={(e) => setPrompt(e.target.value)} required />
          {prompt && (
            <div style={{ padding: '0.6rem', background: 'var(--bg-muted)', borderRadius: 6, marginTop: '0.35rem' }}>
              <small style={{ color: 'var(--text-muted)' }}>Live Preview:</small>{' '}
              <MathText text={prompt} />
            </div>
          )}
        </div>

        <div className="grid-3">
          <div className="form-group">
            <label htmlFor="q-marks" className="form-label">Marks</label>
            <input id="q-marks" type="number" step="0.5" min="0.5" className="form-control" value={marks} onChange={(e) => setMarks(Number(e.target.value))} />
          </div>
          <div className="form-group">
            <label htmlFor="q-pos" className="form-label">Position</label>
            <input id="q-pos" type="number" min="1" className="form-control" value={position} onChange={(e) => setPosition(Number(e.target.value))} />
          </div>
          <div className="form-group">
            <label htmlFor="q-diff" className="form-label">Difficulty</label>
            <select id="q-diff" className="form-control" value={difficulty} onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
        </div>

        <div className="grid-2">
          <div className="form-group">
            <label htmlFor="q-sub" className="form-label">Subject Tag</label>
            <input id="q-sub" className="form-control" value={subjectTag} onChange={(e) => setSubjectTag(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="q-chap" className="form-label">Chapter Tag</label>
            <input id="q-chap" className="form-control" value={chapterTag} onChange={(e) => setChapterTag(e.target.value)} />
          </div>
        </div>

        {(kind === 'mcq' || kind === 'multiple_mcq') && (
          <div className="form-group">
            <label className="form-label">Answer Options</label>
            {options.map((opt, idx) => (
              <div key={opt.id} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.4rem', alignItems: 'center' }}>
                <strong style={{ width: 24 }}>{opt.label}</strong>
                <input
                  className="form-control"
                  value={opt.text}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, text: e.target.value } : o)))
                  }
                  placeholder={`Option ${opt.label}`}
                />
              </div>
            ))}
          </div>
        )}

        <div className="grid-2">
          <div className="form-group">
            <label htmlFor="q-ans" className="form-label">
              Correct Answer {kind === 'multiple_mcq' ? '(comma-separated IDs e.g. A,C)' : ''}
            </label>
            <input id="q-ans" className="form-control" value={answerValue} onChange={(e) => setAnswerValue(e.target.value)} />
          </div>
          {kind === 'numeric' && (
            <div className="form-group">
              <label htmlFor="q-tol" className="form-label">Numerical Tolerance (±)</label>
              <input id="q-tol" type="number" step="0.001" min="0" className="form-control" value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} />
            </div>
          )}
        </div>

        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.85rem' }}>
          <input type="checkbox" checked={partialMarks} onChange={(e) => setPartialMarks(e.target.checked)} />
          <span>Enable Partial Marking</span>
        </label>

        <div className="form-group">
          <label htmlFor="q-rubric" className="form-label">Marking Rubric</label>
          <textarea id="q-rubric" rows={2} className="form-control" value={rubric} onChange={(e) => setRubric(e.target.value)} />
        </div>

        <div className="form-group">
          <label htmlFor="q-exp" className="form-label">Reference Solution / Explanation</label>
          <textarea id="q-exp" rows={2} className="form-control" value={explanation} onChange={(e) => setExplanation(e.target.value)} />
        </div>

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving...' : 'Save Question'}
        </button>
      </form>
    </div>
  );
};
