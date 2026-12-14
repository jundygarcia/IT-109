
const pool = require('../config/db');

// GET: View all cleanup events
exports.list = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        ce.*,
        b.name AS barangay_name,
        u.full_name AS organizer_name,
        COUNT(cs.id)::int AS total_signups
       FROM cleanup_events ce
       JOIN barangays b ON ce.barangay_id = b.id
       LEFT JOIN users u ON ce.created_by = u.id
       LEFT JOIN cleanup_signups cs
         ON ce.id = cs.event_id AND cs.status = 'registered'
       GROUP BY ce.id, b.name, u.full_name
       ORDER BY ce.event_date ASC`
    );

    res.json(result.rows);
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid reference' });
    console.error('List cleanup events error:', err);
    res.status(500).json({ message: 'Failed to retrieve cleanup events' });
  }
};

// GET: View one cleanup event
exports.getOne = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        ce.*,
        b.name AS barangay_name,
        u.full_name AS organizer_name,
        COUNT(cs.id)::int AS total_signups
       FROM cleanup_events ce
       JOIN barangays b ON ce.barangay_id = b.id
       LEFT JOIN users u ON ce.created_by = u.id
       LEFT JOIN cleanup_signups cs
         ON ce.id = cs.event_id AND cs.status = 'registered'
       WHERE ce.id = $1
       GROUP BY ce.id, b.name, u.full_name`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Cleanup event not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid reference' });
    console.error('Get cleanup event error:', err);
    res.status(500).json({ message: 'Failed to retrieve cleanup event' });
  }
};

// POST: Create cleanup event
exports.create = async (req, res) => {
  try {
    const {
      title,
      description,
      barangay_id,
      event_date,
      start_time,
      location
    } = req.body;

    const result = await pool.query(
      `INSERT INTO cleanup_events
        (title, description, barangay_id, event_date, start_time, location, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        title,
        description || null,
        barangay_id,
        event_date,
        start_time,
        location,
        req.user.id
      ]
    );

    res.status(201).json({
      message: 'Cleanup event created successfully',
      event: result.rows[0]
    });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid reference' });
    console.error('Create cleanup event error:', err);
    res.status(500).json({ message: 'Failed to create cleanup event' });
  }
};

// PUT: Update cleanup event
exports.update = async (req, res) => {
  try {
    const {
      title,
      description,
      barangay_id,
      event_date,
      start_time,
      location,
      status
    } = req.body;

    const result = await pool.query(
      `UPDATE cleanup_events
       SET title = $1,
           description = $2,
           barangay_id = $3,
           event_date = $4,
           start_time = $5,
           location = $6,
           status = $7,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $8
       RETURNING *`,
      [
        title,
        description || null,
        barangay_id,
        event_date,
        start_time,
        location,
        status,
        req.params.id
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Cleanup event not found' });
    }

    res.json({
      message: 'Cleanup event updated successfully',
      event: result.rows[0]
    });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid reference' });
    console.error('Update cleanup event error:', err);
    res.status(500).json({ message: 'Failed to update cleanup event' });
  }
};

// DELETE: Remove cleanup event
exports.remove = async (req, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM cleanup_events WHERE id = $1 RETURNING id',
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Cleanup event not found' });
    }

    res.json({ message: 'Cleanup event deleted successfully' });
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid reference' });
    console.error('Delete cleanup event error:', err);
    res.status(500).json({ message: 'Failed to delete cleanup event' });
  }
};
