const request = require('supertest');
const app = require('../src/app');
const db = require('../src/db');
const userModel = require('../src/models/userModel');
const organizationModel = require('../src/models/organizationModel');
const permissionModel = require('../src/models/permissionModel');
const institutionalService = require('../src/services/institutionalService');

describe('Institutional Service Production Reliability & Fail-Fast Architecture', () => {
  let originalNodeEnv;

  const fixtureUsers = new Map();
  const fixtureMemberships = new Map();

  // Helper to create live user and organization in DB for tests that require foreign key integrity
  async function createLiveOrgContext() {
    const ts = Date.now() + Math.floor(Math.random() * 1000000);
    const signup = await request(app)
      .post('/api/v1/auth/signup')
      .send({ email: `live.admin_${ts}@gmail.com`, password: 'StrongPass!123', name: 'Live Admin' });
    expect(signup.status).toBe(201);
    const user = signup.body.user;
    const token = signup.body.accessToken;
    fixtureUsers.set(user.id, { ...user, isActive: true });

    const createOrg = await request(app)
      .post('/api/v1/organizations')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: `Live University ${ts}`, description: 'Live test organization' });
    expect(createOrg.status).toBe(201);
    const org = createOrg.body.data;
    fixtureMemberships.set(`${org.id}:${user.id}`, {
      organization_id: org.id,
      user_id: user.id,
      role: 'ORGANIZATION_ADMIN',
      status: 'Active'
    });

    return { user, token, org };
  }

  beforeAll(async () => {
    originalNodeEnv = process.env.NODE_ENV;

    // Spies for tenant isolation and RBAC
    jest.spyOn(userModel, 'findById').mockImplementation(async (id) => {
      if (fixtureUsers.has(id)) return fixtureUsers.get(id);
      return null;
    });

    jest.spyOn(organizationModel, 'getMembership').mockImplementation(async (orgId, userId) => {
      const key = `${orgId}:${userId}`;
      if (fixtureMemberships.has(key)) return fixtureMemberships.get(key);
      return null;
    });

    jest.spyOn(permissionModel, 'hasPermission').mockImplementation(async (userId, orgId, permKey) => {
      const key = `${orgId}:${userId}`;
      const membership = fixtureMemberships.get(key);
      if (!membership) return false;
      if (membership.role === 'ORGANIZATION_ADMIN' || membership.role === 'Admin' || membership.role === 'Owner') {
        return true;
      }
      return false;
    });

    // Ensure institutional tables exist before starting tests
    await institutionalService.ensureInstitutionalTablesExist();
  }, 35000);

  afterAll(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  beforeEach(() => {
    // Clear in-memory store before each test to guarantee complete test isolation
    institutionalService.memoryStore.inquiries.length = 0;
    institutionalService.memoryStore.cohorts.length = 0;
    institutionalService.memoryStore.cohortStudents.length = 0;
  });

  describe('1. Environment Policy & Fallback Allowance Determination', () => {
    it('strictly prohibits memory store fallback when NODE_ENV is production', () => {
      process.env.NODE_ENV = 'production';
      expect(institutionalService.isFallbackAllowed()).toBe(false);
    });

    it('permits memory store fallback when NODE_ENV is test for test harness isolation', () => {
      process.env.NODE_ENV = 'test';
      expect(institutionalService.isFallbackAllowed()).toBe(true);
    });

    it('prohibits memory store fallback by default in development mode', () => {
      process.env.NODE_ENV = 'development';
      delete process.env.ALLOW_DEV_MEMORY_FALLBACK;
      expect(institutionalService.isFallbackAllowed()).toBe(false);
    });

    it('permits memory store fallback in development mode only when explicitly enabled', () => {
      process.env.NODE_ENV = 'development';
      process.env.ALLOW_DEV_MEMORY_FALLBACK = 'true';
      expect(institutionalService.isFallbackAllowed()).toBe(true);
      delete process.env.ALLOW_DEV_MEMORY_FALLBACK;
    });
  });

  describe('2. Production Database Write Failures & Fail-Fast Enforcement', () => {
    it('fails fast on database write failure during cohort creation in production', async () => {
      const { token, org } = await createLiveOrgContext();
      process.env.NODE_ENV = 'production';

      const originalQuery = db.query;
      const dbError = new Error('connection terminated unexpectedly [mocked neon failure]');
      dbError.code = '57P01';

      // Mock query to simulate a DB write failure specifically on INSERT INTO cohorts
      jest.spyOn(db, 'query').mockImplementation(async (sql, params) => {
        if (typeof sql === 'string' && sql.includes('INSERT INTO cohorts')) {
          throw dbError;
        }
        return originalQuery.apply(db, [sql, params]);
      });

      try {
        const res = await request(app)
          .post(`/api/v1/institutions/${org.id}/cohorts`)
          .set('Authorization', `Bearer ${token}`)
          .send({
            name: '2026 Fail-Fast Test Cohort',
            department: 'Computer Science',
            target_graduation_year: 2026
          });

        // Must NOT return 201 Created
        expect(res.status).toBe(500);
        expect(res.body.success).toBe(false);
        expect(res.body.error).toBe('Internal server error.');

        // Memory store MUST NOT have received any record
        expect(institutionalService.memoryStore.cohorts.length).toBe(0);
      } finally {
        db.query.mockRestore();
        process.env.NODE_ENV = 'test';
      }
    });

    it('prohibits memory fallback in production for student enrollment write failure', async () => {
      const { user, token, org } = await createLiveOrgContext();

      // First create a real cohort in DB in test mode to guarantee DB presence
      const realCohort = await institutionalService.createCohort(org.id, {
        name: 'Enrollment Test Cohort',
        department: 'Electronics',
        target_graduation_year: 2026
      }, user.id);
      expect(realCohort.id).toBeDefined();

      process.env.NODE_ENV = 'production';

      const dbError = new Error('deadlock detected on cohort_students [mocked neon failure]');
      dbError.code = '40P01';

      const originalQuery = db.query;
      jest.spyOn(db, 'query').mockImplementation(async (sql, params) => {
        if (typeof sql === 'string' && sql.includes('INSERT INTO cohort_students')) {
          throw dbError;
        }
        return originalQuery.apply(db, [sql, params]);
      });

      try {
        const res = await request(app)
          .post(`/api/v1/institutions/${org.id}/cohorts/${realCohort.id}/students`)
          .set('Authorization', `Bearer ${token}`)
          .send({
            userId: user.id,
            rollNumber: 'FAILFAST001'
          });

        expect(res.status).toBe(500);
        expect(res.body.success).toBe(false);
        expect(institutionalService.memoryStore.cohortStudents.length).toBe(0);
      } finally {
        db.query.mockRestore();
        process.env.NODE_ENV = 'test';
      }
    });

    it('prohibits memory fallback in production for pilot inquiry write failure', async () => {
      process.env.NODE_ENV = 'production';

      const dbError = new Error('Disk full on Neon cluster [mocked neon failure]');
      dbError.code = '53100';

      const originalQuery = db.query;
      jest.spyOn(db, 'query').mockImplementation(async (sql, params) => {
        if (typeof sql === 'string' && sql.includes('INSERT INTO institutional_inquiries')) {
          throw dbError;
        }
        return originalQuery.apply(db, [sql, params]);
      });

      try {
        const res = await request(app)
          .post('/api/v1/institutions/inquiry')
          .send({
            contact_name: 'Dr. FailFast Production',
            contact_email: 'failfast@university.edu',
            institution_name: 'FailFast Institute',
            role_title: 'Dean of Engineering',
            cohort_size: '50-100',
            target_role: 'Full-Stack Developer',
            pilot_timeline: 'Immediate'
          });

        expect(res.status).toBe(500);
        expect(res.body.success).toBe(false);
        expect(institutionalService.memoryStore.inquiries.length).toBe(0);
      } finally {
        db.query.mockRestore();
        process.env.NODE_ENV = 'test';
      }
    });
  });

  describe('3. Test-Mode Resilience Fallback Preservation', () => {
    it('preserves memory store fallback when NODE_ENV is test during DB write failure', async () => {
      const { token, org } = await createLiveOrgContext();
      process.env.NODE_ENV = 'test';

      const dbError = new Error('Simulated test DB unreachability');
      const originalQuery = db.query;
      jest.spyOn(db, 'query').mockImplementation(async (sql, params) => {
        if (typeof sql === 'string' && sql.includes('INSERT INTO cohorts')) {
          throw dbError;
        }
        return originalQuery.apply(db, [sql, params]);
      });

      try {
        const res = await request(app)
          .post(`/api/v1/institutions/${org.id}/cohorts`)
          .set('Authorization', `Bearer ${token}`)
          .send({
            name: '2026 Test Mode Fallback Cohort',
            department: 'Civil Engineering',
            target_graduation_year: 2026
          });

        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.cohort).toBeDefined();
        expect(res.body.cohort.name).toBe('2026 Test Mode Fallback Cohort');

        // Confirm recorded in memoryStore under test resilience
        expect(institutionalService.memoryStore.cohorts.length).toBe(1);
        expect(institutionalService.memoryStore.cohorts[0].name).toBe('2026 Test Mode Fallback Cohort');
      } finally {
        db.query.mockRestore();
      }
    });
  });

  describe('4. Successful Database Cohort Creation', () => {
    it('creates cohort directly in database and returns HTTP 201 with DB fields', async () => {
      const { token, org } = await createLiveOrgContext();
      process.env.NODE_ENV = 'production';

      try {
        const res = await request(app)
          .post(`/api/v1/institutions/${org.id}/cohorts`)
          .set('Authorization', `Bearer ${token}`)
          .send({
            name: '2026 Production Verified Cohort',
            department: 'Data Science',
            target_graduation_year: 2026,
            target_role: 'ai_engineer'
          });

        expect(res.status).toBe(201);
        expect(res.body.success).toBe(true);
        expect(res.body.cohort).toBeDefined();
        expect(res.body.cohort.name).toBe('2026 Production Verified Cohort');
        expect(res.body.cohort.organization_id).toBe(org.id);
        expect(res.body.cohort.id).toBeDefined();

        // Memory store must be clean since DB write succeeded
        expect(institutionalService.memoryStore.cohorts.length).toBe(0);
      } finally {
        process.env.NODE_ENV = 'test';
      }
    });
  });

  describe('5. Production Database Read Failures', () => {
    it('fails fast on database read failure during listCohorts in production', async () => {
      const { token, org } = await createLiveOrgContext();
      process.env.NODE_ENV = 'production';

      const readError = new Error('Connection timeout reading cohorts [mocked neon failure]');
      readError.code = '08006';

      const originalQuery = db.query;
      jest.spyOn(db, 'query').mockImplementation(async (sql, params) => {
        if (typeof sql === 'string' && sql.includes('FROM cohorts c')) {
          throw readError;
        }
        return originalQuery.apply(db, [sql, params]);
      });

      try {
        const res = await request(app)
          .get(`/api/v1/institutions/${org.id}/cohorts`)
          .set('Authorization', `Bearer ${token}`);

        expect(res.status).toBe(500);
        expect(res.body.success).toBe(false);
        expect(res.body.error).toBe('Internal server error.');
      } finally {
        db.query.mockRestore();
        process.env.NODE_ENV = 'test';
      }
    });

    it('fails fast on database read failure during getCohortById in production', async () => {
      const { token, org } = await createLiveOrgContext();
      process.env.NODE_ENV = 'production';

      const readError = new Error('Query cancelled by admin [mocked neon failure]');
      readError.code = '57014';

      const originalQuery = db.query;
      jest.spyOn(db, 'query').mockImplementation(async (sql, params) => {
        if (typeof sql === 'string' && sql.includes('WHERE c.id = $1 AND c.organization_id = $2')) {
          throw readError;
        }
        return originalQuery.apply(db, [sql, params]);
      });

      try {
        const fakeCohortId = '00000000-0000-0000-0000-000000000001';
        const res = await request(app)
          .get(`/api/v1/institutions/${org.id}/cohorts/${fakeCohortId}`)
          .set('Authorization', `Bearer ${token}`);

        // Must return 500 server error, NOT 404 (distinguishing DB failure from non-existence)
        expect(res.status).toBe(500);
        expect(res.body.success).toBe(false);
      } finally {
        db.query.mockRestore();
        process.env.NODE_ENV = 'test';
      }
    });
  });

  describe('6. Legitimate Empty Database Results', () => {
    it('distinguishes legitimate empty cohort list from DB failure in production', async () => {
      const { token, org } = await createLiveOrgContext();
      process.env.NODE_ENV = 'production';

      // Populate memory store with an unrelated record to prove it is never consulted
      institutionalService.memoryStore.cohorts.push({
        id: '99999999-9999-9999-9999-999999999999',
        organization_id: org.id,
        name: 'Stale Memory Cohort That Should Never Appear'
      });

      try {
        const res = await request(app)
          .get(`/api/v1/institutions/${org.id}/cohorts`)
          .set('Authorization', `Bearer ${token}`);

        expect(res.status).toBe(200);
        expect(res.body.success).toBe(true);
        expect(Array.isArray(res.body.cohorts)).toBe(true);
        expect(res.body.cohorts.length).toBe(0); // Pure empty array from DB, no stale memory
      } finally {
        process.env.NODE_ENV = 'test';
      }
    });

    it('distinguishes legitimate non-existent cohort ID from DB failure in production (returns 404)', async () => {
      const { token, org } = await createLiveOrgContext();
      process.env.NODE_ENV = 'production';

      const nonExistentId = '11111111-2222-3333-4444-555555555555';

      try {
        const res = await request(app)
          .get(`/api/v1/institutions/${org.id}/cohorts/${nonExistentId}`)
          .set('Authorization', `Bearer ${token}`);

        expect(res.status).toBe(404);
        expect(res.body.success).toBe(false);
        expect(res.body.error).toMatch(/cohort not found in this organization/i);
      } finally {
        process.env.NODE_ENV = 'test';
      }
    });
  });

  describe('7. Institutional RBAC and Tenant Isolation Verification', () => {
    it('blocks unauthenticated access with 401', async () => {
      const { org } = await createLiveOrgContext();
      await request(app)
        .get(`/api/v1/institutions/${org.id}/cohorts`)
        .expect(401);
    });

    it('enforces tenant boundary: non-member user cannot access organization cohorts (403)', async () => {
      const { org } = await createLiveOrgContext();
      const ts = Date.now() + Math.floor(Math.random() * 1000000);
      const outsiderSignup = await request(app)
        .post('/api/v1/auth/signup')
        .send({ email: `outsider_${ts}@gmail.com`, password: 'StrongPass!123', name: 'Outsider' });
      expect(outsiderSignup.status).toBe(201);
      const outsider = outsiderSignup.body.user;
      const outsiderToken = outsiderSignup.body.accessToken;
      fixtureUsers.set(outsider.id, { ...outsider, isActive: true });

      const res = await request(app)
        .get(`/api/v1/institutions/${org.id}/cohorts`)
        .set('Authorization', `Bearer ${outsiderToken}`)
        .expect(403);

      expect(res.body.error).toMatch(/do not have access to this organization/i);
    });
  });
});
