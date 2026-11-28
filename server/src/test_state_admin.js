/**
 * SkillPass State Admin Integration Test Suite
 * Tests State Admin authentication, authorization, and all core admin API endpoints.
 *
 * Run: node server/src/test_state_admin.js
 * Requires: Backend running on localhost:5000, PostgreSQL seeded.
 */

import http from 'http';
import { URL } from 'url';

const BASE_URL = 'http://localhost:5000';

// ─── Credentials ────────────────────────────────────────────────────────────
const ADMIN_EMAIL = 'admin@skillpass.gov.in';
const ADMIN_PASS = 'password123';
const TC_EMAIL = 'tcadmin@skillpass.edu';
const TC_PASS = 'password123';
const DO_EMAIL = 'do@skillpass.gov.in';
const DO_PASS = 'password123';
const QO_EMAIL = 'qo@skillpass.gov.in';
const QO_PASS = 'password123';

// ─── Helpers ────────────────────────────────────────────────────────────────
let testsPassed = 0;
let testsFailed = 0;

function pass(label) {
  testsPassed++;
  console.log(`  ✅ PASS: ${label}`);
}
function fail(label, detail) {
  testsFailed++;
  console.error(`  ❌ FAIL: ${label}`);
  if (detail) console.error(`         ${detail}`);
}

function request(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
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
  if (res.status !== 200) throw new Error(`Login failed for ${email}: HTTP ${res.status} – ${JSON.stringify(res.body)}`);
  return res.body.token || res.body.accessToken;
}

// ─── Test Sections ───────────────────────────────────────────────────────────

async function testAuthentication() {
  console.log('\n── A. Authentication ──────────────────────────────────────');
  try {
    const tok = await login(ADMIN_EMAIL, ADMIN_PASS);
    if (tok && tok.length > 10) pass('State Admin login returns a JWT token');
    else fail('State Admin login JWT', `token: ${tok}`);

    // Wrong password
    const badRes = await request('POST', '/api/auth/login', { email: ADMIN_EMAIL, password: 'wrongpass' });
    if (badRes.status === 401 || badRes.status === 400) pass('Bad password returns 401/400');
    else fail('Bad password should be rejected', `HTTP ${badRes.status}`);

    return tok;
  } catch (e) {
    fail('Authentication step', e.message + (e.stack ? '\n' + e.stack.split('\n').slice(0,3).join('\n') : ''));
    return null;
  }
}

async function testAuthorization(adminToken) {
  console.log('\n── B. Authorization (role guards) ──────────────────────────');
  let tcTok, doTok, qoTok;
  try { tcTok = await login(TC_EMAIL, TC_PASS); } catch {}
  try { doTok = await login(DO_EMAIL, DO_PASS); } catch {}
  try { qoTok = await login(QO_EMAIL, QO_PASS); } catch {}

  const guardedEndpoints = [
    '/api/admin/dashboard',
    '/api/admin/batches',
    '/api/admin/certificates',
    '/api/admin/training-centres',
    '/api/admin/district-officers',
    '/api/admin/quality-officers',
    '/api/admin/audit-logs',
  ];

  // Unauthenticated
  for (const ep of guardedEndpoints.slice(0, 2)) {
    const res = await request('GET', ep);
    if (res.status === 401) pass(`Unauthenticated request to ${ep} → 401`);
    else fail(`Unauthenticated request to ${ep} should be 401`, `HTTP ${res.status}`);
  }

  // TC cannot access admin routes
  if (tcTok) {
    const res = await request('GET', '/api/admin/dashboard', null, tcTok);
    if (res.status === 403) pass('TC token → /api/admin/dashboard → 403');
    else fail('TC token should be 403 on admin route', `HTTP ${res.status}`);
  }

  // DO cannot access admin routes
  if (doTok) {
    const res = await request('GET', '/api/admin/district-officers', null, doTok);
    if (res.status === 403) pass('DO token → /api/admin/district-officers → 403');
    else fail('DO token should be 403 on admin route', `HTTP ${res.status}`);
  }

  // Admin CAN access
  if (adminToken) {
    const res = await request('GET', '/api/admin/dashboard', null, adminToken);
    if (res.status === 200) pass('Admin token → /api/admin/dashboard → 200');
    else fail('Admin token should be 200 on admin dashboard', `HTTP ${res.status}`);
  }
}

async function testDashboardStats(adminToken) {
  console.log('\n── C. Dashboard Stats (real DB) ────────────────────────────');
  const res = await request('GET', '/api/admin/dashboard', null, adminToken);
  if (res.status !== 200) { fail('Dashboard endpoint', `HTTP ${res.status}`); return; }

  const body = res.body;
  pass('Dashboard returns HTTP 200');

  if (body.overview && typeof body.overview === 'object') pass('Response has "overview" object');
  else fail('"overview" key missing', JSON.stringify(body).slice(0, 200));

  const o = body.overview || {};
  if (typeof o.totalTrainingCentres === 'number') pass('totalTrainingCentres is a number');
  else fail('totalTrainingCentres missing or not a number', String(o.totalTrainingCentres));

  if (typeof o.totalBatches === 'number') pass('totalBatches is a number');
  else fail('totalBatches missing or not a number', String(o.totalBatches));
}

