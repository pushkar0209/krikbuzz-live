import { Router } from "express";
import { z } from "zod";
import { prisma } from "@krikbuzz/db";
import { calculateWinProbability, predictMatchML, predictNextOverDL } from "@krikbuzz/cricket-engine";
import { analyzeCricketNLP } from "../services/nlpService.js";
import { optionalAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { runWithAIFallback, sanitizeUserPrompt } from "../services/aiService.js";
import { AppError } from "../middleware/errorHandler.js";

const router = Router();

// POST /api/ai/copilot — Multi-turn DB-grounded Cricket AI Copilot
router.post("/copilot", optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = z
      .object({
        message: z.string().trim().min(2).max(600),
        matchId: z.string().default("demo"),
        history: z
          .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(1000) }))
          .max(10)
          .default([]),
      })
      .parse(req.body);

    let cleanMsg: string;
    try {
      cleanMsg = sanitizeUserPrompt(input.message);
    } catch {
      throw new AppError(400, "INVALID_PROMPT", "Invalid prompt");
    }

    const citations: string[] = [];
    const contextParts: Record<string, unknown> = {};

    // 1. Live / Selected Match Context
    const match = await prisma.match.findUnique({
      where: { id: input.matchId },
      include: {
        teamA: { select: { name: true, shortName: true } },
        teamB: { select: { name: true, shortName: true } },
        competition: { select: { name: true } },
        innings: {
          orderBy: { inningsNumber: "asc" },
          include: {
            battingTeam: { select: { shortName: true } },
            battingCards: { orderBy: { runs: "desc" }, take: 5, include: { player: { select: { name: true } } } },
            bowlingCards: { orderBy: [{ wickets: "desc" }, { runsConceded: "asc" }], take: 5, include: { player: { select: { name: true } } } },
          },
        },
      },
    });

    if (match) {
      citations.push(`Match: ${match.teamA.shortName} vs ${match.teamB.shortName}`);
      const latestInn = match.innings[match.innings.length - 1];
      const winProb = latestInn
        ? calculateWinProbability({
            inningsNumber: latestInn.inningsNumber,
            totalRuns: latestInn.totalRuns,
            totalWickets: latestInn.totalWickets,
            legalBalls: Math.floor(latestInn.totalOvers) * 6 + Math.round((latestInn.totalOvers % 1) * 10),
            oversLimit: match.oversLimit,
            targetRuns: latestInn.targetRuns,
          })
        : null;
      contextParts.match = {
        teams: `${match.teamA.name} vs ${match.teamB.name}`,
        status: match.status,
        innings: match.innings.map((i) => ({
          team: i.battingTeam.shortName,
          score: `${i.totalRuns}/${i.totalWickets}`,
          overs: i.totalOvers,
          target: i.targetRuns,
          topBatters: i.battingCards.map((b) => `${b.player.name} ${b.runs}(${b.balls})`),
          topBowlers: i.bowlingCards.map((bw) => `${bw.player.name} ${bw.wickets}/${bw.runsConceded}`),
        })),
        winProbability: winProb,
      };
    }

    // 2. Search matching players/teams mentioned in message
    const words = cleanMsg.split(/\s+/).filter((w) => w.length >= 4).slice(0, 6);
    if (words.length > 0) {
      const matchedPlayers = await prisma.player.findMany({
        where: { OR: words.map((w) => ({ name: { contains: w, mode: "insensitive" } })) },
        take: 3,
        include: { stats: true },
      });
      if (matchedPlayers.length > 0) {
        citations.push(`Players: ${matchedPlayers.map((p) => p.name).join(", ")}`);
        contextParts.players = matchedPlayers.map((p) => ({
          name: p.name,
          stats: p.stats.map((s) => ({
            format: s.format,
            matches: s.matches,
            runs: s.runs,
            sr: s.strikeRate,
            wickets: s.wickets,
            econ: s.economyRate,
          })),
        }));
      }

      const matchedTeams = await prisma.team.findMany({
        where: { OR: words.map((w) => ({ name: { contains: w, mode: "insensitive" } })) },
        take: 2,
        include: { stats: true },
      });
      if (matchedTeams.length > 0) {
        citations.push(`Teams: ${matchedTeams.map((t) => t.shortName).join(", ")}`);
        contextParts.teams = matchedTeams.map((t) => ({ name: t.name, stats: t.stats }));
      }
    }

    const historyText = input.history
      .map((h) => `${h.role === "user" ? "Fan" : "Copilot"}: ${h.content}`)
      .join("\n");

    const prompt = `You are Krikbuzz Live AI Copilot, an elite cricket analyst.
Use ONLY the verified database context below for all statistics. Never invent numbers. Be concise, insightful, and tactical (max 120 words).

VERIFIED_DATABASE_CONTEXT:
${JSON.stringify(contextParts)}

CONVERSATION_HISTORY:
${historyText || "None"}

USER_QUESTION: ${cleanMsg}`;

    const fallback = () => {
      if (match) {
        const inn = match.innings[match.innings.length - 1];
        return `${match.teamA.name} vs ${match.teamB.name} (${match.status}): ${inn ? `${inn.battingTeam.shortName} ${inn.totalRuns}/${inn.totalWickets} (${inn.totalOvers} ov)` : "In progress"}.`;
      }
      return "Ask me about any live match, player career stats, team records, or cricket tactics.";
    };

    const ai = await runWithAIFallback(prompt, fallback, 320);

    await prisma.aIInteraction
      .create({
        data: {
          userId: req.user?.sub ?? null,
          matchId: match?.id ?? null,
          mode: "copilot",
          question: cleanMsg,
          answer: ai.text,
          groundedData: contextParts as object,
          provider: ai.provider,
          model: ai.model,
          tokensUsed: ai.tokensUsed,
          latencyMs: ai.latencyMs,
        },
      })
      .catch(() => {});

    res.json({
      answer: ai.text,
      provider: ai.provider,
      model: ai.model,
      citations,
      grounded: true,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/ai/tactical-brief/:matchId — Live AI Tactical Brief & Over Suggestion
router.get("/tactical-brief/:matchId", async (req, res, next) => {
  try {
    const matchId = String(req.params.matchId);
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: {
        teamA: { select: { name: true, shortName: true } },
        teamB: { select: { name: true, shortName: true } },
        innings: {
          orderBy: { inningsNumber: "asc" },
          include: {
            battingTeam: { select: { shortName: true } },
            battingCards: { orderBy: { runs: "desc" }, take: 3, include: { player: { select: { name: true } } } },
            bowlingCards: { orderBy: [{ wickets: "desc" }, { runsConceded: "asc" }], take: 3, include: { player: { select: { name: true } } } },
          },
        },
      },
    });
    if (!match) throw new AppError(404, "MATCH_NOT_FOUND", "Match not found");

    const latestInn = match.innings[match.innings.length - 1];
    const legalBalls = latestInn
      ? Math.floor(latestInn.totalOvers) * 6 + Math.round((latestInn.totalOvers % 1) * 10)
      : 0;
    const winProb = latestInn
      ? calculateWinProbability({
          inningsNumber: latestInn.inningsNumber,
          totalRuns: latestInn.totalRuns,
          totalWickets: latestInn.totalWickets,
          legalBalls,
          oversLimit: match.oversLimit,
          targetRuns: latestInn.targetRuns,
        })
      : { teamAPct: 50, teamBPct: 50, projectedScore: null, parScore: null };

    const facts = {
      match: `${match.teamA.shortName} vs ${match.teamB.shortName}`,
      score: latestInn ? `${latestInn.battingTeam.shortName} ${latestInn.totalRuns}/${latestInn.totalWickets} (${latestInn.totalOvers} ov)` : "N/A",
      target: latestInn?.targetRuns ?? null,
      winProbability: winProb,
      topBatters: latestInn?.battingCards.map((b) => `${b.player.name} ${b.runs}(${b.balls})`) ?? [],
      topBowlers: latestInn?.bowlingCards.map((bw) => `${bw.player.name} ${bw.wickets}/${bw.runsConceded}`) ?? [],
    };

    const prompt = `Provide a crisp 3-bullet cricket tactical brief (Momentum, Batting Plan, Bowling Plan) based ONLY on these verified facts (max 90 words):
${JSON.stringify(facts)}`;

    const fallback = () =>
      `• Momentum: ${facts.score} (${match.teamA.shortName} ${winProb.teamAPct}% / ${match.teamB.shortName} ${winProb.teamBPct}%).\n• Batting Plan: Rotate strike and target boundary balls.\n• Bowling Plan: Attack the stumps and vary pace.`;

    const ai = await runWithAIFallback(prompt, fallback, 200);
    res.json({
      matchId,
      brief: ai.text,
      winProbability: winProb,
      provider: ai.provider,
      model: ai.model,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/compare-players
router.post("/compare-players", optionalAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const { playerAId, playerBId, format } = z
      .object({
        playerAId: z.string().min(1),
        playerBId: z.string().min(1),
        format: z.enum(["T20", "ODI", "TEST"]).default("T20"),
      })
      .parse(req.body);

    const [playerA, playerB] = await Promise.all([
      prisma.player.findUnique({
        where: { id: playerAId },
        include: { stats: { where: { format } } },
      }),
      prisma.player.findUnique({
        where: { id: playerBId },
        include: { stats: { where: { format } } },
      }),
    ]);

    if (!playerA || !playerB) {
      throw new AppError(404, "PLAYER_NOT_FOUND", "One or both players not found");
    }

    const statA = playerA.stats[0] ?? null;
    const statB = playerB.stats[0] ?? null;

    const fallback = () =>
      `${playerA.name} vs ${playerB.name} (${format}): ${playerA.name} has ${statA?.runs ?? 0} runs (SR ${statA?.strikeRate ?? "N/A"}, ${statA?.wickets ?? 0} wkts) in ${statA?.matches ?? 0} matches, while ${playerB.name} has ${statB?.runs ?? 0} runs (SR ${statB?.strikeRate ?? "N/A"}, ${statB?.wickets ?? 0} wkts) in ${statB?.matches ?? 0} matches.`;

    const prompt = `Compare these two cricketers in ${format} using ONLY the verified stats below (max 90 words):
Player A: ${playerA.name} -> ${JSON.stringify(statA)}
Player B: ${playerB.name} -> ${JSON.stringify(statB)}`;

    const ai = await runWithAIFallback(prompt, fallback, 200);
    res.json({
      playerA: { id: playerA.id, name: playerA.name, stat: statA },
      playerB: { id: playerB.id, name: playerB.name, stat: statB },
      analysis: ai.text,
      provider: ai.provider,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/rules-tutor
router.post("/rules-tutor", optionalAuth, async (req, res, next) => {
  try {
    const { topic } = z.object({ topic: z.string().min(2).max(200) }).parse(req.body);
    let cleanTopic: string;
    try {
      cleanTopic = sanitizeUserPrompt(topic);
    } catch {
      throw new AppError(400, "INVALID_PROMPT", "Invalid topic");
    }

    const fallback = () => {
      const t = cleanTopic.toLowerCase();
      if (t.includes("lbw")) {
        return "LBW (Leg Before Wicket): A batter is out LBW if the ball would have hit the stumps, pitched in line or outside off, and struck the pad before the bat (without pitching outside leg).";
      }
      if (t.includes("powerplay")) {
        return "Powerplay: Fielding restrictions in limited-overs cricket. In T20s, overs 1-6 allow at most 2 fielders outside the 30-yard circle.";
      }
      if (t.includes("dls") || t.includes("duckworth")) {
        return "DLS (Duckworth-Lewis-Stern): Mathematical method to set revised targets in rain-affected limited-overs matches based on remaining overs and wickets in hand.";
      }
      return `Cricket Rule Guide (${cleanTopic}): Cricket is governed by the MCC Laws of Cricket. Legal deliveries count 6 per over; wides and no-balls add 1 extra run and must be re-bowled.`;
    };

    const prompt = `Explain the cricket rule "${cleanTopic}" clearly in 3-4 concise sentences for a fan.`;
    const ai = await runWithAIFallback(prompt, fallback, 650);
    res.json({ topic: cleanTopic, explanation: ai.text, provider: ai.provider });
  } catch (err) {
    next(err);
  }
});

// GET /api/ai/ml/predict/:matchId
router.get("/ml/predict/:matchId", async (req, res, next) => {
  try {
    const matchId = String(req.params.matchId);
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: {
        teamA: true,
        teamB: true,
        innings: {
          orderBy: { inningsNumber: "asc" },
          include: {
            battingTeam: true,
            deliveries: {
              orderBy: { matchSeq: "desc" },
              take: 12,
              include: { aiCommentary: true },
            },
          },
        },
      },
    });
    if (!match) {
      throw new AppError(404, "MATCH_NOT_FOUND", "Match not found");
    }

    const currentInn = match.innings[match.innings.length - 1];
    const recentDeliveries = currentInn?.deliveries ?? [];
    const recent12BallsRuns = recentDeliveries.reduce((s, d) => s + d.totalRuns, 0);
    const recent12BallsWickets = recentDeliveries.filter((d) => d.isWicket).length;
    const recent12BallsBoundaries = recentDeliveries.filter((d) => d.batterRuns === 4 || d.batterRuns === 6).length;
    const recent12BallsDots = recentDeliveries.filter((d) => d.totalRuns === 0 && !d.isWicket).length;

    const legalBalls = currentInn ? Math.floor(currentInn.totalOvers) * 6 + Math.round((currentInn.totalOvers % 1) * 10) : 0;
    const features = {
      inningsNumber: currentInn?.inningsNumber ?? 1,
      totalRuns: currentInn?.totalRuns ?? 0,
      totalWickets: currentInn?.totalWickets ?? 0,
      legalBalls,
      oversLimit: match.oversLimit ?? 20,
      targetRuns: currentInn?.targetRuns ?? null,
      recent12BallsRuns,
      recent12BallsWickets,
      recent12BallsBoundaries,
      recent12BallsDots,
    };

    const mlWin = predictMatchML(features);
    const dlNextOver = predictNextOverDL(features);

    const commentaryFeed = recentDeliveries
      .slice(0, 5)
      .map((d) => {
        const text =
          d.aiCommentary?.text ??
          `${d.overNumber}.${d.ballInOver}: ${d.isWicket ? "WICKET!" : `${d.totalRuns} runs`}`;
        return {
          ball: `${d.overNumber}.${d.ballInOver}`,
          text,
          nlp: analyzeCricketNLP(text),
        };
      });

    res.json({
      matchId: match.id,
      matchLabel: `${match.teamA.shortName} vs ${match.teamB.shortName}`,
      battingTeam: currentInn?.battingTeam.shortName ?? match.teamA.shortName,
      mlWin,
      dlNextOver,
      commentaryNlp: commentaryFeed,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/ai/nlp/analyze
router.post("/nlp/analyze", async (req, res, next) => {
  try {
    const { text } = z.object({ text: z.string().min(1).max(1000) }).parse(req.body);
    const analysis = analyzeCricketNLP(text);
    res.json({ text, analysis, timestamp: new Date().toISOString() });
  } catch (err) {
    next(err);
  }
});

export default router;
