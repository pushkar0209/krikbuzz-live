import { prisma } from "@krikbuzz/db";
import {
  getPredictionBucket,
  oversFromLegalBalls,
  scorePredictionBucket,
} from "@krikbuzz/cricket-engine";
import { logger } from "../config/logger.js";
import { env } from "../config/env.js";
import { publishMatchEvent } from "./eventBus.js";
import { generateBallCommentaryLine } from "./aiService.js";

const DEMO_MATCH_ID = "demo";
const DEMO_SOURCE_ID = "demo-live-001";

interface DemoRuntimeState {
  strikerIdx: number;
  nonStrikerIdx: number;
  nextBatterIdx: number;
  bowlerIdx: number;
  legalBallsInInnings: number;
  overRuns: number;
  teamAPlayerIds: string[];
  teamBPlayerIds: string[];
}

const DETERMINISTIC_OUTCOMES = [
  { batterRuns: 1, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: false },
  { batterRuns: 4, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: false },
  { batterRuns: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: false },
  { batterRuns: 6, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: false },
  { batterRuns: 0, wides: 1, noballs: 0, byes: 0, legbyes: 0, isWicket: false },
  { batterRuns: 2, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: false },
  { batterRuns: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: true, wicketKind: "caught" },
  { batterRuns: 1, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: false },
];

let simulatorTimer: NodeJS.Timeout | null = null;
let stepInProgress = false;

function pickOutcome(deterministic: boolean, seq: number) {
  if (deterministic) {
    return DETERMINISTIC_OUTCOMES[seq % DETERMINISTIC_OUTCOMES.length];
  }
  const r = Math.random();
  if (r < 0.34) return { batterRuns: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: false };
  if (r < 0.64) return { batterRuns: 1, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: false };
  if (r < 0.76) return { batterRuns: 2, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: false };
  if (r < 0.87) return { batterRuns: 4, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: false };
  if (r < 0.92) return { batterRuns: 6, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: false };
  if (r < 0.95) return { batterRuns: 0, wides: 1, noballs: 0, byes: 0, legbyes: 0, isWicket: false };
  if (r < 0.97) return { batterRuns: 1, wides: 0, noballs: 1, byes: 0, legbyes: 0, isWicket: false };
  return { batterRuns: 0, wides: 0, noballs: 0, byes: 0, legbyes: 0, isWicket: true, wicketKind: "bowled" };
}

