"use client";
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080/api/v1";
const API_ORIGIN = process.env.NEXT_PUBLIC_API_ORIGIN || "http://localhost:8080";

type Candidate = { id: number; name: string; photo_url: string; vision: string[]; mission: string[] };

export default function MahasiswaPage() {
  const [token, setToken] = useState<string | null>(null);
  const [userName, setUserName] = useState<string>("");
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [electionTitle, setElectionTitle] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const t = localStorage.getItem("evote_token");
    if (t) setToken(t);
    try {
      const raw = localStorage.getItem('evote_user');
      if (raw) {
        const u = JSON.parse(raw);
        if (u && (u.name || u.email)) setUserName(u.name || u.email || "Mahasiswa");
      }
    } catch {}
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || !token) return;
    (async () => {
      setLoading(true);
      const [cRes, eRes] = await Promise.all([
        fetch(`${API_BASE}/candidates`),
        fetch(`${API_BASE}/elections/active`)
      ]);
      if (cRes.ok) {
        const data = await cRes.json();
        setCandidates(data.candidates || []);
      }
      if (eRes.ok) {
        const ed = await eRes.json();
        if (ed && ed.election) setElectionTitle(ed.election.title || ed.election.name || "");
      }
      setLoading(false);
    })();
  }, [hydrated, token]);

  async function onPick(candidateId: number) {
    if (!token) { setStatus("Harap login mahasiswa terlebih dahulu"); return; }
    setStatus(null);
    const res = await fetch(`${API_BASE}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ candidate_id: candidateId })
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(data?.error || 'Gagal memberikan suara');
      return;
    }
    setStatus('Suara berhasil direkam!');
  }

  function onLogout() {
    localStorage.removeItem('evote_token');
    router.replace('/login');
  }

  if (!token) {
    return (
      <main style={{ padding: 24, maxWidth: 800, margin: '0 auto' }}>
        <h2>Mahasiswa</h2>
        <p>Anda harus login sebagai mahasiswa untuk mengakses halaman ini.</p>
        <a href="/login" style={{ color: '#0ea5e9' }}>Pergi ke halaman login</a>
      </main>
    );
  }

  if (!hydrated) {
    return (
      <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }} />
    );
  }
  if (!token) {
    router.replace('/login');
    return null;
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', minHeight: '100dvh' }}>
      <aside style={{ background: '#0f172a', color: '#e2e8f0', padding: 16 }}>
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, color: '#94a3b8' }}>Mahasiswa</div>
          <div style={{ fontWeight: 700 }}>{userName || 'Mahasiswa'}</div>
        </div>
        <nav style={{ display: 'grid', gap: 8 }}>
          <a href="#vote" style={{ color: '#22c55e', textDecoration: 'none', fontWeight: 600 }}>Dashboard</a>
          <a href="/statistics" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Statistik</a>
        </nav>
        <button onClick={onLogout} style={{ marginTop: 16, background: '#ef4444', color: '#fff', border: 0, padding: '8px 12px', borderRadius: 8, cursor: 'pointer' }}>Logout</button>
      </aside>
      <main style={{ padding: 24, maxWidth: 1100, margin: '0 auto', width: '100%' }}>
      <section id="vote" style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.05)', marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Pilih Kandidat</h3>
        {electionTitle && <div style={{ margin: '4px 0 10px 0', color: '#334155' }}>Pemilihan: <strong>{electionTitle}</strong></div>}
        <p style={{ marginTop: 0, color: '#475569' }}>Berikut kandidat pada pemilihan aktif. Klik tombol Pilih untuk memberikan suara.</p>
        {status && <div style={{ marginBottom: 12, color: status.toLowerCase().includes('berhasil') ? '#16a34a' : '#dc2626' }}>{status}</div>}
        {loading && <div>Memuat kandidat...</div>}
        {!loading && candidates.length === 0 && <div style={{ color: '#64748b' }}>Belum ada kandidat untuk pemilihan ini.</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
          {!loading && candidates.map((c) => (
            <article key={c.id} style={{ background: '#fff', borderRadius: 12, overflow: 'hidden', boxShadow: '0 8px 30px rgba(0,0,0,0.06)' }}>
              {c.photo_url ? <img src={c.photo_url.startsWith('/uploads') ? `${API_ORIGIN}${c.photo_url}` : c.photo_url} alt={c.name} style={{ width: '100%', height: 180, objectFit: 'cover' }} /> : <div style={{ height: 180, background: '#f3f4f6' }} />}
              <div style={{ padding: 12 }}>
                <h4 style={{ margin: '0 0 6px 0' }}>{c.name}</h4>
                {c.vision?.length > 0 && (
                  <div style={{ fontSize: 14, color: '#374151', marginBottom: 6 }}>
                    <strong>Visi:</strong>
                    <ul style={{ margin: '6px 0 0 18px' }}>
                      {c.vision.slice(0, 3).map((v, i) => (<li key={i}>{v}</li>))}
                    </ul>
                  </div>
                )}
                {c.mission?.length > 0 && (
                  <div style={{ fontSize: 14, color: '#374151', marginBottom: 8 }}>
                    <strong>Misi:</strong>
                    <ul style={{ margin: '6px 0 0 18px' }}>
                      {c.mission.slice(0, 3).map((m, i) => (<li key={i}>{m}</li>))}
                    </ul>
                  </div>
                )}
                <button onClick={() => onPick(c.id)} style={{ background: '#22c55e', color: '#fff', border: 0, padding: '10px 12px', borderRadius: 8, cursor: 'pointer', width: '100%' }}>Pilih</button>
              </div>
            </article>
          ))}
        </div>
      </section>
      </main>
    </div>
  );
}


