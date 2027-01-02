import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SubjectVisual } from '@/components/SubjectVisual';
import { subjectVisualKind } from '@/utils/subjectVisual';

afterEach(cleanup);
describe('subject-specific 3D illustrations', () => {
  it.each([
    ['Mathematics Part II — Geometry', 'mathematics'],
    ['Geography (English Medium)', 'geography'],
    ['Physics', 'physics'],
    ['Biology', 'biology'],
    ['Chemistry', 'chemistry'],
    ['Marathi', 'language'],
    ['भूगोल', 'geography'],
    ['Unknown subject', 'general'],
  ])('maps %s to %s', (subject, expected) => {
    expect(subjectVisualKind(subject)).toBe(expected);
  });
  it('renders six mathematical cube faces and hides decoration from assistive technology', () => {
    const { container } = render(<SubjectVisual subject="Mathematics" />);
    expect(container.querySelector('.subject-visual')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('.subject-face')).toHaveLength(6);
    expect(container.textContent).toContain('π');
  });
  it('renders distinct globe and atomic designs', () => {
    const { rerender, container } = render(<SubjectVisual subject="Geography" />);
    expect(container.querySelector('.subject-globe')).toBeInTheDocument();
    rerender(<SubjectVisual subject="Physics" />);
    expect(container.querySelector('.subject-globe')).not.toBeInTheDocument();
    expect(container.querySelectorAll('.atom-electron')).toHaveLength(3);
  });
});
