import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  ClipboardCheck,
  Compass,
  FileSpreadsheet,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

interface LayoutProps {
  children: React.ReactNode;
  hideSidebar?: boolean;
}

export const Layout: React.FC<LayoutProps> = ({ children, hideSidebar = false }) => {
  const { user, logout, mode } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const showSidebar = Boolean(user) && !hideSidebar;

  return (
    <div className="app-shell">
      <header className="top-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {showSidebar && (
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Toggle navigation menu"
              onClick={() => setSidebarOpen((o) => !o)}
            >
              {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          )}
          <Link to="/" className="brand-link">
            <span className="brand-badge">
              <Compass size={18} color="#93c5fd" />
            </span>
            <span>SAURABH EXAM PORTAL</span>
          </Link>
        </div>

        <nav className="header-nav" aria-label="Primary navigation">
          <Link to="/help" className="hide-mobile">
            Instructions
          </Link>
          {!user ? (
            <>
              <Link to="/login">Student Login</Link>
              <Link to="/admin/login" className="hide-mobile">
                Admin Login
              </Link>
            </>
          ) : (
            <>
              <span className="badge badge-navy hide-mobile" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }}>
                {user.role === 'admin' ? 'Administrator' : 'Student'}: {user.full_name || user.email}
              </span>
              <button type="button" className="nav-link-btn" onClick={handleLogout}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <LogOut size={15} /> Sign Out
                </span>
              </button>
            </>
          )}
        </nav>
      </header>

      {mode === 'local' && (
        <div
          style={{
            background: '#eff6ff',
            borderBottom: '1px solid #bfdbfe',
            color: '#1e3a8a',
            padding: '0.4rem 1.25rem',
            fontSize: '0.82rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <span>
            <strong>Local Development &amp; Testing Adapter Active:</strong> Using synthetic test data stored in browser localStorage.
          </span>
          <span>Live Supabase integration activates when VITE_APP_MODE=supabase is configured.</span>
        </div>
      )}

      <div className="workspace-shell">
        {showSidebar && user && (
          <aside
            className={`sidebar ${sidebarOpen ? 'open' : ''}`}
            aria-label="Workspace navigation"
            onClick={() => setSidebarOpen(false)}
          >
            {user.role === 'student' ? (
              <>
                <div className="sidebar-section-label">Student Portal</div>
                <NavLink to="/student/dashboard" className="sidebar-link">
                  <LayoutDashboard size={16} /> Dashboard
                </NavLink>
                <NavLink to="/student/join" className="sidebar-link">
                  <BookOpen size={16} /> Join Examination
                </NavLink>
                <NavLink to="/student/geometry" className="sidebar-link">
                  <Compass size={16} /> Geometry Workspace
                </NavLink>
                <NavLink to="/student/results" className="sidebar-link">
                  <ClipboardCheck size={16} /> Results
                </NavLink>
                <NavLink to="/student/history" className="sidebar-link">
                  <FileSpreadsheet size={16} /> Examination History
                </NavLink>
                <NavLink to="/student/profile" className="sidebar-link">
                  <User size={16} /> Profile &amp; Accessibility
                </NavLink>
                <div className="sidebar-section-label">Support</div>
                <NavLink to="/help" className="sidebar-link">
                  <HelpCircle size={16} /> Exam Instructions
                </NavLink>
              </>
            ) : (
              <>
                <div className="sidebar-section-label">Administration</div>
                <NavLink to="/admin/dashboard" className="sidebar-link">
                  <LayoutDashboard size={16} /> Admin Dashboard
                </NavLink>
                <NavLink to="/admin/exams" className="sidebar-link">
                  <BookOpen size={16} /> Examinations
                </NavLink>
                <NavLink to="/admin/exams/new" className="sidebar-link">
                  <PlusCircle size={16} /> Create Examination
                </NavLink>
                <NavLink to="/admin/questions" className="sidebar-link">
                  <FileSpreadsheet size={16} /> Question Bank
                </NavLink>
                <NavLink to="/admin/students" className="sidebar-link">
                  <Users size={16} /> Students
                </NavLink>
                <div className="sidebar-section-label">Assessment</div>
                <NavLink to="/admin/submissions" className="sidebar-link">
                  <ClipboardCheck size={16} /> Submissions &amp; Integrity
                </NavLink>
                <NavLink to="/admin/results" className="sidebar-link">
                  <ShieldCheck size={16} /> Results &amp; Reports
                </NavLink>
                <NavLink to="/admin/analytics" className="sidebar-link">
                  <FileSpreadsheet size={16} /> Analytics
                </NavLink>
                <NavLink to="/admin/settings" className="sidebar-link">
                  <Settings size={16} /> Settings &amp; API
                </NavLink>
              </>
            )}
          </aside>
        )}

        <main className="main-content">{children}</main>
      </div>

      <footer className="site-footer">
        <div className="footer-inner">
          <span>© 2027 SAURABH EXAM PORTAL — Institutional Academic Assessment Platform</span>
          <div className="footer-links">
            <Link to="/help">Help &amp; Instructions</Link>
            <Link to="/privacy">Privacy Policy</Link>
            <Link to="/terms">Terms of Use</Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
