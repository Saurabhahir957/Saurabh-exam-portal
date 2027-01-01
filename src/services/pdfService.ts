import { jsPDF } from 'jspdf';
import type { ExamResult, Question, StudentResponse } from '@/types/domain';

export function generateResultPdf(
  result: ExamResult,
  questions: Question[],
  responses: StudentResponse[]
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 44;

  // Institutional Navy Header
  doc.setFillColor(15, 41, 74);
  doc.rect(0, 0, pageWidth, 78, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('SAURABH EXAM PORTAL', 40, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Official Academic Examination Result Statement', 40, 52);
  doc.text(`Status: ${result.evaluation_status.replace('_', ' ').toUpperCase()}`, pageWidth - 40, 52, { align: 'right' });

  y = 104;
  doc.setTextColor(17, 28, 45);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(result.exam_title ?? 'Examination Report', 40, y);
  y += 22;

  // Student & Score Summary Box
  doc.setDrawColor(214, 221, 230);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(40, y, pageWidth - 80, 92, 4, 4, 'FD');

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Student:', 54, y + 22);
  doc.text('Roll Number:', 54, y + 40);
  doc.text('Time Taken:', 54, y + 58);
  doc.text('Published:', 54, y + 76);

  doc.setFont('helvetica', 'normal');
  doc.text(`${result.student_name ?? 'Student'} (${result.student_email ?? '-'})`, 135, y + 22);
  doc.text(`${result.roll_number ?? 'N/A'}`, 135, y + 40);
  doc.text(`${Math.floor(result.time_taken_seconds / 60)}m ${result.time_taken_seconds % 60}s`, 135, y + 58);
  doc.text(result.published_at ? new Date(result.published_at).toLocaleString() : 'Pending Publication', 135, y + 76);

  doc.setFont('helvetica', 'bold');
  doc.text('Score:', 360, y + 22);
  doc.text('Percentage:', 360, y + 40);
  doc.text('Outcome:', 360, y + 58);
  doc.text('Breakdown:', 360, y + 76);

  doc.setFont('helvetica', 'normal');
  doc.text(`${result.marks} / ${result.total_marks}`, 435, y + 22);
  doc.text(`${result.percentage}%`, 435, y + 40);
  doc.text(result.passed ? 'PASS' : 'NEEDS IMPROVEMENT', 435, y + 58);
  doc.text(`${result.correct_count}C / ${result.incorrect_count}I / ${result.unanswered_count}U`, 435, y + 76);

  y += 116;

  if (result.admin_feedback) {
    doc.setFont('helvetica', 'bold');
    doc.text('Examiner Feedback:', 40, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    const feedbackLines = doc.splitTextToSize(result.admin_feedback, pageWidth - 80);
    doc.text(feedbackLines, 40, y);
    y += feedbackLines.length * 14 + 12;
  }

  // Question-wise marks table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Question-wise Evaluation Breakdown', 40, y);
  y += 14;

  const responseMap = new Map(responses.map((r) => [r.question_id, r]));

  doc.setFillColor(230, 238, 247);
  doc.rect(40, y, pageWidth - 80, 22, 'F');
  doc.setFontSize(9);
  doc.text('#', 48, y + 14);
  doc.text('Question Title', 72, y + 14);
  doc.text('Type', 320, y + 14);
  doc.text('Marks', 420, y + 14);
  doc.text('Comment', 480, y + 14);
  y += 24;

  doc.setFont('helvetica', 'normal');
  for (let i = 0; i < questions.length; i++) {
    if (y > 760) {
      doc.addPage();
      y = 44;
    }
    const q = questions[i];
    const resp = responseMap.get(q.id);
    const awarded = resp?.awarded_marks ?? resp?.manual_marks ?? resp?.auto_marks ?? 0;

    doc.text(String(i + 1), 48, y + 12);
    doc.text((q.title || q.prompt).slice(0, 42), 72, y + 12);
    doc.text(q.kind.toUpperCase(), 320, y + 12);
    doc.text(`${awarded} / ${q.marks}`, 420, y + 12);
    doc.text((resp?.evaluator_comment || '-').slice(0, 18), 480, y + 12);
    doc.setDrawColor(230, 235, 240);
    doc.line(40, y + 18, pageWidth - 40, y + 18);
    y += 20;
  }

  const safeName = (result.exam_title ?? 'exam-result').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  doc.save(`${safeName}-report.pdf`);
}
