/**
 * SkillPass Job Queue System
 * Bull (Redis-backed) with synchronous fallback when Redis is unavailable.
 */
import Bull from 'bull';
import { PrismaClient } from '@prisma/client';
import { isRedisReady } from '../config/redis.js';

const prisma = new PrismaClient();

const redisUrl = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
let redisHost = '127.0.0.1';
let redisPort = 6379;
try { const u = new URL(redisUrl); redisHost = u.hostname; redisPort = parseInt(u.port || '6379'); } catch {}

const REDIS_OPTS = { redis: { host: redisHost, port: redisPort, maxRetriesPerRequest: 1, enableReadyCheck: false } };
const JOB_OPTS = { attempts: 3, backoff: { type: 'exponential', delay: 2000 }, removeOnComplete: 50, removeOnFail: 100 };

let certificateQueue = null, emailQueue = null, smsQueue = null, whatsappQueue = null, partnerWebhookQueue = null;
let queuesInitialized = false;

function createQueue(name) {
  try { return new Bull(name, { ...REDIS_OPTS, defaultJobOptions: JOB_OPTS }); }
  catch (err) { console.warn(`[Queue] Cannot create "${name}": ${err.message}`); return null; }
}

export function initializeQueues() {
  if (queuesInitialized) return;
  try {
    certificateQueue = createQueue('skillpass:certificates');
    emailQueue = createQueue('skillpass:email');
    smsQueue = createQueue('skillpass:sms');
    whatsappQueue = createQueue('skillpass:whatsapp');
    partnerWebhookQueue = createQueue('skillpass:webhooks');
    queuesInitialized = true;
    console.log('[Queue] Bull queues initialized');
  } catch (err) {
    console.warn('[Queue] Init failed — synchronous fallback active:', err.message);
  }
}

export function getQueues() {
  return { certificateQueue, emailQueue, smsQueue, whatsappQueue, partnerWebhookQueue };
}

async function logJob(jobId, queueName, entityType, entityId, status, payload = null, errorMessage = null) {
  try {
    await prisma.jobExecutionLog.upsert({
      where: { jobId: String(jobId) },
      create: {
        jobId: String(jobId), queueName, entityType, entityId: String(entityId),
        status, payload, errorMessage,
        startedAt: status === 'PROCESSING' ? new Date() : null,
        completedAt: ['COMPLETED', 'FAILED'].includes(status) ? new Date() : null,
      },
      update: {
        status, errorMessage,
        startedAt: status === 'PROCESSING' ? new Date() : undefined,
        completedAt: ['COMPLETED', 'FAILED'].includes(status) ? new Date() : undefined,
        updatedAt: new Date(),
      },
    });
  } catch (err) { console.error('[Queue] Job log error:', err.message); }
}

export async function addCertificateJob(batchId, candidateIds = []) {
  const jobId = `cert:${batchId}`;
  const payload = { batchId, candidateIds };
  await logJob(jobId, 'skillpass:certificates', 'CERTIFICATE', batchId, 'PENDING', payload);
  if (certificateQueue) {
    try { await certificateQueue.add(payload, { jobId, ...JOB_OPTS }); return { queued: true, jobId }; }
    catch (err) { console.warn(`[Queue] Cert enqueue failed, inline: ${err.message}`); }
  }
  setImmediate(async () => {
    try {
      const { processCertificateGeneration } = await import('../workers/certificateWorker.js');
      await processCertificateGeneration(payload);
      await logJob(jobId, 'skillpass:certificates', 'CERTIFICATE', batchId, 'COMPLETED');
    } catch (err) {
      await logJob(jobId, 'skillpass:certificates', 'CERTIFICATE', batchId, 'FAILED', null, err.message);
    }
  });
  return { queued: false, jobId };
}

