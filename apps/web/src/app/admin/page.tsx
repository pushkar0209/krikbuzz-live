"use client";

import { useEffect, useState } from "react";
import { Shield, Play, Pause, RotateCcw, StepForward } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/components/Providers";
import { apiFetch } from "@/lib/api";

interface AdminOverview {
  counts: {
    users: number;
    matches: number;
    deliveries: number;
    predictions: number;
    chatMessages: number;
    aiInteractions: number;
    openReports: number;
  };
  health: {
    redis: string;
    websocket: { totalConnections: number; rooms: Record<string, number> };
    ai: { geminiConfigured: boolean; groqConfigured: boolean };
  };
  simulatorState: { isRunning: boolean; isPaused: boolean; sequenceNo: number; currentInnings: number; currentOver: number } | null;
}

export default function AdminPage() {
  const { user, accessToken } = useAuth();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = () => {
    if (!accessToken) return;
    apiFetch<AdminOverview>("/api/admin/overview", { token: accessToken })
      .then(setOverview)
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [accessToken]);

  const simAction = async (action: "step" | "pause" | "resume" | "reset") => {
    if (!accessToken) return;
    await apiFetch("/api/matches/demo/simulate", {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ action }),
    });
    setMsg(`Simulator action "${action}" executed.`);
    load();
  };

  if (!user || user.role !== "ADMIN") {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-8 text-center">
          <div className="space-y-2">
            <Shield className="w-10 h-10 text-rose-400 mx-auto" />
            <h1 className="text-xl font-bold">Admin Authorization Required</h1>
            <p className="text-sm text-slate-400">Please log in with an ADMIN account to access the control plane.</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        <h1 className="text-3xl font-bold">Admin Control Plane</h1>

        <div className="rounded-2xl border p-5 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
          <h2 className="text-lg font-bold">Demo Simulator Controls</h2>
          <div className="flex flex-wrap gap-3">
            <button onClick={() => simAction("step")} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
              <StepForward className="w-4 h-4" /> Step 1 Ball
            </button>
            <button onClick={() => simAction("pause")} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold">
              <Pause className="w-4 h-4" /> Pause
            </button>
            <button onClick={() => simAction("resume")} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold">
              <Play className="w-4 h-4" /> Resume
            </button>
            <button onClick={() => simAction("reset")} className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600/80 px-4 py-2 text-sm font-semibold text-white">
              <RotateCcw className="w-4 h-4" /> Reset Demo
            </button>
          </div>
          {msg && <p className="text-xs text-emerald-400">{msg}</p>}
          {overview?.simulatorState && (
            <p className="text-xs text-slate-400">
              Seq: {overview.simulatorState.sequenceNo} • Innings {overview.simulatorState.currentInnings} • Over {overview.simulatorState.currentOver} • {overview.simulatorState.isPaused ? "PAUSED" : "RUNNING"}
            </p>
          )}
        </div>

        {overview && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(overview.counts).map(([k, v]) => (
              <div key={k} className="rounded-2xl border p-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
                <p className="text-xs uppercase text-slate-400">{k}</p>
                <p className="mt-1 text-2xl font-bold text-emerald-400">{v.toLocaleString()}</p>
              </div>
            ))}
            <div className="rounded-2xl border p-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
              <p className="text-xs uppercase text-slate-400">System Health</p>
              <p className="mt-1 text-sm">Redis: <span className="text-sky-400">{overview.health.redis}</span></p>
              <p className="text-sm">WS Clients: <span className="text-emerald-400">{overview.health.websocket.totalConnections}</span></p>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
