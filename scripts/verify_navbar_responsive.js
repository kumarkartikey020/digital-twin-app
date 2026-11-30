const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const PORT = 8444;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const SCREENSHOT_DIR = 'C:\\Users\\Kumar Kartikey\\.gemini\\antigravity\\brain\\da9baeb8-dc88-4993-be71-0a001ff053d3\\screenshots';

const MIME_TYPES = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2'
};

function startServer() {
    return new Promise((resolve, reject) => {
        const server = http.createServer((req, res) => {
            let reqPath = decodeURI(req.url.split('?')[0]);
            if (reqPath === '/') reqPath = '/index.html';
            let filePath = path.join(PUBLIC_DIR, reqPath);

            // Handle clean URLs
            if (!fs.existsSync(filePath) && fs.existsSync(filePath + '.html')) {
                filePath = filePath + '.html';
            } else if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
                if (fs.existsSync(path.join(filePath, 'index.html'))) {
                    filePath = path.join(filePath, 'index.html');
                }
            }

            if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
                res.writeHead(404, { 'Content-Type': 'text/plain' });
                res.end('404 Not Found: ' + reqPath);
                return;
            }

            const ext = path.extname(filePath).toLowerCase();
            const mime = MIME_TYPES[ext] || 'application/octet-stream';
            res.writeHead(200, { 'Content-Type': mime });
            fs.createReadStream(filePath).pipe(res);
        });

        server.listen(PORT, '127.0.0.1', () => {
            resolve(server);
        });
        server.on('error', reject);
    });
}

const BREAKPOINTS = [
    { name: 'Desktop Large', width: 1920, height: 1080 },
    { name: 'Desktop Medium', width: 1600, height: 900 },
    { name: 'Laptop / Desktop', width: 1440, height: 900 },
    { name: 'Compact Laptop', width: 1366, height: 768 },
    { name: 'Compact Desktop', width: 1280, height: 800 },
    { name: 'Tablet Landscape', width: 1024, height: 768 },
    { name: 'Tablet Portrait', width: 768, height: 1024 },
    { name: 'Mobile Large (iPhone Pro Max)', width: 430, height: 932 },
    { name: 'Mobile Standard (iPhone)', width: 390, height: 844 },
    { name: 'Mobile Medium (iPhone SE)', width: 375, height: 667 },
    { name: 'Mobile Minimum', width: 320, height: 568 }
];

