"use client";
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080/api/v1";

type Candidate = { id: number; name: string; photo_url: string; vision: string[]; mission: string[] };

export default function VotePage() {
  const [token, setToken] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [userCampusId, setUserCampusId] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const t = localStorage.getItem("evote_token");
    if (t) setToken(t);
    else router.replace('/login');
  }, []);

  useEffect(() => {
    (async () => {
      const res = await fetch(`${API_BASE}/candidates`);
      if (res.ok) {
        const data = await res.json();
        setCandidates(data.candidates || []);
      }
    })();
  }, []);

  async function onVote() {
    if (!token) { setStatus("Harap login mahasiswa terlebih dahulu"); return; }
    if (!selected) { setStatus("Pilih kandidat dulu"); return; }
    if (!userCampusId) { setStatus("Isi ID Kampus/NRP anda"); return; }
    setStatus(null);
    const res = await fetch(`${API_BASE}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ user_campus_id: userCampusId, candidate_id: selected })
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(data?.error || 'Gagal memberikan suara');
      return;
    }
    setStatus('Suara berhasil direkam!');
  }

  // Redirect this legacy route to the new mahasiswa page
  useEffect(() => { router.replace('/mahasiswa'); }, []);
  return null;
}


