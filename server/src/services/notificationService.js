/**
 * SkillPass Notification Service
 * Orchestrates database tracking, email dispatch, retry handling, and workflow hooks.
 */

import { PrismaClient, NotificationStatus } from '@prisma/client';
import { sendEmail, isValidEmail } from './emailService.js';
import { emailTemplates } from './emailTemplates.js';

const prisma = new PrismaClient();
const MAX_RETRIES = 3;

/**
 * Creates a notification record and dispatches the email.
 * Never throws to the caller — isolates notification errors from core database transactions.
 */
export async function createAndSendNotification({
  recipientEmail,
  recipientUserId = null,
  role = null,
  subject,
  message,
  htmlContent = null,
  notificationType,
  relatedBatchId = null,
  relatedCertificateId = null,
}) {
  if (!recipientEmail || !isValidEmail(recipientEmail)) {
    console.warn(`[NotificationService] Skipped notification: Invalid or missing email "${recipientEmail}"`);
    return null;
  }

  // Duplicate Prevention: Check if identical notification was sent in the last 2 minutes
  const recentDuplicate = await prisma.notification.findFirst({
    where: {
      recipientEmail,
      notificationType,
      relatedBatchId: relatedBatchId || undefined,
      relatedCertificateId: relatedCertificateId || undefined,
      createdAt: { gte: new Date(Date.now() - 2 * 60 * 1000) },
      status: { in: [NotificationStatus.SENT, NotificationStatus.PENDING] },
    },
  });

  if (recentDuplicate) {
    console.log(`[NotificationService] Deduplicated: Notification ${notificationType} to ${recipientEmail} recently sent.`);
    return recentDuplicate;
  }

  // 1. Create Pending Notification Record in Database
  let notificationRecord;
  try {
    notificationRecord = await prisma.notification.create({
      data: {
        recipientEmail: recipientEmail.toLowerCase().trim(),
        recipientUserId: recipientUserId || null,
        role: role || null,
        subject,
        message,
        htmlContent,
        notificationType,
        relatedBatchId: relatedBatchId || null,
        relatedCertificateId: relatedCertificateId || null,
        status: NotificationStatus.PENDING,
      },
    });
  } catch (dbErr) {
    console.error('[NotificationService DB Error] Failed to persist notification:', dbErr.message);
    return null;
  }

  // 2. Dispatch Email
  const emailResult = await sendEmail({
    to: recipientEmail,
    subject,
    html: htmlContent || `<p>${message}</p>`,
    text: message,
  });

  // 3. Update Delivery Status in Database
  try {
    if (emailResult.success) {
      notificationRecord = await prisma.notification.update({
        where: { id: notificationRecord.id },
        data: {
          status: NotificationStatus.SENT,
          sentAt: new Date(),
          errorMessage: null,
        },
      });
    } else {
      notificationRecord = await prisma.notification.update({
        where: { id: notificationRecord.id },
        data: {
          status: NotificationStatus.FAILED,
          errorMessage: emailResult.error || 'SMTP delivery failure',
          retryCount: { increment: 1 },
        },
      });
    }
  } catch (updateErr) {
    console.error('[NotificationService Status Update Error]:', updateErr.message);
  }

  return notificationRecord;
}

/**
 * Retries sending a failed notification.
 */
export async function retryNotification(notificationId) {
  const notif = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!notif) {
    throw new Error('Notification record not found.');
  }

  if (notif.status === NotificationStatus.SENT) {
    return { success: true, message: 'Notification already sent successfully.', notification: notif };
  }

  if (notif.retryCount >= MAX_RETRIES) {
    throw new Error(`Maximum retry attempts (${MAX_RETRIES}) exceeded.`);
  }

  const result = await sendEmail({
    to: notif.recipientEmail,
    subject: notif.subject,
    html: notif.htmlContent || `<p>${notif.message}</p>`,
    text: notif.message,
  });

  const updated = await prisma.notification.update({
    where: { id: notificationId },
    data: {
      status: result.success ? NotificationStatus.SENT : NotificationStatus.FAILED,
      sentAt: result.success ? new Date() : notif.sentAt,
      errorMessage: result.success ? null : result.error,
      retryCount: { increment: 1 },
    },
  });

  return { success: result.success, notification: updated, error: result.error };
}

