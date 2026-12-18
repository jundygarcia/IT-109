const pool = require('../config/db');
const { sendEmail, isEnabled } = require('../services/emailService');
const { notifyUsers } = require('../services/notificationService');
const { getPaging } = require('../utils/pagination');

/* ------------------------------------------------------------------
 * In-app notifications (every logged-in user, own notifications only)
 * ------------------------------------------------------------------ */

// GET /api/notifications/mine?unread=true&page=&limit=
exports.listMine = async (req, res) => {
  const { page, limit, offset } = getPaging(req.query);
  const unreadOnly = req.query.unread === 'true';
  const where = `user_id = $1 ${unreadOnly ? 'AND is_read = FALSE' : ''}`;
  const [rows, counts] = await Promise.all([
    pool.query(
      `SELECT id, type, title, message, link, is_read, read_at, created_at FROM notifications
       WHERE ${where} ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
      [req.user.id, limit, offset]
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE is_read = FALSE)::int AS unread
       FROM notifications WHERE user_id = $1`,
      [req.user.id]
    )
  ]);
  res.json({
    items: rows.rows,
    total: unreadOnly ? counts.rows[0].unread : counts.rows[0].total,
    unread: counts.rows[0].unread,
    page,
    limit
  });
};

exports.unreadCount = async (req, res) => {
  const r = await pool.query(
    'SELECT COUNT(*)::int AS unread FROM notifications WHERE user_id = $1 AND is_read = FALSE', [req.user.id]
  );
  res.json(r.rows[0]);
};

exports.markRead = async (req, res) => {
  // user_id in WHERE = a user can only touch their own notifications
  const r = await pool.query(
    `UPDATE notifications SET is_read = TRUE, read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
     WHERE id = $1 AND user_id = $2 RETURNING id, is_read`,
    [req.params.id, req.user.id]
  );
  if (!r.rows.length) return res.status(404).json({ message: 'Notification not found' });
  res.json({ message: 'Marked as read', notification: r.rows[0] });
};

exports.markAllRead = async (req, res) => {
  const r = await pool.query(
    `UPDATE notifications SET is_read = TRUE, read_at = CURRENT_TIMESTAMP
     WHERE user_id = $1 AND is_read = FALSE`,
    [req.user.id]
  );
  res.json({ message: `${r.rowCount} notification(s) marked as read`, updated: r.rowCount });
};

exports.removeMine = async (req, res) => {
  const r = await pool.query('DELETE FROM notifications WHERE id = $1 AND user_id = $2 RETURNING id', [req.params.id, req.user.id]);
  if (!r.rows.length) return res.status(404).json({ message: 'Notification not found' });
  res.json({ message: 'Notification deleted' });
};

/* ------------------------------------------------------------------
 * Admin: announcements and e-mail delivery log (Hector's original module)
 * ------------------------------------------------------------------ */

// POST /api/notifications/broadcast  { title, message, role?, barangay_id? }
exports.broadcast = async (req, res) => {
  const { title, message, role, barangay_id } = req.body;
  const where = ['is_active = TRUE'];
  const values = [];
  if (role) { values.push(role); where.push(`role = $${values.length}`); }
  if (barangay_id) { values.push(barangay_id); where.push(`barangay_id = $${values.length}`); }
  const users = await pool.query(`SELECT id FROM users WHERE ${where.join(' AND ')}`, values);
  const count = await notifyUsers(users.rows.map((u) => u.id), {
    type: 'announcement', title, message, link: '/notifications.html'
  });
  res.status(201).json({ message: `Announcement sent to ${count} user(s)`, recipients: count });
};

// POST /api/notifications/email - send one e-mail and save its status (Hector's original endpoint)
exports.sendNotification = async (req, res) => {
  const { user_id, notification_type, recipient_email, subject, message } = req.body;

  const result = await pool.query(
    `INSERT INTO notification_logs (user_id, notification_type, subject, message, recipient_email, status)
     VALUES ($1, $2, $3, $4, $5, 'pending') RETURNING id`,
    [user_id || null, notification_type || 'general', subject, message, recipient_email]
  );
  const notificationId = result.rows[0].id;

  if (!isEnabled()) {
    await pool.query(
      `UPDATE notification_logs SET status = 'skipped', error_message = 'Email not configured (EMAIL_TRANSPORT=disabled)' WHERE id = $1`,
      [notificationId]
    );
    return res.status(503).json({
      message: 'Notification was saved, but e-mail is not configured on this server',
      notification_id: notificationId,
      status: 'skipped'
    });
  }

  try {
    await sendEmail({ to: recipient_email, subject, message });
    await pool.query(
      `UPDATE notification_logs SET status = 'sent', sent_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [notificationId]
    );
    return res.status(200).json({
      message: 'Email notification sent successfully',
      notification_id: notificationId,
      status: 'sent'
    });
  } catch (emailError) {
    console.error('Email sending failed:', emailError.message);
    await pool.query(
      `UPDATE notification_logs SET status = 'failed', error_message = $2 WHERE id = $1`,
      [notificationId, String(emailError.message).slice(0, 500)]
    );
    return res.status(502).json({
      message: 'Notification was saved, but the email could not be sent',
      notification_id: notificationId,
      status: 'failed'
    });
  }
};

// GET /api/notifications?status=&page=&limit= - delivery history (admin)
exports.getNotifications = async (req, res) => {
  const { page, limit, offset } = getPaging(req.query);
  const values = [];
  let where = '';
  if (req.query.status) { values.push(req.query.status); where = `WHERE l.status = $1`; }
  const [rows, total, stats] = await Promise.all([
    pool.query(
      `SELECT l.*, u.full_name AS user_name FROM notification_logs l
       LEFT JOIN users u ON u.id = l.user_id ${where}
       ORDER BY l.created_at DESC, l.id DESC LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, limit, offset]
    ),
    pool.query(`SELECT COUNT(*)::int AS n FROM notification_logs l ${where}`, values),
    pool.query(`SELECT status, COUNT(*)::int AS total FROM notification_logs GROUP BY status`)
  ]);
  res.status(200).json({
    items: rows.rows,
    total: total.rows[0].n,
    page,
    limit,
    by_status: stats.rows,
    email_enabled: isEnabled()
  });
};
