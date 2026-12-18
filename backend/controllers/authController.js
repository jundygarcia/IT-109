const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const SALT_ROUNDS = 10;
const PUBLIC_FIELDS = 'id, full_name, email, role, barangay_id, phone, is_active, created_at';

exports.register = async (req, res) => {
  const { full_name, email, password, barangay_id, phone } = req.body;
  try {
    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    // Public registration can only create residents
    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, barangay_id, phone)
       VALUES ($1, $2, $3, 'resident', $4, $5)
       RETURNING id, full_name, email, role, barangay_id`,
      [full_name, email.toLowerCase(), hash, barangay_id, phone || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'Email already registered' });
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    throw err;
  }
};

exports.login = async (req, res) => {
  const { email, password } = req.body;
  const result = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
  const user = result.rows[0];
  // Same message for wrong email, wrong password, or inactive account
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }
  if (!user.is_active) {
    return res.status(403).json({ message: 'This account has been deactivated. Please contact your barangay administrator.' });
  }

  const token = jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '2h', algorithm: 'HS256' }
  );
  res.json({
    token,
    user: {
      id: user.id, full_name: user.full_name, email: user.email,
      role: user.role, barangay_id: user.barangay_id
    }
  });
};

exports.me = async (req, res) => {
  const result = await pool.query(
    `SELECT u.id, u.full_name, u.email, u.role, u.barangay_id, u.phone, u.created_at,
            b.name AS barangay_name, b.center_lat, b.center_lng
     FROM users u LEFT JOIN barangays b ON b.id = u.barangay_id
     WHERE u.id = $1`,
    [req.user.id]
  );
  res.json(result.rows[0]);
};

// Profile page: users may change their own name, phone and barangay
exports.updateMe = async (req, res) => {
  const { full_name, phone, barangay_id } = req.body;
  try {
    const result = await pool.query(
      `UPDATE users SET
         full_name = COALESCE($1, full_name),
         phone = CASE WHEN $2::boolean THEN $3 ELSE phone END,
         barangay_id = COALESCE($4, barangay_id)
       WHERE id = $5 RETURNING ${PUBLIC_FIELDS}`,
      [full_name ?? null, phone !== undefined, phone || null, barangay_id ?? null, req.user.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    throw err;
  }
};

exports.changePassword = async (req, res) => {
  const { current_password, new_password } = req.body;
  const r = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.user.id]);
  if (!(await bcrypt.compare(current_password, r.rows[0].password_hash))) {
    return res.status(400).json({ message: 'Current password is incorrect' });
  }
  const hash = await bcrypt.hash(new_password, SALT_ROUNDS);
  await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [hash, req.user.id]);
  res.json({ message: 'Password changed successfully' });
};

exports.SALT_ROUNDS = SALT_ROUNDS;
exports.PUBLIC_FIELDS = PUBLIC_FIELDS;
