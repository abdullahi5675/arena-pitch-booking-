const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');

// Load environment variables
dotenv.config();

// Import routes
const authRoutes = require('./routes/authRoutes');
const teamRoutes = require('./routes/teamRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const pricingRoutes = require('./routes/pricingRoutes');
const enquiryRoutes = require('./routes/enquiryRoutes');

// Initialize express app
const app = express();
const PORT = process.env.PORT || 3000;

// Trust proxy (for accurate IP rate-limiting on Render)
app.set('trust proxy', 1);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Health check (Render)
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'pitch-booking-system', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/pricing', pricingRoutes);
app.use('/api/enquiries', enquiryRoutes);

// Basic route for testing
app.get('/api', (req, res) => {
  res.json({
    message: 'PitchPro Arena Booking API',
    version: '2.0.0',
    endpoints: {
      public: {
        availableSlots: 'GET /api/bookings/available-slots/:date',
        activities: 'GET /api/pricing',
        book: 'POST /api/bookings/public',
        lookupBooking: 'GET /api/bookings/lookup?q=TOKEN_OR_PHONE_OR_EMAIL',
        submitEnquiry: 'POST /api/enquiries',
        lookupEnquiry: 'GET /api/enquiries/lookup?q=REF_OR_PHONE_OR_EMAIL'
      },
      staff: {
        login: 'POST /api/auth/login',
        bookings: 'GET /api/bookings',
        verifyPass: 'GET /api/bookings/verify-pass/:passCode',
        approve: 'POST /api/bookings/:id/approve',
        reject: 'POST /api/bookings/:id/reject',
        markPaid: 'POST /api/bookings/:id/verify-payment',
        analytics: 'GET /api/bookings/admin/analytics',
        activityLogs: 'GET /api/bookings/admin/activity-logs',
        exportCsv: 'GET /api/bookings/admin/export-csv',
        enquiries: 'GET /api/enquiries',
        replyEnquiry: 'POST /api/enquiries/:id/reply'
      }
    }
  });
});

// Serve frontend SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Server error:', err.stack);
  res.status(500).json({
    success: false,
    message: 'Internal server error',
    error: process.env.NODE_ENV === 'development' ? err.message : {}
  });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📚 API Documentation: http://localhost:${PORT}/api`);
});
