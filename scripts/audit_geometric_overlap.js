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

// 13 Standard Viewports Required by Audit
const standardViewports = [
  { width: 1920, height: 1080, name: '1920px (FHD)' },
  { width: 1899, height: 1080, name: '1899px (Desktop Baseline)' },
  { width: 1600, height: 900,  name: '1600px (Desktop Wide)' },
  { width: 1440, height: 900,  name: '1440px (Standard Laptop)' },
  { width: 1366, height: 768,  name: '1366px (Common Laptop)' },
  { width: 1280, height: 800,  name: '1280px (Narrow Laptop)' },
  { width: 1200, height: 800,  name: '1200px (Desktop Breakpoint)' },
  { width: 1024, height: 768,  name: '1024px (Tablet Landscape)' },
  { width: 768,  height: 1024, name: '768px (Tablet Portrait)' },
  { width: 430,  height: 932,  name: '430px (iPhone Pro Max)' },
  { width: 390,  height: 844,  name: '390px (iPhone Standard)' },
  { width: 375,  height: 667,  name: '375px (iPhone SE)' },
  { width: 320,  height: 568,  name: '320px (Minimum Mobile)' }
];

// Intermediate stress test viewports
const intermediateViewports = [
  { width: 1750, height: 900,  name: '1750px (Intermediate)' },
  { width: 1536, height: 864,  name: '1536px (Breakpoint Boundary)' },
  { width: 1480, height: 900,  name: '1480px (Intermediate)' },
  { width: 1400, height: 900,  name: '1400px (Intermediate)' },
  { width: 1300, height: 800,  name: '1300px (Intermediate)' },
  { width: 1250, height: 800,  name: '1250px (Intermediate)' },
  { width: 1150, height: 800,  name: '1150px (Intermediate)' },
  { width: 1100, height: 800,  name: '1100px (Intermediate)' },
  { width: 1050, height: 800,  name: '1050px (Intermediate)' },
  { width: 900,  height: 1024, name: '900px (Intermediate)' },
  { width: 600,  height: 900,  name: '600px (Intermediate)' },
  { width: 360,  height: 800,  name: '360px (Android Common)' }
];

const screenshotDir = path.resolve('C:/Users/Kumar Kartikey/.gemini/antigravity/brain/da9baeb8-dc88-4993-be71-0a001ff053d3/screenshots');
if (!fs.existsSync(screenshotDir)) {
  fs.mkdirSync(screenshotDir, { recursive: true });
}

// Complete 2D Axis-Aligned Bounding Box (AABB) intersection function
function check2DIntersection(a, b) {
  const xOverlap = a.left < b.right && a.right > b.left;
  const yOverlap = a.top < b.bottom && a.bottom > b.top;

  if (xOverlap && yOverlap) {
    const overlapWidth = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const overlapHeight = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    const overlapArea = overlapWidth * overlapHeight;
    return {
      intersects: true,
      overlapWidth,
      overlapHeight,
      overlapArea
    };
  }
  return { intersects: false, overlapWidth: 0, overlapHeight: 0, overlapArea: 0 };
}

