/**
 * Krikbuzz Live — Reusable Cricket Domain Engine
 * Supports T20, ODI, Test, T10, The Hundred.
 * Pure, deterministic, testable cricket rules and score reconstruction.
 */

export type MatchFormatType = "T20" | "ODI" | "TEST" | "T10" | "THE_HUNDRED" | "OTHER";

export interface DeliveryInput {
  sequenceNo: number;
  matchSeq?: number;
  overNumber: number;
  ballInOver: number;
  batterId: string;
  batterName?: string;
  bowlerId: string;
  bowlerName?: string;
  nonStrikerId: string;
  nonStrikerName?: string;
  batterRuns: number;
  extrasRuns?: number;
  totalRuns?: number;
  wides?: number;
  noballs?: number;
  byes?: number;
  legbyes?: number;
  penalty?: number;
  isWicket?: boolean;
  wicketKind?: string;
  playerOutId?: string;
  playerOutName?: string;
  fielderName?: string;
}

export interface BatterLine {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isNotOut: boolean;
  dismissalText: string | null;
}

export interface BowlerLine {
  playerId: string;
  name: string;
  ballsBowled: number;
  overs: number;
  oversDisplay: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
  wides: number;
  noballs: number;
}

export interface FallOfWicketLine {
  wicketNo: number;
  playerOutId: string;
  playerOutName: string;
  kind: string;
  fielderName?: string;
  teamScore: number;
  overDecimal: number;
}

export interface PartnershipLine {
  wicketNo: number;
  batter1Id: string;
  batter1Name: string;
  batter2Id: string;
  batter2Name: string;
  runs: number;
  balls: number;
}

export interface ReconstructedInnings {
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  totalOvers: number;
  oversDisplay: string;
  runRate: number;
  requiredRunRate: number | null;
  targetRuns: number | null;
  extras: {
    total: number;
    wides: number;
    noballs: number;
    byes: number;
    legbyes: number;
    penalty: number;
  };
  strikerId: string | null;
  nonStrikerId: string | null;
  currentBowlerId: string | null;
  batters: BatterLine[];
  bowlers: BowlerLine[];
  fallOfWickets: FallOfWicketLine[];
  partnerships: PartnershipLine[];
  currentPartnership: PartnershipLine | null;
  isComplete: boolean;
}

export function getFormatOversLimit(format: MatchFormatType): number | null {
  switch (format) {
    case "T20":
      return 20;
    case "ODI":
      return 50;
    case "T10":
      return 10;
    case "THE_HUNDRED":
      return 20; // 100 balls represented as 20x5 or configurable ballsPerOver
    case "TEST":
    case "OTHER":
    default:
      return null;
  }
}

export function isLegalDelivery(d: Pick<DeliveryInput, "wides" | "noballs">): boolean {
  return (d.wides ?? 0) === 0 && (d.noballs ?? 0) === 0;
}

export function oversFromLegalBalls(legalBalls: number, ballsPerOver = 6): number {
  const completedOvers = Math.floor(legalBalls / ballsPerOver);
  const remBalls = legalBalls % ballsPerOver;
  return Number(`${completedOvers}.${remBalls}`);
}

export function oversDisplayFromLegalBalls(legalBalls: number, ballsPerOver = 6): string {
  const completedOvers = Math.floor(legalBalls / ballsPerOver);
  const remBalls = legalBalls % ballsPerOver;
  return `${completedOvers}.${remBalls}`;
}

export function calculateRunRate(runs: number, legalBalls: number, ballsPerOver = 6): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * ballsPerOver) / legalBalls).toFixed(2));
}

export function calculateRequiredRunRate(
  targetRuns: number,
  currentRuns: number,
  legalBallsBowled: number,
  oversLimit: number,
  ballsPerOver = 6
): number | null {
  const totalBalls = oversLimit * ballsPerOver;
  const remainingBalls = totalBalls - legalBallsBowled;
  const runsNeeded = targetRuns - currentRuns;
  if (runsNeeded <= 0) return 0;
  if (remainingBalls <= 0) return null;
  return Number(((runsNeeded * ballsPerOver) / remainingBalls).toFixed(2));
}

