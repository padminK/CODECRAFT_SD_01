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

async function runTests() {
  console.log('====================================================');
  console.log('   SKILLPASS MULTI-ROLE & AUTH INTEGRATION SUITE    ');
  console.log('====================================================\n');

  let passed = 0;
  let failed = 0;

  async function test(name, fn) {
    try {
      process.stdout.write(`Testing: ${name}... `);
      await fn();
      console.log('PASSED [OK]');
      passed++;
    } catch (err) {
      console.log(`FAILED [X]: ${err.message}`);
      failed++;
    }
  }

  // 1. Common Login - Training Centre
  let tcToken = '';
  await test('Login - Training Centre (tcadmin@skillpass.edu)', async () => {
    const data = await request('POST', '/api/auth/login', {
      email: 'tcadmin@skillpass.edu',
      password: 'password123',
    });
    if (!data.token || data.user.role !== 'TRAINING_CENTRE') {
      throw new Error(`Unexpected response: ${JSON.stringify(data)}`);
    }
    tcToken = data.token;
  });

  // 2. Common Login - District Officer
  let doToken = '';
  await test('Login - District Officer (do@skillpass.gov.in)', async () => {
    const data = await request('POST', '/api/auth/login', {
      email: 'do@skillpass.gov.in',
      password: 'password123',
    });
    if (!data.token || data.user.role !== 'DISTRICT_OFFICER') {
      throw new Error(`Unexpected role: ${data.user.role}`);
    }
    doToken = data.token;
  });

  // 3. Common Login - Quality Officer
  let qoToken = '';
  await test('Login - Quality Officer (qo@skillpass.gov.in)', async () => {
    const data = await request('POST', '/api/auth/login', {
      email: 'qo@skillpass.gov.in',
      password: 'password123',
    });
    if (!data.token || data.user.role !== 'QUALITY_OFFICER') {
      throw new Error(`Unexpected role: ${data.user.role}`);
    }
    qoToken = data.token;
  });

  // 4. Common Login - State Admin
  let adminToken = '';
  await test('Login - State Admin (admin@skillpass.gov.in)', async () => {
    const data = await request('POST', '/api/auth/login', {
      email: 'admin@skillpass.gov.in',
      password: 'password123',
    });
    if (!data.token || data.user.role !== 'STATE_ADMIN') {
      throw new Error(`Unexpected role: ${data.user.role}`);
    }
    adminToken = data.token;
  });

  // 5. Common Login - Candidate
  let candidateToken = '';
  let candidateRefreshToken = '';
  await test('Login - Candidate (candidate@skillpass.edu)', async () => {
    const data = await request('POST', '/api/auth/login', {
      email: 'candidate@skillpass.edu',
      password: 'password123',
    });
    if (!data.token || data.user.role !== 'CANDIDATE') {
      throw new Error(`Unexpected role: ${data.user.role}`);
    }
    candidateToken = data.token;
    candidateRefreshToken = data.refreshToken;
  });

  // 6. Security Check: Candidate attempting to access State Admin Dashboard
  await test('RBAC Guard - Candidate Forbidden from /api/admin/dashboard', async () => {
    try {
      await request('GET', '/api/admin/dashboard', null, { Authorization: `Bearer ${candidateToken}` });
      throw new Error('Candidate was unexpectedly permitted to access admin dashboard!');
    } catch (err) {
      if (err.status === 403) return;
      throw err;
    }
  });

  // 7. Quality Officer Dashboard Access
  await test('Quality Officer Dashboard Access (Real DB Metrics)', async () => {
    const data = await request('GET', '/api/qo/dashboard', null, { Authorization: `Bearer ${qoToken}` });
    if (typeof data.statistics?.totalBatchesAudited !== 'number') {
      throw new Error('Statistics missing from QO dashboard');
    }
  });

  // 8. District Officer Dashboard Access
  await test('District Officer Dashboard Access (Real DB Metrics)', async () => {
    const data = await request('GET', '/api/do/dashboard', null, { Authorization: `Bearer ${doToken}` });
    if (typeof data.statistics?.totalBatches !== 'number') {
      throw new Error('Statistics missing from DO dashboard');
    }
  });

  // 9. Candidate Dashboard Access
  await test('Candidate Portal Access (Issued Certificate & Batches)', async () => {
    const data = await request('GET', '/api/candidate/dashboard', null, { Authorization: `Bearer ${candidateToken}` });
    if (!data.profile || !Array.isArray(data.certificates)) {
      throw new Error('Candidate dashboard profile or certificates invalid');
    }
  });

  // 10. Public Verification (No Login Required)
  await test('Public Certificate Verification (/api/public/verify/:token)', async () => {
    const data = await request('GET', '/api/public/verify/SKP-2026-CERT-001');
    if (!data.verified || !data.isAuthentic) {
      throw new Error('Certificate was not verified');
    }
  });

  // 11. Partner Verification (X-API-Key)
  await test('Partner API Verification (X-API-Key)', async () => {
    const data = await request('GET', '/api/partner/verify?certificateNumber=SKP-2026-CERT-001', null, {
      'X-API-Key': 'sk_live_partner_nep_2026_skillpass',
    });
    if (!data.verified || !data.partner.includes('Employment Portal')) {
      throw new Error(`Partner verification failed. Partner received: ${data.partner}`);
    }
  });

  // 12. Token Refresh
  await test('Session Token Refresh (/api/auth/refresh)', async () => {
    const data = await request('POST', '/api/auth/refresh', {
      refreshToken: candidateRefreshToken,
    });
    if (!data.token || !data.refreshToken) {
      throw new Error('Failed to rotate refresh token');
    }
  });

  // 13. Logout & Session Invalidation
  await test('Logout (/api/auth/logout)', async () => {
    const data = await request('POST', '/api/auth/logout', {
      refreshToken: candidateRefreshToken,
    });
    if (!data.message) {
      throw new Error('Logout failed');
    }
  });

  console.log('\n====================================================');
  console.log(`TEST SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('====================================================');
}

runTests();
