import { EventEmitter } from "node:events";
import Redis from "ioredis";

export type RealtimeEvent =
  | { type: "dm"; conversationId: string; messageId: string }
  | { type: "dm_reaction"; conversationId: string; messageId: string; reaction: string | null }
  | { type: "notification" };

const CHANNEL_PREFIX = "gramoss:events:";
const localBus = new EventEmitter();
localBus.setMaxListeners(0);

let pubClient: Redis | null = null;
let subClient: Redis | null = null;
let redisUnavailable = false;
const redisRefCounts = new Map<string, number>();

function createRedisConnection(): Redis | null {
  if (redisUnavailable || !process.env.REDIS_URL) return null;
  const client = new Redis(process.env.REDIS_URL, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    lazyConnect: true,
  });
  client.on("error", () => {
    redisUnavailable = true;
  });
  return client;
}

function getPubClient(): Redis | null {
  if (!pubClient && !redisUnavailable && process.env.REDIS_URL) {
    pubClient = createRedisConnection();
  }
  return pubClient;
}

function getSubClient(): Redis | null {
  if (!subClient && !redisUnavailable && process.env.REDIS_URL) {
    subClient = createRedisConnection();
    subClient?.on("message", (channel: string, raw: string) => {
      try {
        const parsed = JSON.parse(raw) as RealtimeEvent;
        localBus.emit(channel, parsed);
      } catch {
        // Ignore malformed event payloads
      }
    });
  }
  return subClient;
}

export async function publishUserEvent(userId: string, event: RealtimeEvent): Promise<void> {
  const channel = `${CHANNEL_PREFIX}${userId}`;
  const redis = getPubClient();

  if (redis) {
    try {
      await redis.publish(channel, JSON.stringify(event));
      return;
    } catch {
      // Fall back to in-memory bus
    }
  }

  localBus.emit(channel, event);
}

export function subscribeUserEvents(
  userId: string,
  handler: (event: RealtimeEvent) => void
): () => void {
  const channel = `${CHANNEL_PREFIX}${userId}`;
  localBus.on(channel, handler);

  const sub = getSubClient();
  let redisSubscribed = false;
  if (sub) {
    const prevCount = redisRefCounts.get(channel) ?? 0;
    redisRefCounts.set(channel, prevCount + 1);
    redisSubscribed = true;
    if (prevCount === 0) {
      void sub.subscribe(channel).catch(() => {});
    }
  }

  return () => {
    localBus.off(channel, handler);
    if (redisSubscribed && sub) {
      const remaining = (redisRefCounts.get(channel) ?? 1) - 1;
      if (remaining <= 0) {
        redisRefCounts.delete(channel);
        void sub.unsubscribe(channel).catch(() => {});
      } else {
        redisRefCounts.set(channel, remaining);
      }
    }
  };
}