// ─── Workflow Notification Trigger Functions ──────────────────────────────────

/**
 * Trigger: TC submits a batch for district review
 */
export async function triggerBatchSubmittedNotifications(batchId, submittingUser) {
  try {
    const batch = await prisma.batch.findUnique({
      where: { id: batchId },
      include: {
        trainingCentre: {
          include: {
            district: true,
            staff: { include: { user: true } },
          },
        },
      },
    });

    if (!batch) return;

    // 1. Notify TC User
    const tcUserEmail = submittingUser?.email || batch.trainingCentre?.contactEmail || batch.trainingCentre?.staff?.[0]?.user?.email;
    if (tcUserEmail) {
      const tcTemplate = emailTemplates.tcBatchSubmitted({
        batch,
        tcName: batch.trainingCentre?.name || 'Training Centre',
        recipientName: submittingUser?.fullName || 'TC Officer',
      });

      await createAndSendNotification({
        recipientEmail: tcUserEmail,
        recipientUserId: submittingUser?.userId || submittingUser?.id,
        role: 'TRAINING_CENTRE',
        subject: tcTemplate.subject,
        message: `Your batch ${batch.batchNumber} has been successfully submitted to District for physical verification.`,
        htmlContent: tcTemplate.html,
        notificationType: 'TC_BATCH_SUBMITTED',
        relatedBatchId: batch.id,
      });
    }

    // 2. Notify Assigned District Officers in the batch's district
    const districtId = batch.trainingCentre?.districtId;
    if (districtId) {
      const assignedDos = await prisma.userDistrictAssignment.findMany({
        where: { districtId, isActive: true },
        include: { user: true },
      });

      for (const assignment of assignedDos) {
        if (assignment.user?.email && assignment.user?.status === 'ACTIVE') {
          const doTemplate = emailTemplates.doBatchAssigned({
            batch,
            tcName: batch.trainingCentre?.name || 'Training Centre',
            districtName: batch.trainingCentre?.district?.name || 'Assigned District',
            doName: assignment.user.fullName,
          });

          await createAndSendNotification({
            recipientEmail: assignment.user.email,
            recipientUserId: assignment.user.id,
            role: 'DISTRICT_OFFICER',
            subject: doTemplate.subject,
            message: `New batch ${batch.batchNumber} from ${batch.trainingCentre?.name} is pending your district audit.`,
            htmlContent: doTemplate.html,
            notificationType: 'DO_BATCH_ASSIGNED',
            relatedBatchId: batch.id,
          });
        }
      }
    }
  } catch (err) {
    console.error('[Notification Trigger Error - Batch Submitted]:', err.message);
  }
}

/**
 * Trigger: DO Approves a batch and forwards it to QO
 */
export async function triggerDOApprovedNotifications(batchId, reviewerUser, remarks) {
  try {
    const batch = await prisma.batch.findUnique({
      where: { id: batchId },
      include: {
        trainingCentre: {
          include: {
            district: true,
            staff: { include: { user: true } },
          },
        },
      },
    });

    if (!batch) return;

    // 1. Notify TC
    const tcEmail = batch.trainingCentre?.contactEmail || batch.trainingCentre?.staff?.[0]?.user?.email;
    if (tcEmail) {
      const tcTemplate = emailTemplates.doBatchApproved({
        batch,
        tcName: batch.trainingCentre?.name,
        reviewerName: reviewerUser?.fullName || 'District Officer',
        remarks,
      });

      await createAndSendNotification({
        recipientEmail: tcEmail,
        recipientUserId: batch.trainingCentre?.staff?.[0]?.user?.id,
        role: 'TRAINING_CENTRE',
        subject: tcTemplate.subject,
        message: `Batch ${batch.batchNumber} approved by DO and forwarded to Quality Officer.`,
        htmlContent: tcTemplate.html,
        notificationType: 'TC_BATCH_DO_APPROVED',
        relatedBatchId: batch.id,
      });
    }

    // 2. Notify State Quality Officers
    const qualityOfficers = await prisma.userRole.findMany({
      where: {
        role: { name: 'QUALITY_OFFICER' },
        user: { status: 'ACTIVE' },
      },
      include: { user: true },
    });

    for (const qo of qualityOfficers) {
      if (qo.user?.email) {
        const qoTemplate = emailTemplates.qoBatchForwarded({
          batch,
          tcName: batch.trainingCentre?.name,
          districtName: batch.trainingCentre?.district?.name,
          reviewerName: reviewerUser?.fullName || 'District Officer',
        });

        await createAndSendNotification({
          recipientEmail: qo.user.email,
          recipientUserId: qo.user.id,
          role: 'QUALITY_OFFICER',
          subject: qoTemplate.subject,
          message: `Batch ${batch.batchNumber} has been verified by DO and entered the Quality Review queue.`,
          htmlContent: qoTemplate.html,
          notificationType: 'QO_BATCH_FORWARDED',
          relatedBatchId: batch.id,
        });
      }
    }
  } catch (err) {
    console.error('[Notification Trigger Error - DO Approved]:', err.message);
  }
}

