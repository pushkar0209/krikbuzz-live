import http from "node:http";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import WebSocket from "ws";
import { createApp } from "../app.js";
import { attachWebSocketServer, closeWebSocketServer } from "../websocket/wsServer.js";
import { ensureDemoMatchExists } from "../services/demoSimulator.js";
import { prisma } from "@krikbuzz/db";

const app = createApp();
let server: http.Server;
let port: number;
let fanToken: string;
let adminToken: string;
const uniqueSuffix = Date.now();

describe("Krikbuzz Live — Realtime, Simulator, Predictions, Chat, AI & Admin", () => {
  beforeAll(async () => {
    await ensureDemoMatchExists();
    server = http.createServer(app);
    attachWebSocketServer(server);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        port = typeof addr === "object" && addr ? addr.port : 4001;
        resolve();
      });
    });

    // Signup fan via required /api/auth/signup contract
    const fanRes = await request(app)
      .post("/api/auth/signup")
      .send({
        email: `rt_fan_${uniqueSuffix}@example.com`,
        password: "SecurePassword123!",
        name: "Realtime Fan",
        role: "ADMIN", // Should be ignored; must remain FAN
      });
    expect(fanRes.status).toBe(201);
    expect(fanRes.body.token).toBeTruthy();
    expect(fanRes.body.user.role).toBe("FAN");
    fanToken = fanRes.body.token;

    // Login seeded admin via required /api/auth/login
    const adminRes = await request(app)
      .post("/api/auth/login")
      .send({
        email: process.env.ADMIN_EMAIL || "admin@krikbuzz.live",
        password: process.env.ADMIN_PASSWORD || "AdminPassword123!",
      });
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.user.role).toBe("ADMIN");
    adminToken = adminRes.body.token;
  });

  afterAll(async () => {
    closeWebSocketServer();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("GET /api/health returns 200", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("POST /api/matches/demo/simulate rejects fan (403) and allows admin (200)", async () => {
    const fanAttempt = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${fanToken}`)
      .send({ action: "step" });
    expect(fanAttempt.status).toBe(403);

    const adminAttempt = await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ action: "step" });
    expect(adminAttempt.status).toBe(200);
    expect(adminAttempt.body.ok).toBe(true);
    expect(adminAttempt.body.ball?.seq).toBeGreaterThan(0);
  });

  it("GET /api/matches/demo/balls?since=0 returns persisted balls", async () => {
    const res = await request(app).get("/api/matches/demo/balls?since=0");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.balls)).toBe(true);
    expect(res.body.balls.length).toBeGreaterThan(0);
  });

  it("WebSocket /ws?matchId=demo&since=0 replays balls and streams live ball", async () => {
    const received: Array<{ type: string; seq?: number }> = [];
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=0`);

    await new Promise<void>((resolve, reject) => {
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString());
        received.push(msg);
        if (msg.type === "CONNECTED") resolve();
      });
      ws.on("error", reject);
    });

    const replayedBalls = received.filter((m) => m.type === "ball");
    expect(replayedBalls.length).toBeGreaterThan(0);

    // Trigger another simulated ball and verify live broadcast
    const livePromise = new Promise<{ type: string; seq: number }>((resolve) => {
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "ball") resolve(msg);
      });
    });

    await request(app)
      .post("/api/matches/demo/simulate")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ action: "step" });

    const liveBall = await livePromise;
    expect(liveBall.type).toBe("ball");
    expect(liveBall.seq).toBeGreaterThan(0);
    ws.close();
  });

  it("POST /api/matches/demo/predictions enforces uniqueness and over locking", async () => {
    const sim = await prisma.simulatorState.findUnique({ where: { matchId: "demo" } });
    const futureOver = (sim?.currentOver ?? 0) + 5;
    const innings = sim?.currentInnings ?? 1;

    const first = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${fanToken}`)
      .send({ innings, over: futureOver, bucket: "6-10" });
    expect(first.status).toBe(201);

    const dup = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${fanToken}`)
      .send({ innings, over: futureOver, bucket: "0-5" });
    expect(dup.status).toBe(409);

    const locked = await request(app)
      .post("/api/matches/demo/predictions")
      .set("Authorization", `Bearer ${fanToken}`)
      .send({ innings, over: 0, bucket: "6-10" });
    expect(locked.status).toBe(400);
  });

  it("GET /api/matches/demo/leaderboard returns ranked entries", async () => {
    const res = await request(app).get("/api/matches/demo/leaderboard");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.leaderboard)).toBe(true);
  });

  it("POST /api/matches/demo/chat moderates abusive messages (422) and enforces 5/10s rate limit (429)", async () => {
    for (let i = 0; i < 4; i++) {
      const ok = await request(app)
        .post("/api/matches/demo/chat")
        .set("Authorization", `Bearer ${fanToken}`)
        .send({ content: `Great shot! #${i}` });
      expect(ok.status).toBe(201);
    }

    const blocked = await request(app)
      .post("/api/matches/demo/chat")
      .set("Authorization", `Bearer ${fanToken}`)
      .send({ content: "This is bullshit scam link bit.ly/bad" });
    expect(blocked.status).toBe(422);

    const limited = await request(app)
      .post("/api/matches/demo/chat")
      .set("Authorization", `Bearer ${fanToken}`)
      .send({ content: "6th message in 10s" });
    expect(limited.status).toBe(429);
  });

  it("POST /api/matches/demo/ask returns grounded cricket answer and refuses off-topic", async () => {
    const res = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "Who is the top scorer?" });
    expect(res.status).toBe(200);
    expect(res.body.grounded).toBe(true);
    expect(typeof res.body.answer).toBe("string");

    const offTopic = await request(app)
      .post("/api/matches/demo/ask")
      .send({ question: "What is the recipe for chocolate cake?" });
    expect(offTopic.status).toBe(200);
    expect(offTopic.body.grounded).toBe(false);
  });
});
