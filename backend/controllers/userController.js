const bcrypt = require('bcrypt');
const pool = require('../config/db');

const FIELDS = 'id, full_name, email, role, barangay_id, is_active, created_at';

// READ all (optional ?role=collector filter)
exports.list = async (req, res) => {
  try {
    const { role } = req.query;
    const result = role
      ? await pool.query(`SELECT ${FIELDS} FROM users WHERE role = $1 ORDER BY id`, [role])
      : await pool.query(`SELECT ${FIELDS} FROM users ORDER BY id`);
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// READ one
exports.getOne = async (req, res) => {
  try {
    const result = await pool.query(`SELECT ${FIELDS} FROM users WHERE id = $1`, [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ message: 'User not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// CREATE
exports.create = async (req, res) => {
  const { full_name, email, password, role, barangay_id } = req.body;
  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, barangay_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING ${FIELDS}`,
      [full_name, email.toLowerCase(), hash, role, barangay_id || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'Email already registered' });
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// UPDATE (only the fields you send are changed)
exports.update = async (req, res) => {
  const { full_name, role, barangay_id, is_active } = req.body;
  try {
    const result = await pool.query(
      `UPDATE users SET
         full_name = COALESCE($1, full_name),
         role = COALESCE($2, role),
         barangay_id = COALESCE($3, barangay_id),
         is_active = COALESCE($4, is_active)
       WHERE id = $5 RETURNING ${FIELDS}`,
      [full_name ?? null, role ?? null, barangay_id ?? null, is_active ?? null, req.params.id]
    );
    if (!result.rows[0]) return res.status(404).json({ message: 'User not found' });
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// DELETE
exports.remove = async (req, res) => {
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ message: 'You cannot delete your own account' });
  }
  try {
    const result = await pool.query('DELETE FROM users WHERE id = $1 RETURNING id', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ message: 'User not found' });
    res.json({ message: 'User deleted' });
  } catch (err) {
    // Other modules (reports, schedules) will reference users
    if (err.code === '23503') {
      return res.status(409).json({ message: 'User has related records. Deactivate instead.' });
    }
    console.error(err.message);
    res.status(500).json({ message: 'Server error' });
  }
};