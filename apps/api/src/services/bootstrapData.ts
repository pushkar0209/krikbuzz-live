import AdmZip from "adm-zip";
import crypto from "node:crypto";
import path from "node:path";
import { prisma } from "@krikbuzz/db";
import {
  CRICSHEET_ATTRIBUTION,
  CRICSHEET_COMPETITIONS,
  type CricsheetRawMatch,
} from "@krikbuzz/shared";
import { logger } from "../config/logger.js";
import { ensureDemoMatchExists } from "./demoSimulator.js";

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function makeShortName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words.map((w) => w[0]).join("").slice(0, 4).toUpperCase();
}

function oversDecimal(legalBalls: number, ballsPerOver = 6): number {
  return Number(`${Math.floor(legalBalls / ballsPerOver)}.${legalBalls % ballsPerOver}`);
}

async function importSingleCricsheetMatch(
  raw: CricsheetRawMatch,
  sourceMatchId: string,
  competitionId: string,
  format: "T20" | "ODI" | "TEST",
  gender: string
): Promise<boolean> {
  const existing = await prisma.match.findUnique({ where: { sourceMatchId } });
  if (existing) return false;

  if (!raw?.info?.teams || raw.info.teams.length < 2 || !raw.innings?.length) {
    return false;
  }

  const [teamAName, teamBName] = raw.info.teams;
  const teamType = raw.info.team_type || "club";

  const ensureTeam = async (name: string) => {
    const slug = slugify(name) || `team-${crypto.randomUUID().slice(0, 6)}`;
    return prisma.team.upsert({
      where: { name },
      update: {},
      create: { name, shortName: makeShortName(name), slug, teamType },
    });
  };

  const [teamA, teamB] = await Promise.all([ensureTeam(teamAName), ensureTeam(teamBName)]);

  let venueId: string | null = null;
  if (raw.info.venue) {
    const city = raw.info.city?.trim() || "";
    const venue = await prisma.venue.upsert({
      where: { name_city: { name: raw.info.venue.trim(), city } },
      update: {},
      create: { name: raw.info.venue.trim(), city: city || null },
    });
    venueId = venue.id;
  }

  const peopleRegistry = raw.info.registry?.people ?? {};
  const playerMap = new Map<string, string>();

  const ensurePlayer = async (name: string) => {
    if (playerMap.has(name)) return playerMap.get(name)!;
    const csId = peopleRegistry[name];
    if (csId) {
      const found = await prisma.player.findUnique({ where: { cricsheetId: csId } });
      if (found) {
        playerMap.set(name, found.id);
        return found.id;
      }
    }
    const base = slugify(name) || "player";
    const slug = csId
      ? `${base}-${csId.slice(0, 6)}`
      : `${base}-${crypto.createHash("md5").update(name).digest("hex").slice(0, 6)}`;
    const p = await prisma.player.upsert({
      where: { slug },
      update: csId ? { cricsheetId: csId } : {},
      create: { name, slug, cricsheetId: csId ?? null },
    });
    playerMap.set(name, p.id);
    return p.id;
  };

  for (const [, plist] of Object.entries(raw.info.players ?? {})) {
    for (const pName of plist) {
      await ensurePlayer(pName);
    }
  }

  let winnerTeamId: string | null = null;
  let outcomeText = "Match completed";
  if (raw.info.outcome?.winner) {
    winnerTeamId = raw.info.outcome.winner === teamA.name ? teamA.id : teamB.id;
    if (raw.info.outcome.by?.runs) {
      outcomeText = `${raw.info.outcome.winner} won by ${raw.info.outcome.by.runs} runs`;
    } else if (raw.info.outcome.by?.wickets) {
      outcomeText = `${raw.info.outcome.winner} won by ${raw.info.outcome.by.wickets} wickets`;
    } else {
      outcomeText = `${raw.info.outcome.winner} won`;
    }
  } else if (raw.info.outcome?.result) {
    outcomeText = raw.info.outcome.result;
  }

  const provenance = await prisma.dataProvenance.upsert({
    where: { sourceName_sourceIdentifier: { sourceName: "cricsheet", sourceIdentifier: sourceMatchId } },
    update: {},
    create: {
      sourceName: "cricsheet",
      sourceIdentifier: sourceMatchId,
      dataVersion: raw.meta?.data_version ?? "1.0.0",
      licenseName: CRICSHEET_ATTRIBUTION.licenseName,
      licenseUrl: CRICSHEET_ATTRIBUTION.licenseUrl,
      attributionText: CRICSHEET_ATTRIBUTION.attributionText,
    },
  });

  const startDate = raw.info.dates?.[0] ? new Date(raw.info.dates[0]) : new Date();
  const ballsPerOver = raw.info.balls_per_over ?? 6;

  const match = await prisma.match.create({
    data: {
      sourceMatchId,
      provenanceId: provenance.id,
      competitionId,
      venueId,
      teamAId: teamA.id,
      teamBId: teamB.id,
      winnerTeamId,
      format,
      gender,
      status: raw.info.outcome?.result === "no result" ? "NO_RESULT" : "COMPLETED",
      startDate,
      oversLimit: raw.info.overs ?? (format === "T20" ? 20 : format === "ODI" ? 50 : null),
      ballsPerOver,
      outcomeText,
      outcomeResult: raw.info.outcome?.result ?? null,
      outcomeByRuns: raw.info.outcome?.by?.runs ?? null,
      outcomeByWickets: raw.info.outcome?.by?.wickets ?? null,
      playerOfMatchName: raw.info.player_of_match?.[0] ?? null,
      isComplete: true,
      isDemo: false,
    },
  });

  let matchSeq = 0;

  for (let iIdx = 0; iIdx < raw.innings.length; iIdx++) {
    const inn = raw.innings[iIdx];
    const battingTeam = inn.team === teamA.name ? teamA : teamB;
    const bowlingTeam = battingTeam.id === teamA.id ? teamB : teamA;

    let totalRuns = 0;
    let totalWickets = 0;
    let legalBalls = 0;
    let wides = 0;
    let noballs = 0;
    let byes = 0;
    let legbyes = 0;
    let penalty = 0;

    const batStats = new Map<string, { order: number; runs: number; balls: number; fours: number; sixes: number; isNotOut: boolean; dismissalText: string | null }>();
    const bowlStats = new Map<string, { order: number; balls: number; runs: number; wickets: number; wides: number; noballs: number }>();

    const deliveriesToCreate: Array<{
      matchId: string;
      inningsId: string;
      overNumber: number;
      ballInOver: number;
      sequenceNo: number;
      matchSeq: number;
      batterId: string;
      bowlerId: string;
      nonStrikerId: string;
      batterRuns: number;
      extrasRuns: number;
      totalRuns: number;
      wides: number;
      noballs: number;
      byes: number;
      legbyes: number;
      penalty: number;
      isFour: boolean;
      isSix: boolean;
      isDot: boolean;
      isWicket: boolean;
    }> = [];

    const createdInnings = await prisma.innings.create({
      data: {
        matchId: match.id,
        inningsNumber: iIdx + 1,
        battingTeamId: battingTeam.id,
        targetRuns: inn.target?.runs ?? null,
        isSuperOver: Boolean(inn.super_over),
      },
    });

    let innSeq = 0;
    for (const over of inn.overs ?? []) {
      for (let dIdx = 0; dIdx < over.deliveries.length; dIdx++) {
        const d = over.deliveries[dIdx];
        innSeq += 1;
        matchSeq += 1;

        const batterId = await ensurePlayer(d.batter);
        const bowlerId = await ensurePlayer(d.bowler);
        const nonStrikerId = await ensurePlayer(d.non_striker);

        const w = d.extras?.wides ?? 0;
        const nb = d.extras?.noballs ?? 0;
        const b = d.extras?.byes ?? 0;
        const lb = d.extras?.legbyes ?? 0;
        const pen = d.extras?.penalty ?? 0;
        const isLegal = w === 0 && nb === 0;
        const hasWicket = Boolean(d.wickets && d.wickets.length > 0);

        totalRuns += d.runs.total;
        wides += w;
        noballs += nb;
        byes += b;
        legbyes += lb;
        penalty += pen;
        if (isLegal) legalBalls += 1;
        if (hasWicket) totalWickets += d.wickets!.length;

        const batEntry = batStats.get(batterId) ?? {
          order: batStats.size + 1,
          runs: 0,
          balls: 0,
          fours: 0,
          sixes: 0,
          isNotOut: true,
          dismissalText: null,
        };
        batEntry.runs += d.runs.batter;
        if (w === 0) batEntry.balls += 1;
        if (d.runs.batter === 4) batEntry.fours += 1;
        if (d.runs.batter === 6) batEntry.sixes += 1;
        batStats.set(batterId, batEntry);

        const bowlEntry = bowlStats.get(bowlerId) ?? {
          order: bowlStats.size + 1,
          balls: 0,
          runs: 0,
          wickets: 0,
          wides: 0,
          noballs: 0,
        };
        if (isLegal) bowlEntry.balls += 1;
        bowlEntry.runs += d.runs.batter + w + nb;
        bowlEntry.wides += w;
        bowlEntry.noballs += nb;
        if (hasWicket) {
          for (const wk of d.wickets!) {
            const outId = await ensurePlayer(wk.player_out);
            const outBat = batStats.get(outId);
            if (outBat) {
              outBat.isNotOut = false;
              outBat.dismissalText = `${wk.kind} b ${d.bowler}`;
            }
            if (wk.kind !== "run out" && wk.kind !== "retired hurt") {
              bowlEntry.wickets += 1;
            }
          }
        }
        bowlStats.set(bowlerId, bowlEntry);

        deliveriesToCreate.push({
          matchId: match.id,
          inningsId: createdInnings.id,
          overNumber: over.over,
          ballInOver: dIdx + 1,
          sequenceNo: innSeq,
          matchSeq,
          batterId,
          bowlerId,
          nonStrikerId,
          batterRuns: d.runs.batter,
          extrasRuns: d.runs.extras,
          totalRuns: d.runs.total,
          wides: w,
          noballs: nb,
          byes: b,
          legbyes: lb,
          penalty: pen,
          isFour: d.runs.batter === 4,
          isSix: d.runs.batter === 6,
          isDot: d.runs.total === 0,
          isWicket: hasWicket,
        });
      }
    }

    if (deliveriesToCreate.length > 0) {
      await prisma.delivery.createMany({ data: deliveriesToCreate, skipDuplicates: true });
    }

    await prisma.innings.update({
      where: { id: createdInnings.id },
      data: {
        totalRuns,
        totalWickets,
        totalOvers: oversDecimal(legalBalls, ballsPerOver),
        extrasTotal: wides + noballs + byes + legbyes + penalty,
        wides,
        noballs,
        byes,
        legbyes,
        penalty,
      },
    });

    const batCards = Array.from(batStats.entries()).map(([playerId, s]) => ({
      matchId: match.id,
      inningsId: createdInnings.id,
      teamId: battingTeam.id,
      playerId,
      battingOrder: s.order,
      runs: s.runs,
      balls: s.balls,
      fours: s.fours,
      sixes: s.sixes,
      strikeRate: s.balls > 0 ? Number(((s.runs * 100) / s.balls).toFixed(2)) : 0,
      isNotOut: s.isNotOut,
      dismissalText: s.dismissalText,
    }));
    if (batCards.length > 0) {
      await prisma.battingScorecard.createMany({ data: batCards, skipDuplicates: true });
    }

    const bowlCards = Array.from(bowlStats.entries()).map(([playerId, s]) => ({
      matchId: match.id,
      inningsId: createdInnings.id,
      teamId: bowlingTeam.id,
      playerId,
      bowlingOrder: s.order,
      ballsBowled: s.balls,
      overs: oversDecimal(s.balls, ballsPerOver),
      runsConceded: s.runs,
      wickets: s.wickets,
      wides: s.wides,
      noballs: s.noballs,
      economy: s.balls > 0 ? Number(((s.runs * ballsPerOver) / s.balls).toFixed(2)) : 0,
    }));
    if (bowlCards.length > 0) {
      await prisma.bowlingScorecard.createMany({ data: bowlCards, skipDuplicates: true });
    }
  }

  return true;
}

