import type { AnswerKey, Question, StudentResponse } from '@/types/domain';

export interface QuestionEvalOutput {
  questionId: string;
  isObjective: boolean;
  awardedMarks: number | null;
  isCorrect: boolean | null;
}

export function isObjectiveQuestionKind(kind: Question['kind']): boolean {
  return (
    kind === 'mcq' ||
    kind === 'multiple_mcq' ||
    kind === 'true_false' ||
    kind === 'fill_blank' ||
    kind === 'numeric' ||
    kind === 'match_following'
  );
}

export function clampMarks(marks: number, maxMarks: number, minMarks = 0): number {
  if (Number.isNaN(marks) || !Number.isFinite(marks)) return 0;
  return Math.max(minMarks, Math.min(maxMarks, Number(marks.toFixed(2))));
}

export function computeLetterGrade(percentage: number): string {
  if (percentage >= 90) return 'A+';
  if (percentage >= 80) return 'A';
  if (percentage >= 70) return 'B+';
  if (percentage >= 60) return 'B';
  if (percentage >= 50) return 'C';
  if (percentage >= 35) return 'D';
  return 'F';
}

export function evaluateObjectiveQuestion(
  question: Question,
  response: StudentResponse | undefined,
  answerKey: AnswerKey | undefined,
  negativeMarkingRatio = 0
): QuestionEvalOutput {
  if (!isObjectiveQuestionKind(question.kind)) {
    return {
      questionId: question.id,
      isObjective: false,
      awardedMarks: response?.manual_marks ?? null,
      isCorrect: null,
    };
  }

  if (
    !response ||
    !response.is_answered ||
    response.response?.value === undefined ||
    response.response?.value === null ||
    response.response?.value === ''
  ) {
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
  const penalty = negativeMarkingRatio > 0 ? -(question.marks * negativeMarkingRatio) : 0;

  if (question.kind === 'mcq' || question.kind === 'true_false') {
    const normStudent = String(studentVal).trim().toLowerCase();
    const normKey = String(keyVal).trim().toLowerCase();
    const correct = normStudent === normKey;
    return {
      questionId: question.id,
      isObjective: true,
      awardedMarks: correct ? clampMarks(question.marks, question.marks) : penalty,
      isCorrect: correct,
    };
  }

  if (question.kind === 'fill_blank') {
    const normStudent = String(studentVal).trim().toLowerCase().replace(/\s+/g, ' ');
    const accepted = [
      String(keyVal),
      ...(answerKey.alternative_answers ?? []),
      ...(question.alternative_answers ?? []),
    ].map((s) => s.trim().toLowerCase().replace(/\s+/g, ' '));
    const correct = accepted.includes(normStudent);
    return {
      questionId: question.id,
      isObjective: true,
      awardedMarks: correct ? clampMarks(question.marks, question.marks) : penalty,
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
        return { questionId: question.id, isObjective: true, awardedMarks: penalty, isCorrect: false };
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

    return { questionId: question.id, isObjective: true, awardedMarks: penalty, isCorrect: false };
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
      awardedMarks: correct ? clampMarks(question.marks, question.marks) : penalty,
      isCorrect: correct,
    };
  }

  if (question.kind === 'match_following') {
    const sObj = (typeof studentVal === 'object' && studentVal !== null && !Array.isArray(studentVal))
      ? (studentVal as Record<string, string>)
      : {};
    const kObj = (typeof keyVal === 'object' && keyVal !== null && !Array.isArray(keyVal))
      ? (keyVal as unknown as Record<string, string>)
      : {};
    const keys = Object.keys(kObj);
    if (keys.length === 0) return { questionId: question.id, isObjective: true, awardedMarks: 0, isCorrect: false };
    const matched = keys.filter((k) => String(sObj[k] ?? '').trim().toLowerCase() === String(kObj[k]).trim().toLowerCase()).length;
    const allCorrect = matched === keys.length;
    const score = question.partial_marks_enabled
      ? clampMarks((matched / keys.length) * question.marks, question.marks)
      : allCorrect
        ? question.marks
        : 0;
    return {
      questionId: question.id,
      isObjective: true,
      awardedMarks: score,
      isCorrect: allCorrect,
    };
  }

  return {
    questionId: question.id,
    isObjective: false,
    awardedMarks: null,
    isCorrect: null,
  };
}
