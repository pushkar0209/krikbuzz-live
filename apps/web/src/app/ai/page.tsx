"use client";

import { useEffect, useState } from "react";
import { Sparkles, BookOpen, GitCompare } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/Providers";

interface PlayerOption {
  id: string;
  name: string;
}

export default function AIStudioPage() {
  const { accessToken } = useAuth();
  const [question, setQuestion] = useState("Who is the top scorer?");
  const [askRes, setAskRes] = useState<string | null>(null);

  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [playerAId, setPlayerAId] = useState("");
  const [playerBId, setPlayerBId] = useState("");
  const [compareRes, setCompareRes] = useState<string | null>(null);

  const [ruleTopic, setRuleTopic] = useState("LBW");
  const [ruleRes, setRuleRes] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ players: PlayerOption[] }>("/api/players?limit=40")
      .then((res) => {
        setPlayers(res.players);
        if (res.players.length >= 2) {
          setPlayerAId(res.players[0].id);
          setPlayerBId(res.players[1].id);
        }
      })
      .catch(() => {});
  }, []);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ answer: string }>("/api/matches/demo/ask", {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ question }),
    });
    setAskRes(res.answer);
  };

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playerAId || !playerBId) return;
    const res = await apiFetch<{ analysis: string }>("/api/ai/compare-players", {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ playerAId, playerBId, format: "T20" }),
    });
    setCompareRes(res.analysis);
  };

  const handleTutor = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiFetch<{ explanation: string }>("/api/ai/rules-tutor", {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ topic: ruleTopic }),
    });
    setRuleRes(res.explanation);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 space-y-8">
        <div>
          <h1 className="text-3xl font-bold">Krikbuzz AI Studio</h1>
          <p className="text-sm text-slate-400">Database-grounded cricket intelligence powered by Gemini with automatic fallback</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-2xl border p-6 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <div className="flex items-center gap-2"><Sparkles className="w-5 h-5 text-sky-400" /><h2 className="text-lg font-bold">Ask the Live Match</h2></div>
            <form onSubmit={handleAsk} className="space-y-3">
              <input value={question} onChange={(e) => setQuestion(e.target.value)} className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm" style={{ borderColor: "var(--border)" }} />
              <button type="submit" className="w-full rounded-lg bg-sky-600 py-2 text-sm font-semibold text-white">Ask Demo Match</button>
            </form>
            {askRes && <p className="text-sm text-slate-200 rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>{askRes}</p>}
          </div>

          <div className="rounded-2xl border p-6 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <div className="flex items-center gap-2"><GitCompare className="w-5 h-5 text-emerald-400" /><h2 className="text-lg font-bold">Player Comparison</h2></div>
            <form onSubmit={handleCompare} className="space-y-3">
              <select value={playerAId} onChange={(e) => setPlayerAId(e.target.value)} className="w-full rounded-lg border bg-slate-900 px-3 py-2 text-sm" style={{ borderColor: "var(--border)" }}>
                {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <select value={playerBId} onChange={(e) => setPlayerBId(e.target.value)} className="w-full rounded-lg border bg-slate-900 px-3 py-2 text-sm" style={{ borderColor: "var(--border)" }}>
                {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <button type="submit" className="w-full rounded-lg bg-emerald-600 py-2 text-sm font-semibold text-white">Compare (T20)</button>
            </form>
            {compareRes && <p className="text-sm text-slate-200 rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>{compareRes}</p>}
          </div>

          <div className="rounded-2xl border p-6 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <div className="flex items-center gap-2"><BookOpen className="w-5 h-5 text-amber-400" /><h2 className="text-lg font-bold">Cricket Rules Tutor</h2></div>
            <form onSubmit={handleTutor} className="space-y-3">
              <input value={ruleTopic} onChange={(e) => setRuleTopic(e.target.value)} placeholder="LBW, Powerplay, DLS..." className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm" style={{ borderColor: "var(--border)" }} />
              <button type="submit" className="w-full rounded-lg bg-amber-600 py-2 text-sm font-semibold text-white">Explain Rule</button>
            </form>
            {ruleRes && <p className="text-sm text-slate-200 rounded-xl border p-3" style={{ borderColor: "var(--border)" }}>{ruleRes}</p>}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
