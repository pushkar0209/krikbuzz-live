"use client";

import { useEffect, useState } from "react";
import { Trophy } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";

interface LeaderRow {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  points: number;
  totalPredictions: number;
  correctPredictions?: number;
  accuracy?: number;
}

export default function LeaderboardPage() {
  const [tab, setTab] = useState<"global" | "demo">("global");
  const [rows, setRows] = useState<LeaderRow[]>([]);

  useEffect(() => {
    const endpoint = tab === "global" ? "/api/leaderboard/global" : "/api/matches/demo/leaderboard";
    apiFetch<{ leaderboard: LeaderRow[] }>(endpoint)
      .then((res) => setRows(res.leaderboard))
      .catch(() => {});
  }, [tab]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-3">
            <Trophy className="w-7 h-7 text-amber-400" />
            <div>
              <h1 className="text-3xl font-bold">Fan Leaderboard</h1>
              <p className="text-sm text-slate-400">Rankings derived from verified prediction settlements</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setTab("global")}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === "global" ? "bg-emerald-600 text-white" : "border border-slate-700"}`}
            >
              Global
            </button>
            <button
              onClick={() => setTab("demo")}
              className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === "demo" ? "bg-emerald-600 text-white" : "border border-slate-700"}`}
            >
              Live Demo Match
            </button>
          </div>
        </div>

        <div className="rounded-2xl border overflow-hidden" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-slate-400" style={{ borderColor: "var(--border)" }}>
                <th className="p-4">Rank</th>
                <th className="p-4">Fan</th>
                <th className="p-4 text-right">Predictions</th>
                {tab === "demo" && <th className="p-4 text-right">Accuracy</th>}
                <th className="p-4 text-right">Points</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">No leaderboard entries yet.</td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.userId} className="border-b border-slate-800/50">
                    <td className="p-4 font-bold text-amber-400">#{r.rank}</td>
                    <td className="p-4">
                      <span className="font-semibold">{r.displayName}</span>
                      <span className="ml-2 text-xs text-slate-400">@{r.username}</span>
                    </td>
                    <td className="p-4 text-right text-slate-300">{r.totalPredictions}</td>
                    {tab === "demo" && <td className="p-4 text-right text-slate-300">{r.accuracy ?? 0}%</td>}
                    <td className="p-4 text-right font-bold text-emerald-400">{r.points}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </main>
      <Footer />
    </div>
  );
}
