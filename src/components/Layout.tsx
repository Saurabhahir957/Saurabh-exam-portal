import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  Award,
  Bell,
  BookOpen,
  ClipboardCheck,
  Compass,
  FileSpreadsheet,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Pause,
  Play,
  PlusCircle,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import type { SupportedLanguage } from '@/i18n/translations';
import { getDataService } from '@/services/dataService';
import { isAdminRole } from '@/types/domain';
import { NOTIFICATION_REFRESH_EVENT,unreadNotifications } from '@/utils/notifications';

interface LayoutProps {
  children: React.ReactNode;
  hideSidebar?: boolean;
}

export const Layout: React.FC<LayoutProps> = ({ children, hideSidebar = false }) => {
  const { user, logout, mode } = useAuth();
  const { theme, toggleTheme, language, setLanguage, t, motion, toggleMotion } = usePreferences();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const activeExam = pathname.startsWith('/student/exam/');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [unreadCount, setUnreadCount] = useState(0);

  const userId=user?.id;
  useEffect(() => {
    if (!userId || activeExam) {setUnreadCount(0);return;}
    let active=true;let inFlight=false;
    setUnreadCount(0);
    const refresh=async()=>{
      if(document.hidden||inFlight)return;
      inFlight=true;
      try{
        const list=await getDataService().listNotifications();
        if(active)setUnreadCount(unreadNotifications(list.filter(n=>n.user_id===userId||n.user_id==='all_admins')));
      }catch{ /* Keep the last known count until the next refresh. */ }
      finally{inFlight=false;}
    };
    void refresh();
    const id=window.setInterval(()=>void refresh(),30000);
    const onRefresh=()=>void refresh();
    document.addEventListener('visibilitychange',onRefresh);
    window.addEventListener(NOTIFICATION_REFRESH_EVENT,onRefresh);
    return()=>{active=false;window.clearInterval(id);document.removeEventListener('visibilitychange',onRefresh);window.removeEventListener(NOTIFICATION_REFRESH_EVENT,onRefresh);};
  },[userId,activeExam]);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const showSidebar = Boolean(user) && !hideSidebar;
  const userIsAdmin = isAdminRole(user?.role);

  // Only the mobile drawer scrolls while open. Preserve page scroll behind it.
  useEffect(() => {
    if (!sidebarOpen || !showSidebar || activeExam) return;
    const root = document.documentElement;
    root.classList.add('portal-drawer-open');
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    const mobile = window.matchMedia?.('(max-width: 768px)');
    const onMobileChange = (event: MediaQueryListEvent) => {
      if (!event.matches) setSidebarOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    mobile?.addEventListener?.('change', onMobileChange);
    return () => {
      root.classList.remove('portal-drawer-open');
      document.removeEventListener('keydown', onKeyDown);
      mobile?.removeEventListener?.('change', onMobileChange);
    };
  }, [sidebarOpen, showSidebar, activeExam]);

  useEffect(() => { setSidebarOpen(false); }, [pathname]);

  return (
    <div className={`app-shell${activeExam ? ' exam-focus' : ''}${user && !userIsAdmin ? ' student-shell' : ''}`}>
      {!activeExam && <div className="live-wallpaper" aria-hidden="true"><div className="wallpaper-light"/><div className="wallpaper-lines"/></div>}
      <header className="top-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          {showSidebar && (
            <button
              type="button"
              className="mobile-menu-btn"
              ref={menuButtonRef}
              aria-label={sidebarOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={sidebarOpen}
              aria-controls="workspace-navigation"
              onClick={() => setSidebarOpen((o) => !o)}
            >
              {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          )}
          <Link to="/" className="brand-link">
            <span className="brand-badge">
              <Compass size={18} color="#93c5fd" />
            </span>
            <span>{t('portalTitle')}</span>
          </Link>
        </div>

        <nav className="header-nav" aria-label="Primary navigation">
          <select
            aria-label="Interface Language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
            style={{
              background: 'var(--reading-surface)',
              color: 'var(--header-fg)',
              border: '1px solid var(--header-border)',
              borderRadius: 4,
              padding: '0.2rem 0.4rem',
              fontSize: '0.8rem',
            }}
          >
            <option value="en" style={{ color: '#0f294a' }}>EN</option>
            <option value="hi" style={{ color: '#0f294a' }}>हिन्दी</option>
            <option value="mr" style={{ color: '#0f294a' }}>मराठी</option>
          </select>

          <button
            type="button"
            className="nav-link-btn"
            aria-label={theme === 'light' ? t('darkMode') : t('lightMode')}
            onClick={toggleTheme}
            title={theme === 'light' ? t('darkMode') : t('lightMode')}
          >
            {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          </button>

          <Link to="/help" className="hide-mobile">
            {t('instructions')}
          </Link>
          {!user ? (
            <Link to="/login">{t('studentLogin')}</Link>
          ) : (
            <>
              {!activeExam&&<Link to={userIsAdmin ? '/admin/notifications' : '/student/notifications'} className={'notification-trigger'+(unreadCount?' has-unread':'')} aria-label={t('notifications')+(unreadCount?' — '+unreadCount+' unread':'')}>
                <Bell size={19} aria-hidden="true"/>
                <span className="notification-label hide-mobile">{t('notifications')}</span>
                {unreadCount>0&&<span className="notification-count">{unreadCount>=50?'50+':unreadCount}</span>}
              </Link>}
              <span className="badge badge-navy hide-mobile" style={{ background: 'var(--navy-100)', color: 'var(--header-fg)' }}>
                {user.role === 'owner_admin' || user.role === 'admin'
                  ? 'Owner Admin'
                  : user.role === 'staff'
                    ? 'Examiner'
                    : 'Student'}
                : {user.full_name || user.email}
              </span>
              <button type="button" className="nav-link-btn" aria-label={t('signOut')} onClick={handleLogout}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <LogOut size={15} /> <span className="hide-mobile">{t('signOut')}</span>
                </span>
              </button>
            </>
          )}
        </nav>
      </header>

      {mode === 'local' && (
        <div
          style={{
            background: 'var(--info-bg)',
            borderBottom: '1px solid var(--info-border)',
            color: 'var(--info-text)',
            padding: '0.35rem 1.25rem',
            fontSize: '0.8rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <span>
            <strong>Local Testing Adapter Active:</strong> Using synthetic test data in browser localStorage.
          </span>
          <span>Live Supabase activates when VITE_APP_MODE=supabase is configured.</span>
        </div>
      )}

      <div className="workspace-shell">
        {showSidebar && sidebarOpen && <button type="button" className="portal-drawer-scrim" aria-label="Close navigation" onClick={() => {setSidebarOpen(false);menuButtonRef.current?.focus();}} />}
        {showSidebar && user && (
          <aside
            className={`sidebar ${sidebarOpen ? 'open' : ''}`}
            id="workspace-navigation"
            aria-label="Workspace navigation"
            onClick={(event) => { if (event.target instanceof Element && event.target.closest('a[href]')) setSidebarOpen(false); }}
          >
            {!userIsAdmin ? (
              <>
                <div className="sidebar-section-label">Student Portal</div>
                <NavLink to="/student/dashboard" className="sidebar-link">
                  <LayoutDashboard size={16} /> {t('dashboard')}
                </NavLink>
                <NavLink to="/student/join" className="sidebar-link">
                  <BookOpen size={16} /> {t('joinExam')}
                </NavLink>
                <NavLink to="/student/geometry" className="sidebar-link">
                  <Compass size={16} /> {t('geometryWorkspace')}
                </NavLink>
                <NavLink to="/student/results" className="sidebar-link">
                  <ClipboardCheck size={16} /> {t('results')}
                </NavLink>
                <NavLink to="/student/leaderboard" className="sidebar-link">
                  <Trophy size={16} /> Class leaderboard
                </NavLink>
                <NavLink to="/student/certificates" className="sidebar-link">
                  <Award size={16} /> {t('certificates')}
                </NavLink>
                <NavLink to="/student/history" className="sidebar-link">
                  <FileSpreadsheet size={16} /> {t('examHistory')}
                </NavLink>
                <NavLink to="/student/notifications" className="sidebar-link">
                  <Bell size={16} /> {t('notifications')} {unreadCount>0&&<span className="notification-count">{unreadCount>=50?'50+':unreadCount}</span>}
                </NavLink>
                <NavLink to="/student/profile" className="sidebar-link">
                  <User size={16} /> {t('profile')}
                </NavLink>
                <div className="sidebar-section-label">Support</div>
                <NavLink to="/help" className="sidebar-link">
                  <HelpCircle size={16} /> {t('instructions')}
                </NavLink>
              </>
            ) : (
              <>
                <div className="sidebar-section-label">Administration</div>
                <NavLink to="/admin/dashboard" className="sidebar-link">
                  <LayoutDashboard size={16} /> Admin Dashboard
                </NavLink>
                <NavLink to="/admin/leaderboard" className="sidebar-link">
                  <Trophy size={16} /> Leaderboard &amp; Ranking History
                </NavLink>
                <NavLink to="/admin/exams" className="sidebar-link">
                  <BookOpen size={16} /> Examinations
                </NavLink>
                <NavLink to="/admin/exams/new" className="sidebar-link">
                  <PlusCircle size={16} /> Create Examination
                </NavLink>
                <NavLink to="/admin/paper-generator" className="sidebar-link">
                  <Sparkles size={16} /> Paper Generator
                </NavLink>
                <NavLink to="/admin/questions" className="sidebar-link">
                  <FileSpreadsheet size={16} /> Question Bank
                </NavLink>
                <NavLink to="/admin/students" className="sidebar-link">
                  <Users size={16} /> Students &amp; Roles
                </NavLink>
                <div className="sidebar-section-label">Assessment &amp; Integrity</div>
                <NavLink to="/admin/submissions" className="sidebar-link">
                  <ClipboardCheck size={16} /> Submissions &amp; Queue
                </NavLink>
                <NavLink to="/admin/rechecking" className="sidebar-link">
                  <RefreshCw size={16} /> Rechecking Requests
                </NavLink>
                <NavLink to="/admin/results" className="sidebar-link">
                  <ShieldCheck size={16} /> Results &amp; Reports
                </NavLink>
                <NavLink to="/admin/certificates" className="sidebar-link">
                  <Award size={16} /> Certificates
                </NavLink>
                <NavLink to="/admin/analytics" className="sidebar-link">
                  <FileSpreadsheet size={16} /> Analytics
                </NavLink>
                <NavLink to="/admin/notifications" className="sidebar-link">
                  <Bell size={16} /> Notifications {unreadCount>0&&<span className="notification-count">{unreadCount>=50?'50+':unreadCount}</span>}
                </NavLink>
                <NavLink to="/admin/settings" className="sidebar-link">
                  <Settings size={16} /> Security &amp; Settings
                </NavLink>
              </>
            )}
          </aside>
        )}

        <main className="main-content">
          {user&&!userIsAdmin&&!activeExam&&unreadCount>0&&(pathname==='/student/dashboard'||pathname==='/student/join')&&
            <section className="notification-banner" aria-label="Unread notifications"><Bell size={23} aria-hidden="true"/>
              <div className="notice-copy" role="status"><strong>{unreadCount>=50?'50+':unreadCount} unread {unreadCount===1?'notification':'notifications'}</strong><p>Open your inbox for exam updates and announcements.</p></div>
              <Link to="/student/notifications" className="btn btn-primary btn-sm">View notifications</Link>
            </section>}
          {children}</main>
      </div>

      <footer className="site-footer">
        <div className="footer-inner">
          <span>© 2027 SAURABH EXAM PORTAL — Institutional Academic Assessment Platform</span>
          <div className="footer-links">
            {!activeExam && <button type="button" className="motion-toggle" aria-pressed={motion} onClick={toggleMotion}>{motion ? <Pause size={13}/> : <Play size={13}/>} Motion {motion ? 'on' : 'off'}</button>}
            <Link to="/help">Help &amp; Instructions</Link>
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/terms">Terms of Use</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};

