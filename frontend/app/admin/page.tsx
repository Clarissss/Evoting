"use client";
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080/api/v1";

export default function AdminPage() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [phase, setPhase] = useState<"username" | "otp">("username");
  const [username, setUsername] = useState("");
  const [otp, setOtp] = useState("");
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    const t = typeof window !== 'undefined' ? localStorage.getItem("admin_token") : null;
    if (t) setAdminToken(t);
  }, []);

  const authHeaders = useMemo(() => ({ Authorization: `Bearer ${adminToken || ''}` }), [adminToken]);

  async function onRequestOTP(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    try {
      const res = await fetch(`${API_BASE}/auth/admin/request-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username })
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data?.error || "Gagal mengirim OTP");
        return;
      }
      setStatus("OTP telah dikirim ke email terdaftar.");
      setPhase("otp");
    } catch {
      setStatus("Terjadi kesalahan jaringan");
    }
  }

  async function onVerifyOTP(e: React.FormEvent) {
    e.preventDefault();
    setStatus(null);
    try {
      const res = await fetch(`${API_BASE}/auth/admin/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, otp })
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data?.error || "OTP salah atau kadaluarsa");
        return;
      }
      const token = data?.token || "";
      localStorage.setItem("admin_token", token);
      setAdminToken(token);
      setStatus("Login berhasil");
      if (typeof window !== 'undefined') {
        window.location.href = '/admin/dashboard';
        return;
      }
    } catch {
      setStatus("Terjadi kesalahan jaringan");
    }
  }

  function onLogout() {
    localStorage.removeItem("admin_token");
    setAdminToken(null);
    setUsername("");
    setOtp("");
    setPhase("username");
    setStatus(null);
  }

  if (!adminToken) {
    return (
      <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'linear-gradient(135deg, #0ea5e9 0%, #6366f1 100%)' }}>
        <div style={{ width: 360, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,0.2)', padding: 24 }}>
          <h2 style={{ margin: 0, marginBottom: 8 }}>Admin Login</h2>
          <p style={{ color: '#666', marginTop: 0 }}>Masuk menggunakan OTP yang dikirim ke email admin.</p>

          {phase === "username" && (
            <form onSubmit={onRequestOTP}>
              <label style={{ fontSize: 14, color: '#374151' }}>Username</label>
              <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="admin username" required
                style={{ display: 'block', width: '100%', marginTop: 6, marginBottom: 12, padding: '10px 12px', borderRadius: 8, border: '1px solid #e5e7eb' }} />
              <button type="submit" style={{ width: '100%', background: '#0ea5e9', color: '#fff', padding: '10px 12px', border: 0, borderRadius: 8, cursor: 'pointer' }}>Kirim OTP</button>
            </form>
          )}

          {phase === "otp" && (
            <form onSubmit={onVerifyOTP}>
              <label style={{ fontSize: 14, color: '#374151' }}>Masukkan OTP</label>
              <input value={otp} onChange={(e) => setOtp(e.target.value)} placeholder="6 digit OTP" required
                style={{ display: 'block', width: '100%', marginTop: 6, marginBottom: 12, padding: '10px 12px', borderRadius: 8, border: '1px solid #e5e7eb', letterSpacing: 4 }} />
              <button type="submit" style={{ width: '100%', background: '#22c55e', color: '#fff', padding: '10px 12px', border: 0, borderRadius: 8, cursor: 'pointer' }}>Verifikasi</button>
              <button type="button" onClick={() => setPhase("username")}
                style={{ width: '100%', marginTop: 8, background: '#f3f4f6', color: '#111827', padding: '10px 12px', border: 0, borderRadius: 8, cursor: 'pointer' }}>Ganti Username</button>
            </form>
          )}

          {status && <div style={{ marginTop: 12, color: status.toLowerCase().includes("berhasil") ? '#16a34a' : '#dc2626' }}>{status}</div>}
        </div>
      </main>
    );
  }

  // If already logged in, redirect to dashboard
  if (adminToken && typeof window !== 'undefined') {
    window.location.replace('/admin/dashboard');
    return null;
  }

  // Fallback (should be unreachable): show login
  return null;
}

