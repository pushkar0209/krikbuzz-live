"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";
import { Badge, Card, EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";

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
  const query = useQuery({
    queryKey: ["competitions"],
    queryFn: () => apiFetch<{ competitions: Comp[] }>("/api/competitions"),
  });

  const competitions = query.data?.competitions ?? [];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-elevated)] text-[var(--accent)]">
            <Trophy className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">Tournaments &amp; Competitions</h1>
            <p className="text-sm text-[var(--text-muted)]">
              Verified Cricsheet leagues and international series
            </p>
          </div>
        </div>

        {query.isError ? (
          <ErrorState message="Failed to load competitions." onRetry={() => query.refetch()} />
        ) : query.isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-32" />)}
          </div>
        ) : competitions.length === 0 ? (
          <EmptyState title="No competitions found" description="Dataset competitions will appear here." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {competitions.map((c) => (
              <Link key={c.id} href={`/competitions/${c.key}`} className="group block">
                <Card className="p-5 h-full transition-all group-hover:border-[var(--accent)]/60">
                  <div className="flex items-center justify-between">
                    <Badge variant="success">{c.shortName}</Badge>
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      {c.format} • {c.gender}
                    </span>
                  </div>
                  <h2 className="mt-3 text-lg font-bold text-[var(--text)]">{c.name}</h2>
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    {c._count.matches} verified matches • {c._count.seasons} seasons
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
