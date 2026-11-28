
// ─────────────────────────────────────────────────────────────────────────────
// PRODUCTION-READY ADDITIONS  (appended to adminRoutes.js)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Queue & Job Monitoring Routes
 */

// GET /api/admin/queue/stats — live queue depths and 24h DB stats
router.get('/queue/stats', async (req, res) => {
  try {
    const stats = await getQueueStats();
    res.json(stats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/jobs — recent job execution logs
router.get('/jobs', async (req, res) => {
  try {
    const { queueName, status, page = '1', limit = '50' } = req.query;
    const take = Math.min(parseInt(limit), 200);
    const skip = (parseInt(page) - 1) * take;
    const where = {};
    if (queueName) where.queueName = queueName;
    if (status) where.status = status;

    const [jobs, total] = await Promise.all([
      prisma.jobExecutionLog.findMany({ where, orderBy: { createdAt: 'desc' }, take, skip }),
      prisma.jobExecutionLog.count({ where }),
    ]);
    res.json({ jobs, total, page: parseInt(page), pages: Math.ceil(total / take) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/jobs/:jobId/retry — re-queue a failed job
router.post('/jobs/:jobId/retry', async (req, res) => {
  try {
    const job = await prisma.jobExecutionLog.findUnique({ where: { jobId: req.params.jobId } });
    if (!job) return res.status(404).json({ error: 'Job not found' });
    if (job.status !== 'FAILED') return res.status(400).json({ error: 'Only FAILED jobs can be retried' });

    if (job.entityType === 'CERTIFICATE') {
      await addCertificateJob(job.entityId);
    } else if (job.entityType === 'EMAIL') {
      const { addEmailJob } = await import('../queues/jobQueue.js');
      await addEmailJob(job.entityId);
    }

    await prisma.jobExecutionLog.update({
      where: { jobId: job.jobId },
      data: { status: 'PENDING', errorMessage: null, attempts: { increment: 0 } },
    });
    res.json({ message: 'Job re-queued successfully', jobId: job.jobId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Certificate Generation Trigger
 * POST /api/admin/batches/:id/generate-certificates
 */
router.post('/batches/:id/generate-certificates', async (req, res) => {
  try {
    const batch = await prisma.batch.findUnique({ where: { id: req.params.id } });
    if (!batch) return res.status(404).json({ error: 'Batch not found' });
    if (batch.status !== 'APPROVED_FOR_ISSUANCE') {
      return res.status(400).json({ error: `Batch must be APPROVED_FOR_ISSUANCE. Current: ${batch.status}` });
    }
    const result = await addCertificateJob(batch.id);
    res.json({ message: 'Certificate generation queued', batchId: batch.id, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * Partner API Management
 */

// GET /api/admin/partners
router.get('/partners', async (req, res) => {
  try {
    const partners = await prisma.partnerApiKey.findMany({
      include: {
        _count: { select: { usageLogs: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    // Mask API keys — show only first 12 and last 4 chars
    const masked = partners.map(p => ({
      ...p,
      apiKey: p.apiKey.length > 16 ? `${p.apiKey.substring(0, 12)}...${p.apiKey.slice(-4)}` : '****',
      requestCount: p._count.usageLogs,
    }));
    res.json({ partners: masked });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/partners — create new partner key
router.post('/partners', async (req, res) => {
  try {
    const { partnerName, description, dailyLimit = 10000, monthlyLimit = 300000 } = req.body;
    if (!partnerName) return res.status(400).json({ error: 'partnerName is required' });

    const apiKey = `sp_live_${crypto.randomBytes(32).toString('hex')}`;
    const partner = await prisma.partnerApiKey.create({
      data: { partnerName: partnerName.trim(), apiKey, description, dailyLimit, monthlyLimit },
    });

    // Return full key ONCE — never shown again
    res.status(201).json({
      message: 'Partner API key created. Store the apiKey securely — it will not be shown again.',
      partner: { ...partner, apiKey },
    });
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Partner name or key conflict' });
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/admin/partners/:id/status
router.patch('/partners/:id/status', async (req, res) => {
  try {
    const { isActive } = req.body;
    const partner = await prisma.partnerApiKey.update({
      where: { id: req.params.id },
      data: { isActive: Boolean(isActive) },
    });
    res.json({ message: `Partner ${isActive ? 'activated' : 'deactivated'}`, partner: { ...partner, apiKey: '****' } });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Partner not found' });
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/admin/partners/:id/rotate — rotate API key
router.patch('/partners/:id/rotate', async (req, res) => {
  try {
    const newKey = `sp_live_${crypto.randomBytes(32).toString('hex')}`;
    const partner = await prisma.partnerApiKey.update({
      where: { id: req.params.id },
      data: { apiKey: newKey, lastUsedAt: null },
    });
    res.json({
      message: 'API key rotated. Old key is immediately invalid.',
      partner: { ...partner, apiKey: newKey },
    });
  } catch (err) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Partner not found' });
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/partners/:id/usage
router.get('/partners/:id/usage', async (req, res) => {
  try {
    const partner = await prisma.partnerApiKey.findUnique({ where: { id: req.params.id } });
    if (!partner) return res.status(404).json({ error: 'Partner not found' });

    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const logs = await prisma.partnerApiUsageLog.groupBy({
      by: ['endpoint'],
      _count: { id: true },
      _avg: { responseMs: true },
      where: { partnerId: req.params.id, createdAt: { gte: since } },
      orderBy: { _count: { id: 'desc' } },
      take: 20,
    });
    const total = await prisma.partnerApiUsageLog.count({ where: { partnerId: req.params.id, createdAt: { gte: since } } });
    res.json({ partner: { ...partner, apiKey: '****' }, usageLast30Days: { total, byEndpoint: logs } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/verification/stats
router.get('/verification/stats', async (req, res) => {
  try {
    const now = new Date();
    const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0);
    const weekStart = new Date(now); weekStart.setDate(now.getDate() - 7);
    const monthStart = new Date(now); monthStart.setDate(now.getDate() - 30);

    const [today, week, month, authentic, revoked, byMethod] = await Promise.all([
      prisma.certificateVerification.count({ where: { verifiedAt: { gte: todayStart } } }),
      prisma.certificateVerification.count({ where: { verifiedAt: { gte: weekStart } } }),
      prisma.certificateVerification.count({ where: { verifiedAt: { gte: monthStart } } }),
      prisma.certificateVerification.count({ where: { isAuthentic: true, verifiedAt: { gte: monthStart } } }),
      prisma.certificateVerification.count({ where: { isAuthentic: false, verifiedAt: { gte: monthStart } } }),
      prisma.certificateVerification.groupBy({
        by: ['method'], _count: { id: true },
        where: { verifiedAt: { gte: monthStart } },
      }),
    ]);

    const certStats = await prisma.certificate.groupBy({
      by: ['status'], _count: { id: true },
    });

    res.json({ verifications: { today, week, month, authentic, revoked, byMethod }, certificates: certStats });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

