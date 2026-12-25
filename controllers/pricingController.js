const Pricing = require('../models/pricingModel');
const ActivityLog = require('../models/activityLogModel');

const pricingController = {
  // Public: Get active allowed activities & prices (?includeInactive=true for staff)
  getAll: async (req, res) => {
    try {
      const includeInactive = req.query.includeInactive === 'true';
      const prices = await Pricing.getAll(includeInactive);
      res.json({
        success: true,
        data: prices
      });
    } catch (error) {
      console.error('Error fetching pricing:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch activities and pricing'
      });
    }
  },

  // Staff: Add a new allowed activity & hourly rate
  createActivity: async (req, res) => {
    try {
      const { category, name, hourly_rate, description = '', is_active = true } = req.body;

      if (!name || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: 'Activity name is required.'
        });
      }

      if (!hourly_rate || isNaN(hourly_rate) || parseFloat(hourly_rate) <= 0) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid positive hourly rate.'
        });
      }

      const created = await Pricing.create(
        { category, name, hourly_rate, description, is_active },
        req.user?.id || null
      );

      await ActivityLog.log({
        user: req.user,
        action: 'ACTIVITY_CREATED',
        entityType: 'pricing',
        entityId: created.category,
        details: `Added activity "${created.name}" at ₦${Number(created.hourly_rate).toLocaleString()}/hr`
      });

      res.status(201).json({
        success: true,
        message: `Activity "${created.name}" added at ₦${Number(created.hourly_rate).toLocaleString()}/hr`,
        data: created
      });
    } catch (error) {
      if (error.code === '23505') {
        return res.status(409).json({
          success: false,
          message: 'An activity with that name/code already exists.'
        });
      }
      console.error('Error creating activity:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to create activity'
      });
    }
  },

  // Staff: Update hourly rate, name, description, or active status
  updateRate: async (req, res) => {
    try {
      const { category } = req.params;
      const { name, hourly_rate, description, is_active } = req.body;

      if (hourly_rate !== undefined && hourly_rate !== '' && (isNaN(hourly_rate) || parseFloat(hourly_rate) <= 0)) {
        return res.status(400).json({
          success: false,
          message: 'Please provide a valid positive hourly rate amount'
        });
      }

      const updated = await Pricing.update(
        category,
        { name, hourly_rate, description, is_active },
        req.user?.id || null
      );

      if (!updated) {
        return res.status(404).json({
          success: false,
          message: 'Activity / pricing category not found'
        });
      }

      await ActivityLog.log({
        user: req.user,
        action: 'ACTIVITY_UPDATED',
        entityType: 'pricing',
        entityId: updated.category,
        details: `Updated "${updated.name}": ₦${Number(updated.hourly_rate).toLocaleString()}/hr (${updated.is_active ? 'Allowed' : 'Disabled'})`
      });

      res.json({
        success: true,
        message: `"${updated.name}" updated — ₦${Number(updated.hourly_rate).toLocaleString()}/hr (${updated.is_active ? 'Active' : 'Hidden'})`,
        data: updated
      });
    } catch (error) {
      console.error('Error updating pricing:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update activity/pricing'
      });
    }
  }
};

module.exports = pricingController;
