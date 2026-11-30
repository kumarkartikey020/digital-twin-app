const express = require('express');
const authRoutes = require('./authRoutes');
const userRoutes = require('./userRoutes');
const healthRoutes = require('./healthRoutes');
const fileRoutes = require('./fileRoutes');
const aiRoutes = require('./aiRoutes');
const dataRoutes = require('./dataRoutes');
const { authenticate } = require('../middlewares/auth');
const { requirePremium } = require('../middlewares/subscription');
const dataController = require('../controllers/dataController');

const router = express.Router();

const env = require('../config/env');

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/files', fileRoutes);
router.use('/health', healthRoutes);
router.use('/payments', require('./paymentRoutes'));
router.use('/payment', require('./paymentRoutes'));
router.use('/data', dataRoutes);
router.use('/wheel', require('./wheelRoutes'));
router.post('/track', authenticate, requirePremium, dataController.trackAction);
router.use('/genesis', require('./genesisRoutes'));
router.use('/admin/subscriptions', require('./adminSubscriptionRoutes'));
router.use('/admin/analytics', require('./adminAnalyticsRoutes'));
router.use('/team', require('./teamRoutes'));
router.use('/analyzer', require('./analyzerRoutes'));
router.use('/organizations', require('./organizationRoutes'));
router.use('/capacity-connect', require('./capacityConnectRoutes'));
router.use('/institutions', require('./institutionalRoutes'));
router.use('/readiness', require('./careerReadinessRoutes'));
router.use('/student', require('./studentRoutes'));
router.use('/portfolio', require('./portfolioRoutes'));
router.use('/', aiRoutes);

router.get('/config', (req, res) => {
    res.json({
        GOOGLE_ANALYTICS_ID: process.env.GOOGLE_ANALYTICS_ID || ''
    });
});

module.exports = router;
