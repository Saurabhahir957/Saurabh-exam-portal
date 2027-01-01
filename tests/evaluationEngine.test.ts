import { describe, expect, it } from 'vitest';
import { clampMarks, evaluateObjectiveQuestion } from '@/services/evaluationEngine';
import type { AnswerKey, Question, StudentResponse } from '@/types/domain';

const baseQ: Question = {
  id: 'q1',
  exam_id: 'e1',
  title: 'Test Q',
  prompt: 'Prompt',
  description: '',
  kind: 'mcq',
  options: [],
  marks: 4,
  position: 1,
  explanation: '',
  rubric: '',
  partial_marks_enabled: false,
  numerical_tolerance: 0,
  difficulty: 'easy',
  subject_tag: 'Geometry',
  chapter_tag: 'Pythagoras',
};

describe('evaluationEngine', () => {
  it('clamps awarded marks strictly between 0 and question marks', () => {
    expect(clampMarks(-5, 4)).toBe(0);
    expect(clampMarks(10, 4)).toBe(4);
    expect(clampMarks(2.5, 4)).toBe(2.5);
  });

  it('grades single MCQ accurately', () => {
    const key: AnswerKey = { question_id: 'q1', answer: { value: 'B' }, tolerance: 0, reference_solution: '' };
    const resp: StudentResponse = {
      attempt_id: 'a1',
      question_id: 'q1',
      response: { value: 'B' },
      is_marked_for_review: false,
      is_answered: true,
      saved_at: new Date().toISOString(),
    };
    expect(evaluateObjectiveQuestion(baseQ, resp, key).awardedMarks).toBe(4);
    expect(evaluateObjectiveQuestion(baseQ, { ...resp, response: { value: 'A' } }, key).awardedMarks).toBe(0);
  });

  it('grades numerical answers with configurable tolerance', () => {
    const numQ: Question = { ...baseQ, kind: 'numeric', marks: 2, numerical_tolerance: 0.05 };
    const key: AnswerKey = { question_id: 'q1', answer: { value: 12.5 }, tolerance: 0.05, reference_solution: '' };
    const resp: StudentResponse = {
      attempt_id: 'a1',
      question_id: 'q1',
      response: { value: 12.53 },
      is_marked_for_review: false,
      is_answered: true,
      saved_at: new Date().toISOString(),
    };
    expect(evaluateObjectiveQuestion(numQ, resp, key).awardedMarks).toBe(2);
    expect(evaluateObjectiveQuestion(numQ, { ...resp, response: { value: 12.8 } }, key).awardedMarks).toBe(0);
  });

  it('supports partial marks on multiple_mcq when enabled', () => {
    const multiQ: Question = { ...baseQ, kind: 'multiple_mcq', marks: 4, partial_marks_enabled: true };
    const key: AnswerKey = { question_id: 'q1', answer: { value: ['A', 'C'] }, tolerance: 0, reference_solution: '' };
    const partialResp: StudentResponse = {
      attempt_id: 'a1',
      question_id: 'q1',
      response: { value: ['A'] },
      is_marked_for_review: false,
      is_answered: true,
      saved_at: new Date().toISOString(),
    };
    expect(evaluateObjectiveQuestion(multiQ, partialResp, key).awardedMarks).toBe(2);
  });
});
