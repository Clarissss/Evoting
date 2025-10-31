"use client";
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

export default function AdminDashboardPage() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const t = typeof window !== 'undefined' ? localStorage.getItem("admin_token") : null;
    if (t) setAdminToken(t);
    setHydrated(true);
  }, []);

  function onLogout() {
    localStorage.removeItem("admin_token");
    window.location.href = "/admin";
  }

  if (!hydrated) return <main style={{ minHeight: '100dvh' }} />;
  if (!adminToken) {
    if (typeof window !== 'undefined') window.location.replace('/admin');
    return null;
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', minHeight: '100dvh' }}>
      <aside style={{ background: '#0f172a', color: '#e2e8f0', padding: 16 }}>
        <h3 style={{ marginTop: 0 }}>Admin Panel</h3>
        <nav style={{ display: 'grid', gap: 8 }}>
          <Link href="/admin/dashboard" style={{ color: '#22c55e', textDecoration: 'none', fontWeight: 600 }}>Dashboard</Link>
          <Link href="/admin/elections" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Pemilihan</Link>
          <Link href="/admin/candidates" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Kandidat</Link>
          <Link href="/admin/mahasiswa" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Mahasiswa</Link>
          <Link href="/admin/temp-accounts" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Temp Accounts</Link>
        </nav>
        <button onClick={onLogout} style={{ marginTop: 16, background: '#ef4444', color: '#fff', border: 0, padding: '8px 12px', borderRadius: 8, cursor: 'pointer' }}>Keluar</button>
      </aside>
      <main style={{ padding: 24 }}>
        <h2 style={{ marginTop: 0 }}>Welcome, Admin</h2>
        <p style={{ color: '#475569' }}>Mana 19juta lapangan pekerjaan yang kau janjikan?</p>
      </main>
    </div>
  );
}


