const express = require('express');
const { authenticate, authorizeAdmin } = require('../middlewares/auth');
const userAnalyticsController = require('../controllers/userAnalyticsController');

const router = express.Router();

// Strict RBAC: All endpoints require authentication and admin role
router.use(authenticate);
router.use(authorizeAdmin);

// Analytics Overview
router.get('/', userAnalyticsController.getAnalytics);

// User Management & Intelligence
router.get('/users', userAnalyticsController.listUsers);
router.get('/export', userAnalyticsController.exportUsers);
router.patch('/users/:userId/status', userAnalyticsController.toggleUserStatus);

module.exports = router;
