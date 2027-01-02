import { examAvailability } from '@/utils/standards';
import type { Exam } from '@/types/domain';

export function ExamStartCountdown({ exam, now }: { exam: Exam; now: number }) {
  if (!exam.start_at || examAvailability(exam, now) !== 'upcoming') return null;
  const totalSeconds = Math.max(0, Math.ceil((Date.parse(exam.start_at) - now) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds / 60) % 60;
  const seconds = totalSeconds % 60;
  const time = [hours, minutes, seconds].map(value => String(value).padStart(2, '0')).join(':');
  return (
    <span className="exam-start-countdown">
      <span className="exam-start-countdown-label">Exam starts in</span>
      <span className="exam-start-countdown-value" role="timer" aria-live="off" aria-label={`Exam starts in ${hours} hours, ${minutes} minutes and ${seconds} seconds`}>{time}</span>
    </span>
  );
}
