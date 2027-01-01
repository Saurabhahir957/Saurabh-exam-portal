import { describe, expect, it } from 'vitest';
import {
  SSC_GEOMETRY_ANSWER_KEYS,
  SSC_GEOMETRY_EXAM,
  SSC_GEOMETRY_QUESTIONS,
} from '@/seeds/ssc-geometry-40m';

describe('SSC Maharashtra Board Geometry 40-mark seed exam', () => {
  it('totals exactly 40 marks across all questions', () => {
    const sum = SSC_GEOMETRY_QUESTIONS.reduce((acc, q) => acc + q.marks, 0);
    expect(sum).toBe(40);
    expect(SSC_GEOMETRY_EXAM.total_marks).toBe(40);
    expect(SSC_GEOMETRY_EXAM.duration_minutes).toBe(45);
  });

  it('matches the required topic marks distribution', () => {
    const byChapter = (chapter: string) =>
      SSC_GEOMETRY_QUESTIONS.filter((q) => q.chapter_tag === chapter).reduce((acc, q) => acc + q.marks, 0);

    expect(byChapter('Pythagoras Theorem')).toBe(10);
    expect(byChapter('Geometric Mean')).toBe(5);
    expect(byChapter('Circle and Tangents')).toBe(10);
    expect(byChapter('Geometric Constructions')).toBe(15);
  });

  it('has an answer key and rubric for every question', () => {
    const keyIds = new Set(SSC_GEOMETRY_ANSWER_KEYS.map((k) => k.question_id));
    for (const q of SSC_GEOMETRY_QUESTIONS) {
      expect(keyIds.has(q.id)).toBe(true);
      expect(q.rubric.length).toBeGreaterThan(0);
    }
  });
});
