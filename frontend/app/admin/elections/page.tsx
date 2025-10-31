"use client";
import { useCallback, useEffect, useMemo, useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080/api/v1";

type Election = { id: number; title: string; description: string; is_active: 0 | 1 | boolean };

export default function AdminElectionsPage() {
  const [token, setToken] = useState<string | null>(null);
  const [elections, setElections] = useState<Election[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [form, setForm] = useState<{ title: string; description: string; is_active: boolean }>({ title: "", description: "", is_active: false });
  const [editId, setEditId] = useState<number | null>(null);
  const [loadingList, setLoadingList] = useState(true);

  useEffect(() => { const t = localStorage.getItem("admin_token"); if (t) setToken(t); }, []);
  const headers = useMemo(() => ({ Authorization: `Bearer ${token || ''}`, "Content-Type": "application/json" }), [token]);

  const fetchElections = useCallback(async () => {
    if (!token) return;
    setLoadingList(true);
    const res = await fetch(`${API_BASE}/admin/elections`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const data = await res.json();
      setElections(data.elections || []);
    }
    setLoadingList(false);
  }, [token]);

  useEffect(() => {
    const t = localStorage.getItem('admin_token');
    if (t) setToken(t);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (!token) {
      window.location.href = '/admin';
      return;
    }
    fetchElections();
  }, [hydrated, token, fetchElections]);

  function onLogout() {
    localStorage.removeItem('admin_token');
    window.location.href = '/admin';
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setStatus(null);
    const url = editId ? `${API_BASE}/admin/elections/${editId}` : `${API_BASE}/admin/elections`;
    const method = editId ? "PUT" : "POST";
    const body = editId ? {
      title: form.title || undefined,
      description: form.description || undefined,
      is_active: form.is_active,
    } : form;
    const res = await fetch(url, { method, headers, body: JSON.stringify(body) });
    const data = await res.json();
    if (!res.ok) {
      setStatus(data?.error || "Gagal menyimpan pemilihan");
      return;
    }
    setStatus(editId ? "Pemilihan diperbarui" : "Pemilihan dibuat");
    setEditId(null);
    setForm({ title: "", description: "", is_active: false });
    fetchElections();
  }

  function onEdit(e: Election) {
    setEditId(e.id);
    setForm({ title: e.title, description: e.description, is_active: !!e.is_active });
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', minHeight: '100dvh' }}>
      <aside style={{ background: '#0f172a', color: '#e2e8f0', padding: 16 }}>
        <h3 style={{ marginTop: 0 }}>Admin Panel</h3>
        <nav style={{ display: 'grid', gap: 8 }}>
          <a href="/admin/dashboard" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Dashboard</a>
          <a href="/admin/elections" style={{ color: '#22c55e', textDecoration: 'none', fontWeight: 600 }}>Pemilihan</a>
          <a href="/admin/candidates" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Kandidat</a>
          <a href="/admin/mahasiswa" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Mahasiswa</a>
          <a href="/admin/temp-accounts" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Temp Accounts</a>
        </nav>
        <button onClick={onLogout} style={{ marginTop: 16, background: '#ef4444', color: '#fff', border: 0, padding: '8px 12px', borderRadius: 8, cursor: 'pointer' }}>Keluar</button>
      </aside>
      <main style={{ padding: 24, maxWidth: 1000, margin: '0 auto', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ margin: 0 }}>Admin · Pemilihan</h2>
        </div>

      <section style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.05)', marginBottom: 24 }}>
        <h3 style={{ marginTop: 0 }}>{editId ? 'Edit Pemilihan' : 'Buat Pemilihan'}</h3>
        <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
          <div>
            <label>Judul</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #e5e7eb' }} />
          </div>
          <div>
            <label>Deskripsi</label>
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #e5e7eb' }} />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            Jadikan aktif (menonaktifkan yang lain)
          </label>
          <div>
            <button type="submit" style={{ background: '#0ea5e9', color: '#fff', border: 0, padding: '10px 12px', borderRadius: 8, cursor: 'pointer' }}>{editId ? 'Simpan Perubahan' : 'Buat'}</button>
            {editId && <button type="button" onClick={() => { setEditId(null); setForm({ title: "", description: "", is_active: false }); }} style={{ marginLeft: 8, background: '#f3f4f6', border: 0, padding: '10px 12px', borderRadius: 8, cursor: 'pointer' }}>Batal</button>}
          </div>
          {status && <div style={{ color: status.toLowerCase().includes('gagal') ? '#dc2626' : '#16a34a' }}>{status}</div>}
        </form>
      </section>

      <section style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.05)' }}>
        <h3 style={{ marginTop: 0 }}>Daftar Pemilihan</h3>
        <div style={{ overflow: 'auto' }}>
          {loadingList && <div>Memuat pemilihan...</div>}
          {!loadingList && elections.length === 0 && <div style={{ color: '#64748b', padding: 8 }}>Belum ada pemilihan.</div>}
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>ID</th>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>Judul</th>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>Aktif</th>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {elections.map((e) => (
                <tr key={e.id}>
                  <td style={{ padding: 8 }}>{e.id}</td>
                  <td style={{ padding: 8 }}>{e.title}</td>
                  <td style={{ padding: 8 }}>{(e.is_active ? 1 : 0) ? 'Ya' : 'Tidak'}</td>
                  <td style={{ padding: 8 }}>
                    <button onClick={() => onEdit(e)} style={{ background: '#f59e0b', color: '#111827', border: 0, padding: '6px 10px', borderRadius: 8, cursor: 'pointer' }}>Edit</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      </main>
    </div>
  );
}