export async function ensureDemoMatchExists(
  matchId = DEMO_MATCH_ID,
  customCompName = "Krikbuzz Live Showcase T20"
): Promise<void> {
  const existing = await prisma.match.findUnique({ where: { id: matchId } });
  if (existing) {
    const simState = await prisma.simulatorState.findUnique({ where: { matchId } });
    if (!simState) {
      const playersA = await prisma.player.findMany({ take: 11, orderBy: { name: "asc" } });
      const playersB = await prisma.player.findMany({ skip: 11, take: 11, orderBy: { name: "asc" } });
      await prisma.simulatorState.create({
        data: {
          matchId,
          isRunning: true,
          isPaused: false,
          isDeterministic: env.SIMULATOR_DETERMINISTIC === "true",
          intervalMs: env.SIMULATOR_INTERVAL_MS,
          currentInnings: 1,
          currentOver: 0,
          currentBall: 0,
          sequenceNo: 0,
          stateJson: {
            strikerIdx: 0,
            nonStrikerIdx: 1,
            nextBatterIdx: 2,
            bowlerIdx: 6,
            legalBallsInInnings: 0,
            overRuns: 0,
            teamAPlayerIds: playersA.map((p) => p.id),
            teamBPlayerIds: playersB.map((p) => p.id),
          } satisfies DemoRuntimeState as object,
        },
      });
    }
    return;
  }

  // Pick 2 real teams & competition or create fallback demo ones
  let comp = await prisma.competition.findFirst({ where: { key: "ipl" } });
  if (!comp) {
    comp = await prisma.competition.upsert({
      where: { key: "krikbuzz_demo" },
      update: {},
      create: {
        key: "krikbuzz_demo",
        name: customCompName,
        shortName: "KBL T20",
        format: "T20",
        gender: "male",
      },
    });
  }

  const teams = await prisma.team.findMany({ take: 4, orderBy: { name: "asc" } });
  const isSecond = matchId !== DEMO_MATCH_ID;
  const teamA =
    (isSecond ? teams[2] : teams[0]) ??
    (await prisma.team.upsert({
      where: { name: isSecond ? "Chennai Super Demo" : "Mumbai Strikers" },
      update: {},
      create: {
        name: isSecond ? "Chennai Super Demo" : "Mumbai Strikers",
        shortName: isSecond ? "CSD" : "MS",
        slug: isSecond ? "chennai-super-demo" : "mumbai-strikers",
        teamType: "club",
      },
    }));
  const teamB =
    (isSecond ? teams[3] : teams[1]) ??
    (await prisma.team.upsert({
      where: { name: isSecond ? "Kolkata Knights Demo" : "Royal Challengers Demo" },
      update: {},
      create: {
        name: isSecond ? "Kolkata Knights Demo" : "Royal Challengers Demo",
        shortName: isSecond ? "KKD" : "RCD",
        slug: isSecond ? "kolkata-knights-demo" : "rc-demo",
        teamType: "club",
      },
    }));

  const venue =
    (await prisma.venue.findFirst()) ??
    (await prisma.venue.create({
      data: { name: "Wankhede Stadium", city: "Mumbai", country: "India" },
    }));

  let playersA = await prisma.player.findMany({ take: 11, orderBy: { name: "asc" } });
  let playersB = await prisma.player.findMany({ skip: 11, take: 11, orderBy: { name: "asc" } });

  if (playersA.length < 11) {
    for (let i = playersA.length; i < 11; i++) {
      const p = await prisma.player.create({
        data: { name: `Demo Batter A${i + 1}`, slug: `demo-batter-a-${i + 1}`, role: "Batter" },
      });
      playersA.push(p);
    }
  }
  if (playersB.length < 11) {
    for (let i = playersB.length; i < 11; i++) {
      const p = await prisma.player.create({
        data: { name: `Demo Bowler B${i + 1}`, slug: `demo-bowler-b-${i + 1}`, role: "Bowler" },
      });
      playersB.push(p);
    }
  }

  const sourceMatchId = matchId === DEMO_MATCH_ID ? DEMO_SOURCE_ID : `${DEMO_SOURCE_ID}-${matchId}`;

  await prisma.$transaction(async (tx) => {
    await tx.match.create({
      data: {
        id: matchId,
        sourceMatchId,
        competitionId: comp.id,
        venueId: venue.id,
        teamAId: teamA.id,
        teamBId: teamB.id,
        format: "T20",
        status: "LIVE",
        startDate: new Date(),
        oversLimit: 20,
        ballsPerOver: 6,
        isComplete: false,
        isDemo: true,
        tossWinnerId: teamA.id,
        tossDecision: "bat",
      },
    });

    await tx.innings.create({
      data: {
        matchId,
        inningsNumber: 1,
        battingTeamId: teamA.id,
      },
    });

    await tx.simulatorState.create({
      data: {
        matchId,
        isRunning: true,
        isPaused: false,
        isDeterministic: env.SIMULATOR_DETERMINISTIC === "true",
        intervalMs: env.SIMULATOR_INTERVAL_MS,
        currentInnings: 1,
        currentOver: 0,
        currentBall: 0,
        sequenceNo: 0,
        stateJson: {
          strikerIdx: 0,
          nonStrikerIdx: 1,
          nextBatterIdx: 2,
          bowlerIdx: 6,
          legalBallsInInnings: 0,
          overRuns: 0,
          teamAPlayerIds: playersA.map((p) => p.id),
          teamBPlayerIds: playersB.map((p) => p.id),
        } satisfies DemoRuntimeState as object,
      },
    });
  });

  logger.info({ matchId }, "Created always-live demo match");
}

