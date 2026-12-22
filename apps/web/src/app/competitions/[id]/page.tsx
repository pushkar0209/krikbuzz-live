"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MatchCard, type MatchCardData } from "@/components/match/MatchCard";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { apiFetch } from "@/lib/api";

export default function CompetitionDetailPage() {
  const params = useParams<{ id: string }>();
  const key = params?.id ?? "";

  const query = useQuery({
    queryKey: ["competition", key],
    enabled: Boolean(key),
    queryFn: () =>
      apiFetch<{ matches: MatchCardData[] }>(
        `/api/matches?competition=${encodeURIComponent(key)}&limit=50`
      ),
  });

  const matches = query.data?.matches ?? [];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 space-y-6">
        <h1 className="text-3xl font-extrabold tracking-tight">
          {matches[0]?.competition.name ?? key.toUpperCase()}
        </h1>
        {query.isError ? (
          <ErrorState message="Failed to load competition matches." onRetry={() => query.refetch()} />
        ) : query.isLoading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-44" />)}
          </div>
        ) : matches.length === 0 ? (
          <EmptyState title="No matches in this competition" description="Check back later for fixtures." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {matches.map((m) => (
              <MatchCard key={m.id} match={m} />
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
