import Link from "next/link";
import { Target, Trophy, Flame } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

export default function ArenaPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 space-y-8">
        <div>
          <h1 className="text-3xl font-bold">Prediction Arena</h1>
          <p className="text-sm text-slate-400">Free-to-play cricket skill predictions. Zero real-money wagering.</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          <div className="rounded-2xl border p-6 space-y-3" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <Target className="w-7 h-7 text-emerald-400" />
            <h2 className="text-xl font-bold">Over-by-Over Challenge</h2>
            <p className="text-sm text-slate-400">Predict 0-5, 6-10, or 11+ runs before each over begins. Earn 10 pts for exact, 3 pts for adjacent.</p>
            <Link href="/matches/demo/predictions" className="inline-block rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">
              Play Live Demo Match
            </Link>
          </div>
          <div className="rounded-2xl border p-6 space-y-3" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <Trophy className="w-7 h-7 text-amber-400" />
            <h2 className="text-xl font-bold">Global Standings</h2>
            <p className="text-sm text-slate-400">Track your accuracy, total points, and climb the Krikbuzz Live fan rankings.</p>
            <Link href="/leaderboard" className="inline-block rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold">
              View Leaderboard
            </Link>
          </div>
          <div className="rounded-2xl border p-6 space-y-3" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <Flame className="w-7 h-7 text-sky-400" />
            <h2 className="text-xl font-bold">Live Fan Room</h2>
            <p className="text-sm text-slate-400">Debate every delivery in the moderated realtime match chat room.</p>
            <Link href="/matches/demo/chat" className="inline-block rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold">
              Join Match Chat
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