export async function addEmailJob(notificationId) {
  const jobId = `email:${notificationId}`;
  await logJob(jobId, 'skillpass:email', 'EMAIL', notificationId, 'PENDING');
  if (emailQueue) {
    try { await emailQueue.add({ notificationId }, { jobId, ...JOB_OPTS }); return { queued: true, jobId }; }
    catch (err) { console.warn(`[Queue] Email enqueue failed: ${err.message}`); }
  }
  setImmediate(async () => {
    try {
      const { processEmailDelivery } = await import('../workers/notificationWorker.js');
      await processEmailDelivery({ notificationId });
      await logJob(jobId, 'skillpass:email', 'EMAIL', notificationId, 'COMPLETED');
    } catch (err) {
      await logJob(jobId, 'skillpass:email', 'EMAIL', notificationId, 'FAILED', null, err.message);
    }
  });
  return { queued: false, jobId };
}

export async function addSmsJob(payload) {
  const jobId = `sms:${payload.notificationId || Date.now()}`;
  await logJob(jobId, 'skillpass:sms', 'SMS', payload.notificationId || jobId, 'PENDING', payload);
  if (smsQueue) {
    try { await smsQueue.add(payload, { jobId, ...JOB_OPTS }); return { queued: true, jobId }; }
    catch (err) { console.warn(`[Queue] SMS enqueue failed: ${err.message}`); }
  }
  setImmediate(async () => {
    try {
      const { processSmsDelivery } = await import('../workers/notificationWorker.js');
      await processSmsDelivery(payload);
      await logJob(jobId, 'skillpass:sms', 'SMS', payload.notificationId || jobId, 'COMPLETED');
    } catch (err) {
      await logJob(jobId, 'skillpass:sms', 'SMS', payload.notificationId || jobId, 'FAILED', null, err.message);
    }
  });
  return { queued: false, jobId };
}

export async function addWhatsappJob(payload) {
  const jobId = `wa:${payload.notificationId || Date.now()}`;
  await logJob(jobId, 'skillpass:whatsapp', 'WHATSAPP', payload.notificationId || jobId, 'PENDING', payload);
  if (whatsappQueue) {
    try { await whatsappQueue.add(payload, { jobId, ...JOB_OPTS }); return { queued: true, jobId }; }
    catch (err) { console.warn(`[Queue] WA enqueue failed: ${err.message}`); }
  }
  setImmediate(async () => {
    try {
      const { processWhatsappDelivery } = await import('../workers/notificationWorker.js');
      await processWhatsappDelivery(payload);
      await logJob(jobId, 'skillpass:whatsapp', 'WHATSAPP', payload.notificationId || jobId, 'COMPLETED');
    } catch (err) {
      await logJob(jobId, 'skillpass:whatsapp', 'WHATSAPP', payload.notificationId || jobId, 'FAILED', null, err.message);
    }
  });
  return { queued: false, jobId };
}

export async function getQueueStats() {
  const result = { redis: isRedisReady(), mode: isRedisReady() ? 'bull' : 'synchronous', queues: {} };
  const map = { certificates: certificateQueue, email: emailQueue, sms: smsQueue, whatsapp: whatsappQueue, webhooks: partnerWebhookQueue };
  for (const [name, q] of Object.entries(map)) {
    if (q) {
      try {
        const [waiting, active, completed, failed, delayed] = await Promise.all([
          q.getWaitingCount(), q.getActiveCount(), q.getCompletedCount(), q.getFailedCount(), q.getDelayedCount()
        ]);
        result.queues[name] = { waiting, active, completed, failed, delayed };
      } catch { result.queues[name] = { error: 'unavailable' }; }
    } else { result.queues[name] = { mode: 'synchronous' }; }
  }
  try {
    const dbStats = await prisma.jobExecutionLog.groupBy({
      by: ['queueName', 'status'], _count: { id: true },
      where: { createdAt: { gte: new Date(Date.now() - 86400000) } },
    });
    result.dbStats24h = dbStats.reduce((acc, r) => {
      if (!acc[r.queueName]) acc[r.queueName] = {};
      acc[r.queueName][r.status] = r._count.id;
      return acc;
    }, {});
  } catch { /* ignore */ }
  return result;
}
