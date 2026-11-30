const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const db = require('../src/db');
const env = require('../src/config/env');
const userModel = require('../src/models/userModel');
const userAnalyticsService = require('../src/services/userAnalyticsService');

describe('Digital Twin Verse — 100% Free Forever & User Analytics Suite', () => {
  const adminUser = {
    id: 'f1111111-1111-4111-a111-111111111111',
    email: 'admin.dtv@gmail.com',
    role: 'admin',
    name: 'DTV Administrator',
    isActive: true,
    emailVerified: true
  };

  const freeStudent = {
    id: 'f2222222-2222-4222-a222-222222222222',
    email: 'free.student@gmail.com',
    role: 'student',
    name: 'Free Learner',
    isActive: true,
    emailVerified: true,
    subscriptionExpiresAt: null,
    trialExpiresAt: null
  };

  const expiredSubStudent = {
    id: 'f3333333-3333-4333-a333-333333333333',
    email: 'expired.sub@yahoo.com',
    role: 'student',
    name: 'Legacy Expired User',
    isActive: true,
    emailVerified: true,
    // Expired in 2024
    subscriptionExpiresAt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString(),
    trialExpiresAt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString()
  };

  const otherStudent = {
    id: 'f4444444-4444-4444-a444-444444444444',
    email: 'other.student@outlook.com',
    role: 'student',
    name: 'Peer Student',
    isActive: true,
    emailVerified: true
  };

  function signToken(user) {
    return jwt.sign(
      { sub: user.id, role: user.role },
      env.JWT_ACCESS_SECRET,
      { expiresIn: '1h', algorithm: 'HS256' }
    );
  }

  let adminToken;
  let freeStudentToken;
  let expiredStudentToken;
  let otherStudentToken;

  beforeAll(() => {
    adminToken = signToken(adminUser);
    freeStudentToken = signToken(freeStudent);
    expiredStudentToken = signToken(expiredSubStudent);
    otherStudentToken = signToken(otherStudent);

    jest.spyOn(userModel, 'findById').mockImplementation(async (id) => {
      const all = [adminUser, freeStudent, expiredSubStudent, otherStudent];
      return all.find(u => u.id === id) || null;
    });
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  describe('1. Free Forever Entitlement & Zero Paywall Verification', () => {
    it('grants full access to student profile without subscription or payment', async () => {
      const res = await request(app)
        .get('/api/v1/readiness/profile')
        .set('Authorization', `Bearer ${freeStudentToken}`);

      // Should succeed (200) or return valid profile without 403 SubscriptionExpired
      expect(res.status).not.toBe(403);
      if (res.body.error) {
        expect(res.body.error).not.toBe('SubscriptionExpired');
      }
    });

    it('ensures user with historically expired subscription still has 100% free access', async () => {
      const res = await request(app)
        .get('/api/v1/readiness/profile')
        .set('Authorization', `Bearer ${expiredStudentToken}`);

      // Expired subscription must never lock access
      expect(res.status).not.toBe(403);
      if (res.body.error) {
        expect(res.body.error).not.toBe('SubscriptionExpired');
      }
    });

    it('returns freeAccess notice and prevents new paid orders on /api/v1/payments/create', async () => {
      const res = await request(app)
        .post('/api/v1/payments/create')
        .set('Authorization', `Bearer ${freeStudentToken}`)
        .send({ plan: '1m' });

      expect(res.status).toBe(200);
      expect(res.body.freeAccess).toBe(true);
      expect(res.body.message).toContain('100% free');
    });

    it('rejects unauthenticated requests to protected endpoints with 401', async () => {
      const res = await request(app)
        .get('/api/v1/readiness/profile');

      expect(res.status).toBe(401);
    });
  });

  describe('2. Mandatory Login & Permitted .com Email Domain Preservation', () => {
    it('accepts legitimate permitted .com email registrations (gmail.com)', async () => {
      const email = `free.learner.${Date.now()}@gmail.com`;
      const res = await request(app)
        .post('/api/v1/auth/signup')
        .send({
          email: email,
          password: 'SecurePassword!123',
          name: 'Free Learner'
        });

      expect(res.status).toBe(201);
      expect(res.body.user).toBeDefined();
      expect(res.body.user.isPremium).toBe(true);
    });

    it('rejects non-permitted email domains (.org, .net, custom domains)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/signup')
        .send({
          email: 'user@university.edu',
          password: 'SecurePassword!123',
          name: 'Student Edu'
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Only Gmail, Yahoo, and Outlook');
    });

    it('rejects non-.com domains (.co.uk, .io)', async () => {
      const res = await request(app)
        .post('/api/v1/auth/signup')
        .send({
          email: 'user@outlook.co.uk',
          password: 'SecurePassword!123',
          name: 'UK Student'
        });

      expect(res.status).toBe(400);
      expect(res.body.message).toContain('Only Gmail, Yahoo, and Outlook');
    });

    it('rejects invalid email syntax', async () => {
      const res = await request(app)
        .post('/api/v1/auth/signup')
        .send({
          email: 'invalid-email-syntax',
          password: 'SecurePassword!123',
          name: 'Invalid'
        });

      expect(res.status).toBe(400);
    });
  });

  describe('3. Privacy & Role-Based Access Control (RBAC)', () => {
    it('blocks regular students from accessing admin user intelligence analytics with 403', async () => {
      const res = await request(app)
        .get('/api/v1/admin/analytics')
        .set('Authorization', `Bearer ${freeStudentToken}`);

      expect(res.status).toBe(403);
    });

    it('blocks regular students from accessing other students private data with 403', async () => {
      const res = await request(app)
        .get(`/api/v1/data/students/${otherStudent.id}`)
        .set('Authorization', `Bearer ${freeStudentToken}`);

      expect(res.status).toBe(403);
    });

    it('allows authorized administrators to access user intelligence analytics', async () => {
      const res = await request(app)
        .get('/api/v1/admin/analytics')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.analytics).toBeDefined();
      expect(res.body.analytics.activeUsers).toBeDefined();
      expect(res.body.analytics.acquisition).toBeDefined();
      expect(res.body.analytics.segmentation).toBeDefined();
      expect(res.body.analytics.platformHealth.freeForeverModel).toBe(true);
    });

    it('allows administrators to view paginated user list and export data', async () => {
      const res = await request(app)
        .get('/api/v1/admin/analytics/users?limit=10')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.users)).toBe(true);
    });
  });

  describe('4. Active User Metrics & Deduplication Logic', () => {
    it('correctly calculates overview metrics with deduplication policy', async () => {
      const overview = await userAnalyticsService.getAnalyticsOverview();

      expect(overview).toBeDefined();
      expect(typeof overview.activeUsers.dau).toBe('number');
      expect(typeof overview.activeUsers.wau).toBe('number');
      expect(typeof overview.activeUsers.mau).toBe('number');
      expect(typeof overview.activeUsers.stickinessRatio).toBe('number');
      expect(overview.activeUsers.deduplicationPolicy).toContain('Distinct verified user IDs');
      expect(overview.platformHealth.freeForeverModel).toBe(true);
    });
  });
});
