import { execSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 3000;
const HUB_URL = `http://127.0.0.1:${PORT}`;
const TARGET_VER = (() => {
  try {
    return String(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version || '7.1.0');
  } catch {
    return '7.1.0';
  }
})();
if (process.stdout && process.stdout.isTTY) {
  process.stdout.write(`\x1b]0;Flow Studio v${TARGET_VER} - Win11 Local Synthesis Hub (127.0.0.1:${PORT})\x07`);
}

function hr() {
  console.log('====================================================================');
}

function openBrowserUrl(url) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', shell: false }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {
    // Ignore browser auto-open failure in headless setups
  }
}

async function probeExistingHub() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1200);
    const resp = await fetch(`${HUB_URL}/api/hub/status`, {
      signal: ctrl.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (resp.ok) {
      const json = await resp.json();
      return { online: true, isFlowStudio: Boolean(json && json.ok), hubVersion: json?.hubVersion || '' };
    }
  } catch {
    // Port not responding to HTTP
  }
  return { online: false, isFlowStudio: false, hubVersion: '' };
}

function tryReleaseStalePortOnWindows(port) {
  if (process.platform !== 'win32') return false;
  try {
    const out = execSync('netstat -ano -p tcp', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const lines = out.split(/\r?\n/);
    const pids = new Set();
    const portRegex = new RegExp(`:${port}\\s+.*LISTENING\\s+(\\d+)`, 'i');
    for (const line of lines) {
      const m = line.match(portRegex);
      if (m && m[1]) {
        const pid = Number(m[1]);
        if (pid > 4 && pid !== process.pid) pids.add(pid);
      }
    }
    let killed = false;
    for (const pid of pids) {
      try {
        const taskOut = execSync(`tasklist /FI "PID eq ${pid}" /FO CSV /NH`, {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        });
        if (/node\.exe/i.test(taskOut)) {
          execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
          killed = true;
        }
      } catch {
        // Ignore permission or exited process errors
      }
    }
    return killed;
  } catch {
    return false;
  }
}

function readCurrentExtensionVer() {
  try {
    const mf = path.join(ROOT, 'chrome-extension-v5', 'manifest.json');
    if (!fs.existsSync(mf)) return '';
    const parsed = JSON.parse(fs.readFileSync(mf, 'utf8'));
    return String(parsed?.version || '');
  } catch {
    return '';
  }
}

function readCurrentDistBuildVer() {
  try {
    const stamp = path.join(ROOT, 'dist', '.flowstudio-build-ver');
    if (!fs.existsSync(stamp)) return '';
    return fs.readFileSync(stamp, 'utf8').trim();
  } catch {
    return '';
  }
}

async function main() {
  if (!fs.existsSync(path.join(ROOT, 'node_modules'))) {
    console.log('[提示] 检测到尚未安装本地依赖，正在自动执行首次环境安装...');
    const { runWin11Setup } = await import('./win11-setup.mjs');
    const ok = await runWin11Setup();
    if (!ok) process.exit(1);
  }

  fs.mkdirSync(path.join(ROOT, 'output'), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'auto_audio'), { recursive: true });

  const localTsxCli = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const localViteCli = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');

  // Always keep chrome-extension-v5 synced with current package.json source (even on direct folder overwrite!)
  if (readCurrentExtensionVer() !== TARGET_VER && fs.existsSync(localTsxCli)) {
    spawnSync(process.execPath, [localTsxCli, 'scripts/export-extension.ts'], {
      cwd: ROOT,
      stdio: 'inherit',
      shell: false,
    });
  }

  // Auto-rebuild dist/ if missing or left over from an older version overwrite
  if (
    (!fs.existsSync(path.join(ROOT, 'dist', 'index.html')) || readCurrentDistBuildVer() !== TARGET_VER) &&
    fs.existsSync(localViteCli)
  ) {
    console.log(`[提示] 正在同步编译 Flow Studio v${TARGET_VER} 前端工作台 (dist/)...`);
    const res = spawnSync(process.execPath, [localViteCli, 'build'], {
      cwd: ROOT,
      stdio: 'inherit',
      shell: false,
    });
    if (res.status === 0) {
      try {
        fs.writeFileSync(path.join(ROOT, 'dist', '.flowstudio-build-ver'), TARGET_VER, 'utf8');
      } catch {
        // ignore
      }
    }
  }

  // Check if an existing Flow Studio Hub is already running on PORT 3000
  const existing = await probeExistingHub();
  if (existing.online && existing.isFlowStudio) {
    if (existing.hubVersion === TARGET_VER) {
      hr();
      console.log(`  [OK] 检测到 Flow Studio v${TARGET_VER} 本地中枢已在后台运行 (${HUB_URL})！`);
      console.log('  正在为您直接打开工作台页面...');
      hr();
      openBrowserUrl(HUB_URL);
      return;
    }
    console.log(`[自愈] 检测到旧版中枢 (v${existing.hubVersion || 'legacy'}) 占用端口 ${PORT}，正在自动热切换至 v${TARGET_VER}...`);
    tryReleaseStalePortOnWindows(PORT);
    await new Promise((r) => setTimeout(r, 700));
  }

  hr();
  console.log(`  Flow Studio v${TARGET_VER} · Win11 本地全自动制片中枢正在启动...`);
  console.log(`  - 本地工作台与 FFmpeg 硬件合成总线: ${HUB_URL}`);
  console.log(`  - 零残留音轨自动挂载仓: ${path.join(ROOT, 'auto_audio')}`);
  console.log(`  - 成片自动落盘文件夹:   ${path.join(ROOT, 'output')}`);
  console.log('  (请保持本窗口在后台开启，关闭本窗口即停止本地合成服务)');
  hr();
  console.log('');

  const env = { ...process.env, NODE_ENV: 'production', PORT: String(PORT) };
  const serverChild = fs.existsSync(localTsxCli)
    ? spawn(process.execPath, [localTsxCli, 'server.ts'], {
        cwd: ROOT,
        env,
        stdio: 'inherit',
        shell: false,
      })
    : spawn('cmd.exe', ['/d', '/s', '/c', 'npx tsx server.ts'], {
        cwd: ROOT,
        env,
        stdio: 'inherit',
        shell: false,
      });

  // Poll until server is ready, then open browser cleanly (zero connection-refused flash!)
  (async () => {
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 350));
      const st = await probeExistingHub();
      if (st.online) {
        openBrowserUrl(HUB_URL);
        break;
      }
    }
  })();

  serverChild.on('exit', (code) => {
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error('[Flow Studio Launcher Error]', err);
  process.exit(1);
});
