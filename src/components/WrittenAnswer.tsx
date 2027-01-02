import React, { useRef } from 'react';
import type { QuestionKind } from '@/types/domain';
const SYMBOLS=['∠','°','⊥','∥','△','√','²','³','π','±','×','÷','≠','≤','≥','∴','∵'];
export const WrittenAnswer:React.FC<{value:string;kind:QuestionKind;onChange:(value:string)=>void}>=({value,kind,onChange})=>{
  const input=useRef<HTMLTextAreaElement>(null);
  const proof=['theorem','proof'].includes(kind);
  const words=value.trim()?value.trim().split(/\s+/).length:0;
  const insert=(symbol:string)=>{
    const field=input.current;
    if(!field)return;
    const start=field.selectionStart,end=field.selectionEnd;
    onChange(value.slice(0,start)+symbol+value.slice(end));
    requestAnimationFrame(()=>{field.focus();field.setSelectionRange(start+symbol.length,start+symbol.length);});
  };
  return <div className="answer-editor">
    <div className="answer-editor-heading"><label htmlFor="descriptive-answer" className="form-label">Your answer</label><span className="answer-count">{words} {words===1?'word':'words'}</span></div>
    <p className="answer-hint">{proof?'Write Given, To Prove, and each proof step with its reason.':kind==='equation'?'Write each calculation on a new line, including your final answer.':'Write your answer clearly. Use a new line for each step.'}</p>
    <div className="answer-toolbar" role="group" aria-label="Mathematical symbols">
      {SYMBOLS.map(symbol=><button type="button" key={symbol} className="symbol-button" aria-label={'Insert '+symbol} onMouseDown={e=>e.preventDefault()} onClick={()=>insert(symbol)}>{symbol}</button>)}
    </div>
    <textarea ref={input} id="descriptive-answer" className="form-control answer-writing" rows={proof||kind==='long_answer'?10:6} value={value} onChange={e=>onChange(e.target.value)} placeholder={proof?'Given:\nTo prove:\nProof:':'Write your answer here…'} spellCheck={false} />
    <div className="answer-editor-footer">Use the symbols above to enter geometry and mathematics notation.</div>
  </div>;
};
