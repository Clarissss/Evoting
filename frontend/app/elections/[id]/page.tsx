"use client";
import { useEffect, useState } from 'react';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080/api/v1";
const API_ORIGIN = process.env.NEXT_PUBLIC_API_ORIGIN || "http://localhost:8080";

type Candidate = { id: number; name: string; photo_url: string; vision: string[]; mission: string[] };

export default function ElectionCandidatesPage({ params }: { params: { id: string } }) {
  const electionId = params.id;
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/candidates?election_id=${encodeURIComponent(electionId)}`);
        const data = await res.json();
        setCandidates(data.candidates || []);
      } finally {
        setLoading(false);
      }
    })();
  }, [electionId]);

  return (
    <main style={{ padding: 24, maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h2 style={{ margin: 0 }}>Kandidat</h2>
        <a href="/login" style={{ textDecoration: 'none', color: '#0ea5e9' }}>Login untuk Vote</a>
      </div>
      {loading ? (
        <div>Memuat...</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16 }}>
          {candidates.map((c) => (
            <article key={c.id} style={{ background: '#fff', borderRadius: 12, overflow: 'hidden', boxShadow: '0 8px 30px rgba(0,0,0,0.06)' }}>
              {c.photo_url ? (
                <img src={c.photo_url.startsWith('/uploads') ? `${API_ORIGIN}${c.photo_url}` : c.photo_url} alt={c.name} style={{ width: '100%', height: 160, objectFit: 'cover' }} />
              ) : (
                <div style={{ height: 160, background: '#f3f4f6' }} />
              )}
              <div style={{ padding: 12 }}>
                <h4 style={{ margin: 0 }}>{c.name}</h4>
                {c.vision?.length > 0 && (
                  <p style={{ margin: '6px 0 0 0', color: '#374151', fontSize: 14 }}>Visi: {c.vision[0]}</p>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}


