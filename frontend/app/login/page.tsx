"use client";
import { useState } from 'react';
import { useRouter } from 'next/navigation';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080/api/v1";

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  // If already logged in, go to mahasiswa dashboard
  if (typeof window !== 'undefined') {
    const existing = localStorage.getItem('evote_token');
    if (existing) {
      router.replace('/mahasiswa');
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/login-mahasiswa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username })
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data?.error || "Login gagal");
        return;
      }
      localStorage.setItem("evote_token", data.token);
      try { localStorage.setItem("evote_user", JSON.stringify(data.user || {})); } catch {}
      setMessage("Login berhasil. Mengarahkan...");
      setTimeout(() => router.push("/mahasiswa"), 500);
    } catch (e) {
      setMessage("Terjadi kesalahan jaringan");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'linear-gradient(135deg, #22c55e 0%, #06b6d4 100%)' }}>
      <div style={{ width: 360, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,0.2)', padding: 24 }}>
        <h2 style={{ margin: 0, marginBottom: 8 }}>Login Mahasiswa</h2>
        <p style={{ color: '#666', marginTop: 0 }}>Gunakan username sementara yang diberikan panitia.</p>
        <form onSubmit={onSubmit}>
          <label style={{ fontSize: 14, color: '#374151' }}>Username sementara</label>
          <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="mis. user001" required
            style={{ display: 'block', width: '100%', marginTop: 6, marginBottom: 12, padding: '10px 12px', borderRadius: 8, border: '1px solid #e5e7eb' }} />
          <button type="submit" disabled={loading} style={{ width: '100%', background: '#22c55e', color: '#fff', padding: '10px 12px', border: 0, borderRadius: 8, cursor: 'pointer', opacity: loading ? 0.7 : 1 }}>{loading ? 'Memproses...' : 'Masuk'}</button>
        </form>
        {message && <div style={{ marginTop: 12, color: message.toLowerCase().includes("berhasil") ? '#16a34a' : '#dc2626' }}>{message}</div>}
      </div>
    </main>
  );
}

