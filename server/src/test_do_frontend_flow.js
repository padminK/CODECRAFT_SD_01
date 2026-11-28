import dotenv from 'dotenv';
dotenv.config({ path: 'server/.env' });
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const BASE_URL = 'http://localhost:5000';

async function request(method, path, body = null, headers = {}) {
  const options = {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
  };
  if (body) options.body = JSON.stringify(body);
  const res = await fetch(`${BASE_URL}${path}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error || data.message || `HTTP ${res.status}`);
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}

async function runDoSuite() {
  console.log('========================================================================');
  console.log('        SKILLPASS DISTRICT OFFICER (DO) FRONTEND BACKING TEST           ');
  console.log('========================================================================\n');

  let passed = 0;
  let failed = 0;

  async function step(name, fn) {
    try {
      process.stdout.write(`Testing: ${name}... `);
      await fn();
      console.log('PASSED [OK]');
      passed++;
    } catch (err) {
      console.log(`FAILED [X]: ${err.message}`);
      failed++;
      throw err;
    }
  }

  let doToken = '';
  let doUser = null;

  try {
    // 1. DO Authentication
    await step('1. District Officer Login & Token Verification', async () => {
      const login = await request('POST', '/api/auth/login', {
        email: 'do@skillpass.gov.in',
        password: 'password123',
      });
      if (!login.token || login.user?.role !== 'DISTRICT_OFFICER') {
        throw new Error('Invalid DO credentials or role');
      }
      doToken = login.token;
      doUser = login.user;
    });

    // 2. DO Dashboard Metrics
    await step('2. GET /api/do/dashboard Metrics Integrity', async () => {
      const dash = await request('GET', '/api/do/dashboard', null, { Authorization: `Bearer ${doToken}` });
      if (!dash.statistics) throw new Error('Missing statistics object');
      const s = dash.statistics;
      if (
        s.totalBatches === undefined ||
        s.pendingDistrictReview === undefined ||
        s.underQualityReview === undefined ||
        s.approvedBatches === undefined ||
        s.returnedBatches === undefined ||
        s.totalCandidates === undefined
      ) {
        throw new Error(`Incomplete dashboard metrics: ${JSON.stringify(s)}`);
      }
    });

    // 3. DO Batches Queue & Pagination
    await step('3. GET /api/do/batches Queue & Filtering', async () => {
      const allBatches = await request('GET', '/api/do/batches', null, { Authorization: `Bearer ${doToken}` });
      if (!allBatches.data || !allBatches.pagination) {
        throw new Error('Missing data or pagination array');
      }

      const pendingBatches = await request('GET', '/api/do/batches?status=SUBMITTED_TO_DISTRICT', null, { Authorization: `Bearer ${doToken}` });
      if (!Array.isArray(pendingBatches.data)) {
        throw new Error('Expected array in pendingBatches.data');
      }
    });

    // 4. DO Accredited Training Centres Directory
    await step('4. GET /api/do/training-centres Jurisdiction Scope', async () => {
      const centres = await request('GET', '/api/do/training-centres', null, { Authorization: `Bearer ${doToken}` });
      if (!Array.isArray(centres)) throw new Error('Expected array of training centres');
    });

    // 5. DO Batch Details with Candidate Breakdown
    await step('5. GET /api/do/batches/:id Detailed Audit & Reasons', async () => {
      const batchList = await request('GET', '/api/do/batches', null, { Authorization: `Bearer ${doToken}` });
      if (batchList.data.length > 0) {
        const batchId = batchList.data[0].id;
        const details = await request('GET', `/api/do/batches/${batchId}`, null, { Authorization: `Bearer ${doToken}` });
        if (!details.id || !details.course || !Array.isArray(details.candidates)) {
          throw new Error('Incomplete batch inspection payload');
        }
      }
    });

  } finally {
    console.log('\n========================================================================');
    console.log(`TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log('========================================================================\n');
  }

  if (failed > 0) process.exit(1);
}

runDoSuite().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});

