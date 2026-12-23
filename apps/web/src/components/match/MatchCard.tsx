"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { format } from "date-fns";
import { ArrowUpRight, MapPin } from "lucide-react";
import { Badge, Card, LiveIndicator, TeamCrest } from "@/components/ui/Primitives";

export interface MatchCardData {
  id: string;
  format: string;
  status: string;
  startDate: string;
  outcomeText?: string | null;
  stage?: string | null;
  competition: { key?: string; name: string; shortName: string };
  venue?: { name: string; city?: string | null } | null;
  teamA: { id?: string; name: string; shortName: string };
  teamB: { id?: string; name: string; shortName: string };
  innings?: Array<{
    inningsNumber?: number;
    battingTeamId?: string;
    totalRuns: number;
    totalWickets: number;
    totalOvers: number;
  }>;
}

export function MatchCard({ match }: { match: MatchCardData }) {
  const isLive = match.status === "LIVE";
  const isUpcoming = match.status === "UPCOMING";
  const innA = match.innings?.find((i) => i.battingTeamId === match.teamA.id) ?? match.innings?.[0];
  const innB = match.innings?.find((i) => i.battingTeamId === match.teamB.id) ?? match.innings?.[1];

  return (
    <motion.div
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: "spring", stiffness: 420, damping: 28 }}
      className="h-full"
    >
      <Link href={`/matches/${match.id}`} className="group block h-full">
        <Card
          glow={isLive}
          className="flex h-full flex-col justify-between p-4 sm:p-5 transition-all hover:border-[var(--accent)]/60 hover:bg-[var(--surface-elevated)]/80"
        >
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Badge variant="default" className="truncate max-w-[140px]">
                {match.competition.shortName}
              </Badge>
              <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                {match.format}
              </span>
            </div>
            {isLive ? (
              <LiveIndicator label="LIVE" />
            ) : isUpcoming ? (
              <Badge variant="info">UPCOMING</Badge>
            ) : (
              <Badge variant="default">{match.status}</Badge>
            )}
          </div>

          <div className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamCrest shortName={match.teamA.shortName} size="sm" />
                <span className="truncate text-sm font-bold text-[var(--text)]">
                  {match.teamA.name}
                </span>
              </div>
              <span className="shrink-0 text-sm font-extrabold tabular-nums text-[var(--text)]">
                {innA ? (
                  <>
                    {innA.totalRuns}/{innA.totalWickets}
                    <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">
                      ({innA.totalOvers})
                    </span>
                  </>
                ) : (
                  <span className="text-xs font-normal text-[var(--text-muted)]">—</span>
                )}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamCrest shortName={match.teamB.shortName} size="sm" />
                <span className="truncate text-sm font-bold text-[var(--text)]">
                  {match.teamB.name}
                </span>
              </div>
              <span className="shrink-0 text-sm font-extrabold tabular-nums text-[var(--text)]">
                {innB ? (
                  <>
                    {innB.totalRuns}/{innB.totalWickets}
                    <span className="ml-1 text-xs font-normal text-[var(--text-muted)]">
                      ({innB.totalOvers})
                    </span>
                  </>
                ) : (
                  <span className="text-xs font-normal text-[var(--text-muted)]">—</span>
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3 text-xs">
          <div className="min-w-0 truncate">
            {match.outcomeText ? (
              <span className="font-semibold text-[var(--accent-emerald)]">
                {match.outcomeText}
              </span>
            ) : isLive ? (
              <span className="font-semibold text-[var(--accent)]">
                Ball-by-ball live stream
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                <MapPin className="h-3 w-3 shrink-0" />
                {match.venue?.city || match.venue?.name || format(new Date(match.startDate), "MMM d, yyyy")}
              </span>
            )}
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)]" />
        </div>
      </Card>
      </Link>
    </motion.div>
  );
}