export async function resetDemoMatch(matchId = DEMO_MATCH_ID): Promise<void> {
  await ensureDemoMatchExists(matchId);
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) return;

  const existingSim = await prisma.simulatorState.findUnique({ where: { matchId } });
  const prevRuntime = (existingSim?.stateJson as unknown as DemoRuntimeState | null) ?? null;

  const playersA =
    prevRuntime?.teamAPlayerIds?.length === 11
      ? prevRuntime.teamAPlayerIds
      : (await prisma.player.findMany({ take: 11, orderBy: { name: "asc" } })).map((p) => p.id);
  const playersB =
    prevRuntime?.teamBPlayerIds?.length === 11
      ? prevRuntime.teamBPlayerIds
      : (await prisma.player.findMany({ skip: 11, take: 11, orderBy: { name: "asc" } })).map((p) => p.id);

  await prisma.$transaction(async (tx) => {
    await tx.aICommentary.deleteMany({ where: { matchId } });
    await tx.delivery.deleteMany({ where: { matchId } });
    await tx.innings.deleteMany({ where: { matchId } });
    await tx.predictionResult.deleteMany({ where: { matchId } });
    await tx.prediction.deleteMany({ where: { matchId } });
    await tx.match.update({
      where: { id: matchId },
      data: { status: "LIVE", isComplete: false, winnerTeamId: null, outcomeText: null },
    });
    await tx.innings.create({
      data: { matchId, inningsNumber: 1, battingTeamId: match.teamAId },
    });
    await tx.simulatorState.update({
      where: { matchId },
      data: {
        currentInnings: 1,
        currentOver: 0,
        currentBall: 0,
        sequenceNo: 0,
        isPaused: false,
        stateJson: {
          strikerIdx: 0,
          nonStrikerIdx: 1,
          nextBatterIdx: 2,
          bowlerIdx: 6,
          legalBallsInInnings: 0,
          overRuns: 0,
          teamAPlayerIds: playersA,
          teamBPlayerIds: playersB,
        } satisfies DemoRuntimeState as object,
      },
    });
  });

  await publishMatchEvent({
    type: "match_status",
    matchId,
    data: { status: "LIVE", reset: true },
  });
}

async function settleOverPredictions(
  matchId: string,
  inningsNumber: number,
  overNumber: number,
  actualRuns: number
) {
  const actualBucket = getPredictionBucket(actualRuns);
  await prisma.$transaction(async (tx) => {
    await tx.predictionResult.upsert({
      where: { matchId_innings_over: { matchId, innings: inningsNumber, over: overNumber } },
      update: { actualRuns, actualBucket },
      create: { matchId, innings: inningsNumber, over: overNumber, actualRuns, actualBucket },
    });

    const preds = await tx.prediction.findMany({
      where: { matchId, innings: inningsNumber, over: overNumber, settledAt: null },
    });

    for (const pred of preds) {
      const scored = scorePredictionBucket(
        pred.bucket as "0-5" | "6-10" | "11+",
        actualBucket
      );
      await tx.prediction.update({
        where: { id: pred.id },
        data: {
          pointsAwarded: scored.points,
          isExact: scored.isExact,
          isAdjacent: scored.isAdjacent,
          settledAt: new Date(),
        },
      });
      if (scored.points > 0) {
        await tx.user.update({
          where: { id: pred.userId },
          data: { reputation: { increment: scored.points } },
        });
        await tx.notification.create({
          data: {
            userId: pred.userId,
            type: "PREDICTION_SETTLED",
            title: `Over ${overNumber + 1} Prediction Settled`,
            body: `You earned ${scored.points} pts! Actual runs: ${actualRuns} (${actualBucket}).`,
            matchId,
          },
        });
      }
    }
  });

  await publishMatchEvent({
    type: "prediction_settled",
    matchId,
    data: { innings: inningsNumber, over: overNumber, actualRuns, actualBucket },
  });
}

