const pool = require('./db');

const Team = {
  // Create new team
  create: async (teamData) => {
    const { team_name, captain_id } = teamData;
    try {
      const result = await pool.query(
        'INSERT INTO teams (team_name, captain_id) VALUES ($1, $2) RETURNING *',
        [team_name, captain_id]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Get all teams
  getAll: async () => {
    try {
      const result = await pool.query(
        `SELECT t.*, u.username as captain_name 
         FROM teams t 
         LEFT JOIN users u ON t.captain_id = u.id 
         ORDER BY t.team_name`
      );
      return result.rows;
    } catch (error) {
      throw error;
    }
  },

  // Get team by ID
  getById: async (id) => {
    try {
      const result = await pool.query(
        'SELECT * FROM teams WHERE id = $1',
        [id]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Get teams by captain
  getByCaptain: async (captainId) => {
    try {
      const result = await pool.query(
        'SELECT * FROM teams WHERE captain_id = $1',
        [captainId]
      );
      return result.rows;
    } catch (error) {
      throw error;
    }
  }
};

module.exports = Team;
