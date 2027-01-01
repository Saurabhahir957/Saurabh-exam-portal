import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, CheckCircle2, XCircle } from 'lucide-react';
import { getDataService } from '@/services/dataService';
import type { CertificateRecord } from '@/types/domain';

export const VerifyCertificatePage: React.FC = () => {
  const { code } = useParams<{ code: string }>();
  const [cert, setCert] = useState<CertificateRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!code) {
      setLoading(false);
      return;
    }
    let active = true;
    (async () => {
      try {
        const found = await getDataService().getCertificateByVerificationCode(code);
        if (active) setCert(found);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <div className="page-container" style={{ maxWidth: 640 }}>
      <div className="card" style={{ borderTop: '4px solid var(--navy-900)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
          <Award size={22} color="var(--navy-900)" />
          <h1 style={{ margin: 0 }}>Certificate Verification</h1>
        </div>

        {loading ? (
          <p>Verifying certificate ID...</p>
        ) : !cert ? (
          <div className="alert alert-danger">
            <XCircle size={18} />
            <span>No certificate record was found for code <code>{code}</code>.</span>
          </div>
        ) : (
          <div>
            <div className={`alert ${cert.status === 'active' ? 'alert-success' : 'alert-danger'}`}>
              {cert.status === 'active' ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
              <span>
                <strong>Status:</strong> {cert.status === 'active' ? 'VALID & ACTIVE' : 'REVOKED'}
                {cert.revocation_reason ? ` — ${cert.revocation_reason}` : ''}
              </span>
            </div>

            <div style={{ display: 'grid', gap: '0.5rem', fontSize: '0.95rem' }}>
              <div><strong>Verification ID:</strong> <code>{cert.verification_code}</code></div>
              <div><strong>Recipient:</strong> {cert.student_name}</div>
              <div><strong>Assessment:</strong> {cert.exam_title}</div>
              <div><strong>Certificate Type:</strong> {cert.certificate_type === 'achievement' ? 'Certificate of Achievement' : 'Certificate of Participation'}</div>
              <div><strong>Grade:</strong> {cert.grade}</div>
              <div><strong>Issued On:</strong> {new Date(cert.issued_at).toLocaleDateString()}</div>
            </div>

            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '1rem', marginBottom: 0 }}>
              For candidate privacy, detailed marksheets and personal contact records are never exposed on public verification pages.
              This certificate is issued by SAURABH EXAM PORTAL and is not an official Maharashtra State Board qualification.
            </p>
          </div>
        )}

        <div style={{ marginTop: '1.25rem' }}>
          <Link to="/" className="btn btn-secondary btn-sm">Return to Portal Home</Link>
        </div>
      </div>
    </div>
  );
};
