/**
 * SkillPass Notification System Test Suite
 * Tests all notification triggers, delivery, DB tracking, retry, duplicate prevention,
 * and API authorization using MOCK_EMAIL=true (never sends real emails).
 *
 * Usage: node server/src/test_notifications.js
 * Requires: Backend on localhost:5000, PostgreSQL seeded.
 */

process.env.MOCK_EMAIL = 'true';

import http from 'http';
import { URL } from 'url';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const BASE_URL = 'http://localhost:5000';

// ── Credentials ──────────────────────────────────────────────────────────────
const ADMIN_EMAIL = 'admin@skillpass.gov.in';
const ADMIN_PASS = 'password123';
const TC_EMAIL = 'tcadmin@skillpass.edu';
const TC_PASS = 'password123';
const DO_EMAIL = 'do@skillpass.gov.in';
const DO_PASS = 'password123';
const QO_EMAIL = 'qo@skillpass.gov.in';
const QO_PASS = 'password123';

// ── Helpers ───────────────────────────────────────────────────────────────────
let passed = 0;
let failed = 0;
const failLog = [];

function pass(label) {
  passed++;
  console.log(`  ✅ PASS: ${label}`);
}
function fail(label, detail = '') {
  failed++;
  failLog.push({ label, detail });
  console.error(`  ❌ FAIL: ${label}${detail ? ' — ' + detail : ''}`);
}

