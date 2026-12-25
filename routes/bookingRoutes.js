const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const authMiddleware = require('../middleware/authMiddleware');
const { createRateLimiter } = require('../middleware/rateLimit');

const publicBookingLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 10,
  message: 'Too many booking attempts. Please wait a few minutes and try again.'
});

// Public config route (rates & allowed activities)
router.get('/config', bookingController.getConfig);

// Public available slots for date
router.get('/available-slots/:date', bookingController.getAvailableSlots);

// Public guest booking (no account required)
router.post('/public', publicBookingLimiter, bookingController.createPublicBooking);

// Public booking status lookup (by token, phone, or email)
router.get('/lookup', bookingController.lookupPublicBookings);

// Verify Pass Code / QR Code lookup (Staff)
router.get('/verify-pass/:passCode', authMiddleware.isAuthenticated, authMiddleware.isStaff, bookingController.verifyPassCode);

// Approve Booking (Manager / Owner / Admin)
router.post('/:id/approve', authMiddleware.isAuthenticated, authMiddleware.isStaff, bookingController.approveBooking);

// Reject Booking with reason (Manager / Owner / Admin)
router.post('/:id/reject', authMiddleware.isAuthenticated, authMiddleware.isStaff, bookingController.rejectBooking);

// Check-in and start live countdown match timer (Staff)
router.post('/:id/check-in', authMiddleware.isAuthenticated, authMiddleware.isStaff, bookingController.checkInPass);

// Expire match pass (Staff)
router.post('/:id/expire', authMiddleware.isAuthenticated, authMiddleware.isStaff, bookingController.expirePass);

// Staff financial analytics & revenue reports (Manager / Owner)
router.get('/admin/analytics', authMiddleware.isAuthenticated, authMiddleware.isStaff, bookingController.getAnalytics);

// Owner / Staff activity logs
router.get('/admin/activity-logs', authMiddleware.isAuthenticated, authMiddleware.isStaff, bookingController.getActivityLogs);

// Owner / Staff CSV report download
router.get('/admin/export-csv', authMiddleware.isAuthenticated, authMiddleware.isStaff, bookingController.exportBookingsCSV);

// Get all bookings (Staff only)
router.get('/', authMiddleware.isAuthenticated, authMiddleware.isStaff, bookingController.getAllBookings);

// Create new booking (legacy authenticated flow)
router.post('/', authMiddleware.isAuthenticated, bookingController.createBooking);

// Verify and record gate payment
router.post('/:id/verify-payment', authMiddleware.isAuthenticated, authMiddleware.isStaff, bookingController.verifyPayment);

// Get user's bookings (legacy)
router.get('/users/:userId/bookings', authMiddleware.isAuthenticated, bookingController.getUserBookings);

// Update booking status (Staff only)
router.put('/:id/status', authMiddleware.isAuthenticated, authMiddleware.isStaff, bookingController.updateBookingStatus);

// Get single booking
router.get('/:id', authMiddleware.isAuthenticated, bookingController.getBooking);

module.exports = router;