/**
 * Trigger: DO Returns a batch for correction
 */
export async function triggerDOReturnedNotifications(batchId, reviewerUser, remarks) {
  try {
    const batch = await prisma.batch.findUnique({
      where: { id: batchId },
      include: {
        trainingCentre: {
          include: { staff: { include: { user: true } } },
        },
      },
    });

    if (!batch) return;

    const tcEmail = batch.trainingCentre?.contactEmail || batch.trainingCentre?.staff?.[0]?.user?.email;
    if (tcEmail) {
      const template = emailTemplates.doBatchReturned({
        batch,
        tcName: batch.trainingCentre?.name,
        reviewerName: reviewerUser?.fullName || 'District Officer',
        remarks,
      });

      await createAndSendNotification({
        recipientEmail: tcEmail,
        recipientUserId: batch.trainingCentre?.staff?.[0]?.user?.id,
        role: 'TRAINING_CENTRE',
        subject: template.subject,
        message: `Batch ${batch.batchNumber} returned by District Officer for data correction.`,
        htmlContent: template.html,
        notificationType: 'TC_BATCH_DO_RETURNED',
        relatedBatchId: batch.id,
      });
    }
  } catch (err) {
    console.error('[Notification Trigger Error - DO Returned]:', err.message);
  }
}

/**
 * Trigger: DO Rejects a batch
 */
export async function triggerDORejectedNotifications(batchId, reviewerUser, remarks) {
  try {
    const batch = await prisma.batch.findUnique({
      where: { id: batchId },
      include: {
        trainingCentre: {
          include: { staff: { include: { user: true } } },
        },
      },
    });

    if (!batch) return;

    const tcEmail = batch.trainingCentre?.contactEmail || batch.trainingCentre?.staff?.[0]?.user?.email;
    if (tcEmail) {
      const template = emailTemplates.doBatchRejected({
        batch,
        tcName: batch.trainingCentre?.name,
        reviewerName: reviewerUser?.fullName || 'District Officer',
        remarks,
      });

      await createAndSendNotification({
        recipientEmail: tcEmail,
        recipientUserId: batch.trainingCentre?.staff?.[0]?.user?.id,
        role: 'TRAINING_CENTRE',
        subject: template.subject,
        message: `Batch ${batch.batchNumber} was rejected by District Officer.`,
        htmlContent: template.html,
        notificationType: 'TC_BATCH_DO_REJECTED',
        relatedBatchId: batch.id,
      });
    }
  } catch (err) {
    console.error('[Notification Trigger Error - DO Rejected]:', err.message);
  }
}

/**
 * Trigger: QO Approves batch & issues certificates
 */
