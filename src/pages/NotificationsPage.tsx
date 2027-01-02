import { StudentReminders } from '@/components/StudentReminders';
import React, { useEffect, useState } from 'react';
import { Bell, Check, Send } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getDataService } from '@/services/dataService';
import { isAdminRole, type PortalNotification } from '@/types/domain';

export const NotificationsPage: React.FC = () => {
  const { user } = useAuth();
  const [items, setItems] = useState<PortalNotification[]>([]);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const load = async () => {
    const list = await getDataService().listNotifications();
    setItems(list);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleMarkRead = async (id: string) => {
    await getDataService().markNotificationRead(id);
    await load();
  };

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    await getDataService().sendNotification({
      title: title.trim(),
      message: message.trim(),
      category: 'announcement',
    });
    setTitle('');
    setMessage('');
    setStatusMsg('Announcement sent to all students.');
    await load();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Notifications &amp; Announcements</h1>
          <p className="page-subtitle">Examination schedules, result releases, certificates, and institutional updates.</p>
        </div>
      </div>

      {user && !isAdminRole(user.role) && <StudentReminders/>}
      {statusMsg && <div className="alert alert-success">{statusMsg}</div>}

      {isAdminRole(user?.role) && (
        <form onSubmit={handleBroadcast} className="card" style={{ marginBottom: '1.25rem' }}>
          <h3>Send Student Announcement</h3>
          <div className="form-group">
            <label className="form-label">Announcement Title</label>
            <input className="form-control" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div className="form-group">
            <label className="form-label">Message</label>
            <textarea rows={2} className="form-control" value={message} onChange={(e) => setMessage(e.target.value)} required />
          </div>
          <button type="submit" className="btn btn-primary btn-sm">
            <Send size={14} /> Broadcast Notification
          </button>
        </form>
      )}

      <div className="card">
        {items.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No notifications at this time.</p>
        ) : (
          <div style={{ display: 'grid', gap: '0.65rem' }}>
            {items.map((n) => (
              <div
                key={n.id}
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-color)',
                  background: n.is_read ? 'var(--bg-surface)' : 'var(--navy-50)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <Bell size={14} color="var(--navy-900)" />
                    <strong>{n.title}</strong>
                    {!n.is_read && <span className="badge badge-navy">New</span>}
                  </div>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>{n.message}</p>
                  <small style={{ color: 'var(--text-muted)' }}>{new Date(n.created_at).toLocaleString()}</small>
                </div>
                {!n.is_read && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => void handleMarkRead(n.id)}>
                    <Check size={13} /> Mark Read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
