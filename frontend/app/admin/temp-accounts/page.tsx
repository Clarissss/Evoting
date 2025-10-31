"use client";
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080/api/v1";

type TempAccount = {
  id: number;
  username: string;
  expires_at: string;
  revoked: boolean;
};

export default function AdminTempAccountsPage() {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [generated, setGenerated] = useState<string[]>([]);
  const [expiresAt, setExpiresAt] = useState<string>("");
  const [count, setCount] = useState(10);
  const [ttl, setTtl] = useState(5);
  const [list, setList] = useState<TempAccount[]>([]);
  const [revokeInput, setRevokeInput] = useState("");

  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const t = localStorage.getItem("admin_token");
    if (t) setAdminToken(t);
    setHydrated(true);
  }, []);

  const authHeaders = useMemo(() => ({ Authorization: `Bearer ${adminToken || ''}` }), [adminToken]);

  const fetchList = useCallback(async () => {
    if (!adminToken) return;
    const res = await fetch(`${API_BASE}/admin/temp-accounts`, { headers: authHeaders });
    if (res.ok) {
      const data = await res.json();
      setList(data.temp_accounts || []);
    }
  }, [adminToken, authHeaders]);

  useEffect(() => {
    if (!hydrated) return;
    if (!adminToken) { window.location.href = "/admin"; return; }
    fetchList();
  }, [hydrated, adminToken, fetchList]);

  async function onGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!adminToken) return;
    const res = await fetch(`${API_BASE}/admin/temp-accounts/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders },
      body: JSON.stringify({ count, ttl_hours: ttl, prefix: "user" })
    });
    const data = await res.json();
    if (res.ok) {
      setGenerated(data.generated || []);
      setExpiresAt(data.expires_at || "");
      fetchList();
    }
  }

  async function onRevoke() {
    if (!revokeInput || !adminToken) return;
    const res = await fetch(`${API_BASE}/admin/temp-accounts/revoke`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders },
      body: JSON.stringify({ username: revokeInput })
    });
    if (res.ok) {
      setRevokeInput("");
      fetchList();
    }
  }

  function onLogout() {
    localStorage.removeItem("admin_token");
    window.location.href = "/admin";
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', minHeight: '100dvh' }}>
      <aside style={{ background: '#0f172a', color: '#e2e8f0', padding: 16 }}>
        <h3 style={{ marginTop: 0 }}>Admin Panel</h3>
        <nav style={{ display: 'grid', gap: 8 }}>
          <Link href="/admin/dashboard" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Dashboard</Link>
          <Link href="/admin/elections" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Pemilihan</Link>
          <Link href="/admin/candidates" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Kandidat</Link>
          <Link href="/admin/mahasiswa" style={{ color: '#e2e8f0', textDecoration: 'none' }}>Mahasiswa</Link>
          <Link href="/admin/temp-accounts" style={{ color: '#22c55e', textDecoration: 'none', fontWeight: 600 }}>Temp Accounts</Link>
        </nav>
        <button onClick={onLogout} style={{ marginTop: 16, background: '#ef4444', color: '#fff', border: 0, padding: '8px 12px', borderRadius: 8, cursor: 'pointer' }}>Keluar</button>
      </aside>
      <main style={{ padding: 24, maxWidth: 960, margin: '0 auto', width: '100%' }}>
        <h2 style={{ marginTop: 0 }}>Temp Account</h2>
        <section style={{ background: '#fff', borderRadius: 12, padding: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.05)' }}>
          <form onSubmit={onGenerate} style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 }}>
            <label>Banyak akun</label>
            <input type="number" value={count} onChange={(e) => setCount(parseInt(e.target.value || '0', 10))} style={{ width: 100, padding: '8px 10px', border: '1px solid #e5e7eb', borderRadius: 8 }} />
            <label>TTL (jam)</label>
            <input type="number" value={ttl} onChange={(e) => setTtl(parseInt(e.target.value || '0', 10))} style={{ width: 100, padding: '8px 10px', border: '1px solid #e5e7eb', borderRadius: 8 }} />
            <button type="submit" style={{ background: '#0ea5e9', color: '#fff', border: 0, padding: '10px 12px', borderRadius: 8, cursor: 'pointer' }}>Generate</button>
          </form>
          {generated.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div style={{ color: '#374151' }}>Kadaluarsa: {expiresAt ? new Date(expiresAt).toLocaleString() : '-'}</div>
              <pre style={{ background: '#0f172a', color: '#e2e8f0', padding: 12, borderRadius: 8, overflow: 'auto' }}>{generated.join('\n')}</pre>
            </div>
          )}
          <div style={{ marginTop: 24 }}>
            <h3 style={{ marginTop: 0 }}>List Temp Accounts</h3>
            <div style={{ maxHeight: 340, overflow: 'auto', border: '1px solid #e5e7eb', borderRadius: 8 }}>
              {list.map((it) => (
                <div key={it.id} style={{ display: 'grid', gridTemplateColumns: '220px 1fr auto', gap: 8, padding: 10, alignItems: 'center', borderBottom: '1px solid #f3f4f6' }}>
                  <code style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace' }}>{it.username}</code>
                  <span>exp: {new Date(it.expires_at).toLocaleString()}</span>
                  {it.revoked ? <span style={{ color: '#b91c1c' }}>(revoked)</span> : <span style={{ color: '#16a34a' }}>(active)</span>}
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 24 }}>
            <h3 style={{ marginTop: 0 }}>Nonaktifkan Akun</h3>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input value={revokeInput} onChange={(e) => setRevokeInput(e.target.value)} placeholder="username" style={{ flex: 1, padding: '8px 10px', border: '1px solid #e5e7eb', borderRadius: 8 }} />
              <button onClick={onRevoke} style={{ background: '#f59e0b', color: '#111827', border: 0, padding: '10px 12px', borderRadius: 8, cursor: 'pointer' }}>Nonaktifkan</button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}


