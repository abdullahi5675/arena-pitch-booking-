const Enquiry = require('../models/enquiryModel');
const ActivityLog = require('../models/activityLogModel');

const enquiryController = {
  // Public: Submit an enquiry without logging in
  createEnquiry: async (req, res) => {
    try {
      const name = (req.body.name || '').trim();
      const email = (req.body.email || '').trim();
      const phone = (req.body.phone || '').trim();
      const subject = (req.body.subject || '').trim();
      const message = (req.body.message || '').trim();

      if (!name || !email || !phone || !message) {
        return res.status(400).json({
          success: false,
          message: 'Please provide your name, email, phone number, and question.'
        });
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid email address.'
        });
      }

      if (phone.replace(/\D/g, '').length < 7) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid phone / WhatsApp number.'
        });
      }

      const enquiry = await Enquiry.create({ name, email, phone, subject, message });

      await ActivityLog.log({
        user: { username: name, role: 'guest' },
        action: 'ENQUIRY_SUBMITTED',
        entityType: 'enquiry',
        entityId: enquiry.reference_code,
        details: `${name} (${phone}) asked: ${subject || message.slice(0, 80)}`
      });

      res.status(201).json({
        success: true,
        message: 'Enquiry sent! Save your reference code to check the manager\'s reply.',
        enquiry,
        reference_code: enquiry.reference_code
      });
    } catch (error) {
      console.error('Create enquiry error:', error);
      res.status(500).json({
        success: false,
        message: 'Could not submit enquiry. Please try again.'
      });
    }
  },

  // Public: Check enquiry status by reference code, email, or phone
  lookupEnquiries: async (req, res) => {
    try {
      const q = (req.query.q || '').trim();
      if (!q || q.length < 3) {
        return res.status(400).json({
          success: false,
          message: 'Enter your enquiry code (e.g. ENQ-123456), phone number, or email.'
        });
      }

      const enquiries = await Enquiry.lookup(q);
      res.json({
        success: true,
        enquiries
      });
    } catch (error) {
      console.error('Lookup enquiry error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to look up enquiry status.'
      });
    }
  },

  // Staff: Get all enquiries
  getAllEnquiries: async (req, res) => {
    try {
      const { status } = req.query;
      const enquiries = await Enquiry.getAll(status);
      res.json({
        success: true,
        enquiries
      });
    } catch (error) {
      console.error('Get enquiries error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch enquiries.'
      });
    }
  },

  // Staff: Reply to an enquiry
  replyEnquiry: async (req, res) => {
    try {
      const { id } = req.params;
      const replyText = (req.body.reply || '').trim();
      const status = req.body.status === 'closed' ? 'closed' : 'answered';

      if (!replyText) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a reply message.'
        });
      }

      const existing = await Enquiry.getById(id);
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Enquiry not found.'
        });
      }

      const updated = await Enquiry.reply(id, replyText, req.user?.id || null, status);

      await ActivityLog.log({
        user: req.user,
        action: 'ENQUIRY_REPLIED',
        entityType: 'enquiry',
        entityId: updated.reference_code,
        details: `Replied to ${existing.name} (${existing.phone})`
      });

      res.json({
        success: true,
        message: 'Reply saved. You can now send it directly on WhatsApp!',
        enquiry: updated
      });
    } catch (error) {
      console.error('Reply enquiry error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to save enquiry reply.'
      });
    }
  }
};

module.exports = enquiryController;
