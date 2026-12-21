import { Router } from "express";
import { z } from "zod";
import { prisma } from "@krikbuzz/db";
import { optionalAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { runWithAIFallback, sanitizeUserPrompt } from "../services/aiService.js";
import { AppError } from "../middleware/errorHandler.js";

const router = Router();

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
    const ai = await runWithAIFallback(prompt, fallback, 180);
    res.json({ topic: cleanTopic, explanation: ai.text, provider: ai.provider });
  } catch (err) {
    next(err);
  }
});

export default router;
