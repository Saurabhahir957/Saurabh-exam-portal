import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Edit, PlusCircle, Trash2, FileText } from 'lucide-react';
import { getDataService } from '@/services/dataService';
import { PrintPreview, QuestionPaper } from '@/components/PrintPreview';
import { STANDARDS, standardLabel, examMatchesStandard } from '@/utils/standards';
import type { Exam, ExamStatus, Question } from '@/types/domain';

export const ExamManagementPage: React.FC = () => {
  const [exams, setExams] = useState<Exam[]>([]);
  const [standard, setStandard] = useState('all');
  const [paper, setPaper] = useState<{exam:Exam;questions:Question[]}|null>(null);
  const [paperLoading, setPaperLoading] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadExams = async () => {
    setLoading(true);
    try {
      const list = await getDataService().listExams(true);
      setExams(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load examinations');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadExams();
  }, []);

  const handleStatusChange = async (examId: string, status: ExamStatus) => {
    setError(null);
    setMessage(null);
    try {
      await getDataService().setExamStatus(examId, status);
      setMessage(`Examination status updated to ${status}.`);
      await loadExams();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleDuplicate = async (examId: string) => {
    setError(null);
    try {
      const copy = await getDataService().duplicateExam(examId);
      setMessage(`Duplicated examination as "${copy.title}".`);
      await loadExams();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Duplication failed');
    }
  };

  const handleDelete = async (examId: string) => {
    setError(null);
    try {
      await getDataService().deleteExam(examId);
      setMessage('Draft examination deleted.');
      await loadExams();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const copyShareLink = (code: string) => {
    const url = `${window.location.origin}${window.location.pathname}#/student/join?code=${encodeURIComponent(code)}`;
    void navigator.clipboard?.writeText(url);
    setMessage(`Copied shareable link for code ${code}.`);
  };

  const openPaper = async (exam:Exam) => {
    setPaperLoading(exam.id); setError(null);
    try { setPaper({exam,questions:await getDataService().listQuestions(exam.id)}); }
    catch(err){setError(err instanceof Error?err.message:'Unable to open question paper.');}
    finally{setPaperLoading('');}
  };

  const filtered = exams.filter((e) => {
    const matchesSearch =
      !search.trim() ||
      e.title.toLowerCase().includes(search.toLowerCase()) ||
      e.exam_code.toLowerCase().includes(search.toLowerCase()) ||
      e.subject.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' || e.status === statusFilter;
    return matchesSearch && matchesStatus && (standard==='all'||examMatchesStandard(e,standard));
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Examination Management</h1>
          <p className="page-subtitle">Create, publish, close, duplicate, and share examinations.</p>
        </div>
        <Link to="/admin/exams/new" className="btn btn-primary">
          <PlusCircle size={16} /> Create Examination
        </Link>
      </div>

      {paper&&<PrintPreview title="Question paper" onClose={()=>setPaper(null)}><QuestionPaper exam={paper.exam} questions={paper.questions}/></PrintPreview>}
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          <input
            type="search"
            className="form-control"
            style={{ maxWidth: 320 }}
            placeholder="Search by title, code, or subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select aria-label="Filter by standard" className="form-control" style={{maxWidth:180}} value={standard} onChange={e=>setStandard(e.target.value)}>
            <option value="all">All standards</option>
            {STANDARDS.map(s=><option key={s} value={s}>{standardLabel(s)}</option>)}
          </select>
          <select
            className="form-control"
            style={{ maxWidth: 200 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="published">Published</option>
            <option value="closed">Closed</option>
            <option value="archived">Archived</option>
          </select>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <p>Loading examinations...</p>
        ) : filtered.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No examinations match your filter.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Code</th>
                  <th>Marks / Duration</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <strong>{e.title}</strong>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {e.board} • {e.class_level} • v{e.version}
                      </div>
                    </td>
                    <td><code>{e.exam_code}</code></td>
                    <td>{e.total_marks}m / {e.duration_minutes}m</td>
                    <td>
                      <span
                        className={`badge ${
                          e.status === 'published'
                            ? 'badge-success'
                            : e.status === 'draft'
                              ? 'badge-warning'
                              : 'badge-muted'
                        }`}
                      >
                        {e.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                        <Link to={`/admin/exams/${e.id}/edit`} className="btn btn-secondary btn-sm">
                          <Edit size={13} /> Edit
                        </Link>
                        {e.status === 'draft' && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleStatusChange(e.id, 'published')}>
                            Publish to {e.class_level}
                          </button>
                        )}
                        {e.status === 'published' && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleStatusChange(e.id, 'closed')}>
                            Close
                          </button>
                        )}
                        {e.status !== 'archived' && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleStatusChange(e.id, 'archived')}>
                            Archive
                          </button>
                        )}
                        <button type="button" className="btn btn-secondary btn-sm" disabled={Boolean(paperLoading)} onClick={()=>void openPaper(e)}>
                          <FileText size={14}/> {paperLoading===e.id?'Opening…':'Question paper PDF'}
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleDuplicate(e.id)}>
                          <Copy size={13} /> Duplicate
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => copyShareLink(e.exam_code)}>
                          Share Link
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleDelete(e.id)}>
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
