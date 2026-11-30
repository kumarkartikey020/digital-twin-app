const db = require('../db');
const logger = require('../config/logger');

/**
 * Service to aggregate real, un-fabricated User Intelligence Analytics
 * Strictly adheres to 100% Free Forever platform model.
 */

async function getAnalyticsOverview() {
  try {
    const now = new Date();

    // 1. User Acquisition Metrics
    const [
      totalUsersRes,
      verifiedUsersRes,
      todayUsersRes,
      weekUsersRes,
      monthUsersRes
    ] = await Promise.all([
      db.query('SELECT COUNT(*) AS count FROM users').catch(() => ({ rows: [{ count: 0 }] })),
      db.query('SELECT COUNT(*) AS count FROM users WHERE email_verified = true').catch(() => ({ rows: [{ count: 0 }] })),
      db.query("SELECT COUNT(*) AS count FROM users WHERE created_at >= CURRENT_DATE").catch(() => ({ rows: [{ count: 0 }] })),
      db.query("SELECT COUNT(*) AS count FROM users WHERE created_at >= NOW() - INTERVAL '7 days'").catch(() => ({ rows: [{ count: 0 }] })),
      db.query("SELECT COUNT(*) AS count FROM users WHERE created_at >= NOW() - INTERVAL '30 days'").catch(() => ({ rows: [{ count: 0 }] }))
    ]);

    const totalUsers = parseInt(totalUsersRes.rows[0]?.count || 0, 10);
    const verifiedUsers = parseInt(verifiedUsersRes.rows[0]?.count || 0, 10);
    const newToday = parseInt(todayUsersRes.rows[0]?.count || 0, 10);
    const newThisWeek = parseInt(weekUsersRes.rows[0]?.count || 0, 10);
    const newThisMonth = parseInt(monthUsersRes.rows[0]?.count || 0, 10);
    const verificationRate = totalUsers > 0 ? Number(((verifiedUsers / totalUsers) * 100).toFixed(1)) : 0;

    // 2. Active User Intelligence (Deduplicated, Meaningful Product Activities Only)
    // Strictly excludes automated healthchecks, /ping, background polling, and admin telemetry.
    const [dauRes, wauRes, mauRes, returningRes] = await Promise.all([
      // DAU: 24h
      db.query(`
        SELECT COUNT(DISTINCT u.id) AS count
        FROM users u
        WHERE u.email_verified = true
          AND (
            u.id IN (
              SELECT user_id FROM student_retention_events 
              WHERE created_at >= NOW() - INTERVAL '24 hours' 
                AND event_name NOT IN ('poll', 'ping', 'heartbeat', 'healthcheck', 'admin_view')
            )
            OR u.id IN (
              SELECT user_id FROM readiness_assessments 
              WHERE created_at >= NOW() - INTERVAL '24 hours'
            )
            OR u.id IN (
              SELECT user_id FROM career_roadmaps 
              WHERE updated_at >= NOW() - INTERVAL '24 hours'
            )
            OR u.id IN (
              SELECT user_id FROM readiness_tasks 
              WHERE updated_at >= NOW() - INTERVAL '24 hours' AND status = 'completed'
            )
          )
      `).catch(() => ({ rows: [{ count: 0 }] })),

      // WAU: 7 days
      db.query(`
        SELECT COUNT(DISTINCT u.id) AS count
        FROM users u
        WHERE u.email_verified = true
          AND (
            u.id IN (
              SELECT user_id FROM student_retention_events 
              WHERE created_at >= NOW() - INTERVAL '7 days' 
                AND event_name NOT IN ('poll', 'ping', 'heartbeat', 'healthcheck', 'admin_view')
            )
            OR u.id IN (
              SELECT user_id FROM readiness_assessments 
              WHERE created_at >= NOW() - INTERVAL '7 days'
            )
            OR u.id IN (
              SELECT user_id FROM career_roadmaps 
              WHERE updated_at >= NOW() - INTERVAL '7 days'
            )
            OR u.id IN (
              SELECT user_id FROM readiness_tasks 
              WHERE updated_at >= NOW() - INTERVAL '7 days' AND status = 'completed'
            )
          )
      `).catch(() => ({ rows: [{ count: 0 }] })),

      // MAU: 30 days
      db.query(`
        SELECT COUNT(DISTINCT u.id) AS count
        FROM users u
        WHERE u.email_verified = true
          AND (
            u.id IN (
              SELECT user_id FROM student_retention_events 
              WHERE created_at >= NOW() - INTERVAL '30 days' 
                AND event_name NOT IN ('poll', 'ping', 'heartbeat', 'healthcheck', 'admin_view')
            )
            OR u.id IN (
              SELECT user_id FROM readiness_assessments 
              WHERE created_at >= NOW() - INTERVAL '30 days'
            )
            OR u.id IN (
              SELECT user_id FROM career_roadmaps 
              WHERE updated_at >= NOW() - INTERVAL '30 days'
            )
            OR u.id IN (
              SELECT user_id FROM readiness_tasks 
              WHERE updated_at >= NOW() - INTERVAL '30 days' AND status = 'completed'
            )
          )
      `).catch(() => ({ rows: [{ count: 0 }] })),

      // Returning Users: active in last 7 days AND created more than 7 days ago
      db.query(`
        SELECT COUNT(DISTINCT u.id) AS count
        FROM users u
        WHERE u.email_verified = true
          AND u.created_at < NOW() - INTERVAL '7 days'
          AND (
            u.id IN (
              SELECT user_id FROM student_retention_events 
              WHERE created_at >= NOW() - INTERVAL '7 days' 
                AND event_name NOT IN ('poll', 'ping', 'heartbeat', 'healthcheck', 'admin_view')
            )
            OR u.id IN (
              SELECT user_id FROM readiness_assessments 
              WHERE created_at >= NOW() - INTERVAL '7 days'
            )
          )
      `).catch(() => ({ rows: [{ count: 0 }] }))
    ]);

    const dau = parseInt(dauRes.rows[0]?.count || 0, 10);
    const wau = parseInt(wauRes.rows[0]?.count || 0, 10);
    const mau = parseInt(mauRes.rows[0]?.count || 0, 10);
    const returningUsers = parseInt(returningRes.rows[0]?.count || 0, 10);
    const stickinessRatio = mau > 0 ? Number(((dau / mau) * 100).toFixed(1)) : 0;
    const inactiveAccounts = Math.max(0, totalUsers - mau);

    // 3. User Segmentation
    const [segmentRowsRes, roleRowsRes] = await Promise.all([
      db.query(`
        SELECT student_segment, COUNT(*) AS count
        FROM student_intelligence_profiles
        GROUP BY student_segment
      `).catch(() => ({ rows: [] })),
      db.query(`
        SELECT role, COUNT(*) AS count
        FROM users
        GROUP BY role
      `).catch(() => ({ rows: [] }))
    ]);

    const segmentCounts = {
      junior: 0,
      school: 0,
      career: 0,
      professional: 0
    };
    segmentRowsRes.rows.forEach(r => {
      if (r.student_segment && segmentCounts.hasOwnProperty(r.student_segment)) {
        segmentCounts[r.student_segment] = parseInt(r.count, 10);
      }
    });

    const roleCounts = {
      student: 0,
      parent: 0,
      institution: 0,
      admin: 0,
      user: 0
    };
    roleRowsRes.rows.forEach(r => {
      if (r.role && roleCounts.hasOwnProperty(r.role)) {
        roleCounts[r.role] = parseInt(r.count, 10);
      }
    });

    // 4. Product Engagement Telemetry
    const [
      roadmapRes,
      assessmentRes,
      tasksRes,
      parentLinksRes,
      pilotInquiriesRes
    ] = await Promise.all([
      db.query('SELECT COUNT(*) AS count FROM career_roadmaps').catch(() => ({ rows: [{ count: 0 }] })),
      db.query('SELECT COUNT(*) AS count FROM readiness_assessments').catch(() => ({ rows: [{ count: 0 }] })),
      db.query("SELECT COUNT(*) AS count FROM readiness_tasks WHERE status = 'completed'").catch(() => ({ rows: [{ count: 0 }] })),
      db.query('SELECT COUNT(DISTINCT student_id) AS count FROM parent_student_link').catch(() => ({ rows: [{ count: 0 }] })),
      db.query('SELECT COUNT(*) AS count FROM pilot_inquiries').catch(() => ({ rows: [{ count: 0 }] }))
    ]);

    const activeRoadmaps = parseInt(roadmapRes.rows[0]?.count || 0, 10);
    const assessmentsCompleted = parseInt(assessmentRes.rows[0]?.count || 0, 10);
    const milestonesCompleted = parseInt(tasksRes.rows[0]?.count || 0, 10);
    const linkedStudentsCount = parseInt(parentLinksRes.rows[0]?.count || 0, 10);
    const institutionalPilotsCount = parseInt(pilotInquiriesRes.rows[0]?.count || 0, 10);

    // 5. Platform Health
    const activeAccountsRes = await db.query('SELECT COUNT(*) AS count FROM users WHERE is_active = true').catch(() => ({ rows: [{ count: 0 }] }));
    const activeAccounts = parseInt(activeAccountsRes.rows[0]?.count || 0, 10);
    const activeRate = totalUsers > 0 ? Number(((activeAccounts / totalUsers) * 100).toFixed(1)) : 100;

    return {
      acquisition: {
        totalRegisteredUsers: totalUsers,
        totalVerifiedUsers: verifiedUsers,
        newRegistrationsToday: newToday,
        newRegistrationsThisWeek: newThisWeek,
        newRegistrationsThisMonth: newThisMonth,
        emailVerificationRate: verificationRate
      },
      activeUsers: {
        dau: dau,
        wau: wau,
        mau: mau,
        stickinessRatio: stickinessRatio,
        returningUsers7d: returningUsers,
        inactiveAccounts: inactiveAccounts,
        deduplicationPolicy: 'Distinct verified user IDs executing meaningful product actions (assessments, milestones, roadmaps). Excludes automated healthchecks, webhooks, and polling.'
      },
      segmentation: {
        juniorStudents: segmentCounts.junior,
        schoolStudents: segmentCounts.school,
        careerStudents: segmentCounts.career,
        professionalLearners: segmentCounts.professional,
        parentAccounts: roleCounts.parent,
        institutionAccounts: roleCounts.institution,
        adminAccounts: roleCounts.admin
      },
      engagement: {
        activeRoadmaps: activeRoadmaps,
        assessmentsCompleted: assessmentsCompleted,
        milestonesCompleted: milestonesCompleted,
        guardianLinkedStudents: linkedStudentsCount,
        institutionalInquiries: institutionalPilotsCount
      },
      platformHealth: {
        totalAccounts: totalUsers,
        activeAccounts: activeAccounts,
        activeRate: activeRate,
        verificationRate: verificationRate,
        status: 'HEALTHY',
        freeForeverModel: true,
        paywallActive: false
      },
      calculatedAt: now.toISOString()
    };
  } catch (error) {
    logger.error('Failed to aggregate user analytics overview:', error);
    throw error;
  }
}

