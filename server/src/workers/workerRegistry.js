import { getQueues, initializeQueues } from '../queues/jobQueue.js';
import { processCertificateGeneration } from './certificateWorker.js';
import { processEmailDelivery, processSmsDelivery, processWhatsappDelivery } from './notificationWorker.js';
import { isRedisReady } from '../config/redis.js';

let started = false;

export async function startWorkers() {
  if (started) return;
  initializeQueues();
  await new Promise(r => setTimeout(r, 1200));
  if (!isRedisReady()) { console.log('[Workers] Redis unavailable — synchronous fallback active'); return; }

  const { certificateQueue, emailQueue, smsQueue, whatsappQueue } = getQueues();
  if (certificateQueue) {
    certificateQueue.process(5, async (job) => processCertificateGeneration(job.data));
    certificateQueue.on('completed', (j, r) => console.log(`[CertWorker] Job ${j.id} done: ${r?.generated} certs`));
    certificateQueue.on('failed', (j, e) => console.error(`[CertWorker] Job ${j.id} failed: ${e.message}`));
    console.log('[Workers] Certificate worker ready (concurrency=5)');
  }
  if (emailQueue) {
    emailQueue.process(10, async (job) => processEmailDelivery(job.data));
    emailQueue.on('failed', (j, e) => console.error(`[EmailWorker] ${j.id}: ${e.message}`));
    console.log('[Workers] Email worker ready (concurrency=10)');
  }
  if (smsQueue) {
    smsQueue.process(5, async (job) => processSmsDelivery(job.data));
    console.log('[Workers] SMS worker ready (concurrency=5)');
  }
  if (whatsappQueue) {
    whatsappQueue.process(5, async (job) => processWhatsappDelivery(job.data));
    console.log('[Workers] WhatsApp worker ready (concurrency=5)');
  }
  started = true;
}

export async function stopWorkers() {
  const { certificateQueue, emailQueue, smsQueue, whatsappQueue, partnerWebhookQueue } = getQueues();
  await Promise.all([certificateQueue, emailQueue, smsQueue, whatsappQueue, partnerWebhookQueue].filter(Boolean).map(q => q.close()));
  started = false;
}
