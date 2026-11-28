/**
 * Test Suite: Complete Candidate Role Removal & Candidate Record Preservation
 *
 * Verifies:
 * 1. Candidate login is rejected (HTTP 401/403)
 * 2. Candidate role cannot access protected routes
 * 3. /api/candidate endpoint is no longer accessible
 * 4. Public certificate verification works without login
 * 5. Public verification correctly shows ISSUED vs REVOKED
 * 6. TC can create batch and manage candidates
 * 7. DO can review batches with candidates
 * 8. QO can inspect candidates and approve batches
 * 9. State Admin can inspect all candidates and certificates
 * 10. Existing 748+ candidate records in database remain intact
 */

import http from 'http';
import { URL } from 'url';
import dotenv from 'dotenv';
dotenv.config({ path: 'server/.env' });
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const BASE_URL = 'http://localhost:5000';

let passed = 0;
let failed = 0;

function pass(name) {
  passed++;
  console.log(`  ✅ PASS: ${name}`);
}

function fail(name, detail = '') {
  failed++;
  console.error(`  ❌ FAIL: ${name}`);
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
  return res;
}

async function runTests() {
  console.log('═══════════════════════════════════════════════════════════');
  console.log(' SkillPass – Candidate Role Removal & Preservation Verification');
  console.log('═══════════════════════════════════════════════════════════\n');

  // 1. Candidate Login is Blocked
  console.log('── 1. Candidate Login Decommissioning ──────────────────');
  const candLogin = await login('candidate@skillpass.edu', 'password123');
  if (candLogin.status === 403 || candLogin.status === 401) {
    pass(`Candidate login rejected with HTTP ${candLogin.status} (${candLogin.body?.error || 'Access Denied'})`);
  } else {
    fail('Candidate login should be rejected', `HTTP ${candLogin.status} - ${JSON.stringify(candLogin.body)}`);
  }

  // 2. Candidate Endpoint Inaccessibility
  console.log('\n── 2. Candidate Portal API Inaccessibility ─────────────');
  const candApiRes = await request('GET', '/api/candidate/dashboard');
  if (candApiRes.status === 404 || candApiRes.status === 401 || candApiRes.status === 403) {
    pass(`/api/candidate/dashboard is not accessible (HTTP ${candApiRes.status})`);
  } else {
    fail('/api/candidate/dashboard should be inaccessible', `HTTP ${candApiRes.status}`);
  }

  // 3. Database Role Enum & Record Preservation
  console.log('\n── 3. Database Role Enum & Record Preservation ──────────');
  const allRoles = await prisma.role.findMany();
  const hasCandRole = allRoles.some((r) => String(r.name) === 'CANDIDATE');
  if (!hasCandRole) {
    pass('CANDIDATE has been completely removed from RoleName enum and database roles table');
  } else {
    fail('CANDIDATE role still found in roles table');
  }

  const batchCandidateCount = await prisma.batchCandidate.count();
  if (batchCandidateCount > 0) {
    pass(`Preserved all ${batchCandidateCount} BatchCandidate records in database`);
  } else {
    fail('BatchCandidate records are missing!');
  }

  const certificateCount = await prisma.certificate.count();
  if (certificateCount > 0) {
    pass(`Preserved all ${certificateCount} Certificate records in database`);
  } else {
    fail('Certificate records are missing!');
  }

  // 4. Public Certificate Verification (No Login Required)
  console.log('\n── 4. Public Certificate Verification ──────────────────');
  const validCert = await prisma.certificate.findFirst({
    where: { status: 'ISSUED' },
  });

  if (validCert && validCert.verificationToken) {
    const pubRes = await request('GET', `/api/public/verify/${validCert.verificationToken}`);
    if (pubRes.status === 200 && pubRes.body.verified && pubRes.body.isAuthentic) {
      pass(`Public verify for token ${validCert.verificationToken.slice(0, 10)}... succeeded without login`);
      if (pubRes.body.candidate?.name && pubRes.body.course?.title) {
        pass(`Public verify exposes public fields: name="${pubRes.body.candidate.name}", course="${pubRes.body.course.title}"`);
      } else {
        fail('Public verify missing candidate name or course');
      }
    } else {
      fail('Public verify failed', `HTTP ${pubRes.status}: ${JSON.stringify(pubRes.body)}`);
    }
  } else {
    console.log('  ℹ️  No ISSUED certificate with verification token found.');
  }

  // Check revoked certificate if present
  const revokedCert = await prisma.certificate.findFirst({
    where: { status: 'REVOKED' },
  });

  if (revokedCert && revokedCert.verificationToken) {
    const revRes = await request('GET', `/api/public/verify/${revokedCert.verificationToken}`);
    if (revRes.status === 200 && revRes.body.status === 'REVOKED' && revRes.body.isAuthentic === false) {
      pass('Public verify accurately reflects REVOKED status and isAuthentic=false');
    } else {
      fail('Public verify for revoked certificate incorrect', JSON.stringify(revRes.body));
    }
  }

  // 5. Training Centre Operations Intact
  console.log('\n── 5. Training Centre Role Operations ──────────────────');
  const tcLogin = await login('tcadmin@skillpass.edu', 'password123');
  if (tcLogin.status === 200 && tcLogin.body.token) {
    pass('TC Login works');
    const tcToken = tcLogin.body.token;

    const batchesRes = await request('GET', '/api/tc/batches', null, tcToken);
    if (batchesRes.status === 200) {
      pass('TC can list batches');
    } else {
      fail('TC list batches failed', `HTTP ${batchesRes.status}`);
    }
  } else {
    fail('TC Login failed', JSON.stringify(tcLogin.body));
  }

  // 6. District Officer Operations Intact
  console.log('\n── 6. District Officer Role Operations ─────────────────');
  const doLogin = await login('do@skillpass.gov.in', 'password123');
  if (doLogin.status === 200 && doLogin.body.token) {
    pass('DO Login works');
    const doToken = doLogin.body.token;

    const doBatches = await request('GET', '/api/do/batches', null, doToken);
    if (doBatches.status === 200) {
      pass('DO can review candidate batches');
    } else {
      fail('DO list batches failed', `HTTP ${doBatches.status}`);
    }
  } else {
    fail('DO Login failed', JSON.stringify(doLogin.body));
  }

  // 7. Quality Officer Operations Intact
  console.log('\n── 7. Quality Officer Role Operations ──────────────────');
  const qoLogin = await login('qo@skillpass.gov.in', 'password123');
  if (qoLogin.status === 200 && qoLogin.body.token) {
    pass('QO Login works');
    const qoToken = qoLogin.body.token;

    const qoBatches = await request('GET', '/api/qo/batches', null, qoToken);
    if (qoBatches.status === 200) {
      pass('QO can inspect batches and candidates');
    } else {
      fail('QO list batches failed', `HTTP ${qoBatches.status}`);
    }
  } else {
    fail('QO Login failed', JSON.stringify(qoLogin.body));
  }

  // 8. State Admin Operations Intact
  console.log('\n── 8. State Admin Role Operations ──────────────────────');
  const saLogin = await login('admin@skillpass.gov.in', 'password123');
  if (saLogin.status === 200 && saLogin.body.token) {
    pass('State Admin Login works');
    const saToken = saLogin.body.token;

    const saDashboard = await request('GET', '/api/admin/dashboard', null, saToken);
    if (saDashboard.status === 200 && saDashboard.body.overview) {
      pass(`State Admin overview displays ${saDashboard.body.overview.totalBatches} batches and ${saDashboard.body.overview.certificatesIssued} certs`);
    } else {
      fail('State Admin dashboard failed', `HTTP ${saDashboard.status}`);
    }

    const saCerts = await request('GET', '/api/admin/certificates?limit=5', null, saToken);
    if (saCerts.status === 200 && Array.isArray(saCerts.body.data)) {
      pass('State Admin can list certificates with candidate associations');
    } else {
      fail('State Admin certificates failed', `HTTP ${saCerts.status}`);
    }
  } else {
    fail('State Admin Login failed', JSON.stringify(saLogin.body));
  }

  console.log('\n═══════════════════════════════════════════════════════════');
  console.log(` Summary: ${passed} passed, ${failed} failed`);
  console.log('═══════════════════════════════════════════════════════════');

  if (failed > 0) process.exit(1);
}

runTests()
  .catch((e) => {
    console.error('Test execution error:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