export function getPredictionBucket(runsInOver: number): "0-5" | "6-10" | "11+" {
  if (runsInOver <= 5) return "0-5";
  if (runsInOver <= 10) return "6-10";
  return "11+";
}

export function scorePredictionBucket(
  predicted: "0-5" | "6-10" | "11+",
  actual: "0-5" | "6-10" | "11+"
): { points: number; isExact: boolean; isAdjacent: boolean } {
  if (predicted === actual) {
    return { points: 10, isExact: true, isAdjacent: false };
  }
  const order = ["0-5", "6-10", "11+"] as const;
  const diff = Math.abs(order.indexOf(predicted) - order.indexOf(actual));
  if (diff === 1) {
    return { points: 3, isExact: false, isAdjacent: true };
  }
  return { points: 0, isExact: false, isAdjacent: false };
}

export function shouldRotateStrike(
  d: Pick<DeliveryInput, "batterRuns" | "byes" | "legbyes" | "wides" | "noballs">,
  isEndOfOver: boolean
): boolean {
  // Runs crossed on the pitch: batterRuns + byes + legbyes + (wide running extras > 1)
  const wideExtraRuns = (d.wides ?? 0) > 1 ? (d.wides ?? 0) - 1 : 0;
  const runsCrossed = (d.batterRuns ?? 0) + (d.byes ?? 0) + (d.legbyes ?? 0) + wideExtraRuns;
  const oddRuns = runsCrossed % 2 === 1;
  return isEndOfOver ? !oddRuns : oddRuns;
}

