"use client";
import { useCallback, useEffect, useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080/api/v1";

type Mahasiswa = { id: number; name: string; email: string; nrp: string };

export default function AdminMahasiswaPage() {
  const [token, setToken] = useState<string | null>(null);
  const [list, setList] = useState<Mahasiswa[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [loadingList, setLoadingList] = useState(true);

  useEffect(() => { const t = localStorage.getItem("admin_token"); if (t) setToken(t); }, []);

  const fetchList = useCallback(async () => {
    if (!token) return;
    setLoadingList(true);
    const res = await fetch(`${API_BASE}/admin/mahasiswa`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const data = await res.json();
      setList(data.mahasiswa || []);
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
    fetchList();
  }, [hydrated, token, fetchList]);

  function onLogout() {
    localStorage.removeItem('admin_token');
    window.location.href = '/admin';
  }

  async function onImport() {
    if (!token || !file) return;
    setStatus(null);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${API_BASE}/admin/mahasiswa/import`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
    const data = await res.json();
    if (!res.ok) {
      setStatus(data?.error || 'Import gagal');
      return;
    }
    setStatus(`Berhasil: ${data.success_count}, Gagal: ${data.error_count}`);
    setFile(null);
    fetchList();
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', minHeight: '100dvh' }}>
      <aside style={{ background: '#0f172a', color: '#e2e8f0', padding: 16 }}>
        <h3 style={{ marginTop: 0 }}>Admin Panel</h3>
        <nav style={{ display: 'grid', gap: 8 }}>
          <a href="/admin/dashboard" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Dashboard</a>
          <a href="/admin/elections" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Pemilihan</a>
          <a href="/admin/candidates" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Kandidat</a>
          <a href="/admin/mahasiswa" style={{ color: '#22c55e', textDecoration: 'none', fontWeight: 600 }}>Mahasiswa</a>
          <a href="/admin/temp-accounts" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Temp Accounts</a>
        </nav>
        <button onClick={onLogout} style={{ marginTop: 16, background: '#ef4444', color: '#fff', border: 0, padding: '8px 12px', borderRadius: 8, cursor: 'pointer' }}>Keluar</button>
      </aside>
      <main style={{ padding: 24, maxWidth: 1100, margin: '0 auto', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ margin: 0 }}>Admin · Mahasiswa</h2>
        </div>

      <section style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.05)', marginBottom: 24 }}>
        <h3 style={{ marginTop: 0 }}>Import CSV</h3>
        <p style={{ marginTop: 0, color: '#475569' }}>Kolom wajib: name, email, nrp</p>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="file" accept=".csv" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          <button onClick={onImport} style={{ background: '#0ea5e9', color: '#fff', border: 0, padding: '8px 12px', borderRadius: 8, cursor: 'pointer' }}>Import</button>
        </div>
        {status && <div style={{ marginTop: 8, color: status.toLowerCase().includes('gagal') ? '#dc2626' : '#16a34a' }}>{status}</div>}
      </section>

      <section style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.05)' }}>
        <h3 style={{ marginTop: 0 }}>Daftar Mahasiswa</h3>
        <div style={{ overflow: 'auto' }}>
          {loadingList && <div>Memuat daftar...</div>}
          {!loadingList && list.length === 0 && <div style={{ color: '#64748b', padding: 8 }}>Belum ada data mahasiswa.</div>}
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>ID</th>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>Nama</th>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>Email</th>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>NRP</th>
              </tr>
            </thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id}>
                  <td style={{ padding: 8 }}>{m.id}</td>
                  <td style={{ padding: 8 }}>{m.name}</td>
                  <td style={{ padding: 8 }}>{m.email}</td>
                  <td style={{ padding: 8 }}>{m.nrp}</td>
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


