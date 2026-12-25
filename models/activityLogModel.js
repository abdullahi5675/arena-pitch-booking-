const pool = require('./db');

const ActivityLog = {
  log: async ({ user = null, action, entityType, entityId = null, details = '' }) => {
    try {
      const actorId = user?.id || null;
      const actorName = user?.username || user?.email || 'Guest / System';
      const actorRole = user?.role || (user?.is_admin ? 'owner' : 'system');

      await pool.query(
        `INSERT INTO activity_logs (actor_id, actor_name, actor_role, action, entity_type, entity_id, details)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [actorId, actorName, actorRole, action, entityType, entityId ? String(entityId) : null, details]
      );
    } catch (err) {
      console.warn('Activity log write warning:', err.message);
    }
  },

  getRecent: async (limit = 100) => {
    const safeLimit = Math.min(Math.max(parseInt(limit) || 100, 1), 500);
    const result = await pool.query(
      `SELECT id, actor_id, actor_name, actor_role, action, entity_type, entity_id, details, created_at
       FROM activity_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [safeLimit]
    );
    return result.rows;
  }
};

module.exports = ActivityLog;
