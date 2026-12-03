import "server-only";

import {
  createRedisSubscriber,
  getRedisConnection,
  waitForRedisReady,
} from "@/lib/redis";

const encoder = new TextEncoder();

export function staffOrderEventsChannel(
  tenantId: string,
  outletId: string,
): string {
  return `cafe:orders:${tenantId}:outlet:${outletId}`;
}

export function guestOrderEventsChannel(
  tenantId: string,
  orderId: string,
): string {
  return `cafe:orders:${tenantId}:order:${orderId}`;
}

export async function publishOrderChanged(input: {
  tenantId: string;
  outletId: string;
  orderId: string;
}): Promise<void> {
  try {
    const redis = getRedisConnection();
    const results = await Promise.allSettled([
      redis.publish(
        staffOrderEventsChannel(input.tenantId, input.outletId),
        input.orderId,
      ),
      redis.publish(
        guestOrderEventsChannel(input.tenantId, input.orderId),
        input.orderId,
      ),
    ]);

    if (results.some((result) => result.status === "rejected")) {
      console.error(
        "Realtime order event publish failed; polling will recover updates.",
      );
    }
  } catch {
    console.error(
      "Realtime order event publish failed; polling will recover updates.",
    );
  }
}

export async function createOrderEventStream(
  request: Request,
  channels: readonly string[],
  extraHeaders: Record<string, string> = {},
): Promise<Response> {
  const subscriber = createRedisSubscriber();
  let closeStream: (() => void) | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const heartbeat = setInterval(() => {
        send(": keep-alive\n\n");
      }, 15000);

      const cleanup = () => {
        if (closed) {
          return;
        }
        closed = true;
        clearInterval(heartbeat);
        request.signal.removeEventListener("abort", onAbort);
        subscriber.off("message", onMessage);
        subscriber.off("end", onEnd);
        subscriber.off("error", onError);
        subscriber.disconnect();
      };
      const send = (message: string) => {
        if (!closed) {
          try {
            controller.enqueue(encoder.encode(message));
          } catch {
            cleanup();
          }
        }
      };
      const onMessage = () => send("data: changed\n\n");
      const onEnd = () => {
        cleanup();
        try {
          controller.close();
        } catch {
          return;
        }
      };
      const onError = () => send(": redis reconnecting\n\n");
      const onAbort = () => {
        cleanup();
        try {
          controller.close();
        } catch {
          return;
        }
      };

      closeStream = onAbort;
      subscriber.on("message", onMessage);
      subscriber.on("end", onEnd);
      subscriber.on("error", onError);
      request.signal.addEventListener("abort", onAbort, { once: true });
      send("retry: 3000\n: connected\n\n");

      if (request.signal.aborted) {
        onAbort();
      }
    },
    cancel() {
      closeStream?.();
    },
  });

  try {
    await waitForRedisReady(subscriber, request.signal);
    if (request.signal.aborted) {
      throw new Error("Order event stream request was aborted");
    }
    await subscriber.subscribe(...channels);
  } catch {
    closeStream?.();
    subscriber.disconnect();
    throw new Error("Could not start the order event stream");
  }

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream; charset=utf-8",
      "X-Accel-Buffering": "no",
      ...extraHeaders,
    },
  });
}
