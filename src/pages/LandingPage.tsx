import React from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Compass, FileCheck2, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { isAdminRole } from '@/types/domain';
import { InstallAppButton } from '@/components/InstallAppButton';
import { SubjectVisual } from '@/components/SubjectVisual';

export const LandingPage: React.FC = () => {
  const { user } = useAuth();
  const { t } = usePreferences();

  return (
    <div className="page-container">
      <section className="card landing-hero">
        <div className="hero-copy">
          <p className="hero-kicker">Maharashtra Board · Online examinations</p>
          <h1>{t('portalTitle')}</h1>
          <p className="hero-description">
            Take subject-wise tests, practise geometry, and access your results and verified certificates in one place.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            {user ? (
              <Link
                to={isAdminRole(user.role) ? '/admin/dashboard' : '/student/dashboard'}
                className="btn btn-primary"
              >
                Go to {isAdminRole(user.role) ? 'Administrator' : 'Student'} Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-primary">
                  {t('studentSignIn')}
                </Link>
                <Link to="/register" className="btn btn-secondary">
                  {t('studentRegister')}
                </Link>
                <Link to="/help" className="btn btn-secondary">
                  {t('instructions')}
                </Link>
              </>
            )}
          </div>
          <div style={{ marginTop: '1rem' }}><InstallAppButton /></div>
        </div>
        <SubjectVisual subject="portal" size="hero" />
      </section>

      <section className="grid-3 landing-features" style={{ marginBottom: '1.5rem' }}>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <BookOpen size={20} color="var(--navy-900)" />
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Timed Examination Engine</h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', margin: 0 }}>
            Server-authoritative countdowns, automatic answer saving, question palette navigation, and safe recovery
            after accidental page refreshes.
          </p>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <Compass size={20} color="var(--navy-900)" />
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Interactive Geometry Workspace</h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', margin: 0 }}>
            Digital compass, straightedge, protractor, perpendicular bisector, parallel line, tangent, and angle construction
            tools for submitting constructions for examiner review.
          </p>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
            <FileCheck2 size={20} color="var(--navy-900)" />
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Verified Results &amp; Certificates</h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', margin: 0 }}>
            Automated objective grading paired with rubric-guided manual evaluation, A4 PDF marksheets, and QR-verified
            achievement certificates.
          </p>
        </div>
      </section>

      <section className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
          <ShieldCheck size={18} color="var(--navy-900)" />
          <h3 style={{ margin: 0 }}>Privacy-Respecting Academic Integrity</h3>
        </div>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', margin: 0 }}>
          Examinations report prolonged page departures after informing candidates upfront; resize and fullscreen changes are not cheating evidence.
          No hidden camera, microphone, or invasive device surveillance is ever used.
        </p>
      </section>
    </div>
  );
};
