import { AdminStandardSelect } from '@/components/StandardPicker';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { MathText } from '@/components/MathText';
import { getDataService } from '@/services/dataService';
import type { Exam, Question } from '@/types/domain';
import { matchingQuestionPool, selectExactPaper } from '@/utils/paperSelection';
import { isObjectiveQuestionKind } from '@/services/evaluationEngine';

export const PaperGeneratorPage: React.FC = () => {
  const navigate = useNavigate();
  const [bank, setBank] = useState<Question[]>([]);
  const [exams,setExams] = useState<Exam[]>([]);
  const [bankLoading,setBankLoading] = useState(true);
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
    const service=getDataService();
    void Promise.all([service.listAllQuestions(),service.listExams(true)]).then(([questions, papers]) => {setBank(questions);setExams(papers);}).catch(e=>setError(e instanceof Error?e.message:'Bank unavailable')).finally(()=>setBankLoading(false));
  }, []);

  const filter={board,classLevel,subject,chapter:chapterFilter,difficulty:difficultyFilter};
  const chapters=Array.from(new Set(matchingQuestionPool(bank,exams,{...filter,chapter:'all',difficulty:'all'}).map(q=>q.chapter_tag).filter(Boolean)));
  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault(); setError(null); setGenerated([]);
    const picked=selectExactPaper(matchingQuestionPool(bank,exams,filter),targetMarks);
    if(!picked){setError('No exact, unique '+targetMarks+'-mark paper fits the selected board, standard, subject and filters. Add questions or change the target.');return;}
    setGenerated(picked);
  };

  const handleSaveAsDraftExam = async () => {
    if (!generated.length || generated.some(q=>!matchingQuestionPool(bank,exams,filter).some(item=>item.id===q.id)) || Math.round(generated.reduce((sum,q)=>sum+q.marks,0)*100)!==Math.round(targetMarks*100)) {setGenerated([]);setError('Filters changed. Generate a new preview.');return;}
    setSaving(true);
    try {
      const svc = getDataService();
      const total = Number(generated.reduce((s, q) => s + q.marks, 0).toFixed(2));
      const sourceIds=[...new Set(generated.map(q=>q.exam_id))];
      const keyRows=(await Promise.all(sourceIds.map(id=>svc.getAnswerKeys(id)))).flat();
      const keyMap=new Map(keyRows.map(key=>[key.question_id,key]));
      if(generated.some(q=>isObjectiveQuestionKind(q.kind)&&(!keyMap.has(q.id)||keyMap.get(q.id)?.answer?.value==null)))throw new Error('A selected objective question is missing its answer key. Fix the question bank first.');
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
      try {
        for (const [idx,q] of generated.entries()) {
          const {id:sourceId,exam_id:sourceExam,...fields}=q;
          void sourceExam;
          const key=keyMap.get(sourceId);
          const {question_id:unused,...keyFields}=key??{question_id:sourceId};
          void unused;
          await svc.upsertQuestion({...fields,exam_id:exam.id,position:idx+1},key?keyFields as Omit<typeof key,'question_id'>:undefined);
        }
      } catch(err) {
        // An interrupted import remains a draft; it can never be accidentally published.
        setError('Draft created but import interrupted. Open Exam Management to complete or delete it. '+String(err));
        return;
      }
      navigate(`/admin/exams/${exam.id}/edit`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create draft exam');
    } finally {
      setSaving(false);
    }
  };

  const generatedTotal = Number(generated.reduce((s, q) => s + q.marks, 0).toFixed(2));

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
            <input className="form-control" value={subject} list="paper-subjects" onChange={(e) => {setSubject(e.target.value); setChapterFilter('all');}} />
            <datalist id="paper-subjects">{[...new Set(exams.map(e=>e.subject))].map(s=><option key={s} value={s}/>)}</datalist>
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

        <button type="submit" disabled={bankLoading || saving} className="btn btn-primary">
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
            <button type="button" className="btn btn-primary btn-sm" disabled={saving || generatedTotal!==targetMarks} onClick={() => void handleSaveAsDraftExam()}>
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