export async function triggerQOApprovedNotifications(batchId, reviewerUser, certificates = [], remarks = '') {
  try {
    const batch = await prisma.batch.findUnique({
      where: { id: batchId },
      include: {
        course: true,
        trainingCentre: {
          include: { staff: { include: { user: true } } },
        },
        candidates: {
          include: { certificate: true },
        },
      },
    });

    if (!batch) return;

    // 1. Notify TC
    const tcEmail = batch.trainingCentre?.contactEmail || batch.trainingCentre?.staff?.[0]?.user?.email;
    if (tcEmail) {
      const tcTemplate = emailTemplates.qoBatchApproved({
        batch,
        tcName: batch.trainingCentre?.name,
        certCount: certificates.length,
        remarks,
      });

      await createAndSendNotification({
        recipientEmail: tcEmail,
        recipientUserId: batch.trainingCentre?.staff?.[0]?.user?.id,
        role: 'TRAINING_CENTRE',
        subject: tcTemplate.subject,
        message: `Batch ${batch.batchNumber} approved by QO. ${certificates.length} certificates issued.`,
        htmlContent: tcTemplate.html,
        notificationType: 'TC_BATCH_QO_APPROVED',
        relatedBatchId: batch.id,
      });
    }

    // 2. Notify State Admin
    const stateAdmins = await prisma.userRole.findMany({
      where: {
        role: { name: 'STATE_ADMIN' },
        user: { status: 'ACTIVE' },
      },
      include: { user: true },
    });

    for (const sa of stateAdmins) {
      if (sa.user?.email) {
        await createAndSendNotification({
          recipientEmail: sa.user.email,
          recipientUserId: sa.user.id,
          role: 'STATE_ADMIN',
          subject: `[SkillPass State Notice] Certificates Issued for Batch ${batch.batchNumber}`,
          message: `Quality Officer ${reviewerUser?.fullName || 'Officer'} has approved batch ${batch.batchNumber}. ${certificates.length} certificates generated.`,
          notificationType: 'ADMIN_BATCH_APPROVED',
          relatedBatchId: batch.id,
        });
      }
    }

    // 3. Notify Each Eligible Candidate who has a valid email address
    for (const cand of batch.candidates) {
      if (cand.certificate && cand.candidateEmail && isValidEmail(cand.candidateEmail)) {
        const candTemplate = emailTemplates.candidateCertificateIssued({
          candidateName: cand.candidateName,
          courseTitle: batch.course?.title || 'Vocational Training Course',
          certificateNumber: cand.certificate.certificateNumber,
          verificationToken: cand.certificate.verificationToken,
          grade: cand.grade,
        });

        await createAndSendNotification({
          recipientEmail: cand.candidateEmail,
          role: 'CANDIDATE',
          subject: candTemplate.subject,
          message: `Your SkillPass certificate (${cand.certificate.certificateNumber}) has been issued.`,
          htmlContent: candTemplate.html,
          notificationType: 'CANDIDATE_CERTIFICATE_ISSUED',
          relatedBatchId: batch.id,
          relatedCertificateId: cand.certificate.id,
        });
      }
    }
  } catch (err) {
    console.error('[Notification Trigger Error - QO Approved]:', err.message);
  }
}

/**
 * Trigger: QO Returns batch
 */
export async function triggerQOReturnedNotifications(batchId, reviewerUser, remarks) {
  try {
    const batch = await prisma.batch.findUnique({
      where: { id: batchId },
      include: {
        trainingCentre: {
          include: { staff: { include: { user: true } } },
        },
      },
    });

    if (!batch) return;

    const tcEmail = batch.trainingCentre?.contactEmail || batch.trainingCentre?.staff?.[0]?.user?.email;
    if (tcEmail) {
      const template = emailTemplates.qoBatchReturned({
        batch,
        tcName: batch.trainingCentre?.name,
        reviewerName: reviewerUser?.fullName || 'Quality Officer',
        remarks,
      });

      await createAndSendNotification({
        recipientEmail: tcEmail,
        recipientUserId: batch.trainingCentre?.staff?.[0]?.user?.id,
        role: 'TRAINING_CENTRE',
        subject: template.subject,
        message: `Batch ${batch.batchNumber} returned by Quality Auditor for resolution.`,
        htmlContent: template.html,
        notificationType: 'TC_BATCH_QO_RETURNED',
        relatedBatchId: batch.id,
      });
    }
  } catch (err) {
    console.error('[Notification Trigger Error - QO Returned]:', err.message);
  }
}

