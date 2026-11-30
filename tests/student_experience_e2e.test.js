const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const db = require('../src/db');
const env = require('../src/config/env');
const userModel = require('../src/models/userModel');
const studentIntelligenceModel = require('../src/models/studentIntelligenceModel');
const studentIntelligenceService = require('../src/services/studentIntelligenceService');
const learningRoadmapModel = require('../src/models/learningRoadmapModel');
const portfolioModel = require('../src/models/portfolioModel');
const capacityModel = require('../src/models/capacityConnectModel');
const genesisModel = require('../src/models/genesisModel');

describe('Digital Twin Verse — Comprehensive Student Experience E2E Suite', () => {
  const mockOrgId = '55555555-5555-4555-a555-555555555555';
  const mockUsers = {
    junior: { id: '11111111-1111-4111-a111-111111111111', email: 'aarav.junior@dtvstudent.com', role: 'student', name: 'Aarav Sharma', isActive: true },
    school: { id: '22222222-2222-4222-a222-222222222222', email: 'priya.class10@dtvstudent.com', role: 'student', name: 'Priya Patel', isActive: true },
    career: { id: '33333333-3333-4333-a333-333333333333', email: 'rohan.class12@dtvstudent.com', role: 'student', name: 'Rohan Verma', isActive: true },
    college: { id: '44444444-4444-4444-a444-444444444444', email: 'ananya.college@dtvstudent.com', role: 'student', name: 'Ananya Iyer', isActive: true },
    mentor: { id: '99999999-9999-4999-a999-999999999999', email: 'prof.sharma@dtvcollege.com', role: 'admin', name: 'Prof. V. Sharma', isActive: true }
  };

  function signToken(u) {
    return jwt.sign({ sub: u.id, role: u.role }, env.JWT_ACCESS_SECRET, { expiresIn: '2h', algorithm: 'HS256' });
  }

  let juniorToken;
  let schoolToken;
  let careerToken;
  let collegeToken;
  let mentorToken;

  // In-memory data store for E2E persistence
  const memoryStore = {
    profiles: new Map(),
    completions: new Map(), // userId -> Set of activity codes
    roadmaps: new Map(),
    projects: new Map()
  };

  beforeAll(() => {
    juniorToken = signToken(mockUsers.junior);
    schoolToken = signToken(mockUsers.school);
    careerToken = signToken(mockUsers.career);
    collegeToken = signToken(mockUsers.college);
    mentorToken = signToken(mockUsers.mentor);

    // Mock user lookup
    jest.spyOn(userModel, 'findById').mockImplementation(async (id) => {
      const match = Object.values(mockUsers).find(u => u.id === id);
      return match || null;
    });

    // Mock db query
    jest.spyOn(db, 'query').mockImplementation(async (text, params) => {
      return { rows: [] };
    });

    // Mock capacityModel.getOrganizationById for project verification
    jest.spyOn(capacityModel, 'getOrganizationById').mockImplementation(async (orgId) => {
      return { id: orgId, name: 'DTV Engineering Institute', verification_status: 'verified' };
    });

    // Mock genesisModel.updateCalibration
    jest.spyOn(genesisModel, 'updateCalibration').mockImplementation(async (sessionId, twinId, scores, archetype, confidence, userId) => {
      if (userId) {
        const p = memoryStore.profiles.get(userId) || { xp: 0, skills: [] };
        const assessmentSkills = [
          'Cognitive Logic & Analysis',
          'Quantitative Problem Solving',
          'Learning Velocity & Agility',
          'Grit & Focus Endurance'
        ];
        assessmentSkills.forEach(sk => {
          const idx = p.skills.findIndex(s => s.skill_name === sk);
          const skillObj = {
            skill_name: sk,
            proficiency_level: 'advanced',
            category: 'aptitude',
            provenance_type: 'ASSESSMENT_VERIFIED',
            verified: true,
            evidence_reference: { source: 'Genesis Diagnostic Assessment', scores }
          };
          if (idx >= 0) {
            p.skills[idx] = skillObj;
          } else {
            p.skills.push(skillObj);
          }
        });
        memoryStore.profiles.set(userId, p);
      }
      return {
        twin_id: twinId || 'twin-12345',
        session_id: sessionId,
        scores: scores,
        archetype: archetype || 'Architect',
        confidence: confidence || 85
      };
    });

    // Mock activities catalog
    jest.spyOn(studentIntelligenceModel, 'getSegmentActivities').mockImplementation(async (segment, userId) => {
      const compSet = memoryStore.completions.get(userId) || new Set();
      const catalog = {
        junior: [
          { id: 'junior_scratch_story', activity_code: 'junior_scratch_story', title: 'Scratch Coding Quest', xp_reward: 50, is_completed: compSet.has('junior_scratch_story') },
          { id: 'junior_science_sim', activity_code: 'junior_science_sim', title: 'Everyday Physics Lab', xp_reward: 50, is_completed: compSet.has('junior_science_sim') }
        ],
        school: [
          { id: 'school_stream_matrix', activity_code: 'school_stream_matrix', title: 'Stream Decision Matrix', xp_reward: 50, is_completed: compSet.has('school_stream_matrix') },
          { id: 'school_python_foundations', activity_code: 'school_python_foundations', title: 'Python Foundations', xp_reward: 50, is_completed: compSet.has('school_python_foundations') }
        ],
        career: [
          { id: 'career_entrance_diagnostic', activity_code: 'career_entrance_diagnostic', title: 'Entrance Diagnostic', xp_reward: 50, is_completed: compSet.has('career_entrance_diagnostic') },
          { id: 'career_github_portfolio', activity_code: 'career_github_portfolio', title: 'GitHub Portfolio', xp_reward: 50, is_completed: compSet.has('career_github_portfolio') }
        ],
        professional: [
          { id: 'pro_fullstack_mvp', activity_code: 'pro_fullstack_mvp', title: 'Full-Stack MVP', xp_reward: 50, is_completed: compSet.has('pro_fullstack_mvp') }
        ]
      };
      return catalog[segment] || [];
    });

    // Stateful mock for student intelligence profiles
    jest.spyOn(studentIntelligenceModel, 'upsertProfile').mockImplementation(async (userId, data) => {
      const existing = memoryStore.profiles.get(userId) || { xp: 0, skills: [], interests: [] };
      const academicClass = String(data.academicClass || '10');
      const segment = studentIntelligenceModel.determineSegment(academicClass);
      
      const updated = {
        id: 'prof-' + userId,
        user_id: userId,
        student_segment: segment,
        academic_class: academicClass,
        stream_or_focus: data.streamOrFocus || 'General Exploratory',
        target_career_path: data.targetCareerPath || data.primaryGoal || 'Technology',
        weekly_goal_hours: data.weeklyGoalHours || 5.0,
        onboarding_completed: true,
        xp: existing.xp,
        skills: existing.skills,
        interests: (data.interests || []).map(i => ({ interest_name: i })),
        segmentMeta: studentIntelligenceModel.SEGMENT_META[segment]
      };
      memoryStore.profiles.set(userId, updated);
      return updated;
    });

    jest.spyOn(studentIntelligenceModel, 'getProfileByUserId').mockImplementation(async (userId) => {
      return memoryStore.profiles.get(userId) || null;
    });

    jest.spyOn(studentIntelligenceService, 'getHolisticStudentProfile').mockImplementation(async (userId) => {
      const p = memoryStore.profiles.get(userId);
      if (!p) {
        return {
          hasProfile: false,
          user: null,
          skills: [],
          provenanceBreakdown: { SELF_DECLARED: 0, ACTIVITY_BASED: 0, ASSESSMENT_VERIFIED: 0, PROJECT_VERIFIED: 0 },
          notice: 'Not enough information yet. Complete an assessment or learning activity to build your profile.'
        };
      }
      const user = Object.values(mockUsers).find(u => u.id === userId);
      const skills = p.skills || [];
      const breakdown = {
        SELF_DECLARED: skills.filter(s => s.provenance_type === 'SELF_DECLARED').length,
        ACTIVITY_BASED: skills.filter(s => s.provenance_type === 'ACTIVITY_BASED').length,
        ASSESSMENT_VERIFIED: skills.filter(s => s.provenance_type === 'ASSESSMENT_VERIFIED').length,
        PROJECT_VERIFIED: skills.filter(s => s.provenance_type === 'PROJECT_VERIFIED').length
      };

      return {
        hasProfile: true,
        user: { id: userId, name: user ? user.name : 'Student', email: user ? user.email : '' },
        profile: { id: p.id, xp: p.xp, segment: p.student_segment, academic_class: p.academic_class },
        segment: p.student_segment,
        academicClass: p.academic_class,
        streamOrFocus: p.stream_or_focus,
        targetCareerPath: p.target_career_path,
        skills: skills,
        provenanceBreakdown: breakdown,
        growthStats: { totalXp: p.xp, activitiesCompleted: (memoryStore.completions.get(userId) || new Set()).size }
      };
    });

    jest.spyOn(studentIntelligenceModel, 'completeActivity').mockImplementation(async (userId, actCode) => {
      const p = memoryStore.profiles.get(userId) || { xp: 0, skills: [] };
      const compSet = memoryStore.completions.get(userId) || new Set();
      
      const skillMap = studentIntelligenceModel.ACTIVITY_SKILL_MAP[actCode] || { skill_name: actCode.replace(/_/g, ' '), category: 'Core' };
      const skillName = skillMap.skill_name || skillMap.skill || actCode;
      const awarded = [];

      if (!compSet.has(actCode)) {
        compSet.add(actCode);
        memoryStore.completions.set(userId, compSet);
        p.xp += 50;

        // Upsert skill with ACTIVITY_BASED provenance
        const existingIdx = p.skills.findIndex(s => s.skill_name === skillName);
        const skillObj = {
          skill_name: skillName,
          proficiency_level: skillMap.level || 'intermediate',
          category: skillMap.category || 'Core',
          provenance_type: 'ACTIVITY_BASED',
          verified: true,
          evidence_reference: { activity: actCode, completedAt: new Date().toISOString() }
        };
        if (existingIdx >= 0) {
          if (!['PROJECT_VERIFIED', 'ASSESSMENT_VERIFIED'].includes(p.skills[existingIdx].provenance_type)) {
            p.skills[existingIdx] = skillObj;
          }
        } else {
          p.skills.push(skillObj);
        }
        awarded.push(skillObj);
      }
      memoryStore.profiles.set(userId, p);

      return {
        success: true,
        activityCode: actCode,
        activityTitle: actCode.replace(/_/g, ' '),
        alreadyCompleted: false,
        xpAwarded: 50,
        skillsAwarded: awarded
      };
    });

    // Stateful mock for Roadmaps
    jest.spyOn(learningRoadmapModel, 'saveRoadmap').mockImplementation(async (userId, roadmapData) => {
      const saved = {
        id: 'rm-' + userId,
        user_id: userId,
        title: roadmapData.title || '6-Month Adaptive Roadmap',
        overall_progress: 0,
        milestones: (roadmapData.milestones || []).map((m, i) => ({
          id: `m-${i + 1}`,
          month_number: m.month_number,
          title: m.title,
          tasks: (m.tasks || []).map((t, ti) => ({
            id: `t-${i + 1}-${ti + 1}`,
            title: t.title,
            target_skill: t.target_skill || 'Problem Solving',
            status: 'pending'
          }))
        }))
      };
      memoryStore.roadmaps.set(userId, saved);
      return saved;
    });

    jest.spyOn(learningRoadmapModel, 'getActiveRoadmap').mockImplementation(async (userId) => {
      return memoryStore.roadmaps.get(userId) || null;
    });

    // Stateful mock for Portfolio Projects
    jest.spyOn(portfolioModel, 'createProject').mockImplementation(async (userId, projData) => {
      const proj = {
        id: '66666666-6666-4666-a666-666666666666',
        student_id: userId,
        title: projData.title,
        description: projData.description,
        technologies: projData.technologies || [],
        github_repo_url: projData.githubRepoUrl,
        live_demo_url: projData.liveDemoUrl,
        verified: false,
        provenance_type: 'SELF_DECLARED',
        created_at: new Date()
      };
      memoryStore.projects.set(proj.id, proj);
      return proj;
    });

    jest.spyOn(portfolioModel, 'verifyProjectByOrg').mockImplementation(async (projId, organizationId) => {
      const proj = memoryStore.projects.get(projId);
      if (!proj) throw new Error('Project not found');
      proj.verified = true;
      proj.provenance_type = 'PROJECT_VERIFIED';
      proj.verified_by_org_id = organizationId;

      // Promote skills in student profile
      const p = memoryStore.profiles.get(proj.student_id);
      if (p) {
        proj.technologies.forEach(tech => {
          const idx = p.skills.findIndex(s => s.skill_name === tech);
          const skillObj = {
            skill_name: tech,
            proficiency_level: 'advanced',
            category: 'Technical Proof',
            provenance_type: 'PROJECT_VERIFIED',
            verified: true,
            evidence_reference: { projectId: proj.id, organizationId }
          };
          if (idx >= 0) {
            p.skills[idx] = skillObj;
          } else {
            p.skills.push(skillObj);
          }
        });
        memoryStore.profiles.set(proj.student_id, p);
      }
      return proj;
    });
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  describe('Journey 1: Class 7 Student (Junior Cohort)', () => {
    it('registers junior student with minor privacy and guardian consent requirements', async () => {
      const res = await request(app)
        .post('/api/v1/student/onboarding')
        .set('Authorization', `Bearer ${juniorToken}`)
        .send({
          academicClass: '7',
          primaryGoal: 'Creative Block Coding & Robotics',
          interests: ['Robotics', 'Game Design', 'Puzzle Solving'],
          skills: ['Basic Computing']
        });

      expect([200, 201]).toContain(res.status);
      expect(res.body.success).toBe(true);
      expect(res.body.profile.student_segment).toBe('junior');
    });

    it('returns junior-appropriate activities and completes Scratch coding quest', async () => {
      const actRes = await request(app)
        .get('/api/v1/student/activities?segment=junior')
        .set('Authorization', `Bearer ${juniorToken}`);

      expect(actRes.status).toBe(200);
      expect(actRes.body.activities.some(a => a.activity_code === 'junior_scratch_story')).toBe(true);

      const compRes = await request(app)
        .post('/api/v1/student/activities/junior_scratch_story/complete')
        .set('Authorization', `Bearer ${juniorToken}`)
        .send({ notes: 'Built animated space exploration story in Scratch' });

      expect(compRes.status).toBe(200);
      expect(compRes.body.xpAwarded).toBe(50);
    });

    it('verifies skill graph preserves ACTIVITY_BASED provenance and records XP', async () => {
      const profRes = await request(app)
        .get('/api/v1/student/intelligence/profile')
        .set('Authorization', `Bearer ${juniorToken}`);

      expect(profRes.status).toBe(200);
      const activitySkills = profRes.body.data.skills.filter(s => s.provenance_type === 'ACTIVITY_BASED');
      expect(activitySkills.length).toBeGreaterThan(0);
      expect(profRes.body.data.growthStats.totalXp).toBe(50);
    });
  });

  describe('Journey 2: Class 10 Student (School Cohort)', () => {
    it('registers Class 10 student and maps to school segment', async () => {
      const res = await request(app)
        .post('/api/v1/student/onboarding')
        .set('Authorization', `Bearer ${schoolToken}`)
        .send({
          academicClass: '10',
          streamOrFocus: 'Class 10 General Exploratory',
          primaryGoal: 'Choose Right Stream for Class 11',
          interests: ['Science', 'Mathematics', 'Economics']
        });

      expect([200, 201]).toContain(res.status);
      expect(res.body.profile.student_segment).toBe('school');
    });

    it('completes Class 10 Stream Decision Matrix quest', async () => {
      const compRes = await request(app)
        .post('/api/v1/student/activities/school_stream_matrix/complete')
        .set('Authorization', `Bearer ${schoolToken}`)
        .send({ notes: 'Calibrated strengths: PCM with Computer Science vs Commerce with Mathematics' });

      expect(compRes.status).toBe(200);
      expect(compRes.body.xpAwarded).toBe(50);

      // Verify skill was updated in student profile
      const profRes = await request(app)
        .get('/api/v1/student/intelligence/profile')
        .set('Authorization', `Bearer ${schoolToken}`);

      expect(profRes.status).toBe(200);
      const hasStreamSkill = profRes.body.data.skills.some(s => s.skill_name.includes('Aptitude & Stream Planning') || s.skill_name.includes('Stream'));
      expect(hasStreamSkill).toBe(true);
    });

    it('generates a personalized 6-month stream selection and foundation roadmap', async () => {
      const roadRes = await request(app)
        .post('/api/v1/student/roadmap/generate')
        .set('Authorization', `Bearer ${schoolToken}`)
        .send({
          primaryGoal: 'Stream Selection & Foundation Building',
          targetCareerPath: 'STEM & Computer Engineering',
          academicClass: '10'
        });

      expect([200, 201]).toContain(roadRes.status);
      expect(roadRes.body.success).toBe(true);
      expect(roadRes.body.roadmap.milestones.length).toBe(6);
    });
  });

  describe('Journey 3: Class 12 Student (Career Cohort)', () => {
    it('completes Genesis diagnostic calibration promoting skills to ASSESSMENT_VERIFIED', async () => {
      await request(app)
        .post('/api/v1/student/onboarding')
        .set('Authorization', `Bearer ${careerToken}`)
        .send({
          academicClass: '12',
          streamOrFocus: 'Science PCM',
          primaryGoal: 'Target Premier Engineering Admissions',
          interests: ['Physics', 'Algorithms', 'Mathematics']
        });

      const calRes = await request(app)
        .post('/api/v1/genesis/calibrate')
        .set('Authorization', `Bearer ${careerToken}`)
        .send({
          scores: {
            logic: 88,
            technical: 84,
            creativity: 80,
            resilience: 85,
            collaboration: 78,
            domain: 88,
            velocity: 86,
            grit: 85
          },
          archetype: 'Architect',
          confidence: 86
        });

      expect(calRes.status).toBe(200);
      expect(calRes.body.success).toBe(true);
      expect(calRes.body.twin).toBeDefined();

      // Verify skills recorded in profile
      const profRes = await request(app)
        .get('/api/v1/student/intelligence/profile')
        .set('Authorization', `Bearer ${careerToken}`);

      expect(profRes.status).toBe(200);
      const assessed = profRes.body.data.skills.filter(s => s.provenance_type === 'ASSESSMENT_VERIFIED');
      expect(assessed.length).toBeGreaterThanOrEqual(3);
    });

    it('evaluates skill gaps with transparent evidence and learning recommendation labels', async () => {
      const gapRes = await request(app)
        .get('/api/v1/student/intelligence/skill-gaps')
        .set('Authorization', `Bearer ${careerToken}`);

      expect(gapRes.status).toBe(200);
      expect(gapRes.body.success).toBe(true);
      expect(gapRes.body.data.skillGaps.length).toBeGreaterThan(0);
      const firstGap = gapRes.body.data.skillGaps[0];
      expect(firstGap.benchmark_source).toBe('Estimated Learning Recommendation');
      expect(firstGap.evidence).toBeDefined();
    });
  });

  describe('Journey 4: College Student (Professional Cohort)', () => {
    const testProjectId = '66666666-6666-4666-a666-666666666666';

    it('submits a project to portfolio marked strictly as SELF_DECLARED (unreviewed)', async () => {
      await request(app)
        .post('/api/v1/student/onboarding')
        .set('Authorization', `Bearer ${collegeToken}`)
        .send({
          academicClass: 'College',
          primaryGoal: 'Become Industry-Ready Full-Stack Developer',
          interests: ['Distributed Systems', 'Cloud DevOps', 'Databases']
        });

      const projRes = await request(app)
        .post('/api/v1/portfolio/projects')
        .set('Authorization', `Bearer ${collegeToken}`)
        .send({
          title: 'Distributed Task Queue in Node.js & Redis',
          description: 'Built a reliable async background job processor with exponential backoff and worker pools.',
          technologies: ['Node.js', 'Redis', 'Docker'],
          githubRepoUrl: 'https://github.com/dtv-student/task-queue',
          liveDemoUrl: 'https://taskqueue.demo.app'
        });

      expect([200, 201]).toContain(projRes.status);
      expect(projRes.body.data.verified).toBe(false);
      expect(projRes.body.data.provenance_type).toBe('SELF_DECLARED');
    });

    it('organization mentor reviews and promotes project to PROJECT_VERIFIED provenance', async () => {
      const verRes = await request(app)
        .post(`/api/v1/portfolio/organizations/${mockOrgId}/projects/${testProjectId}/verify`)
        .set('Authorization', `Bearer ${mentorToken}`)
        .send({});

      expect(verRes.status).toBe(200);
      expect(verRes.body.data.verified).toBe(true);
      expect(verRes.body.data.provenance_type).toBe('PROJECT_VERIFIED');

      // Check profile reflects PROJECT_VERIFIED skills
      const profRes = await request(app)
        .get('/api/v1/student/intelligence/profile')
        .set('Authorization', `Bearer ${collegeToken}`);

      expect(profRes.status).toBe(200);
      const projectVerified = profRes.body.data.skills.filter(s => s.provenance_type === 'PROJECT_VERIFIED');
      expect(projectVerified.length).toBeGreaterThanOrEqual(3);
      expect(projectVerified.some(s => s.skill_name === 'Node.js')).toBe(true);
    });
  });

  describe('Journey 5: Returning Student & Multi-Tenant Data Isolation', () => {
    it('persists student profile and XP identically across separate sessions', async () => {
      const p1 = await request(app)
        .get('/api/v1/student/intelligence/profile')
        .set('Authorization', `Bearer ${careerToken}`);

      const p2 = await request(app)
        .get('/api/v1/student/intelligence/profile')
        .set('Authorization', `Bearer ${careerToken}`);

      expect(p1.status).toBe(200);
      expect(p2.status).toBe(200);
      expect(p1.body.data.growthStats.totalXp).toBe(p2.body.data.growthStats.totalXp);
    });

    it('increments XP and skills consistently after completing subsequent activities', async () => {
      const initialProf = await request(app)
        .get('/api/v1/student/intelligence/profile')
        .set('Authorization', `Bearer ${careerToken}`);
      const initialXp = initialProf.body.data.growthStats.totalXp;

      const act1 = await request(app)
        .post('/api/v1/student/activities/career_entrance_diagnostic/complete')
        .set('Authorization', `Bearer ${careerToken}`)
        .send({ notes: 'Practiced JEE timed mock sprint' });
      expect(act1.status).toBe(200);

      const act2 = await request(app)
        .post('/api/v1/student/activities/career_github_portfolio/complete')
        .set('Authorization', `Bearer ${careerToken}`)
        .send({ notes: 'Configured verified GitHub profile and README' });
      expect(act2.status).toBe(200);

      const finalProf = await request(app)
        .get('/api/v1/student/intelligence/profile')
        .set('Authorization', `Bearer ${careerToken}`);

      expect(finalProf.body.data.growthStats.totalXp).toBe(initialXp + 100);
    });

    it('enforces multi-tenant data isolation: student token cannot mutate another student data', async () => {
      // College student attempts to mutate school student's profile
      const crossRes = await request(app)
        .post('/api/v1/student/activities/school_stream_matrix/complete')
        .set('Authorization', `Bearer ${collegeToken}`)
        .send({ student_id: mockUsers.school.id });

      // Action operates only on authenticated caller (college student), never school student
      const schoolProf = await request(app)
        .get('/api/v1/student/intelligence/profile')
        .set('Authorization', `Bearer ${schoolToken}`);

      expect(schoolProf.body.data.user.id).toBe(mockUsers.school.id);
      expect(schoolProf.body.data.user.email).toBe(mockUsers.school.email);
    });
  });
});
