const userAnalyticsService = require('../services/userAnalyticsService');
const ApiError = require('../utils/apiError');

/**
 * Controller for Admin User Intelligence & Management
 * All actions are strictly restricted to role: admin
 */

async function getAnalytics(req, res, next) {
  try {
    const data = await userAnalyticsService.getAnalyticsOverview();
    return res.json({
      success: true,
      analytics: data
    });
  } catch (error) {
    next(error);
  }
}

async function listUsers(req, res, next) {
  try {
    const { limit, offset, search, role, verified, active } = req.query;
    const data = await userAnalyticsService.listUsersForAdmin({
      limit,
      offset,
      search,
      role,
      verified,
      active
    });
    return res.json({
      success: true,
      ...data
    });
  } catch (error) {
    next(error);
  }
}

async function exportUsers(req, res, next) {
  try {
    const format = req.query.format === 'csv' ? 'csv' : 'json';
    const data = await userAnalyticsService.listUsersForAdmin({ limit: 1000, offset: 0 });

    if (format === 'csv') {
      const headers = ['ID', 'Email', 'Name', 'Role', 'Segment', 'IsActive', 'EmailVerified', 'CreatedAt', 'LastLoginAt'];
      const rows = data.users.map(u => [
        `"${u.id}"`,
        `"${u.email}"`,
        `"${(u.name || '').replace(/"/g, '""')}"`,
        `"${u.role}"`,
        `"${u.segment || 'general'}"`,
        u.isActive,
        u.emailVerified,
        `"${u.createdAt}"`,
        `"${u.lastLoginAt || ''}"`
      ].join(','));

      const csvContent = [headers.join(','), ...rows].join('\n');
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="dtv_users_export.csv"');
      return res.send(csvContent);
    }

    return res.json({
      success: true,
      exportDate: new Date().toISOString(),
      count: data.users.length,
      users: data.users
    });
  } catch (error) {
    next(error);
  }
}

async function toggleUserStatus(req, res, next) {
  try {
    const { userId } = req.params;
    const { isActive } = req.body;

    if (typeof isActive !== 'boolean') {
      throw new ApiError(400, 'isActive boolean field is required.');
    }

    const updated = await userAnalyticsService.updateUserActiveStatus(userId, isActive, req.user.id);
    if (!updated) {
      throw new ApiError(404, 'User not found.');
    }

    return res.json({
      success: true,
      message: `User account has been ${isActive ? 'activated' : 'deactivated'}.`,
      user: updated
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAnalytics,
  listUsers,
  exportUsers,
  toggleUserStatus
};
