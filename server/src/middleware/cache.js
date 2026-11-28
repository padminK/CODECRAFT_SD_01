/**
 * Caching layer: Redis-first, in-memory LRU fallback.
 */
import { getRedis, isRedisReady } from '../config/redis.js';

const memCache = new Map();
const MEM_MAX = 10000;

function memSet(key, value, ttl) {
  if (memCache.size >= MEM_MAX) {
    memCache.delete(memCache.keys().next().value);
  }
  memCache.set(key, { value, expiresAt: Date.now() + ttl * 1000 });
}

function memGet(key) {
  const e = memCache.get(key);
  if (!e) return null;
  if (Date.now() > e.expiresAt) { memCache.delete(key); return null; }
  return e.value;
}

export async function getCached(key) {
  try {
    if (isRedisReady()) {
      const val = await getRedis().get(key);
      return val ? JSON.parse(val) : null;
    }
  } catch { /* fall through */ }
  return memGet(key);
}

export async function setCached(key, value, ttlSeconds = 300) {
  try {
    if (isRedisReady()) {
      await getRedis().setex(key, ttlSeconds, JSON.stringify(value));
      return;
    }
  } catch { /* fall through */ }
  memSet(key, value, ttlSeconds);
}

export async function invalidateCache(key) {
  try { if (isRedisReady()) await getRedis().del(key); } catch { /* ignore */ }
  memCache.delete(key);
}

export async function invalidateCertificateCache(certNumber, token) {
  for (const k of [`verify:token:${token}`, `verify:num:${certNumber}`]) {
    await invalidateCache(k);
  }
}

export function getCacheStats() {
  return { memEntries: memCache.size, maxEntries: MEM_MAX, backend: isRedisReady() ? 'redis' : 'memory' };
}
