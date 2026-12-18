const pool = require('../config/db');
const { notifyUsers, safeNotify } = require('../services/notificationService');

// GET: View residents registered for a cleanup event (admin)
exports.listForEvent = async (req, res) => {
  const result = await pool.query(
    `SELECT cs.id, cs.event_id, cs.resident_id, cs.signup_date, cs.status, cs.cancelled_at,
            u.full_name AS resident_name, u.email AS resident_email, b.name AS barangay_name
     FROM cleanup_signups cs
     JOIN users u ON cs.resident_id = u.id
     LEFT JOIN barangays b ON b.id = u.barangay_id
     WHERE cs.event_id = $1
     ORDER BY cs.signup_date DESC`,
    [req.params.eventId]
  );
  res.json(result.rows);
};

// GET: View the logged-in resident's sign-ups
exports.listMine = async (req, res) => {
  const result = await pool.query(
    `SELECT cs.id, cs.event_id, cs.signup_date, cs.status, cs.cancelled_at,
            ce.title AS event_title, ce.event_date, ce.start_time, ce.end_time, ce.location,
            ce.status AS event_status, b.name AS barangay_name
     FROM cleanup_signups cs
     JOIN cleanup_events ce ON cs.event_id = ce.id
     JOIN barangays b ON b.id = ce.barangay_id
     WHERE cs.resident_id = $1
     ORDER BY ce.event_date DESC`,
    [req.user.id]
  );
  res.json(result.rows);
};

// POST: Register for a cleanup event (resident)
exports.signup = async (req, res) => {
  const eventId = req.params.eventId;
  const client = await pool.connect();
  let signup;
  let event;
  try {
    await client.query('BEGIN');
    // Lock the event row so two residents cannot take the last slot at the same time
    const ev = await client.query(
      'SELECT id, title, status, event_date, max_participants FROM cleanup_events WHERE id = $1 FOR UPDATE',
      [eventId]
    );
    event = ev.rows[0];
    if (!event) { await client.query('ROLLBACK'); return res.status(404).json({ message: 'Cleanup event not found' }); }
    if (event.status !== 'scheduled') {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'This cleanup event is not available for registration' });
    }
    const past = await client.query('SELECT $1::date < CURRENT_DATE AS past', [event.event_date]);
    if (past.rows[0].past) {
      await client.query('ROLLBACK');
      return res.status(400).json({ message: 'This cleanup event has already happened' });
    }
    const existing = await client.query(
      'SELECT status FROM cleanup_signups WHERE event_id = $1 AND resident_id = $2', [eventId, req.user.id]
    );
    if (existing.rows[0] && existing.rows[0].status !== 'cancelled') {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'You are already registered for this event' });
    }
    if (event.max_participants) {
      const n = await client.query(
        `SELECT COUNT(*)::int AS n FROM cleanup_signups WHERE event_id = $1 AND status IN ('registered','attended')`, [eventId]
      );
      if (n.rows[0].n >= event.max_participants) {
        await client.query('ROLLBACK');
        return res.status(409).json({ message: 'Sorry, this event is already full' });
      }
    }
    const result = await client.query(
      `INSERT INTO cleanup_signups (event_id, resident_id)
       VALUES ($1, $2)
       ON CONFLICT (event_id, resident_id)
       DO UPDATE SET status = 'registered', signup_date = CURRENT_TIMESTAMP, cancelled_at = NULL
       RETURNING *`,
      [eventId, req.user.id]
    );
    await client.query('COMMIT');
    signup = result.rows[0];
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  await safeNotify(notifyUsers([req.user.id], {
    type: 'cleanup_registration',
    title: 'Cleanup registration confirmed',
    message: `You are registered for "${event.title}" on ${event.event_date}. Thank you for helping your community!`,
    link: '/cleanups.html'
  }));
  res.status(201).json({ message: 'Successfully registered for the cleanup event', signup });
};

// PATCH: Cancel the logged-in resident's registration
exports.cancel = async (req, res) => {
  const result = await pool.query(
    `UPDATE cleanup_signups
     SET status = 'cancelled', cancelled_at = CURRENT_TIMESTAMP
     WHERE event_id = $1 AND resident_id = $2 AND status = 'registered'
     RETURNING *`,
    [req.params.eventId, req.user.id]
  );
  if (result.rows.length === 0) return res.status(404).json({ message: 'Active sign-up not found' });
  res.json({ message: 'Cleanup event registration cancelled successfully', signup: result.rows[0] });
};

// PATCH: Mark attendance (admin) - status 'attended' or back to 'registered'
exports.setAttendance = async (req, res) => {
  const result = await pool.query(
    `UPDATE cleanup_signups SET status = $1
     WHERE id = $2 AND event_id = $3 AND status IN ('registered','attended') RETURNING *`,
    [req.body.status, req.params.signupId, req.params.eventId]
  );
  if (!result.rows.length) return res.status(404).json({ message: 'Active sign-up not found' });
  res.json({ message: 'Attendance updated', signup: result.rows[0] });
};