async function rebuildAggregatedStats(): Promise<void> {
  const battingRows = await prisma.battingScorecard.findMany({
    include: { match: { select: { format: true } } },
  });
  const bowlingRows = await prisma.bowlingScorecard.findMany({
    include: { match: { select: { format: true } } },
  });

  const playerAgg = new Map<
    string,
    {
      playerId: string;
      format: "T20" | "ODI" | "TEST" | "T10" | "THE_HUNDRED" | "OTHER";
      matches: Set<string>;
      inningsBatted: number;
      runs: number;
      ballsFaced: number;
      notOuts: number;
      highestScore: number;
      fours: number;
      sixes: number;
      inningsBowled: number;
      ballsBowled: number;
      runsConceded: number;
      wickets: number;
    }
  >();

  for (const b of battingRows) {
    const key = `${b.playerId}:${b.match.format}`;
    const cur = playerAgg.get(key) ?? {
      playerId: b.playerId,
      format: b.match.format,
      matches: new Set<string>(),
      inningsBatted: 0,
      runs: 0,
      ballsFaced: 0,
      notOuts: 0,
      highestScore: 0,
      fours: 0,
      sixes: 0,
      inningsBowled: 0,
      ballsBowled: 0,
      runsConceded: 0,
      wickets: 0,
    };
    cur.matches.add(b.matchId);
    cur.inningsBatted += 1;
    cur.runs += b.runs;
    cur.ballsFaced += b.balls;
    if (b.isNotOut) cur.notOuts += 1;
    if (b.runs > cur.highestScore) cur.highestScore = b.runs;
    cur.fours += b.fours;
    cur.sixes += b.sixes;
    playerAgg.set(key, cur);
  }

  for (const bw of bowlingRows) {
    const key = `${bw.playerId}:${bw.match.format}`;
    const cur = playerAgg.get(key) ?? {
      playerId: bw.playerId,
      format: bw.match.format,
      matches: new Set<string>(),
      inningsBatted: 0,
      runs: 0,
      ballsFaced: 0,
      notOuts: 0,
      highestScore: 0,
      fours: 0,
      sixes: 0,
      inningsBowled: 0,
      ballsBowled: 0,
      runsConceded: 0,
      wickets: 0,
    };
    cur.matches.add(bw.matchId);
    cur.inningsBowled += 1;
    cur.ballsBowled += bw.ballsBowled;
    cur.runsConceded += bw.runsConceded;
    cur.wickets += bw.wickets;
    playerAgg.set(key, cur);
  }

  for (const s of playerAgg.values()) {
    const dismissals = Math.max(0, s.inningsBatted - s.notOuts);
    await prisma.playerStat.upsert({
      where: { playerId_format: { playerId: s.playerId, format: s.format } },
      update: {
        matches: s.matches.size,
        inningsBatted: s.inningsBatted,
        runs: s.runs,
        ballsFaced: s.ballsFaced,
        notOuts: s.notOuts,
        highestScore: s.highestScore,
        battingAverage: dismissals > 0 ? Number((s.runs / dismissals).toFixed(2)) : null,
        strikeRate: s.ballsFaced > 0 ? Number(((s.runs * 100) / s.ballsFaced).toFixed(2)) : null,
        fours: s.fours,
        sixes: s.sixes,
        inningsBowled: s.inningsBowled,
        ballsBowled: s.ballsBowled,
        oversBowled: oversDecimal(s.ballsBowled, 6),
        runsConceded: s.runsConceded,
        wickets: s.wickets,
        economyRate: s.ballsBowled > 0 ? Number(((s.runsConceded * 6) / s.ballsBowled).toFixed(2)) : null,
      },
      create: {
        playerId: s.playerId,
        format: s.format,
        matches: s.matches.size,
        inningsBatted: s.inningsBatted,
        runs: s.runs,
        ballsFaced: s.ballsFaced,
        notOuts: s.notOuts,
        highestScore: s.highestScore,
        battingAverage: dismissals > 0 ? Number((s.runs / dismissals).toFixed(2)) : null,
        strikeRate: s.ballsFaced > 0 ? Number(((s.runs * 100) / s.ballsFaced).toFixed(2)) : null,
        fours: s.fours,
        sixes: s.sixes,
        inningsBowled: s.inningsBowled,
        ballsBowled: s.ballsBowled,
        oversBowled: oversDecimal(s.ballsBowled, 6),
        runsConceded: s.runsConceded,
        wickets: s.wickets,
        economyRate: s.ballsBowled > 0 ? Number(((s.runsConceded * 6) / s.ballsBowled).toFixed(2)) : null,
      },
    });
  }
}

