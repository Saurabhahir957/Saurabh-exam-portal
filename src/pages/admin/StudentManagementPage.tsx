import React, { useEffect, useState } from 'react';
import { getDataService } from '@/services/dataService';
import type { AccountStatus, Profile } from '@/types/domain';

export const StudentManagementPage: React.FC = () => {
  const [students, setStudents] = useState<Profile[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const loadStudents = async () => {
    setLoading(true);
    try {
      const list = await getDataService().listStudents();
      setStudents(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStudents();
  }, []);

  const handleStatus = async (id: string, status: AccountStatus) => {
    await getDataService().updateStudentStatus(id, status);
    setMessage(`Updated student status to ${status}.`);
    await loadStudents();
  };

  const filtered = students.filter((s) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      s.full_name.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q) ||
      (s.roll_number ?? '').toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || s.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Student Management</h1>
          <p className="page-subtitle">Search registered candidates and manage account status.</p>
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}

      <div className="card" style={{ marginBottom: '1rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
          <input
            type="search"
            className="form-control"
            style={{ maxWidth: 320 }}
            placeholder="Search by name, email, or roll number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            className="form-control"
            style={{ maxWidth: 180 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="pending">Pending</option>
          </select>
        </div>
      </div>

      <div className="card">
        {loading ? (
          <p>Loading students...</p>
        ) : filtered.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No students found.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Roll #</th>
                  <th>Class</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.full_name}</strong></td>
                    <td>{s.email}</td>
                    <td>{s.roll_number || '-'}</td>
                    <td>{s.board_class || '-'}</td>
                    <td>
                      <span className={`badge ${s.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                        {s.status}
                      </span>
                    </td>
                    <td>
                      {s.status === 'active' ? (
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => void handleStatus(s.id, 'suspended')}>
                          Suspend
                        </button>
                      ) : (
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleStatus(s.id, 'active')}>
                          Activate
                        </button>
                      )}
                    </td>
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
