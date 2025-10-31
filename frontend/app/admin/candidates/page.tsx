"use client";
import { useCallback, useEffect, useMemo, useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080/api/v1";
const API_ORIGIN = process.env.NEXT_PUBLIC_API_ORIGIN || "http://localhost:8080";

type Candidate = { id: number; name: string; photo_url: string; vision: string[]; mission: string[]; election_id?: number | null };
type Election = { id: number; title: string };

export default function AdminCandidatesPage() {
  const [token, setToken] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState<{ name: string; vision: string; mission: string; election_id: string; photo_url: string }>({ name: "", vision: "", mission: "", election_id: "", photo_url: "" });
  const [editId, setEditId] = useState<number | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [elections, setElections] = useState<Election[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  useEffect(() => {
    const t = localStorage.getItem("admin_token");
    if (t) setToken(t);
  }, []);

  const headers = useMemo(() => ({ Authorization: `Bearer ${token || ''}`, "Content-Type": "application/json" }), [token]);

  const fetchCandidates = useCallback(async () => {
    if (!token) return;
    setLoadingList(true);
    const res = await fetch(`${API_BASE}/admin/candidates`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const data = await res.json();
      setCandidates(data.candidates || []);
    }
    setLoadingList(false);
  }, [token]);

  const fetchElections = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`${API_BASE}/admin/elections`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      const data = await res.json();
      setElections(data.elections || []);
    }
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
    fetchCandidates();
    fetchElections();
  }, [hydrated, token, fetchCandidates, fetchElections]);

  function onLogout() {
    localStorage.removeItem('admin_token');
    window.location.href = '/admin';
  }

  async function onUpload(file: File) {
    const allowed = ["image/jpeg", "image/png", "image/gif", "image/webp"];
    const ext = file.name.toLowerCase().split('.').pop() || '';
    const allowedExt = ["jpg", "jpeg", "png", "gif", "webp"];
    if (!allowed.includes(file.type) || !allowedExt.includes(ext)) {
      setStatus("Tipe file tidak diizinkan. Hanya jpg, jpeg, png, gif, webp");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatus("Ukuran file terlalu besar (maks 5MB)");
      return;
    }
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`${API_BASE}/admin/upload`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: fd });
    const data = await res.json();
    if (res.ok) {
      setForm((f) => ({ ...f, photo_url: data.url }));
      setStatus("Gambar diunggah");
    } else setStatus(data?.error || "Upload gagal");
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setLoading(true);
    setStatus(null);
    const body = {
      name: form.name,
      photo_url: form.photo_url,
      vision: form.vision ? form.vision.split("\n").map((s) => s.trim()).filter(Boolean) : [],
      mission: form.mission ? form.mission.split("\n").map((s) => s.trim()).filter(Boolean) : [],
      election_id: form.election_id ? parseInt(form.election_id, 10) : null,
    };
    try {
      const url = editId ? `${API_BASE}/admin/candidates/${editId}` : `${API_BASE}/admin/candidates`;
      const method = editId ? "PUT" : "POST";
      const res = await fetch(url, { method, headers, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data?.error || "Gagal menyimpan kandidat");
        return;
      }
      setStatus(editId ? "Kandidat diperbarui" : "Kandidat dibuat");
      setForm({ name: "", vision: "", mission: "", election_id: "", photo_url: "" });
      setEditId(null);
      fetchCandidates();
    } finally {
      setLoading(false);
    }
  }

  async function onDelete(id: number) {
    if (!token) return;
    if (!confirm("Hapus kandidat ini?")) return;
    const res = await fetch(`${API_BASE}/admin/candidates/${id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
    if (res.ok) {
      fetchCandidates();
    }
  }

  function onEdit(c: Candidate) {
    setEditId(c.id);
    setForm({
      name: c.name,
      vision: (c.vision || []).join("\n"),
      mission: (c.mission || []).join("\n"),
      election_id: c.election_id ? String(c.election_id) : "",
      photo_url: c.photo_url || "",
    });
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', minHeight: '100dvh' }}>
      <aside style={{ background: '#0f172a', color: '#e2e8f0', padding: 16 }}>
        <h3 style={{ marginTop: 0 }}>Admin Panel</h3>
        <nav style={{ display: 'grid', gap: 8 }}>
          <a href="/admin/dashboard" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Dashboard</a>
          <a href="/admin/elections" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Pemilihan</a>
          <a href="/admin/candidates" style={{ color: '#22c55e', textDecoration: 'none', fontWeight: 600 }}>Kandidat</a>
          <a href="/admin/mahasiswa" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Mahasiswa</a>
          <a href="/admin/temp-accounts" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Temp Accounts</a>      
        </nav>
        <button onClick={onLogout} style={{ marginTop: 16, background: '#ef4444', color: '#fff', border: 0, padding: '8px 12px', borderRadius: 8, cursor: 'pointer' }}>Keluar</button>
      </aside>
      <main style={{ padding: 24, maxWidth: 1100, margin: '0 auto', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h2 style={{ margin: 0 }}>Admin · Kandidat</h2>
        </div>

      <section style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.05)', marginBottom: 24 }}>
        <h3 style={{ marginTop: 0 }}>{editId ? 'Edit Kandidat' : 'Tambah Kandidat'}</h3>
        <form onSubmit={onSubmit} style={{ display: 'grid', gap: 12 }}>
          <div>
            <label>Nama</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #e5e7eb' }} />
          </div>
          <div>
            <label>Photo URL</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input value={form.photo_url} onChange={(e) => setForm({ ...form, photo_url: e.target.value })} placeholder="/uploads/xxx.jpg" style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid #e5e7eb' }} />
              <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0])} />
            </div>
          </div>
          <div>
            <label>Visi (1 baris per poin)</label>
            <textarea value={form.vision} onChange={(e) => setForm({ ...form, vision: e.target.value })} rows={4} style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #e5e7eb' }} />
          </div>
          <div>
            <label>Misi (1 baris per poin)</label>
            <textarea value={form.mission} onChange={(e) => setForm({ ...form, mission: e.target.value })} rows={4} style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #e5e7eb' }} />
          </div>
          <div>
            <label>Pemilihan</label>
            <select value={form.election_id} onChange={(e) => setForm({ ...form, election_id: e.target.value })} style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid #e5e7eb' }}>
              <option value="">Tanpa pemilihan</option>
              {elections.map((el) => (
                <option key={el.id} value={String(el.id)}>{el.title}</option>
              ))}
            </select>
          </div>
          <div>
            <button type="submit" disabled={loading} style={{ background: '#0ea5e9', color: '#fff', border: 0, padding: '10px 12px', borderRadius: 8, cursor: 'pointer', opacity: loading ? 0.7 : 1 }}>{editId ? 'Simpan Perubahan' : 'Tambah'}</button>
            {editId && <button type="button" onClick={() => { setEditId(null); setForm({ name: "", vision: "", mission: "", election_id: "", photo_url: "" }); }} style={{ marginLeft: 8, background: '#f3f4f6', border: 0, padding: '10px 12px', borderRadius: 8, cursor: 'pointer' }}>Batal</button>}
          </div>
          {status && <div style={{ color: status.toLowerCase().includes('gagal') ? '#dc2626' : '#16a34a' }}>{status}</div>}
        </form>
      </section>

      <section style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.05)' }}>
        <h3 style={{ marginTop: 0 }}>Daftar Kandidat</h3>
        <div style={{ overflow: 'auto' }}>
          {loadingList && <div>Memuat kandidat...</div>}
          {!loadingList && candidates.length === 0 && <div style={{ color: '#64748b', padding: 8 }}>Belum ada kandidat.</div>}
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>ID</th>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>Nama</th>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>Foto</th>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>Election</th>
                <th style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', padding: 8 }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {candidates.map((c) => (
                <tr key={c.id}>
                  <td style={{ padding: 8 }}>{c.id}</td>
                  <td style={{ padding: 8 }}>{c.name}</td>
                  <td style={{ padding: 8 }}>{c.photo_url ? <img src={c.photo_url.startsWith('/uploads') ? `${API_ORIGIN}${c.photo_url}` : c.photo_url} alt={c.name} style={{ width: 60, height: 40, objectFit: 'cover', borderRadius: 6 }} /> : '-'}</td>
                  <td style={{ padding: 8 }}>{c.election_id ?? '-'}</td>
                  <td style={{ padding: 8 }}>
                    <button onClick={() => onEdit(c)} style={{ background: '#f59e0b', color: '#111827', border: 0, padding: '6px 10px', borderRadius: 8, cursor: 'pointer', marginRight: 6 }}>Edit</button>
                    <button onClick={() => onDelete(c.id)} style={{ background: '#ef4444', color: '#fff', border: 0, padding: '6px 10px', borderRadius: 8, cursor: 'pointer' }}>Hapus</button>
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


