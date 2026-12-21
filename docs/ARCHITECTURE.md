# Architecture — KRIKBUZZ LIVE

```mermaid
flowchart LR
  Web["Next.js 15 PWA (Vercel)"] -->|REST + JWT| API["Express API + WS (Render)"]
  Web -->|WebSocket /ws| API
  API --> PG["PostgreSQL (Neon)"]
  API <-->|Pub/Sub & Rate Limit| Redis["Redis (Upstash)"]
  Worker["Background Worker (Render)"] --> PG
  Worker -->|Pub/Sub| Redis
  API -->|Primary| Gemini["Google Gemini API"]
  API -->|Fallback| Groq["Groq API"]
```

## Horizontal Scaling Architecture (100,000 Concurrent Users Readiness)
*Note: The following describes the architectural design for 100k concurrent users; local verification proved 50 concurrent WebSocket clients at 166 ms p99 latency.*
1. **Load Balancer**: Sticky-session or stateless WebSocket-capable L7 load balancer (ALB / Cloudflare / Render) distributing `/ws` connections across multiple `apps/api` instances.
2. **Redis Pub/Sub Fan-Out**: `apps/api/src/services/eventBus.ts` publishes match events to `krikbuzz:match:events` so all API instances fan out to their local WebSocket clients.
3. **Database Scaling**: Read replicas for historical match/player queries; primary handles transactional ball writes, predictions, and chat. Connection pooling via Prisma + PgBouncer/Neon pooler.
4. **Event Retention & Backpressure**: Persist deliveries in PostgreSQL (`matchSeq` indexed), replay up to 500 missed balls per reconnect, and bound per-socket buffers.
5. **Async AI Decoupling**: Ball persistence and WebSocket broadcast never wait on LLM latency; AI commentary runs asynchronously after broadcast.
