const pool = require('../config/db');

// READ all
exports.list = async (req, res) => {
  try {
    const result = await pool.query('SELECT id, name FROM barangays ORDER BY name');
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// READ one
exports.getOne = async (req, res) => {
  try {
    const result = await pool.query('SELECT id, name FROM barangays WHERE id = $1', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ message: 'Barangay not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// CREATE
exports.create = async (req, res) => {
  try {
    const result = await pool.query(
      'INSERT INTO barangays (name) VALUES ($1) RETURNING id, name',
      [req.body.name]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'Barangay already exists' });
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// UPDATE
exports.update = async (req, res) => {
  try {
    const result = await pool.query(
      'UPDATE barangays SET name = $1 WHERE id = $2 RETURNING id, name',
      [req.body.name, req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ message: 'Barangay not found' });
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'Barangay already exists' });
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// DELETE
exports.remove = async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM barangays WHERE id = $1 RETURNING id', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ message: 'Barangay not found' });
    res.json({ message: 'Barangay deleted' });
  } catch (err) {
    // Users (and later reports/schedules) still point to this barangay
    if (err.code === '23503') {
      return res.status(409).json({ message: 'Barangay is in use and cannot be deleted' });
    }
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
};