async function seedUpcomingFixtures(): Promise<void> {
  const teams = await prisma.team.findMany({ take: 10, orderBy: { name: "asc" } });
  const comp = await prisma.competition.findFirst({ where: { key: "ipl" } });
  const venue = await prisma.venue.findFirst();
  if (teams.length < 4 || !comp) return;

  const pairs = [
    [0, 1, 1],
    [2, 3, 2],
    [0, 2, 3],
    [1, 3, 4],
  ];

  for (const [aIdx, bIdx, daysAhead] of pairs) {
    const teamA = teams[aIdx % teams.length];
    const teamB = teams[bIdx % teams.length];
    if (teamA.id === teamB.id) continue;
    const sourceMatchId = `upcoming-fixture-${aIdx}-${bIdx}`;
    await prisma.match.upsert({
      where: { sourceMatchId },
      update: {},
      create: {
        sourceMatchId,
        competitionId: comp.id,
        venueId: venue?.id ?? null,
        teamAId: teamA.id,
        teamBId: teamB.id,
        format: comp.format,
        status: "UPCOMING",
        startDate: new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000),
        oversLimit: 20,
        isComplete: false,
        isDemo: false,
      },
    });
  }
}

export async function bootstrapProductionDataIfEmpty(): Promise<void> {
  try {
    // Always ensure a second live demo match exists too
    await ensureDemoMatchExists("demo-2", "Krikbuzz Showcase Clash #2");

    const completedCount = await prisma.match.count({ where: { status: "COMPLETED", isDemo: false } });
    if (completedCount >= 10) {
      logger.info({ completedCount }, "Production dataset already populated");
      return;
    }

    logger.info("Bootstrapping verified Cricsheet matches into production database...");
    let importedTotal = 0;

    for (const cfg of CRICSHEET_COMPETITIONS) {
      const comp = await prisma.competition.upsert({
        where: { key: cfg.key },
        update: { name: cfg.name, shortName: cfg.shortName, format: cfg.format, gender: cfg.gender },
        create: { key: cfg.key, name: cfg.name, shortName: cfg.shortName, format: cfg.format, gender: cfg.gender },
      });

      try {
        const res = await fetch(cfg.zipUrl);
        if (!res.ok) continue;
        const buf = Buffer.from(await res.arrayBuffer());
        const zip = new AdmZip(buf);
        const jsonEntries = zip
          .getEntries()
          .filter((e) => !e.isDirectory && e.entryName.endsWith(".json"))
          .slice(-4); // Import 4 latest matches per competition (~36 real matches)

        for (const entry of jsonEntries) {
          try {
            const raw = JSON.parse(entry.getData().toString("utf8")) as CricsheetRawMatch;
            const sourceMatchId = `${cfg.key}:${path.basename(entry.entryName, ".json")}`;
            const format = cfg.format === "ODI" ? "ODI" : cfg.format === "TEST" ? "TEST" : "T20";
            const ok = await importSingleCricsheetMatch(raw, sourceMatchId, comp.id, format, cfg.gender);
            if (ok) importedTotal += 1;
          } catch {
            // skip malformed entry
          }
        }
      } catch (err) {
        logger.warn({ err, competition: cfg.key }, "Failed to fetch Cricsheet zip");
      }
    }

    await rebuildAggregatedStats();
    await seedUpcomingFixtures();
    logger.info({ importedTotal }, "Completed production Cricsheet bootstrap");
  } catch (err) {
    logger.error({ err }, "Production data bootstrap error");
  }
}
