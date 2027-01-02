import { AdminStandardSelect } from '@/components/StandardPicker';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { MathText } from '@/components/MathText';
import { getDataService } from '@/services/dataService';
import type { Question } from '@/types/domain';

export const PaperGeneratorPage: React.FC = () => {
  const navigate = useNavigate();
  const [bank, setBank] = useState<Question[]>([]);
  const [title, setTitle] = useState('Generated Mathematics Assessment');
  const [board, setBoard] = useState('Maharashtra State Board');
  const [classLevel, setClassLevel] = useState('10th SSC');
  const [subject, setSubject] = useState('Mathematics Part II — Geometry');
  const [chapterFilter, setChapterFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [targetMarks, setTargetMarks] = useState(20);
  const [duration, setDuration] = useState(30);
  const [generated, setGenerated] = useState<Question[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void getDataService().listAllQuestions().then(setBank).catch(() => {});
  }, []);

  const chapters = Array.from(new Set(bank.map((q) => q.chapter_tag).filter(Boolean)));

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const pool = bank.filter((q) => {
      const chOk = chapterFilter === 'all' || q.chapter_tag === chapterFilter;
      const diffOk = difficultyFilter === 'all' || q.difficulty === difficultyFilter;
      return chOk && diffOk;
    });

    if (pool.length === 0) {
      setError('No questions in the bank match your filters.');
      return;
    }

    // Deduplicate by prompt & select greedily up to targetMarks
    const seen = new Set<string>();
    const picked: Question[] = [];
    let sum = 0;

    for (const q of pool) {
      const norm = q.prompt.trim().toLowerCase();
      if (seen.has(norm)) continue;
      if (sum + q.marks <= targetMarks) {
        seen.add(norm);
        picked.push(q);
        sum += q.marks;
      }
      if (sum === targetMarks) break;
    }

    setGenerated(picked);
    if (sum < targetMarks) {
      setError(`Matched ${picked.length} unique questions totaling ${sum} marks (available bank total for filter is less than ${targetMarks}).`);
    }
  };

  const handleSaveAsDraftExam = async () => {
    if (generated.length === 0) return;
    setSaving(true);
    try {
      const svc = getDataService();
      const total = generated.reduce((s, q) => s + q.marks, 0);
      const exam = await svc.createExam({
        title: title.trim(),
        description: `Generated from verified Question Bank (${generated.length} questions, ${total} marks).`,
        subject,
        board,
        class_level: classLevel,
        exam_code: `GEN-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        duration_minutes: duration,
        total_marks: total,
        passing_marks: Math.ceil(total * 0.35),
        status: 'draft',
        max_attempts: 1,
        randomize_questions: false,
        randomize_options: true,
        auto_submit: true,
        integrity_warning_limit: 3,
        auto_submit_on_violation: true,
        result_release_mode: 'after_manual_evaluation',
        instructions: 'Review generated questions carefully before publishing.',
      });
      await svc.bulkImportQuestions(
        exam.id,
        generated.map((q, idx) => ({
          ...q,
          position: idx + 1,
        }))
      );
      navigate(`/admin/exams/${exam.id}/edit`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create draft exam');
    } finally {
      setSaving(false);
    }
  };

  const generatedTotal = generated.reduce((s, q) => s + q.marks, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Intelligent Question Paper Generator</h1>
          <p className="page-subtitle">Assemble validated, duplicate-free examination papers from the verified question bank.</p>
        </div>
      </div>

      {error && <div className="alert alert-warning">{error}</div>}

      <form onSubmit={handleGenerate} className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="grid-3">
          <div className="form-group">
            <label className="form-label">Paper Title</label>
            <input className="form-control" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label">Board</label>
            <input className="form-control" value={board} onChange={(e) => setBoard(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Class</label>
            <AdminStandardSelect id="paper-standard" value={classLevel} onChange={setClassLevel} />
          </div>
        </div>

        <div className="grid-3">
          <div className="form-group">
            <label className="form-label">Subject</label>
            <input className="form-control" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Chapter Filter</label>
            <select className="form-control" value={chapterFilter} onChange={(e) => setChapterFilter(e.target.value)}>
              <option value="all">All Chapters</option>
              {chapters.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Difficulty</label>
            <select className="form-control" value={difficultyFilter} onChange={(e) => setDifficultyFilter(e.target.value)}>
              <option value="all">Balanced / All</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </div>
        </div>

        <div className="grid-2" style={{ maxWidth: 440 }}>
          <div className="form-group">
            <label className="form-label">Target Total Marks</label>
            <input type="number" className="form-control" min={1} max={200} value={targetMarks} onChange={(e) => setTargetMarks(Number(e.target.value))} />
          </div>
          <div className="form-group">
            <label className="form-label">Duration (Minutes)</label>
            <input type="number" className="form-control" min={5} max={240} value={duration} onChange={(e) => setDuration(Number(e.target.value))} />
          </div>
        </div>

        <button type="submit" className="btn btn-primary">
          <Sparkles size={16} /> Generate Validated Paper
        </button>
      </form>

      {generated.length > 0 && (
        <div className="card">
          <div className="card-header">
            <div>
              <h2 style={{ margin: 0 }}>Generated Paper Preview</h2>
              <span style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                {generated.length} Questions • Total {generatedTotal} Marks
              </span>
            </div>
            <button type="button" className="btn btn-primary btn-sm" disabled={saving} onClick={() => void handleSaveAsDraftExam()}>
              {saving ? 'Creating...' : 'Save as Draft Examination'}
            </button>
          </div>
          <ol style={{ paddingLeft: '1.25rem', margin: 0 }}>
            {generated.map((q) => (
              <li key={q.id} style={{ marginBottom: '0.65rem' }}>
                <strong>[{q.marks}m • {q.kind}]</strong> <MathText text={q.prompt} />
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
};
