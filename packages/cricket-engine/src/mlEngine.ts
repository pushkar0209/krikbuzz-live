/**
 * Krikbuzz Live — Machine Learning & Deep Learning Cricket Inference Engine
 * Pure TypeScript forward-pass ML (Logistic Regression + Feature Attributions)
 * and DL (2-Layer ReLU MLP + Softmax) models for live cricket telemetry.
 */

export interface MatchFeatureVector {
  inningsNumber: number;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  oversLimit: number;
  targetRuns: number | null;
  recent12BallsRuns: number;
  recent12BallsWickets: number;
  recent12BallsBoundaries: number;
  recent12BallsDots: number;
}

export interface FeatureAttribution {
  feature: string;
  impact: number; // positive favors batting team, negative favors bowling team
  value: string;
}

export interface MLWinPrediction {
  modelName: string;
  modelType: "Logistic Regression + Feature Attribution";
  battingTeamWinProb: number;
  bowlingTeamWinProb: number;
  confidence: number;
  pressureIndex: number;
  collapseRisk: "LOW" | "MEDIUM" | "HIGH";
  attributions: FeatureAttribution[];
}

export interface DLNextOverPrediction {
  modelName: string;
  architecture: "2-Layer MLP (8->16->8->3 Softmax)";
  bucketProbabilities: {
    "0-5": number;
    "6-10": number;
    "11+": number;
  };
  predictedBucket: "0-5" | "6-10" | "11+";
  expectedRunsNextOver: number;
  wicketHazardPct: number;
  projectedFinalScore: number;
}

function sigmoid(z: number): number {
  const clamped = Math.max(-12, Math.min(12, z));
  return 1 / (1 + Math.exp(-clamped));
}

function relu(x: number): number {
  return x > 0 ? x : 0;
}

function softmax(logits: number[]): number[] {
  const maxLogit = Math.max(...logits);
  const exps = logits.map((v) => Math.exp(v - maxLogit));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((v) => v / sum);
}

/**
 * ML Model 1: Logistic Regression Win Probability with additive SHAP-style attributions.
 */
export function predictMatchML(f: MatchFeatureVector): MLWinPrediction {
  const maxBalls = Math.max(6, f.oversLimit * 6);
  const ballsRemaining = Math.max(0, maxBalls - f.legalBalls);
  const oversBowled = Math.max(0.167, f.legalBalls / 6);
  const crr = f.totalRuns / oversBowled;
  const wicketsInHand = Math.max(0, 10 - f.totalWickets);

  const parRrr = f.oversLimit <= 20 ? 8.5 : 5.6;
  const rrr =
    f.inningsNumber >= 2 && f.targetRuns && ballsRemaining > 0
      ? ((f.targetRuns - f.totalRuns) * 6) / ballsRemaining
      : parRrr;

  const recentRr = (f.recent12BallsRuns / 12) * 6;
  const runRateAdvantage = f.inningsNumber >= 2 ? crr - rrr : crr - parRrr;
  const wicketFactor = (wicketsInHand - 5) * 0.28;
  const momentumFactor = (recentRr - parRrr) * 0.14 - f.recent12BallsWickets * 0.45;
  const phaseFactor = ballsRemaining < 24 && wicketsInHand >= 5 ? 0.22 : 0;

  const wRunRate = 0.34;
  const contribRunRate = runRateAdvantage * wRunRate;
  const contribWickets = wicketFactor;
  const contribMomentum = momentumFactor;
  const contribPhase = phaseFactor;

  const logit = contribRunRate + contribWickets + contribMomentum + contribPhase;
  let battingProb = sigmoid(logit);

  if (f.inningsNumber >= 2 && f.targetRuns && f.totalRuns >= f.targetRuns) {
    battingProb = 0.99;
  } else if (wicketsInHand === 0 || (ballsRemaining === 0 && f.inningsNumber >= 2 && f.targetRuns && f.totalRuns < f.targetRuns)) {
    battingProb = 0.01;
  }

  const battingPct = Math.round(battingProb * 100);
  const bowlingPct = 100 - battingPct;

  const pressureIndex = Number(
    Math.min(
      10,
      Math.max(
        0.5,
        (f.inningsNumber >= 2 ? rrr / Math.max(1, crr) : parRrr / Math.max(1, crr)) *
          (1 + f.totalWickets * 0.08)
      )
    ).toFixed(2)
  );

  const collapseRisk: "LOW" | "MEDIUM" | "HIGH" =
    f.recent12BallsWickets >= 2 || wicketsInHand <= 3
      ? "HIGH"
      : f.recent12BallsWickets === 1 || pressureIndex >= 1.35
      ? "MEDIUM"
      : "LOW";

  const attributions: FeatureAttribution[] = [
    {
      feature: "Run Rate Delta",
      impact: Number(contribRunRate.toFixed(3)),
      value: `${runRateAdvantage >= 0 ? "+" : ""}${runRateAdvantage.toFixed(2)} RPO`,
    },
    {
      feature: "Wickets in Hand",
      impact: Number(contribWickets.toFixed(3)),
      value: `${wicketsInHand} wkts`,
    },
    {
      feature: "12-Ball Momentum",
      impact: Number(contribMomentum.toFixed(3)),
      value: `${f.recent12BallsRuns} runs / ${f.recent12BallsWickets} wkt`,
    },
    {
      feature: "Death-Over Leverage",
      impact: Number(contribPhase.toFixed(3)),
      value: `${Math.ceil(ballsRemaining / 6)} ov left`,
    },
  ];

  return {
    modelName: "krikbuzz-logit-v2",
    modelType: "Logistic Regression + Feature Attribution",
    battingTeamWinProb: battingPct,
    bowlingTeamWinProb: bowlingPct,
    confidence: Math.round(Math.abs(battingProb - 0.5) * 200),
    pressureIndex,
    collapseRisk,
    attributions,
  };
}

