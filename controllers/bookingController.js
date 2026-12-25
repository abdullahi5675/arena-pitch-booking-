const Booking = require('../models/bookingModel');
const User = require('../models/userModel');
const Pricing = require('../models/pricingModel');
const ActivityLog = require('../models/activityLogModel');
const smsService = require('../services/smsService');
require('dotenv').config();

const DEFAULT_HOURLY_RATE = parseFloat(process.env.HOURLY_RATE) || 15000;

const bookingController = {
  // Get public booking configuration (rates)
  getConfig: async (req, res) => {
    try {
      const pricingList = await Pricing.getAll();
      res.json({
        success: true,
        defaultHourlyRate: DEFAULT_HOURLY_RATE,
        pricing: pricingList,
        currency: 'NGN',
        currencySymbol: '₦',
        paymentMode: 'pay_at_gate'
      });
    } catch (e) {
      res.json({
        success: true,
        defaultHourlyRate: DEFAULT_HOURLY_RATE,
        currency: 'NGN',
        currencySymbol: '₦',
        paymentMode: 'pay_at_gate'
      });
    }
  },

  // Public Guest Booking (No Account / Login Required)
  createPublicBooking: async (req, res) => {
    try {
      const name = (req.body.name || req.body.guest_name || '').trim();
      const email = (req.body.email || req.body.guest_email || '').trim();
      const phone = (req.body.phone || req.body.guest_phone || '').trim();
      const booking_date = (req.body.booking_date || '').trim();
      const start_time = (req.body.start_time || '').trim();
      const duration = parseInt(req.body.duration_hours);
      const purpose = (req.body.purpose || '').trim();
      const event_description = (req.body.event_description || '').trim();
      const opponent_team_name = (req.body.opponent_team_name || '').trim() || null;

      if (!name || !email || !phone || !booking_date || !start_time || !duration || !purpose) {
        return res.status(400).json({
          success: false,
          message: 'Please fill in your name, email, phone, date, start time, hours, and activity.'
        });
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid email address.'
        });
      }

      if (phone.replace(/\D/g, '').length < 7) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid phone / WhatsApp number.'
        });
      }

      if (!/^\d{4}-\d{2}-\d{2}$/.test(booking_date)) {
        return res.status(400).json({
          success: false,
          message: 'Please select a valid date.'
        });
      }

      if (isNaN(duration) || duration < 1 || duration > 8) {
        return res.status(400).json({
          success: false,
          message: 'Duration must be between 1 and 8 hours.'
        });
      }

      const startHour = parseInt(start_time.split(':')[0], 10);
      if (isNaN(startHour) || startHour < 8 || startHour + duration > 22) {
        return res.status(400).json({
          success: false,
          message: 'Selected hours must fall within opening hours (8:00 AM – 10:00 PM).'
        });
      }
      const normalizedStart = `${String(startHour).padStart(2, '0')}:00`;
      const end_time = `${String(startHour + duration).padStart(2, '0')}:00`;

      // Verify activity is currently allowed by management
      const catPricing = await Pricing.getByCategory(purpose);
      if (!catPricing || catPricing.is_active === false) {
        return res.status(400).json({
          success: false,
          message: 'This activity is currently not available for booking. Please choose another activity.'
        });
      }

      // Anti-spam check: limit active pending bookings per phone/email
      const pendingCount = await Booking.countActivePendingByContact(email, phone);
      if (pendingCount >= 3) {
        return res.status(429).json({
          success: false,
          message: 'You already have 3 pending booking requests awaiting manager approval. Please wait for them to be reviewed.'
        });
      }

      // Check time conflict
      const conflicts = await Booking.checkConflict(booking_date, normalizedStart, end_time);
      if (conflicts.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'That time slot is already booked or pending approval. Please pick another available hour.'
        });
      }

      const hourlyRate = parseFloat(catPricing.hourly_rate) || DEFAULT_HOURLY_RATE;
      const calculatedAmount = duration * hourlyRate;

      const booking = await Booking.create({
        user_id: null,
        guest_name: name,
        guest_email: email,
        guest_phone: phone,
        booking_date,
        start_time: normalizedStart,
        end_time,
        duration_hours: duration,
        purpose,
        opponent_team_name,
        event_description,
        amount: calculatedAmount,
        hourly_rate: hourlyRate,
        payment_status: 'unpaid',
        payment_reference: `GATE_DUE_${Date.now()}`,
        paid_at: null
      });

      await ActivityLog.log({
        user: { username: name, role: 'guest' },
        action: 'BOOKING_CREATED',
        entityType: 'booking',
        entityId: booking.pass_code,
        details: `${name} (${phone}) requested ${duration}hr(s) on ${booking_date} ${normalizedStart}-${end_time} for ${catPricing.name} (₦${calculatedAmount.toLocaleString()})`
      });

      res.status(201).json({
        success: true,
        message: 'Booking request received! Save your token/QR ticket to track manager approval.',
        booking: {
          ...booking,
          customer_name: name,
          customer_email: email,
          customer_phone: phone,
          activity_name: catPricing.name
        },
        pass_code: booking.pass_code,
        amount: calculatedAmount,
        hourly_rate: hourlyRate,
        currency: 'NGN'
      });
    } catch (error) {
      console.error('Public booking error:', error);
      res.status(500).json({
        success: false,
        message: 'Error submitting booking request. Please try again.'
      });
    }
  },

  // Public Booking Status Lookup (by Pass Code, Phone, or Email)
  lookupPublicBookings: async (req, res) => {
    try {
      const q = (req.query.q || '').trim();
      if (!q || q.length < 3) {
        return res.status(400).json({
          success: false,
          message: 'Enter your booking token (e.g. PP-123456), phone number, or email.'
        });
      }

      const bookings = await Booking.lookupPublic(q);
      res.json({
        success: true,
        bookings
      });
    } catch (error) {
      console.error('Public booking lookup error:', error);
      res.status(500).json({
        success: false,
        message: 'Error checking booking status.'
      });
    }
  },

  // Create new booking (Pay at Gate Workflow) with dynamic category rate lookup
  createBooking: async (req, res) => {
    try {
      const {
        user_id,
        booking_date,
        start_time,
        end_time,
        duration_hours,
        purpose,
        home_team_id,
        opponent_team_name,
        opponent_team_id,
        event_description
      } = req.body;

      if (!user_id || !booking_date || !start_time || !end_time || !duration_hours || !purpose) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields'
        });
      }

      const duration = parseInt(duration_hours);
      if (isNaN(duration) || duration < 1 || duration > 8) {
        return res.status(400).json({
          success: false,
          message: 'Duration must be between 1 and 8 hours'
        });
      }

      // Check for time conflicts
      const conflicts = await Booking.checkConflict(booking_date, start_time, end_time);
      if (conflicts.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Time slot already booked. Please choose another date or time.'
        });
      }

      // Dynamic pricing lookup for this category
      let hourlyRate = DEFAULT_HOURLY_RATE;
      try {
        const catPricing = await Pricing.getByCategory(purpose);
        if (catPricing && catPricing.hourly_rate) {
          hourlyRate = parseFloat(catPricing.hourly_rate);
        }
      } catch (err) {
        console.warn('Could not query dynamic pricing, using default:', err.message);
      }

      // Calculate total amount
      const calculatedAmount = duration * hourlyRate;

      // Create booking with unique Pass Code (Default payment: unpaid / pay at gate)
      const booking = await Booking.create({
        user_id,
        booking_date,
        start_time,
        end_time,
        duration_hours: duration,
        purpose,
        home_team_id: home_team_id || null,
        opponent_team_name: opponent_team_name || null,
        opponent_team_id: opponent_team_id || null,
        event_description: event_description || '',
        amount: calculatedAmount,
        hourly_rate: hourlyRate,
        payment_status: 'unpaid',
        payment_reference: `GATE_DUE_${Date.now()}`,
        paid_at: null
      });

      // Dispatch Notification SMS to Captain
      try {
        const user = await User.findByEmail(req.user?.email);
        if (user && user.phone) {
          smsService.sendBookingConfirmationSMS(user.phone, booking).catch(e => console.warn('SMS dispatch error:', e.message));
        }
      } catch (e) {
        console.warn('Could not fetch user phone for SMS:', e.message);
      }

      res.status(201).json({
        success: true,
        message: 'Booking reservation submitted! Show Pass Code at pitch entrance and pay at the gate.',
        booking,
        pass_code: booking.pass_code,
        amount: calculatedAmount,
        hourly_rate: hourlyRate,
        currency: 'NGN'
      });

    } catch (error) {
      console.error('Create booking error:', error);
      res.status(500).json({
        success: false,
        message: 'Error creating booking'
      });
    }
  },

  // Manager/Admin Approve Booking
  approveBooking: async (req, res) => {
    try {
      const { id } = req.params;
      const managerId = req.user?.id || null;

      const booking = await Booking.getById(id);
      if (!booking) {
        return res.status(404).json({ success: false, message: 'Booking not found' });
      }

      const updated = await Booking.approveBooking(id, managerId);

      await ActivityLog.log({
        user: req.user,
        action: 'BOOKING_APPROVED',
        entityType: 'booking',
        entityId: updated.pass_code || id,
        details: `Approved booking #${id} (${booking.username || 'Guest'}) for ${booking.booking_date} ${booking.start_time}`
      });

      // Send approval confirmation SMS to Captain
      if (booking.phone) {
        smsService.sendBookingConfirmationSMS(booking.phone, updated).catch(err => console.warn('SMS dispatch error:', err.message));
      }

      res.json({
        success: true,
        message: `Booking #${id} successfully approved! Pass Code: ${updated.pass_code}`,
        booking: updated
      });
    } catch (error) {
      console.error('Approve booking error:', error);
      res.status(500).json({ success: false, message: 'Error approving booking' });
    }
  },

  // Manager/Admin Reject Booking with Reason
  rejectBooking: async (req, res) => {
    try {
      const { id } = req.params;
      const { reason = 'Slot unavailable or pitch undergoing scheduled maintenance' } = req.body;
      const managerId = req.user?.id || null;

      const booking = await Booking.getById(id);
      if (!booking) {
        return res.status(404).json({ success: false, message: 'Booking not found' });
      }

      const updated = await Booking.rejectBooking(id, reason, managerId);

      await ActivityLog.log({
        user: req.user,
        action: 'BOOKING_REJECTED',
        entityType: 'booking',
        entityId: updated.pass_code || id,
        details: `Rejected booking #${id} (${booking.username || 'Guest'}). Reason: ${reason}`
      });

      // Send Rejection SMS to Captain with exact reason
      if (booking.phone) {
        smsService.sendBookingRejectionSMS(booking.phone, updated, reason).catch(err => console.warn('SMS dispatch error:', err.message));
      }

      res.json({
        success: true,
        message: `Booking #${id} rejected. Reason recorded: "${reason}"`,
        booking: updated
      });
    } catch (error) {
      console.error('Reject booking error:', error);
      res.status(500).json({ success: false, message: 'Error rejecting booking' });
    }
  },

  // Record Gate Payment (Cash / POS / Transfer on Arrival)
  verifyPayment: async (req, res) => {
    try {
      const { id } = req.params;
      const { reference = `GATE_CASH_${Date.now()}`, payment_status = 'paid' } = req.body;

      const booking = await Booking.getById(id);
      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Booking not found'
        });
      }

      const updatedBooking = await Booking.updatePayment(id, payment_status, reference);

      await ActivityLog.log({
        user: req.user,
        action: 'PAYMENT_RECORDED',
        entityType: 'booking',
        entityId: updatedBooking.pass_code || id,
        details: `Marked booking #${id} (${booking.username || 'Guest'}) as ${payment_status.toUpperCase()} — ₦${Number(updatedBooking.amount || 0).toLocaleString()} (${reference})`
      });

      res.json({
        success: true,
        message: 'Payment recorded and match pass verified at gate!',
        booking: updatedBooking
      });
    } catch (error) {
      console.error('Record payment error:', error);
      res.status(500).json({
        success: false,
        message: 'Error recording payment'
      });
    }
  },

  // QR Code & Match Pass Verification Station (Manager / Gatekeeper)
  verifyPassCode: async (req, res) => {
    try {
      const { passCode } = req.params;
      if (!passCode) {
        return res.status(400).json({ success: false, message: 'Pass code is required' });
      }

      const booking = await Booking.getByPassCode(passCode);
      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Invalid Pass Code. No booking found with this code.'
        });
      }

      let isExpired = booking.is_expired;
      let remainingSeconds = 0;

      if (booking.is_checked_in && booking.check_out_time) {
        const diff = Math.floor((new Date(booking.check_out_time) - new Date()) / 1000);
        if (diff <= 0) {
          isExpired = true;
          if (!booking.is_expired) {
            await Booking.expireBooking(booking.id);
          }
        } else {
          remainingSeconds = diff;
        }
      }

      res.json({
        success: true,
        booking,
        isExpired,
        isCheckedIn: booking.is_checked_in,
        remainingSeconds,
        isValid: !isExpired && booking.status !== 'cancelled'
      });

    } catch (error) {
      console.error('Verify pass code error:', error);
      res.status(500).json({ success: false, message: 'Error verifying pass code' });
    }
  },

  // Check-In and Start Live Match Countdown Timer at Gate
  checkInPass: async (req, res) => {
    try {
      const { id } = req.params;
      const booking = await Booking.getById(id);

      if (!booking) {
        return res.status(404).json({ success: false, message: 'Booking not found' });
      }

      if (booking.status === 'cancelled') {
        return res.status(400).json({ success: false, message: 'Cannot check-in a cancelled or rejected booking.' });
      }

      if (booking.is_expired) {
        return res.status(400).json({ success: false, message: 'This booking has already expired and ended.' });
      }

      const updated = await Booking.checkIn(id);

      // Trigger SMS match kickoff alert
      if (booking.phone) {
        smsService.sendCheckInSMS(booking.phone, updated).catch(err => console.warn('SMS dispatch error:', err.message));
      }

      res.json({
        success: true,
        message: 'Match checked-in! Live match countdown started.',
        booking: updated,
        checkInTime: updated.check_in_time,
        checkOutTime: updated.check_out_time,
        totalSeconds: updated.duration_hours * 3600
      });
    } catch (error) {
      console.error('Check-in error:', error);
      res.status(500).json({ success: false, message: 'Error checking in pass' });
    }
  },

  // Expire / Complete Booking
  expirePass: async (req, res) => {
    try {
      const { id } = req.params;
      const updated = await Booking.expireBooking(id);
      res.json({
        success: true,
        message: 'Match time expired and booking marked completed.',
        booking: updated
      });
    } catch (error) {
      console.error('Expire booking error:', error);
      res.status(500).json({ success: false, message: 'Error updating booking expiry' });
    }
  },

  // Get user's bookings (Captain)
  getUserBookings: async (req, res) => {
    try {
      const { userId } = req.params;
      const bookings = await Booking.getByUser(userId);

      res.json({
        success: true,
        bookings
      });

    } catch (error) {
      console.error('Get user bookings error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching bookings'
      });
    }
  },

  // Get all bookings (Manager & Owner) with filter support
  getAllBookings: async (req, res) => {
    try {
      const { status, payment_status, date, startDate, endDate } = req.query;
      const bookings = await Booking.getAll({
        status,
        payment_status,
        date,
        startDate,
        endDate
      });

      res.json({
        success: true,
        bookings
      });

    } catch (error) {
      console.error('Get all bookings error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching bookings'
      });
    }
  },

  // Update booking status (Admin/Staff)
  updateBookingStatus: async (req, res) => {
    try {
      const { id } = req.params;
      const { status, admin_notes } = req.body;

      const validStatuses = ['pending', 'confirmed', 'cancelled', 'completed'];
      if (!validStatuses.includes(status)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid status'
        });
      }

      const booking = await Booking.updateStatus(id, status, admin_notes);

      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Booking not found'
        });
      }

      res.json({
        success: true,
        message: 'Booking status updated successfully',
        booking
      });

    } catch (error) {
      console.error('Update booking error:', error);
      res.status(500).json({
        success: false,
        message: 'Error updating booking'
      });
    }
  },

  // Get available time slots for a specific date
  getAvailableSlots: async (req, res) => {
    try {
      const { date } = req.params;

      if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid date format. Use YYYY-MM-DD'
        });
      }

      const bookedSlots = await Booking.getBookedSlotsForDate(date);

      const allSlots = [];
      for (let hour = 8; hour <= 21; hour++) {
        const time = `${hour.toString().padStart(2, '0')}:00`;
        const nextHour = `${(hour + 1).toString().padStart(2, '0')}:00`;
        const period = hour >= 12 ? 'PM' : 'AM';
        const displayHour = hour > 12 ? hour - 12 : (hour === 0 ? 12 : hour);
        const displayTime = `${displayHour}:00 ${period}`;
        
        const matchedBooking = bookedSlots.find(booked => {
          return time >= booked.start_time && time < booked.end_time;
        });

        allSlots.push({
          time: time,
          endTime: nextHour,
          display: displayTime,
          available: !matchedBooking,
          bookingInfo: matchedBooking ? {
            purpose: matchedBooking.purpose || 'Reserved Fixture',
            isLive: matchedBooking.is_checked_in && !matchedBooking.is_expired,
            status: matchedBooking.status
          } : null
        });
      }

      res.json({
        success: true,
        date,
        defaultHourlyRate: DEFAULT_HOURLY_RATE,
        slots: allSlots
      });

    } catch (error) {
      console.error('Get available slots error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching available slots'
      });
    }
  },

  // Financial Analytics & Gate Remittance Reconciliation for Pitch Owner & Manager
  getAnalytics: async (req, res) => {
    try {
      const analytics = await Booking.getAnalytics(req.query);
      res.json({
        success: true,
        analytics,
        currency: 'NGN'
      });
    } catch (error) {
      console.error('Get analytics error:', error);
      res.status(500).json({
        success: false,
        message: 'Error generating analytics report'
      });
    }
  },

  // Owner / Staff: Activity logs
  getActivityLogs: async (req, res) => {
    try {
      const logs = await ActivityLog.getRecent(req.query.limit || 150);
      res.json({
        success: true,
        logs
      });
    } catch (error) {
      console.error('Get activity logs error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching activity logs'
      });
    }
  },

  // Owner / Staff: Download bookings & payments report as CSV
  exportBookingsCSV: async (req, res) => {
    try {
      const bookings = await Booking.getAll(req.query || {});
      const escapeCsv = (val) => {
        const s = val === null || val === undefined ? '' : String(val);
        return `"${s.replace(/"/g, '""')}"`;
      };

      const headers = [
        'ID',
        'Token',
        'Customer Name',
        'Email',
        'Phone',
        'Date',
        'Start Time',
        'End Time',
        'Hours',
        'Activity',
        'Booking Status',
        'Payment Status',
        'Amount (NGN)',
        'Payment Reference',
        'Paid At',
        'Rejection Reason',
        'Approved By',
        'Created At'
      ];

      const rows = bookings.map((b) => [
        b.id,
        b.pass_code || '',
        b.username || b.guest_name || 'Guest',
        b.email || b.guest_email || '',
        b.phone || b.guest_phone || '',
        b.booking_date ? String(b.booking_date).slice(0, 10) : '',
        b.start_time || '',
        b.end_time || '',
        b.duration_hours || '',
        b.purpose || '',
        b.status || '',
        b.payment_status || '',
        Number(b.amount || 0).toFixed(2),
        b.payment_reference || '',
        b.paid_at ? new Date(b.paid_at).toISOString() : '',
        b.rejection_reason || '',
        b.approved_by_name || '',
        b.created_at ? new Date(b.created_at).toISOString() : ''
      ].map(escapeCsv).join(','));

      const csv = [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
      const stamp = new Date().toISOString().slice(0, 10);

      await ActivityLog.log({
        user: req.user,
        action: 'REPORT_EXPORTED',
        entityType: 'report',
        entityId: stamp,
        details: `Exported ${bookings.length} booking records to CSV`
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="pitchpro-report-${stamp}.csv"`);
      res.send(csv);
    } catch (error) {
      console.error('Export CSV error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to export CSV report'
      });
    }
  },

  // Get single booking
  getBooking: async (req, res) => {
    try {
      const { id } = req.params;
      const booking = await Booking.getById(id);

      if (!booking) {
        return res.status(404).json({
          success: false,
          message: 'Booking not found'
        });
      }

      res.json({
        success: true,
        booking
      });

    } catch (error) {
      console.error('Get booking error:', error);
      res.status(500).json({
        success: false,
        message: 'Error fetching booking'
      });
    }
  }
};

module.exports = bookingController;
