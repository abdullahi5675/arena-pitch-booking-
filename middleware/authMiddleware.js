const jwt = require('jsonwebtoken');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'pitch_booking_jwt_super_secret_key_2026_production_ready';

const authMiddleware = {
  // Check if user is authenticated via JWT
  isAuthenticated: (req, res, next) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
          success: false,
          message: 'Access denied. Please sign in to continue.'
        });
      }

      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = decoded;
      next();
    } catch (error) {
      console.error('Auth verification error:', error.message);
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired session token. Please log in again.'
      });
    }
  },

  // Check if user is Staff (Manager, Owner, or Admin)
  isStaff: (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    const role = req.user.role || (req.user.is_admin ? 'admin' : 'captain');
    if (role === 'manager' || role === 'owner' || role === 'admin' || req.user.is_admin) {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: 'Access forbidden. Facility Staff privileges required.'
    });
  },

  // Check if authenticated user is Pitch Owner or Admin
  isOwner: (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    const role = req.user.role || (req.user.is_admin ? 'admin' : 'captain');
    if (role === 'owner' || role === 'admin' || req.user.is_admin) {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: 'Access forbidden. Pitch Owner executive privileges required.'
    });
  },

  // Check if authenticated user is admin
  isAdmin: (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (req.user.is_admin || req.user.role === 'admin' || req.user.role === 'owner') {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: 'Access forbidden. Administrator privileges required.'
    });
  }
};

module.exports = authMiddleware;