export function reconstructInnings(
  deliveries: DeliveryInput[],
  options: {
    oversLimit?: number | null;
    ballsPerOver?: number;
    targetRuns?: number | null;
    maxWickets?: number;
  } = {}
): ReconstructedInnings {
  const ballsPerOver = options.ballsPerOver ?? 6;
  const maxWickets = options.maxWickets ?? 10;
  const oversLimit = options.oversLimit ?? null;
  const targetRuns = options.targetRuns ?? null;

  const sorted = [...deliveries].sort((a, b) => a.sequenceNo - b.sequenceNo);

  let totalRuns = 0;
  let totalWickets = 0;
  let legalBalls = 0;
  let wides = 0;
  let noballs = 0;
  let byes = 0;
  let legbyes = 0;
  let penalty = 0;

  let strikerId: string | null = null;
  let nonStrikerId: string | null = null;
  let currentBowlerId: string | null = null;

  const batterMap = new Map<string, BatterLine>();
  const bowlerMap = new Map<string, BowlerLine>();
  const fallOfWickets: FallOfWicketLine[] = [];
  const partnerships: PartnershipLine[] = [];

  // Track over runs per bowler for maiden calculation
  const bowlerOverRuns = new Map<string, { over: number; runs: number; legal: number }>();

  // Current partnership tracking
  let activePartnership: PartnershipLine | null = null;

  for (const d of sorted) {
    const w = d.wides ?? 0;
    const nb = d.noballs ?? 0;
    const b = d.byes ?? 0;
    const lb = d.legbyes ?? 0;
    const pen = d.penalty ?? 0;
    const extras = d.extrasRuns ?? w + nb + b + lb + pen;
    const total = d.totalRuns ?? d.batterRuns + extras;
    const legal = w === 0 && nb === 0;

    totalRuns += total;
    wides += w;
    noballs += nb;
    byes += b;
    legbyes += lb;
    penalty += pen;
    if (legal) legalBalls += 1;

    strikerId = d.batterId;
    nonStrikerId = d.nonStrikerId;
    currentBowlerId = d.bowlerId;

    // Batter stats
    let bat = batterMap.get(d.batterId);
    if (!bat) {
      bat = {
        playerId: d.batterId,
        name: d.batterName ?? d.batterId,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isNotOut: true,
        dismissalText: null,
      };
      batterMap.set(d.batterId, bat);
    }
    if (!batterMap.has(d.nonStrikerId)) {
      batterMap.set(d.nonStrikerId, {
        playerId: d.nonStrikerId,
        name: d.nonStrikerName ?? d.nonStrikerId,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isNotOut: true,
        dismissalText: null,
      });
    }

    bat.runs += d.batterRuns;
    if (w === 0) bat.balls += 1; // No-balls count as balls faced by batter in cricket!
    if (d.batterRuns === 4) bat.fours += 1;
    if (d.batterRuns === 6) bat.sixes += 1;
    bat.strikeRate = bat.balls > 0 ? Number(((bat.runs * 100) / bat.balls).toFixed(2)) : 0;

    // Bowler stats
    let bowl = bowlerMap.get(d.bowlerId);
    if (!bowl) {
      bowl = {
        playerId: d.bowlerId,
        name: d.bowlerName ?? d.bowlerId,
        ballsBowled: 0,
        overs: 0,
        oversDisplay: "0.0",
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        economy: 0,
        wides: 0,
        noballs: 0,
      };
      bowlerMap.set(d.bowlerId, bowl);
    }
    const bowlerRuns = d.batterRuns + w + nb; // Byes/legbyes/penalty not charged to bowler
    bowl.runsConceded += bowlerRuns;
    bowl.wides += w;
    bowl.noballs += nb;
    if (legal) bowl.ballsBowled += 1;
    bowl.overs = oversFromLegalBalls(bowl.ballsBowled, ballsPerOver);
    bowl.oversDisplay = oversDisplayFromLegalBalls(bowl.ballsBowled, ballsPerOver);
    bowl.economy =
      bowl.ballsBowled > 0
        ? Number(((bowl.runsConceded * ballsPerOver) / bowl.ballsBowled).toFixed(2))
        : 0;

    // Maiden over tracking
    const overKey = `${d.bowlerId}:${d.overNumber}`;
    const overRec = bowlerOverRuns.get(overKey) ?? { over: d.overNumber, runs: 0, legal: 0 };
    overRec.runs += bowlerRuns;
    if (legal) overRec.legal += 1;
    bowlerOverRuns.set(overKey, overRec);
    if (legal && overRec.legal === ballsPerOver && overRec.runs === 0) {
      bowl.maidens += 1;
    }

    // Partnership tracking
    if (!activePartnership) {
      activePartnership = {
        wicketNo: totalWickets + 1,
        batter1Id: d.batterId,
        batter1Name: d.batterName ?? d.batterId,
        batter2Id: d.nonStrikerId,
        batter2Name: d.nonStrikerName ?? d.nonStrikerId,
        runs: 0,
        balls: 0,
      };
    }
    activePartnership.runs += total;
    if (w === 0) activePartnership.balls += 1;

    // Wicket handling
    if (d.isWicket) {
      totalWickets += 1;
      const outId = d.playerOutId ?? d.batterId;
      const outLine = batterMap.get(outId);
      const kind = d.wicketKind ?? "caught";
      if (outLine) {
        outLine.isNotOut = false;
        outLine.dismissalText = d.fielderName
          ? `${kind} (${d.fielderName}) b ${d.bowlerName ?? d.bowlerId}`
          : `${kind} b ${d.bowlerName ?? d.bowlerId}`;
      }
      if (kind !== "run out" && kind !== "retired hurt" && kind !== "obstructing the field") {
        bowl.wickets += 1;
      }
      fallOfWickets.push({
        wicketNo: totalWickets,
        playerOutId: outId,
        playerOutName: d.playerOutName ?? outLine?.name ?? outId,
        kind,
        fielderName: d.fielderName,
        teamScore: totalRuns,
        overDecimal: oversFromLegalBalls(legalBalls, ballsPerOver),
      });
      if (activePartnership) {
        partnerships.push(activePartnership);
        activePartnership = null;
      }
    }

    // Strike rotation for next ball
    const isEndOfOver = legal && legalBalls % ballsPerOver === 0;
    if (shouldRotateStrike({ batterRuns: d.batterRuns, byes: b, legbyes: lb, wides: w, noballs: nb }, isEndOfOver)) {
      const tmp = strikerId;
      strikerId = nonStrikerId;
      nonStrikerId = tmp;
    }
  }

  const totalOvers = oversFromLegalBalls(legalBalls, ballsPerOver);
  const oversDisplay = oversDisplayFromLegalBalls(legalBalls, ballsPerOver);
  const runRate = calculateRunRate(totalRuns, legalBalls, ballsPerOver);
  const requiredRunRate =
    targetRuns != null && oversLimit != null
      ? calculateRequiredRunRate(targetRuns, totalRuns, legalBalls, oversLimit, ballsPerOver)
      : null;

  const isAllOut = totalWickets >= maxWickets;
  const isOversDone = oversLimit != null && legalBalls >= oversLimit * ballsPerOver;
  const isTargetChased = targetRuns != null && totalRuns >= targetRuns;

  return {
    totalRuns,
    totalWickets,
    legalBalls,
    totalOvers,
    oversDisplay,
    runRate,
    requiredRunRate,
    targetRuns,
    extras: {
      total: wides + noballs + byes + legbyes + penalty,
      wides,
      noballs,
      byes,
      legbyes,
      penalty,
    },
    strikerId,
    nonStrikerId,
    currentBowlerId,
    batters: Array.from(batterMap.values()),
    bowlers: Array.from(bowlerMap.values()),
    fallOfWickets,
    partnerships,
    currentPartnership: activePartnership,
    isComplete: isAllOut || isOversDone || isTargetChased,
  };
}

