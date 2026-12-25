const pool = require('./db');

function generatePassCode() {
  const randomDigits = Math.floor(100000 + Math.random() * 900000);
  return `PP-${randomDigits}`;
}

const Booking = {
  // Create new booking with dynamic category pricing
  create: async (bookingData) => {
    const {
      user_id = null,
      guest_name = null,
      guest_email = null,
      guest_phone = null,
      booking_date,
      start_time,
      end_time,
      duration_hours,
      purpose,
      home_team_id = null,
      opponent_team_name = null,
      opponent_team_id = null,
      event_description = '',
      amount = 0,
      hourly_rate = 15000,
      payment_status = 'unpaid',
      payment_reference = null,
      paid_at = null
    } = bookingData;

    const pass_code = generatePassCode();

    try {
      const result = await pool.query(
        `INSERT INTO bookings 
         (user_id, guest_name, guest_email, guest_phone, booking_date, start_time, end_time, duration_hours, purpose, 
          home_team_id, opponent_team_name, opponent_team_id, event_description,
          amount, hourly_rate_at_booking, payment_status, payment_reference, paid_at, pass_code, is_checked_in, is_expired)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 0, 0)
         RETURNING *`,
        [
          user_id, guest_name, guest_email, guest_phone, booking_date, start_time, end_time, duration_hours, purpose,
          home_team_id, opponent_team_name, opponent_team_id, event_description,
          amount, hourly_rate, payment_status, payment_reference, paid_at, pass_code
        ]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Anti-spam: count active pending bookings for a phone or email
  countActivePendingByContact: async (email, phone) => {
    const digitsOnly = (phone || '').replace(/\D/g, '');
    const result = await pool.query(
      `SELECT COUNT(*) AS cnt
       FROM bookings
       WHERE status = 'pending'
         AND (
           LOWER(COALESCE(guest_email, '')) = LOWER($1)
           OR ($2 <> '' AND REPLACE(REPLACE(REPLACE(COALESCE(guest_phone, ''), ' ', ''), '-', ''), '+', '') LIKE '%' || $2 || '%')
         )`,
      [email || '', digitsOnly]
    );
    return Number(result.rows[0]?.cnt || 0);
  },

  // Public booking status lookup by pass code, email, or phone
  lookupPublic: async (queryText) => {
    const q = (queryText || '').trim();
    if (!q) return [];
    const digitsOnly = q.replace(/\D/g, '');
    const result = await pool.query(
      `SELECT b.id, b.pass_code, b.booking_date, b.start_time, b.end_time, b.duration_hours,
              b.purpose, b.event_description, b.status, b.amount, b.hourly_rate_at_booking,
              b.payment_status, b.paid_at, b.rejection_reason, b.is_checked_in, b.is_expired,
              b.check_in_time, b.check_out_time, b.created_at,
              COALESCE(b.guest_name, u.username, 'Guest') AS customer_name,
              COALESCE(b.guest_email, u.email, '') AS customer_email,
              COALESCE(b.guest_phone, u.phone, '') AS customer_phone
       FROM bookings b
       LEFT JOIN users u ON b.user_id = u.id
       WHERE UPPER(b.pass_code) = UPPER($1)
          OR LOWER(COALESCE(b.guest_email, u.email, '')) = LOWER($1)
          OR ($2 <> '' AND REPLACE(REPLACE(REPLACE(COALESCE(b.guest_phone, u.phone, ''), ' ', ''), '-', ''), '+', '') LIKE '%' || $2 || '%')
       ORDER BY b.created_at DESC
       LIMIT 15`,
      [q, digitsOnly]
    );
    return result.rows;
  },

  // Check for time conflict (24-hr format comparison)
  checkConflict: async (date, startTime, endTime) => {
    try {
      const result = await pool.query(
        `SELECT * FROM bookings 
         WHERE booking_date = $1 
         AND status != 'cancelled'
         AND (
           (start_time < $3 AND end_time > $2)
         )`,
        [date, startTime, endTime]
      );
      return result.rows;
    } catch (error) {
      throw error;
    }
  },

  // Get booking by Pass Code or ID (for QR scanner / station)
  getByPassCode: async (passCodeOrId) => {
    try {
      const isNumeric = /^\d+$/.test(passCodeOrId.trim());
      let query;
      let params;

      if (isNumeric) {
        query = `
          SELECT b.*, t.team_name as home_team_name, 
                 t2.team_name as opponent_team_name_db,
                 COALESCE(b.guest_name, u.username, 'Guest') as username,
                 COALESCE(b.guest_email, u.email, '') as email,
                 COALESCE(b.guest_phone, u.phone, '') as phone
          FROM bookings b
          LEFT JOIN teams t ON b.home_team_id = t.id
          LEFT JOIN teams t2 ON b.opponent_team_id = t2.id
          LEFT JOIN users u ON b.user_id = u.id
          WHERE b.id = $1 OR UPPER(b.pass_code) = UPPER($2)
        `;
        params = [parseInt(passCodeOrId), passCodeOrId.trim()];
      } else {
        query = `
          SELECT b.*, t.team_name as home_team_name, 
                 t2.team_name as opponent_team_name_db,
                 COALESCE(b.guest_name, u.username, 'Guest') as username,
                 COALESCE(b.guest_email, u.email, '') as email,
                 COALESCE(b.guest_phone, u.phone, '') as phone
          FROM bookings b
          LEFT JOIN teams t ON b.home_team_id = t.id
          LEFT JOIN teams t2 ON b.opponent_team_id = t2.id
          LEFT JOIN users u ON b.user_id = u.id
          WHERE UPPER(b.pass_code) = UPPER($1)
        `;
        params = [passCodeOrId.trim()];
      }

      const result = await pool.query(query, params);
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Manager Approve Booking
  approveBooking: async (bookingId, managerId = null) => {
    try {
      const result = await pool.query(
        `UPDATE bookings 
         SET status = 'confirmed', 
             approved_by = $2, 
             approved_at = CURRENT_TIMESTAMP,
             rejection_reason = NULL
         WHERE id = $1 
         RETURNING *`,
        [bookingId, managerId]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Manager Reject Booking with Reason
  rejectBooking: async (bookingId, reason, managerId = null) => {
    try {
      const result = await pool.query(
        `UPDATE bookings 
         SET status = 'cancelled', 
             rejection_reason = $2,
             rejected_at = CURRENT_TIMESTAMP
         WHERE id = $1 
         RETURNING *`,
        [bookingId, reason || 'Rejected by pitch management.']
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Check-In & Start Live Match Timer (Gate cash/POS collected)
  checkIn: async (bookingId) => {
    try {
      const result = await pool.query(
        `UPDATE bookings 
         SET is_checked_in = 1, 
             check_in_time = datetime('now'), 
             check_out_time = datetime('now', '+' || duration_hours || ' hours'),
             status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END
         WHERE id = $1 
         RETURNING *`,
        [bookingId]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Expire / Complete Match after time runs out
  expireBooking: async (bookingId) => {
    try {
      const result = await pool.query(
        `UPDATE bookings 
         SET is_expired = 1, 
             status = 'completed'
         WHERE id = $1 
         RETURNING *`,
        [bookingId]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Get bookings by user (Captain)
  getByUser: async (userId) => {
    try {
      const result = await pool.query(
        `SELECT b.*, t.team_name as home_team_name, 
                t2.team_name as opponent_team_name_db,
                u.username, u.email, u.phone
         FROM bookings b
         LEFT JOIN teams t ON b.home_team_id = t.id
         LEFT JOIN teams t2 ON b.opponent_team_id = t2.id
         LEFT JOIN users u ON b.user_id = u.id
         WHERE b.user_id = $1
         ORDER BY b.booking_date DESC, b.start_time DESC`,
        [userId]
      );
      return result.rows;
    } catch (error) {
      throw error;
    }
  },

  // Get all bookings with optional filtering for Manager & Owner
  getAll: async (filter = {}) => {
    try {
      let query = `
        SELECT b.*, t.team_name as home_team_name, 
               t2.team_name as opponent_team_name_db,
               COALESCE(b.guest_name, u.username, 'Guest') as username,
               COALESCE(b.guest_email, u.email, '') as email,
               COALESCE(b.guest_phone, u.phone, '') as phone,
               mgr.username as approved_by_name
        FROM bookings b
        LEFT JOIN teams t ON b.home_team_id = t.id
        LEFT JOIN teams t2 ON b.opponent_team_id = t2.id
        LEFT JOIN users u ON b.user_id = u.id
        LEFT JOIN users mgr ON b.approved_by = mgr.id
        WHERE 1=1
      `;
      const params = [];

      if (filter.status) {
        params.push(filter.status);
        query += ` AND b.status = $${params.length}`;
      }

      if (filter.payment_status) {
        params.push(filter.payment_status);
        query += ` AND b.payment_status = $${params.length}`;
      }

      if (filter.date) {
        params.push(filter.date);
        query += ` AND b.booking_date = $${params.length}`;
      }

      if (filter.startDate && filter.endDate) {
        params.push(filter.startDate, filter.endDate);
        query += ` AND b.booking_date >= $${params.length - 1} AND b.booking_date <= $${params.length}`;
      }

      query += ` ORDER BY b.booking_date DESC, b.start_time DESC`;

      const result = await pool.query(query, params);
      return result.rows;
    } catch (error) {
      throw error;
    }
  },

  // Update booking status
  updateStatus: async (bookingId, status, adminNotes) => {
    try {
      const result = await pool.query(
        'UPDATE bookings SET status = $1, admin_notes = COALESCE($2, admin_notes) WHERE id = $3 RETURNING *',
        [status, adminNotes, bookingId]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Update payment status (Gate fee collection)
  updatePayment: async (bookingId, paymentStatus, paymentReference) => {
    try {
      const paidAt = paymentStatus === 'paid' ? new Date() : null;
      const result = await pool.query(
        `UPDATE bookings 
         SET payment_status = $1::VARCHAR, payment_reference = $2, paid_at = $3,
             status = CASE WHEN $1::VARCHAR = 'paid' AND status = 'pending' THEN 'confirmed' ELSE status END
         WHERE id = $4 RETURNING *`,
        [paymentStatus, paymentReference, paidAt, bookingId]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Get booking by ID
  getById: async (bookingId) => {
    try {
      const result = await pool.query(
        `SELECT b.*, t.team_name as home_team_name,
                COALESCE(b.guest_name, u.username, 'Guest') as username,
                COALESCE(b.guest_email, u.email, '') as email,
                COALESCE(b.guest_phone, u.phone, '') as phone
         FROM bookings b
         LEFT JOIN teams t ON b.home_team_id = t.id
         LEFT JOIN users u ON b.user_id = u.id
         WHERE b.id = $1`,
        [bookingId]
      );
      return result.rows[0];
    } catch (error) {
      throw error;
    }
  },

  // Get active booked time slots for a date
  getBookedSlotsForDate: async (date) => {
    try {
      const result = await pool.query(
        `SELECT start_time, end_time, duration_hours, purpose, status, is_checked_in, is_expired
         FROM bookings 
         WHERE booking_date = $1 AND status != 'cancelled'`,
        [date]
      );
      return result.rows;
    } catch (error) {
      throw error;
    }
  },

  // Financial Analytics & Gate Remittance Reconciliation for Pitch Owner
  getAnalytics: async (filters = {}) => {
    try {
      let dateCondition = '1=1';
      const params = [];

      if (filters.period === 'today') {
        dateCondition = `b.booking_date = date('now')`;
      } else if (filters.period === 'week') {
        dateCondition = `b.booking_date >= date('now', '-7 days')`;
      } else if (filters.period === 'month') {
        dateCondition = `b.booking_date >= date('now', '-30 days')`;
      } else if (filters.period === 'year') {
        dateCondition = `b.booking_date >= date('now', '-1 year')`;
      } else if (filters.days && parseInt(filters.days) > 0) {
        params.push(`-${parseInt(filters.days)} days`);
        dateCondition = `b.booking_date >= date('now', $${params.length})`;
      } else if (filters.months && parseInt(filters.months) > 0) {
        params.push(`-${parseInt(filters.months)} months`);
        dateCondition = `b.booking_date >= date('now', $${params.length})`;
      } else if (filters.startDate && filters.endDate) {
        params.push(filters.startDate, filters.endDate);
        dateCondition = `b.booking_date >= $${params.length - 1} AND b.booking_date <= $${params.length}`;
      }

      // 1. Overall Summary Stats
      const summaryQuery = `
        SELECT 
          COUNT(*) as total_bookings,
          COUNT(CASE WHEN payment_status = 'paid' THEN 1 END) as paid_bookings,
          COUNT(CASE WHEN payment_status = 'unpaid' AND status != 'cancelled' THEN 1 END) as unpaid_bookings,
          COUNT(CASE WHEN status = 'confirmed' THEN 1 END) as confirmed_bookings,
          COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_bookings,
          COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_bookings,
          COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_bookings,
          COUNT(CASE WHEN is_checked_in = 1 AND is_expired = 0 THEN 1 END) as active_live_matches,
          COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN amount ELSE 0 END), 0) as total_revenue,
          COALESCE(SUM(CASE WHEN payment_status = 'unpaid' AND status != 'cancelled' THEN amount ELSE 0 END), 0) as pending_revenue,
          COALESCE(SUM(CASE WHEN status != 'cancelled' THEN duration_hours ELSE 0 END), 0) as total_hours_booked
        FROM bookings b
        WHERE ${dateCondition}
      `;
      const summaryRes = await pool.query(summaryQuery, params);

      // 2. Timeline Breakdown (Grouped by Date for Charts/Tables)
      const timelineQuery = `
        SELECT 
          b.booking_date::TEXT as date,
          COUNT(*)::INT as bookings_count,
          COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN amount ELSE 0 END), 0)::NUMERIC as revenue,
          COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN 1 ELSE 0 END), 0)::INT as paid_count,
          COALESCE(SUM(duration_hours), 0)::INT as total_hours
        FROM bookings b
        WHERE ${dateCondition}
        GROUP BY b.booking_date
        ORDER BY b.booking_date ASC
      `;
      const timelineRes = await pool.query(timelineQuery, params);

      // 3. Breakdown by Purpose
      const purposeQuery = `
        SELECT 
          purpose,
          COUNT(*)::INT as count,
          COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN amount ELSE 0 END), 0)::NUMERIC as revenue,
          COALESCE(SUM(duration_hours), 0)::INT as total_hours
        FROM bookings b
        WHERE ${dateCondition}
        GROUP BY purpose
      `;
      const purposeRes = await pool.query(purposeQuery, params);

      // 4. Financial Gate Takings & Remittance Audit Log
      const auditQuery = `
        SELECT b.id, b.booking_date, b.start_time, b.end_time, b.purpose, b.duration_hours,
               b.amount, b.hourly_rate_at_booking, b.payment_status, b.payment_reference,
               b.paid_at, b.status, b.pass_code, b.is_checked_in, b.is_expired,
               b.opponent_team_name, b.rejection_reason,
               COALESCE(b.guest_name, u.username, 'Guest') as captain_name,
               COALESCE(b.guest_email, u.email, '') as captain_email,
               COALESCE(b.guest_phone, u.phone, '') as captain_phone,
               mgr.username as approved_by_name
        FROM bookings b
        LEFT JOIN users u ON b.user_id = u.id
        LEFT JOIN users mgr ON b.approved_by = mgr.id
        WHERE ${dateCondition}
        ORDER BY b.booking_date DESC, b.start_time DESC
      `;
      const auditRes = await pool.query(auditQuery, params);

      return {
        summary: summaryRes.rows[0],
        timeline: timelineRes.rows,
        byPurpose: purposeRes.rows,
        auditLog: auditRes.rows
      };
    } catch (error) {
      throw error;
    }
  }
};

module.exports = Booking;
