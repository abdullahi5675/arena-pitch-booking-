const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/authMiddleware');

// Register new user
router.post('/register', authController.register);

// Login user
router.post('/login', authController.login);

// Forgot Password - Send OTP code
router.post('/forgot-password', authController.forgotPassword);

// Reset Password - Verify OTP and update password
router.post('/reset-password', authController.resetPassword);

// Get current user (protected)
router.get('/me', authMiddleware.isAuthenticated, authController.getCurrentUser);

module.exports = router;
