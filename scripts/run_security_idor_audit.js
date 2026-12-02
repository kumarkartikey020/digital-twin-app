/**
 * Digital Twin Verse — Targeted Security, Authorization & IDOR Audit
 */

process.env.NODE_ENV = 'test';
process.env.PORT = '3457';
process.env.TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:5433/digital_twin_test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_ACCESS_SECRET = 'test-access-secret-for-jest-only-min-32-chars';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-for-jest-only-min-32-chars';
process.env.OTP_SECRET = 'test-otp-secret-for-jest-only-min-32-chars';
process.env.JWT_ACCESS_TTL = '15m';
process.env.JWT_REFRESH_TTL = '30d';
process.env.COOKIE_SECURE = 'false';
process.env.CORS_ORIGINS = 'http://127.0.0.1:3457,http://localhost:3457';
process.env.FILE_STORAGE = 'local';
process.env.UPLOAD_DIR = 'uploads';
process.env.PUBLIC_BASE_URL = 'http://127.0.0.1:3457';
process.env.RATE_LIMIT_MAX = '5000';
process.env.AUTH_RATE_LIMIT_MAX = '5000';

const globalSetup = require('../tests/globalSetup');
const globalTeardown = require('../tests/globalTeardown');
const fs = require('fs');

async function runSecurityAudit() {
  console.log('===============================================================');
  console.log('DIGITAL TWIN VERSE — TARGETED SECURITY & IDOR AUDIT');
  console.log('===============================================================');

  await globalSetup();
  const db = require('../src/db');
  const app = require('../src/app');

  const server = await new Promise((res) => {
    const s = app.listen(3457, '127.0.0.1', () => res(s));
  });

  const results = {
    checks: [],
    passed: 0,
    failed: 0
  };

  function addResult(name, pass, details) {
    if (pass) results.passed++; else results.failed++;
    console.log(`${pass ? '✓' : '✗'} [${pass ? 'PASSED' : 'FAILED'}] ${name}: ${details}`);
    results.checks.push({ name, pass, details });
  }

  try {
    // 1. Create Student A and Student B
    const ts = Date.now();
    const signupA = await fetch('http://127.0.0.1:3457/api/v1/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Student Alpha', email: `alpha_${ts}@gmail.com`, password: 'Password123!' })
    });
    const dataA = await signupA.json();
    const loginA = await fetch('http://127.0.0.1:3457/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `alpha_${ts}@gmail.com`, password: 'Password123!' })
    });
    const tokenA = (await loginA.json()).accessToken;

    const signupB = await fetch('http://127.0.0.1:3457/api/v1/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Student Beta', email: `beta_${ts}@gmail.com`, password: 'Password123!' })
    });
    const loginB = await fetch('http://127.0.0.1:3457/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `beta_${ts}@gmail.com`, password: 'Password123!' })
    });
    const tokenB = (await loginB.json()).accessToken;

    // A completes onboarding to create roadmap
    await fetch('http://127.0.0.1:3457/api/v1/student/onboarding', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${tokenA}` },
      body: JSON.stringify({ academicClass: '10', streamOrFocus: 'Science PCM', targetCareerPath: 'Engineering' })
    });

    const roadmapA = await (await fetch('http://127.0.0.1:3457/api/v1/student/roadmap', {
      headers: { 'Authorization': `Bearer ${tokenA}` }
    })).json();

    const taskA = roadmapA.roadmap && roadmapA.roadmap.tasks && roadmapA.roadmap.tasks[0];
    const taskIdA = taskA ? taskA.id : null;

    // CHECK 1: IDOR - Can Student B complete Student A's roadmap task?
    if (taskIdA) {
      const idorTaskRes = await fetch(`http://127.0.0.1:3457/api/v1/student/roadmap/tasks/${taskIdA}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${tokenB}` },
        body: JSON.stringify({ notes: 'Malicious completion attempt' })
      });
      const idorBlocked = idorTaskRes.status === 404;
      addResult('IDOR Roadmap Task Protection', idorBlocked, `Status code: ${idorTaskRes.status} (Expected 404 for tenant isolation)`);
    } else {
      addResult('IDOR Roadmap Task Protection', false, 'Could not retrieve task for Student A');
    }

    // CHECK 2: IDOR - Can Student B modify Student A's portfolio project?
    const createProjA = await (await fetch('http://127.0.0.1:3457/api/v1/portfolio/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: "Student A Secret Innovation",
        description: "Confidential research on neural network architectures.",
        technologies: ["PyTorch", "Python"],
        projectCategory: "ai_ml"
      })
    })).json();

    const projIdA = createProjA.data ? createProjA.data.id : null;
    if (projIdA) {
      // B attempts to update A's project
      const idorProjRes = await fetch(`http://127.0.0.1:3457/api/v1/portfolio/projects/${projIdA}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${tokenB}` },
        body: JSON.stringify({ title: "Hacked by Student B" })
      });
      const idorProjBlocked = idorProjRes.status === 404;
      addResult('IDOR Portfolio Project Update Protection', idorProjBlocked, `Status code: ${idorProjRes.status} (Access denied/Not found)`);

      // B attempts to delete A's project
      const idorDelRes = await fetch(`http://127.0.0.1:3457/api/v1/portfolio/projects/${projIdA}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${tokenB}` }
      });
      const idorDelBlocked = idorDelRes.status === 404;
      addResult('IDOR Portfolio Project Delete Protection', idorDelBlocked, `Status code: ${idorDelRes.status} (Access denied/Not found)`);
    } else {
      addResult('IDOR Portfolio Project Protection', false, 'Could not create project for Student A');
    }

    // CHECK 3: Input Validation - Genesis Score Submission
    const invalidGenesisScores = [
      null,
      "invalid_string",
      { logic: "not_a_number" }
    ];

    let allGenesisInvalidBlocked = true;
    for (const badScore of [null, "string_score"]) {
      const gRes = await fetch('http://127.0.0.1:3457/api/genesis/calibrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${tokenA}` },
        body: JSON.stringify({ scores: badScore })
      });
      if (gRes.status !== 400) allGenesisInvalidBlocked = false;
    }
    addResult('Genesis Input Validation', allGenesisInvalidBlocked, 'Rejects non-object and null capability scores with HTTP 400');

    // CHECK 4: AI Proxy Key Leak Protection
    const publicAnalyzerRes = await fetch('http://127.0.0.1:3457/api/v1/ai/public-analyzer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', content: 'What careers match Python and Robotics?' }]
      })
    });
    const publicAnalyzerData = await publicAnalyzerRes.json();
    const hasRawApiKey = JSON.stringify(publicAnalyzerData).includes('sk-ant-') || JSON.stringify(publicAnalyzerData).includes('apiKey') || JSON.stringify(publicAnalyzerData).includes('AIza');
    const authMessagesRes = await fetch('http://127.0.0.1:3457/api/v1/ai/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] })
    });
    addResult('AI Backend Proxy Leak & Auth Protection', !hasRawApiKey && publicAnalyzerRes.status !== 404 && authMessagesRes.status === 401,
      `Route active (Status: ${publicAnalyzerRes.status}), No API keys exposed, /ai/messages auth gate: ${authMessagesRes.status}`);

    // CHECK 5: Email Restrictions
    const blockedDomains = ['test@tempmail.com', 'user@guerrillamail.org', 'student@dtv.xyz', 'admin@random.co'];
    let allBlocked = true;
    for (const em of blockedDomains) {
      const r = await fetch('http://127.0.0.1:3457/api/v1/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Invalid User', email: em, password: 'Password123!' })
      });
      if (r.status !== 400) allBlocked = false;
    }
    addResult('Email Domain Restriction Gate', allBlocked, 'All unauthorized email domains blocked with HTTP 400');

  } catch (err) {
    console.error('Security audit error:', err);
    results.failed++;
  } finally {
    await new Promise(r => server.close(r));
    await globalTeardown();
  }

  console.log('\n===============================================================');
  console.log(`SECURITY AUDIT SUMMARY: ${results.passed}/${results.checks.length} CHECKS PASSED`);
  console.log('===============================================================');

  fs.writeFileSync('scratch/security_audit_results.json', JSON.stringify(results, null, 2));
}

runSecurityAudit().catch(console.error);
