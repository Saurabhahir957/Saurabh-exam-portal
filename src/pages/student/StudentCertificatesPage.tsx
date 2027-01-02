import { LoadingPanel } from '@/components/LoadingPanel';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Download, ExternalLink } from 'lucide-react';
import { generateCertificatePdf } from '@/services/certificateService';
import { getDataService } from '@/services/dataService';
import type { CertificateRecord } from '@/types/domain';

export const StudentCertificatesPage: React.FC = () => {
  const [certs, setCerts] = useState<CertificateRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const list = await getDataService().listCertificates(false);
        if (active) setCerts(list);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingPanel label="Loading certificates..."/>;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>My Certificates</h1>
          <p className="page-subtitle">Download verified A4 PDF certificates for completed assessments.</p>
        </div>
      </div>

      <div className="card">
        {certs.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>
            No certificates have been issued to your account yet. Certificates become available after qualifying results are published.
          </p>
        ) : (
          <div style={{ display: 'grid', gap: '0.85rem' }}>
            {certs.map((c) => (
              <div
                key={c.id}
                className="certificate-reveal"
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: '1rem',
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Award size={18} color="var(--navy-900)" />
                    <strong>{c.exam_title}</strong>
                    <span className={`badge ${c.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                      {c.status}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                    Code: <code>{c.verification_code}</code> • Score: {c.marks}/{c.total_marks} ({c.percentage}%) • Grade: {c.grade}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <Link to={`/verify/${c.verification_code}`} className="btn btn-secondary btn-sm">
                    <ExternalLink size={13} /> Verify
                  </Link>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={c.status !== 'active'}
                    onClick={() => void generateCertificatePdf(c)}
                  >
                    <Download size={13} /> Download PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
