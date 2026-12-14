
const pool = require('../config/db');

// GET: View residents registered for a cleanup event
exports.listForEvent = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        cs.id,
        cs.event_id,
        cs.resident_id,
        cs.signup_date,
        cs.status,
        u.full_name AS resident_name,
        u.email AS resident_email
       FROM cleanup_signups cs
       JOIN users u ON cs.resident_id = u.id
       WHERE cs.event_id = $1
       ORDER BY cs.signup_date DESC`,
      [req.params.eventId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error('List signups error:', err);
    res.status(500).json({ message: 'Failed to retrieve sign-ups' });
  }
};

// GET: View the logged-in resident's sign-ups
exports.listMine = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        cs.id,
        cs.event_id,
        cs.signup_date,
        cs.status,
        ce.title AS event_title,
        ce.event_date,
        ce.start_time,
        ce.location
       FROM cleanup_signups cs
       JOIN cleanup_events ce ON cs.event_id = ce.id
       WHERE cs.resident_id = $1
       ORDER BY cs.signup_date DESC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (err) {
    console.error('List my sign-ups error:', err);
    res.status(500).json({ message: 'Failed to retrieve your sign-ups' });
  }
};

// POST: Register for a cleanup event
exports.signup = async (req, res) => {
  try {
    const eventId = req.params.eventId;

    const event = await pool.query(
      `SELECT id, status, event_date < CURRENT_DATE AS past FROM cleanup_events WHERE id = $1`,
      [eventId]
    );

    if (event.rows.length === 0) {
      return res.status(404).json({ message: 'Cleanup event not found' });
    }

    if (event.rows[0].past || event.rows[0].status !== 'scheduled') {
      return res.status(400).json({
        message: 'This cleanup event is not available for registration'
      });
    }

    const result = await pool.query(
      `INSERT INTO cleanup_signups (event_id, resident_id)
       VALUES ($1, $2)
       ON CONFLICT (event_id, resident_id)
       DO UPDATE SET
         status = 'registered',
         signup_date = CURRENT_TIMESTAMP
       RETURNING *`,
      [eventId, req.user.id]
    );

    res.status(201).json({
      message: 'Successfully registered for the cleanup event',
      signup: result.rows[0]
    });
  } catch (err) {
    console.error('Create sign-up error:', err);
    res.status(500).json({ message: 'Failed to register for cleanup event' });
  }
};

// PATCH: Cancel the logged-in resident's registration
exports.cancel = async (req, res) => {
  try {
    const result = await pool.query(
      `UPDATE cleanup_signups
       SET status = 'cancelled'
       WHERE event_id = $1
         AND resident_id = $2
         AND status = 'registered'
       RETURNING *`,
      [req.params.eventId, req.user.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Active sign-up not found'
      });
    }

    res.json({
      message: 'Cleanup event registration cancelled successfully',
      signup: result.rows[0]
    });
  } catch (err) {
    console.error('Cancel sign-up error:', err);
    res.status(500).json({ message: 'Failed to cancel registration' });
  }
};
