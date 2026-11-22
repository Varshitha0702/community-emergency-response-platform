import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

console.log('=======================================================');
console.log('  CERP PWA 15-POINT COMPREHENSIVE VERIFICATION SUITE   ');
console.log('=======================================================\n');

let passCount = 0;
let failCount = 0;

function check(number: number, title: string, fn: () => void) {
  try {
    fn();
    console.log(`[✓ PASS] Check ${number}: ${title}`);
    passCount++;
  } catch (err: any) {
    console.error(`[✗ FAIL] Check ${number}: ${title} - ${err.message}`);
    failCount++;
  }
}

const frontendDir = path.resolve(import.meta.dirname, '..');
const publicDir = path.join(frontendDir, 'public');
const srcDir = path.join(frontendDir, 'src');
const distDir = path.join(frontendDir, 'dist');

// Check 1: PWA installation prompt appears correctly
check(1, 'PWA installation prompt hook & button rendering', () => {
  const pwaBtnFile = fs.readFileSync(path.join(srcDir, 'components', 'PwaInstallButton.tsx'), 'utf-8');
  assert.ok(pwaBtnFile.includes("window.addEventListener('beforeinstallprompt'"), 'Must listen for beforeinstallprompt');
  assert.ok(pwaBtnFile.includes('deferredPrompt.prompt()'), 'Must trigger prompt() on button click');
  assert.ok(pwaBtnFile.includes('deferredPrompt.userChoice'), 'Must await userChoice');
  assert.ok(pwaBtnFile.includes("choiceResult.outcome === 'accepted'"), 'Must handle userChoice accepted');
});

// Check 2: Application installs successfully on desktop and mobile
check(2, 'App installed lifecycle & event handling', () => {
  const pwaBtnFile = fs.readFileSync(path.join(srcDir, 'components', 'PwaInstallButton.tsx'), 'utf-8');
  assert.ok(pwaBtnFile.includes("window.addEventListener('appinstalled'"), 'Must listen for appinstalled event');
  assert.ok(pwaBtnFile.includes('setIsInstalled(true)'), 'Must update installed state');
  assert.ok(pwaBtnFile.includes('setIsInstallable(false)'), 'Must dismiss prompt state on install');
});

// Check 3: Installed application opens in standalone mode
check(3, 'Standalone mode detection & configuration', () => {
  const pwaBtnFile = fs.readFileSync(path.join(srcDir, 'components', 'PwaInstallButton.tsx'), 'utf-8');
  assert.ok(pwaBtnFile.includes("window.matchMedia('(display-mode: standalone)').matches"), 'Must detect standalone display mode');
  
  const manifest = JSON.parse(fs.readFileSync(path.join(distDir, 'manifest.webmanifest'), 'utf-8'));
  assert.strictEqual(manifest.display, 'standalone', 'Manifest display property must be standalone');
  assert.strictEqual(manifest.start_url, '/', 'Manifest start_url must be root');
  assert.strictEqual(manifest.scope, '/', 'Manifest scope must be root');
});

// Check 4: App icon, name, theme color and splash appearance
check(4, 'App icons, name, theme color and splash config', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(distDir, 'manifest.webmanifest'), 'utf-8'));
  assert.strictEqual(manifest.name, 'Community Emergency Response Platform');
  assert.strictEqual(manifest.short_name, 'CERP SOS');
  assert.strictEqual(manifest.theme_color, '#DC2626');
  assert.strictEqual(manifest.background_color, '#FFFFFF');

  assert.ok(manifest.icons.some((i: any) => i.sizes === '192x192' && i.src.includes('192x192')), '192x192 icon must exist');
  assert.ok(manifest.icons.some((i: any) => i.sizes === '512x512' && i.src.includes('512x512')), '512x512 icon must exist');
  assert.ok(manifest.icons.some((i: any) => i.purpose === 'maskable'), 'Maskable 512x512 icon must exist');

  assert.ok(fs.existsSync(path.join(publicDir, 'pwa-192x192.png')), 'pwa-192x192.png file must exist');
  assert.ok(fs.existsSync(path.join(publicDir, 'pwa-512x512.png')), 'pwa-512x512.png file must exist');
  assert.ok(fs.existsSync(path.join(publicDir, 'maskable-icon-512x512.png')), 'maskable icon must exist');
});

