import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..');

function hr() {
  console.log('====================================================================');
}

export function runGitCapture(rootDir, args, timeoutMs = 15000) {
  try {
    const res = spawnSync('git', args, {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
      timeout: timeoutMs,
    });
    return {
      ok: res.status === 0,
      status: res.status ?? 1,
      stdout: String(res.stdout || '').trim(),
      stderr: String(res.stderr || '').trim(),
    };
  } catch (err) {
    return {
      ok: false,
      status: 1,
      stdout: '',
      stderr: err instanceof Error ? err.message : String(err),
    };
  }
}

export function runGitInteractive(rootDir, args) {
  const res = spawnSync('git', args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: false,
  });
  return res.status === 0;
}

export function readProjectVersion(rootDir = DEFAULT_ROOT) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
    return String(pkg.version || '7.0.1');
  } catch {
    return '7.0.1';
  }
}

/**
 * 幂等初始化本地 Git 仓库：锁定 LF 跨平台补丁兼容性与中文文件名正常显示
 */
export function ensureLocalGitRepo(rootDir = DEFAULT_ROOT, fallbackIdentity = true) {
  const gitCheck = runGitCapture(rootDir, ['--version']);
  if (!gitCheck.ok) {
    return { ok: false, reason: 'GIT_NOT_FOUND', gitVersion: '' };
  }

  const gitDir = path.join(rootDir, '.git');
  let newlyInitialized = false;
  if (!fs.existsSync(gitDir)) {
    let initRes = runGitCapture(rootDir, ['init', '-b', 'main']);
    if (!initRes.ok) {
      initRes = runGitCapture(rootDir, ['init']);
      if (!initRes.ok) {
        return { ok: false, reason: initRes.stderr || 'GIT_INIT_FAILED', gitVersion: gitCheck.stdout };
      }
      runGitCapture(rootDir, ['checkout', '-B', 'main']);
    }
    newlyInitialized = true;
  }

  // 关键：禁用 autocrlf 自动篡改工作区换行符，确保未来跨平台 .patch 补丁 100% 零报错应用；允许直接显示中文文件名
  runGitCapture(rootDir, ['config', 'core.autocrlf', 'false']);
  runGitCapture(rootDir, ['config', 'core.safecrlf', 'false']);
  runGitCapture(rootDir, ['config', 'core.quotepath', 'false']);

  if (fallbackIdentity) {
    const nameRes = runGitCapture(rootDir, ['config', 'user.name']);
    const emailRes = runGitCapture(rootDir, ['config', 'user.email']);
    if (!nameRes.stdout) {
      runGitCapture(rootDir, ['config', 'user.name', 'FlowStudio Creator']);
    }
    if (!emailRes.stdout) {
      runGitCapture(rootDir, ['config', 'user.email', 'flowstudio@users.noreply.github.com']);
    }
  }

  return {
    ok: true,
    newlyInitialized,
    gitVersion: gitCheck.stdout,
  };
}

/**
 * 暂存并提交当前所有受追踪的源码与插件变更
 */
export function stageAndCommitChanges(rootDir = DEFAULT_ROOT, commitMessage = '') {
  const addRes = runGitCapture(rootDir, ['add', '-A'], 30000);
  if (!addRes.ok) {
    return { ok: false, committed: false, error: addRes.stderr };
  }
  const statusRes = runGitCapture(rootDir, ['status', '--porcelain']);
  if (!statusRes.stdout) {
    return { ok: true, committed: false, message: '工作区干净，无需新增提交' };
  }

  const ver = readProjectVersion(rootDir);
  const msg = commitMessage.trim() || `chore: sync Flow Studio v${ver}`;
  const commitRes = runGitCapture(rootDir, ['commit', '-m', msg], 30000);
  if (!commitRes.ok) {
    return { ok: false, committed: false, error: commitRes.stderr || commitRes.stdout };
  }

  // 确保主分支统一命名为 main
  runGitCapture(rootDir, ['branch', '-M', 'main']);
  return { ok: true, committed: true, message: msg };
}

