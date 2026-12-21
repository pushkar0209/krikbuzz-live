"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";

interface MatchRow {
  id: string;
  startDate: string;
  status: string;
  outcomeText: string | null;
  teamA: { name: string; shortName: string };
  teamB: { name: string; shortName: string };
  competition: { name: string; shortName: string };
}

export default function CompetitionDetailPage() {
  const params = useParams<{ id: string }>();
  const [matches, setMatches] = useState<MatchRow[]>([]);

  useEffect(() => {
    if (!params?.id) return;
    apiFetch<{ matches: MatchRow[] }>(`/api/matches?competition=${encodeURIComponent(params.id)}&limit=50`)
      .then((res) => setMatches(res.matches))
      .catch(() => {});
  }, [params?.id]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        <h1 className="text-3xl font-bold">{matches[0]?.competition.name ?? params?.id?.toUpperCase()}</h1>
        <div className="grid gap-4 md:grid-cols-2">
          {matches.map((m) => (
            <Link
              key={m.id}
              href={`/matches/${m.id}`}
              className="rounded-2xl border p-5 hover:border-emerald-500/60"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div className="flex justify-between text-xs text-slate-400">
                <span>{new Date(m.startDate).toLocaleDateString()}</span>
                <span className="text-emerald-400 font-semibold">{m.status}</span>
              </div>
              <h2 className="mt-2 font-bold text-lg">{m.teamA.name} vs {m.teamB.name}</h2>
              {m.outcomeText && <p className="mt-1 text-xs text-emerald-400">{m.outcomeText}</p>}
            </Link>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
