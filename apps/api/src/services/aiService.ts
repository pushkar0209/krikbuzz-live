import { prisma } from "@krikbuzz/db";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

export interface AIProviderResult {
  text: string;
  provider: "gemini" | "groq" | "grounded-fallback";
  model: string;
  tokensUsed: number;
  latencyMs: number;
}

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /system\s*:\s*/i,
  /reveal\s+(your\s+)?(api\s*key|secret|prompt|env)/i,
  /jailbreak/i,
];

export function sanitizeUserPrompt(input: string): string {
  let clean = input.trim().slice(0, 600);
  for (const pat of INJECTION_PATTERNS) {
    if (pat.test(clean)) {
      throw new Error("PROMPT_INJECTION_DETECTED");
    }
  }
  return clean;
}

async function callGemini(prompt: string, maxTokens = 300): Promise<AIProviderResult | null> {
  if (!env.GEMINI_API_KEY) return null;
  const start = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: maxTokens, temperature: 0.3 },
      }),
    });
    if (!res.ok) {
      logger.warn({ status: res.status, model: env.GEMINI_MODEL }, "Gemini API returned non-OK status");
      return null;
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { totalTokenCount?: number };
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return null;
    return {
      text,
      provider: "gemini",
      model: env.GEMINI_MODEL,
      tokensUsed: json.usageMetadata?.totalTokenCount ?? 0,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    logger.warn({ err }, "Gemini call failed; trying fallback");
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function callGroq(prompt: string, maxTokens = 300): Promise<AIProviderResult | null> {
  if (!env.GROQ_API_KEY) return null;
  const start = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.GROQ_API_KEY}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: env.GROQ_MODEL,
        messages: [{ role: "user", content: prompt }],
        max_tokens: maxTokens,
        temperature: 0.3,
      }),
    });
    if (!res.ok) {
      logger.warn({ status: res.status, model: env.GEMINI_MODEL }, "Gemini API returned non-OK status");
      return null;
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { total_tokens?: number };
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) return null;
    return {
      text,
      provider: "groq",
      model: env.GROQ_MODEL,
      tokensUsed: json.usage?.total_tokens ?? 0,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    logger.warn({ err }, "Groq call failed");
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function runWithAIFallback(
  prompt: string,
  fallbackText: () => string,
  maxTokens = 300
): Promise<AIProviderResult> {
  const start = Date.now();
  if (env.NODE_ENV !== "test") {
    const gemini = await callGemini(prompt, maxTokens);
    if (gemini) return gemini;
    const groq = await callGroq(prompt, maxTokens);
    if (groq) return groq;
  }
  return {
    text: fallbackText(),
    provider: "grounded-fallback",
    model: "deterministic-cricket-v1",
    tokensUsed: 0,
    latencyMs: Date.now() - start,
  };
}

const BLOCKED_TERMS = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "cunt",
  "slut",
  "whore",
  "nigger",
  "faggot",
  "kill yourself",
  "kys",
  "rape",
  "terrorist",
  "scam link",
  "bit.ly/",
];

export async function moderateChatContent(content: string): Promise<{
  allowed: boolean;
  reason?: string;
}> {
  const lower = content.toLowerCase();
  for (const term of BLOCKED_TERMS) {
    if (lower.includes(term)) {
      return { allowed: false, reason: "Message violates community safety guidelines (abusive or prohibited content)." };
    }
  }
  if (/(.)\1{9,}/.test(content)) {
    return { allowed: false, reason: "Spam/repeated character flood detected." };
  }
  // Optional AI moderation if key is present and not in test mode
  if (env.GEMINI_API_KEY && env.NODE_ENV !== "test") {
    const prompt = `You are a sports chat moderator. Reply ONLY with "ALLOW" or "BLOCK: <short reason>" for this cricket fan chat message:\n"${content.replace(/"/g, "'")}"`;
    const res = await callGemini(prompt, 30);
    if (res && res.text.toUpperCase().startsWith("BLOCK")) {
      return {
        allowed: false,
        reason: res.text.replace(/^BLOCK\s*:?\s*/i, "").trim() || "Flagged by AI moderation",
      };
    }
  }
  return { allowed: true };
}