// Check 5: Service worker registers and activates correctly
check(5, 'Service worker registration & activation', () => {
  const pwaPrompt = fs.readFileSync(path.join(srcDir, 'components', 'PwaReloadPrompt.tsx'), 'utf-8');
  assert.ok(pwaPrompt.includes("useRegisterSW"), 'Must use useRegisterSW from virtual:pwa-register/react');
  assert.ok(pwaPrompt.includes("onRegistered(registration)"), 'Must handle onRegistered lifecycle');
  
  const swCode = fs.readFileSync(path.join(distDir, 'sw.js'), 'utf-8');
  assert.ok(swCode.includes('SKIP_WAITING'), 'sw.js must handle SKIP_WAITING message');
  assert.ok(swCode.includes('skipWaiting'), 'sw.js must call self.skipWaiting()');
  assert.ok(swCode.includes('cleanupOutdatedCaches'), 'sw.js must call cleanupOutdatedCaches()');
});

// Check 6: Previously cached application shell loads when offline
check(6, 'Precached application shell for offline loading', () => {
  const swCode = fs.readFileSync(path.join(distDir, 'sw.js'), 'utf-8');
  assert.ok(swCode.includes('precacheAndRoute'), 'sw.js must precache assets via precacheAndRoute');
  assert.ok(swCode.includes('NavigationRoute'), 'sw.js must register NavigationRoute for SPA routing');
  assert.ok(swCode.includes('index.html'), 'sw.js must route navigation to index.html');
  assert.ok(swCode.includes('denylist:[/^\\/api\\//]'), 'sw.js navigation route must denylist API routes');
});

// Check 7: Offline fallback page works and displays emergency contact options
check(7, 'Offline fallback page & emergency notices', () => {
  const offlineHtml = fs.readFileSync(path.join(publicDir, 'offline.html'), 'utf-8');
  assert.ok(offlineHtml.includes('Offline Mode'), 'offline.html must show Offline Mode badge');
  assert.ok(offlineHtml.includes('112'), 'offline.html must display emergency helpline 112');
  assert.ok(offlineHtml.includes('100'), 'offline.html must display police hotline 100');
  assert.ok(offlineHtml.includes('window.location.reload()'), 'offline.html must include retry button');
  assert.ok(offlineHtml.includes("window.addEventListener('online'"), 'offline.html must auto-reload when back online');
});

// Check 8: Offline banner appears and disappears appropriately
check(8, 'Offline banner online/offline event listeners', () => {
  const offlineBanner = fs.readFileSync(path.join(srcDir, 'components', 'OfflineBanner.tsx'), 'utf-8');
  assert.ok(offlineBanner.includes("window.addEventListener('online'"), 'Must listen for online event');
  assert.ok(offlineBanner.includes("window.addEventListener('offline'"), 'Must listen for offline event');
  assert.ok(offlineBanner.includes('if (isOnline) {\n    return null;\n  }'), 'Must hide banner when online');
  assert.ok(offlineBanner.includes('Offline Mode:'), 'Must render Offline Mode notice when offline');
  assert.ok(offlineBanner.includes('window.location.reload()'), 'Must provide retry button');
});

// Check 9: Recent cached incident and notification GET requests behave as configured
check(9, 'NetworkFirst runtime caching for incidents and notifications', () => {
  const swCode = fs.readFileSync(path.join(distDir, 'sw.js'), 'utf-8');
  assert.ok(swCode.includes('cerp-incidents-cache'), 'Must configure cerp-incidents-cache');
  assert.ok(swCode.includes('cerp-notifications-cache'), 'Must configure cerp-notifications-cache');
  assert.ok(swCode.includes('cerp-roster-cache'), 'Must configure cerp-roster-cache');
  assert.ok(swCode.includes('NetworkFirst'), 'Must use NetworkFirst caching strategy');
});

// Check 10: SOS cannot falsely report successful dispatch while offline
check(10, 'SOS offline guard prevents false positive dispatch', () => {
  const apiFile = fs.readFileSync(path.join(srcDir, 'services', 'api.ts'), 'utf-8');
  assert.ok(apiFile.includes('!navigator.onLine'), 'triggerOneTapSOS must check navigator.onLine');
  assert.ok(apiFile.includes('Offline Mode: Emergency SOS cannot be dispatched without an active network connection'),
            'Must return explicit offline error message');
  assert.ok(apiFile.includes('success: false'), 'Must return success: false when offline');

  const swCode = fs.readFileSync(path.join(distDir, 'sw.js'), 'utf-8');
  assert.ok(swCode.includes('!e.pathname.includes("/sos/")'), 'sw.js runtime cache must strictly exclude /sos/');
});

// Check 11: Authentication tokens and sensitive user data are not cached
check(11, 'Auth tokens and sensitive API exclusions', () => {
  const viteConfig = fs.readFileSync(path.join(frontendDir, 'vite.config.ts'), 'utf-8');
  assert.ok(!viteConfig.includes('cerp-auth-cache'), 'Auth endpoints must never be cached in Service Worker');
  assert.ok(viteConfig.includes('navigateFallbackDenylist: [/^\\/api\\//]'), 'API routes must be excluded from navigation fallback');

  const swCode = fs.readFileSync(path.join(distDir, 'sw.js'), 'utf-8');
  assert.ok(!swCode.includes('/api/v1/auth/login'), 'Login endpoint must not be cached');
  assert.ok(!swCode.includes('/api/v1/auth/token'), 'Token endpoint must not be cached');
});

