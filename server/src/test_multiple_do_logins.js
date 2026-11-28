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

async function runMultipleDoLoginsSuite() {
  console.log('========================================================================');
  console.log('  SKILLPASS MULTIPLE DISTRICT OFFICER (DO) LOGINS & ISOLATION TEST SUITE');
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

  let do1Token = '';
  let do2Token = '';
  let do1District = null;
  let do2District = null;
  let d1Batch = null;
  let d2Batch = null;

  try {
    // -------------------------------------------------------------
    // Step 1: Independent DO Authentication
    // -------------------------------------------------------------
    await step('1. Authenticate DO 1 (Central Capital District)', async () => {
      const loginRes = await request('POST', '/api/auth/login', {
        email: 'do@skillpass.gov.in',
        password: 'password123',
      });

      if (!loginRes.token) throw new Error('Missing token in login response');
      if (loginRes.user.role !== 'DISTRICT_OFFICER') {
        throw new Error(`Expected role DISTRICT_OFFICER, got ${loginRes.user.role}`);
      }
      if (!loginRes.context?.district || loginRes.context.district.code !== 'DST-CENTRAL-01') {
        throw new Error(`Expected district DST-CENTRAL-01, got ${loginRes.context?.district?.code}`);
      }

      do1Token = loginRes.token;
      do1District = loginRes.context.district;
    });

    await step('2. Authenticate DO 2 (Northern Coastal District)', async () => {
      const loginRes = await request('POST', '/api/auth/login', {
        email: 'do2@skillpass.gov.in',
        password: 'password123',
      });

      if (!loginRes.token) throw new Error('Missing token in login response');
      if (loginRes.user.role !== 'DISTRICT_OFFICER') {
        throw new Error(`Expected role DISTRICT_OFFICER, got ${loginRes.user.role}`);
      }
      if (!loginRes.context?.district || loginRes.context.district.code !== 'DST-NORTH-02') {
        throw new Error(`Expected district DST-NORTH-02, got ${loginRes.context?.district?.code}`);
      }

      do2Token = loginRes.token;
      do2District = loginRes.context.district;
    });

    // -------------------------------------------------------------
    // Step 2: Retrieve Seeded Batches for Each District
    // -------------------------------------------------------------
    await step('3. Fetch Seeded Batches for District 1 and District 2', async () => {
      d1Batch = await prisma.batch.findUnique({
        where: { batchNumber: 'TC101-FSWD-2026-B1' },
        include: { trainingCentre: true },
      });
      d2Batch = await prisma.batch.findUnique({
        where: { batchNumber: 'TC201-SOLAR-2026-B1' },
        include: { trainingCentre: true },
      });

      if (!d1Batch) throw new Error('Seeded Batch TC101-FSWD-2026-B1 not found.');
      if (!d2Batch) throw new Error('Seeded Batch TC201-SOLAR-2026-B1 not found.');
      if (d1Batch.trainingCentre.districtId !== do1District.id) {
        throw new Error('Batch 1 does not belong to DO 1 district.');
      }
      if (d2Batch.trainingCentre.districtId !== do2District.id) {
        throw new Error('Batch 2 does not belong to DO 2 district.');
      }
    });

    // -------------------------------------------------------------
    // Step 3: Dashboard Scoping Isolation
    // -------------------------------------------------------------
    await step('4. DO 1 Dashboard is strictly scoped to Central District', async () => {
      const d1Dashboard = await request('GET', '/api/do/dashboard', null, {
        Authorization: `Bearer ${do1Token}`,
      });

      if (d1Dashboard.district.code !== 'DST-CENTRAL-01') {
        throw new Error(`Expected DST-CENTRAL-01, got ${d1Dashboard.district.code}`);
      }
      if (d1Dashboard.statistics.totalTrainingCentres < 1) {
        throw new Error('Expected at least 1 TC in Central District');
      }

      // Check recent batches do not contain District 2 batches
      const hasD2Batch = (d1Dashboard.recentBatches || []).some((b) => b.id === d2Batch.id);
      if (hasD2Batch) {
        throw new Error('Isolation Leak: DO 1 dashboard contains District 2 batch!');
      }
    });

    await step('5. DO 2 Dashboard is strictly scoped to Northern Coastal District', async () => {
      const d2Dashboard = await request('GET', '/api/do/dashboard', null, {
        Authorization: `Bearer ${do2Token}`,
      });

      if (d2Dashboard.district.code !== 'DST-NORTH-02') {
        throw new Error(`Expected DST-NORTH-02, got ${d2Dashboard.district.code}`);
      }
      if (d2Dashboard.statistics.totalTrainingCentres < 1) {
        throw new Error('Expected at least 1 TC in Northern District');
      }

      // Check recent batches do not contain District 1 batches
      const hasD1Batch = (d2Dashboard.recentBatches || []).some((b) => b.id === d1Batch.id);
      if (hasD1Batch) {
        throw new Error('Isolation Leak: DO 2 dashboard contains District 1 batch!');
      }
    });

    // -------------------------------------------------------------
    // Step 4: Batch Queue List Isolation
    // -------------------------------------------------------------
    await step('6. DO 1 Batch Queue contains only District 1 batches', async () => {
      const list = await request('GET', '/api/do/batches', null, {
        Authorization: `Bearer ${do1Token}`,
      });
      const batches = list.data || list.batches || [];
      const hasD1 = batches.some((b) => b.id === d1Batch.id);
      const hasD2 = batches.some((b) => b.id === d2Batch.id);

      if (!hasD1) throw new Error('DO 1 cannot see their own district batch.');
      if (hasD2) throw new Error('Isolation Violation: DO 1 queue contains District 2 batch!');
    });

    await step('7. DO 2 Batch Queue contains only District 2 batches', async () => {
      const list = await request('GET', '/api/do/batches', null, {
        Authorization: `Bearer ${do2Token}`,
      });
      const batches = list.data || list.batches || [];
      const hasD1 = batches.some((b) => b.id === d1Batch.id);
      const hasD2 = batches.some((b) => b.id === d2Batch.id);

      if (!hasD2) throw new Error('DO 2 cannot see their own district batch.');
      if (hasD1) throw new Error('Isolation Violation: DO 2 queue contains District 1 batch!');
    });

    // -------------------------------------------------------------
    // Step 5: Cross-District Security Guards (403 Forbidden)
    // -------------------------------------------------------------
    await step('8. DO 1 inspect District 2 batch returns HTTP 403 Forbidden', async () => {
      try {
        await request('GET', `/api/do/batches/${d2Batch.id}`, null, {
          Authorization: `Bearer ${do1Token}`,
        });
        throw new Error('Expected 403 Forbidden on cross-district inspection.');
      } catch (err) {
        if (err.status !== 403) throw new Error(`Expected HTTP 403, got ${err.status}`);
      }
    });

    await step('9. DO 1 approve District 2 batch returns HTTP 403 Forbidden', async () => {
      try {
        await request('POST', `/api/do/batches/${d2Batch.id}/approve`, { remarks: 'Hacked endorsement' }, {
          Authorization: `Bearer ${do1Token}`,
        });
        throw new Error('Expected 403 Forbidden on cross-district approval.');
      } catch (err) {
        if (err.status !== 403) throw new Error(`Expected HTTP 403, got ${err.status}`);
      }
    });

    await step('10. DO 1 return District 2 batch returns HTTP 403 Forbidden', async () => {
      try {
        await request('POST', `/api/do/batches/${d2Batch.id}/return`, { remarks: 'Hacked return' }, {
          Authorization: `Bearer ${do1Token}`,
        });
        throw new Error('Expected 403 Forbidden on cross-district return.');
      } catch (err) {
        if (err.status !== 403) throw new Error(`Expected HTTP 403, got ${err.status}`);
      }
    });

    await step('11. DO 1 reject District 2 batch returns HTTP 403 Forbidden', async () => {
      try {
        await request('POST', `/api/do/batches/${d2Batch.id}/reject`, { remarks: 'Hacked rejection' }, {
          Authorization: `Bearer ${do1Token}`,
        });
        throw new Error('Expected 403 Forbidden on cross-district rejection.');
      } catch (err) {
        if (err.status !== 403) throw new Error(`Expected HTTP 403, got ${err.status}`);
      }
    });

    await step('12. DO 2 inspect District 1 batch returns HTTP 403 Forbidden', async () => {
      try {
        await request('GET', `/api/do/batches/${d1Batch.id}`, null, {
          Authorization: `Bearer ${do2Token}`,
        });
        throw new Error('Expected 403 Forbidden on cross-district inspection.');
      } catch (err) {
        if (err.status !== 403) throw new Error(`Expected HTTP 403, got ${err.status}`);
      }
    });

    await step('13. DO 2 approve District 1 batch returns HTTP 403 Forbidden', async () => {
      try {
        await request('POST', `/api/do/batches/${d1Batch.id}/approve`, { remarks: 'Hacked endorsement' }, {
          Authorization: `Bearer ${do2Token}`,
        });
        throw new Error('Expected 403 Forbidden on cross-district approval.');
      } catch (err) {
        if (err.status !== 403) throw new Error(`Expected HTTP 403, got ${err.status}`);
      }
    });

    await step('14. DO 2 return District 1 batch returns HTTP 403 Forbidden', async () => {
      try {
        await request('POST', `/api/do/batches/${d1Batch.id}/return`, { remarks: 'Hacked return' }, {
          Authorization: `Bearer ${do2Token}`,
        });
        throw new Error('Expected 403 Forbidden on cross-district return.');
      } catch (err) {
        if (err.status !== 403) throw new Error(`Expected HTTP 403, got ${err.status}`);
      }
    });

    await step('15. DO 2 reject District 1 batch returns HTTP 403 Forbidden', async () => {
      try {
        await request('POST', `/api/do/batches/${d1Batch.id}/reject`, { remarks: 'Hacked rejection' }, {
          Authorization: `Bearer ${do2Token}`,
        });
        throw new Error('Expected 403 Forbidden on cross-district rejection.');
      } catch (err) {
        if (err.status !== 403) throw new Error(`Expected HTTP 403, got ${err.status}`);
      }
    });

    // -------------------------------------------------------------
    // Step 6: Valid Intra-District Operations
    // -------------------------------------------------------------
    await step('16. DO 1 inspect and return District 1 batch for correction', async () => {
      const inspect = await request('GET', `/api/do/batches/${d1Batch.id}`, null, {
        Authorization: `Bearer ${do1Token}`,
      });
      if (!inspect || inspect.id !== d1Batch.id) {
        throw new Error('DO 1 failed to inspect own batch');
      }

      const returnRes = await request(
        'POST',
        `/api/do/batches/${d1Batch.id}/return`,
        { remarks: 'DO 1 requested candidate enrollment log review.' },
        { Authorization: `Bearer ${do1Token}` }
      );
      if (returnRes.batch.status !== 'DO_RETURNED') {
        throw new Error(`Expected DO_RETURNED, got ${returnRes.batch.status}`);
      }

      // Reset back to SUBMITTED_TO_DISTRICT for clean ongoing state
      await prisma.batch.update({
        where: { id: d1Batch.id },
        data: { status: 'SUBMITTED_TO_DISTRICT' },
      });
    });

    await step('17. DO 2 inspect and endorse/approve District 2 batch', async () => {
      const inspect = await request('GET', `/api/do/batches/${d2Batch.id}`, null, {
        Authorization: `Bearer ${do2Token}`,
      });
      if (!inspect || inspect.id !== d2Batch.id) {
        throw new Error('DO 2 failed to inspect own batch');
      }

      const approveRes = await request(
        'POST',
        `/api/do/batches/${d2Batch.id}/approve`,
        { remarks: 'DO 2 verified physical workshop equipment and candidate records.' },
        { Authorization: `Bearer ${do2Token}` }
      );
      if (approveRes.batch.status !== 'UNDER_QUALITY_REVIEW') {
        throw new Error(`Expected UNDER_QUALITY_REVIEW, got ${approveRes.batch.status}`);
      }

      // Reset back to SUBMITTED_TO_DISTRICT for clean ongoing state
      await prisma.batch.update({
        where: { id: d2Batch.id },
        data: { status: 'SUBMITTED_TO_DISTRICT' },
      });
    });

    console.log('\n========================================================================');
    console.log(`  ALL ${passed} MULTIPLE DO LOGIN & ISOLATION TESTS PASSED SUCCESSFULLY! `);
    console.log('========================================================================\n');
  } catch (err) {
    console.error('\nMultiple DO Suite Failed:', err);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

runMultipleDoLoginsSuite();
