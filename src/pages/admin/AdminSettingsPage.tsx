import React, { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getDataService, resetLocalDevDatabase } from '@/services/dataService';
import { isOwnerRole, type AppSettings, type AuditLogEntry } from '@/types/domain';

export const AdminSettingsPage: React.FC = () => {
  const { user, mode, logout } = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    const svc = getDataService();
    void svc.listAuditLogs().then(setLogs).catch(() => {});
    void svc.getAppSettings().then(setSettings).catch(() => {});
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    const updated = await getDataService().updateAppSettings(settings);
    setSettings(updated);
    setSavedMsg('Portal security and branding settings saved.');
  };

  const handleResetLocal = async () => {
    resetLocalDevDatabase();
    await logout();
    window.location.reload();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Security, Branding &amp; Administrator API</h1>
          <p className="page-subtitle">Owner Admin settings, maintenance mode, ChatGPT API reference, and audit logs.</p>
        </div>
      </div>

      {savedMsg && <div className="alert alert-success">{savedMsg}</div>}

      {settings && isOwnerRole(user?.role) && (
        <form onSubmit={handleSaveSettings} className="card" style={{ marginBottom: '1rem' }}>
          <h2>Portal Branding &amp; Security Policy (Owner Only)</h2>
          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Portal Name</label>
              <input
                className="form-control"
                value={settings.portal_name}
                onChange={(e) => setSettings({ ...settings, portal_name: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Certificate Eligibility Min %</label>
              <input
                type="number"
                className="form-control"
                min={0}
                max={100}
                value={settings.certificate_min_percentage}
                onChange={(e) => setSettings({ ...settings, certificate_min_percentage: Number(e.target.value) })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gap: '0.45rem', marginBottom: '0.85rem' }}>
            <label>
              <input
                type="checkbox"
                checked={settings.allow_student_registration}
                onChange={(e) => setSettings({ ...settings, allow_student_registration: e.target.checked })}
              />{' '}
              Allow Public Student Registration
            </label>
            <label>
              <input
                type="checkbox"
                checked={settings.maintenance_mode}
                onChange={(e) => setSettings({ ...settings, maintenance_mode: e.target.checked })}
              />{' '}
              Enable Maintenance Mode
            </label>
          </div>

          <button type="submit" className="btn btn-primary btn-sm">Save Owner Settings</button>
        </form>
      )}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <h2>ChatGPT Examination Management API</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
          The authenticated Administrator API is implemented as a Supabase Edge Function (<code>admin-exam-api</code>)
          with an OpenAPI 3.1.0 specification in <code>docs/openapi.yaml</code>.
        </p>
        <div className="alert alert-warning" style={{ marginBottom: 0 }}>
          <span>
            <strong>Integration Status:</strong> Edge Function source code and OpenAPI spec are ready in the repository.
            Live ChatGPT Actions integration activates once deployed to Supabase with <code>ADMIN_API_SECRET</code> configured.
          </span>
        </div>
      </div>

      {mode === 'local' && (
        <div className="card" style={{ marginBottom: '1rem' }}>
          <h2>Local Development Adapter Controls</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            Reset the local synthetic test database back to the initial 40-mark SSC Geometry seed state.
          </p>
          <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleResetLocal()}>
            Reset Local Test Data
          </button>
        </div>
      )}

      <div className="card">
        <h2>Audit Log</h2>
        {logs.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No audit logs recorded.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Actor Role</th>
                  <th>Action</th>
                  <th>Resource</th>
                </tr>
              </thead>
              <tbody>
                {logs.slice(0, 20).map((l) => (
                  <tr key={l.id}>
                    <td>{new Date(l.created_at).toLocaleString()}</td>
                    <td>{l.actor_role}</td>
                    <td><code>{l.action}</code></td>
                    <td>{l.resource_type} ({l.resource_id ?? '-'})</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
