const express = require('express');
const router = express.Router();
const teamController = require('../controllers/teamController');

// Create new team
router.post('/', teamController.createTeam);

// Get all teams
router.get('/', teamController.getAllTeams);

// Get teams by captain
router.get('/captain/:captainId', teamController.getTeamsByCaptain);

// Get single team
router.get('/:id', teamController.getTeam);

module.exports = router;
