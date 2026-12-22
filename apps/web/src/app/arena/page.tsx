"use client";

import Link from "next/link";
import { Target, Trophy, MessageSquare, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { Badge, Button, Card } from "@/components/ui/Primitives";

export default function ArenaPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <Badge variant="success">Free-to-Play Cricket Skill Arena</Badge>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Prediction Arena</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Call every over before the first ball is bowled. Zero real-money wagering.
            </p>
          </div>
          <Link href="/leaderboard">
            <Button variant="secondary">
              <Trophy className="h-4 w-4 text-amber-400" /> View Leaderboard
            </Button>
          </Link>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <Card className="p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Target className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-bold">Match 1: Demo Live</h2>
              <p className="text-sm text-[var(--text-muted)]">
                Predict `0-5`, `6-10`, or `11+` runs per over. Earn <strong>10 pts</strong> exact,{" "}
                <strong>3 pts</strong> adjacent.
              </p>
            </div>
            <Link href="/matches/demo/predictions">
              <Button className="w-full">Play Match 1 Predictions</Button>
            </Link>
          </Card>

          <Card className="p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                <Target className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-bold">Match 2: Showcase Live</h2>
              <p className="text-sm text-[var(--text-muted)]">
                Second continuously simulated T20 match with independent over settlement and standings.
              </p>
            </div>
            <Link href="/matches/demo-2/predictions">
              <Button variant="secondary" className="w-full">Play Match 2 Predictions</Button>
            </Link>
          </Card>

          <Card className="p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                <MessageSquare className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-bold">Live Fan Room</h2>
              <p className="text-sm text-[var(--text-muted)]">
                Debate every over in our AI-moderated realtime chat room with fellow cricket fans.
              </p>
            </div>
            <Link href="/matches/demo/chat">
              <Button variant="outline" className="w-full">Join Match Chat</Button>
            </Link>
          </Card>
        </div>

        <Card elevated className="p-5 flex items-start gap-3">
          <ShieldCheck className="h-5 w-5 shrink-0 text-[var(--accent-emerald)] mt-0.5" />
          <div className="text-xs text-[var(--text-muted)] space-y-1">
            <p className="font-bold text-[var(--text)]">Fair-Play &amp; Lock Rules</p>
            <p>
              One prediction per user per innings and over. Predictions lock automatically once an
              over starts and are settled transactionally when the over completes.
            </p>
          </div>
        </Card>
      </main>
      <Footer />
    </div>
  );
}
