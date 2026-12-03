import "server-only";

import Redis from "ioredis";

let connection: Redis | undefined;
let rateLimitConnection: Redis | undefined;
let rateLimitReadyPromise: Promise<Redis> | undefined;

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

export async function waitForRateLimitRedisReady(): Promise<Redis> {
  const redis = getRateLimitRedisConnection();
  if (redis.status === "ready") {
    return redis;
  }
  if (rateLimitReadyPromise) {
    return rateLimitReadyPromise;
  }

  rateLimitReadyPromise = new Promise<Redis>((resolve, reject) => {
    const cleanup = () => {
      redis.off("ready", onReady);
      redis.off("error", onError);
    };
    const onReady = () => {
      cleanup();
      resolve(redis);
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };

    redis.once("ready", onReady);
    redis.once("error", onError);
    if (redis.status === "ready") {
      onReady();
    }
  }).finally(() => {
    rateLimitReadyPromise = undefined;
  });

  return rateLimitReadyPromise;
}
