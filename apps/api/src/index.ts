import http from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./config/logger.js";
import { initRedis } from "./config/redis.js";
import { initEventBus } from "./services/eventBus.js";
import { attachWebSocketServer } from "./websocket/wsServer.js";
import { ensureDemoMatchExists, startDemoSimulatorLoop } from "./services/demoSimulator.js";
import { bootstrapProductionDataIfEmpty } from "./services/bootstrapData.js";

async function bootstrap() {
  await initRedis();
  await initEventBus();
  await ensureDemoMatchExists();

  const app = createApp();
  const server = http.createServer(app);

  attachWebSocketServer(server);

  if (process.env.SIMULATOR_IN_API !== "false") {
    await startDemoSimulatorLoop();
  }

  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, "Krikbuzz Live API listening");
    void bootstrapProductionDataIfEmpty();
  });
}

bootstrap().catch((err) => {
  logger.fatal({ err }, "Failed to start Krikbuzz Live API");
  process.exit(1);
});
