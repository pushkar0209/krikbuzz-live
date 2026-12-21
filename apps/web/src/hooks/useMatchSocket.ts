"use client";

import { useEffect, useRef, useState } from "react";
import { API_URL } from "@/lib/api";

export interface LiveBallEvent {
  id: string;
  seq: number;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  batter: string;
  bowler: string;
  nonStriker: string;
  batterRuns: number;
  extrasRuns: number;
  totalRuns: number;
  wides: number;
  noballs: number;
  byes: number;
  legbyes: number;
  isFour: boolean;
  isSix: boolean;
  isWicket: boolean;
  teamShortName?: string;
  score?: string;
  overs?: number;
  commentary?: string | null;
}

export interface LiveChatEvent {
  id: string;
  content: string;
  user: { id: string; username: string; displayName: string; role: string };
  reactions?: Record<string, number>;
  createdAt: string;
}

export function useMatchSocket(matchId: string, enabled = true) {
  const [connected, setConnected] = useState(false);
  const [balls, setBalls] = useState<LiveBallEvent[]>([]);
  const [commentaries, setCommentaries] = useState<Record<number, string>>({});
  const [chatMessages, setChatMessages] = useState<LiveChatEvent[]>([]);
  const lastSeqRef = useRef(0);
  const seenSeqsRef = useRef(new Set<number>());

  useEffect(() => {
    if (!enabled || !matchId) return;

    let ws: WebSocket | null = null;
    let closedByUser = false;
    let retryMs = 1000;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const wsBase =
      process.env.NEXT_PUBLIC_WS_URL ||
      API_URL.replace(/^http/, "ws").replace(/\/$/, "") + "/ws";

    const connect = () => {
      const separator = wsBase.includes("?") ? "&" : "?";
      const url = `${wsBase}${separator}matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        setConnected(true);
        retryMs = 1000;
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "ball" && typeof msg.seq === "number") {
            if (seenSeqsRef.current.has(msg.seq)) return;
            seenSeqsRef.current.add(msg.seq);
            lastSeqRef.current = Math.max(lastSeqRef.current, msg.seq);
            const ball: LiveBallEvent = { seq: msg.seq, ...msg.data };
            setBalls((prev) => [...prev.slice(-149), ball]);
            if (ball.commentary) {
              setCommentaries((prev) => ({ ...prev, [msg.seq]: ball.commentary! }));
            }
          } else if (msg.type === "commentary" && typeof msg.seq === "number") {
            setCommentaries((prev) => ({ ...prev, [msg.seq]: msg.data?.text ?? "" }));
          } else if (msg.type === "chat" && msg.data?.id) {
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.data.id)) return prev;
              return [...prev.slice(-99), msg.data as LiveChatEvent];
            });
          }
        } catch {
          // ignore invalid frame
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!closedByUser) {
          reconnectTimer = setTimeout(() => {
            retryMs = Math.min(retryMs * 2, 15000);
            connect();
          }, retryMs);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [matchId, enabled]);

  return { connected, balls, commentaries, chatMessages, setChatMessages };
}
