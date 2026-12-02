const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const publicDir = path.join(__dirname, '..', 'public');
const deployPublicDir = path.join(__dirname, '..', 'deploy-digital-twin', 'public');
const distDirs = [
    path.join(publicDir, 'dist'),
    path.join(deployPublicDir, 'dist')
];

// Ensure dist directories exist and clear old hashed files in both public and deploy-digital-twin/public
distDirs.forEach(dir => {
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    fs.readdirSync(dir).forEach(file => {
        if (file.endsWith('.js') || file.endsWith('.css')) {
            fs.unlinkSync(path.join(dir, file));
        }
    });
});

function hashFile(filePath) {
    const contentStr = fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
    const hash = crypto.createHash('md5').update(contentStr, 'utf8').digest('hex').slice(0, 8);
    return hash;
}

const assets = ['app.js', 'ux-engine.js', 'css/main.css', 'js/data/careers.js', 'js/analytics.js', 'js/dtv-student-core.js', 'css/dtv-student.css'];
const manifest = {};

assets.forEach(asset => {
    const originalPath = path.join(publicDir, asset);
    if (fs.existsSync(originalPath)) {
        const hash = hashFile(originalPath);
        const ext = path.extname(asset);
        const name = path.basename(asset, ext);
        const hashedName = `${name}.${hash}${ext}`;
        
        distDirs.forEach(dir => {
            const destPath = path.join(dir, hashedName);
            fs.copyFileSync(originalPath, destPath);
        });
        manifest[asset] = `/dist/${hashedName}`;
        console.log(`Hashed: ${asset} -> ${hashedName}`);
    } else {
        console.warn(`Warning: Asset not found: ${asset}`);
    }
});

// Generate version hash for deployment checking and cache busting
const buildVersion = crypto.randomBytes(8).toString('hex');
const versionPath = path.join(__dirname, '..', 'build-version.json');
fs.writeFileSync(versionPath, JSON.stringify({ version: buildVersion }));
console.log(`Build version generated: ${buildVersion}`);

// Find all HTML files recursively in both public and deploy-digital-twin/public
const directories = [
    publicDir,
    path.join(__dirname, '..', 'deploy-digital-twin', 'public')
];

function getHtmlFilesRecursively(dir) {
    let results = [];
    if (!fs.existsSync(dir)) return results;
    const list = fs.readdirSync(dir);
    list.forEach(file => {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);
        if (stat && stat.isDirectory()) {
            results = results.concat(getHtmlFilesRecursively(filePath));
        } else if (file.endsWith('.html')) {
            results.push(filePath);
        }
    });
    return results;
}

let htmlPaths = [];
directories.forEach(dir => {
    htmlPaths = htmlPaths.concat(getHtmlFilesRecursively(dir));
});

