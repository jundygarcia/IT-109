const nodemailer = require('nodemailer');

/*
 * E-mail adapter (Hector - notifications)
 *
 * EMAIL_TRANSPORT in .env decides what happens:
 *   disabled (default) - nothing is sent; deliveries are logged as "skipped"
 *   gmail              - real Gmail SMTP using EMAIL_USER + EMAIL_APP_PASSWORD
 *   smtp               - any SMTP server (SMTP_HOST, SMTP_PORT, SMTP_SECURE, EMAIL_USER, EMAIL_APP_PASSWORD)
 *   json               - local test adapter: builds the full message but never
 *                        connects to any server (used by the automated tests)
 */
let transporter = null;
let transporterMode = null;

function mode() {
  return (process.env.EMAIL_TRANSPORT || 'disabled').toLowerCase();
}

function isEnabled() {
  const m = mode();
  if (m === 'json') return true;
  if (m === 'gmail' || m === 'smtp') {
    return Boolean(process.env.EMAIL_USER && process.env.EMAIL_APP_PASSWORD);
  }
  return false;
}

function getTransporter() {
  const m = mode();
  if (transporter && transporterMode === m) return transporter;

  if (m === 'json') {
    transporter = nodemailer.createTransport({ jsonTransport: true });
  } else if (m === 'gmail') {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_APP_PASSWORD }
    });
  } else if (m === 'smtp') {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true',
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_APP_PASSWORD }
    });
  } else {
    transporter = null;
  }
  transporterMode = m;
  return transporter;
}

// Sends one e-mail. Throws when sending fails so the caller can log "failed".
async function sendEmail({ to, subject, message }) {
  if (!isEnabled()) {
    const err = new Error('Email configuration is missing');
    err.code = 'EMAIL_DISABLED';
    throw err;
  }
  const t = getTransporter();
  const from = process.env.EMAIL_USER || 'no-reply@ecosync.local';
  return t.sendMail({
    from: `"EcoSync Notifications" <${from}>`,
    to,
    subject,
    text: message
  });
}

module.exports = { sendEmail, isEnabled, mode };
