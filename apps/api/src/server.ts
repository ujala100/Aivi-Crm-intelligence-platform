import { getEnv } from "./config/env.js";
import { closePool } from "./db/pool.js";
import { createApp } from "./app.js";

const env = getEnv();
const app = createApp();

const server = app.listen(env.API_PORT, env.API_HOST, () => {
  console.log(`AIVI Revenue OS v4.0 API listening on http://${env.API_HOST}:${env.API_PORT}`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