htmlPaths.forEach(indexPath => {
    if (fs.existsSync(indexPath)) {
        let indexHtml = fs.readFileSync(indexPath, 'utf8');
        
        // Replace script src tags with hashed manifest paths plus a cache buster query param
        // For app.js
        indexHtml = indexHtml.replace(/src="\/app\.js(\?[^"]*)?"/g, `src="${manifest['app.js']}?v=${buildVersion}"`);
        indexHtml = indexHtml.replace(/src="\/dist\/app\.js(\?[^"]*)?"/g, `src="${manifest['app.js']}?v=${buildVersion}"`);
        indexHtml = indexHtml.replace(/src="\/dist\/app\.[a-f0-9]+\.js(\?[^"]*)?"/g, `src="${manifest['app.js']}?v=${buildVersion}"`);
        
        // For ux-engine.js
        indexHtml = indexHtml.replace(/src="\/ux-engine\.js(\?[^"]*)?"/g, `src="${manifest['ux-engine.js']}?v=${buildVersion}"`);
        indexHtml = indexHtml.replace(/src="\/dist\/ux-engine\.js(\?[^"]*)?"/g, `src="${manifest['ux-engine.js']}?v=${buildVersion}"`);
        indexHtml = indexHtml.replace(/src="\/dist\/ux-engine\.[a-f0-9]+\.js(\?[^"]*)?"/g, `src="${manifest['ux-engine.js']}?v=${buildVersion}"`);
        
        // For main.css
        if (manifest['css/main.css']) {
            indexHtml = indexHtml.replace(/href="\/css\/main\.css(\?[^"]*)?"/g, `href="${manifest['css/main.css']}?v=${buildVersion}"`);
            indexHtml = indexHtml.replace(/href="\/dist\/main\.css(\?[^"]*)?"/g, `href="${manifest['css/main.css']}?v=${buildVersion}"`);
            indexHtml = indexHtml.replace(/href="\/dist\/main\.[a-f0-9]+\.css(\?[^"]*)?"/g, `href="${manifest['css/main.css']}?v=${buildVersion}"`);
        }
        
        // For careers.js
        if (manifest['js/data/careers.js']) {
            indexHtml = indexHtml.replace(/src="\/js\/data\/careers\.js(\?[^"]*)?"/g, `src="${manifest['js/data/careers.js']}?v=${buildVersion}"`);
            indexHtml = indexHtml.replace(/src="\/dist\/careers\.js(\?[^"]*)?"/g, `src="${manifest['js/data/careers.js']}?v=${buildVersion}"`);
            indexHtml = indexHtml.replace(/src="\/dist\/careers\.[a-f0-9]+\.js(\?[^"]*)?"/g, `src="${manifest['js/data/careers.js']}?v=${buildVersion}"`);
        }

        // For analytics.js
        if (manifest['js/analytics.js']) {
            indexHtml = indexHtml.replace(/src="\/js\/analytics\.js(\?[^"]*)?"/g, `src="${manifest['js/analytics.js']}?v=${buildVersion}"`);
            indexHtml = indexHtml.replace(/src="\/dist\/analytics\.js(\?[^"]*)?"/g, `src="${manifest['js/analytics.js']}?v=${buildVersion}"`);
            indexHtml = indexHtml.replace(/src="\/dist\/analytics\.[a-f0-9]+\.js(\?[^"]*)?"/g, `src="${manifest['js/analytics.js']}?v=${buildVersion}"`);
        }

        // For dtv-student-core.js
        if (manifest['js/dtv-student-core.js']) {
            indexHtml = indexHtml.replace(/src="\/js\/dtv-student-core\.js(\?[^"]*)?"/g, `src="${manifest['js/dtv-student-core.js']}?v=${buildVersion}"`);
            indexHtml = indexHtml.replace(/src="\/dist\/dtv-student-core\.js(\?[^"]*)?"/g, `src="${manifest['js/dtv-student-core.js']}?v=${buildVersion}"`);
            indexHtml = indexHtml.replace(/src="\/dist\/dtv-student-core\.[a-f0-9]+\.js(\?[^"]*)?"/g, `src="${manifest['js/dtv-student-core.js']}?v=${buildVersion}"`);
        }

        // For dtv-student.css
        if (manifest['css/dtv-student.css']) {
            indexHtml = indexHtml.replace(/href="\/css\/dtv-student\.css(\?[^"]*)?"/g, `href="${manifest['css/dtv-student.css']}?v=${buildVersion}"`);
            indexHtml = indexHtml.replace(/href="\/dist\/dtv-student\.css(\?[^"]*)?"/g, `href="${manifest['css/dtv-student.css']}?v=${buildVersion}"`);
            indexHtml = indexHtml.replace(/href="\/dist\/dtv-student\.[a-f0-9]+\.css(\?[^"]*)?"/g, `href="${manifest['css/dtv-student.css']}?v=${buildVersion}"`);
        }
        
        fs.writeFileSync(indexPath, indexHtml);
        console.log(`Updated ${path.basename(indexPath)} with hashed assets and cache buster ?v=${buildVersion}`);
    }
});

// Update Service Worker Cache Name across both public and deploy-digital-twin/public
const swPaths = [
    path.join(publicDir, 'service-worker.js'),
    path.join(deployPublicDir, 'service-worker.js')
];
swPaths.forEach(swPath => {
    if (fs.existsSync(swPath)) {
        let swContent = fs.readFileSync(swPath, 'utf8').replace(/\r\n/g, '\n');
        if (swContent.includes('const CACHE_NAME')) {
            swContent = swContent.replace(/const CACHE_NAME = '[^']+';/, `const CACHE_NAME = 'app-cache-${buildVersion}';`);
        } else {
            swContent = swContent.replace(/\n*\/\/ VERSION:.*$/m, '').trimEnd();
            swContent += `\n\n// VERSION: ${buildVersion}\n`;
        }
        fs.writeFileSync(swPath, swContent, 'utf8');
        console.log(`Updated ${path.relative(path.join(__dirname, '..'), swPath)} with version ${buildVersion}.`);
    }
});

