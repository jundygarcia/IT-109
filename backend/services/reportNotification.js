const pool = require('../config/db');
const { sendEmail } = require('./emailService');
const MAX_ATTEMPTS = 4;
const retryDelay = attempts => Math.min(3600, 30 * 2 ** (attempts - 1));
const enabled = () => process.env.EMAIL_DELIVERY_ENABLED === 'true' && Boolean(process.env.EMAIL_USER && process.env.EMAIL_APP_PASSWORD);
// A session advisory lock prevents concurrent workers from sending the same notice.
// SMTP cannot guarantee exactly-once delivery if the process dies after acceptance.
async function deliverReportNotification(id, { db = pool, send = sendEmail, isEnabled = enabled } = {}) {
  if (!isEnabled()) return;
  const client = await db.connect();
  let locked = false;
  try {
    locked = (await client.query('SELECT pg_try_advisory_lock(10931, $1::int) AS locked', [id])).rows[0].locked;
    if (!locked) return;
    const { rows } = await client.query(`UPDATE notification_logs SET delivery_attempts=delivery_attempts+1,
      next_attempt_at=now()+interval '5 minutes' WHERE id=$1 AND notification_type='dumping_report_status'
      AND status='pending' AND delivery_attempts<$2 AND next_attempt_at<=now() RETURNING *`, [id, MAX_ATTEMPTS]);
    if (!rows.length) return;
    const n = rows[0];
    try {
      await send({to:n.recipient_email,subject:n.subject,message:n.message});
    } catch (error) {
      const permanent = Number(error.responseCode) >= 500 && Number(error.responseCode) < 600;
      await client.query(`UPDATE notification_logs SET status=$2,next_attempt_at=now()+$3*interval '1 second' WHERE id=$1`,
        [id, permanent || n.delivery_attempts >= MAX_ATTEMPTS ? 'failed' : 'pending', retryDelay(n.delivery_attempts)]);
      return;
    }
    await client.query("UPDATE notification_logs SET status='sent',sent_at=now() WHERE id=$1", [id]);
  } finally {
    try { if (locked) await client.query('SELECT pg_advisory_unlock(10931, $1::int)', [id]); }
    catch (error) { client.release(error); return; }
    client.release();
  }
}
function startReportNotificationWorker() {
  if (!enabled()) return;
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      await pool.query("UPDATE notification_logs SET status='failed' WHERE notification_type='dumping_report_status' AND status='pending' AND delivery_attempts >= $1 AND next_attempt_at<=now()", [MAX_ATTEMPTS]);
      const {rows} = await pool.query("SELECT id FROM notification_logs WHERE notification_type='dumping_report_status' AND status='pending' AND next_attempt_at<=now() AND delivery_attempts<$1 ORDER BY next_attempt_at,id LIMIT 20", [MAX_ATTEMPTS]);
      for (const {id} of rows) await deliverReportNotification(id);
    } catch { console.error('Report notification worker failed; will retry on next tick'); }
    finally { running = false; }
  }
  const timer = setInterval(tick, 15000); timer.unref(); void tick();
}
module.exports = {deliverReportNotification,startReportNotificationWorker,retryDelay};
