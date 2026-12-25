const pool = require('./db');

const User = {
  // Find user by email
  findByEmail: async (email) => {
    try {
      const result = await pool.query(
        'SELECT id, username, email, password, phone, role, is_admin FROM users WHERE LOWER(email) = LOWER($1)',
        [email.trim()]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Find user by username
  findByUsername: async (username) => {
    try {
      const result = await pool.query(
        'SELECT id, username, email, role, is_admin FROM users WHERE LOWER(username) = LOWER($1)',
        [username.trim()]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Create new user (default role: captain)
  create: async (userData) => {
    const { username, email, password, phone, role = 'captain', is_admin = false } = userData;
    try {
      const result = await pool.query(
        'INSERT INTO users (username, email, password, phone, role, is_admin) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, username, email, phone, role, is_admin',
        [username.trim(), email.trim(), password, phone || '', role, is_admin]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Find user by identifier (email or phone)
  findByIdentifier: async (identifier) => {
    try {
      const clean = identifier.trim();
      const result = await pool.query(
        `SELECT id, username, email, password, phone, role, is_admin, reset_code, reset_code_expires 
         FROM users 
         WHERE LOWER(email) = LOWER($1) OR phone = $1 OR phone = $2`,
        [clean, clean.replace(/^0/, '234')]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Save 6-digit Reset OTP
  saveResetCode: async (userId, resetCode, expiresAt) => {
    try {
      const result = await pool.query(
        `UPDATE users 
         SET reset_code = $1, reset_code_expires = $2 
         WHERE id = $3 
         RETURNING id, username, email, phone, role`,
        [resetCode, expiresAt, userId]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Verify OTP and reset password
  resetPasswordWithCode: async (identifier, resetCode, hashedPassword) => {
    try {
      const clean = identifier.trim();
      const result = await pool.query(
        `UPDATE users 
         SET password = $1, reset_code = NULL, reset_code_expires = NULL 
         WHERE (LOWER(email) = LOWER($2) OR phone = $2 OR phone = $3)
           AND reset_code = $4 
           AND reset_code_expires > NOW()
         RETURNING id, username, email, phone, role, is_admin`,
        [hashedPassword, clean, clean.replace(/^0/, '234'), resetCode.trim()]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Get all users (admin only)
  getAll: async () => {
    try {
      const result = await pool.query(
        'SELECT id, username, email, phone, role, is_admin, created_at FROM users ORDER BY created_at DESC'
      );
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
};

module.exports = User;
