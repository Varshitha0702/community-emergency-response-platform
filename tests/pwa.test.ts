import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

console.log('--- Running Milestone 3 PWA Automated Verification Suite ---');

// 1. Verify Public Icon & Fallback Assets Exist
const publicDir = path.resolve('public');
assert.ok(fs.existsSync(publicDir), 'public/ directory must exist');

const expectedFiles = [
  'pwa-192x192.png',
  'pwa-512x512.png',
  'maskable-icon-512x512.png',
  'apple-touch-icon.png',
  'favicon-32x32.png',
  'favicon.svg',
  'offline.html',
];

for (const file of expectedFiles) {
  const filePath = path.join(publicDir, file);
  assert.ok(fs.existsSync(filePath), `File public/${file} must exist`);
  const stat = fs.statSync(filePath);
  assert.ok(stat.size > 0, `File public/${file} must not be empty`);
}
console.log('✓ Public PWA assets and icons exist and are non-empty');

// 2. Validate Offline Fallback HTML
const offlineHtml = fs.readFileSync(path.join(publicDir, 'offline.html'), 'utf-8');
assert.ok(offlineHtml.includes('Offline Mode'), 'offline.html must indicate offline status');
assert.ok(offlineHtml.includes('112'), 'offline.html must provide emergency hotline number 112');
assert.ok(offlineHtml.includes('window.location.reload()'), 'offline.html must have reload button');
assert.ok(offlineHtml.includes("window.addEventListener('online'"), 'offline.html must have auto-reconnect listener');
console.log('✓ Offline fallback page (public/offline.html) validated with emergency safety notices');

// 3. Verify Dist Build Outputs (Manifest, Service Worker)
const distDir = path.resolve('dist');
if (fs.existsSync(distDir)) {
  const manifestPath = path.join(distDir, 'manifest.webmanifest');
  assert.ok(fs.existsSync(manifestPath), 'dist/manifest.webmanifest must exist after build');

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
  assert.strictEqual(manifest.name, 'Community Emergency Response Platform');
  assert.strictEqual(manifest.short_name, 'CERP SOS');
  assert.strictEqual(manifest.display, 'standalone');
  assert.strictEqual(manifest.theme_color, '#DC2626');
  assert.strictEqual(manifest.background_color, '#FFFFFF');
  assert.strictEqual(manifest.start_url, '/');
  assert.strictEqual(manifest.scope, '/');

  assert.ok(Array.isArray(manifest.icons), 'Manifest must contain icons array');
  assert.ok(manifest.icons.some((i: any) => i.sizes === '192x192'), 'Manifest must have 192x192 icon');
  assert.ok(manifest.icons.some((i: any) => i.sizes === '512x512'), 'Manifest must have 512x512 icon');
  assert.ok(manifest.icons.some((i: any) => i.purpose === 'maskable'), 'Manifest must have maskable icon');
  console.log('✓ Web App Manifest validated with name, theme, standalone display, and required icons');

  const swPath = path.join(distDir, 'sw.js');
  assert.ok(fs.existsSync(swPath), 'dist/sw.js must exist after build');
  const swCode = fs.readFileSync(swPath, 'utf-8');
  assert.ok(swCode.includes('precacheAndRoute'), 'sw.js must contain precacheAndRoute for app shell');
  assert.ok(swCode.includes('NetworkFirst'), 'sw.js must contain NetworkFirst caching strategy');
  assert.ok(swCode.includes('cerp-incidents-cache'), 'sw.js must cache incidents in cerp-incidents-cache');
  assert.ok(swCode.includes('cerp-notifications-cache'), 'sw.js must cache notifications in cerp-notifications-cache');
  assert.ok(swCode.includes('!e.pathname.includes("/sos/")'), 'sw.js must exclude SOS endpoints from cache');
  console.log('✓ Service Worker (dist/sw.js) validated with Workbox precaching and Network-First rules');
}

// 4. Verify index.html PWA tags
const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf-8');
assert.ok(indexHtml.includes('<meta name="theme-color" content="#DC2626"'), 'index.html must have theme-color meta tag');
assert.ok(indexHtml.includes('apple-touch-icon'), 'index.html must have apple-touch-icon');
assert.ok(indexHtml.includes('apple-mobile-web-app-capable'), 'index.html must have apple-mobile-web-app-capable');
console.log('✓ index.html validated with PWA meta tags');

console.log('--- All Milestone 3 PWA Automated Verification Tests Passed! ---');
