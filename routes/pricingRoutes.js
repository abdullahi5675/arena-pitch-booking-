const express = require('express');
const router = express.Router();
const pricingController = require('../controllers/pricingController');
const authMiddleware = require('../middleware/authMiddleware');

// Public: View allowed activities & hourly rates
router.get('/', pricingController.getAll);

// Protected: Add new allowed activity (Manager/Owner/Admin)
router.post('/', authMiddleware.isAuthenticated, authMiddleware.isStaff, pricingController.createActivity);

// Protected: Update activity details, hourly rate, or active toggle (Manager/Owner/Admin)
router.put('/:category', authMiddleware.isAuthenticated, authMiddleware.isStaff, pricingController.updateRate);

module.exports = router;
