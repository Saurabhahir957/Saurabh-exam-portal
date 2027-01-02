import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExamStartCountdown } from '@/components/ExamStartCountdown';
import { useExamClock } from '@/hooks/useExamClock';
import { examAvailability } from '@/utils/standards';
import type { Exam } from '@/types/domain';

const start = Date.parse('2027-01-02T13:30:00+05:30');
const exam = { status: 'published', start_at: new Date(start).toISOString(), end_at: new Date(start + 3600000).toISOString() } as Exam;

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('upcoming examination countdown', () => {
  it('shows remaining hours, minutes and seconds without rounding down early', () => {
    const { rerender } = render(<ExamStartCountdown exam={exam} now={start - 3661000} />);
    expect(screen.getByRole('timer')).toHaveTextContent('01:01:01');
    rerender(<ExamStartCountdown exam={exam} now={start - 1} />);
    expect(screen.getByRole('timer')).toHaveTextContent('00:00:01');
  });
  it('supports dates more than one day away and hides for unscheduled or closed exams', () => {
    const { rerender } = render(<ExamStartCountdown exam={exam} now={start - 49 * 3600000} />);
    expect(screen.getByRole('timer')).toHaveTextContent('49:00:00');
    rerender(<ExamStartCountdown exam={{ ...exam, start_at: null }} now={start - 1000} />);
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    rerender(<ExamStartCountdown exam={{ ...exam, status: 'closed' }} now={start - 1000} />);
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  });
  it('updates live and transitions to open without refresh at the scheduled time', () => {
    vi.useFakeTimers();
    vi.setSystemTime(start - 2000);
    function Harness() {
      const now = useExamClock();
      return <><ExamStartCountdown exam={exam} now={now} /><span>{examAvailability(exam, now)}</span></>;
    }
    render(<Harness />);
    expect(screen.getByRole('timer')).toHaveTextContent('00:00:02');
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole('timer')).toHaveTextContent('00:00:01');
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(screen.getByText('open')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(3600000));
    expect(screen.getByText('closed')).toBeInTheDocument();
  });
});
