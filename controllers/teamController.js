const Team = require('../models/teamModel');

const teamController = {
  // Create new team
  createTeam: async (req, res) => {
    try {
      const { team_name, captain_id } = req.body;

      // Validate input
      if (!team_name || !captain_id) {
        return res.status(400).json({
          success: false,
          message: 'Team name and captain ID are required'
        });
      }

      // Create team
      const team = await Team.create({
        team_name,
        captain_id
      });

      res.status(201).json({
        success: true,
        message: 'Team created successfully',
        team
      });

    } catch (error) {
      console.error('Create team error:', error);
      
      // Handle duplicate team name error
      if (error.code === '23505') { // PostgreSQL unique violation
        return res.status(400).json({
          success: false,
          message: 'Team name already exists'
        });
      }

      res.status(500).json({
        success: false,
        message: 'Error creating team'
      });
    }
  },

  // Get all teams
  getAllTeams: async (req, res) => {
    try {
      const teams = await Team.getAll();

      res.json({
        success: true,
        teams
      });

    } catch (error) {
      console.error('Get teams error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching teams'
      });
    }
  },

  // Get teams by captain
  getTeamsByCaptain: async (req, res) => {
    try {
      const { captainId } = req.params;
      const teams = await Team.getByCaptain(captainId);

      res.json({
        success: true,
        teams
      });

    } catch (error) {
      console.error('Get captain teams error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching teams'
      });
    }
  },

  // Get single team
  getTeam: async (req, res) => {
    try {
      const { id } = req.params;
      const team = await Team.getById(id);

      if (!team) {
        return res.status(404).json({
          success: false,
          message: 'Team not found'
        });
      }

      res.json({
        success: true,
        team
      });

    } catch (error) {
      console.error('Get team error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching team'
      });
    }
  }
};

module.exports = teamController;
