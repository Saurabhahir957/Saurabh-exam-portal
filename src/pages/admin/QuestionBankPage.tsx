import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download, PlusCircle, Trash2, Upload } from 'lucide-react';
import { MathText } from '@/components/MathText';
import { downloadCsv } from '@/services/csvService';
import { getDataService } from '@/services/dataService';
import { bulkQuestionImportSchema } from '@/validation/schemas';
import type { Exam, Question } from '@/types/domain';

export const QuestionBankPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialExam = searchParams.get('exam') ?? '';

  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedExamId, setSelectedExamId] = useState<string>(initialExam);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [kindFilter, setKindFilter] = useState<string>('all');
  const [jsonInput, setJsonInput] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async (examId: string) => {
    const svc = getDataService();
    const [exList, qList] = await Promise.all([
      svc.listExams(true),
      examId ? svc.listQuestions(examId) : svc.listAllQuestions(),
    ]);
    setExams(exList);
    setQuestions(qList);
    if (!examId && exList.length > 0 && !selectedExamId) {
      setSelectedExamId(exList[0].id);
    }
  };

  useEffect(() => {
    void loadData(selectedExamId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedExamId]);

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    if (!selectedExamId) {
      setError('Please select a target examination first.');
      return;
    }
    try {
      const raw = JSON.parse(jsonInput);
      const parsed = bulkQuestionImportSchema.safeParse(raw);
      if (!parsed.success) {
        setError(`Validation error: ${parsed.error.issues[0]?.message ?? 'Invalid JSON schema'}`);
        return;
      }
      const added = await getDataService().bulkImportQuestions(
        selectedExamId,
        parsed.data.questions.map((q, idx) => ({
          ...q,
          title: q.title ?? `Question ${idx + 1}`,
          position: q.position ?? questions.length + idx + 1,
        }))
      );
      setMessage(`Successfully imported ${added.length} validated questions.`);
      setJsonInput('');
      setShowImport(false);
      await loadData(selectedExamId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON format');
    }
  };

  const handleDelete = async (id: string) => {
    await getDataService().deleteQuestion(id);
    setMessage('Question deleted.');
    await loadData(selectedExamId);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ schema_version: '1.0', questions }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `questions-${selectedExamId || 'all'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    downloadCsv(
      `questions-${selectedExamId || 'all'}.csv`,
      ['Position', 'Title', 'Kind', 'Marks', 'Difficulty', 'Chapter', 'Prompt'],
      questions.map((q) => [q.position, q.title, q.kind, q.marks, q.difficulty, q.chapter_tag, q.prompt])
    );
  };

  const filtered = questions.filter((q) => kindFilter === 'all' || q.kind === kindFilter);
  const totalMarks = filtered.reduce((sum, q) => sum + q.marks, 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Question Bank &amp; JSON Import</h1>
          <p className="page-subtitle">Manage questions, mathematical notation, rubrics, and bulk JSON imports.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Link to={`/admin/questions/new${selectedExamId ? `?exam=${selectedExamId}` : ''}`} className="btn btn-primary">
            <PlusCircle size={16} /> Add Question
          </Link>
          <button type="button" className="btn btn-secondary" onClick={() => setShowImport((s) => !s)}>
            <Upload size={16} /> Bulk JSON Import
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleExportJson}>
            <Download size={16} /> Export JSON
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleExportCsv}>
            Export CSV
          </button>
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      {showImport && (
        <form onSubmit={handleBulkImport} className="card" style={{ marginBottom: '1rem' }}>
          <h3>Bulk JSON Question Import</h3>
          <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
            Paste a JSON object matching <code>{`{ "questions": [ { "prompt": "...", "kind": "mcq", "marks": 1, ... } ] }`}</code>.
            Every question is validated before saving.
          </p>
          <textarea
            rows={8}
            className="form-control"
            style={{ fontFamily: 'var(--font-mono)', fontSize: '0.82rem', marginBottom: '0.75rem' }}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            placeholder='{"schema_version":"1.0","questions":[...]}'
            required
          />
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button type="submit" className="btn btn-primary btn-sm">Validate &amp; Import</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowImport(false)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            <select
              className="form-control"
              style={{ maxWidth: 340 }}
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
            >
              <option value="">All Examinations</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>{ex.title} ({ex.exam_code})</option>
              ))}
            </select>

            <select
              className="form-control"
              style={{ maxWidth: 200 }}
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}
            >
              <option value="all">All Question Types</option>
              <option value="mcq">Single MCQ</option>
              <option value="multiple_mcq">Multiple MCQ</option>
              <option value="true_false">True / False</option>
              <option value="numeric">Numerical</option>
              <option value="short_answer">Short Answer</option>
              <option value="long_answer">Long Answer</option>
              <option value="equation">Equation</option>
              <option value="proof">Geometry Proof</option>
              <option value="construction">Geometry Construction</option>
              <option value="diagram">Diagram</option>
              <option value="image">Image-based</option>
            </select>
          </div>
          <span className="badge badge-navy">{filtered.length} Questions • Total {totalMarks} Marks</span>
        </div>
      </div>

      <div className="card">
        {filtered.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No questions found for the selected filter.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Title &amp; Prompt</th>
                  <th>Type</th>
                  <th>Chapter</th>
                  <th>Marks</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((q) => (
                  <tr key={q.id}>
                    <td>{q.position}</td>
                    <td>
                      <strong>{q.title}</strong>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                        <MathText text={q.prompt} />
                      </div>
                    </td>
                    <td><span className="badge badge-muted">{q.kind}</span></td>
                    <td>{q.chapter_tag || '-'}</td>
                    <td><strong>{q.marks}</strong></td>
                    <td>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        <Link to={`/admin/questions/${q.id}/edit?exam=${q.exam_id}`} className="btn btn-secondary btn-sm">
                          Edit
                        </Link>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleDelete(q.id)}>
                          <Trash2 size={13} />
                        </button>
                      </div>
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
