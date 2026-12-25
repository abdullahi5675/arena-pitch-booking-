const pool = require('./db');

function generateEnquiryCode() {
  const digits = Math.floor(100000 + Math.random() * 900000);
  return `ENQ-${digits}`;
}

const Enquiry = {
  create: async ({ name, email, phone, subject = '', message }) => {
    const reference_code = generateEnquiryCode();
    const result = await pool.query(
      `INSERT INTO enquiries (reference_code, name, email, phone, subject, message, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'open')
       RETURNING *`,
      [reference_code, name, email, phone, subject, message]
    );
    return result.rows[0];
  },

  getAll: async (status = null) => {
    let query = `
      SELECT e.*, u.username AS replied_by_name
      FROM enquiries e
      LEFT JOIN users u ON e.replied_by = u.id
    `;
    const params = [];
    if (status && ['open', 'answered', 'closed'].includes(status)) {
      params.push(status);
      query += ` WHERE e.status = $1`;
    }
    query += ` ORDER BY CASE WHEN e.status = 'open' THEN 0 ELSE 1 END, e.created_at DESC`;
    const result = await pool.query(query, params);
    return result.rows;
  },

  getById: async (id) => {
    const result = await pool.query(`SELECT * FROM enquiries WHERE id = $1`, [id]);
    return result.rows[0];
  },

  lookup: async (queryText) => {
    const q = (queryText || '').trim();
    if (!q) return [];
    const digitsOnly = q.replace(/\D/g, '');
    const result = await pool.query(
      `SELECT id, reference_code, name, email, phone, subject, message, status, reply, replied_at, created_at
       FROM enquiries
       WHERE UPPER(reference_code) = UPPER($1)
          OR LOWER(email) = LOWER($1)
          OR ($2 <> '' AND REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '-', ''), '+', ''), '(', '') LIKE '%' || $2 || '%')
       ORDER BY created_at DESC
       LIMIT 10`,
      [q, digitsOnly]
    );
    return result.rows;
  },

  reply: async (id, replyText, managerId = null, status = 'answered') => {
    const result = await pool.query(
      `UPDATE enquiries
       SET reply = $1,
           replied_by = $2,
           replied_at = datetime('now'),
           status = $3
       WHERE id = $4
       RETURNING *`,
      [replyText, managerId, status, id]
    );
    return result.rows[0];
  }
};

module.exports = Enquiry;