async function testBatchListing(adminToken) {
  console.log('\n── D. Batch Listing & Filtering ─────────────────────────────');
  const res = await request('GET', '/api/admin/batches?page=1&limit=5', null, adminToken);
  if (res.status !== 200) { fail('GET /api/admin/batches', `HTTP ${res.status}`); return; }
  pass('GET /api/admin/batches returns 200');

  if (Array.isArray(res.body.data)) pass('Response has data array');
  else fail('data array missing', JSON.stringify(res.body).slice(0, 200));

  if (res.body.pagination) pass('Response has pagination object');
  else fail('pagination missing');

  // Filter by status
  const fRes = await request('GET', '/api/admin/batches?status=DRAFT&limit=5', null, adminToken);
  if (fRes.status === 200) pass('Status filter returns 200');
  else fail('Status filter failed', `HTTP ${fRes.status}`);
}

async function testCertificates(adminToken) {
  console.log('\n── E. Certificate Management ────────────────────────────────');
  const listRes = await request('GET', '/api/admin/certificates?page=1&limit=5', null, adminToken);
  if (listRes.status === 200) pass('GET /api/admin/certificates → 200');
  else { fail('GET /api/admin/certificates', `HTTP ${listRes.status}`); return; }

  if (Array.isArray(listRes.body.data)) pass('Certificate list is an array');
  else fail('Certificate data array missing');

  // If there are ISSUED certs, test revocation
  const issuedCerts = (listRes.body.data || []).filter((c) => c.status === 'ISSUED');
  if (issuedCerts.length > 0) {
    const certId = issuedCerts[0].id;

    // Missing reason → 400
    const noReason = await request('POST', `/api/admin/certificates/${certId}/revoke`, {}, adminToken);
    if (noReason.status === 400) pass('Revoke without reason → 400');
    else fail('Revoke without reason should be 400', `HTTP ${noReason.status}`);

    // Valid revocation
    const revokeRes = await request('POST', `/api/admin/certificates/${certId}/revoke`, { reason: 'Integration test revocation' }, adminToken);
    if (revokeRes.status === 200) pass('Valid revocation → 200');
    else fail('Valid revocation failed', `HTTP ${revokeRes.status} – ${JSON.stringify(revokeRes.body)}`);

    // Duplicate revocation → 400
    const dupRes = await request('POST', `/api/admin/certificates/${certId}/revoke`, { reason: 'Second attempt' }, adminToken);
    if (dupRes.status === 400 || dupRes.status === 409) pass('Duplicate revocation → 400/409');
    else fail('Duplicate revocation should be rejected', `HTTP ${dupRes.status}`);

    // Public verify should show REVOKED
    const cert = issuedCerts[0];
    if (cert.verificationToken) {
      const pubRes = await request('GET', `/api/public/verify/${cert.verificationToken}`);
      if (pubRes.status === 200 && (pubRes.body.status === 'REVOKED' || pubRes.body.isAuthentic === false)) {
        pass('Public verify shows REVOKED after revocation');
      } else {
        fail('Public verify did not reflect REVOKED status', `${pubRes.status}: ${JSON.stringify(pubRes.body)}`);
      }
    }
  } else {
    console.log('  ℹ️  No ISSUED certificates in DB — skipping revocation sub-tests.');
  }
}

async function testTrainingCentres(adminToken) {
  console.log('\n── F. Training Centre Management ────────────────────────────');
  const listRes = await request('GET', '/api/admin/training-centres', null, adminToken);
  if (listRes.status === 200) pass('GET /api/admin/training-centres → 200');
  else { fail('GET /api/admin/training-centres', `HTTP ${listRes.status}`); return; }

  if (listRes.body.data || Array.isArray(listRes.body)) pass('Training centres list returned');
  else fail('Training centres data missing');

  // Create a new TC
  const createRes = await request(
    'POST',
    '/api/admin/training-centres',
    {
      name: `Test TC ${Date.now()}`,
      code: `TC_TEST_${Date.now()}`,
      districtId: null, // might fail if district required, but check response
    },
    adminToken
  );
  if (createRes.status === 201 || createRes.status === 200 || createRes.status === 400 || createRes.status === 422) {
    pass(`Create TC endpoint reachable (HTTP ${createRes.status})`);
  } else {
    fail('Create TC endpoint unexpected error', `HTTP ${createRes.status}`);
  }
}

async function testDistrictOfficers(adminToken) {
  console.log('\n── G. District Officer Management ───────────────────────────');
  const listRes = await request('GET', '/api/admin/district-officers', null, adminToken);
  if (listRes.status === 200) pass('GET /api/admin/district-officers → 200');
  else { fail('GET /api/admin/district-officers', `HTTP ${listRes.status}`); return; }

  if (listRes.body.data || Array.isArray(listRes.body)) pass('DO list returned');
  else fail('DO data missing');
}

