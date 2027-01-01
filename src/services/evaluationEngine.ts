import type { AnswerKey, Question, StudentResponse } from '@/types/domain';

export interface QuestionEvalOutput {
  questionId: string;
  isObjective: boolean;
  awardedMarks: number | null;
  isCorrect: boolean | null;
}

export function isObjectiveQuestionKind(kind: Question['kind']): boolean {
  return kind === 'mcq' || kind === 'multiple_mcq' || kind === 'true_false' || kind === 'numeric';
}

export function clampMarks(marks: number, maxMarks: number): number {
  if (Number.isNaN(marks) || !Number.isFinite(marks)) return 0;
  return Math.max(0, Math.min(maxMarks, Number(marks.toFixed(2))));
}

export function evaluateObjectiveQuestion(
  question: Question,
  response: StudentResponse | undefined,
  answerKey: AnswerKey | undefined
): QuestionEvalOutput {
  if (!isObjectiveQuestionKind(question.kind)) {
    return {
      questionId: question.id,
      isObjective: false,
      awardedMarks: response?.manual_marks ?? null,
      isCorrect: null,
    };
  }

  if (!response || !response.is_answered || response.response?.value === undefined || response.response?.value === null || response.response?.value === '') {
    return {
      questionId: question.id,
      isObjective: true,
      awardedMarks: 0,
      isCorrect: false,
    };
  }

  if (!answerKey) {
    return {
      questionId: question.id,
      isObjective: true,
      awardedMarks: 0,
      isCorrect: false,
    };
  }

  const studentVal = response.response.value;
  const keyVal = answerKey.answer.value;

  if (question.kind === 'mcq' || question.kind === 'true_false') {
    const normStudent = String(studentVal).trim().toLowerCase();
    const normKey = String(keyVal).trim().toLowerCase();
    const correct = normStudent === normKey;
    return {
      questionId: question.id,
      isObjective: true,
      awardedMarks: correct ? clampMarks(question.marks, question.marks) : 0,
      isCorrect: correct,
    };
  }

  if (question.kind === 'multiple_mcq') {
    const selected = Array.isArray(studentVal) ? studentVal.map((s) => String(s).trim().toLowerCase()) : [];
    const expected = Array.isArray(keyVal) ? keyVal.map((s) => String(s).trim().toLowerCase()) : [];
    if (expected.length === 0) {
      return { questionId: question.id, isObjective: true, awardedMarks: 0, isCorrect: false };
    }
    const expectedSet = new Set(expected);
    const selectedSet = new Set(selected);
    const exactMatch =
      selectedSet.size === expectedSet.size && [...expectedSet].every((v) => selectedSet.has(v));

    if (exactMatch) {
      return {
        questionId: question.id,
        isObjective: true,
        awardedMarks: clampMarks(question.marks, question.marks),
        isCorrect: true,
      };
    }

    if (question.partial_marks_enabled) {
      const hasWrongSelection = [...selectedSet].some((v) => !expectedSet.has(v));
      if (hasWrongSelection) {
        return { questionId: question.id, isObjective: true, awardedMarks: 0, isCorrect: false };
      }
      const correctPicked = [...selectedSet].filter((v) => expectedSet.has(v)).length;
      const partial = (correctPicked / expectedSet.size) * question.marks;
      return {
        questionId: question.id,
        isObjective: true,
        awardedMarks: clampMarks(partial, question.marks),
        isCorrect: false,
      };
    }

    return { questionId: question.id, isObjective: true, awardedMarks: 0, isCorrect: false };
  }

  if (question.kind === 'numeric') {
    const sNum = Number(studentVal);
    const kNum = Number(keyVal);
    const tol = Math.max(0, answerKey.tolerance ?? question.numerical_tolerance ?? 0);
    if (!Number.isFinite(sNum) || !Number.isFinite(kNum)) {
      return { questionId: question.id, isObjective: true, awardedMarks: 0, isCorrect: false };
    }
    const correct = Math.abs(sNum - kNum) <= tol;
    return {
      questionId: question.id,
      isObjective: true,
      awardedMarks: correct ? clampMarks(question.marks, question.marks) : 0,
      isCorrect: correct,
    };
  }

  return {
    questionId: question.id,
    isObjective: false,
    awardedMarks: null,
    isCorrect: null,
  };
}
