/**
 * Notification Delivery Workers
 * Email: Nodemailer/SMTP | SMS & WA: logged until provider configured
 */
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

export async function processEmailDelivery({ notificationId }) {
  const n = await prisma.notification.findUnique({ where: { id: notificationId } });
  if (!n) throw new Error(`Notification ${notificationId} not found`);
  if (n.status === 'SENT') return; // idempotency

  try {
    const { sendEmail } = await import('../services/emailService.js');
    await sendEmail({ to: n.recipientEmail, subject: n.subject, html: n.htmlContent || n.message, text: n.message });
    await prisma.notification.update({ where: { id: notificationId }, data: { status: 'SENT', sentAt: new Date() } });
    console.log(`[EmailWorker] Sent to ${n.recipientEmail}`);
  } catch (err) {
    await prisma.notification.update({
      where: { id: notificationId },
      data: { status: 'FAILED', errorMessage: err.message, retryCount: { increment: 1 } },
    });
    throw err;
  }
}

export async function processSmsDelivery(payload) {
  const { to, message, notificationId } = payload;
  if (!process.env.SMS_ACCOUNT_SID) {
    console.log('[SMSWorker] Provider not configured:', JSON.stringify({ to, msg: message?.substring(0, 80) }));
    if (notificationId) await prisma.notification.update({ where: { id: notificationId }, data: { status: 'FAILED', errorMessage: 'SMS_PROVIDER_NOT_CONFIGURED' } }).catch(() => {});
    return { delivered: false };
  }
  // Production: wire Twilio here
  if (notificationId) await prisma.notification.update({ where: { id: notificationId }, data: { status: 'SENT', sentAt: new Date() } }).catch(() => {});
  return { delivered: true };
}

export async function processWhatsappDelivery(payload) {
  const { to, message, notificationId } = payload;
  if (!process.env.WHATSAPP_API_KEY) {
    console.log('[WAWorker] Provider not configured:', JSON.stringify({ to, msg: message?.substring(0, 80) }));
    if (notificationId) await prisma.notification.update({ where: { id: notificationId }, data: { status: 'FAILED', errorMessage: 'WA_PROVIDER_NOT_CONFIGURED' } }).catch(() => {});
    return { delivered: false };
  }
  if (notificationId) await prisma.notification.update({ where: { id: notificationId }, data: { status: 'SENT', sentAt: new Date() } }).catch(() => {});
  return { delivered: true };
}
