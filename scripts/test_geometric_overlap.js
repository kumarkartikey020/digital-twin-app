const puppeteer = require('puppeteer');
const http = require('http');
const fs = require('fs');
const path = require('path');

const mimeTypes = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/') reqPath = '/index.html';
  const filePath = path.join(path.resolve('public'), reqPath);
  
  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

const viewports = [
  { width: 1920, height: 1080, name: '1920px' },
  { width: 1899, height: 1080, name: '1899px' },
  { width: 1600, height: 900,  name: '1600px' },
  { width: 1440, height: 900,  name: '1440px' },
  { width: 1366, height: 768,  name: '1366px' },
  { width: 1280, height: 800,  name: '1280px' },
  { width: 1200, height: 800,  name: '1200px' },
  { width: 1024, height: 768,  name: '1024px' },
  { width: 768,  height: 1024, name: '768px'  },
  { width: 430,  height: 932,  name: '430px'  },
  { width: 390,  height: 844,  name: '390px'  },
  { width: 375,  height: 667,  name: '375px'  },
  { width: 320,  height: 568,  name: '320px'  }
];

const screenshotScreens = [1899, 1440, 1280, 1024, 390, 320];

const screenshotDir = path.resolve('C:/Users/Kumar Kartikey/.gemini/antigravity/brain/da9baeb8-dc88-4993-be71-0a001ff053d3/screenshots');
if (!fs.existsSync(screenshotDir)) {
  fs.mkdirSync(screenshotDir, { recursive: true });
}

