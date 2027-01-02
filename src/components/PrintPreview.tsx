import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { MathText } from '@/components/MathText';
import type { Exam, Question } from '@/types/domain';

export const PrintPreview:React.FC<{title:string;onClose:()=>void;children:React.ReactNode}>=({title,onClose,children})=>{
  const close=useRef<HTMLButtonElement>(null);
  const content=useRef<HTMLDivElement>(null);
  const [preparing,setPreparing]=useState(false);
  useEffect(()=>{
    const old=document.body.style.overflow;
    document.body.style.overflow='hidden';
    close.current?.focus();
    return ()=>{document.body.style.overflow=old;};
  },[]);
  async function print(){
    setPreparing(true);
    try{
      await document.fonts?.ready;
      await Promise.all(Array.from(content.current?.querySelectorAll('img')??[]).map(img=>img.decode().catch(()=>{})));
      window.print();
    }finally{setPreparing(false);}
  }
  return createPortal(<div className="paper-print-overlay" role="dialog" aria-modal="true" aria-label={title} onKeyDown={e=>{if(e.key==='Escape')onClose();}}>
    <div className="print-toolbar"><div><strong>{title}</strong><small>Choose Save as PDF in the print menu.</small></div><div className="print-actions"><button className="btn btn-primary" type="button" disabled={preparing} onClick={()=>void print()}><Printer size={15}/>{preparing?'Preparing…':'Print / Save PDF'}</button><button className="btn btn-secondary" ref={close} type="button" aria-label="Close preview" onClick={onClose}><X size={18}/></button></div></div>
    <div className="print-document" ref={content}>{children}</div>
  </div>,document.body);
};

export const QuestionPaper:React.FC<{exam:Exam;questions:Question[]}>=({exam,questions})=><article className="paper-sheet">
  <header className="paper-heading"><p>SAURABH EXAM PORTAL</p><h1>{exam.title}</h1><div>{exam.board} · {exam.class_level} · {exam.subject}</div></header>
  <div className="paper-meta"><span><strong>Duration:</strong> {exam.duration_minutes} min</span><span><strong>Total marks:</strong> {exam.total_marks}</span><span><strong>Questions:</strong> {questions.length}</span></div>
  <div className="paper-name-line">Name: ____________________________ &nbsp; Roll no.: __________</div>
  {exam.instructions&&<div className="paper-instructions"><strong>Instructions</strong><p><MathText text={exam.instructions}/></p></div>}
  {questions.length===0&&<p>No questions have been added to this exam.</p>}
  {questions.map((q,i)=><section className="paper-question" key={q.id}>
    <div className="paper-question-head"><strong>Q{i+1}. {q.title}</strong><span>{q.marks} {q.marks===1?'mark':'marks'}</span></div>
    <div className="paper-prose"><MathText text={q.prompt}/>{q.description&&<p><MathText text={q.description}/></p>}</div>
    {q.diagram_svg&&<img className="paper-diagram" src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(q.diagram_svg)} alt="Question diagram"/>}
    {q.image_url&&<img className="paper-diagram" src={q.image_url} alt="Question illustration"/>}
    {q.options?.length>0&&<ol className="paper-options" type="A">{q.options.map(o=><li key={o.id}><MathText text={o.text}/></li>)}</ol>}
  </section>)}
  <footer className="paper-footer">End of question paper</footer>
</article>;