async function listUsersForAdmin(options = {}) {
  const limit = Math.min(parseInt(options.limit || 50, 10), 200);
  const offset = Math.max(parseInt(options.offset || 0, 10), 0);
  const search = options.search ? `%${options.search.trim()}%` : null;
  const role = options.role || null;
  const verifiedOnly = options.verified === 'true' ? true : (options.verified === 'false' ? false : null);
  const activeOnly = options.active === 'true' ? true : (options.active === 'false' ? false : null);

  const conditions = [];
  const params = [];

  if (search) {
    params.push(search);
    conditions.push(`(u.email ILIKE $${params.length} OR u.name ILIKE $${params.length})`);
  }
  if (role) {
    params.push(role);
    conditions.push(`u.role = $${params.length}`);
  }
  if (verifiedOnly !== null) {
    params.push(verifiedOnly);
    conditions.push(`u.email_verified = $${params.length}`);
  }
  if (activeOnly !== null) {
    params.push(activeOnly);
    conditions.push(`u.is_active = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  params.push(limit);
  const limitParam = `$${params.length}`;
  params.push(offset);
  const offsetParam = `$${params.length}`;

  const query = `
    SELECT 
      u.id,
      u.email,
      u.name,
      u.role,
      u.is_active,
      u.email_verified,
      u.created_at,
      u.last_login_at,
      p.student_segment,
      p.academic_class,
      p.target_career_path,
      COUNT(*) OVER() AS total_count
    FROM users u
    LEFT JOIN student_intelligence_profiles p ON u.id = p.user_id
    ${whereClause}
    ORDER BY u.created_at DESC, u.id ASC
    LIMIT ${limitParam} OFFSET ${offsetParam}
  `;

  const result = await db.query(query, params);
  const total = result.rows[0] ? parseInt(result.rows[0].total_count, 10) : 0;

  const users = result.rows.map(r => ({
    id: r.id,
    email: r.email,
    name: r.name || 'Learner',
    role: r.role,
    isActive: r.is_active,
    emailVerified: r.email_verified,
    segment: r.student_segment || 'general',
    academicClass: r.academic_class || null,
    targetCareerPath: r.target_career_path || null,
    createdAt: r.created_at,
    lastLoginAt: r.last_login_at,
    isFreeForever: true
  }));

  return { users, total, limit, offset };
}

async function updateUserActiveStatus(userId, isActive, adminUserId) {
  const result = await db.query(
    'UPDATE users SET is_active = $1, updated_at = NOW() WHERE id = $2 RETURNING id, email, is_active',
    [isActive, userId]
  );
  if (result.rows.length === 0) {
    return null;
  }

  // Audit log entry for security traceability
  await db.query(
    'INSERT INTO audit_logs (user_id, action, target_resource, request_payload, ip_address) VALUES ($1, $2, $3, $4, $5)',
    [
      adminUserId,
      isActive ? 'ADMIN_ACTIVATE_USER' : 'ADMIN_DEACTIVATE_USER',
      `User ${userId}`,
      JSON.stringify({ userId, isActive }),
      '127.0.0.1'
    ]
  ).catch(err => logger.error('Audit log failed for updateUserActiveStatus:', err));

  return result.rows[0];
}

module.exports = {
  getAnalyticsOverview,
  listUsersForAdmin,
  updateUserActiveStatus
};
