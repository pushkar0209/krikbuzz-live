"use client";

import { useState } from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MatchCentreView } from "@/components/MatchCentreView";

export const dynamic = "force-dynamic";

export default function LiveMatchPage() {
  const [selectedMatchId, setSelectedMatchId] = useState<"demo" | "demo-2">("demo");

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 mr-2">
            Live Matches:
          </span>
          <button
            onClick={() => setSelectedMatchId("demo")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedMatchId === "demo"
                ? "bg-emerald-600 text-white"
                : "border border-slate-700 text-slate-300 hover:bg-slate-800"
            }`}
          >
            Match 1: Demo Live (T20)
          </button>
          <button
            onClick={() => setSelectedMatchId("demo-2")}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedMatchId === "demo-2"
                ? "bg-emerald-600 text-white"
                : "border border-slate-700 text-slate-300 hover:bg-slate-800"
            }`}
          >
            Match 2: Showcase Live (T20)
          </button>
        </div>
        <MatchCentreView key={selectedMatchId} matchId={selectedMatchId} initialTab="overview" />
      </main>
      <Footer />
    </div>
  );
}
