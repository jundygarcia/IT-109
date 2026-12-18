const pool = require('../config/db');
const { notifyBarangayResidents, notifyUsers, safeNotify } = require('../services/notificationService');
const { fmtTime } = require('./scheduleController');

/*
 * Community cleanup events (Hector)
 * Admin: full CRUD + reminders. Residents and collectors: view.
 */

const SELECT = `
  SELECT ce.*, b.name AS barangay_name, u.full_name AS organizer_name,
         COUNT(cs.id) FILTER (WHERE cs.status IN ('registered','attended'))::int AS total_signups,
         COUNT(cs.id) FILTER (WHERE cs.status = 'attended')::int AS total_attended`;
const FROM = `
  FROM cleanup_events ce
  JOIN barangays b ON ce.barangay_id = b.id
  LEFT JOIN users u ON ce.created_by = u.id
  LEFT JOIN cleanup_signups cs ON ce.id = cs.event_id`;
const GROUP = 'GROUP BY ce.id, b.name, u.full_name';

// GET: View cleanup events (?status=&barangay_id=&upcoming=true)
exports.list = async (req, res) => {
  const where = [];
  const values = [];
  if (req.query.status) { values.push(req.query.status); where.push(`ce.status = $${values.length}`); }
  if (req.query.barangay_id) { values.push(req.query.barangay_id); where.push(`ce.barangay_id = $${values.length}`); }
  if (req.query.upcoming === 'true') where.push('ce.event_date >= CURRENT_DATE');

  values.push(req.user.id);
  const mine = `(SELECT status FROM cleanup_signups m WHERE m.event_id = ce.id AND m.resident_id = $${values.length}) AS my_signup_status`;
  const result = await pool.query(
    `${SELECT}, ${mine} ${FROM} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ${GROUP}
     ORDER BY ce.event_date ASC, ce.start_time ASC`,
    values
  );
  res.json(result.rows);
};

// GET: View one cleanup event
exports.getOne = async (req, res) => {
  const result = await pool.query(`${SELECT} ${FROM} WHERE ce.id = $1 ${GROUP}`, [req.params.id]);
  if (result.rows.length === 0) return res.status(404).json({ message: 'Cleanup event not found' });
  res.json(result.rows[0]);
};

function eventText(e) {
  return `"${e.title}" on ${e.event_date} at ${fmtTime(e.start_time)}, ${e.location}.`;
}

// POST: Create cleanup event (admin) and tell residents of that barangay
exports.create = async (req, res) => {
  const { title, description, barangay_id, event_date, start_time, end_time, location, latitude, longitude, max_participants } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO cleanup_events
         (title, description, barangay_id, event_date, start_time, end_time, location, latitude, longitude, max_participants, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [title, description || null, barangay_id, event_date, start_time, end_time || null, location,
        latitude ?? null, longitude ?? null, max_participants || null, req.user.id]
    );
    const event = result.rows[0];
    await safeNotify(notifyBarangayResidents(event.barangay_id, {
      type: 'cleanup_event',
      title: 'New community cleanup event',
      message: `Join us: ${eventText(event)} Register in EcoSync to join.`,
      link: '/cleanups.html'
    }));
    res.status(201).json({ message: 'Cleanup event created successfully', event });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    if (err.code === '23514') return res.status(400).json({ message: 'End time must be after start time' });
    throw err;
  }
};

// PUT: Update cleanup event (admin). Registered residents are told about changes.
exports.update = async (req, res) => {
  const { title, description, barangay_id, event_date, start_time, end_time, location, status, latitude, longitude, max_participants } = req.body;
  const before = await pool.query('SELECT status FROM cleanup_events WHERE id = $1', [req.params.id]);
  if (!before.rows.length) return res.status(404).json({ message: 'Cleanup event not found' });
  try {
    const result = await pool.query(
      `UPDATE cleanup_events
       SET title = $1, description = $2, barangay_id = $3, event_date = $4, start_time = $5,
           end_time = $6, location = $7, status = $8, latitude = $9, longitude = $10, max_participants = $11
       WHERE id = $12 RETURNING *`,
      [title, description || null, barangay_id, event_date, start_time, end_time || null, location,
        status, latitude ?? null, longitude ?? null, max_participants || null, req.params.id]
    );
    const event = result.rows[0];
    const reg = await pool.query(
      `SELECT resident_id FROM cleanup_signups WHERE event_id = $1 AND status IN ('registered','attended')`, [event.id]
    );
    const changed = before.rows[0].status !== status;
    await safeNotify(notifyUsers(reg.rows.map((r) => r.resident_id), {
      type: 'cleanup_event',
      title: changed && status === 'cancelled' ? 'Cleanup event cancelled' : 'Cleanup event updated',
      message: changed && status === 'cancelled'
        ? `Sorry, the cleanup event ${eventText(event)} has been cancelled.`
        : `Please check the latest details: ${eventText(event)}`,
      link: '/cleanups.html'
    }));
    res.json({ message: 'Cleanup event updated successfully', event });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    if (err.code === '23514') return res.status(400).json({ message: 'End time must be after start time' });
    throw err;
  }
};

// DELETE: Remove cleanup event (admin)
exports.remove = async (req, res) => {
  const result = await pool.query('DELETE FROM cleanup_events WHERE id = $1 RETURNING id', [req.params.id]);
  if (result.rows.length === 0) return res.status(404).json({ message: 'Cleanup event not found' });
  res.json({ message: 'Cleanup event deleted successfully' });
};

// POST /:id/remind - send a reminder to everyone registered (admin)
exports.remind = async (req, res) => {
  const e = await pool.query('SELECT * FROM cleanup_events WHERE id = $1', [req.params.id]);
  const event = e.rows[0];
  if (!event) return res.status(404).json({ message: 'Cleanup event not found' });
  if (event.status !== 'scheduled') return res.status(409).json({ message: 'Only scheduled events can send reminders' });
  const reg = await pool.query(
    `SELECT resident_id FROM cleanup_signups WHERE event_id = $1 AND status = 'registered'`, [event.id]
  );
  const sent = await notifyUsers(reg.rows.map((r) => r.resident_id), {
    type: 'cleanup_reminder',
    title: 'Reminder: community cleanup',
    message: `Reminder: you registered for ${eventText(event)} Please bring gloves and a water bottle.`,
    link: '/cleanups.html'
  });
  res.json({ message: `Reminder sent to ${sent} registered resident(s)`, recipients: sent });
};
