const pool = require('../config/db');
const { sendEmail, isEnabled } = require('./emailService');

/*
 * Notification service (Hector)
 * 1. Always saves an in-app notification for each user (bell icon).
 * 2. If e-mail is configured, also e-mails the user and records the
 *    delivery result in notification_logs (sent / failed / skipped).
 * A failed e-mail never breaks the main action (e.g. saving a report).
 */

const pending = new Set();

async function deliverEmail(user, notif) {
  const base = [user.id, notif.id, notif.type, notif.title.slice(0, 200), notif.message, user.email];
  if (!isEnabled()) {
    await pool.query(
      `INSERT INTO notification_logs
         (user_id, notification_id, channel, notification_type, subject, message, recipient_email, status, error_message)
       VALUES ($1,$2,'email',$3,$4,$5,$6,'skipped','Email not configured (EMAIL_TRANSPORT=disabled)')`,
      base
    );
    return 'skipped';
  }
  const log = await pool.query(
    `INSERT INTO notification_logs
       (user_id, notification_id, channel, notification_type, subject, message, recipient_email, status)
     VALUES ($1,$2,'email',$3,$4,$5,$6,'pending') RETURNING id`,
    base
  );
  try {
    await sendEmail({ to: user.email, subject: notif.title, message: notif.message });
    await pool.query(
      `UPDATE notification_logs SET status='sent', sent_at=CURRENT_TIMESTAMP WHERE id=$1`,
      [log.rows[0].id]
    );
    return 'sent';
  } catch (err) {
    await pool.query(
      `UPDATE notification_logs SET status='failed', error_message=$2 WHERE id=$1`,
      [log.rows[0].id, String(err.message).slice(0, 500)]
    );
    return 'failed';
  }
}

/**
 * Notify a list of user ids.
 * @param {number[]} userIds
 * @param {{type:string,title:string,message:string,link?:string,email?:boolean}} n
 * @returns {Promise<number>} number of in-app notifications created
 */
async function notifyUsers(userIds, n) {
  const ids = [...new Set((userIds || []).filter(Boolean).map(Number))];
  if (!ids.length) return 0;

  const result = await pool.query(
    `INSERT INTO notifications (user_id, type, title, message, link)
     SELECT u.id, $2, $3, $4, $5 FROM users u
     WHERE u.id = ANY($1::int[]) AND u.is_active = TRUE
     RETURNING id, user_id, type, title, message`,
    [ids, n.type, n.title.slice(0, 200), n.message, n.link || null]
  );

  if (n.email !== false && result.rows.length) {
    const users = await pool.query('SELECT id, email FROM users WHERE id = ANY($1::int[])', [ids]);
    const byId = new Map(users.rows.map((u) => [u.id, u]));
    // E-mails run in the background so the user does not wait for SMTP
    const job = Promise.allSettled(
      result.rows.map((notif) => deliverEmail(byId.get(notif.user_id), notif))
    ).catch((err) => console.error('Notification delivery error:', err.message));
    pending.add(job);
    job.finally(() => pending.delete(job));
  }
  return result.rows.length;
}

async function notifyBarangayResidents(barangayId, n) {
  const r = await pool.query(
    `SELECT id FROM users WHERE barangay_id = $1 AND role = 'resident' AND is_active = TRUE`,
    [barangayId]
  );
  return notifyUsers(r.rows.map((x) => x.id), n);
}

async function notifyRole(role, n) {
  const r = await pool.query('SELECT id FROM users WHERE role = $1 AND is_active = TRUE', [role]);
  return notifyUsers(r.rows.map((x) => x.id), n);
}

// Used by tests and graceful shutdown: wait for background e-mails to finish
async function flush() {
  await Promise.allSettled([...pending]);
}

// Wrapper so a notification problem never fails the main request
function safeNotify(promise) {
  return Promise.resolve(promise).catch((err) => {
    console.error('Notification error:', err.message);
    return 0;
  });
}

module.exports = { notifyUsers, notifyBarangayResidents, notifyRole, deliverEmail, flush, safeNotify };
