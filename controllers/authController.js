const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/userModel');
const smsService = require('../services/smsService');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'pitch_booking_jwt_super_secret_key_2026_production_ready';

function generateToken(user) {
  const role = user.role || (user.is_admin ? 'owner' : 'captain');
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      email: user.email,
      role: role,
      is_admin: user.is_admin || role === 'owner' || role === 'admin'
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

const authController = {
  // Register new user
  register: async (req, res) => {
    try {
      const { username, email, password, phone, role } = req.body;

      if (!username || !email || !password) {
        return res.status(400).json({
          success: false,
          message: 'Username, email, and password are required'
        });
      }

      // Check if user exists
      const existingUser = await User.findByEmail(email);
      if (existingUser) {
        return res.status(400).json({
          success: false,
          message: 'User already exists with this email'
        });
      }

      // Check if username exists
      const existingUsername = await User.findByUsername(username);
      if (existingUsername) {
        return res.status(400).json({
          success: false,
          message: 'Username already taken'
        });
      }

      // Hash password securely
      const hashedPassword = await bcrypt.hash(password, 10);

      // Default role: captain (can be manager/owner if created by admin or specified)
      const userRole = (role === 'manager' || role === 'owner') ? role : 'captain';

      // Create new user in DB
      const newUser = await User.create({
        username,
        email,
        password: hashedPassword,
        phone: phone || '',
        role: userRole,
        is_admin: userRole === 'owner'
      });

      // Generate JWT
      const token = generateToken(newUser);

      res.status(201).json({
        success: true,
        message: 'Registration successful',
        token,
        user: {
          id: newUser.id,
          username: newUser.username,
          email: newUser.email,
          phone: newUser.phone,
          role: newUser.role || userRole,
          is_admin: newUser.is_admin || false
        }
      });

    } catch (error) {
      console.error('Registration error:', error);
      res.status(500).json({
        success: false,
        message: 'Server error during registration'
      });
    }
  },

  // Login user
  login: async (req, res) => {
    try {
      const { email, password } = req.body;

      if (!email || !password) {
        return res.status(400).json({
          success: false,
          message: 'Email and password are required'
        });
      }

      // Find user
      const user = await User.findByEmail(email);
      if (!user) {
        return res.status(400).json({
          success: false,
          message: 'Invalid email or password'
        });
      }

      // Verify password (supports bcrypt hash and legacy plaintext fallback)
      let isMatch = false;
      if (user.password.startsWith('$2a$') || user.password.startsWith('$2b$')) {
        isMatch = await bcrypt.compare(password, user.password);
      } else {
        // Fallback for legacy plaintext password
        isMatch = user.password === password;
      }

      if (!isMatch) {
        return res.status(400).json({
          success: false,
          message: 'Invalid email or password'
        });
      }

      // Generate JWT
      const token = generateToken(user);

      // Remove password from response
      const { password: _, ...userWithoutPassword } = user;

      res.json({
        success: true,
        message: 'Login successful',
        token,
        user: userWithoutPassword
      });

    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({
        success: false,
        message: 'Server error during login'
      });
    }
  },

  // Forgot Password - Request 6-digit OTP
  forgotPassword: async (req, res) => {
    try {
      const { identifier } = req.body; // email or phone
      if (!identifier) {
        return res.status(400).json({
          success: false,
          message: 'Please provide your registered email address or phone number'
        });
      }

      const user = await User.findByIdentifier(identifier);
      if (!user) {
        // For security, do not expose whether user exists or not, but return a friendly success message
        return res.json({
          success: true,
          message: 'If an account exists with this detail, a 6-digit security code has been dispatched.'
        });
      }

      // Generate 6-digit OTP
      const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 mins expiry

      await User.saveResetCode(user.id, resetCode, expiresAt);

      // Send OTP via SMS if phone is available
      if (user.phone) {
        await smsService.sendPasswordResetSMS(user.phone, resetCode);
      }

      console.log(`🔐 [PASSWORD RESET] User: ${user.email} (${user.phone}) | OTP Code: ${resetCode}`);

      // Mask phone for user hint (e.g. 080*****432)
      let phoneHint = '';
      if (user.phone && user.phone.length >= 7) {
        phoneHint = user.phone.substring(0, 3) + '*****' + user.phone.substring(user.phone.length - 3);
      }

      res.json({
        success: true,
        message: `Security code sent${phoneHint ? ' to ' + phoneHint : ''}. Enter it below to set your new password.`,
        phoneHint,
        // In local/sandbox development mode, return code for easy verification
        sandboxCode: process.env.NODE_ENV !== 'production' ? resetCode : undefined
      });

    } catch (error) {
      console.error('Forgot password error:', error);
      res.status(500).json({
        success: false,
        message: 'Server error while generating reset code'
      });
    }
  },

  // Reset Password - Verify OTP & update password
  resetPassword: async (req, res) => {
    try {
      const { identifier, resetCode, newPassword } = req.body;

      if (!identifier || !resetCode || !newPassword) {
        return res.status(400).json({
          success: false,
          message: 'Identifier, reset code, and new password are required'
        });
      }

      if (newPassword.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 6 characters long'
        });
      }

      // Hash new password
      const hashedPassword = await bcrypt.hash(newPassword, 10);

      const updatedUser = await User.resetPasswordWithCode(identifier, resetCode, hashedPassword);

      if (!updatedUser) {
        return res.status(400).json({
          success: false,
          message: 'Invalid or expired reset code. Please request a new code.'
        });
      }

      res.json({
        success: true,
        message: 'Password successfully updated! You can now log in with your new password.'
      });

    } catch (error) {
      console.error('Reset password error:', error);
      res.status(500).json({
        success: false,
        message: 'Server error while updating password'
      });
    }
  },

  // Get current user (protected)
  getCurrentUser: async (req, res) => {
    try {
      const user = await User.findByEmail(req.user.email);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found'
        });
      }

      const { password: _, ...userWithoutPassword } = user;
      res.json({
        success: true,
        user: userWithoutPassword
      });
    } catch (error) {
      console.error('Get user error:', error);
      res.status(500).json({
        success: false,
        message: 'Server error'
      });
    }
  }
};

module.exports = authController;
