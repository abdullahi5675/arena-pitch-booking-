const pool = require('./db');

const Pricing = {
  // Get pricing categories / allowed activities
  getAll: async (includeInactive = false) => {
    const query = includeInactive
      ? `SELECT id, category, name, hourly_rate, description, COALESCE(is_active, TRUE) AS is_active, updated_at
         FROM pricing_categories
         ORDER BY id ASC`
      : `SELECT id, category, name, hourly_rate, description, COALESCE(is_active, TRUE) AS is_active, updated_at
         FROM pricing_categories
         WHERE COALESCE(is_active, TRUE) = TRUE
         ORDER BY id ASC`;
    const result = await pool.query(query);
    return result.rows;
  },

  // Get specific pricing category
  getByCategory: async (category) => {
    const result = await pool.query(
      `SELECT id, category, name, hourly_rate, description, COALESCE(is_active, TRUE) AS is_active
       FROM pricing_categories
       WHERE category = $1`,
      [category]
    );
    return result.rows[0];
  },

  // Create new allowed activity category (Manager/Owner only)
  create: async ({ category, name, hourly_rate, description = '', is_active = true }, userId = null) => {
    const slug = (category || name || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 50);

    const result = await pool.query(
      `INSERT INTO pricing_categories (category, name, hourly_rate, description, is_active, updated_by, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())
       RETURNING id, category, name, hourly_rate, description, COALESCE(is_active, TRUE) AS is_active, updated_at`,
      [slug, name.trim(), parseFloat(hourly_rate), description.trim(), is_active !== false, userId]
    );
    return result.rows[0];
  },

  // Update hourly rate and/or activity details (Manager/Owner only)
  update: async (category, { name, hourly_rate, description, is_active }, userId = null) => {
    const result = await pool.query(
      `UPDATE pricing_categories
       SET name = COALESCE($1, name),
           hourly_rate = COALESCE($2, hourly_rate),
           description = COALESCE($3, description),
           is_active = COALESCE($4, is_active),
           updated_at = NOW(),
           updated_by = $5
       WHERE category = $6
       RETURNING id, category, name, hourly_rate, description, COALESCE(is_active, TRUE) AS is_active, updated_at`,
      [
        name !== undefined ? String(name).trim() : null,
        hourly_rate !== undefined && hourly_rate !== '' ? parseFloat(hourly_rate) : null,
        description !== undefined ? String(description).trim() : null,
        is_active !== undefined ? Boolean(is_active) : null,
        userId,
        category
      ]
    );
    return result.rows[0];
  },

  // Legacy helper: update hourly rate only
  updateRate: async (category, hourly_rate, userId = null) => {
    return Pricing.update(category, { hourly_rate }, userId);
  }
};

module.exports = Pricing;
