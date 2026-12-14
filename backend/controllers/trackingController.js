
const pool = require('../config/db');

// GET: View all tracking records
exports.list = async (req, res) => {
  try {
    let query = `
      SELECT
        ct.*,
        cs.route_name,
        cs.collection_day,
        cs.collection_time,
        b.name AS barangay_name,
        u.full_name AS collector_name
      FROM collection_tracking ct
      JOIN collection_schedules cs ON ct.schedule_id = cs.id
      JOIN barangays b ON cs.barangay_id = b.id
      JOIN users u ON ct.collector_id = u.id
    `;

    let values = [];

    // Collectors can only view their own records
    if (req.user.role === 'collector') {
      query += ' WHERE ct.collector_id = $1';
      values.push(req.user.id);
    }

    query += ' ORDER BY ct.created_at DESC';

    const result = await pool.query(query, values);
    res.json(result.rows);
  } catch (err) {
    console.error('List tracking error:', err);
    res.status(500).json({
      message: 'Failed to retrieve tracking records'
    });
  }
};

// GET: View one tracking record
exports.getOne = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
        ct.*,
        cs.route_name,
        cs.collection_day,
        cs.collection_time,
        b.name AS barangay_name,
        u.full_name AS collector_name
       FROM collection_tracking ct
       JOIN collection_schedules cs ON ct.schedule_id = cs.id
       JOIN barangays b ON cs.barangay_id = b.id
       JOIN users u ON ct.collector_id = u.id
       WHERE ct.id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        message: 'Tracking record not found'
      });
    }

    const tracking = result.rows[0];

    if (
      req.user.role === 'collector' &&
      tracking.collector_id !== req.user.id
    ) {
      return res.status(403).json({
        message: 'Access denied'
      });
    }

    res.json(tracking);
  } catch (err) {
    console.error('Get tracking error:', err);
    res.status(500).json({
      message: 'Failed to retrieve tracking record'
    });
  }
};

// POST: Create tracking record from a schedule
exports.create = async (req, res) => {
  try {
    const { schedule_id } = req.body;

    const schedule = await pool.query(
      `SELECT id, assigned_collector_id
       FROM collection_schedules
       WHERE id = $1`,
      [schedule_id]
    );

    if (schedule.rows.length === 0) {
      return res.status(404).json({
        message: 'Collection schedule not found'
      });
    }

    const collectorId = schedule.rows[0].assigned_collector_id;

    const result = await pool.query(
      `INSERT INTO collection_tracking
       (schedule_id, collector_id, status)
       VALUES ($1, $2, 'pending')
       RETURNING *`,
      [schedule_id, collectorId]
    );

    res.status(201).json({
      message: 'Tracking record created successfully',
      tracking: result.rows[0]
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        message: 'A tracking record already exists for this schedule'
      });
    }

    console.error('Create tracking error:', err);
    res.status(500).json({
      message: 'Failed to create tracking record'
    });
  }
};

// PATCH: Update collection status
exports.updateStatus = async (req, res) => {
  try {
    const { status, remarks } = req.body;

    const existing = await pool.query(
      `SELECT ct.id, ct.collector_id
       FROM collection_tracking ct
       WHERE ct.id = $1`,
      [req.params.id]
    );

    if (existing.rows.length === 0) {
      return res.status(404).json({
        message: 'Tracking record not found'
      });
    }

    const tracking = existing.rows[0];

    // Collectors can update only their assigned records
    if (
      req.user.role === 'collector' &&
      tracking.collector_id !== req.user.id
    ) {
      return res.status(403).json({
        message: 'Access denied'
      });
    }

    const result = await pool.query(
      `UPDATE collection_tracking
       SET status = $1,
           remarks = $2,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $3 AND ($4 OR collector_id=$5)
       RETURNING *`,
      [status, remarks || null, req.params.id, req.user.role === 'admin', req.user.id]
    );

    if (!result.rowCount) return res.status(403).json({message:'Access denied'});
    res.json({
      message: 'Collection status updated successfully',
      tracking: result.rows[0]
    });
  } catch (err) {
    console.error('Update tracking error:', err);
    res.status(500).json({
      message: 'Failed to update collection status'
    });
  }
};
