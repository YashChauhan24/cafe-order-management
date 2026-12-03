import "server-only";

import Redis from "ioredis";

let connection: Redis | undefined;
let rateLimitConnection: Redis | undefined;
let rateLimitReadyPromise: Promise<Redis> | undefined;

function getRedisUrl(): string {
  const url = process.env.REDIS_URL;
  if (!url) {
    throw new Error("Missing required environment variable: REDIS_URL");
  }
  return url;
}

export function getRedisConnection(): Redis {
  if (connection) {
    return connection;
  }

  connection = new Redis(getRedisUrl(), {
    connectTimeout: 3000,
    commandTimeout: 2000,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
  });
  return connection;
}

export function createRedisSubscriber(): Redis {
  return new Redis(getRedisUrl(), {
    connectTimeout: 3000,
    commandTimeout: 5000,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
  });
}

export async function waitForRedisReady(
  redis: Redis,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    throw new Error("Redis connection wait was aborted");
  }
  if (redis.status === "ready") {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      redis.off("ready", onReady);
      redis.off("error", onError);
      redis.off("end", onEnd);
      signal?.removeEventListener("abort", onAbort);
    };
    const onReady = () => {
      cleanup();
      resolve();
    };
    const onError = (error: Error) => {
      cleanup();
      reject(error);
    };
    const onEnd = () => {
      cleanup();
      reject(new Error("Redis connection ended before becoming ready"));
    };
    const onAbort = () => {
      cleanup();
      reject(new Error("Redis connection wait was aborted"));
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Redis connection did not become ready"));
    }, 5000);

    redis.once("ready", onReady);
    redis.once("error", onError);
    redis.once("end", onEnd);
    signal?.addEventListener("abort", onAbort, { once: true });
    if (signal?.aborted) {
      onAbort();
    } else if (redis.status === "ready") {
      onReady();
    }
  });
}

export function getRateLimitRedisConnection(): Redis {
  if (rateLimitConnection) {
    return rateLimitConnection;
  }

  rateLimitConnection = new Redis(getRedisUrl(), {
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
