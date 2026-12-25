const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');

dotenv.config({ path: path.join(__dirname, '.env') });

const authRoutes = require('./routes/authRoutes');
const teamRoutes = require('./routes/teamRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const pricingRoutes = require('./routes/pricingRoutes');
const pool = require('./models/db');
const smsService = require('./services/smsService');

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/pricing', pricingRoutes);

const logResults = [];

function log(testName, status, details = null) {
  logResults.push({ testName, status, details, time: new Date().toISOString() });
  console.log(`${status === 'PASS' ? '✅' : '❌'} [${testName}]: ${status}`, details ? JSON.stringify(details) : '');
}

async function run() {
  // Listen on port 0 so OS assigns random free port
  const server = app.listen(0, '127.0.0.1', async () => {
    const address = server.address();
    const port = address.port;
    const BASE_URL = `http://127.0.0.1:${port}`;

    let bookingId = null;
    let rejectedBookingId = null;
    let userId = null;

    try {
      console.log('===============================================================');
      console.log(`  PITCHPRO 3-ROLE VERIFICATION ON PORT ${port}`);
      console.log('===============================================================\n');

      // Ensure database tables & role columns are fully migrated
      await pool.migrate();

      // 1. Register test captain
      const ts = Date.now();
      const userEmail = `captain_${ts}@pitchpro.com`;
      const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: `Captain Musa ${ts}`,
          email: userEmail,
          password: 'Password123!',
          phone: '08098765432'
        })
      });
      const regData = await regRes.json();
      log('User Registration & JWT (Captain)', regRes.status === 201 && regData.token ? 'PASS' : 'FAIL', { id: regData.user?.id, role: regData.user?.role });

      const userToken = regData.token;
      userId = regData.user?.id;

      // 1b. Forgot Password - Request 6-digit OTP
      const forgotRes = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: userEmail })
      });
      const forgotData = await forgotRes.json();
      log('Forgot Password OTP Dispatch', forgotRes.status === 200 && forgotData.success ? 'PASS' : 'FAIL', {
        hint: forgotData.phoneHint,
        sandboxCode: forgotData.sandboxCode
      });

      // 1c. Reset Password using OTP
      const newPassword = 'NewSecretPassword99!';
      const resetRes = await fetch(`${BASE_URL}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: userEmail,
          resetCode: forgotData.sandboxCode,
          newPassword
        })
      });
      const resetData = await resetRes.json();
      log('Password Reset with OTP Verification', resetRes.status === 200 && resetData.success ? 'PASS' : 'FAIL', {
        message: resetData.message
      });

      // 1d. Login with New Password
      const reloginRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: userEmail,
          password: newPassword
        })
      });
      const reloginData = await reloginRes.json();
      log('Sign In with New Password (After Reset)', reloginRes.status === 200 && reloginData.token ? 'PASS' : 'FAIL', {
        user: reloginData.user?.username
      });

      // 2. Pitch Owner Login
      const ownerRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: 'admin@pitchbooking.com',
          password: 'admin123'
        })
      });
      const ownerData = await ownerRes.json();
      log('Pitch Owner Login & JWT', ownerRes.status === 200 && ownerData.token ? 'PASS' : 'FAIL', { role: ownerData.user?.role || 'owner' });
      const ownerToken = ownerData.token;

      // 3. Dynamic Pricing Engine: Fetch & Update Category Hourly Rate
      const pricingFetchRes = await fetch(`${BASE_URL}/api/pricing`);
      const pricingFetchData = await pricingFetchRes.json();
      log('Dynamic Pricing Rates Fetch', pricingFetchRes.status === 200 && pricingFetchData.data?.length > 0 ? 'PASS' : 'FAIL', {
        categories: pricingFetchData.data?.map(p => `${p.category}: ₦${p.hourly_rate}/hr`)
      });

      // Update Football Match Rate to ₦18,000/hr
      const updatePriceRes = await fetch(`${BASE_URL}/api/pricing/football_match`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${ownerToken}`
        },
        body: JSON.stringify({ hourly_rate: 18000 })
      });
      const updatePriceData = await updatePriceRes.json();
      log('Dynamic Category Pricing Update (Manager/Owner)', updatePriceRes.status === 200 && updatePriceData.success ? 'PASS' : 'FAIL', {
        updatedRate: updatePriceData.data?.hourly_rate
      });

      // 4. Create 2-Team Booking (Automatically calculated from updated ₦18,000/hr rate)
      const bookDate = '2026-12-05';
      const bookRes = await fetch(`${BASE_URL}/api/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${userToken}`
        },
        body: JSON.stringify({
          user_id: userId,
          booking_date: bookDate,
          start_time: '16:00',
          end_time: '18:00',
          duration_hours: 2,
          purpose: 'football_match',
          opponent_team_name: 'Kano Pillars Youth',
          event_description: 'Weekend Super Match'
        })
      });
      const bookData = await bookRes.json();
      bookingId = bookData.booking?.id;
      const passCode = bookData.booking?.pass_code;
      log('Captain 2-Team Booking (Dynamic Rate Applied)', bookRes.status === 201 && passCode?.startsWith('PP-') ? 'PASS' : 'FAIL', {
        pass_code: passCode,
        amount: bookData.booking?.amount,
        hourly_rate: bookData.booking?.hourly_rate_at_booking
      });

      // 5. Manager Review & Approval Queue
      const approveRes = await fetch(`${BASE_URL}/api/bookings/${bookingId}/approve`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${ownerToken}` }
      });
      const approveData = await approveRes.json();
      log('Facility Manager Approval & SMS Notification', approveRes.status === 200 && approveData.booking?.status === 'confirmed' ? 'PASS' : 'FAIL', {
        status: approveData.booking?.status,
        approved_by: approveData.booking?.approved_by
      });

      // 6. Test Rejection Flow with Reason
      const rejectBookRes = await fetch(`${BASE_URL}/api/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${userToken}`
        },
        body: JSON.stringify({
          user_id: userId,
          booking_date: '2026-12-06',
          start_time: '10:00',
          end_time: '12:00',
          duration_hours: 2,
          purpose: 'event',
          event_description: 'Community Gathering'
        })
      });
      const rejectBookData = await rejectBookRes.json();
      rejectedBookingId = rejectBookData.booking?.id;

      const rejectReason = 'Pitch undergoing turf grooming & floodlight maintenance';
      const rejectRes = await fetch(`${BASE_URL}/api/bookings/${rejectedBookingId}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${ownerToken}`
        },
        body: JSON.stringify({ reason: rejectReason })
      });
      const rejectData = await rejectRes.json();
      log('Facility Manager Rejection with Reason & SMS', rejectRes.status === 200 && rejectData.booking?.status === 'cancelled' ? 'PASS' : 'FAIL', {
        status: rejectData.booking?.status,
        rejection_reason: rejectData.booking?.rejection_reason
      });

      // 7. Gate QR Pass Lookup & Verification
      const verifyPassRes = await fetch(`${BASE_URL}/api/bookings/verify-pass/${passCode}`, {
        headers: { 'Authorization': `Bearer ${ownerToken}` }
      });
      const verifyPassData = await verifyPassRes.json();
      log('Gate QR Pass Lookup & Verification', verifyPassRes.status === 200 && verifyPassData.isValid ? 'PASS' : 'FAIL', {
        home: 'Captain Musa',
        opponent: verifyPassData.booking?.opponent_team_name,
        fee_due: verifyPassData.booking?.amount
      });

      // 8. Gate Cash Collection & Match Check-In with Live Timer Kickoff
      const payAtGateRes = await fetch(`${BASE_URL}/api/bookings/${bookingId}/verify-payment`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${ownerToken}`
        },
        body: JSON.stringify({
          reference: `GATE_CASH_${Date.now()}`,
          payment_status: 'paid'
        })
      });
      const payAtGateData = await payAtGateRes.json();

      const checkInRes = await fetch(`${BASE_URL}/api/bookings/${bookingId}/check-in`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${ownerToken}` }
      });
      const checkInData = await checkInRes.json();
      log('Gate Cash Collection & Live Match Timer Kickoff', checkInRes.status === 200 && checkInData.booking?.is_checked_in && payAtGateData.booking?.payment_status === 'paid' ? 'PASS' : 'FAIL', {
        is_checked_in: checkInData.booking?.is_checked_in,
        totalSeconds: checkInData.totalSeconds
      });

      // 9. Pitch Owner Gate Takings & Remittance Reconciliation
      const ownerAnalyticsRes = await fetch(`${BASE_URL}/api/bookings/admin/analytics?period=year`, {
        headers: { 'Authorization': `Bearer ${ownerToken}` }
      });
      const ownerAnalyticsData = await ownerAnalyticsRes.json();
      log('Pitch Owner Financial Takings & Remittance Reconciliation', ownerAnalyticsRes.status === 200 && ownerAnalyticsData.analytics?.auditLog ? 'PASS' : 'FAIL', {
        totalRevenue: ownerAnalyticsData.analytics?.summary?.total_revenue,
        auditLogEntries: ownerAnalyticsData.analytics?.auditLog?.length
      });

      // 10. Anti-Cheating Timer Expiry & Invalidation
      const expireRes = await fetch(`${BASE_URL}/api/bookings/${bookingId}/expire`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${ownerToken}` }
      });
      const expireData = await expireRes.json();
      log('Anti-Cheating Timer Expiry & Invalidation', expireRes.status === 200 && expireData.booking?.is_expired ? 'PASS' : 'FAIL', {
        is_expired: expireData.booking?.is_expired,
        status: expireData.booking?.status
      });

      // Reset pricing rate back to standard ₦15,000
      await fetch(`${BASE_URL}/api/pricing/football_match`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${ownerToken}`
        },
        body: JSON.stringify({ hourly_rate: 15000 })
      });

    } catch (err) {
      log('Test Suite Error', 'FAIL', { error: err.message });
    } finally {
      try {
        if (bookingId) await pool.query('DELETE FROM bookings WHERE id = $1', [bookingId]);
        if (rejectedBookingId) await pool.query('DELETE FROM bookings WHERE id = $1', [rejectedBookingId]);
        if (userId) await pool.query('DELETE FROM users WHERE id = $1', [userId]);
      } catch (cleanErr) {}
      fs.writeFileSync(path.join(__dirname, 'test_results.json'), JSON.stringify(logResults, null, 2), 'utf8');
      server.closeAllConnections?.();
      server.close();
      process.exit(0);
    }
  });
}

run();
