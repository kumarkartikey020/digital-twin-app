const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../src/app');
const env = require('../src/config/env');
const aiService = require('../src/services/aiService');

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
      fetchSpy.mockRestore();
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
    });
  });
});
