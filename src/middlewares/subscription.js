const ApiError = require('../utils/apiError');
const { pool } = require('../db');

async function requirePremium(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: 'Authentication is required to access this resource.'
    });
  }

  // Check if account has been explicitly deactivated by an admin
  if (req.user.isActive === false) {
    return res.status(403).json({
      success: false,
      error: 'AccountDeactivated',
      message: 'Your account has been deactivated. Please contact support.'
    });
  }

  // Digital Twin Verse is 100% Free Forever for all authenticated users.
  // All authenticated, active accounts have full access without subscription restrictions.
  return next();
}

module.exports = {
  requirePremium
};