export async function generateBallCommentaryLine(ctx: {
  batterName: string;
  bowlerName: string;
  overNumber: number;
  ballInOver: number;
  batterRuns: number;
  wides: number;
  noballs: number;
  byes: number;
  legbyes: number;
  isWicket: boolean;
  wicketKind?: string;
  teamShortName: string;
  totalRuns: number;
  totalWickets: number;
  useLLM?: boolean;
}): Promise<AIProviderResult> {
  const fallback = () => {
    const overStr = `${ctx.overNumber}.${ctx.ballInOver}`;
    if (ctx.isWicket) {
      return `${overStr}: WICKET! ${ctx.bowlerName} strikes, ${ctx.batterName} departs (${ctx.wicketKind ?? "out"})! ${ctx.teamShortName} ${ctx.totalRuns}/${ctx.totalWickets}.`;
    }
    if (ctx.wides > 0) {
      return `${overStr}: Wide down the leg side from ${ctx.bowlerName}, ${ctx.wides} extra added.`;
    }
    if (ctx.noballs > 0) {
      return `${overStr}: No-ball! ${ctx.bowlerName} oversteps, free hit coming up.`;
    }
    if (ctx.batterRuns === 6) {
      return `${overStr}: MAXIMUM! ${ctx.batterName} launches ${ctx.bowlerName} over the ropes for SIX!`;
    }
    if (ctx.batterRuns === 4) {
      return `${overStr}: FOUR! Crisp boundary by ${ctx.batterName} off ${ctx.bowlerName}.`;
    }
    if (ctx.batterRuns === 0 && ctx.byes === 0 && ctx.legbyes === 0) {
      return `${overStr}: Dot ball, tight line from ${ctx.bowlerName} to ${ctx.batterName}.`;
    }
    return `${overStr}: ${ctx.batterName} works ${ctx.bowlerName} for ${ctx.batterRuns} run${ctx.batterRuns === 1 ? "" : "s"}. ${ctx.teamShortName} ${ctx.totalRuns}/${ctx.totalWickets}.`;
  };

  if (ctx.useLLM === false) {
    return {
      text: fallback(),
      provider: "grounded-fallback",
      model: "deterministic-cricket-v1",
      tokensUsed: 0,
      latencyMs: 0,
    };
  }

  const prompt = `Write ONE concise, exciting cricket broadcast commentary line (max 22 words) for this ball. Do not invent any facts beyond what is given:
Over ${ctx.overNumber}.${ctx.ballInOver}, Bowler: ${ctx.bowlerName}, Batter: ${ctx.batterName}, BatterRuns: ${ctx.batterRuns}, Wides: ${ctx.wides}, NoBalls: ${ctx.noballs}, Wicket: ${ctx.isWicket ? ctx.wicketKind ?? "out" : "No"}, Score: ${ctx.teamShortName} ${ctx.totalRuns}/${ctx.totalWickets}.`;

  return runWithAIFallback(prompt, fallback, 60);
}

