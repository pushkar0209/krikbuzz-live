"use client";

import { useState } from "react";
import { Radio } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MatchCentreView } from "@/components/MatchCentreView";
import { Button } from "@/components/ui/Primitives";

export const dynamic = "force-dynamic";

export default function LiveMatchPage() {
  const [selectedMatchId, setSelectedMatchId] = useState<"demo" | "demo-2">("demo");

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-rose-400 mr-2">
            <Radio className="h-3.5 w-3.5 animate-pulse" /> Live Channels:
          </span>
          <Button
            size="sm"
            variant={selectedMatchId === "demo" ? "primary" : "outline"}
            onClick={() => setSelectedMatchId("demo")}
          >
            Match 1: Demo Live (T20)
          </Button>
          <Button
            size="sm"
            variant={selectedMatchId === "demo-2" ? "primary" : "outline"}
            onClick={() => setSelectedMatchId("demo-2")}
          >
            Match 2: Showcase Live (T20)
          </Button>
        </div>
        <MatchCentreView key={selectedMatchId} matchId={selectedMatchId} initialTab="overview" />
      </main>
      <Footer />
    </div>
  );
}