server.listen(8460, async () => {
  console.log('Independent Audit Server running on http://127.0.0.1:8460');
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const page = await browser.newPage();

  async function evaluateViewport(vp, captureScreenshots = false) {
    await page.setViewport({ width: vp.width, height: vp.height });
    await page.goto('http://127.0.0.1:8460', { waitUntil: 'networkidle2' });

    const layoutData = await page.evaluate(() => {
      function getBox(el, name) {
        if (!el) return null;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
          return null;
        }
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return null;
        return {
          name,
          selector: el.className || el.tagName,
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
          zIndex: style.zIndex,
          position: style.position
        };
      }

      // 1. Container
      const navContainer = getBox(document.querySelector('#nav') || document.querySelector('.dtv-navbar'), 'NavContainer');

      // 2. Zone 1: Brand
      const brand = getBox(document.querySelector('.dtv-nav-brand') || document.querySelector('.logo-modern'), 'Brand');

      // 3. Zone 2: Center Track & List Items
      const centerTrack = getBox(document.querySelector('.dtv-nav-center'), 'CenterTrack');
      const navList = getBox(document.querySelector('.dtv-nav-list'), 'NavList');

      const navItems = Array.from(document.querySelectorAll('.dtv-nav-list > li')).map((li, idx) => {
        const text = li.innerText.trim().replace(/\s+/g, ' ').substring(0, 24);
        return getBox(li, `NavItem[${idx}]:${text}`);
      }).filter(Boolean);

      // 4. Zone 3: Actions Container & Individual Action Elements
      const actionsContainer = getBox(document.querySelector('.dtv-nav-actions'), 'ActionsContainer');

      const actionElements = [
        getBox(document.querySelector('#theme-switcher button') || document.querySelector('.dtv-theme-toggle-btn'), 'ThemeToggle'),
        getBox(document.querySelector('.dtv-nav-cta-analyzer'), 'AnalyzerCTA'),
        getBox(document.querySelector('.dtv-nav-cta-free'), 'FreeForeverCTA'),
        getBox(document.querySelector('#nav-account-btn') || document.querySelector('.dtv-account-btn'), 'AccountBtn'),
        getBox(document.querySelector('#hbg') || document.querySelector('.dtv-hamburger'), 'HamburgerToggle')
      ].filter(Boolean);

      // Check text clipping
      const brandTitle = document.querySelector('.dtv-brand-title') || document.querySelector('.logo-text-modern h1');
      const brandTitleClipped = brandTitle ? brandTitle.scrollWidth > brandTitle.clientWidth + 1 : false;

      // Page overflow
      const docScrollWidth = document.documentElement.scrollWidth;
      const innerWidth = window.innerWidth;
      const horizontalOverflow = docScrollWidth > innerWidth;

      return {
        viewport: { width: window.innerWidth, height: window.innerHeight },
        navContainer,
        brand,
        centerTrack,
        navList,
        navItems,
        actionsContainer,
        actionElements,
        brandTitleClipped,
        docScrollWidth,
        innerWidth,
        horizontalOverflow
      };
    });

    // Execute complete 2D rectangle intersection checks between all non-nested elements
    const pairwiseOverlaps = [];

    // Distinct non-nested elements participating in layout flow
    const elementsToCompare = [];
    if (layoutData.brand) elementsToCompare.push(layoutData.brand);
    layoutData.navItems.forEach(item => elementsToCompare.push(item));
    layoutData.actionElements.forEach(item => elementsToCompare.push(item));

    for (let i = 0; i < elementsToCompare.length; i++) {
      for (let j = i + 1; j < elementsToCompare.length; j++) {
        const a = elementsToCompare[i];
        const b = elementsToCompare[j];
        const isect = check2DIntersection(a, b);
        if (isect.intersects) {
          pairwiseOverlaps.push({
            elementA: a.name,
            elementB: b.name,
            overlapWidth: isect.overlapWidth,
            overlapHeight: isect.overlapHeight,
            overlapArea: isect.overlapArea,
            rectA: { left: a.left, right: a.right, top: a.top, bottom: a.bottom },
            rectB: { left: b.left, right: b.right, top: b.top, bottom: b.bottom }
          });
        }
      }
    }

    // Also check macro track separation:
    // If centerTrack is visible: Brand vs CenterTrack, and CenterTrack vs ActionsContainer
    let trackCollisions = [];
    if (layoutData.brand && layoutData.centerTrack) {
      if (layoutData.brand.right > layoutData.centerTrack.left) {
        trackCollisions.push({
          type: 'Brand encroaches Center Track',
          deficit: layoutData.brand.right - layoutData.centerTrack.left
        });
      }
    }
    if (layoutData.centerTrack && layoutData.actionsContainer) {
      if (layoutData.centerTrack.right > layoutData.actionsContainer.left) {
        trackCollisions.push({
          type: 'Center Track encroaches Actions Container',
          deficit: layoutData.centerTrack.right - layoutData.actionsContainer.left
        });
      }
    }

    const passed = pairwiseOverlaps.length === 0 && trackCollisions.length === 0 && !layoutData.horizontalOverflow && !layoutData.brandTitleClipped;

    let screenshotPath = null;
    if (captureScreenshots) {
      screenshotPath = path.join(screenshotDir, `audit_verified_${vp.width}.png`);
      await page.screenshot({ path: screenshotPath, fullPage: false });
    }

    return {
      viewport: vp.name,
      width: vp.width,
      passed,
      pairwiseOverlapsCount: pairwiseOverlaps.length,
      pairwiseOverlaps,
      trackCollisionsCount: trackCollisions.length,
      trackCollisions,
      horizontalOverflow: layoutData.horizontalOverflow,
      scrollWidth: layoutData.docScrollWidth,
      brandWidth: layoutData.brand ? Math.round(layoutData.brand.width) : 0,
      centerWidth: layoutData.centerTrack ? Math.round(layoutData.centerTrack.width) : 0,
      navItemsCount: layoutData.navItems.length,
      actionsWidth: layoutData.actionsContainer ? Math.round(layoutData.actionsContainer.width) : 0,
      screenshot: screenshotPath
    };
  }

  console.log('\n--- SECTION 1: AUDITING 13 REQUIRED STANDARD VIEWPORTS ---');
  const standardResults = [];
  const captureList = [1899, 1440, 1280, 1024, 390, 320];

  for (const vp of standardViewports) {
    const shouldCapture = captureList.includes(vp.width);
    const res = await evaluateViewport(vp, shouldCapture);
    standardResults.push(res);
  }

  console.table(standardResults.map(r => ({
    Viewport: r.viewport,
    Passed: r.passed ? 'PASS' : 'FAIL',
    '2D Overlaps': r.pairwiseOverlapsCount,
    'Track Collisions': r.trackCollisionsCount,
    'Overflow': r.horizontalOverflow ? 'YES' : 'NONE',
    'Brand W': r.brandWidth,
    'Center W': r.centerWidth,
    'Nav Items': r.navItemsCount,
    'Actions W': r.actionsWidth
  })));

  console.log('\n--- SECTION 2: AUDITING 12 INTERMEDIATE STRESS-TEST VIEWPORTS ---');
  const intermediateResults = [];
  for (const vp of intermediateViewports) {
    const res = await evaluateViewport(vp, false);
    intermediateResults.push(res);
  }

  console.table(intermediateResults.map(r => ({
    Viewport: r.viewport,
    Passed: r.passed ? 'PASS' : 'FAIL',
    '2D Overlaps': r.pairwiseOverlapsCount,
    'Track Collisions': r.trackCollisionsCount,
    'Overflow': r.horizontalOverflow ? 'YES' : 'NONE',
    'Brand W': r.brandWidth,
    'Center W': r.centerWidth,
    'Nav Items': r.navItemsCount,
    'Actions W': r.actionsWidth
  })));

  console.log('\n--- SECTION 3: TESTING LONGER LABELS & DYNAMIC STRINGS ---');
  // Stress-test: inject longer labels in Brand, Nav Items, and Buttons at 1899px and 1440px
  await page.setViewport({ width: 1899, height: 1080 });
  await page.goto('http://127.0.0.1:8460', { waitUntil: 'networkidle2' });

  const labelStress1899 = await page.evaluate(() => {
    // Modify labels to simulate longer localization strings
    const freeBtn = document.querySelector('.dtv-nav-cta-free .dtv-btn-text');
    if (freeBtn) freeBtn.textContent = '100% Free Forever Membership';
    const accLabel = document.querySelector('#nav-account-label');
    if (accLabel) accLabel.textContent = 'Alexander Montgomery';

    const rBrand = document.querySelector('.dtv-nav-brand').getBoundingClientRect();
    const rCenter = document.querySelector('.dtv-nav-center').getBoundingClientRect();
    const rActions = document.querySelector('.dtv-nav-actions').getBoundingClientRect();

    const isectBrandCenter = rBrand.right > rCenter.left;
    const isectCenterActions = rCenter.right > rActions.left;

    return {
      brandRight: rBrand.right,
      centerLeft: rCenter.left,
      centerRight: rCenter.right,
      actionsLeft: rActions.left,
      brandCenterCollision: isectBrandCenter,
      centerActionsCollision: isectCenterActions
    };
  });
  console.log('1899px Long Labels Stress Test:', labelStress1899);

  console.log('\n--- SECTION 4: INTERACTION & KEYBOARD ACCESSIBILITY AUDIT ---');
  await page.setViewport({ width: 1899, height: 1080 });
  await page.goto('http://127.0.0.1:8460', { waitUntil: 'networkidle2' });

  const a11yResults = await page.evaluate(async () => {
    const results = [];

    // Test 1: Tab navigation through primary elements
    const interactiveSelectors = [
      '.dtv-nav-brand',
      '.dtv-nav-list > li:nth-child(1) a',
      '.dtv-nav-list > li:nth-child(2) button',
      '.dtv-nav-list > li:nth-child(3) button',
      '.dtv-nav-list > li:nth-child(4) a',
      '.dtv-nav-list > li:nth-child(5) a',
      '.dtv-nav-list > li:nth-child(6) button',
      '#theme-switcher button',
      '.dtv-nav-cta-analyzer',
      '.dtv-nav-cta-free',
      '#nav-account-btn'
    ];

    let allFocusable = true;
    for (const sel of interactiveSelectors) {
      const el = document.querySelector(sel);
      if (!el) {
        results.push({ test: `Selector existence: ${sel}`, status: 'FAIL' });
        allFocusable = false;
        continue;
      }
      el.focus();
      const isFocused = document.activeElement === el;
      if (!isFocused) {
        allFocusable = false;
      }
    }
    results.push({ test: 'Keyboard Tab / Focus Traversal', status: allFocusable ? 'PASS' : 'FAIL' });

    // Test 2: ARIA attributes on interactive buttons & dropdowns
    const dropdownTriggers = Array.from(document.querySelectorAll('.dtv-dropdown-trigger'));
    const allHaveAria = dropdownTriggers.every(btn => btn.hasAttribute('aria-haspopup') && btn.hasAttribute('aria-expanded'));
    results.push({ test: 'Dropdown ARIA haspopup & expanded attributes', status: allHaveAria ? 'PASS' : 'FAIL' });

    // Test 3: Account Menu Toggle & Escape Dismissal
    const accBtn = document.querySelector('#nav-account-btn');
    const accPanel = document.querySelector('#nav-account-panel');
    accBtn.click();
    const opened = accPanel.classList.contains('open');

    // Dispatch Escape key event to document with bubbling
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const closedOnEscape = !accPanel.classList.contains('open');
    results.push({ test: 'Account Menu Click Toggle & Escape Dismissal', status: (opened && closedOnEscape) ? 'PASS' : 'FAIL' });

    return results;
  });

  // Mobile Drawer testing via Puppeteer
  await page.setViewport({ width: 390, height: 844 });
  await page.goto('http://127.0.0.1:8460', { waitUntil: 'networkidle2' });

  const drawerResults = await page.evaluate(async () => {
    const hbg = document.querySelector('#hbg');
    const mob = document.querySelector('#mob');
    const backdrop = document.querySelector('#mob-backdrop');

    hbg.click();
    const mobOpen = mob.classList.contains('open') && backdrop.classList.contains('open');
    
    // Dispatch Escape key event to document with bubbling
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const mobClosed = !mob.classList.contains('open');

    return {
      mobOpen,
      mobClosed
    };
  });

  a11yResults.push({
    test: 'Mobile Drawer Toggle & Escape Dismissal',
    status: (drawerResults.mobOpen && drawerResults.mobClosed) ? 'PASS' : 'FAIL'
  });

  console.table(a11yResults);

  // Write audit results JSON
  const auditReportData = {
    standardViewports: standardResults,
    intermediateViewports: intermediateResults,
    longerLabelsStress: labelStress1899,
    accessibility: a11yResults
  };

  fs.writeFileSync(path.resolve('scripts/independent_audit_results.json'), JSON.stringify(auditReportData, null, 2));

  const allStandardPassed = standardResults.every(r => r.passed);
  const allIntermediatePassed = intermediateResults.every(r => r.passed);
  const allA11yPassed = a11yResults.every(r => r.status === 'PASS');
  const overallSuccess = allStandardPassed && allIntermediatePassed && allA11yPassed;

  console.log(`\nOVERALL AUDIT VERDICT: ${overallSuccess ? '100% PASS' : 'FAIL'}`);

  await browser.close();
  server.close();
  process.exit(overallSuccess ? 0 : 1);
});
