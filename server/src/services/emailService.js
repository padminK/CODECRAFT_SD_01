/**
 * SkillPass Email Service
 * Manages Nodemailer SMTP transport, email validation, and mocked testing transport.
 */

import nodemailer from 'nodemailer';

// Email address validation regex (RFC 5322 compliant subset)
const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

let transporterInstance = null;
const mockSentEmails = [];

export function isMockMode() {
  return process.env.NODE_ENV === 'test' || process.env.MOCK_EMAIL === 'true';
}

export function getMockSentEmails() {
  return [...mockSentEmails];
}

export function clearMockSentEmails() {
  mockSentEmails.length = 0;
}

export function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  const trimmed = email.trim();
  return trimmed.length <= 254 && EMAIL_REGEX.test(trimmed);
}

/**
 * Initializes or reuses the Nodemailer transport instance
 */
export function getTransporter() {
  if (transporterInstance) {
    return transporterInstance;
  }

  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  transporterInstance = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: user && pass ? { user, pass } : undefined,
    tls: {
      rejectUnauthorized: process.env.NODE_ENV === 'production',
    },
  });

  return transporterInstance;
}

/**
 * Sends an email notification.
 * @param {Object} options
 * @param {string} options.to - Recipient email
 * @param {string} options.subject - Email subject
 * @param {string} options.html - HTML content
 * @param {string} [options.text] - Plaintext fallback
 * @returns {Promise<{ success: boolean, messageId?: string, error?: string }>}
 */
export async function sendEmail({ to, subject, html, text }) {
  if (!to || !isValidEmail(to)) {
    return {
      success: false,
      error: `Invalid recipient email address: "${to}"`,
    };
  }

  if (!subject || !subject.trim()) {
    return {
      success: false,
      error: 'Email subject cannot be empty.',
    };
  }

  const fromEmail = process.env.EMAIL_FROM || process.env.SMTP_USER || 'no-reply@skillpass.gov.in';
  const fromName = process.env.EMAIL_FROM_NAME || 'SkillPass';
  const from = `"${fromName}" <${fromEmail}>`;

  // Automated Mock Mode during tests to prevent sending live emails
  if (isMockMode()) {
    const messageId = `mock-msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const mockRecord = {
      messageId,
      to,
      from,
      subject,
      html,
      text: text || '',
      sentAt: new Date(),
    };
    mockSentEmails.push(mockRecord);
    return {
      success: true,
      messageId,
      mock: true,
    };
  }

  try {
    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from,
      to: to.trim(),
      subject: subject.trim(),
      html,
      text: text || subject,
    });

    return {
      success: true,
      messageId: info.messageId,
    };
  } catch (error) {
    // Sanitize error string to never expose passwords or connection strings in logs
    const safeError = (error.message || 'SMTP delivery failure')
      .replace(new RegExp(process.env.SMTP_PASS || '---', 'g'), '******');

    console.error(`[EmailService Error] Failed to send email to ${to}: ${safeError}`);
    return {
      success: false,
      error: safeError,
    };
  }
}

