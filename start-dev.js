import { spawn, spawnSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Detect available Python binary
function getPythonCommand() {
  const isWin = process.platform === 'win32';
  const candidates = [
    path.join(__dirname, 'backend', 'venv', isWin ? 'Scripts/python.exe' : 'bin/python'),
    path.join(__dirname, '..', 'emergency-sos-platform', 'backend', 'venv', isWin ? 'Scripts/python.exe' : 'bin/python'),
    'python',
    'python3',
    'py',
  ];

  for (const candidate of candidates) {
    if (path.isAbsolute(candidate)) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    } else {
      try {
        const test = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
        if (test.status === 0) {
          return candidate;
        }
      } catch {
        // Continue to next candidate
      }
    }
  }
  return isWin ? 'python' : 'python3';
}

const pythonCmd = getPythonCommand();
const managePyPath = path.join(__dirname, 'backend', 'manage.py');
const env = { ...process.env };

console.log(`[DEV RUNNER] Using Python: ${pythonCmd}`);
console.log('[DEV RUNNER] Running database migrations...');

try {
  const migrate = spawnSync(pythonCmd, [managePyPath, 'migrate', '--no-input'], {
    stdio: 'inherit',
    env,
  });
  if (migrate.status !== 0) {
    console.warn('[DEV RUNNER] Warning: Migration exited with status code', migrate.status);
  }
} catch (err) {
  console.warn('[DEV RUNNER] Warning: Migration execution failed:', err instanceof Error ? err.message : String(err));
}

const backendPort = process.env.BACKEND_PORT || process.env.PORT || '8000';
console.log(`[DEV RUNNER] Starting Django backend on 127.0.0.1:${backendPort}...`);
const djangoProcess = spawn(pythonCmd, [managePyPath, 'runserver', `127.0.0.1:${backendPort}`, '--noreload'], {
  stdio: 'inherit',
  env,
});

// Clean up Django on process termination
function cleanup() {
  if (djangoProcess && !djangoProcess.killed) {
    console.log('\n[DEV RUNNER] Stopping Django backend process...');
    try {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/pid', djangoProcess.pid.toString(), '/f', '/t'], { stdio: 'ignore' });
      } else {
        djangoProcess.kill('SIGTERM');
      }
    } catch {
      // Ignore cleanup error
    }
  }
}

process.on('SIGINT', () => {
  cleanup();
  process.exit(0);
});

process.on('SIGTERM', () => {
  cleanup();
  process.exit(0);
});

process.on('exit', () => {
  cleanup();
});

// Start Vite dev server directly via node
const frontendDir = path.join(__dirname, 'frontend');
const viteJs = fs.existsSync(path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js'))
  ? path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js')
  : path.join(__dirname, 'node_modules', 'vite', 'bin', 'vite.js');
const viteArgs = process.argv.slice(2);
if (viteArgs.length === 0) {
  viteArgs.push('--port=5173', '--host=127.0.0.1');
}

console.log('[DEV RUNNER] Starting Vite dev server on http://localhost:5173...');
const viteProcess = spawn(process.execPath, [viteJs, ...viteArgs], {
  stdio: 'inherit',
  cwd: fs.existsSync(frontendDir) ? frontendDir : __dirname,
  env: process.env,
});

viteProcess.on('exit', (code) => {
  cleanup();
  process.exit(code || 0);
});
