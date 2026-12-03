import "server-only";

import Redis from "ioredis";

let connection: Redis | undefined;

export function getRedisConnection(): Redis {
  if (connection) {
    return connection;
  }

  const url = process.env.REDIS_URL;
  if (!url) {
    throw new Error("Missing required environment variable: REDIS_URL");
  }

  connection = new Redis(url, { maxRetriesPerRequest: null });
  return connection;
}
