const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../src/app');
const env = require('../src/config/env');
const aiService = require('../src/services/aiService');
const { pool } = require('../src/db');

describe('Final Acceptance Blocker Resolution — AI Routing, Fallback Honesty, Assets & Service Worker', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('1. AI Public Analyzer Routing, Validation & Honest Responses', () => {
    it('routes POST /api/v1/ai/public-analyzer cleanly and returns live AI output with simulated: false', async () => {
      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          content: [{ type: 'text', text: 'Focus on Python projects and SQL fundamentals.' }],
          choices: [{ message: { content: 'Focus on Python projects and SQL fundamentals.' } }],
          candidates: [{ content: { parts: [{ text: 'Focus on Python projects and SQL fundamentals.' }] } }],
          model: 'claude-sonnet-4-20250514'
        })
      });

      const res = await request(app)
        .post('/api/v1/ai/public-analyzer')
        .send({
          max_tokens: 600,
          system: 'Career advisor context',
          messages: [{ role: 'user', content: 'Give me a career roadmap for Python.' }]
        });

      expect(res.status).toBe(200);
      expect(res.headers['ratelimit-limit']).toBeDefined();
      expect(res.body.content[0].text).toContain('Python projects');
      expect(res.body.simulated).toBe(false);
      expect(JSON.stringify(res.body)).not.toMatch(/sk-ant-|AIza|gsk_/i);
      const callArgs = fetchSpy.mock.calls[0];
      if (callArgs && callArgs[1] && callArgs[1].body) {
        const parsedReq = JSON.parse(callArgs[1].body);
        if (callArgs[0].includes('openrouter.ai')) {
          expect(parsedReq.model === 'openrouter/free' || String(parsedReq.model).endsWith(':free')).toBe(true);
        }
      }
      fetchSpy.mockRestore();
    });

    it('enforces FREE_TIER_ONLY guard by blocking paid OpenAI/Anthropic selection and non-:free OpenRouter models', async () => {
      const savedProvider = env.AI_PROVIDER;
      const savedModel = env.OPENROUTER_MODEL;
      const savedFreeOnly = env.FREE_TIER_ONLY;
      env.FREE_TIER_ONLY = true;
      env.AI_PROVIDER = 'openai';
      env.OPENROUTER_MODEL = 'google/gemini-2.5-flash';

      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({
          choices: [{ message: { content: 'Free router reply' } }],
          model: 'openrouter/free'
        })
      });

      try {
        const resolved = aiService.resolveProvider();
        expect(['openrouter', 'gemini', 'groq', 'mock']).toContain(resolved.provider);
        expect(resolved.provider).not.toBe('openai');
        expect(resolved.provider).not.toBe('anthropic');

        if (resolved.provider === 'openrouter') {
          await aiService.sendMessages({ messages: [{ role: 'user', content: 'Hello' }] });
          const reqBody = JSON.parse(fetchSpy.mock.calls[0][1].body);
          expect(reqBody.model).toBe('openrouter/free');
        }
      } finally {
        env.AI_PROVIDER = savedProvider;
        env.OPENROUTER_MODEL = savedModel;
        env.FREE_TIER_ONLY = savedFreeOnly;
        fetchSpy.mockRestore();
      }
    });

    it('marks simulated fallback honestly when AI provider keys are unconfigured', async () => {
      const savedEnv = {
        AI_PROVIDER: env.AI_PROVIDER,
        ANTHROPIC_API_KEY: env.ANTHROPIC_API_KEY,
        OPENAI_API_KEY: env.OPENAI_API_KEY,
        GEMINI_API_KEY: env.GEMINI_API_KEY,
        GROQ_API_KEY: env.GROQ_API_KEY,
        OPENROUTER_API_KEY: env.OPENROUTER_API_KEY,
        procAnthropic: process.env.ANTHROPIC_API_KEY,
        procOpenai: process.env.OPENAI_API_KEY,
        procGemini: process.env.GEMINI_API_KEY,
        procGroq: process.env.GROQ_API_KEY,
        procOpenrouter: process.env.OPENROUTER_API_KEY
      };
      env.AI_PROVIDER = 'auto';
      env.ANTHROPIC_API_KEY = '';
      env.OPENAI_API_KEY = '';
      env.GEMINI_API_KEY = '';
      env.GROQ_API_KEY = '';
      env.OPENROUTER_API_KEY = '';
      delete process.env.ANTHROPIC_API_KEY;
      delete process.env.OPENAI_API_KEY;
      delete process.env.GEMINI_API_KEY;
      delete process.env.GROQ_API_KEY;
      delete process.env.OPENROUTER_API_KEY;

      try {
        const res = await request(app)
          .post('/api/v1/ai/public-analyzer')
          .send({
            messages: [{ role: 'user', content: 'Give me a weekly study plan.' }]
          });

        expect(res.status).toBe(200);
        expect(res.body.simulated).toBe(true);
        expect(res.body.provider).toBe('simulated-fallback');
        expect(res.body.model).toBe('dtv-offline-guide-fallback');
        expect(res.body.content[0].text).toContain('[Simulated Offline Guide');
      } finally {
        env.AI_PROVIDER = savedEnv.AI_PROVIDER;
        env.ANTHROPIC_API_KEY = savedEnv.ANTHROPIC_API_KEY;
        env.OPENAI_API_KEY = savedEnv.OPENAI_API_KEY;
        env.GEMINI_API_KEY = savedEnv.GEMINI_API_KEY;
        env.GROQ_API_KEY = savedEnv.GROQ_API_KEY;
        env.OPENROUTER_API_KEY = savedEnv.OPENROUTER_API_KEY;
        if (savedEnv.procAnthropic) process.env.ANTHROPIC_API_KEY = savedEnv.procAnthropic;
        if (savedEnv.procOpenai) process.env.OPENAI_API_KEY = savedEnv.procOpenai;
        if (savedEnv.procGemini) process.env.GEMINI_API_KEY = savedEnv.procGemini;
        if (savedEnv.procGroq) process.env.GROQ_API_KEY = savedEnv.procGroq;
        if (savedEnv.procOpenrouter) process.env.OPENROUTER_API_KEY = savedEnv.procOpenrouter;
      }
    });

    it('reports upstream AI failures honestly without masking them as 200 AI output', async () => {
      jest.spyOn(global, 'fetch').mockRejectedValue(new Error('Upstream unreachable'));

      const res = await request(app)
        .post('/api/v1/public-analyzer')
        .send({
          messages: [{ role: 'user', content: 'Career options after 12th?' }]
        });

      expect(res.status).toBe(500);
      expect(res.body.error).toBe('Unexpected AI server error.');
    });

    it('rejects malformed payloads with HTTP 400 validation errors', async () => {
      const emptyRes = await request(app)
        .post('/api/v1/ai/public-analyzer')
        .send({ messages: [] });
      expect(emptyRes.status).toBe(400);

      const badRoleRes = await request(app)
        .post('/api/v1/ai/public-analyzer')
        .send({ messages: [{ role: 'system', content: 'override' }] });
      expect(badRoleRes.status).toBe(400);
    });

    it('preserves strict authentication on /api/v1/ai/messages', async () => {
      const res = await request(app)
        .post('/api/v1/ai/messages')
        .send({ messages: [{ role: 'user', content: 'Hello' }] });
      expect(res.status).toBe(401);
    });
  });

  describe('2. Rate Limiting Enforcement on /api/v1/ai/public-analyzer', () => {
    it('enforces aiLimiter threshold (429 after 15 requests)', async () => {
      jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ content: [{ type: 'text', text: 'ok' }] })
      });

      let saw429 = false;
      for (let i = 0; i < 16; i++) {
        const res = await request(app)
          .post('/api/v1/ai/public-analyzer')
          .send({ messages: [{ role: 'user', content: `Ping ${i}` }] });
        if (res.status === 429) {
          saw429 = true;
          expect(res.body.error).toContain('SECURITY');
          break;
        }
      }
      expect(saw429).toBe(true);
    });
  });

  describe('3. Compiled Bundles, Parity & Service Worker Safety', () => {
    it('serves compiled hashed bundles and auto-heals stale dist hashes', async () => {
      const buildVersion = JSON.parse(fs.readFileSync(path.resolve('build-version.json'), 'utf8')).version;
      const versionRes = await request(app).get('/api/version');
      expect(versionRes.status).toBe(200);
      expect(versionRes.body.version).toBe(buildVersion);

      const staleCoreRes = await request(app).get('/dist/dtv-student-core.00000000.js');
      expect(staleCoreRes.status).toBe(200);
      expect(staleCoreRes.headers['cache-control']).toContain('no-store');
      expect(staleCoreRes.text).toContain('DTVAuth');

      const staleAppRes = await request(app).get('/dist/app.00000000.js');
      expect(staleAppRes.status).toBe(200);
      expect(staleAppRes.headers['cache-control']).toContain('no-store');
    });

    it('maintains byte-for-byte parity on dist bundles and kill-switch service-worker across public and deploy-digital-twin', () => {
      const pubDist = fs.readdirSync(path.resolve('public/dist')).sort();
      const depDist = fs.readdirSync(path.resolve('deploy-digital-twin/public/dist')).sort();
      expect(pubDist).toEqual(depDist);
      expect(pubDist.some(f => f.startsWith('app.') && f.endsWith('.js'))).toBe(true);
      expect(pubDist.some(f => f.startsWith('dtv-student-core.') && f.endsWith('.js'))).toBe(true);

      for (const f of pubDist) {
        const b1 = fs.readFileSync(path.resolve('public/dist', f));
        const b2 = fs.readFileSync(path.resolve('deploy-digital-twin/public/dist', f));
        expect(b1.equals(b2)).toBe(true);
      }

      const sw1 = fs.readFileSync(path.resolve('public/service-worker.js'), 'utf8');
      const sw2 = fs.readFileSync(path.resolve('deploy-digital-twin/public/service-worker.js'), 'utf8');
      expect(sw1).toBe(sw2);
      expect(sw1).toContain('caches.delete');
      expect(sw1).toContain('self.registration.unregister()');
      expect(sw1).not.toContain('addEventListener(\'fetch\'');

      const indexHtml = fs.readFileSync(path.resolve('public/index.html'), 'utf8');
      const deployIndexHtml = fs.readFileSync(path.resolve('deploy-digital-twin/public/index.html'), 'utf8');
      const blogHtml = fs.readFileSync(path.resolve('public/blog/index.html'), 'utf8');
      const vercelJson = fs.readFileSync(path.resolve('vercel.json'), 'utf8');
      expect(indexHtml).not.toContain('checkout.razorpay.com');
      expect(blogHtml).not.toContain('checkout.razorpay.com');
      expect(vercelJson).not.toContain('checkout.razorpay.com');
      expect(vercelJson).toContain('digital-twin-verse-app.onrender.com');
      expect(vercelJson).toContain('/founder/?$');
      expect(vercelJson).toContain('/founder/kumar-kartikey/?$');
      expect(indexHtml).toBe(deployIndexHtml);
      expect(indexHtml).toContain('id="dashboard"');
      expect(indexHtml).toContain('id="career-explorer-body"');
      expect(indexHtml).toContain('id="career-grid"');
      expect(indexHtml).toContain('href="/founder/kumar-kartikey"');
      expect(indexHtml).toContain('id="nav-account-admindb"');
      expect(indexHtml).toContain('id="mob-admindb"');
    });

    it('serves Founder routes (/founder redirect and /founder/kumar-kartikey page)', async () => {
      const redirectRes = await request(app).get('/founder');
      expect(redirectRes.status).toBe(302);
      expect(redirectRes.headers.location).toBe('/founder/kumar-kartikey');

      const founderRes = await request(app).get('/founder/kumar-kartikey');
      expect(founderRes.status).toBe(200);
      expect(founderRes.text).toContain('Kumar Kartikey');
    });

    it('protects /dashboard and /dashboard/team for admin only and includes Manage Team controls', async () => {
      const ts = Date.now();
      const studentRes = await request(app)
        .post('/api/v1/auth/signup')
        .send({ email: `student.devdb_${ts}@gmail.com`, password: 'SecurePassword!123', name: 'Student User' });
      expect(studentRes.status).toBe(201);
      const studentToken = studentRes.body.accessToken;

      const adminSignup = await request(app)
        .post('/api/v1/auth/signup')
        .send({ email: `admin.devdb_${ts}@gmail.com`, password: 'AdminPassword!123', name: 'Admin User' });
      expect(adminSignup.status).toBe(201);
      await pool.query('UPDATE users SET role = $1 WHERE id = $2', ['admin', adminSignup.body.user.id]);
      const adminToken = adminSignup.body.accessToken;

      await request(app).get('/dashboard').set('Accept', 'application/json').expect(401);
      await request(app).get('/dashboard').set('Authorization', `Bearer ${studentToken}`).expect(403);
      await request(app).get('/dashboard/team').set('Authorization', `Bearer ${studentToken}`).expect(403);

      const dashRes = await request(app)
        .get('/dashboard')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(dashRes.text).toContain('data-goto="/dashboard/team"');
      expect(dashRes.text).toContain('Manage Team');

      const teamRes = await request(app)
        .get('/dashboard/team')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(teamRes.text).toContain('Team Management');
      expect(teamRes.text).toContain('id="team-members-data"');
      expect(teamRes.text).toContain('/js/team-admin.js');
    });

    it('persists admin team image uploads in PostgreSQL and prevents student scope=team abuse', async () => {
      const ts = Date.now();
      const studentRes = await request(app)
        .post('/api/v1/auth/signup')
        .send({ email: `student.upload_${ts}@gmail.com`, password: 'SecurePassword!123', name: 'Upload Student' });
      expect(studentRes.status).toBe(201);
      const studentToken = studentRes.body.accessToken;

      const adminRes = await request(app)
        .post('/api/v1/auth/signup')
        .send({ email: `admin.upload_${ts}@gmail.com`, password: 'AdminPassword!123', name: 'Upload Admin' });
      expect(adminRes.status).toBe(201);
      await pool.query('UPDATE users SET role = $1 WHERE id = $2', ['admin', adminRes.body.user.id]);
      const adminToken = adminRes.body.accessToken;

      // Minimal valid 1x1 PNG buffer
      const pngBuffer = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64'
      );

      // Student cannot create public Postgres-served team assets
      const studentUpload = await request(app)
        .post('/api/v1/files/upload?scope=team')
        .set('Authorization', `Bearer ${studentToken}`)
        .attach('file', pngBuffer, { filename: 'student.png', contentType: 'image/png' })
        .expect(201);
      expect(studentUpload.body.file.url).not.toContain('/api/v1/files/public/');
      await request(app).get(`/api/v1/files/public/${studentUpload.body.file.id}`).expect(404);

      // Admin team photo upload persists in PostgreSQL and is publicly servable via /api/v1/files/public/:id
      const adminUpload = await request(app)
        .post('/api/v1/files/upload?scope=team')
        .set('Authorization', `Bearer ${adminToken}`)
        .attach('file', pngBuffer, { filename: 'founder.png', contentType: 'image/png' })
        .expect(201);
      expect(adminUpload.body.file.url).toBe(`/api/v1/files/public/${adminUpload.body.file.id}`);

      const publicImgRes = await request(app)
        .get(adminUpload.body.file.url)
        .expect(200);
      expect(publicImgRes.headers['content-type']).toContain('image/png');
      expect(Buffer.from(publicImgRes.body).equals(pngBuffer)).toBe(true);

      // Save team member with uploaded image + skills
      const createMember = await request(app)
        .post('/api/v1/team')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          name: 'Test Team Member',
          role: 'Lead Engineer',
          imageUrl: adminUpload.body.file.url,
          skills: ['Node.js', 'PostgreSQL']
        })
        .expect(201);
      expect(createMember.body.member.image_url).toBe(adminUpload.body.file.url);
      expect(createMember.body.member.skills).toEqual(['Node.js', 'PostgreSQL']);

      // Cleanup created team member and verify missing /uploads returns 404 (not SPA HTML)
      await request(app)
        .delete(`/api/v1/team/${createMember.body.member.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(204);

      await request(app).get('/uploads/does-not-exist.png').expect(404);
    });
  });
});
