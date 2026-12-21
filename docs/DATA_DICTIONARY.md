# Data Dictionary — KRIKBUZZ LIVE

| Entity | Field | Type | Description |
| --- | --- | --- | --- |
| `Match` | `id` | String | Primary identifier (`"demo"` for always-live match) |
| `Match` | `status` | Enum | `UPCOMING`, `LIVE`, `COMPLETED`, `ABANDONED`, `NO_RESULT` |
| `Delivery` | `matchSeq` | Int | Monotonic match-wide sequence number used for `since=<seq>` replay |
| `Delivery` | `overNumber` | Int | Zero-indexed over number (`0` = 1st over) |
| `Prediction` | `bucket` | String | Predicted runs in over: `"0-5"`, `"6-10"`, or `"11+"` |
| `Prediction` | `pointsAwarded` | Int | `10` exact, `3` adjacent, `0` miss |
| `ChatMessage` | `isBlocked` | Boolean | `true` if blocked by moderation (never broadcast) |