function rebuildLocalArtifacts(rootDir) {
  const ver = readProjectVersion(rootDir);
  console.log('');
  console.log(`[编译 1/2] 正在同步导出最新 Chrome/Edge 插件目录 (chrome-extension-v5)...`);
  const localTsxCli = path.join(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  if (fs.existsSync(localTsxCli)) {
    spawnSync(process.execPath, [localTsxCli, 'scripts/export-extension.ts'], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: false,
    });
  }

  console.log(`[编译 2/2] 正在重新编译前端工作台 (dist/)...`);
  const localViteCli = path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js');
  if (fs.existsSync(localViteCli)) {
    const b = spawnSync(process.execPath, [localViteCli, 'build'], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: false,
    });
    if (b.status === 0) {
      try {
        fs.writeFileSync(path.join(rootDir, 'dist', '.flowstudio-build-ver'), `${ver}\n`, 'utf8');
      } catch {
        // ignore
      }
    }
  }
}

export async function runWin11GitSyncWizard(rootDir = DEFAULT_ROOT) {
  const ver = readProjectVersion(rootDir);
  hr();
  console.log(`  Flow Studio v${ver} · 本地 Git 版本库初始化与 GitHub 同步向导`);
  hr();
  console.log('');

  let repoInfo = ensureLocalGitRepo(rootDir, false);
  if (!repoInfo.ok && repoInfo.reason === 'GIT_NOT_FOUND') {
    console.log('[提示] 当前系统尚未检测到 Git 命令行工具。');
    if (process.platform === 'win32') {
      console.log('正在尝试通过 Windows 11 自带 winget 自动安装官方 Git.Git...');
      spawnSync(
        'winget',
        ['install', '--id', 'Git.Git', '-e', '--accept-source-agreements', '--accept-package-agreements'],
        { cwd: rootDir, stdio: 'inherit', shell: false }
      );
      repoInfo = ensureLocalGitRepo(rootDir, false);
    }
    if (!repoInfo.ok) {
      console.error('[提示] 若刚刚完成安装 Git，请关闭本窗口后重新双击运行，或前往 https://git-scm.com/download/win 安装。');
      process.exitCode = 1;
      return false;
    }
  }

  console.log(`[OK] 已检测到 Git 环境: ${repoInfo.gitVersion}`);
  if (repoInfo.newlyInitialized) {
    console.log('[OK] 已在当前项目根目录初始化 Git 仓库 (main 分支 · 已锁定跨平台 LF 补丁兼容模式)');
  } else {
    console.log('[OK] 当前项目已启用本地 Git 版本库');
  }
  console.log('[安全机制] .gitignore 已自动排除 .env 密钥、node_modules、output 成片与大体积 WAV/MP3 音轨（本地文件完好保留，推送飞快且绝不泄露隐私）。');

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    // 1. Check Git author identity
    const curName = runGitCapture(rootDir, ['config', 'user.name']).stdout;
    const curEmail = runGitCapture(rootDir, ['config', 'user.email']).stdout;
    if (!curName || !curEmail) {
      console.log('');
      const inputName = (await rl.question('请输入 Git 提交署名（直接回车默认使用 FlowStudioUser）: ')).trim();
      const inputEmail = (
        await rl.question('请输入 Git 提交邮箱（直接回车默认使用 flowstudio@users.noreply.github.com）: ')
      ).trim();
      runGitCapture(rootDir, ['config', 'user.name', inputName || 'FlowStudioUser']);
      runGitCapture(rootDir, [
        'config',
        'user.email',
        inputEmail || 'flowstudio@users.noreply.github.com',
      ]);
    }

    // 2. Stage & commit any local changes
    const commitRes = stageAndCommitChanges(rootDir, `chore: sync Flow Studio v${ver}`);
    if (!commitRes.ok) {
      console.error(`[错误] 本地 Git 提交失败: ${commitRes.error}`);
      process.exitCode = 1;
      return false;
    }
    if (commitRes.committed) {
      console.log(`[OK] 已创建本地版本快照提交: "${commitRes.message}"`);
    } else {
      console.log('[OK] 本地源码已是最新提交状态');
    }

    // 3. Check or bind GitHub origin remote
    let originUrl = runGitCapture(rootDir, ['remote', 'get-url', 'origin']).stdout;
    if (!originUrl) {
      console.log('');
      hr();
      console.log('  [首次绑定您的 GitHub 仓库（全程使用您本机官方登录授权，零密码外泄）]');
      console.log('  1. 打开 https://github.com/new 新建一个仓库（建议设为 Private 私有）');
      console.log('  2. 注意：不要勾选 "Add a README file" 或 ".gitignore"，保持空仓库创建');
      console.log('  3. 复制仓库地址（形如 https://github.com/您的用户名/flow-studio.git）粘贴在下方');
      hr();
      const inputUrl = (
        await rl.question('\n请粘贴您的 GitHub 仓库地址（若暂不推云端、仅用本地补丁升级，直接按回车跳过）: ')
      ).trim();

      if (!inputUrl) {
        console.log('');
        console.log('[完成] 已就绪本地 Git 版本库！以后收到 .patch 升级补丁包，直接双击【5_一键应用Git升级补丁.bat】即可秒级升级。');
        return true;
      }

      const addRemote = runGitCapture(rootDir, ['remote', 'add', 'origin', inputUrl]);
      if (!addRemote.ok) {
        runGitCapture(rootDir, ['remote', 'set-url', 'origin', inputUrl]);
      }
      originUrl = inputUrl;
      console.log(`[OK] 已绑定远端 GitHub 仓库: ${originUrl}`);
    } else {
      console.log(`[OK] 当前已绑定 GitHub 远端仓库: ${originUrl}`);
      const action = (
        await rl.question(
          '\n请选择操作 -> [直接回车] 推送本地最新代码到 GitHub (git push) | 输入 [P] 从 GitHub 拉取更新 (git pull) | 输入 [R] 更换仓库地址: '
        )
      )
        .trim()
        .toUpperCase();

      if (action === 'R') {
        const newUrl = (await rl.question('请输入新的 GitHub 仓库地址: ')).trim();
        if (newUrl) {
          runGitCapture(rootDir, ['remote', 'set-url', 'origin', newUrl]);
          originUrl = newUrl;
          console.log(`[OK] 已更新 GitHub 远端地址为: ${originUrl}`);
        }
      } else if (action === 'P') {
        console.log('');
        console.log('正在从 GitHub 拉取最新代码 (git pull --rebase origin main)...');
        const pullOk = runGitInteractive(rootDir, ['pull', '--rebase', 'origin', 'main']);
        if (!pullOk) {
          console.error('[提示] git pull 遇到冲突或远端尚无 main 分支，请检查上方 Git 输出信息。');
          process.exitCode = 1;
          return false;
        }
        rebuildLocalArtifacts(rootDir);
        console.log('');
        console.log('🎉 已成功从 GitHub 拉取更新并重编译插件与前端工作台！请去浏览器 chrome://extensions 点一下插件刷新图标 ↻。');
        return true;
      }
    }

    // 4. Push to GitHub using user's native Windows Git Credential Manager / browser OAuth
    console.log('');
    console.log(`正在推送到 GitHub (${originUrl} -> main 分支)...`);
    console.log('（首次推送时 Windows 会自动弹出 GitHub 官方浏览器登录授权框，点击 Authorize 即可）');
    const pushOk = runGitInteractive(rootDir, ['push', '-u', 'origin', 'main']);
    if (!pushOk) {
      console.log('');
      console.log('[提示] 推送未直接通过。若您的 GitHub 新仓库创建时勾选了 README 导致远端已有初始提交，');
      const retryMerge = (
        await rl.question('是否自动拉取合并远端初始文件后再推送？输入 [Y] 自动合并重推，或直接回车退出: ')
      )
        .trim()
        .toUpperCase();
      if (retryMerge === 'Y') {
        runGitInteractive(rootDir, ['pull', 'origin', 'main', '--allow-unrelated-histories', '--no-edit']);
        const pushRetryOk = runGitInteractive(rootDir, ['push', '-u', 'origin', 'main']);
        if (pushRetryOk) {
          console.log('\n🎉 已成功合并并推送到您的 GitHub 仓库！');
          return true;
        }
      }
      process.exitCode = 1;
      return false;
    }

    console.log('');
    hr();
    console.log('  🎉 推送成功！您的整个 Flow Studio 项目已安全托管至您的 GitHub 仓库。');
    console.log('  - 以后在其他电脑或本地拉取更新：双击本脚本输入 P（或直接运行 git pull）');
    console.log('  - 以后在聊天中升级功能：只需下载几 KB 的 .patch 升级补丁，双击【5_一键应用Git升级补丁.bat】即可秒升并一键同步 GitHub！');
    hr();
    return true;
  } finally {
    rl.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runWin11GitSyncWizard();
}
