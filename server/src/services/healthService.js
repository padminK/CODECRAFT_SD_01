/**
 * System health check service.
 */
import { PrismaClient } from '@prisma/client';
import { pingRedis } from '../config/redis.js';
import { getQueueStats } from '../queues/jobQueue.js';

const prisma = new PrismaClient();

let cachedHealth = null;
let lastHealthCheck = 0;
const CACHE_TTL = 10000; // 10 seconds

export async function getSystemHealth(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedHealth && (now - lastHealthCheck) < CACHE_TTL) {
    return cachedHealth;
  }

  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    components: {},
  };

  // Check PostgreSQL
  try {
    const start = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    health.components.database = { status: 'healthy', responseMs: Date.now() - start };
  } catch (err) {
    health.components.database = { status: 'unhealthy', error: err.message };
    health.status = 'unhealthy';
  }

  // Check Redis
  try {
    const start = Date.now();
    const ok = await pingRedis();
    health.components.redis = {
      status: ok ? 'healthy' : 'unavailable',
      responseMs: ok ? Date.now() - start : null,
      note: ok ? null : 'Redis optional in dev mode',
    };
    if (!ok) health.status = health.status === 'healthy' ? 'degraded' : health.status;
  } catch (err) {
    health.components.redis = { status: 'unavailable', error: err.message };
  }

  // Check queue stats
  try {
    const qStats = await getQueueStats();
    health.components.queues = {
      status: 'healthy',
      mode: qStats.mode,
      queues: qStats.queues,
    };
  } catch {
    health.components.queues = { status: 'unknown' };
  }

  // Memory usage
  const mem = process.memoryUsage();
  health.components.memory = {
    heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
    heapTotalMB: Math.round(mem.heapTotal / 1024 / 1024),
    rssMB: Math.round(mem.rss / 1024 / 1024),
  };

  cachedHealth = health;
  lastHealthCheck = now;
  return health;
}

