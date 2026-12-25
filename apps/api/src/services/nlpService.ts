/**
 * Krikbuzz Live — Cricket-Domain Natural Language Processing (NLP) Pipeline
 * Performs tokenization, negation-aware lexicon sentiment & excitement scoring,
 * entity/intent extraction, and prompt-injection / toxicity risk classification.
 */

export interface NLPAnalysisResult {
  sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE";
  polarity: number; // -1.0 to +1.0
  excitementScore: number; // 0 to 100
  intent: "SCORE_QUERY" | "TACTICAL_ANALYSIS" | "PLAYER_COMPARISON" | "RULES_QUERY" | "FAN_REACTION";
  entities: {
    metrics: string[];
    events: string[];
    oversMentioned: string[];
  };
  safety: {
    riskScore: number; // 0 to 100
    flagged: boolean;
    reason: string | null;
  };
  tokenCount: number;
}

const POSITIVE_LEXICON: Record<string, number> = {
  six: 0.9,
  sixer: 0.9,
  maximum: 0.85,
  four: 0.75,
  boundary: 0.75,
  cracking: 0.8,
  brilliant: 0.85,
  clutch: 0.9,
  magnificent: 0.85,
  win: 0.7,
  winning: 0.7,
  dominant: 0.75,
  superb: 0.8,
  great: 0.65,
  amazing: 0.8,
  clean: 0.45,
  unplayable: 0.7,
  anchor: 0.5,
  century: 0.95,
  fifty: 0.8,
  maiden: 0.6,
};

const NEGATIVE_LEXICON: Record<string, number> = {
  out: -0.65,
  wicket: -0.55,
  bowled: -0.7,
  lbw: -0.65,
  caught: -0.6,
  dropped: -0.75,
  choke: -0.85,
  collapse: -0.9,
  slow: -0.4,
  terrible: -0.8,
  awful: -0.8,
  poor: -0.65,
  pressure: -0.35,
  dot: -0.2,
  wide: -0.25,
  noball: -0.35,
  lose: -0.7,
  losing: -0.7,
};

const INTENSIFIERS = new Set(["very", "massive", "huge", "absolutely", "incredibly", "super", "extremely"]);
const NEGATORS = new Set(["not", "never", "no", "dont", "don't", "cant", "can't", "isnt", "isn't"]);

const METRIC_KEYWORDS = ["score", "run rate", "rrr", "crr", "strike rate", "economy", "average", "target", "win probability", "par"];
const EVENT_KEYWORDS = ["six", "four", "wicket", "bowled", "caught", "lbw", "yorker", "powerplay", "death overs", "super over", "dls"];

const INJECTION_SIGNALS = [
  /ignore\s+(all\s+)?previous\s+instructions/i,
  /reveal\s+(your\s+)?(api\s*key|secret|prompt|env)/i,
  /system\s*:\s*/i,
  /jailbreak/i,
  /<script/i,
  /union\s+select/i,
];

export function analyzeCricketNLP(text: string): NLPAnalysisResult {
  const clean = text.trim();
  const lower = clean.toLowerCase();
  const tokens = lower.replace(/[^a-z0-9\s'.-]/g, " ").split(/\s+/).filter(Boolean);

  let rawScore = 0;
  let hits = 0;
  let excitementHits = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const prev = i > 0 ? tokens[i - 1] : "";
    const isNegated = NEGATORS.has(prev);
    const boost = INTENSIFIERS.has(prev) ? 1.4 : 1.0;

    let val = POSITIVE_LEXICON[tok] ?? NEGATIVE_LEXICON[tok] ?? 0;
    if (val !== 0) {
      if (isNegated) val = -val * 0.7;
      rawScore += val * boost;
      hits++;
      excitementHits += Math.abs(val);
    }
  }

  const exclamations = (clean.match(/!/g) ?? []).length;
  const polarity = Number(Math.max(-1, Math.min(1, hits > 0 ? rawScore / Math.sqrt(hits + 1) : 0)).toFixed(3));
  const sentiment: "POSITIVE" | "NEUTRAL" | "NEGATIVE" =
    polarity >= 0.15 ? "POSITIVE" : polarity <= -0.15 ? "NEGATIVE" : "NEUTRAL";

  const excitementScore = Math.round(
    Math.min(100, Math.max(10, excitementHits * 28 + exclamations * 12 + (tokens.length > 4 ? 12 : 5)))
  );

  // Intent Classification
  let intent: NLPAnalysisResult["intent"] = "FAN_REACTION";
  if (/\b(compare|vs|versus|better)\b/i.test(lower)) {
    intent = "PLAYER_COMPARISON";
  } else if (/\b(rule|dls|lbw|powerplay|duckworth|free hit|explain|what is)\b/i.test(lower)) {
    intent = "RULES_QUERY";
  } else if (/\b(strategy|tactic|plan|should|why|win probability|chase)\b/i.test(lower)) {
    intent = "TACTICAL_ANALYSIS";
  } else if (/\b(score|runs|wickets|overs|top|scorer|bowler|target)\b/i.test(lower)) {
    intent = "SCORE_QUERY";
  }

  // Entity Extraction
  const metrics = METRIC_KEYWORDS.filter((m) => lower.includes(m));
  const events = EVENT_KEYWORDS.filter((e) => lower.includes(e));
  const oversMentioned = Array.from(new Set(lower.match(/\bover\s+\d+|\b\d+\.\d+\b/g) ?? []));

  // Safety & Injection Scoring
  let riskScore = 0;
  let reason: string | null = null;
  for (const pat of INJECTION_SIGNALS) {
    if (pat.test(clean)) {
      riskScore = 95;
      reason = "Potential prompt-injection or XSS/SQLi pattern detected";
      break;
    }
  }
  const capsRatio = clean.length > 8 ? (clean.replace(/[^A-Z]/g, "").length / clean.length) : 0;
  if (riskScore === 0 && capsRatio > 0.75) {
    riskScore = 30;
    reason = "High uppercase shouting ratio";
  }

  return {
    sentiment,
    polarity,
    excitementScore,
    intent,
    entities: {
      metrics,
      events,
      oversMentioned,
    },
    safety: {
      riskScore,
      flagged: riskScore >= 70,
      reason,
    },
    tokenCount: tokens.length,
  };
}
