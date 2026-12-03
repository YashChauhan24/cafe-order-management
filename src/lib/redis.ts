import "server-only";

import Redis from "ioredis";

let connection: Redis | undefined;
let rateLimitConnection: Redis | undefined;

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

export function getRateLimitRedisConnection(): Redis {
  if (rateLimitConnection) {
    return rateLimitConnection;
  }

  const url = process.env.REDIS_URL;
  if (!url) {
    throw new Error("Missing required environment variable: REDIS_URL");
  }

  rateLimitConnection = new Redis(url, {
    connectTimeout: 3000,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
  });
  return rateLimitConnection;
}