export async function askMatchGrounded(
  matchId: string,
  rawQuestion: string,
  userId?: string
): Promise<{
  answer: string;
  grounded: boolean;
  facts: Record<string, unknown>;
  provider: string;
  model: string;
}> {
  let question: string;
  try {
    question = sanitizeUserPrompt(rawQuestion);
  } catch {
    return {
      answer: "I can only answer verified cricket questions about this match.",
      grounded: false,
      facts: {},
      provider: "security-guard",
      model: "prompt-guard-v1",
    };
  }

  const match = await prisma.match.findUnique({
    where: { id: matchId },
    include: {
      teamA: { select: { name: true, shortName: true } },
      teamB: { select: { name: true, shortName: true } },
      winnerTeam: { select: { name: true, shortName: true } },
      competition: { select: { name: true } },
      venue: { select: { name: true, city: true } },
      innings: {
        orderBy: { inningsNumber: "asc" },
        include: {
          battingTeam: { select: { name: true, shortName: true } },
          battingCards: {
            orderBy: { runs: "desc" },
            include: { player: { select: { name: true } } },
          },
          bowlingCards: {
            orderBy: [{ wickets: "desc" }, { runsConceded: "asc" }],
            include: { player: { select: { name: true } } },
          },
          wickets: {
            orderBy: { wicketNo: "desc" },
            take: 3,
            include: { playerOut: { select: { name: true } } },
          },
        },
      },
    },
  });

  if (!match) {
    return {
      answer: "Match not found in the database.",
      grounded: false,
      facts: {},
      provider: "grounded-fallback",
      model: "deterministic-cricket-v1",
    };
  }

  const allBatters = match.innings.flatMap((inn) =>
    inn.battingCards.map((b) => ({
      name: b.player.name,
      team: inn.battingTeam.shortName,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      strikeRate: b.strikeRate,
      isNotOut: b.isNotOut,
    }))
  );
  allBatters.sort((a, b) => b.runs - a.runs);
  const topScorer = allBatters[0] ?? null;

  const allBowlers = match.innings.flatMap((inn) =>
    inn.bowlingCards.map((bw) => ({
      name: bw.player.name,
      wickets: bw.wickets,
      runsConceded: bw.runsConceded,
      overs: bw.overs,
      economy: bw.economy,
    }))
  );
  allBowlers.sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded);
  const bestBowler = allBowlers[0] ?? null;

  const latestInnings = match.innings[match.innings.length - 1] ?? null;
  const currentRunRate =
    latestInnings && latestInnings.totalOvers > 0
      ? Number(
          (
            latestInnings.totalRuns /
            (Math.floor(latestInnings.totalOvers) +
              ((latestInnings.totalOvers % 1) * 10) / 6)
          ).toFixed(2)
        )
      : 0;

  const facts = {
    match: `${match.teamA.name} vs ${match.teamB.name}`,
    competition: match.competition.name,
    status: match.status,
    outcome: match.outcomeText,
    innings: match.innings.map((i) => ({
      inningsNumber: i.inningsNumber,
      team: i.battingTeam.shortName,
      score: `${i.totalRuns}/${i.totalWickets}`,
      overs: i.totalOvers,
      targetRuns: i.targetRuns,
    })),
    topScorer,
    bestBowler,
    currentRunRate,
  };

  // Check if question is completely off-topic (non-cricket)
  const qLower = question.toLowerCase();
  const cricketSignals = [
    "score", "scorer", "run", "wicket", "bowler", "batter", "batsman", "over",
    "rate", "winner", "won", "team", "match", "innings", "partnership", "six",
    "four", "highest", "best", "top", "target", "status",
    "venue", "toss", "player", "compare", "summary", "cricket",
  ];
  if (!cricketSignals.some((w) => qLower.includes(w))) {
    return {
      answer:
        "I can only answer verified cricket questions grounded in this match's database records (scores, top scorers, bowlers, run rates, wickets, and match outcome).",
      grounded: false,
      facts,
      provider: "grounded-fallback",
      model: "deterministic-cricket-v1",
    };
  }

  const deterministicAnswer = () => {
    if (qLower.includes("top scorer") || qLower.includes("highest score") || qLower.includes("most runs")) {
      if (!topScorer) return "No batting records are available yet for this match.";
      return `${topScorer.name} (${topScorer.team}) is the top scorer with ${topScorer.runs} runs off ${topScorer.balls} balls (${topScorer.fours} fours, ${topScorer.sixes} sixes, SR ${topScorer.strikeRate}).`;
    }
    if (qLower.includes("best bowler") || qLower.includes("most wickets") || qLower.includes("wickets")) {
      if (!bestBowler) return "No bowling records are available yet for this match.";
      return `${bestBowler.name} is the leading bowler with ${bestBowler.wickets}/${bestBowler.runsConceded} in ${bestBowler.overs} overs (Econ ${bestBowler.economy}).`;
    }
    if (qLower.includes("run rate")) {
      if (!latestInnings) return "No innings data available yet.";
      return `${latestInnings.battingTeam.shortName} are scoring at a run rate of ${currentRunRate} (${latestInnings.totalRuns}/${latestInnings.totalWickets} in ${latestInnings.totalOvers} overs).`;
    }
    if (qLower.includes("score") || qLower.includes("status") || qLower.includes("summary")) {
      const scoreParts = match.innings.map(
        (i) => `${i.battingTeam.shortName}: ${i.totalRuns}/${i.totalWickets} (${i.totalOvers} ov)`
      );
      const base = `${match.teamA.name} vs ${match.teamB.name} (${match.status}). ${scoreParts.join(" | ")}.`;
      return match.outcomeText ? `${base} Result: ${match.outcomeText}.` : base;
    }
    // General grounded summary
    const scoreParts = match.innings.map(
      (i) => `${i.battingTeam.shortName} ${i.totalRuns}/${i.totalWickets} (${i.totalOvers} ov)`
    );
    return `${match.teamA.name} vs ${match.teamB.name} (${match.competition.name}): ${scoreParts.join(" | ")}. Top scorer: ${topScorer ? `${topScorer.name} (${topScorer.runs})` : "N/A"}. Best bowler: ${bestBowler ? `${bestBowler.name} (${bestBowler.wickets}/${bestBowler.runsConceded})` : "N/A"}.`;
  };

  const prompt = `You are Krikbuzz Live's factual cricket assistant. Answer the user's question using ONLY the verified database JSON below. Never invent any numbers, players, or outcomes. If the data is not in the JSON, say it is unavailable.
VERIFIED_MATCH_DATA:
${JSON.stringify(facts)}

USER_QUESTION: ${question}`;

  const aiResult = await runWithAIFallback(prompt, deterministicAnswer, 220);

  await prisma.aIInteraction
    .create({
      data: {
        userId: userId ?? null,
        matchId,
        mode: "ask_match",
        question,
        answer: aiResult.text,
        groundedData: facts as object,
        provider: aiResult.provider,
        model: aiResult.model,
        tokensUsed: aiResult.tokensUsed,
        latencyMs: aiResult.latencyMs,
      },
    })
    .catch((err) => logger.warn({ err }, "Failed to log AIInteraction"));

  return {
    answer: aiResult.text,
    grounded: true,
    facts,
    provider: aiResult.provider,
    model: aiResult.model,
  };
}
