import nodemailer from 'nodemailer';

let transporter = null;

function getSmtpConfig() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const from = process.env.SMTP_FROM?.trim() || user || 'no-reply@noel-atelier.local';
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  return { host, port, user, pass, from, secure };
}

export function getNotificationStatus() {
  const smtp = getSmtpConfig();
  return {
    smtpConfigured: Boolean(smtp.host),
    webhookConfigured: Boolean(process.env.WEBHOOK_URL?.trim()),
    appBaseUrl: process.env.APP_BASE_URL?.trim() || '',
  };
}

function getTransporter() {
  const smtp = getSmtpConfig();
  if (!smtp.host) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    });
  }
  return transporter;
}

export async function sendEmail({ to, subject, text, html }) {
  const tx = getTransporter();
  if (!tx || !to) return { sent: false, reason: 'smtp_not_configured' };
  const smtp = getSmtpConfig();
  try {
    await tx.sendMail({
      from: smtp.from,
      to,
      subject,
      text,
      html: html || text.replace(/\n/g, '<br/>'),
    });
    return { sent: true };
  } catch (err) {
    console.warn('[Noel Atelier] SMTP send failed:', err.message);
    return { sent: false, reason: err.message };
  }
}

export async function sendWebhook({ event, title, message, groupName }) {
  const url = process.env.WEBHOOK_URL?.trim();
  if (!url) return { sent: false, reason: 'webhook_not_configured' };

  try {
    // Compatible with Discord (content), Slack (text), ntfy/generic JSON webhooks
    const payload = {
      event,
      title,
      group: groupName,
      message,
      text: `🎄 ${title}: ${message}`,
      content: `🎄 **${title}** — ${message}`,
      timestamp: new Date().toISOString(),
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    return { sent: res.ok, status: res.status };
  } catch (err) {
    console.warn('[Noel Atelier] Webhook dispatch failed:', err.message);
    return { sent: false, reason: err.message };
  }
}