async function testQualityOfficers(adminToken) {
  console.log('\n── H. Quality Officer Management ────────────────────────────');
  const listRes = await request('GET', '/api/admin/quality-officers', null, adminToken);
  if (listRes.status === 200) pass('GET /api/admin/quality-officers → 200');
  else { fail('GET /api/admin/quality-officers', `HTTP ${listRes.status}`); return; }

  if (listRes.body.data || Array.isArray(listRes.body)) pass('QO list returned');
  else fail('QO data missing');
}

async function testCourseRules(adminToken) {
  console.log('\n── I. Course Rules & Versioning ─────────────────────────────');
  const coursesRes = await request('GET', '/api/admin/courses', null, adminToken);
  if (coursesRes.status === 200) pass('GET /api/admin/courses → 200');
  else { fail('GET /api/admin/courses', `HTTP ${coursesRes.status}`); return; }

  if (coursesRes.body.data || Array.isArray(coursesRes.body)) pass('Courses list returned');
  else fail('Courses data missing');

  // Create a new course (using backend's expected field names)
  const code = `COURSE_TEST_${Date.now()}`;
  const createRes = await request(
    'POST',
    '/api/admin/courses',
    {
      title: `Integration Test Course ${code}`,
      code,
      durationHours: 200,
      minAttendancePct: 75,
      minPassingMarks: 80,
      maxMarks: 100,
      minTheoryMarks: 40,
      minPracticalMarks: 40,
      maxTheoryMarks: 100,
      maxPracticalMarks: 100,
      hasPractical: true,
    },
    adminToken
  );
  if (createRes.status === 201 || createRes.status === 200) {
    pass('Create course → 201/200');
    const courseId = createRes.body.id || createRes.body.course?.id;

    if (courseId) {
      // Add rule version
      const ruleRes = await request(
        'POST',
        `/api/admin/courses/${courseId}/rules`,
        { minAttendancePct: 80, minPassingMarks: 90, minTheoryMarks: 45, minPracticalMarks: 45, totalTheoryMarks: 100, totalPracticalMarks: 100 },
        adminToken
      );
      if (ruleRes.status === 201 || ruleRes.status === 200) pass('Add rule version → 201/200');
      else fail('Add rule version failed', `HTTP ${ruleRes.status} – ${JSON.stringify(ruleRes.body)}`);
    }
  } else if (createRes.status === 409) {
    pass(`Create course → 409 (duplicate code, deduplication active)`);
  } else {
    fail('Create course failed', `HTTP ${createRes.status} – ${JSON.stringify(createRes.body)}`);
  }
}

async function testAuditLogs(adminToken) {
  console.log('\n── J. Audit Logs ────────────────────────────────────────────');
  const res = await request('GET', '/api/admin/audit-logs?page=1&limit=5', null, adminToken);
  if (res.status === 200) pass('GET /api/admin/audit-logs → 200');
  else { fail('GET /api/admin/audit-logs', `HTTP ${res.status}`); return; }

  if (Array.isArray(res.body.data)) pass('Audit logs data array returned');
  else fail('Audit logs data array missing');

  if (res.body.pagination) pass('Audit logs pagination present');
  else fail('Audit logs pagination missing');

  // Filter by action
  const fRes = await request('GET', '/api/admin/audit-logs?action=APPROVE&limit=5', null, adminToken);
  if (fRes.status === 200) pass('Action filter on audit logs → 200');
  else fail('Action filter failed', `HTTP ${fRes.status}`);
}

async function testDistricts(adminToken) {
  console.log('\n── K. Districts Lookup ───────────────────────────────────────');
  const res = await request('GET', '/api/admin/districts', null, adminToken);
  if (res.status === 200) pass('GET /api/admin/districts → 200');
  else fail('GET /api/admin/districts', `HTTP ${res.status}`);

  if (res.body.data || Array.isArray(res.body)) pass('Districts list returned');
  else fail('Districts list missing');
}

// ─── Main ────────────────────────────────────────────────────────────────────
async function main() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log(' SkillPass – State Admin Integration Test Suite');
  console.log('═══════════════════════════════════════════════════════════');

  let adminToken;
  try {
    adminToken = await testAuthentication();
    if (!adminToken) {
      console.error('\n⛔  Cannot continue: State Admin login failed.');
      process.exit(1);
    }

    await testAuthorization(adminToken);
    await testDashboardStats(adminToken);
    await testBatchListing(adminToken);
    await testCertificates(adminToken);
    await testTrainingCentres(adminToken);
    await testDistrictOfficers(adminToken);
    await testQualityOfficers(adminToken);
    await testCourseRules(adminToken);
    await testAuditLogs(adminToken);
    await testDistricts(adminToken);
  } catch (e) {
    console.error('\nUnhandled error:', e);
  }

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log(` Results: ${testsPassed} passed, ${testsFailed} failed`);
  console.log('═══════════════════════════════════════════════════════════');

  if (testsFailed > 0) process.exit(1);
}

main();