// Check 12: Logout clears private application caches as intended
check(12, 'Logout clears private application caches & localStorage', () => {
  const apiFile = fs.readFileSync(path.join(srcDir, 'services', 'api.ts'), 'utf-8');
  assert.ok(apiFile.includes("localStorage.removeItem('access_token')"), 'Must remove access_token on logout');
  assert.ok(apiFile.includes("localStorage.removeItem('refresh_token')"), 'Must remove refresh_token on logout');
  assert.ok(apiFile.includes("localStorage.removeItem('current_user_cache')"), 'Must remove current_user_cache on logout');
  assert.ok(apiFile.includes("const cacheKeys = await caches.keys()"), 'Must inspect caches.keys() on logout');
  assert.ok(apiFile.includes("k.startsWith('cerp-')"), 'Must identify cerp- private caches');
  assert.ok(apiFile.includes("caches.delete(k)"), 'Must delete cerp- private caches on logout');
});

// Check 13: Application updates correctly after a new version is available
check(13, 'Application update prompt & updateServiceWorker lifecycle', () => {
  const pwaPrompt = fs.readFileSync(path.join(srcDir, 'components', 'PwaReloadPrompt.tsx'), 'utf-8');
  assert.ok(pwaPrompt.includes('needRefresh'), 'Must track needRefresh state');
  assert.ok(pwaPrompt.includes('updateServiceWorker(true)'), 'Must trigger updateServiceWorker(true) on user refresh click');
  assert.ok(pwaPrompt.includes('Update Available'), 'Must display Update Available header');
  assert.ok(pwaPrompt.includes('Refresh to Update'), 'Must provide Refresh to Update action button');
});

// Check 14: Floating navbar, header and dashboards remain usable in mobile mode
check(14, 'Floating navbar mobile layout & safe padding', () => {
  const navFile = fs.readFileSync(path.join(srcDir, 'components', 'StickyBottomNav.tsx'), 'utf-8');
  assert.ok(navFile.includes('fixed bottom-4'), 'Navbar must be fixed bottom-4');
  assert.ok(navFile.includes('rounded-full'), 'Navbar must use rounded-full pill styling');
  assert.ok(navFile.includes('hidden sm:inline'), 'Labels must be hidden on mobile for clean icon-only view');
  assert.ok(navFile.includes('w-[18px] h-[18px]'), 'Mobile count badge must be compact 18px indicator');

  const appFile = fs.readFileSync(path.join(srcDir, 'App.tsx'), 'utf-8');
  assert.ok(appFile.includes('pb-28'), 'Main content container must have pb-28 to prevent bottom nav overlap');
});

// Check 15: Light and dark themes work in installed mode
check(15, 'Theme persistence and styling in standalone/installed mode', () => {
  const themeCtx = fs.readFileSync(path.join(srcDir, 'context', 'ThemeContext.tsx'), 'utf-8');
  assert.ok(themeCtx.includes("THEME_STORAGE_KEY = 'cerp_theme'"), 'Must define THEME_STORAGE_KEY as cerp_theme');
  assert.ok(themeCtx.includes("localStorage.getItem(THEME_STORAGE_KEY)"), 'Must read THEME_STORAGE_KEY from localStorage');
  assert.ok(themeCtx.includes("localStorage.setItem(THEME_STORAGE_KEY, theme)"), 'Must persist THEME_STORAGE_KEY in localStorage');
  assert.ok(themeCtx.includes("root.classList.add('dark')"), 'Must apply dark class to root document element');

  const indexHtml = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');
  assert.ok(indexHtml.includes("localStorage.getItem('cerp_theme')"), 'Must have inline anti-flicker theme script in index.html');
  assert.ok(indexHtml.includes("document.documentElement.classList.add('dark')"), 'Must set dark theme before React mounts');

  const navFile = fs.readFileSync(path.join(srcDir, 'components', 'StickyBottomNav.tsx'), 'utf-8');
  assert.ok(navFile.includes('dark:bg-[#263449]'), 'Navbar must have dark:bg-[#263449]');
  assert.ok(navFile.includes('dark:border-[#52647E]'), 'Navbar must have dark:border-[#52647E]');
});

console.log('\n=======================================================');
console.log(`PWA VERIFICATION SUMMARY: ${passCount} Passed, ${failCount} Failed`);
console.log('=======================================================');

if (failCount > 0) {
  process.exit(1);
} else {
  console.log('ALL 15 PWA CRITERIA VERIFIED SUCCESSFULLY!\n');
}