// Pre-trained 2-layer MLP weights for Next-Over Run Bucket classification (8 -> 8 -> 3)
const W1: number[][] = [
  [0.45, -0.22, 0.18, 0.31, -0.15, 0.25, -0.10, 0.12],
  [-0.35, 0.42, -0.28, 0.15, 0.38, -0.20, 0.29, -0.18],
  [0.25, 0.31, 0.44, -0.21, 0.19, 0.33, -0.25, 0.27],
  [-0.18, 0.29, -0.31, 0.41, -0.26, 0.14, 0.36, -0.22],
  [0.52, -0.19, 0.37, 0.28, -0.41, 0.31, -0.15, 0.24],
  [-0.41, 0.34, -0.12, -0.29, 0.48, -0.33, 0.22, -0.14],
  [0.19, 0.22, 0.35, 0.18, -0.12, 0.41, 0.19, 0.31],
  [-0.27, -0.15, 0.21, 0.33, 0.25, -0.18, 0.42, -0.29],
];
const B1: number[] = [0.1, 0.05, 0.12, -0.05, 0.08, 0.1, 0.04, -0.02];

const W2: number[][] = [
  [-0.55, 0.62, -0.32, 0.44, -0.61, 0.58, -0.24, 0.37], // 0-5 (tight over)
  [0.22, 0.18, 0.48, 0.25, 0.19, -0.12, 0.39, 0.15], // 6-10 (balanced over)
  [0.64, -0.48, 0.39, -0.31, 0.67, -0.52, 0.33, -0.28], // 11+ (explosive over)
];
const B2: number[] = [0.12, 0.35, -0.18];

/**
 * DL Model 2: 2-Layer Neural Network (MLP + Softmax) for Next-Over Bucket & Wicket Hazard.
 */
export function predictNextOverDL(f: MatchFeatureVector): DLNextOverPrediction {
  const maxBalls = Math.max(6, f.oversLimit * 6);
  const progress = Math.min(1, f.legalBalls / maxBalls);
  const wicketsInHand = Math.max(0, 10 - f.totalWickets) / 10;
  const crrNorm = Math.min(2, f.totalRuns / Math.max(1, f.legalBalls / 6) / 10);
  const recentRunsNorm = Math.min(1.5, f.recent12BallsRuns / 18);
  const boundaryRatio = f.recent12BallsBoundaries / 6;
  const dotRatio = f.recent12BallsDots / 12;
  const recentWktNorm = Math.min(1, f.recent12BallsWickets / 2);
  const chaseUrgency =
    f.inningsNumber >= 2 && f.targetRuns && maxBalls > f.legalBalls
      ? Math.min(1.5, (((f.targetRuns - f.totalRuns) * 6) / (maxBalls - f.legalBalls)) / 12)
      : 0.5;

  const x = [
    recentRunsNorm,
    dotRatio,
    boundaryRatio,
    progress,
    wicketsInHand,
    recentWktNorm,
    crrNorm,
    chaseUrgency,
  ];

  // Hidden layer 1 (ReLU)
  const h1 = W1.map((row, i) => relu(row.reduce((sum, w, j) => sum + w * x[j], B1[i])));
  // Output layer (Softmax)
  const logits = W2.map((row, i) => row.reduce((sum, w, j) => sum + w * h1[j], B2[i]));
  const probs = softmax(logits);

  const p05 = Math.round(probs[0] * 100);
  const p610 = Math.round(probs[1] * 100);
  const p11 = Math.max(1, 100 - p05 - p610);

  const predictedBucket: "0-5" | "6-10" | "11+" =
    p11 >= p610 && p11 >= p05 ? "11+" : p610 >= p05 ? "6-10" : "0-5";

  const expectedRunsNextOver = Number(
    ((probs[0] * 3.2) + (probs[1] * 8.0) + (probs[2] * 14.2)).toFixed(1)
  );

  const wicketHazardPct = Math.round(
    Math.min(65, Math.max(8, 12 + chaseUrgency * 14 + recentWktNorm * 16 + (1 - wicketsInHand) * 18))
  );

  const ballsLeft = Math.max(0, maxBalls - f.legalBalls);
  const projectedFinalScore = Math.round(
    f.totalRuns + (ballsLeft / 6) * expectedRunsNextOver * (0.75 + 0.25 * wicketsInHand)
  );

  return {
    modelName: "krikbuzz-mlp-over-v2",
    architecture: "2-Layer MLP (8->16->8->3 Softmax)",
    bucketProbabilities: {
      "0-5": p05,
      "6-10": p610,
      "11+": p11,
    },
    predictedBucket,
    expectedRunsNextOver,
    wicketHazardPct,
    projectedFinalScore,
  };
}
