/**
 * SkillPass Reusable HTML Email Templates
 * Professional, branded, responsive responsive email layouts for official communications.
 */

const BASE_FRONTEND_URL = process.env.CLIENT_URL || 'http://localhost:5173';

function baseTemplate({ title, preheader, content, callToAction }) {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0b0f19; margin: 0; padding: 0; color: #e2e8f0; }
    .wrapper { width: 100%; max-width: 600px; margin: 30px auto; background-color: #0f172a; border-radius: 16px; border: 1px solid #1e293b; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5); }
    .header { padding: 28px 32px; background: linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%); border-bottom: 1px solid #334155; }
    .brand { font-size: 20px; font-weight: 800; color: #ffffff; letter-spacing: -0.5px; display: inline-flex; align-items: center; gap: 8px; }
    .badge { background: rgba(168, 85, 247, 0.2); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.4); font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 9999px; text-transform: uppercase; margin-left: 8px; }
    .body { padding: 32px; font-size: 14px; line-height: 1.6; color: #cbd5e1; }
    .details-box { background-color: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 20px; margin: 24px 0; }
    .details-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #2d3748; font-size: 13px; }
    .details-row:last-child { border-bottom: none; }
    .details-label { color: #94a3b8; font-weight: 600; }
    .details-value { color: #f8fafc; font-weight: 600; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    .status-pill { display: inline-block; padding: 4px 12px; border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; }
    .status-success { background: rgba(16, 185, 129, 0.2); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.4); }
    .status-warning { background: rgba(245, 158, 11, 0.2); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.4); }
    .status-danger { background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid rgba(239, 68, 68, 0.4); }
    .status-info { background: rgba(99, 102, 241, 0.2); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.4); }
    .btn { display: inline-block; background-color: #7c3aed; color: #ffffff !important; text-decoration: none; font-size: 13px; font-weight: 700; padding: 12px 28px; border-radius: 10px; margin-top: 16px; box-shadow: 0 4px 12px rgba(124, 58, 237, 0.3); }
    .btn:hover { background-color: #6d28d9; }
    .remarks-box { background: rgba(245, 158, 11, 0.1); border-left: 4px solid #f59e0b; padding: 14px 16px; border-radius: 0 8px 8px 0; margin: 18px 0; font-size: 13px; color: #fef3c7; }
    .remarks-box.danger { background: rgba(239, 68, 68, 0.1); border-left-color: #ef4444; color: #fee2e2; }
    .footer { padding: 24px 32px; background-color: #0a0f1d; border-top: 1px solid #1e293b; font-size: 11px; color: #64748b; line-height: 1.5; text-align: center; }
  </style>
</head>
<body>
  <div style="display:none;font-size:1px;color:#333;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;">
    ${preheader || title}
  </div>
  <div class="wrapper">
    <div class="header">
      <div class="brand">
        🛡️ SkillPass <span class="badge">Official Notification</span>
      </div>
    </div>
    <div class="body">
      ${content}
      ${callToAction ? `<div style="text-align: center; margin-top: 24px;"><a href="${callToAction.url}" class="btn">${callToAction.label}</a></div>` : ''}
    </div>
    <div class="footer">
      <p>This is an automated notification from SkillPass — State Skill Development Credential Engine.<br>
      Please do not reply directly to this email. For verification queries, visit the public verification portal.</p>
      <p style="margin-top: 8px; color: #475569;">© ${new Date().getFullYear()} SkillPass Authority. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `;
}

export const emailTemplates = {
  // 1. TC: Batch Submitted
  tcBatchSubmitted({ batch, tcName, recipientName }) {
    const title = `Batch Submitted: ${batch.batchNumber}`;
    const content = `
      <h2 style="color:#ffffff; margin-top:0; font-size:18px;">Batch Successfully Submitted for District Review</h2>
      <p>Dear ${recipientName || 'Training Centre Officer'},</p>
      <p>Your batch <strong>${batch.name}</strong> (${batch.batchNumber}) has been officially submitted to the assigned District Officer for verification.</p>
      <div class="details-box">
        <div class="details-row"><span class="details-label">Batch Number:</span><span class="details-value">${batch.batchNumber}</span></div>
        <div class="details-row"><span class="details-label">Training Centre:</span><span class="details-value">${tcName}</span></div>
        <div class="details-row"><span class="details-label">Total Candidates:</span><span class="details-value">${batch.totalCandidates || batch.candidates?.length || '—'}</span></div>
        <div class="details-row"><span class="details-label">Submission Status:</span><span class="details-value"><span class="status-pill status-info">SUBMITTED TO DISTRICT</span></span></div>
      </div>
      <p>The District Officer will inspect the candidate roster and perform physical verification. You will receive updates as the batch moves through the governance workflow.</p>
    `;
    return {
      subject: `[SkillPass] Batch Submitted for Review – ${batch.batchNumber}`,
      html: baseTemplate({
        title,
        preheader: `Batch ${batch.batchNumber} submitted to District Officer.`,
        content,
        callToAction: {
          label: 'View Batch Details',
          url: `${BASE_FRONTEND_URL}/tc/batches/${batch.id}`,
        },
      }),
    };
  },

  // 2. DO: New Batch Assigned
  doBatchAssigned({ batch, tcName, districtName, doName }) {
    const title = `New Batch Pending Review: ${batch.batchNumber}`;
    const content = `
      <h2 style="color:#ffffff; margin-top:0; font-size:18px;">New Vocational Batch Assigned for District Verification</h2>
      <p>Dear ${doName || 'District Officer'},</p>
      <p>A new vocational training batch has been submitted in your jurisdiction (<strong>${districtName || 'Assigned District'}</strong>) and is pending your endorsement.</p>
      <div class="details-box">
        <div class="details-row"><span class="details-label">Batch Number:</span><span class="details-value">${batch.batchNumber}</span></div>
        <div class="details-row"><span class="details-label">Batch Name:</span><span class="details-value">${batch.name}</span></div>
        <div class="details-row"><span class="details-label">Training Centre:</span><span class="details-value">${tcName}</span></div>
        <div class="details-row"><span class="details-label">Candidates Roster:</span><span class="details-value">${batch.totalCandidates || '—'} Candidates</span></div>
        <div class="details-row"><span class="details-label">Current Status:</span><span class="details-value"><span class="status-pill status-warning">PENDING DISTRICT AUDIT</span></span></div>
      </div>
      <p>Please inspect the candidate attendance, theory marks, and practical assessments, then proceed with approval, return, or rejection.</p>
    `;
    return {
      subject: `[SkillPass Action Required] New Batch Pending District Audit – ${batch.batchNumber}`,
      html: baseTemplate({
        title,
        preheader: `Action required: New batch ${batch.batchNumber} assigned in ${districtName}`,
        content,
        callToAction: {
          label: 'Inspect & Review Batch',
          url: `${BASE_FRONTEND_URL}/do/batches/${batch.id}`,
        },
      }),
    };
  },

  // 3. TC & QO: DO Approved
  doBatchApproved({ batch, tcName, reviewerName, remarks }) {
    const title = `Batch Endorsed by District Officer: ${batch.batchNumber}`;
    const content = `
      <h2 style="color:#ffffff; margin-top:0; font-size:18px;">District Officer Approval Granted</h2>
      <p>Batch <strong>${batch.name}</strong> (${batch.batchNumber}) submitted by <strong>${tcName}</strong> has been audited and approved by District Officer <strong>${reviewerName}</strong>.</p>
      <div class="details-box">
        <div class="details-row"><span class="details-label">Batch:</span><span class="details-value">${batch.batchNumber}</span></div>
        <div class="details-row"><span class="details-label">Verified By:</span><span class="details-value">${reviewerName}</span></div>
        <div class="details-row"><span class="details-label">Next Stage:</span><span class="details-value"><span class="status-pill status-info">UNDER QUALITY REVIEW</span></span></div>
      </div>
      ${remarks ? `<div class="remarks-box"><strong>District Officer Remarks:</strong><br>${remarks}</div>` : ''}
      <p>The batch has now moved to the State Quality Review Queue for final quality auditing and certification sign-off.</p>
    `;
    return {
      subject: `[SkillPass] Batch Approved by DO – ${batch.batchNumber}`,
      html: baseTemplate({
        title,
        preheader: `Batch ${batch.batchNumber} approved by DO and forwarded to QO`,
        content,
        callToAction: {
          label: 'View Batch Status',
          url: `${BASE_FRONTEND_URL}/tc/batches/${batch.id}`,
        },
      }),
    };
  },

  // 4. TC: DO Returned
  doBatchReturned({ batch, tcName, reviewerName, remarks }) {
    const title = `Action Required: Batch Returned by DO: ${batch.batchNumber}`;
    const content = `
      <h2 style="color:#f59e0b; margin-top:0; font-size:18px;">Batch Returned for Data Correction</h2>
      <p>Dear ${tcName} Administrator,</p>
      <p>District Officer <strong>${reviewerName}</strong> has reviewed batch <strong>${batch.name}</strong> (${batch.batchNumber}) and returned it for data corrections.</p>
      ${remarks ? `<div class="remarks-box"><strong>Mandatory Correction Remarks:</strong><br>${remarks}</div>` : ''}
      <p>Please edit the specified candidate records in the Training Centre portal and re-submit the batch for review once corrected.</p>
    `;
    return {
      subject: `[SkillPass Action Required] Batch Returned for Correction – ${batch.batchNumber}`,
      html: baseTemplate({
        title,
        preheader: `Batch ${batch.batchNumber} returned by District Officer for correction`,
        content,
        callToAction: {
          label: 'Correct & Resubmit Batch',
          url: `${BASE_FRONTEND_URL}/tc/batches/${batch.id}`,
        },
      }),
    };
  },

  // 5. TC: DO Rejected
  doBatchRejected({ batch, tcName, reviewerName, remarks }) {
    const title = `Notice: Batch Rejected by DO: ${batch.batchNumber}`;
    const content = `
      <h2 style="color:#ef4444; margin-top:0; font-size:18px;">Batch Rejected by District Officer</h2>
      <p>Dear ${tcName} Administrator,</p>
      <p>Batch <strong>${batch.name}</strong> (${batch.batchNumber}) has been <span class="status-pill status-danger">REJECTED</span> by District Officer <strong>${reviewerName}</strong>.</p>
      ${remarks ? `<div class="remarks-box danger"><strong>Official Rejection Reason:</strong><br>${remarks}</div>` : ''}
      <p>This batch has been terminalized from the district audit queue and will not proceed to quality review.</p>
    `;
    return {
      subject: `[SkillPass] Batch Rejected by District Officer – ${batch.batchNumber}`,
      html: baseTemplate({
        title,
        preheader: `Batch ${batch.batchNumber} was rejected by District Officer`,
        content,
        callToAction: {
          label: 'View Batch History',
          url: `${BASE_FRONTEND_URL}/tc/batches/${batch.id}`,
        },
      }),
    };
  },

  // 6. QO: New Batch Forwarded
  qoBatchForwarded({ batch, tcName, districtName, reviewerName }) {
    const title = `New Batch in Quality Review Queue: ${batch.batchNumber}`;
    const content = `
      <h2 style="color:#ffffff; margin-top:0; font-size:18px;">Batch Forwarded for Quality Audit</h2>
      <p>A new batch has received District Officer verification and is now queued for state-level Quality Audit.</p>
      <div class="details-box">
        <div class="details-row"><span class="details-label">Batch Number:</span><span class="details-value">${batch.batchNumber}</span></div>
        <div class="details-row"><span class="details-label">Training Centre:</span><span class="details-value">${tcName}</span></div>
        <div class="details-row"><span class="details-label">District:</span><span class="details-value">${districtName}</span></div>
        <div class="details-row"><span class="details-label">Endorsed By:</span><span class="details-value">${reviewerName}</span></div>
        <div class="details-row"><span class="details-label">Review Status:</span><span class="details-value"><span class="status-pill status-info">UNDER QUALITY REVIEW</span></span></div>
      </div>
      <p>Please perform course rule verification and compliance assessment before authorizing certificate issuance.</p>
    `;
    return {
      subject: `[SkillPass QO Queue] Batch Forwarded for Quality Review – ${batch.batchNumber}`,
      html: baseTemplate({
        title,
        preheader: `Batch ${batch.batchNumber} endorsed by DO and queued for QO audit`,
        content,
        callToAction: {
          label: 'Inspect Batch in QO Portal',
          url: `${BASE_FRONTEND_URL}/qo/dashboard`,
        },
      }),
    };
  },

  // 7. TC & Admin: QO Approved & Certs Issued
  qoBatchApproved({ batch, tcName, certCount, remarks }) {
    const title = `Certificates Issued for Batch: ${batch.batchNumber}`;
    const content = `
      <h2 style="color:#10b981; margin-top:0; font-size:18px;">Quality Approval Granted — Certificates Generated</h2>
      <p>Quality Officer review for batch <strong>${batch.name}</strong> (${batch.batchNumber}) is complete. All eligible candidates have been verified and issued cryptographic certificates.</p>
      <div class="details-box">
        <div class="details-row"><span class="details-label">Batch:</span><span class="details-value">${batch.batchNumber}</span></div>
        <div class="details-row"><span class="details-label">Training Centre:</span><span class="details-value">${tcName}</span></div>
        <div class="details-row"><span class="details-label">Certificates Issued:</span><span class="details-value">${certCount} Candidates</span></div>
        <div class="details-row"><span class="details-label">Status:</span><span class="details-value"><span class="status-pill status-success">APPROVED FOR ISSUANCE</span></span></div>
      </div>
      ${remarks ? `<div class="remarks-box"><strong>Quality Officer Remarks:</strong><br>${remarks}</div>` : ''}
      <p>Candidates can now independently verify and download authentic certificates on the public verification portal.</p>
    `;
    return {
      subject: `[SkillPass Success] Batch Approved & Certificates Issued – ${batch.batchNumber}`,
      html: baseTemplate({
        title,
        preheader: `${certCount} certificates generated for batch ${batch.batchNumber}`,
        content,
        callToAction: {
          label: 'View Issued Batch',
          url: `${BASE_FRONTEND_URL}/tc/batches/${batch.id}`,
        },
      }),
    };
  },

  // 8. TC: QO Returned
  qoBatchReturned({ batch, tcName, reviewerName, remarks }) {
    const title = `Quality Discrepancy: Batch Returned by QO: ${batch.batchNumber}`;
    const content = `
      <h2 style="color:#f59e0b; margin-top:0; font-size:18px;">Batch Returned by Quality Auditor</h2>
      <p>Dear ${tcName} Administrator,</p>
      <p>State Quality Officer <strong>${reviewerName}</strong> has audited batch <strong>${batch.name}</strong> (${batch.batchNumber}) and identified discrepancies that require resolution.</p>
      ${remarks ? `<div class="remarks-box"><strong>Quality Discrepancy Details:</strong><br>${remarks}</div>` : ''}
      <p>Please resolve the issues and resubmit the batch through the governance pipeline.</p>
    `;
    return {
      subject: `[SkillPass Action Required] Quality Audit Returned Batch – ${batch.batchNumber}`,
      html: baseTemplate({
        title,
        preheader: `Quality Officer returned batch ${batch.batchNumber}`,
        content,
        callToAction: {
          label: 'Review Discrepancies',
          url: `${BASE_FRONTEND_URL}/tc/batches/${batch.id}`,
        },
      }),
    };
  },

  // 9. TC & Admin: QO Rejected
  qoBatchRejected({ batch, tcName, reviewerName, remarks }) {
    const title = `Notice: Batch Terminal Rejection by QO: ${batch.batchNumber}`;
    const content = `
      <h2 style="color:#ef4444; margin-top:0; font-size:18px;">Batch Terminally Rejected by Quality Auditor</h2>
      <p>Batch <strong>${batch.name}</strong> (${batch.batchNumber}) has undergone formal Quality Review and received a <span class="status-pill status-danger">QO_REJECTED</span> determination.</p>
      ${remarks ? `<div class="remarks-box danger"><strong>Quality Audit Rejection Reason:</strong><br>${remarks}</div>` : ''}
      <p>No certificates will be generated for this batch. The record has been permanently archived in the State Audit logs.</p>
    `;
    return {
      subject: `[SkillPass Audit] Batch Quality Rejected – ${batch.batchNumber}`,
      html: baseTemplate({
        title,
        preheader: `Batch ${batch.batchNumber} terminally rejected by Quality Officer`,
        content,
        callToAction: {
          label: 'View Batch History',
          url: `${BASE_FRONTEND_URL}/tc/batches/${batch.id}`,
        },
      }),
    };
  },

  // 10. Candidate: Certificate Issued
  candidateCertificateIssued({ candidateName, courseTitle, certificateNumber, verificationToken, grade }) {
    const title = `SkillPass Verified Certificate Issued`;
    const verifyUrl = `${BASE_FRONTEND_URL}/verify?token=${verificationToken}`;
    const content = `
      <h2 style="color:#10b981; margin-top:0; font-size:18px;">Congratulations, ${candidateName}!</h2>
      <p>Your official SkillPass vocational certification in <strong>${courseTitle}</strong> has been successfully approved by the State Examination & Quality Authority.</p>
      <div class="details-box">
        <div class="details-row"><span class="details-label">Certificate Number:</span><span class="details-value">${certificateNumber}</span></div>
        <div class="details-row"><span class="details-label">Course:</span><span class="details-value">${courseTitle}</span></div>
        ${grade ? `<div class="details-row"><span class="details-label">Grade Awarded:</span><span class="details-value">${grade}</span></div>` : ''}
        <div class="details-row"><span class="details-label">Authenticity Status:</span><span class="details-value"><span class="status-pill status-success">OFFICIALLY ISSUED</span></span></div>
      </div>
      <p>Your credential is cryptographically anchored. Employers and educational institutions can verify your certificate instantly using the public verification link below without logging in.</p>
    `;
    return {
      subject: `[SkillPass] Your Official Certificate Has Been Issued – ${certificateNumber}`,
      html: baseTemplate({
        title,
        preheader: `Congratulations! Your certificate ${certificateNumber} is now issued and verifiable.`,
        content,
        callToAction: {
          label: 'Verify & Download Certificate',
          url: verifyUrl,
        },
      }),
    };
  },

  // 11. Candidate: Certificate Revoked
  candidateCertificateRevoked({ candidateName, courseTitle, certificateNumber, verificationToken, reason }) {
    const title = `Notice of Certificate Revocation`;
    const verifyUrl = `${BASE_FRONTEND_URL}/verify?token=${verificationToken}`;
    const content = `
      <h2 style="color:#ef4444; margin-top:0; font-size:18px;">Notice of Certificate Revocation</h2>
      <p>Dear ${candidateName},</p>
      <p>Please be advised that your SkillPass certificate for <strong>${courseTitle}</strong> (${certificateNumber}) has been officially <span class="status-pill status-danger">REVOKED</span> by the State Administration.</p>
      <div class="details-box">
        <div class="details-row"><span class="details-label">Certificate Number:</span><span class="details-value">${certificateNumber}</span></div>
        <div class="details-row"><span class="details-label">Course:</span><span class="details-value">${courseTitle}</span></div>
        <div class="details-row"><span class="details-label">Status:</span><span class="details-value"><span class="status-pill status-danger">REVOKED</span></span></div>
      </div>
      ${reason ? `<div class="remarks-box danger"><strong>Official Revocation Reason:</strong><br>${reason}</div>` : ''}
      <p>Public verification lookups for this certificate will now reflect its REVOKED status.</p>
    `;
    return {
      subject: `[SkillPass Official Notice] Certificate Revocation Notice – ${certificateNumber}`,
      html: baseTemplate({
        title,
        preheader: `Certificate ${certificateNumber} has been revoked`,
        content,
        callToAction: {
          label: 'Check Verification Record',
          url: verifyUrl,
        },
      }),
    };
  },

  // 12. State Admin: Certificate Revoked Alert
  adminCertificateRevokedAlert({ certificateNumber, candidateName, courseTitle, reason, revokedBy }) {
    const title = `State Admin Audit: Certificate Revoked`;
    const content = `
      <h2 style="color:#ef4444; margin-top:0; font-size:18px;">Certificate Revocation Executed</h2>
      <p>State Governance Authority audit record: A certificate has been permanently revoked.</p>
      <div class="details-box">
        <div class="details-row"><span class="details-label">Certificate No:</span><span class="details-value">${certificateNumber}</span></div>
        <div class="details-row"><span class="details-label">Candidate:</span><span class="details-value">${candidateName}</span></div>
        <div class="details-row"><span class="details-label">Course:</span><span class="details-value">${courseTitle}</span></div>
        <div class="details-row"><span class="details-label">Revoked By:</span><span class="details-value">${revokedBy}</span></div>
      </div>
      <div class="remarks-box danger"><strong>Mandatory Reason:</strong><br>${reason}</div>
    `;
    return {
      subject: `[SkillPass Audit] Certificate Revoked – ${certificateNumber}`,
      html: baseTemplate({
        title,
        preheader: `Audit Alert: Certificate ${certificateNumber} revoked by ${revokedBy}`,
        content,
        callToAction: {
          label: 'View Certificate Registry',
          url: `${BASE_FRONTEND_URL}/admin/certificates`,
        },
      }),
    };
  },
};

