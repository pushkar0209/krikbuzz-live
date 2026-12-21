"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";

interface MatchItem {
  id: string;
  format: string;
  status: string;
  startDate: string;
  outcomeText: string | null;
  competition: { name: string; shortName: string };
  teamA: { name: string; shortName: string };
  teamB: { name: string; shortName: string };
  innings: Array<{ totalRuns: number; totalWickets: number; totalOvers: number }>;
}

export default function MatchesPage() {
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [formatFilter, setFormatFilter] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ limit: "30" });
    if (statusFilter) params.set("status", statusFilter);
    if (formatFilter) params.set("format", formatFilter);
    apiFetch<{ matches: MatchItem[] }>(`/api/matches?${params.toString()}`)
      .then((res) => setMatches(res.matches))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [statusFilter, formatFilter]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Match Centre</h1>
            <p className="text-sm text-slate-400">Live simulations and verified Cricsheet historical matches</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {["", "LIVE", "COMPLETED", "UPCOMING"].map((s) => (
              <button
                key={s || "ALL"}
                onClick={() => setStatusFilter(s)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  statusFilter === s ? "bg-emerald-600 text-white" : "border border-slate-700 text-slate-300"
                }`}
              >
                {s || "All Statuses"}
              </button>
            ))}
            {["", "T20", "ODI", "TEST"].map((f) => (
              <button
                key={f || "ALL_FMT"}
                onClick={() => setFormatFilter(f)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  formatFilter === f ? "bg-sky-600 text-white" : "border border-slate-700 text-slate-300"
                }`}
              >
                {f || "All Formats"}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-40 rounded-2xl animate-pulse bg-slate-800/60" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {matches.map((m) => (
              <Link
                key={m.id}
                href={`/matches/${m.id}`}
                className="rounded-2xl border p-5 transition hover:border-emerald-500/60"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-400">{m.competition.shortName} • {m.format}</span>
                  <span className={`rounded-full px-2 py-0.5 font-bold ${m.status === "LIVE" ? "bg-rose-500/20 text-rose-400" : "bg-slate-800 text-slate-300"}`}>
                    {m.status}
                  </span>
                </div>
                <h2 className="mt-3 text-lg font-bold">{m.teamA.shortName} vs {m.teamB.shortName}</h2>
                <div className="mt-2 space-y-1 text-sm text-slate-300">
                  {m.innings.map((inn, idx) => (
                    <p key={idx}>Inn {idx + 1}: {inn.totalRuns}/{inn.totalWickets} ({inn.totalOvers} ov)</p>
                  ))}
                </div>
                {m.outcomeText && <p className="mt-2 text-xs text-emerald-400">{m.outcomeText}</p>}
              </Link>
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
