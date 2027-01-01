import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import type { CertificateRecord } from '@/types/domain';

export async function generateCertificatePdf(cert: CertificateRecord): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  // Ivory background
  doc.setFillColor(253, 251, 245);
  doc.rect(0, 0, w, h, 'F');

  // Outer Navy Border
  doc.setDrawColor(15, 41, 74);
  doc.setLineWidth(10);
  doc.rect(24, 24, w - 48, h - 48);

  // Inner Metallic Gold Border
  doc.setDrawColor(184, 146, 58);
  doc.setLineWidth(2.5);
  doc.rect(38, 38, w - 76, h - 76);

  // Top Institutional Banner
  doc.setFillColor(15, 41, 74);
  doc.rect(38, 38, w - 76, 72, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('SAURABH EXAM PORTAL', w / 2, 74, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(226, 200, 130);
  doc.text('INSTITUTIONAL ACADEMIC ASSESSMENT & VERIFICATION SYSTEM', w / 2, 94, { align: 'center' });

  // Certificate Title
  doc.setTextColor(15, 41, 74);
  doc.setFont('times', 'bold');
  doc.setFontSize(30);
  const titleText =
    cert.certificate_type === 'achievement'
      ? 'CERTIFICATE OF ACHIEVEMENT'
      : 'CERTIFICATE OF PARTICIPATION';
  doc.text(titleText, w / 2, 165, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(67, 83, 107);
  doc.text('This is to certify that', w / 2, 204, { align: 'center' });

  // Candidate Name
  doc.setFont('times', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(15, 41, 74);
  doc.text(cert.student_name, w / 2, 244, { align: 'center' });
  doc.setDrawColor(184, 146, 58);
  doc.setLineWidth(1.2);
  doc.line(w / 2 - 170, 254, w / 2 + 170, 254);

  // Body Text
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.setTextColor(30, 41, 59);
  doc.text('has successfully completed the academic assessment', w / 2, 286, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 41, 74);
  doc.text(cert.exam_title, w / 2, 314, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(67, 83, 107);
  doc.text(
    `Subject: ${cert.subject}   |   Class: ${cert.class_level}   |   Score: ${cert.marks}/${cert.total_marks} (${cert.percentage}%)   |   Grade: ${cert.grade}`,
    w / 2,
    346,
    { align: 'center' }
  );

  // QR Verification Code
  const verifyUrl = `${window.location.origin}${window.location.pathname}#/verify/${encodeURIComponent(cert.verification_code)}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 110, margin: 1 });
  doc.addImage(qrDataUrl, 'PNG', 72, h - 165, 84, 84);
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Verify ID: ${cert.verification_code}`, 72, h - 70);

  // Issue Date & Authorized Signature
  doc.setFontSize(11);
  doc.setTextColor(15, 41, 74);
  doc.text(`Issued: ${new Date(cert.issued_at).toLocaleDateString()}`, w / 2, h - 102, { align: 'center' });

  doc.setDrawColor(15, 41, 74);
  doc.line(w - 240, h - 110, w - 74, h - 110);
  doc.setFont('helvetica', 'bold');
  doc.text('Saurabh — Owner Administrator', w - 157, h - 92, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Authorized Signatory, SAURABH EXAM PORTAL', w - 157, h - 78, { align: 'center' });

  // Honest institutional disclaimer
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Note: This institutional assessment certificate is issued by SAURABH EXAM PORTAL and is not an official Maharashtra State Board qualification.',
    w / 2,
    h - 48,
    { align: 'center' }
  );

  doc.save(`certificate-${cert.verification_code}.pdf`);
}
