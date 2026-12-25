const express = require('express');
const router = express.Router();
const enquiryController = require('../controllers/enquiryController');
const authMiddleware = require('../middleware/authMiddleware');
const { createRateLimiter } = require('../middleware/rateLimit');

const enquiryLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 8,
  message: 'Too many enquiries submitted. Please wait a few minutes before sending another.'
});

// Public routes (no account required)
router.post('/', enquiryLimiter, enquiryController.createEnquiry);
router.get('/lookup', enquiryController.lookupEnquiries);

// Staff routes (Manager / Owner)
router.get('/', authMiddleware.isAuthenticated, authMiddleware.isStaff, enquiryController.getAllEnquiries);
router.post('/:id/reply', authMiddleware.isAuthenticated, authMiddleware.isStaff, enquiryController.replyEnquiry);

module.exports = router;