server.listen(8458, async () => {
  console.log('Test server listening on port 8458');
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();

  const results = [];
  let allPassed = true;

  for (const vp of viewports) {
    await page.setViewport({ width: vp.width, height: vp.height });
    await page.goto('http://127.0.0.1:8458', { waitUntil: 'networkidle2' });

    const metrics = await page.evaluate(() => {
      const getRect = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
          return null;
        }
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return null;
        return {
          selector: sel,
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height
        };
      };

      const nav = getRect('#nav') || getRect('.dtv-navbar');
      const brand = getRect('.dtv-nav-brand') || getRect('.logo-modern');
      const center = getRect('.dtv-nav-center');
      const list = getRect('.dtv-nav-list');
      const actions = getRect('.dtv-nav-actions');

      // Individual action buttons
      const theme = getRect('#theme-switcher');
      const analyzer = getRect('.dtv-nav-cta-analyzer');
      const free = getRect('.dtv-nav-cta-free');
      const account = getRect('#nav-account-wrap');
      const hbg = getRect('#hbg');

      // Individual nav list items
      const navItems = Array.from(document.querySelectorAll('.dtv-nav-list > li')).map((li, i) => {
        const style = window.getComputedStyle(li);
        if (style.display === 'none' || style.visibility === 'hidden') return null;
        const r = li.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return null;
        const text = li.innerText.trim().replace(/\s+/g, ' ');
        return {
          index: i,
          text: text.substring(0, 20),
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height
        };
      }).filter(Boolean);

      const docScrollWidth = document.documentElement.scrollWidth;
      const innerWidth = window.innerWidth;
      const hasHorizontalOverflow = docScrollWidth > innerWidth;

      return {
        viewport: { width: window.innerWidth, height: window.innerHeight },
        nav,
        brand,
        center,
        list,
        actions,
        actionItems: { theme, analyzer, free, account, hbg },
        navItems,
        docScrollWidth,
        innerWidth,
        hasHorizontalOverflow
      };
    });

    // Overlap checks
    const overlaps = [];

    // 1. Brand vs Nav Center
    if (metrics.brand && metrics.center) {
      if (metrics.brand.right > metrics.center.left) {
        overlaps.push({
          pair: 'Brand vs Center Track',
          overlap: metrics.brand.right - metrics.center.left,
          a: metrics.brand,
          b: metrics.center
        });
      }
    }

    // 2. Nav Center vs Actions
    if (metrics.center && metrics.actions) {
      if (metrics.center.right > metrics.actions.left) {
        overlaps.push({
          pair: 'Center Track vs Actions',
          overlap: metrics.center.right - metrics.actions.left,
          a: metrics.center,
          b: metrics.actions
        });
      }
    }

    // 3. Brand vs Actions (if Center is hidden on tablet/mobile)
    if (metrics.brand && metrics.actions && !metrics.center) {
      if (metrics.brand.right > metrics.actions.left) {
        overlaps.push({
          pair: 'Brand vs Actions (Mobile)',
          overlap: metrics.brand.right - metrics.actions.left,
          a: metrics.brand,
          b: metrics.actions
        });
      }
    }

    // 4. Brand vs First Nav Item
    if (metrics.brand && metrics.navItems.length > 0) {
      const firstItem = metrics.navItems[0];
      if (metrics.brand.right > firstItem.left) {
        overlaps.push({
          pair: `Brand vs First Nav Item (${firstItem.text})`,
          overlap: metrics.brand.right - firstItem.left,
          a: metrics.brand,
          b: firstItem
        });
      }
    }

    // 5. Last Nav Item vs Actions (or First Action Item)
    if (metrics.navItems.length > 0 && metrics.actions) {
      const lastItem = metrics.navItems[metrics.navItems.length - 1];
      if (lastItem.right > metrics.actions.left) {
        overlaps.push({
          pair: `Last Nav Item (${lastItem.text}) vs Actions`,
          overlap: lastItem.right - metrics.actions.left,
          a: lastItem,
          b: metrics.actions
        });
      }
    }

    // 6. Between consecutive Nav Items
    for (let i = 0; i < metrics.navItems.length - 1; i++) {
      const cur = metrics.navItems[i];
      const next = metrics.navItems[i + 1];
      if (cur.right > next.left) {
        overlaps.push({
          pair: `Nav Item [${cur.text}] vs [${next.text}]`,
          overlap: cur.right - next.left,
          a: cur,
          b: next
        });
      }
    }

    // 7. Between visible action items
    const visibleActions = [
      metrics.actionItems.theme,
      metrics.actionItems.analyzer,
      metrics.actionItems.free,
      metrics.actionItems.account,
      metrics.actionItems.hbg
    ].filter(Boolean).sort((a, b) => a.left - b.left);

    for (let i = 0; i < visibleActions.length - 1; i++) {
      const cur = visibleActions[i];
      const next = visibleActions[i + 1];
      if (cur.right > next.left) {
        overlaps.push({
          pair: `Action [${cur.selector}] vs [${next.selector}]`,
          overlap: cur.right - next.left,
          a: cur,
          b: next
        });
      }
    }

    const passed = overlaps.length === 0 && !metrics.hasHorizontalOverflow;
    if (!passed) allPassed = false;

    // Capture screenshot if required
    let screenshotPath = null;
    if (screenshotScreens.includes(vp.width)) {
      screenshotPath = path.join(screenshotDir, `overlap_fixed_${vp.width}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: false });
    }

    results.push({
      viewport: vp.name,
      width: vp.width,
      passed,
      overflow: metrics.hasHorizontalOverflow,
      scrollWidth: metrics.docScrollWidth,
      overlapsCount: overlaps.length,
      overlaps,
      brandWidth: metrics.brand ? Math.round(metrics.brand.width) : null,
      centerWidth: metrics.center ? Math.round(metrics.center.width) : null,
      listWidth: metrics.list ? Math.round(metrics.list.width) : null,
      actionsWidth: metrics.actions ? Math.round(metrics.actions.width) : null,
      navItemsCount: metrics.navItems.length,
      screenshot: screenshotPath
    });
  }

  console.log('\n======================================================');
  console.log('        GEOMETRIC OVERLAP TEST RESULTS                ');
  console.log('======================================================\n');
  console.table(results.map(r => ({
    Viewport: r.viewport,
    Passed: r.passed ? 'PASS' : 'FAIL',
    Overlaps: r.overlapsCount,
    Overflow: r.overflow ? 'YES' : 'NONE',
    BrandWidth: r.brandWidth,
    CenterWidth: r.centerWidth,
    ListWidth: r.listWidth,
    ActionsWidth: r.actionsWidth,
    NavItems: r.navItemsCount
  })));

  if (!allPassed) {
    console.error('\nFAILURES DETECTED:');
    for (const r of results) {
      if (!r.passed) {
        console.error(`\nViewport ${r.viewport}:`);
        for (const ov of r.overlaps) {
          console.error(`  - ${ov.pair}: Overlap by ${ov.overlap.toFixed(2)}px (A.right=${ov.a.right.toFixed(2)}, B.left=${ov.b.left.toFixed(2)})`);
        }
        if (r.overflow) {
          console.error(`  - Horizontal Overflow: scrollWidth ${r.scrollWidth} > innerWidth ${r.width}`);
        }
      }
    }
  } else {
    console.log('\nALL 13 VIEWPORTS PASSED WITH ZERO OVERLAPS AND ZERO HORIZONTAL OVERFLOW!');
  }

  // Also test dropdown interactions at 1899px and capture interaction screenshots
  await page.setViewport({ width: 1899, height: 1080 });
  await page.goto('http://127.0.0.1:8458', { waitUntil: 'networkidle2' });

  // 1. More Dropdown
  const moreBtn = await page.$('.dtv-dropdown:last-child .dtv-dropdown-trigger, [data-dropdown="more"]');
  if (moreBtn) {
    await moreBtn.hover();
    await new Promise(r => setTimeout(r, 300));
    await page.screenshot({ path: path.join(screenshotDir, 'overlap_fixed_dropdown_more.png') });
  }

  // 2. Student Platform Dropdown
  const studentPlatformTrigger = await page.$('.dtv-dropdown .dtv-dropdown-trigger');
  if (studentPlatformTrigger) {
    await studentPlatformTrigger.hover();
    await new Promise(r => setTimeout(r, 300));
    await page.screenshot({ path: path.join(screenshotDir, 'overlap_fixed_dropdown_student_platform.png') });
  }

  // 3. Account Panel
  const accountBtn = await page.$('#nav-account-btn');
  if (accountBtn) {
    await accountBtn.click();
    await new Promise(r => setTimeout(r, 300));
    await page.screenshot({ path: path.join(screenshotDir, 'overlap_fixed_account_panel.png') });
  }

  // 4. Mobile Drawer at 390px
  await page.setViewport({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:8458', { waitUntil: 'networkidle2' });
  const hbgBtn = await page.$('#hbg');
  if (hbgBtn) {
    await hbgBtn.click();
    await new Promise(r => setTimeout(r, 350));
    await page.screenshot({ path: path.join(screenshotDir, 'overlap_fixed_mobile_drawer.png') });
  }

  // 5. Theme Toggle
  const themeBtn = await page.$('#theme-switcher');
  if (themeBtn) {
    await themeBtn.click();
    await new Promise(r => setTimeout(r, 200));
    await page.screenshot({ path: path.join(screenshotDir, 'overlap_fixed_theme_toggled.png') });
  }

  fs.writeFileSync(path.resolve('scripts/geometric_overlap_results.json'), JSON.stringify(results, null, 2));

  await browser.close();
  server.close();
  process.exit(allPassed ? 0 : 1);
});
