/**
 * Browser verification for AI Analyzer Routing, Honest Fallbacks, Service Worker, & Asset Loading
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

process.env.NODE_ENV = 'test';
process.env.PORT = '3458';
process.env.TEST_DATABASE_URL = 'postgresql://postgres@127.0.0.1:5433/digital_twin_test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_ACCESS_SECRET = 'test-access-secret-for-jest-only-min-32-chars';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-for-jest-only-min-32-chars';
process.env.OTP_SECRET = 'test-otp-secret-for-jest-only-min-32-chars';
process.env.RATE_LIMIT_MAX = '5000';
process.env.AUTH_RATE_LIMIT_MAX = '5000';

const globalSetup = require('../tests/globalSetup');
const globalTeardown = require('../tests/globalTeardown');

const brainScreenshotsDir = path.resolve('C:/Users/Kumar Kartikey/.gemini/antigravity/brain/da9baeb8-dc88-4993-be71-0a001ff053d3/screenshots');
if (!fs.existsSync(brainScreenshotsDir)) fs.mkdirSync(brainScreenshotsDir, { recursive: true });

async function run() {
  await globalSetup();
  const app = require('../src/app');
  const server = await new Promise(res => {
    const s = app.listen(3458, '127.0.0.1', () => res(s));
  });

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  const report = { assetChecks: [], aiChecks: [], swChecks: [], errors: [] };

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    const failedAssetUrls = [];
    const pageErrors = [];
    page.on('response', res => {
      if (res.status() >= 400 && !res.url().includes('/api/v1/student/') && !res.url().includes('/api/v1/portfolio/') && !res.url().includes('googletagmanager')) {
        failedAssetUrls.push(`${res.status()} ${res.url()}`);
      }
    });
    page.on('pageerror', err => pageErrors.push(err.message));

    // 1. Load core pages & verify production asset loading
    for (const pg of ['/', '/achievement-analyzer.html', '/student-dashboard.html', '/student-portfolio.html', '/genesis.html']) {
      await page.goto(`http://127.0.0.1:3458${pg}`, { waitUntil: 'networkidle0' });
      const title = await page.title();
      report.assetChecks.push({ page: pg, title, ok: title.length > 0 });
    }

    // 2. Test Service Worker update & no private caching
    await page.goto('http://127.0.0.1:3458/', { waitUntil: 'networkidle0' });
    const swStatus = await page.evaluate(async () => {
      const resp = await fetch('/service-worker.js?v=killswitch');
      const txt = await resp.text();
      return {
        status: resp.status,
        hasVersion: txt.includes('// VERSION:'),
        hasSkipWaiting: txt.includes('skipWaiting'),
        hasCachesDelete: txt.includes('caches.delete'),
        hasUnregister: txt.includes('unregister()'),
        hasFetchCache: txt.includes("addEventListener('fetch'")
      };
    });
    report.swChecks.push(swStatus);

    // 3. Verify AI Analyzer Chat end-to-end in browser
    await page.goto('http://127.0.0.1:3458/achievement-analyzer.html', { waitUntil: 'networkidle0' });
    await page.evaluate(() => {
      // Switch to main workspace and chat view
      if (typeof showScreen === 'function') showScreen('main');
      if (typeof showView === 'function') showView('chat');
      else {
        document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
        const vc = document.getElementById('view-chat');
        if (vc) vc.classList.add('active');
      }
      const mc = document.getElementById('main-content');
      if (mc) mc.style.display = 'block';
    });

    // Listen specifically for POST /api/v1/ai/public-analyzer
    const aiResponsePromise = page.waitForResponse(
      r => r.url().includes('/api/v1/ai/public-analyzer') && r.request().method() === 'POST',
      { timeout: 10000 }
    );

    await page.evaluate(() => {
      const inp = document.getElementById('chat-input');
      inp.value = 'Give me a career roadmap for Python';
      sendChatMsg();
    });

    const aiResp = await aiResponsePromise;
    const aiStatus = aiResp.status();
    const aiJson = await aiResp.json();
    await new Promise(r => setTimeout(r, 600));

    const chatText = await page.evaluate(() => {
      const box = document.getElementById('chat-messages');
      return box ? box.innerText : '';
    });

    await page.screenshot({ path: path.join(brainScreenshotsDir, 'resolution_ai_analyzer_chat.png'), fullPage: true });

    report.aiChecks.push({
      endpoint: '/api/v1/ai/public-analyzer',
      httpStatus: aiStatus,
      simulatedFlag: aiJson.simulated ?? null,
      honestErrorDisplayed: chatText.includes('Live AI Unavailable'),
      fallbackClearlyLabeled: chatText.includes('Offline Sample Guide') || chatText.includes('Simulated Offline Guide'),
      noApiKeyInResponse: !JSON.stringify(aiJson).match(/sk-ant-|AIza|gsk_/i)
    });

    // 4. Verify Mobile view of dashboard & homepage
    await page.setViewport({ width: 390, height: 844 });
    await page.goto('http://127.0.0.1:3458/', { waitUntil: 'networkidle0' });
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await page.screenshot({ path: path.join(brainScreenshotsDir, 'resolution_homepage_mobile_390.png'), fullPage: false });
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto('http://127.0.0.1:3458/', { waitUntil: 'networkidle0' });
    const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    await page.screenshot({ path: path.join(brainScreenshotsDir, 'resolution_homepage_desktop_1440.png'), fullPage: false });

    report.assetChecks.push({ desktopOverflow, mobileOverflow, failedAssetUrls, pageErrors });
  } finally {
    await browser.close();
    await new Promise(r => server.close(r));
    await globalTeardown();
  }

  console.log(JSON.stringify(report, null, 2));
  fs.writeFileSync('scratch/ai_sw_browser_report.json', JSON.stringify(report, null, 2));
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
