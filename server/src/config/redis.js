/**
 * Redis client singleton with graceful degradation.
 * When Redis is unavailable the application continues in degraded mode.
 */
import Redis from 'ioredis';

let redis = null;
let isRedisAvailable = false;

export function getRedis() {
  if (!redis) {
    const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
    redis = new Redis(redisUrl, {
      maxRetriesPerRequest: 1,
      enableReadyCheck: false,
      lazyConnect: true,
      retryStrategy: (times) => {
        if (times > 3) return null;
        return Math.min(times * 200, 2000);
      },
    });
    redis.on('connect', () => { isRedisAvailable = true; console.log('[Redis] Connected'); });
    redis.on('ready', () => { isRedisAvailable = true; });
    redis.on('error', () => { isRedisAvailable = false; });
    redis.on('close', () => { isRedisAvailable = false; });
  }
  return redis;
}

export function isRedisReady() {
  return isRedisAvailable && redis && redis.status === 'ready';
}

export async function pingRedis() {
  try {
    if (!isRedisAvailable) return false;
    return (await redis.ping()) === 'PONG';
  } catch { return false; }
}

export default getRedis;