export async function simulateSingleBall(matchId = DEMO_MATCH_ID): Promise<{
  seq: number;
  deliveryId: string;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  totalRuns: number;
} | null> {
  if (stepInProgress) return null;
  stepInProgress = true;
  try {
    await ensureDemoMatchExists();
    const sim = await prisma.simulatorState.findUnique({ where: { matchId } });
    if (!sim || !sim.stateJson) return null;

    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: {
        teamA: { select: { id: true, shortName: true } },
        teamB: { select: { id: true, shortName: true } },
      },
    });
    if (!match) return null;

    // If match completed, reset for always-live demo cycle
    if (match.status === "COMPLETED") {
      await resetDemoMatch(matchId);
      return null;
    }

    const runtime = sim.stateJson as unknown as DemoRuntimeState;
    const battingTeam = sim.currentInnings === 1 ? match.teamA : match.teamB;
    const battingIds = sim.currentInnings === 1 ? runtime.teamAPlayerIds : runtime.teamBPlayerIds;
    const bowlingIds = sim.currentInnings === 1 ? runtime.teamBPlayerIds : runtime.teamAPlayerIds;

    const innings = await prisma.innings.findUnique({
      where: { matchId_inningsNumber: { matchId, inningsNumber: sim.currentInnings } },
    });
    if (!innings) return null;

    const batterId = battingIds[runtime.strikerIdx % battingIds.length];
    const nonStrikerId = battingIds[runtime.nonStrikerIdx % battingIds.length];
    const bowlerId = bowlingIds[runtime.bowlerIdx % bowlingIds.length];

    const nextSeq = sim.sequenceNo + 1;
    const outcome = pickOutcome(sim.isDeterministic, nextSeq);
    const isLegal = outcome.wides === 0 && outcome.noballs === 0;
    const extrasRuns = outcome.wides + outcome.noballs + outcome.byes + outcome.legbyes;
    const ballTotalRuns = outcome.batterRuns + extrasRuns;

    const newLegalBalls = runtime.legalBallsInInnings + (isLegal ? 1 : 0);
    const overNumber = Math.floor(runtime.legalBallsInInnings / 6);
    const ballInOver = (runtime.legalBallsInInnings % 6) + (isLegal ? 1 : 0);
    const newOverRuns = runtime.overRuns + ballTotalRuns;
    const newOversDecimal = oversFromLegalBalls(newLegalBalls, 6);

    const [batter, bowler, nonStriker] = await Promise.all([
      prisma.player.findUnique({ where: { id: batterId }, select: { id: true, name: true } }),
      prisma.player.findUnique({ where: { id: bowlerId }, select: { id: true, name: true } }),
      prisma.player.findUnique({ where: { id: nonStrikerId }, select: { id: true, name: true } }),
    ]);

    const delivery = await prisma.$transaction(async (tx) => {
      const innSeqCount = await tx.delivery.count({ where: { inningsId: innings.id } });
      const created = await tx.delivery.create({
        data: {
          matchId,
          inningsId: innings.id,
          overNumber,
          ballInOver: Math.max(1, ballInOver),
          sequenceNo: innSeqCount + 1,
          matchSeq: nextSeq,
          batterId,
          bowlerId,
          nonStrikerId,
          batterRuns: outcome.batterRuns,
          extrasRuns,
          totalRuns: ballTotalRuns,
          wides: outcome.wides,
          noballs: outcome.noballs,
          byes: outcome.byes,
          legbyes: outcome.legbyes,
          isFour: outcome.batterRuns === 4,
          isSix: outcome.batterRuns === 6,
          isDot: ballTotalRuns === 0,
          isWicket: outcome.isWicket,
        },
      });

      const updatedInn = await tx.innings.update({
        where: { id: innings.id },
        data: {
          totalRuns: { increment: ballTotalRuns },
          totalWickets: { increment: outcome.isWicket ? 1 : 0 },
          totalOvers: newOversDecimal,
          extrasTotal: { increment: extrasRuns },
          wides: { increment: outcome.wides },
          noballs: { increment: outcome.noballs },
          byes: { increment: outcome.byes },
          legbyes: { increment: outcome.legbyes },
        },
      });

      // Upsert BattingScorecard
      const existingBat = await tx.battingScorecard.findUnique({
        where: { inningsId_playerId: { inningsId: innings.id, playerId: batterId } },
      });
      const batCount = await tx.battingScorecard.count({ where: { inningsId: innings.id } });
      const newBatRuns = (existingBat?.runs ?? 0) + outcome.batterRuns;
      const newBatBalls = (existingBat?.balls ?? 0) + (outcome.wides === 0 ? 1 : 0);
      await tx.battingScorecard.upsert({
        where: { inningsId_playerId: { inningsId: innings.id, playerId: batterId } },
        update: {
          runs: newBatRuns,
          balls: newBatBalls,
          fours: { increment: outcome.batterRuns === 4 ? 1 : 0 },
          sixes: { increment: outcome.batterRuns === 6 ? 1 : 0 },
          strikeRate: newBatBalls > 0 ? Number(((newBatRuns * 100) / newBatBalls).toFixed(2)) : 0,
          isNotOut: outcome.isWicket ? false : undefined,
          dismissalText: outcome.isWicket ? `${outcome.wicketKind ?? "bowled"} b ${bowler?.name ?? "Bowler"}` : undefined,
        },
        create: {
          matchId,
          inningsId: innings.id,
          teamId: battingTeam.id,
          playerId: batterId,
          battingOrder: batCount + 1,
          runs: newBatRuns,
          balls: newBatBalls,
          fours: outcome.batterRuns === 4 ? 1 : 0,
          sixes: outcome.batterRuns === 6 ? 1 : 0,
          strikeRate: newBatBalls > 0 ? Number(((newBatRuns * 100) / newBatBalls).toFixed(2)) : 0,
          isNotOut: !outcome.isWicket,
          dismissalText: outcome.isWicket ? `${outcome.wicketKind ?? "bowled"} b ${bowler?.name ?? "Bowler"}` : null,
        },
      });

      // Upsert BowlingScorecard
      const existingBowl = await tx.bowlingScorecard.findUnique({
        where: { inningsId_playerId: { inningsId: innings.id, playerId: bowlerId } },
      });
      const bowlCount = await tx.bowlingScorecard.count({ where: { inningsId: innings.id } });
      const newBowlBalls = (existingBowl?.ballsBowled ?? 0) + (isLegal ? 1 : 0);
      const newBowlRuns = (existingBowl?.runsConceded ?? 0) + outcome.batterRuns + outcome.wides + outcome.noballs;
      await tx.bowlingScorecard.upsert({
        where: { inningsId_playerId: { inningsId: innings.id, playerId: bowlerId } },
        update: {
          ballsBowled: newBowlBalls,
          overs: oversFromLegalBalls(newBowlBalls, 6),
          runsConceded: newBowlRuns,
          wickets: { increment: outcome.isWicket ? 1 : 0 },
          wides: { increment: outcome.wides },
          noballs: { increment: outcome.noballs },
          economy: newBowlBalls > 0 ? Number(((newBowlRuns * 6) / newBowlBalls).toFixed(2)) : 0,
        },
        create: {
          matchId,
          inningsId: innings.id,
          teamId: sim.currentInnings === 1 ? match.teamB.id : match.teamA.id,
          playerId: bowlerId,
          bowlingOrder: bowlCount + 1,
          ballsBowled: newBowlBalls,
          overs: oversFromLegalBalls(newBowlBalls, 6),
          runsConceded: newBowlRuns,
          wickets: outcome.isWicket ? 1 : 0,
          wides: outcome.wides,
          noballs: outcome.noballs,
          economy: newBowlBalls > 0 ? Number(((newBowlRuns * 6) / newBowlBalls).toFixed(2)) : 0,
        },
      });

      if (outcome.isWicket) {
        await tx.wicket.create({
          data: {
            inningsId: innings.id,
            deliveryId: created.id,
            playerOutId: batterId,
            kind: outcome.wicketKind ?? "bowled",
            wicketNo: updatedInn.totalWickets,
            teamScore: updatedInn.totalRuns,
            overDecimal: newOversDecimal,
          },
        });
      }

      // Compute next state
      const isOverComplete = isLegal && newLegalBalls % 6 === 0;
      let nextStriker = runtime.strikerIdx;
      let nextNonStriker = runtime.nonStrikerIdx;
      let nextBatter = runtime.nextBatterIdx;
      let nextBowler = runtime.bowlerIdx;

      if (outcome.isWicket) {
        nextStriker = nextBatter % battingIds.length;
        nextBatter += 1;
      } else if (outcome.batterRuns % 2 === 1) {
        [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
      }
      if (isOverComplete) {
        [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
        nextBowler = 6 + ((nextBowler - 6 + 1) % 5);
      }

      const isInningsDone =
        updatedInn.totalWickets >= 10 ||
        newLegalBalls >= 120 ||
        (innings.targetRuns != null && updatedInn.totalRuns >= innings.targetRuns);

      let nextInnings = sim.currentInnings;
      let nextLegalBalls = newLegalBalls;
      let nextOverRunsVal = isOverComplete ? 0 : newOverRuns;

      if (isInningsDone && sim.currentInnings === 1) {
        nextInnings = 2;
        nextLegalBalls = 0;
        nextOverRunsVal = 0;
        nextStriker = 0;
        nextNonStriker = 1;
        nextBatter = 2;
        nextBowler = 6;
        await tx.innings.create({
          data: {
            matchId,
            inningsNumber: 2,
            battingTeamId: match.teamB.id,
            targetRuns: updatedInn.totalRuns + 1,
          },
        });
      } else if (isInningsDone && sim.currentInnings === 2) {
        const wonByChasing = innings.targetRuns != null && updatedInn.totalRuns >= innings.targetRuns;
        await tx.match.update({
          where: { id: matchId },
          data: {
            status: "COMPLETED",
            isComplete: true,
            winnerTeamId: wonByChasing ? match.teamB.id : match.teamA.id,
            outcomeText: wonByChasing
              ? `${match.teamB.shortName} won by ${10 - updatedInn.totalWickets} wickets`
              : `${match.teamA.shortName} won by ${(innings.targetRuns ?? 1) - 1 - updatedInn.totalRuns} runs`,
          },
        });
      }

      await tx.simulatorState.update({
        where: { matchId },
        data: {
          sequenceNo: nextSeq,
          currentInnings: nextInnings,
          currentOver: Math.floor(nextLegalBalls / 6),
          currentBall: nextLegalBalls % 6,
          lastBallAt: new Date(),
          stateJson: {
            ...runtime,
            strikerIdx: nextStriker,
            nonStrikerIdx: nextNonStriker,
            nextBatterIdx: nextBatter,
            bowlerIdx: nextBowler,
            legalBallsInInnings: nextLegalBalls,
            overRuns: nextOverRunsVal,
          } satisfies DemoRuntimeState as object,
        },
      });

      return { created, updatedInn, isOverComplete };
    });

    // Broadcast ball immediately (never wait for AI!)
    await publishMatchEvent({
      type: "ball",
      seq: nextSeq,
      matchId,
      data: {
        id: delivery.created.id,
        inningsNumber: sim.currentInnings,
        overNumber,
        ballInOver: Math.max(1, ballInOver),
        batter: batter?.name ?? batterId,
        bowler: bowler?.name ?? bowlerId,
        nonStriker: nonStriker?.name ?? nonStrikerId,
        batterRuns: outcome.batterRuns,
        extrasRuns,
        totalRuns: ballTotalRuns,
        wides: outcome.wides,
        noballs: outcome.noballs,
        byes: outcome.byes,
        legbyes: outcome.legbyes,
        isFour: outcome.batterRuns === 4,
        isSix: outcome.batterRuns === 6,
        isWicket: outcome.isWicket,
        teamShortName: battingTeam.shortName,
        score: `${delivery.updatedInn.totalRuns}/${delivery.updatedInn.totalWickets}`,
        overs: newOversDecimal,
      },
    });

    // Settle over predictions if over just completed
    if (delivery.isOverComplete) {
      settleOverPredictions(matchId, sim.currentInnings, overNumber, newOverRuns).catch((err) =>
        logger.warn({ err }, "Failed to settle over predictions")
      );
    }

    // Fire-and-forget async AI commentary generation (use LLM for wickets/boundaries to preserve free-tier RPM for user queries)
    void (async () => {
      try {
        const isHighlight = outcome.isWicket || outcome.batterRuns >= 4;
        const ai = await generateBallCommentaryLine({
          batterName: batter?.name ?? "Batter",
          bowlerName: bowler?.name ?? "Bowler",
          overNumber,
          ballInOver: Math.max(1, ballInOver),
          batterRuns: outcome.batterRuns,
          wides: outcome.wides,
          noballs: outcome.noballs,
          byes: outcome.byes,
          legbyes: outcome.legbyes,
          isWicket: outcome.isWicket,
          wicketKind: outcome.wicketKind,
          teamShortName: battingTeam.shortName,
          totalRuns: delivery.updatedInn.totalRuns,
          totalWickets: delivery.updatedInn.totalWickets,
          useLLM: isHighlight,
        });
        await prisma.aICommentary.create({
          data: {
            matchId,
            deliveryId: delivery.created.id,
            sequenceNo: nextSeq,
            inningsNumber: sim.currentInnings,
            overNumber,
            ballInOver: Math.max(1, ballInOver),
            text: ai.text,
            provider: ai.provider,
            model: ai.model,
            tokensUsed: ai.tokensUsed,
          },
        });
        await publishMatchEvent({
          type: "commentary",
          seq: nextSeq,
          matchId,
          data: {
            deliveryId: delivery.created.id,
            sequenceNo: nextSeq,
            inningsNumber: sim.currentInnings,
            overNumber,
            ballInOver: Math.max(1, ballInOver),
            text: ai.text,
            provider: ai.provider,
          },
        });
      } catch (err) {
        logger.warn({ err }, "Async AI commentary failed");
      }
    })();

    return {
      seq: nextSeq,
      deliveryId: delivery.created.id,
      inningsNumber: sim.currentInnings,
      overNumber,
      ballInOver: Math.max(1, ballInOver),
      totalRuns: delivery.updatedInn.totalRuns,
    };
  } finally {
    stepInProgress = false;
  }
}

export async function startDemoSimulatorLoop(): Promise<void> {
  if (env.SIMULATOR_ENABLED !== "true" || env.NODE_ENV === "test") return;
  await ensureDemoMatchExists();
  const sim = await prisma.simulatorState.findUnique({ where: { matchId: DEMO_MATCH_ID } });
  const intervalMs = sim?.intervalMs ?? env.SIMULATOR_INTERVAL_MS;

  if (simulatorTimer) clearInterval(simulatorTimer);
  simulatorTimer = setInterval(async () => {
    try {
      for (const id of [DEMO_MATCH_ID, "demo-2"]) {
        const state = await prisma.simulatorState.findUnique({ where: { matchId: id } });
        if (!state || state.isPaused || !state.isRunning) continue;
        await simulateSingleBall(id);
      }
    } catch (err) {
      logger.error({ err }, "Demo simulator tick failed");
    }
  }, intervalMs);

  logger.info({ intervalMs }, "Always-live demo simulator started");
}

export function stopDemoSimulatorLoop(): void {
  if (simulatorTimer) {
    clearInterval(simulatorTimer);
    simulatorTimer = null;
  }
}
