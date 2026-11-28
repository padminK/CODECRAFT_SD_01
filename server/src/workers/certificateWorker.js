/**
 * Certificate Generation Worker — generates PDFs with pdfkit + QR codes.
 * Idempotent: skips candidates who already have a certificate.
 */
import { PrismaClient } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

const prisma = new PrismaClient();

function genCertNumber(year) {
  return `SP-${year}-${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
}

function genHash(batchId, candidateId, certNo, ts) {
  return createHash('sha256').update(`${batchId}:${candidateId}:${certNo}:${ts}`).digest('hex');
}

async function buildPDF(d) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margins: { top: 50, bottom: 50, left: 60, right: 60 } });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const W = doc.page.width, H = doc.page.height;
    doc.rect(0, 0, W, H).fill('#0f172a');
    doc.rect(20, 20, W - 40, H - 40).lineWidth(3).stroke('#6366f1');
    doc.rect(20, 20, W - 40, 80).fill('#1e1b4b');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(26).text('SKILLPASS', 60, 42, { align: 'center' });
    doc.fillColor('#a5b4fc').font('Helvetica').fontSize(10).text('Government Skill Development Certificate Authority', 60, 76, { align: 'center' });
    doc.fillColor('#e2e8f0').font('Helvetica-Bold').fontSize(20).text('CERTIFICATE OF COMPLETION', 60, 118, { align: 'center' });
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(11).text('This is to certify that', 60, 155, { align: 'center' });
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(28).text(d.name, 60, 175, { align: 'center' });
    doc.moveTo((W - 300) / 2, 212).lineTo((W + 300) / 2, 212).lineWidth(1).stroke('#6366f1');
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(11).text('has successfully completed', 60, 220, { align: 'center' });
    doc.fillColor('#818cf8').font('Helvetica-Bold').fontSize(17).text(d.course, 60, 238, { align: 'center' });
    doc.fillColor('#64748b').font('Helvetica').fontSize(9)
      .text(`Level: ${d.level}  |  Duration: ${d.hours}h  |  Grade: ${d.grade || 'Pass'}  |  Marks: ${d.marks}/${d.maxMarks}`, 60, 262, { align: 'center' });
    doc.fillColor('#94a3b8').font('Helvetica').fontSize(9)
      .text(`Training Centre: ${d.tc}, ${d.district}`, 60, 282, { align: 'center' })
      .text(`Batch: ${d.batch}  |  Issued: ${d.date}`, 60, 295, { align: 'center' });
    doc.fillColor('#6366f1').font('Helvetica-Bold').fontSize(10)
      .text(`Certificate No: ${d.certNo}`, 60, 318, { align: 'center' });
    if (d.qrBuffer) doc.image(d.qrBuffer, W - 155, H - 165, { width: 105 });
    doc.fillColor('#64748b').font('Helvetica').fontSize(8).text('Scan to verify', W - 150, H - 55, { width: 100, align: 'center' });
    [80, W / 2 - 75, W - 230].forEach(x => doc.moveTo(x, H - 78).lineTo(x + 150, H - 78).lineWidth(1).stroke('#334155'));
    doc.fillColor('#64748b').font('Helvetica').fontSize(8)
      .text('TC Head', 80, H - 68, { width: 150, align: 'center' })
      .text('District Officer', W / 2 - 75, H - 68, { width: 150, align: 'center' })
      .text('State Admin', W - 230, H - 68, { width: 150, align: 'center' });
    doc.fillColor('#475569').font('Helvetica').fontSize(7)
      .text(`Verify: ${process.env.CLIENT_URL || 'http://localhost:5173'}/verify?token=${d.token}`, 60, H - 32, { align: 'center' });
    doc.end();
  });
}

export async function processCertificateGeneration({ batchId, candidateIds = [] }) {
  console.log(`[CertWorker] Starting batch ${batchId}`);
  const batch = await prisma.batch.findUnique({
    where: { id: batchId },
    include: { course: true, trainingCentre: { include: { district: true } } },
  });
  if (!batch) throw new Error(`Batch ${batchId} not found`);

  await prisma.batch.update({ where: { id: batchId }, data: { status: 'CERTIFICATES_GENERATING' } });

  const where = { batchId, finalEligibility: 'ELIGIBLE', certificate: null };
  if (candidateIds.length > 0) where.id = { in: candidateIds };
  const candidates = await prisma.batchCandidate.findMany({ where, orderBy: { createdAt: 'asc' } });

  console.log(`[CertWorker] ${candidates.length} candidates to process`);
  const year = new Date().getFullYear();
  let generated = 0, failed = 0;

  for (const c of candidates) {
    try {
      const existing = await prisma.certificate.findUnique({ where: { batchCandidateId: c.id } });
      if (existing) { generated++; continue; }

      const certNo = genCertNumber(year);
      const token = `vtok-${randomUUID().replace(/-/g, '')}`;
      const issuedAt = new Date();
      const hash = genHash(batchId, c.id, certNo, issuedAt.toISOString());
      const verifyUrl = `${process.env.CLIENT_URL || 'http://localhost:5173'}/verify?token=${token}`;
      const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 120 });
      const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');

      const pdfBuf = await buildPDF({
        name: c.candidateName, course: batch.course.title, level: batch.course.level,
        hours: batch.course.durationHours, grade: c.grade,
        marks: c.totalMarks || '-', maxMarks: c.maxMarks || 100,
        tc: batch.trainingCentre.name, district: batch.trainingCentre.district?.name || 'N/A',
        batch: batch.batchNumber, date: issuedAt.toLocaleDateString('en-IN'),
        certNo, token, qrBuffer,
      });

      await prisma.$transaction(async (tx) => {
        const cert = await tx.certificate.create({
          data: {
            certificateNumber: certNo, verificationToken: token,
            uniqueHash: hash, qrCodeUrl: qrDataUrl,
            pdfUrl: `pending`, status: 'ISSUED', issuedAt,
            batchId, batchCandidateId: c.id,
          },
        });
        await tx.certificate.update({ where: { id: cert.id }, data: { pdfUrl: `/api/admin/certificates/${cert.id}/download` } });
        await tx.batchCandidate.update({ where: { id: c.id }, data: { status: 'CERTIFIED', isApproved: true } });
        await tx.auditLog.create({
          data: {
            action: 'CERTIFICATE_GENERATED', entityType: 'Certificate', entityId: cert.id,
            details: { certNo, batchId, candidateId: c.id, candidateName: c.candidateName, pdfBytes: pdfBuf.length },
          },
        });
      });
      generated++;
    } catch (err) {
      console.error(`[CertWorker] Failed for ${c.id}:`, err.message);
      failed++;
    }
  }

  await prisma.batch.update({ where: { id: batchId }, data: { status: 'COMPLETED' } });
  console.log(`[CertWorker] Done: ${generated} generated, ${failed} failed`);
  return { batchId, generated, failed };
}

export default processCertificateGeneration;
