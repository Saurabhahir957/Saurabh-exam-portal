import React, { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getDataService, resetLocalDevDatabase } from '@/services/dataService';
import type { AuditLogEntry } from '@/types/domain';

export const AdminSettingsPage: React.FC = () => {
  const { mode, logout } = useAuth();
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);

  useEffect(() => {
    void getDataService().listAuditLogs().then(setLogs).catch(() => {});
  }, []);

  const handleResetLocal = async () => {
    resetLocalDevDatabase();
    await logout();
    window.location.reload();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Application Settings &amp; Administrator API</h1>
          <p className="page-subtitle">ChatGPT integration endpoints, OpenAPI reference, and audit logs.</p>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1rem' }}>
        <h2>ChatGPT Examination Management API</h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
          The authenticated Administrator API is implemented as a Supabase Edge Function (<code>admin-exam-api</code>)
          with an OpenAPI 3.1.0 specification in <code>docs/openapi.yaml</code>. Operations include creating
          examinations, importing validated JSON question sets, publishing/closing exams, and retrieving results.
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
