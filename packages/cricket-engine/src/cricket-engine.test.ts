import { describe, it, expect } from "vitest";
import {
  calculateRequiredRunRate,
  calculateRunRate,
  calculateWinProbability,
  getFormatOversLimit,
  getPredictionBucket,
  isLegalDelivery,
  oversDisplayFromLegalBalls,
  oversFromLegalBalls,
  reconstructInnings,
  scorePredictionBucket,
  shouldRotateStrike,
} from "./index.js";

describe("Cricket Domain Engine", () => {
  it("computes format overs limits accurately", () => {
    expect(getFormatOversLimit("T20")).toBe(20);
    expect(getFormatOversLimit("ODI")).toBe(50);
    expect(getFormatOversLimit("T10")).toBe(10);
    expect(getFormatOversLimit("TEST")).toBeNull();
  });

  it("identifies legal deliveries and formats overs", () => {
    expect(isLegalDelivery({ wides: 0, noballs: 0 })).toBe(true);
    expect(isLegalDelivery({ wides: 1, noballs: 0 })).toBe(false);
    expect(isLegalDelivery({ wides: 0, noballs: 1 })).toBe(false);

    expect(oversFromLegalBalls(0)).toBe(0);
    expect(oversFromLegalBalls(6)).toBe(1);
    expect(oversFromLegalBalls(7)).toBe(1.1);
    expect(oversDisplayFromLegalBalls(11)).toBe("1.5");
    expect(oversDisplayFromLegalBalls(12)).toBe("2.0");
  });

  it("calculates run rate and required run rate", () => {
    expect(calculateRunRate(60, 36)).toBe(10);
    expect(calculateRunRate(45, 30)).toBe(9);
    expect(calculateRequiredRunRate(180, 120, 90, 20)).toBe(12);
    expect(calculateRequiredRunRate(180, 180, 90, 20)).toBe(0);
  });

  it("rotates strike correctly on odd runs and end of over", () => {
    expect(shouldRotateStrike({ batterRuns: 1 }, false)).toBe(true);
    expect(shouldRotateStrike({ batterRuns: 2 }, false)).toBe(false);
    expect(shouldRotateStrike({ batterRuns: 1 }, true)).toBe(false);
    expect(shouldRotateStrike({ batterRuns: 2 }, true)).toBe(true);
    expect(shouldRotateStrike({ batterRuns: 0, legbyes: 1 }, false)).toBe(true);
  });

  it("buckets and scores predictions accurately", () => {
    expect(getPredictionBucket(0)).toBe("0-5");
    expect(getPredictionBucket(5)).toBe("0-5");
    expect(getPredictionBucket(6)).toBe("6-10");
    expect(getPredictionBucket(10)).toBe("6-10");
    expect(getPredictionBucket(11)).toBe("11+");

    expect(scorePredictionBucket("6-10", "6-10")).toEqual({
      points: 10,
      isExact: true,
      isAdjacent: false,
    });
    expect(scorePredictionBucket("0-5", "6-10")).toEqual({
      points: 3,
      isExact: false,
      isAdjacent: true,
    });
    expect(scorePredictionBucket("0-5", "11+")).toEqual({
      points: 0,
      isExact: false,
      isAdjacent: false,
    });
  });

  it("reconstructs an innings with extras, wickets, partnerships, and strike rotation", () => {
    const result = reconstructInnings(
      [
        {
          sequenceNo: 1,
          overNumber: 0,
          ballInOver: 1,
          batterId: "p1",
          batterName: "Batter One",
          nonStrikerId: "p2",
          nonStrikerName: "Batter Two",
          bowlerId: "b1",
          bowlerName: "Bowler One",
          batterRuns: 4,
        },
        {
          sequenceNo: 2,
          overNumber: 0,
          ballInOver: 2,
          batterId: "p1",
          batterName: "Batter One",
          nonStrikerId: "p2",
          nonStrikerName: "Batter Two",
          bowlerId: "b1",
          bowlerName: "Bowler One",
          batterRuns: 0,
          wides: 1,
        },
        {
          sequenceNo: 3,
          overNumber: 0,
          ballInOver: 2,
          batterId: "p1",
          batterName: "Batter One",
          nonStrikerId: "p2",
          nonStrikerName: "Batter Two",
          bowlerId: "b1",
          bowlerName: "Bowler One",
          batterRuns: 1,
        },
        {
          sequenceNo: 4,
          overNumber: 0,
          ballInOver: 3,
          batterId: "p2",
          batterName: "Batter Two",
          nonStrikerId: "p1",
          nonStrikerName: "Batter One",
          bowlerId: "b1",
          bowlerName: "Bowler One",
          batterRuns: 0,
          isWicket: true,
          wicketKind: "bowled",
          playerOutId: "p2",
          playerOutName: "Batter Two",
        },
      ],
      { oversLimit: 20, targetRuns: 150 }
    );

    expect(result.totalRuns).toBe(6);
    expect(result.totalWickets).toBe(1);
    expect(result.legalBalls).toBe(3);
    expect(result.oversDisplay).toBe("0.3");
    expect(result.extras.wides).toBe(1);
    expect(result.extras.total).toBe(1);
    expect(result.fallOfWickets).toHaveLength(1);
    expect(result.partnerships).toHaveLength(1);
    expect(result.partnerships[0].runs).toBe(6);
    expect(result.bowlers[0].wickets).toBe(1);
    expect(result.bowlers[0].runsConceded).toBe(6);
  });

  it("calculates deterministic win probability and projected score", () => {
    const inn1 = calculateWinProbability({
      inningsNumber: 1,
      totalRuns: 90,
      totalWickets: 1,
      legalBalls: 60,
      oversLimit: 20,
    });
    expect(inn1.teamAPct + inn1.teamBPct).toBe(100);
    expect(inn1.projectedScore).toBeGreaterThan(150);

    const inn2Won = calculateWinProbability({
      inningsNumber: 2,
      totalRuns: 170,
      totalWickets: 4,
      legalBalls: 110,
      oversLimit: 20,
      targetRuns: 165,
    });
    expect(inn2Won.teamBPct).toBe(100);
    expect(inn2Won.teamAPct).toBe(0);
  });
});
