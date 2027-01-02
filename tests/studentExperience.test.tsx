import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { browseExams, canDownloadStudentPaper, examAvailability, responseText, standardOf } from '@/utils/standards';
import { StandardSelect } from '@/components/StandardPicker';
import { WrittenAnswer } from '@/components/WrittenAnswer';
import { QuestionPaper } from '@/components/PrintPreview';
import { SSC_GEOMETRY_EXAM, SSC_GEOMETRY_QUESTIONS } from '@/seeds/ssc-geometry-40m';
import type { Exam, Question, StudentResponse } from '@/types/domain';

const exam={...SSC_GEOMETRY_EXAM,id:'example-exam',status:'published',created_at:'2027-01-01T00:00:00Z',version:1} as Exam;
const question={...SSC_GEOMETRY_QUESTIONS[0],exam_id:exam.id,explanation:'PRIVATE ANSWER KEY',rubric:'PRIVATE RUBRIC'} as Question;

afterEach(cleanup);
describe('standard-specific examination workflow',()=>{
  it('normalizes legacy labels and filters by exact standard and published status',()=>{
    expect(standardOf('10th SSC')).toBe('10');
    expect(standardOf('Class 1')).toBe('1');
    expect(standardOf('Std 12 (HSC)')).toBe('12');
    const list=[exam,{...exam,id:'other',class_level:'Std 1'},{...exam,id:'draft',status:'draft' as const}];
    expect(browseExams(list,'10').map(x=>x.id)).toEqual(['example-exam']);
    expect(browseExams(list,'1').map(x=>x.id)).toEqual(['other']);
    expect(browseExams(list,'')).toEqual([]);
  });
  it('shows upcoming and closed states accurately',()=>{
    expect(examAvailability({...exam,start_at:'2027-01-03T00:00:00Z'},Date.parse('2027-01-02'))).toBe('upcoming');
    expect(examAvailability({...exam,end_at:'2027-01-01T00:00:00Z'},Date.parse('2027-01-02'))).toBe('closed');
  });
  it('does not offer students paper PDF during published or unpublished exams',()=>{
    expect(canDownloadStudentPaper(exam,'published')).toBe(false);
    expect(canDownloadStudentPaper({...exam,status:'closed'},'pending_evaluation')).toBe(false);
    expect(canDownloadStudentPaper({...exam,status:'closed'},'published')).toBe(true);
  });
  it('allows selecting all 12 standard options',()=>{
    const change=vi.fn();
    render(<StandardSelect id="test" value="" onChange={change}/>);
    expect(screen.getAllByRole('option')).toHaveLength(13);
    fireEvent.change(screen.getByRole('combobox'),{target:{value:'12'}});
    expect(change).toHaveBeenCalledWith('12');
  });
  it('inserts geometry notation into an actual written answer field',()=>{
    const change=vi.fn();
    render(<WrittenAnswer kind="proof" value="" onChange={change}/>);
    fireEvent.click(screen.getByRole('button',{name:'Insert ∠'}));
    expect(change).toHaveBeenCalledWith('∠');
    fireEvent.change(screen.getByRole('textbox',{name:'Your answer'}),{target:{value:'Given: AB = AC'}});
    expect(change).toHaveBeenCalledWith('Given: AB = AC');
  });
  it('renders a printable question paper without keys or rubrics',()=>{
    const {container}=render(<QuestionPaper exam={exam} questions={[question]}/>);
    expect(container.textContent).toContain(exam.title);
    expect(container.textContent).toContain(question.title);
    expect(container.textContent).not.toContain('PRIVATE ANSWER KEY');
    expect(container.textContent).not.toContain('PRIVATE RUBRIC');
  });
  it('displays student-written answers and option text, not option IDs',()=>{
    const q={...question,options:[{id:'id123',label:'A',text:'90 degrees'}]};
    expect(responseText(q,{is_answered:true,response:{value:'id123'}} as StudentResponse)).toBe('90 degrees');
    expect(responseText(q,{is_answered:true,response:{text:'My solution'}} as StudentResponse)).toBe('My solution');
    expect(responseText(q)).toBe('Not answered');
  });
});