async function run() {
    console.log('Starting local HTTP server...');
    const server = await startServer();
    console.log(`Server running at http://127.0.0.1:${PORT}`);

    console.log('Launching headless browser...');
    const browser = await puppeteer.launch({
        headless: 'new',
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    const results = [];
    let hasFailure = false;

    try {
        const page = await browser.newPage();

        for (const bp of BREAKPOINTS) {
            console.log(`\n========================================`);
            console.log(`Testing Breakpoint: ${bp.name} (${bp.width}x${bp.height})`);
            console.log(`========================================`);

            await page.setViewport({ width: bp.width, height: bp.height });
            await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'domcontentloaded' });
            await page.waitForSelector('#nav', { timeout: 5000 });
            // Brief wait for any transitions/fonts
            await new Promise(r => setTimeout(r, 400));

            const metrics = await page.evaluate(() => {
                const docScrollWidth = document.documentElement.scrollWidth;
                const bodyScrollWidth = document.body.scrollWidth;
                const innerWidth = window.innerWidth;
                const nav = document.getElementById('nav');
                const navRect = nav ? nav.getBoundingClientRect() : null;
                const brand = document.querySelector('.dtv-nav-brand, .logo-modern');
                const brandRect = brand ? brand.getBoundingClientRect() : null;
                const center = document.querySelector('.dtv-nav-center, #nav-center-links');
                const centerStyle = center ? window.getComputedStyle(center) : null;
                const hbg = document.getElementById('hbg');
                const hbgStyle = hbg ? window.getComputedStyle(hbg) : null;
                const actions = document.querySelector('.dtv-nav-actions, .nav-actions-modern');
                const actionsStyle = actions ? window.getComputedStyle(actions) : null;
                const themeBtn = document.getElementById('theme-switcher');
                const themeBtnStyle = themeBtn ? window.getComputedStyle(themeBtn) : null;
                const accountBtn = document.getElementById('nav-account-btn');
                const accountBtnStyle = accountBtn ? window.getComputedStyle(accountBtn) : null;
                const freeBtn = document.querySelector('.dtv-nav-cta-free');
                const freeBtnStyle = freeBtn ? window.getComputedStyle(freeBtn) : null;
                const analyzerBtn = document.querySelector('.dtv-nav-cta-analyzer');
                const analyzerBtnStyle = analyzerBtn ? window.getComputedStyle(analyzerBtn) : null;

                return {
                    docScrollWidth,
                    bodyScrollWidth,
                    innerWidth,
                    hasHorizontalScroll: docScrollWidth > innerWidth || bodyScrollWidth > innerWidth,
                    navWidth: navRect ? Math.round(navRect.width) : 0,
                    navHeight: navRect ? Math.round(navRect.height) : 0,
                    brandWidth: brandRect ? Math.round(brandRect.width) : 0,
                    centerVisible: centerStyle && centerStyle.display !== 'none',
                    hbgVisible: hbgStyle && hbgStyle.display !== 'none',
                    actionsVisible: actionsStyle && actionsStyle.display !== 'none',
                    themeBtnVisible: themeBtnStyle && themeBtnStyle.display !== 'none',
                    accountBtnVisible: accountBtnStyle && accountBtnStyle.display !== 'none',
                    freeBtnVisible: freeBtnStyle && freeBtnStyle.display !== 'none',
                    analyzerBtnVisible: analyzerBtnStyle && analyzerBtnStyle.display !== 'none'
                };
            });

            console.log(`- Document Scroll Width: ${metrics.docScrollWidth}px (Window: ${metrics.innerWidth}px)`);
            console.log(`- Horizontal Overflow: ${metrics.hasHorizontalScroll ? 'FAIL ❌' : 'PASS ✅'}`);
            console.log(`- Nav Box: ${metrics.navWidth}x${metrics.navHeight}px`);
            console.log(`- Center Nav: ${metrics.centerVisible ? 'VISIBLE' : 'HIDDEN'}`);
            console.log(`- Hamburger (#hbg): ${metrics.hbgVisible ? 'VISIBLE' : 'HIDDEN'}`);
            console.log(`- Account Avatar: ${metrics.accountBtnVisible ? 'VISIBLE' : 'HIDDEN'}`);
            console.log(`- Theme Toggle: ${metrics.themeBtnVisible ? 'VISIBLE' : 'HIDDEN'}`);

            if (metrics.hasHorizontalScroll) {
                console.error(`❌ CRITICAL OVERFLOW at ${bp.width}px! docScrollWidth=${metrics.docScrollWidth} > innerWidth=${metrics.innerWidth}`);
                hasFailure = true;
            }

            // Expected responsive rules validation
            if (bp.width >= 1280) {
                if (!metrics.centerVisible) {
                    console.error(`❌ Desktop nav center should be VISIBLE at ${bp.width}px`);
                    hasFailure = true;
                }
                if (metrics.hbgVisible) {
                    console.error(`❌ Hamburger should be HIDDEN on desktop at ${bp.width}px`);
                    hasFailure = true;
                }
                if (!metrics.freeBtnVisible) {
                    console.error(`❌ Free Forever CTA button should be VISIBLE at ${bp.width}px`);
                    hasFailure = true;
                }
            } else if (bp.width <= 1024) {
                if (metrics.centerVisible) {
                    console.error(`❌ Desktop nav center should be HIDDEN at ${bp.width}px`);
                    hasFailure = true;
                }
                if (!metrics.hbgVisible) {
                    console.error(`❌ Hamburger should be VISIBLE on tablet/mobile at ${bp.width}px`);
                    hasFailure = true;
                }
            }

            // Take main navbar screenshot
            const ssPath = path.join(SCREENSHOT_DIR, `navbar_bp_${bp.width}.png`);
            await page.screenshot({ path: ssPath, clip: { x: 0, y: 0, width: bp.width, height: Math.min(bp.height, 400) } });
            console.log(`- Screenshot captured: navbar_bp_${bp.width}.png`);

            // Interactive Drawer Test on mobile / tablet
            if (bp.width <= 1024) {
                console.log(`- Testing Mobile Drawer Open...`);
                await page.click('#hbg');
                await new Promise(r => setTimeout(r, 400)); // wait for slide-in animation

                const drawerMetrics = await page.evaluate(() => {
                    const mob = document.getElementById('mob');
                    const backdrop = document.getElementById('mob-backdrop');
                    const mobRect = mob ? mob.getBoundingClientRect() : null;
                    const mobOpen = mob && mob.classList.contains('open');
                    const backdropOpen = backdrop && backdrop.classList.contains('open');
                    const bodyOverflow = document.body.style.overflow;
                    return { mobOpen, backdropOpen, bodyOverflow, width: mobRect ? mobRect.width : 0, left: mobRect ? mobRect.left : 0 };
                });

                console.log(`  Drawer Open: ${drawerMetrics.mobOpen ? 'YES ✅' : 'NO ❌'}, Backdrop: ${drawerMetrics.backdropOpen ? 'YES ✅' : 'NO ❌'}, Body Overflow: '${drawerMetrics.bodyOverflow}'`);
                if (!drawerMetrics.mobOpen || !drawerMetrics.backdropOpen) {
                    console.error(`❌ Mobile drawer failed to open at ${bp.width}px`);
                    hasFailure = true;
                }

                // Capture drawer screenshot
                const drawerSsPath = path.join(SCREENSHOT_DIR, `drawer_open_${bp.width}.png`);
                await page.screenshot({ path: drawerSsPath, clip: { x: 0, y: 0, width: bp.width, height: bp.height } });
                console.log(`  Drawer Screenshot captured: drawer_open_${bp.width}.png`);

                // Close drawer via close button or Escape
                const closeBtn = await page.$('.dtv-mob-close');
                if (closeBtn) {
                    await closeBtn.click();
                } else {
                    await page.click('#mob-backdrop');
                }
                await new Promise(r => setTimeout(r, 400));

                const drawerClosed = await page.evaluate(() => {
                    const mob = document.getElementById('mob');
                    return mob && !mob.classList.contains('open');
                });
                console.log(`  Drawer Closed: ${drawerClosed ? 'YES ✅' : 'NO ❌'}`);
                if (!drawerClosed) {
                    console.error(`❌ Mobile drawer failed to close at ${bp.width}px`);
                    hasFailure = true;
                }
            }

            // Interactive Dropdown & Account menu test on 1440px
            if (bp.width === 1440) {
                console.log(`- Testing Account Menu interaction at 1440px...`);
                await page.click('#nav-account-btn');
                await new Promise(r => setTimeout(r, 300));
                const accountPanelOpen = await page.evaluate(() => {
                    const panel = document.getElementById('nav-account-panel');
                    return panel && panel.classList.contains('open') && window.getComputedStyle(panel).display !== 'none';
                });
                console.log(`  Account Panel Open: ${accountPanelOpen ? 'YES ✅' : 'NO ❌'}`);
                const accSsPath = path.join(SCREENSHOT_DIR, `account_dropdown_open_1440.png`);
                await page.screenshot({ path: accSsPath, clip: { x: 0, y: 0, width: bp.width, height: 400 } });

                // Close with Escape key
                await page.keyboard.press('Escape');
                await new Promise(r => setTimeout(r, 200));
                const accountPanelClosed = await page.evaluate(() => {
                    const panel = document.getElementById('nav-account-panel');
                    return panel && !panel.classList.contains('open');
                });
                console.log(`  Account Panel Closed on Escape: ${accountPanelClosed ? 'YES ✅' : 'NO ❌'}`);

                // Dropdown menu test (Student Platform)
                console.log(`- Testing Nav Dropdown interaction (Student Platform)...`);
                const trigger = await page.$('.dtv-dropdown-trigger');
                if (trigger) {
                    await trigger.click();
                    await new Promise(r => setTimeout(r, 300));
                    const menuOpen = await page.evaluate(() => {
                        const d = document.querySelector('.dtv-dropdown');
                        const menu = d ? d.querySelector('.dtv-dropdown-menu') : null;
                        if (!menu) return false;
                        const s = window.getComputedStyle(menu);
                        return s.visibility === 'visible' && s.opacity === '1';
                    });
                    console.log(`  Dropdown Open on Click: ${menuOpen ? 'YES ✅' : 'NO ❌'}`);
                    const ddSsPath = path.join(SCREENSHOT_DIR, `dropdown_open_1440.png`);
                    await page.screenshot({ path: ddSsPath, clip: { x: 0, y: 0, width: bp.width, height: 400 } });

                    await page.keyboard.press('Escape');
                    await new Promise(r => setTimeout(r, 200));
                }
            }

            results.push({
                breakpoint: bp.name,
                width: bp.width,
                height: bp.height,
                metrics
            });
        }

    } finally {
        await browser.close();
        server.close();
    }

    console.log(`\n========================================`);
    console.log(`VERIFICATION SUMMARY: ${hasFailure ? 'FAILED ❌' : 'ALL 11 BREAKPOINTS PASSED 100% ✅'}`);
    console.log(`========================================`);
    if (hasFailure) {
        process.exit(1);
    }
}

run().catch(err => {
    console.error('Fatal Error:', err);
    process.exit(1);
});
