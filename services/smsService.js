require('dotenv').config();

/**
 * SMS Notification Service (Tailored for Nigerian Turf Operations)
 * Supports Termii (Nigeria/Africa), Twilio (Global), and Console Sandbox Logger.
 */
const smsService = {
  // Core SMS Dispatch function
  sendSMS: async ({ to, message }) => {
    const provider = process.env.SMS_PROVIDER || 'console_sandbox';
    
    // Format Nigerian numbers (e.g. 08012345678 -> 2348012345678)
    let formattedPhone = to ? to.trim() : '';
    if (formattedPhone.startsWith('0')) {
      formattedPhone = '234' + formattedPhone.substring(1);
    } else if (formattedPhone.startsWith('+')) {
      formattedPhone = formattedPhone.substring(1);
    }

    console.log(`\n📱 [SMS DISPATCH (${provider.toUpperCase()})] To: ${formattedPhone}`);
    console.log(`💬 Message: "${message}"\n`);

    if (provider === 'termii') {
      try {
        const apiKey = process.env.TERMII_API_KEY;
        const senderId = process.env.TERMII_SENDER_ID || 'PITCHPRO';
        
        if (!apiKey) {
          console.warn('⚠️ Termii API Key not configured in .env');
          return { success: false, message: 'Termii not configured' };
        }

        const res = await fetch('https://api.ng.termii.com/api/sms/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: formattedPhone,
            from: senderId,
            sms: message,
            type: 'plain',
            channel: 'generic',
            api_key: apiKey
          })
        });
        const data = await res.json();
        return { success: res.ok, data };
      } catch (err) {
        console.error('❌ Termii SMS Error:', err.message);
        return { success: false, error: err.message };
      }
    } else if (provider === 'twilio') {
      try {
        const accountSid = process.env.TWILIO_ACCOUNT_SID;
        const authToken = process.env.TWILIO_AUTH_TOKEN;
        const fromNumber = process.env.TWILIO_PHONE_NUMBER;

        if (!accountSid || !authToken) {
          console.warn('⚠️ Twilio credentials not configured in .env');
          return { success: false, message: 'Twilio not configured' };
        }

        const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
        const authHeader = 'Basic ' + Buffer.from(`${accountSid}:${authToken}`).toString('base64');

        const params = new URLSearchParams();
        params.append('To', '+' + formattedPhone);
        params.append('From', fromNumber);
        params.append('Body', message);

        const res = await fetch(twilioUrl, {
          method: 'POST',
          headers: {
            'Authorization': authHeader,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: params.toString()
        });
        const data = await res.json();
        return { success: res.ok, data };
      } catch (err) {
        console.error('❌ Twilio SMS Error:', err.message);
        return { success: false, error: err.message };
      }
    }

    // Default Sandbox / Development console logger
    return {
      success: true,
      provider: 'console_sandbox',
      recipient: formattedPhone,
      message
    };
  },

  // Match Pass Confirmation SMS (Sent when booking is created or approved)
  sendBookingConfirmationSMS: async (phone, booking) => {
    if (!phone) return;
    const opponent = booking.opponent_team_name ? ` vs ${booking.opponent_team_name}` : '';
    const fee = Number(booking.amount || 0).toLocaleString();

    const text = `⚽ PitchPro: Your pitch booking${opponent} is approved for ${booking.booking_date} @ ${booking.start_time} (${booking.duration_hours}h). Pass Code: ${booking.pass_code}. Fee: ₦${fee} (Pay at Gate). Show this code at entrance.`;
    return smsService.sendSMS({ to: phone, message: text });
  },

  // Booking Rejection SMS (Sent when manager rejects with reason)
  sendBookingRejectionSMS: async (phone, booking, reason) => {
    if (!phone) return;
    const text = `❌ PitchPro: Your booking request for ${booking.booking_date} @ ${booking.start_time} was not approved. Reason: "${reason || 'Slot unavailable'}". Contact management or book another available slot.`;
    return smsService.sendSMS({ to: phone, message: text });
  },

  // Gate Check-In & Kickoff SMS (Sent when fee is collected and match starts)
  sendCheckInSMS: async (phone, booking) => {
    if (!phone) return;
    const fee = Number(booking.amount || 0).toLocaleString();
    const text = `✅ PitchPro: Fee of ₦${fee} received at gate! Match is officially LIVE (Ends @ ${booking.end_time}). Enjoy your game!`;
    return smsService.sendSMS({ to: phone, message: text });
  },

  // Password Reset OTP SMS
  sendPasswordResetSMS: async (phone, resetCode) => {
    if (!phone) return;
    const text = `🔐 PitchPro: Your password reset security OTP is ${resetCode}. Valid for 15 minutes. Do not share this code with anyone.`;
    return smsService.sendSMS({ to: phone, message: text });
  }
};

module.exports = smsService;
