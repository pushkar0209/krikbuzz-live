import { EventEmitter } from "node:events";
import { Redis } from "ioredis";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";
import { getRedisClient } from "../config/redis.js";

export interface MatchBroadcastEvent {
  type: "ball" | "commentary" | "chat" | "prediction_settled" | "match_status" | "notification";
  seq?: number;
  matchId: string;
  data: Record<string, unknown>;
}

const CHANNEL = "krikbuzz:match:events";
const bus = new EventEmitter();
bus.setMaxListeners(500);

let subscriber: Redis | null = null;
let pubSubReady = false;

export async function initEventBus(): Promise<void> {
  const redis = getRedisClient();
  if (!redis || !env.REDIS_URL || env.NODE_ENV === "test") {
    return;
  }
  try {
    subscriber = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      retryStrategy: () => null,
      lazyConnect: true,
    });
    subscriber.on("error", () => {
      pubSubReady = false;
    });
    await subscriber.connect();
    await subscriber.subscribe(CHANNEL);
    subscriber.on("message", (channel, message) => {
      if (channel !== CHANNEL) return;
      try {
        const parsed = JSON.parse(message) as MatchBroadcastEvent;
        bus.emit(`match:${parsed.matchId}`, parsed);
      } catch {
        // Ignore malformed pub/sub message
      }
    });
    pubSubReady = true;
    logger.info("Redis Pub/Sub event bus initialized");
  } catch {
    pubSubReady = false;
    logger.warn("Redis Pub/Sub unavailable; using local event bus");
  }
}

export async function publishMatchEvent(event: MatchBroadcastEvent): Promise<void> {
  const redis = getRedisClient();
  if (pubSubReady && redis) {
    try {
      await redis.publish(CHANNEL, JSON.stringify(event));
      return;
    } catch {
      // Fall back to local emit
    }
  }
  bus.emit(`match:${event.matchId}`, event);
}

export function subscribeMatchEvents(
  matchId: string,
  handler: (event: MatchBroadcastEvent) => void
): () => void {
  const key = `match:${matchId}`;
  bus.on(key, handler);
  return () => {
    bus.off(key, handler);
  };
}
