import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const TARGET_VER = (() => {
  try {
    return String(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version || '7.0.3');
  } catch {
    return '7.0.3';
  }
})();
if (process.stdout && process.stdout.isTTY) {
  process.stdout.write(`\x1b]0;Flow Studio v${TARGET_VER} - Win11 Setup and FFmpeg GPU Check\x07`);
}

function hr() {
  console.log('====================================================================');
}

function runNpmCommand(npmArgsString) {
  if (process.platform === 'win32') {
    const res = spawnSync('cmd.exe', ['/d', '/s', '/c', `npm ${npmArgsString}`], {
      cwd: ROOT,
      stdio: 'inherit',
      shell: false,
    });
    return res.status === 0;
  }
  const res = spawnSync('npm', npmArgsString.split(/\s+/), {
    cwd: ROOT,
    stdio: 'inherit',
    shell: false,
  });
  return res.status === 0;
}

function runDirectExe(exe, args) {
  const res = spawnSync(exe, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: false,
  });
  return res.status === 0;
}

function detectCommandOutput(cmd, args) {
  try {
    const res = spawnSync(cmd, args, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
      timeout: 8000,
    });
    if (res.status === 0) {
      return String(res.stdout || res.stderr || '').trim();
    }
  } catch {
    // Ignore missing binary
  }
  return '';
}

export async function runWin11Setup() {
  hr();
  console.log(`  Flow Studio v${TARGET_VER} · Gemini 操盘手 × Google Flow × Win11 全自动制片枢纽`);
  console.log('  [首次环境自检、FFmpeg 显卡硬件编码探测与本地依赖编译向导]');
  hr();
  console.log('');

  console.log(`[OK] 已检测到 Node.js 运行环境: ${process.version} (${process.platform}/${process.arch})`);

  // 1. FFmpeg & GPU hardware encoder check
  let ffmpegVerOut = detectCommandOutput('ffmpeg', ['-version']);
  if (!ffmpegVerOut) {
    console.log('');
    console.log('[提示] 当前系统尚未检测到 FFmpeg（用于 Win11 本地显卡秒级压制原生帧率 MP4）。');
    if (process.platform === 'win32') {
      console.log('正在尝试通过 Windows 11 自带 winget 自动安装官方 Gyan.FFmpeg...');
      runDirectExe('winget', [
        'install',
        '--id',
        'Gyan.FFmpeg',
        '-e',
        '--accept-source-agreements',
        '--accept-package-agreements',
      ]);
      ffmpegVerOut = detectCommandOutput('ffmpeg', ['-version']);
      if (!ffmpegVerOut) {
        console.log('[提示] 若 winget 刚刚装完 FFmpeg，下次新开窗口启动时 PATH 环境变量将自动生效。');
      }
    }
  }

  if (ffmpegVerOut) {
    const firstLine = ffmpegVerOut.split(/\r?\n/)[0] || 'FFmpeg available';
    const encOut = detectCommandOutput('ffmpeg', ['-hide_banner', '-encoders']);
    let bestEnc = 'libx264 (CPU 多核高速编码)';
    if (encOut.includes('h264_nvenc')) bestEnc = 'h264_nvenc (NVIDIA RTX/GTX 显卡硬件加速)';
    else if (encOut.includes('h264_qsv')) bestEnc = 'h264_qsv (Intel 核显/独显硬件加速)';
    else if (encOut.includes('h264_amf')) bestEnc = 'h264_amf (AMD 显卡硬件加速)';
    console.log(`[OK] 已检测到系统原生 FFmpeg: ${firstLine}`);
    console.log(`[OK] 最优视频硬件编码器: ${bestEnc}`);
  }

  fs.mkdirSync(path.join(ROOT, 'auto_audio'), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'output'), { recursive: true });

  // 2. Install npm dependencies
  console.log('');
  console.log('[1/3] 正在安装/校验本地运行依赖 (npm install)...');
  let npmOk = runNpmCommand('install --no-audit --no-fund');
  if (!npmOk) {
    console.log('[重试] 正在启用兼容模式 (--legacy-peer-deps) 安装依赖...');
    npmOk = runNpmCommand('install --legacy-peer-deps --no-audit --no-fund');
  }
  if (!npmOk) {
    console.error('[错误] npm install 未成功，请检查网络连接后重试。');
    process.exitCode = 1;
    return false;
  }

  // 3. Export Chrome/Edge extension
  console.log('');
  console.log(`[2/3] 正在导出最新 v${TARGET_VER} Chrome/Edge 浏览器插件目录 (chrome-extension-v5)...`);
  const localTsxCli = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const extOk = fs.existsSync(localTsxCli)
    ? runDirectExe(process.execPath, [localTsxCli, 'scripts/export-extension.ts'])
    : runNpmCommand('run export-ext');
  if (!extOk) {
    console.error('[错误] 导出浏览器插件目录失败。');
    process.exitCode = 1;
    return false;
  }

  // 4. Build production frontend workbench
  console.log('');
  console.log(`[3/3] 正在编译最新 Flow Studio v${TARGET_VER} 前端工作台 (dist/)...`);
  const localViteCli = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const buildOk = fs.existsSync(localViteCli)
    ? runDirectExe(process.execPath, [localViteCli, 'build'])
    : runNpmCommand('run build');
  if (!buildOk) {
    console.error('[错误] 前端工作台编译失败。');
    process.exitCode = 1;
    return false;
  }
  try {
    fs.writeFileSync(path.join(ROOT, 'dist', '.flowstudio-build-ver'), TARGET_VER, 'utf8');
  } catch {
    // ignore
  }

  console.log('');
  hr();
  console.log(`  🎉 [Flow Studio v${TARGET_VER} 安装与编译全部完成！接下来只需做一次插件加载/刷新：]`);
  console.log('  1. 打开 Chrome 或 Edge 浏览器，在地址栏输入 chrome://extensions 并回车');
  console.log('  2. 打开右上角「开发者模式」开关');
  console.log('  3. 点击左上角「加载已解压的扩展程序」，选中本目录下的【chrome-extension-v5】文件夹');
  console.log(`     （若之前已加载过旧版，直接在扩展卡片上点一下刷新图标 ↻ 即可升至 v${TARGET_VER}！）`);
  console.log('  4. 以后做视频直接双击【2_启动_FlowStudio本地全自动中枢.bat】即可全自动运行！');
  hr();
  return true;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runWin11Setup();
}
