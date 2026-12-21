# API Documentation — KRIKBUZZ LIVE

## Required Core Contract
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Health & dependency status |
| `POST` | `/api/auth/signup` | Public | Register fan (`{ email, password, name }`) |
| `POST` | `/api/auth/login` | Public | Login (`{ email, password }` -> `{ token, user }`) |
| `GET` | `/api/matches` | Public | List matches with filters (`status`, `format`, `competition`, `q`) |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Fetch persisted balls (`{ balls: [] }`) |
| `GET` | `/api/matches/:id/leaderboard` | Public | Match prediction leaderboard |
| `POST` | `/api/matches/:id/predictions` | Fan JWT | Submit over prediction (`{ innings, over, bucket }`) |
| `POST` | `/api/matches/:id/chat` | Fan JWT | Send moderated chat message (HTTP 422 if blocked, 429 if >5/10s) |
| `POST` | `/api/matches/:id/ask` | Optional | Grounded Ask the Match (`{ question }` -> `{ answer }`) |
| `POST` | `/api/matches/:id/simulate` | Admin JWT | Control simulator (`step`, `pause`, `resume`, `reset`, `deterministic`) |
| `WS` | `/ws?matchId=<id>&since=<seq>` | Optional | Race-safe replay & live ball/commentary/chat stream |

## Additional Endpoints
- `GET /api/leaderboard/global` — Global fan standings
- `POST /api/ai/compare-players` — DB-grounded player comparison
- `POST /api/ai/rules-tutor` — Cricket rules tutor
- `GET /api/admin/overview` — Admin metrics, WS/Redis health, simulator state
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/subscribe`
