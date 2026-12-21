"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";

interface Comp {
  id: string;
  key: string;
  name: string;
  shortName: string;
  format: string;
  gender: string;
  _count: { matches: number; seasons: number };
}

export default function CompetitionsPage() {
  const [competitions, setCompetitions] = useState<Comp[]>([]);

  useEffect(() => {
    apiFetch<{ competitions: Comp[] }>("/api/competitions")
      .then((res) => setCompetitions(res.competitions))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 space-y-6">
        <h1 className="text-3xl font-bold">Tournaments & Competitions</h1>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {competitions.map((c) => (
            <Link
              key={c.id}
              href={`/competitions/${c.key}`}
              className="rounded-2xl border p-5 transition hover:border-emerald-500/60"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div className="flex items-center justify-between text-xs text-emerald-400 font-semibold">
                <span>{c.shortName}</span>
                <span>{c.format} • {c.gender}</span>
              </div>
              <h2 className="mt-2 text-lg font-bold">{c.name}</h2>
              <p className="mt-2 text-sm text-slate-400">
                {c._count.matches} verified matches • {c._count.seasons} seasons
              </p>
            </Link>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