function request(method, urlPath, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, BASE_URL);
    const data = body ? JSON.stringify(body) : null;
    const opts = {
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname + url.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(data ? { 'Content-Length': Buffer.byteLength(data) } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };
    const req = http.request(opts, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        let parsed;
        try { parsed = JSON.parse(raw); } catch { parsed = raw; }
        resolve({ status: res.statusCode, body: parsed });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

async function login(email, password) {
  const res = await request('POST', '/api/auth/login', { email, password });
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: HTTP ${res.status} – ${JSON.stringify(res.body)}`);
  }
  return res.body.token || res.body.accessToken;
}

// ── Test Groups ───────────────────────────────────────────────────────────────

async function testEmailService() {
  console.log('\n── Group 1: Email Service — Validation & Mock Mode ──');

  const { isValidEmail, isMockMode, sendEmail, clearMockSentEmails, getMockSentEmails } =
    await import('./services/emailService.js');

  // 1a. Mock mode active
  if (isMockMode()) pass('Mock mode is active (MOCK_EMAIL=true)');
  else fail('Mock mode is active', 'MOCK_EMAIL env var not propagated');

  // 1b. Valid emails
  if (isValidEmail('user@domain.com')) pass('Valid email accepted: user@domain.com');
  else fail('Valid email accepted', 'user@domain.com rejected');

  if (isValidEmail('admin@skillpass.gov.in')) pass('Valid email accepted: admin@skillpass.gov.in');
  else fail('Valid email accepted', 'admin@skillpass.gov.in rejected');

  // 1c. Invalid emails
  if (!isValidEmail('')) pass('Empty string rejected');
  else fail('Empty string rejected', 'Should be invalid');

  if (!isValidEmail(null)) pass('null rejected');
  else fail('null rejected', 'Should be invalid');

  if (!isValidEmail('notanemail')) pass('No-@ email rejected: notanemail');
  else fail('No-@ email rejected', 'notanemail passed validation');

  if (!isValidEmail('missing@')) pass('Missing domain rejected: missing@');
  else fail('Missing domain rejected', 'missing@ passed validation');

  // 1d. sendEmail mock capture
  clearMockSentEmails();
  const sent = await sendEmail({
    to: 'tc@skillpass.edu',
    subject: 'SkillPass Test',
    html: '<p>Test</p>',
    text: 'Test',
  });
  if (sent.success === true) pass('sendEmail returns success:true in mock mode');
  else fail('sendEmail returns success:true', JSON.stringify(sent));

  if (sent.messageId && sent.messageId.startsWith('mock-msg-')) pass('Mock messageId generated');
  else fail('Mock messageId generated', sent.messageId);

  const captured = getMockSentEmails();
  if (captured.length === 1) pass('Mock email captured in memory');
  else fail('Mock email captured in memory', `length=${captured.length}`);

  if (captured[0]?.to === 'tc@skillpass.edu') pass('Captured email has correct recipient');
  else fail('Captured email has correct recipient', captured[0]?.to);

  // 1e. Invalid recipient
  const badSend = await sendEmail({ to: 'not-an-email', subject: 'x', html: '<p>x</p>' });
  if (badSend.success === false) pass('Invalid recipient returns success:false');
  else fail('Invalid recipient returns success:false', JSON.stringify(badSend));

  if (badSend.error && badSend.error.includes('Invalid')) pass('Invalid email error message descriptive');
  else fail('Invalid email error message descriptive', badSend.error);

  // 1f. Empty subject
  const emptySub = await sendEmail({ to: 'valid@test.com', subject: '  ', html: '<p>x</p>' });
  if (emptySub.success === false) pass('Blank subject rejected');
  else fail('Blank subject rejected', JSON.stringify(emptySub));
}

async function testNotificationServiceDB() {
  console.log('\n── Group 2: Notification Service — DB Persistence ──');

  const { createAndSendNotification, retryNotification } = await import('./services/notificationService.js');
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();

  // 2a. Create and persist a notification
  const testEmail = `notify-test-${Date.now()}@example.com`;
  const notif = await createAndSendNotification({
    recipientEmail: testEmail,
    role: 'TRAINING_CENTRE',
    subject: 'Test Notification',
    message: 'Test message content',
    htmlContent: '<p>Test HTML</p>',
    notificationType: 'TC_BATCH_SUBMITTED',
    relatedBatchId: null,
  });

  if (notif !== null && typeof notif === 'object') pass('createAndSendNotification returns a record');
  else fail('createAndSendNotification returns a record', String(notif));

  if (notif?.status === 'SENT') pass('Notification status is SENT in mock mode');
  else fail('Notification status is SENT', notif?.status);

  if (notif?.recipientEmail === testEmail.toLowerCase()) pass('recipientEmail stored correctly');
  else fail('recipientEmail stored correctly', notif?.recipientEmail);

  if (notif?.notificationType === 'TC_BATCH_SUBMITTED') pass('notificationType stored correctly');
  else fail('notificationType stored correctly', notif?.notificationType);

  // Verify DB persistence
  const dbRecord = await prisma.notification.findUnique({ where: { id: notif?.id } });
  if (dbRecord !== null) pass('Notification persisted in PostgreSQL');
  else fail('Notification persisted in PostgreSQL', 'findUnique returned null');

  if (dbRecord?.status === 'SENT') pass('DB record has status SENT');
  else fail('DB record has status SENT', dbRecord?.status);

  if (dbRecord?.sentAt instanceof Date) pass('DB record has sentAt timestamp');
  else fail('DB record has sentAt timestamp', String(dbRecord?.sentAt));

  // 2b. Duplicate prevention (2-minute window)
  const dupNotif = await createAndSendNotification({
    recipientEmail: testEmail,
    role: 'TRAINING_CENTRE',
    subject: 'Duplicate Test',
    message: 'Duplicate',
    notificationType: 'TC_BATCH_SUBMITTED',
    relatedBatchId: null,
  });
  if (dupNotif?.id === notif?.id) pass('Duplicate notification within 2 min deduplicates');
  else fail('Duplicate notification deduplicates', `Original: ${notif?.id}, New: ${dupNotif?.id}`);

  // Different type → NOT deduplicated
  const diffType = await createAndSendNotification({
    recipientEmail: testEmail,
    role: 'TRAINING_CENTRE',
    subject: 'Different Type',
    message: 'Different',
    notificationType: 'DO_BATCH_ASSIGNED',
    relatedBatchId: null,
  });
  if (diffType?.id !== notif?.id) pass('Different notificationType creates new record');
  else fail('Different notificationType creates new record', 'Got duplicate ID');

  // 2c. Invalid email skipped
  const skipped = await createAndSendNotification({
    recipientEmail: 'invalid@@email',
    role: 'TRAINING_CENTRE',
    subject: 'Skip',
    message: 'Skip',
    notificationType: 'TC_BATCH_SUBMITTED',
  });
  if (skipped === null) pass('Invalid email is skipped (returns null)');
  else fail('Invalid email is skipped', `Got: ${JSON.stringify(skipped)}`);

  // 2d. Retry logic
  const failedNotif = await prisma.notification.create({
    data: {
      recipientEmail: `retry-${Date.now()}@example.com`,
      role: 'TRAINING_CENTRE',
      subject: 'Failed Delivery Test',
      message: 'Initially failed',
      notificationType: 'TC_BATCH_SUBMITTED',
      status: 'FAILED',
      retryCount: 0,
    },
  });
  if (failedNotif.status === 'FAILED') pass('Created FAILED notification for retry test');
  else fail('Created FAILED notification', failedNotif.status);

  const retryResult = await retryNotification(failedNotif.id);
  if (retryResult.success === true) pass('retryNotification returns success:true');
  else fail('retryNotification returns success:true', JSON.stringify(retryResult));

  if (retryResult.notification?.status === 'SENT') pass('Notification status becomes SENT after retry');
  else fail('Notification status becomes SENT after retry', retryResult.notification?.status);

  if (retryResult.notification?.retryCount >= 1) pass('retryCount incremented after retry');
  else fail('retryCount incremented', retryResult.notification?.retryCount);

  // Max retries exceeded
  const maxNotif = await prisma.notification.create({
    data: {
      recipientEmail: `max-retry-${Date.now()}@example.com`,
      subject: 'Max Retry Test',
      message: 'Too many retries',
      notificationType: 'TC_BATCH_SUBMITTED',
      status: 'FAILED',
      retryCount: 3,
    },
  });

  let retryErr = null;
  try { await retryNotification(maxNotif.id); } catch (e) { retryErr = e.message; }
  if (retryErr && retryErr.includes('Maximum')) pass('Max retries throws descriptive error');
  else fail('Max retries throws error', retryErr);

  // Already SENT is a no-op
  const alreadySent = await retryNotification(notif.id);
  if (alreadySent.success === true) pass('Retrying already-SENT notification returns success:true');
  else fail('Retrying already-SENT returns success:true', JSON.stringify(alreadySent));

  await prisma.$disconnect();
}

async function testWorkflowTriggers() {
  console.log('\n── Group 3: Workflow Notification Trigger Functions ──');

  const {
    triggerBatchSubmittedNotifications,
    triggerDOApprovedNotifications,
    triggerDOReturnedNotifications,
    triggerDORejectedNotifications,
    triggerQOApprovedNotifications,
    triggerQOReturnedNotifications,
    triggerQORejectedNotifications,
    triggerCertificateRevokedNotifications,
  } = await import('./services/notificationService.js');

  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();

  const batch = await prisma.batch.findFirst({ orderBy: { createdAt: 'desc' } });
  const cert = await prisma.certificate.findFirst({ orderBy: { createdAt: 'desc' } });

  if (!batch) {
    fail('Batch found in DB for trigger tests', 'No batch in DB');
    await prisma.$disconnect();
    return;
  }

  const mockUser = { email: 'test@skillpass.gov.in', fullName: 'Test User', userId: 'test-id' };
  const triggers = [
    ['triggerBatchSubmittedNotifications', () => triggerBatchSubmittedNotifications(batch.id, mockUser)],
    ['triggerDOApprovedNotifications', () => triggerDOApprovedNotifications(batch.id, mockUser, 'Approved')],
    ['triggerDOReturnedNotifications', () => triggerDOReturnedNotifications(batch.id, mockUser, 'Please fix')],
    ['triggerDORejectedNotifications', () => triggerDORejectedNotifications(batch.id, mockUser, 'Fraud detected')],
    ['triggerQOApprovedNotifications', () => triggerQOApprovedNotifications(batch.id, mockUser, [], 'Passed audit')],
    ['triggerQOReturnedNotifications', () => triggerQOReturnedNotifications(batch.id, mockUser, 'Marks discrepancy')],
    ['triggerQORejectedNotifications', () => triggerQORejectedNotifications(batch.id, mockUser, 'Terminal failure')],
  ];

  for (const [name, fn] of triggers) {
    let err = null;
    try { await fn(); } catch (e) { err = e.message; }
    if (err === null) pass(`${name} does not throw`);
    else fail(`${name} does not throw`, err);
  }

  if (cert) {
    let certErr = null;
    try {
      await triggerCertificateRevokedNotifications(cert.id, 'Test revocation reason', 'admin@skillpass.gov.in');
    } catch (e) { certErr = e.message; }
    if (certErr === null) pass('triggerCertificateRevokedNotifications does not throw');
    else fail('triggerCertificateRevokedNotifications does not throw', certErr);
  } else {
    console.log('  ⚠️  No certificate in DB — skipping cert revoke trigger');
  }

  await prisma.$disconnect();
}

async function testNotificationAPIs() {
  console.log('\n── Group 4: Notification API Endpoints ──');

  // Login all roles
  let tcToken, doToken, qoToken, adminToken;
  try {
    [tcToken, doToken, qoToken, adminToken] = await Promise.all([
      login(TC_EMAIL, TC_PASS),
      login(DO_EMAIL, DO_PASS),
      login(QO_EMAIL, QO_PASS),
      login(ADMIN_EMAIL, ADMIN_PASS),
    ]);
    pass('All 4 roles logged in successfully');
  } catch (e) {
    fail('All 4 roles logged in', e.message);
    return;
  }

  // GET /api/notifications — authenticated user
  const notifRes = await request('GET', '/api/notifications', null, tcToken);
  if (notifRes.status === 200) pass('GET /api/notifications returns 200');
  else fail('GET /api/notifications returns 200', `HTTP ${notifRes.status}`);

  if (Array.isArray(notifRes.body?.data)) pass('Response has data array');
  else fail('Response has data array', typeof notifRes.body?.data);

  if (typeof notifRes.body?.unreadCount === 'number') pass('Response has unreadCount');
  else fail('Response has unreadCount', typeof notifRes.body?.unreadCount);

  if (notifRes.body?.pagination) pass('Response has pagination object');
  else fail('Response has pagination object', JSON.stringify(notifRes.body));

  // Unauthenticated → 401
  const noAuthRes = await request('GET', '/api/notifications', null, null);
  if (noAuthRes.status === 401) pass('Unauthenticated request returns 401');
  else fail('Unauthenticated request returns 401', `HTTP ${noAuthRes.status}`);

  // GET /api/notifications?unreadOnly=true
  const unreadRes = await request('GET', '/api/notifications?unreadOnly=true', null, adminToken);
  if (unreadRes.status === 200) pass('GET /api/notifications?unreadOnly=true returns 200');
  else fail('GET /api/notifications?unreadOnly=true returns 200', `HTTP ${unreadRes.status}`);

  // PATCH /api/notifications/read-all
  const readAllRes = await request('PATCH', '/api/notifications/read-all', null, tcToken);
  if (readAllRes.status === 200) pass('PATCH /api/notifications/read-all returns 200');
  else fail('PATCH /api/notifications/read-all returns 200', `HTTP ${readAllRes.status}`);

  if (typeof readAllRes.body?.count === 'number') pass('read-all returns count field');
  else fail('read-all returns count field', typeof readAllRes.body?.count);

  // GET /api/notifications/admin/all — State Admin
  const adminAllRes = await request('GET', '/api/notifications/admin/all', null, adminToken);
  if (adminAllRes.status === 200) pass('Admin GET /api/notifications/admin/all returns 200');
  else fail('Admin GET /api/notifications/admin/all returns 200', `HTTP ${adminAllRes.status}`);

  if (Array.isArray(adminAllRes.body?.data)) pass('Admin registry has data array');
  else fail('Admin registry has data array', typeof adminAllRes.body?.data);

  if (typeof adminAllRes.body?.failedCount === 'number') pass('Admin registry has failedCount');
  else fail('Admin registry has failedCount', typeof adminAllRes.body?.failedCount);

  // Role access control — TC/DO/QO cannot access admin/all
  const tcAdminRes = await request('GET', '/api/notifications/admin/all', null, tcToken);
  if (tcAdminRes.status === 403) pass('TC cannot access /admin/all (403)');
  else fail('TC cannot access /admin/all (403)', `HTTP ${tcAdminRes.status}`);

  const doAdminRes = await request('GET', '/api/notifications/admin/all', null, doToken);
  if (doAdminRes.status === 403) pass('DO cannot access /admin/all (403)');
  else fail('DO cannot access /admin/all (403)', `HTTP ${doAdminRes.status}`);

  const qoAdminRes = await request('GET', '/api/notifications/admin/all', null, qoToken);
  if (qoAdminRes.status === 403) pass('QO cannot access /admin/all (403)');
  else fail('QO cannot access /admin/all (403)', `HTTP ${qoAdminRes.status}`);

  // Admin retry of non-existent notification → 400
  const badRetryRes = await request('POST', '/api/notifications/admin/nonexistent-id-xyz/retry', null, adminToken);
  if (badRetryRes.status === 400) pass('Admin retry of nonexistent notification returns 400');
  else fail('Admin retry of nonexistent returns 400', `HTTP ${badRetryRes.status}`);

  // Non-admin retry → 403
  const tcRetryRes = await request('POST', '/api/notifications/admin/any-id/retry', null, tcToken);
  if (tcRetryRes.status === 403) pass('TC cannot retry notifications (403)');
  else fail('TC cannot retry notifications (403)', `HTTP ${tcRetryRes.status}`);
}

async function testMarkReadAuthorization() {
  console.log('\n── Group 5: Mark-as-Read Authorization ──');

  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();

  let tcToken, doToken, adminToken;
  try {
    [tcToken, doToken, adminToken] = await Promise.all([
      login(TC_EMAIL, TC_PASS),
      login(DO_EMAIL, DO_PASS),
      login(ADMIN_EMAIL, ADMIN_PASS),
    ]);
  } catch (e) {
    fail('Login for mark-read tests', e.message);
    await prisma.$disconnect();
    return;
  }

  // Find TC user
  const tcUser = await prisma.user.findUnique({ where: { email: TC_EMAIL } });
  if (!tcUser) {
    fail('TC user found in DB', 'User not found');
    await prisma.$disconnect();
    return;
  }

  // Create an unread notification owned by TC
  const ownedNotif = await prisma.notification.create({
    data: {
      recipientEmail: tcUser.email,
      recipientUserId: tcUser.id,
      subject: 'TC Own Notification',
      message: 'Test',
      notificationType: 'TC_BATCH_SUBMITTED',
      status: 'SENT',
      isRead: false,
    },
  });

  // TC can mark own notification
  const markRes = await request('PATCH', `/api/notifications/${ownedNotif.id}/read`, null, tcToken);
  if (markRes.status === 200) pass('TC can mark own notification as read (200)');
  else fail('TC can mark own notification as read', `HTTP ${markRes.status}`);

  if (markRes.body?.notification?.isRead === true) pass('Notification isRead set to true');
  else fail('Notification isRead set to true', JSON.stringify(markRes.body));

  // Reset isRead
  await prisma.notification.update({ where: { id: ownedNotif.id }, data: { isRead: false } });

  // DO cannot mark TC's notification
  const crossRes = await request('PATCH', `/api/notifications/${ownedNotif.id}/read`, null, doToken);
  if (crossRes.status === 403) pass('DO cannot mark TC notification as read (403)');
  else fail('DO cannot mark TC notification as read', `HTTP ${crossRes.status}`);

  // State Admin can mark any notification
  const adminMarkRes = await request('PATCH', `/api/notifications/${ownedNotif.id}/read`, null, adminToken);
  if (adminMarkRes.status === 200) pass('State Admin can mark any notification as read (200)');
  else fail('State Admin can mark any notification as read', `HTTP ${adminMarkRes.status}`);

  // Non-existent notification
  const notFoundRes = await request('PATCH', '/api/notifications/nonexistent-xyz/read', null, adminToken);
  if (notFoundRes.status === 404) pass('Non-existent notification returns 404');
  else fail('Non-existent notification returns 404', `HTTP ${notFoundRes.status}`);

  await prisma.$disconnect();
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function runAll() {
  console.log('\n🔔 SkillPass Notification System Test Suite');
  console.log('============================================');
  console.log(`📧 Mock email: ACTIVE (MOCK_EMAIL=${process.env.MOCK_EMAIL})`);
  console.log(`🌐 Backend: ${BASE_URL}\n`);

  await testEmailService();
  await testNotificationServiceDB();
  await testWorkflowTriggers();
  await testNotificationAPIs();
  await testMarkReadAuthorization();

  console.log('\n════════════════════════════════════════════');
  console.log(`📊 Results: ${passed} passed, ${failed} failed, ${passed + failed} total`);
  console.log('════════════════════════════════════════════');

  if (failed > 0) {
    console.log('\n❌ Failed tests:');
    failLog.forEach((f) => console.log(`  • ${f.label}${f.detail ? ': ' + f.detail : ''}`));
    process.exit(1);
  } else {
    console.log('\n🎉 All notification tests passed!');
    process.exit(0);
  }
}

runAll().catch((err) => {
  console.error('\n💥 Fatal error:', err.message);
  process.exit(1);
});
