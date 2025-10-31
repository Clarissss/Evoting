"use client";
import { useEffect, useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080/api/v1";
const API_ORIGIN = process.env.NEXT_PUBLIC_API_ORIGIN || "http://localhost:8080";


type Stat = { candidate_id: number; candidate_name: string; photo_url: string; vote_count: number; percentage: number };
type ActiveElection = { id: number; title: string; description: string };

export default function StatisticsPage() {
  const [active, setActive] = useState<ActiveElection | null>(null);
  const [stats, setStats] = useState<Stat[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const res = await fetch(`${API_BASE}/statistics`);
      if (res.ok) {
        const data = await res.json();
        setActive(data.active_election || null);
        setStats(data.statistics || []);
        setTotal(data.total_votes || 0);
      }
      setLoading(false);
    })();
  }, []);

  return (
    <main style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <h2 style={{ marginTop: 0 }}>Statistik Voting</h2>
      {active ? (
        <p style={{ color: '#475569' }}>{active.title}</p>
      ) : (
        <p style={{ color: '#475569' }}>Tidak ada voting yang berlangsung</p>
      )}
      <div style={{ marginTop: 16 }}>
        {loading && <div>Memuat statistik...</div>}
        {!loading && stats.length === 0 && <div style={{ color: '#64748b' }}>Belum ada data suara.</div>}
        {stats.map((s) => (
          <div key={s.candidate_id} style={{ display: 'grid', gridTemplateColumns: '80px 1fr 100px', gap: 12, alignItems: 'center', marginBottom: 12 }}>
            {s.photo_url ? <img src={s.photo_url.startsWith('/uploads') ? `${API_ORIGIN}${s.photo_url}` : s.photo_url} alt={s.candidate_name} style={{ width: 80, height: 56, objectFit: 'cover', borderRadius: 8 }} /> : <div style={{ width: 80, height: 56, background: '#e5e7eb', borderRadius: 8 }} />}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <strong>{s.candidate_name}</strong>
                <span>{s.percentage.toFixed(1)}%</span>
              </div>
              <div style={{ height: 10, background: '#e5e7eb', borderRadius: 999, overflow: 'hidden', marginTop: 6 }}>
                <div style={{ width: `${Math.min(100, s.percentage)}%`, height: '100%', background: '#22c55e' }} />
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>{s.vote_count} suara</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 12, color: '#0f172a' }}>Total suara: {total}</div>
    </main>
  );
}


