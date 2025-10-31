"use client";
import Link from 'next/link';
import { useEffect, useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080/api/v1";

type Election = { id: number; title?: string; name?: string; description?: string; is_active?: boolean | number; start_date?: string; end_date?: string };

export default function Home() {
  const [active, setActive] = useState<Election | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const ea = await fetch(`${API_BASE}/elections/active`).then((r) => r.ok ? r.json() : null);
        if (ea && ea.election) setActive(ea.election);
      } catch {}
      setLoading(false);
    })();
  }, []);

  return (
    <main style={{ minHeight: '100dvh', background: 'linear-gradient(180deg, #f8fafc 0%, #eef2ff 100%)' }}>
      <div style={{ padding: 24, maxWidth: 1100, margin: '0 auto' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
          <h1 style={{ margin: 0, letterSpacing: -0.5 }}>E‑Voting</h1>
          <nav style={{ display: 'flex', gap: 16 }}>
            <Link href="/login" style={{ textDecoration: 'none', color: '#0f172a' }}>Login Mahasiswa</Link>
            <Link href="/statistics" style={{ textDecoration: 'none', color: '#0f172a' }}>Statistik</Link>
          </nav>
        </header>

        {/* Hero */}
        <section style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 24, alignItems: 'center', marginBottom: 28 }}>
          <div>
            <h2 style={{ margin: '0 0 8px 0', fontSize: 32, lineHeight: 1.2 }}>Sistem Pemilihan Modern, Transparan, dan Aman</h2>
            <p style={{ margin: 0, color: '#475569' }}>Ikuti pemilihan secara digital dengan mudah. Lihat kandidat, pilih dengan percaya diri, dan pantau hasilnya secara real‑time.</p>
            <div style={{ display: 'flex', gap: 12, marginTop: 16 }}>
              <Link href="/login" style={{ background: '#0ea5e9', color: '#fff', padding: '10px 14px', borderRadius: 10, textDecoration: 'none', fontWeight: 600 }}>Mulai Voting</Link>
              <Link href="/statistics" style={{ background: '#f1f5f9', color: '#0f172a', padding: '10px 14px', borderRadius: 10, textDecoration: 'none', fontWeight: 600 }}>Lihat Statistik</Link>
            </div>
          </div>
          <div style={{ background: '#fff', borderRadius: 16, boxShadow: '0 20px 60px rgba(15,23,42,0.08)', padding: 16 }}>
            <div style={{ background: 'linear-gradient(135deg, #0ea5e9 0%, #7c3aed 100%)', borderRadius: 12, padding: 16, color: '#e5e7eb' }}>
              <div style={{ fontSize: 14, opacity: 0.9 }}>Pemilihan Aktif</div>
              {loading ? (
                <div style={{ marginTop: 8 }}>Memuat...</div>
              ) : active ? (
                <div style={{ marginTop: 6 }}>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>{active.title || active.name}</div>
                  {(active.start_date || active.end_date) && (
                    <div style={{ fontSize: 13, opacity: 0.9, marginTop: 4 }}>
                      {active.start_date ? new Date(active.start_date).toLocaleString() : ''}
                      {(active.start_date && active.end_date) ? ' s/d ' : ''}
                      {active.end_date ? new Date(active.end_date).toLocaleString() : ''}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ marginTop: 8 }}>Belum ada pemilihan aktif.</div>
              )}
            </div>
          </div>
        </section>

        {/* Feature highlights */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 16 }}>
          <div style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 10px 30px rgba(15,23,42,0.05)' }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Cepat</div>
            <div style={{ color: '#475569', fontSize: 14 }}>Proses voting ringkas dengan OTP admin dan akun sementara mahasiswa.</div>
          </div>
          <div style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 10px 30px rgba(15,23,42,0.05)' }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Transparan</div>
            <div style={{ color: '#475569', fontSize: 14 }}>Statistik real‑time menampilkan suara tiap kandidat dengan jelas.</div>
          </div>
          <div style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 10px 30px rgba(15,23,42,0.05)' }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Aman</div>
            <div style={{ color: '#475569', fontSize: 14 }}>Satu suara per pengguna per pemilihan, dicegah secara sistem.</div>
          </div>
        </section>

        <footer style={{ marginTop: 32, paddingTop: 16, color: '#64748b', fontSize: 12, textAlign: 'center' }}>
          © {new Date().getFullYear()} E‑Voting. All rights reserved.
        </footer>
      </div>
    </main>
  );
}