export interface WinProbabilityResult {
  teamAPct: number;
  teamBPct: number;
  projectedScore: number | null;
  parScore: number | null;
}

/**
 * Deterministic cricket win-probability & projected-score calculator
 * based on runs, wickets in hand, overs remaining, and target.
 */
export function calculateWinProbability(params: {
  inningsNumber: number;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  oversLimit: number | null;
  ballsPerOver?: number;
  targetRuns?: number | null;
}): WinProbabilityResult {
  const ballsPerOver = params.ballsPerOver ?? 6;
  const oversLimit = params.oversLimit ?? 20;
  const maxBalls = oversLimit * ballsPerOver;
  const remainingBalls = Math.max(0, maxBalls - params.legalBalls);
  const wicketsInHand = Math.max(0, 10 - params.totalWickets);

  const crr = params.legalBalls > 0 ? (params.totalRuns * ballsPerOver) / params.legalBalls : 7.5;
  const projectedScore =
    params.inningsNumber === 1
      ? Math.round(params.totalRuns + (crr * (remainingBalls / ballsPerOver) * (0.65 + 0.035 * wicketsInHand)))
      : null;

  if (params.inningsNumber === 1) {
    // Compare current projected score against format par (~165 for T20, ~275 for ODI)
    const parTotal = oversLimit <= 20 ? 165 : 275;
    const parAtPoint = Math.round((parTotal * params.legalBalls) / Math.max(1, maxBalls));
    const delta = (projectedScore ?? parTotal) - parTotal;
    const rawA = 50 + Math.max(-35, Math.min(35, delta * 0.45));
    const teamAPct = Math.round(rawA);
    return {
      teamAPct,
      teamBPct: 100 - teamAPct,
      projectedScore,
      parScore: parAtPoint,
    };
  }

  // Chasing (Innings 2): Team B is batting
  const target = params.targetRuns ?? 165;
  const runsNeeded = target - params.totalRuns;
  if (runsNeeded <= 0) {
    return { teamAPct: 0, teamBPct: 100, projectedScore: null, parScore: target };
  }
  if (remainingBalls <= 0 || wicketsInHand <= 0) {
    return { teamAPct: 100, teamBPct: 0, projectedScore: null, parScore: target };
  }

  const rrr = (runsNeeded * ballsPerOver) / remainingBalls;
  const parRrr = oversLimit <= 20 ? 8.5 : 5.6;
  const rrrAdvantage = (parRrr - rrr) * 6.5;
  const wicketBonus = (wicketsInHand - 5) * 3.5;
  const rawB = Math.max(5, Math.min(95, 50 + rrrAdvantage + wicketBonus));
  const teamBPct = Math.round(rawB);
  return {
    teamAPct: 100 - teamBPct,
    teamBPct,
    projectedScore: null,
    parScore: Math.round((target * params.legalBalls) / Math.max(1, maxBalls)),
  };
}

export * from "./mlEngine.js";


