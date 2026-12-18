const bcrypt = require('bcrypt');
const pool = require('../config/db');
const { getPaging, likePattern } = require('../utils/pagination');

const FIELDS = `u.id, u.full_name, u.email, u.role, u.barangay_id, u.phone, u.is_active,
                u.created_at, u.updated_at, b.name AS barangay_name`;

// READ all with search, filters and pagination
// GET /api/users?search=&role=&status=active|inactive&barangay_id=&page=&limit=
exports.list = async (req, res) => {
  const { role, search, status, barangay_id } = req.query;
  const { page, limit, offset } = getPaging(req.query);
  const where = [];
  const values = [];
  if (role) { values.push(role); where.push(`u.role = $${values.length}`); }
  if (status === 'active') where.push('u.is_active = TRUE');
  if (status === 'inactive') where.push('u.is_active = FALSE');
  if (barangay_id) { values.push(barangay_id); where.push(`u.barangay_id = $${values.length}`); }
  if (search) {
    values.push(likePattern(search));
    where.push(`(u.full_name ILIKE $${values.length} OR u.email ILIKE $${values.length})`);
  }
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const total = await pool.query(`SELECT COUNT(*)::int AS n FROM users u ${whereSql}`, values);
  values.push(limit, offset);
  const rows = await pool.query(
    `SELECT ${FIELDS} FROM users u LEFT JOIN barangays b ON b.id = u.barangay_id
     ${whereSql} ORDER BY u.id LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  res.json({ items: rows.rows, total: total.rows[0].n, page, limit });
};

exports.getOne = async (req, res) => {
  const result = await pool.query(
    `SELECT ${FIELDS} FROM users u LEFT JOIN barangays b ON b.id = u.barangay_id WHERE u.id = $1`,
    [req.params.id]
  );
  if (!result.rows[0]) return res.status(404).json({ message: 'User not found' });
  res.json(result.rows[0]);
};

exports.create = async (req, res) => {
  const { full_name, email, password, role, barangay_id, phone } = req.body;
  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, barangay_id, phone)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, full_name, email, role, barangay_id, phone, is_active, created_at`,
      [full_name, email.toLowerCase(), hash, role, barangay_id || null, phone || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ message: 'Email already registered' });
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    throw err;
  }
};

// UPDATE (only the fields you send are changed)
exports.update = async (req, res) => {
  const { full_name, role, barangay_id, is_active, phone, password } = req.body;
  const id = Number(req.params.id);

  // An admin cannot lock themselves out
  if (id === req.user.id && ((role && role !== 'admin') || is_active === false)) {
    return res.status(400).json({ message: 'You cannot remove your own admin access or deactivate yourself' });
  }
  try {
    const hash = password ? await bcrypt.hash(password, 10) : null;
    const result = await pool.query(
      `UPDATE users SET
         full_name = COALESCE($1, full_name),
         role = COALESCE($2, role),
         barangay_id = CASE WHEN $3::boolean THEN $4::int ELSE barangay_id END,
         is_active = COALESCE($5, is_active),
         phone = CASE WHEN $6::boolean THEN $7 ELSE phone END,
         password_hash = COALESCE($8, password_hash)
       WHERE id = $9
       RETURNING id, full_name, email, role, barangay_id, phone, is_active, created_at, updated_at`,
      [full_name ?? null, role ?? null, barangay_id !== undefined, barangay_id || null,
        is_active ?? null, phone !== undefined, phone || null, hash, id]
    );
    if (!result.rows[0]) return res.status(404).json({ message: 'User not found' });
    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23503') return res.status(400).json({ message: 'Invalid barangay_id' });
    throw err;
  }
};

// Account activation / deactivation
exports.setStatus = async (req, res) => {
  const id = Number(req.params.id);
  if (id === req.user.id) return res.status(400).json({ message: 'You cannot deactivate your own account' });
  const result = await pool.query(
    'UPDATE users SET is_active = $1 WHERE id = $2 RETURNING id, full_name, email, role, is_active',
    [req.body.is_active, id]
  );
  if (!result.rows[0]) return res.status(404).json({ message: 'User not found' });
  res.json({
    message: result.rows[0].is_active ? 'Account activated' : 'Account deactivated',
    user: result.rows[0]
  });
};

exports.remove = async (req, res) => {
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ message: 'You cannot delete your own account' });
  }
  try {
    const result = await pool.query('DELETE FROM users WHERE id = $1 RETURNING id', [req.params.id]);
    if (!result.rows[0]) return res.status(404).json({ message: 'User not found' });
    res.json({ message: 'User deleted' });
  } catch (err) {
    if (err.code === '23503') {
      return res.status(409).json({ message: 'User has related records (reports, schedules or logs). Deactivate the account instead.' });
    }
    throw err;
  }
};