/**
 * Trigger: QO Rejects batch
 */
export async function triggerQORejectedNotifications(batchId, reviewerUser, remarks) {
  try {
    const batch = await prisma.batch.findUnique({
      where: { id: batchId },
      include: {
        trainingCentre: {
          include: { staff: { include: { user: true } } },
        },
      },
    });

    if (!batch) return;

    const tcEmail = batch.trainingCentre?.contactEmail || batch.trainingCentre?.staff?.[0]?.user?.email;
    if (tcEmail) {
      const template = emailTemplates.qoBatchRejected({
        batch,
        tcName: batch.trainingCentre?.name,
        reviewerName: reviewerUser?.fullName || 'Quality Officer',
        remarks,
      });

      await createAndSendNotification({
        recipientEmail: tcEmail,
        recipientUserId: batch.trainingCentre?.staff?.[0]?.user?.id,
        role: 'TRAINING_CENTRE',
        subject: template.subject,
        message: `Batch ${batch.batchNumber} has been terminally rejected by Quality Auditor.`,
        htmlContent: template.html,
        notificationType: 'TC_BATCH_QO_REJECTED',
        relatedBatchId: batch.id,
      });
    }
  } catch (err) {
    console.error('[Notification Trigger Error - QO Rejected]:', err.message);
  }
}

/**
 * Trigger: Certificate Revoked by State Admin
 */
export async function triggerCertificateRevokedNotifications(certificateId, reason, revokedBy) {
  try {
    const cert = await prisma.certificate.findUnique({
      where: { id: certificateId },
      include: {
        batch: { include: { course: true, trainingCentre: true } },
        batchCandidate: true,
      },
    });

    if (!cert) return;

    const candidateEmail = cert.batchCandidate?.candidateEmail;
    const courseTitle = cert.batch?.course?.title || 'Vocational Course';

    // 1. Notify Candidate
    if (candidateEmail && isValidEmail(candidateEmail)) {
      const candTemplate = emailTemplates.candidateCertificateRevoked({
        candidateName: cert.batchCandidate?.candidateName || 'Candidate',
        courseTitle,
        certificateNumber: cert.certificateNumber,
        verificationToken: cert.verificationToken,
        reason,
      });

      await createAndSendNotification({
        recipientEmail: candidateEmail,
        role: 'CANDIDATE',
        subject: candTemplate.subject,
        message: `Your SkillPass certificate ${cert.certificateNumber} has been officially revoked.`,
        htmlContent: candTemplate.html,
        notificationType: 'CANDIDATE_CERTIFICATE_REVOKED',
        relatedCertificateId: cert.id,
        relatedBatchId: cert.batchId,
      });
    }

    // 2. Notify State Admins (Audit Alert)
    const stateAdmins = await prisma.userRole.findMany({
      where: {
        role: { name: 'STATE_ADMIN' },
        user: { status: 'ACTIVE' },
      },
      include: { user: true },
    });

    for (const sa of stateAdmins) {
      if (sa.user?.email) {
        const adminTemplate = emailTemplates.adminCertificateRevokedAlert({
          certificateNumber: cert.certificateNumber,
          candidateName: cert.batchCandidate?.candidateName || 'Candidate',
          courseTitle,
          reason,
          revokedBy: revokedBy || 'State Admin',
        });

        await createAndSendNotification({
          recipientEmail: sa.user.email,
          recipientUserId: sa.user.id,
          role: 'STATE_ADMIN',
          subject: adminTemplate.subject,
          message: `Certificate ${cert.certificateNumber} revoked by ${revokedBy}. Reason: ${reason}`,
          htmlContent: adminTemplate.html,
          notificationType: 'ADMIN_CERTIFICATE_REVOKED',
          relatedCertificateId: cert.id,
          relatedBatchId: cert.batchId,
        });
      }
    }
  } catch (err) {
    console.error('[Notification Trigger Error - Cert Revoked]:', err.message);
  }
}

