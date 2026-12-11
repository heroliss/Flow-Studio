import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import {
  ensureLocalGitRepo,
  readProjectVersion,
  runGitCapture,
  runGitInteractive,
  stageAndCommitChanges,
} from './win11-git-sync.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, '..');

function hr() {
  console.log('====================================================================');
}

/**
 * 自动扫描项目 patches/、项目根目录以及系统 Downloads 下载目录中的 .patch 升级补丁（按最新修改时间排序）
 */
export function discoverCandidatePatchFiles(rootDir = DEFAULT_ROOT, extraDirs = []) {
  const dirsToScan = [
    { dir: path.join(rootDir, 'patches'), label: '项目 patches 目录' },
    { dir: rootDir, label: '项目根目录' },
    ...extraDirs.map((d) => ({ dir: d, label: '指定目录' })),
    { dir: path.join(os.homedir(), 'Downloads'), label: '系统 Downloads 下载目录' },
  ];

  const seenRealPaths = new Set();
  const candidates = [];

  for (const { dir, label } of dirsToScan) {
    if (!dir || !fs.existsSync(dir)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const ent of entries) {
      if (!ent.isFile()) continue;
      if (!/\.(patch|diff)$/i.test(ent.name)) continue;
      // 若扫描的是系统 Downloads，优先匹配文件名含 flow / studio / v6 / v7 / upgrade 的补丁，避免误列毫不相干的补丁
      if (
        label === '系统 Downloads 下载目录' &&
        !/flow|studio|upgrade|fix|v\d/i.test(ent.name)
      ) {
        continue;
      }
      const fullPath = path.join(dir, ent.name);
      let real = fullPath;
      try {
        real = fs.realpathSync(fullPath);
      } catch {
        // ignore
      }
      if (seenRealPaths.has(real)) continue;
      seenRealPaths.add(real);

      try {
        const st = fs.statSync(fullPath);
        if (st.size > 0) {
          candidates.push({
            filePath: fullPath,
            fileName: ent.name,
            sourceLabel: label,
            mtimeMs: st.mtimeMs,
            sizeBytes: st.size,
          });
        }
      } catch {
        // ignore
      }
    }
  }

  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates;
}

/**
 * 纯逻辑核心：幂等校验并应用 Git .patch 增量升级补丁（支持防重复打补丁识别 + --3way 三方智能合并）
 */
export function applyGitPatchFile(rootDir, patchFilePath, options = {}) {
  const { autoCommit = true, archivePatch = true } = options;
  if (!patchFilePath || !fs.existsSync(patchFilePath)) {
    return { ok: false, status: 'PATCH_NOT_FOUND', error: `找不到补丁文件: ${patchFilePath}` };
  }

  const repoInfo = ensureLocalGitRepo(rootDir, true);
  if (!repoInfo.ok) {
    return { ok: false, status: 'GIT_UNAVAILABLE', error: repoInfo.reason || 'Git 未安装' };
  }

  // 若是刚初始化的仓库，先为当前基线建一个初始快照以便支持 --3way 智能合并与随时回滚
  const headCheck = runGitCapture(rootDir, ['rev-parse', '--verify', 'HEAD']);
  if (!headCheck.ok) {
    stageAndCommitChanges(rootDir, `chore: baseline before applying ${path.basename(patchFilePath)}`);
  }

  const absPatch = path.resolve(patchFilePath);
  const baseApplyFlags = ['--ignore-space-change', '--whitespace=nowarn'];

  // 1. 幂等检查：是否已经打过该补丁？
  const alreadyApplied = runGitCapture(rootDir, [
    'apply',
    '--reverse',
    '--check',
    ...baseApplyFlags,
    absPatch,
  ]);
  if (alreadyApplied.ok) {
    return {
      ok: true,
      status: 'ALREADY_APPLIED',
      message: '该升级补丁已经应用生效，无需重复打补丁。',
    };
  }

  // 2. 标准预检与应用，若本地有微调则自动启用 --3way 三方合并
  const directCheck = runGitCapture(rootDir, ['apply', '--check', ...baseApplyFlags, absPatch]);
  let applyRes;
  if (directCheck.ok) {
    applyRes = runGitCapture(rootDir, ['apply', ...baseApplyFlags, absPatch], 30000);
  } else {
    const threeWayCheck = runGitCapture(rootDir, ['apply', '--check', '--3way', ...baseApplyFlags, absPatch]);
    if (threeWayCheck.ok) {
      applyRes = runGitCapture(rootDir, ['apply', '--3way', ...baseApplyFlags, absPatch], 30000);
    } else {
      // 自动容错：若仅因派生产物目录 chrome-extension-v5/* 本地重导出时间戳不同而冲突，跳过该派生目录并交由后续 export-ext 重编译生成！
      const excludeExtFlags = ['--exclude=chrome-extension-v5/*', ...baseApplyFlags];
      const srcOnlyCheck = runGitCapture(rootDir, ['apply', '--check', ...excludeExtFlags, absPatch]);
      if (!srcOnlyCheck.ok) {
        return {
          ok: false,
          status: 'CONFLICT',
          error: threeWayCheck.stderr || directCheck.stderr || '补丁与当前文件版本不匹配',
        };
      }
      applyRes = runGitCapture(rootDir, ['apply', ...excludeExtFlags, absPatch], 30000);
    }
  }

  if (!applyRes.ok) {
    return {
      ok: false,
      status: 'APPLY_FAILED',
      error: applyRes.stderr || applyRes.stdout || 'git apply 执行失败',
    };
  }

  const patchContent = fs.readFileSync(absPatch, 'utf8');
  const touchedPackageJson = /^diff --git a\/package\.json b\/package\.json/m.test(patchContent);

  let archivedTo = '';
  if (archivePatch) {
    try {
      const archiveDir = path.join(rootDir, 'patches', 'applied');
      fs.mkdirSync(archiveDir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      archivedTo = path.join(archiveDir, `${stamp}_${path.basename(absPatch)}`);
      fs.copyFileSync(absPatch, archivedTo);
      // 若原补丁位于 Downloads 或项目根目录，归档成功后自动清理原件保持整洁
      if (path.dirname(absPatch) !== archiveDir) {
        fs.unlinkSync(absPatch);
      }
    } catch {
      // ignore archive move errors
    }
  }

  let committed = false;
  if (autoCommit) {
    const newVer = readProjectVersion(rootDir);
    const cRes = stageAndCommitChanges(
      rootDir,
      `chore: apply upgrade patch ${path.basename(absPatch)} (v${newVer})`
    );
    committed = Boolean(cRes.committed);
  }

  return {
    ok: true,
    status: 'APPLIED',
    touchedPackageJson,
    archivedTo,
    committed,
    newVersion: readProjectVersion(rootDir),
  };
}

function runPostUpgradeBuild(rootDir, needNpmInstall) {
  if (needNpmInstall || !fs.existsSync(path.join(rootDir, 'node_modules'))) {
    console.log('');
    console.log('[依赖更新] 检测到 package.json 依赖变更，正在自动执行 npm install...');
    if (process.platform === 'win32') {
      spawnSync('cmd.exe', ['/d', '/s', '/c', 'npm install --no-audit --no-fund'], {
        cwd: rootDir,
        stdio: 'inherit',
        shell: false,
      });
    } else {
      spawnSync('npm', ['install', '--no-audit', '--no-fund'], {
        cwd: rootDir,
        stdio: 'inherit',
        shell: false,
      });
    }
  }

  const ver = readProjectVersion(rootDir);
  console.log('');
  console.log(`[自动重编译 1/2] 正在刷新 v${ver} Chrome/Edge 浏览器插件 (chrome-extension-v5)...`);
  const localTsxCli = path.join(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  if (fs.existsSync(localTsxCli)) {
    spawnSync(process.execPath, [localTsxCli, 'scripts/export-extension.ts'], {
      cwd: rootDir,
      stdio: 'inherit',
      shell: false,
    });
  }

  console.log(`[自动重编译 2/2] 正在编译最新前端工作台 (dist/)...`);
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

export async function runWin11UpgradeWizard(cliPatchArg = '', rootDir = DEFAULT_ROOT) {
  const curVer = readProjectVersion(rootDir);
  hr();
  console.log(`  Flow Studio v${curVer} · 秒级增量补丁 (.patch) 升级与 GitHub 拉取更新向导`);
  hr();
  console.log('');

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    let selectedPatchPath = cliPatchArg ? path.resolve(cliPatchArg) : '';

    if (!selectedPatchPath) {
      const candidates = discoverCandidatePatchFiles(rootDir);
      const originUrl = runGitCapture(rootDir, ['remote', 'get-url', 'origin']).stdout;

      if (candidates.length > 0) {
        console.log('已自动扫描到以下可用的升级补丁文件（按最新时间排序）：');
        candidates.slice(0, 6).forEach((c, idx) => {
          const kb = Math.max(1, Math.round(c.sizeBytes / 1024));
          console.log(`  [${idx + 1}] ${c.fileName} (${kb} KB · 来自${c.sourceLabel})`);
        });
        console.log('');
        const promptHint = originUrl
          ? '直接按 [回车] 应用第 1 个最新补丁 | 输入序号选择 | 输入 [G] 从 GitHub 拉取 (git pull): '
          : '直接按 [回车] 应用第 1 个最新补丁 | 输入序号选择 | 或直接粘贴补丁路径: ';
        const ans = (await rl.question(promptHint)).trim();

        if (ans.toUpperCase() === 'G' && originUrl) {
          console.log(`\n正在从 GitHub (${originUrl}) 拉取最新更新...`);
          stageAndCommitChanges(rootDir, `chore: local snapshot before git pull`);
          const pullOk = runGitInteractive(rootDir, ['pull', '--rebase', 'origin', 'main']);
          if (!pullOk) {
            process.exitCode = 1;
            return false;
          }
          runPostUpgradeBuild(rootDir, false);
          console.log('\n🎉 GitHub 拉取与自动重编译完成！请去浏览器 chrome://extensions 刷新一次插件图标 ↻。');
          return true;
        }

        if (!ans) {
          selectedPatchPath = candidates[0].filePath;
        } else if (/^\d+$/.test(ans)) {
          const idx = Number(ans) - 1;
          if (candidates[idx]) selectedPatchPath = candidates[idx].filePath;
        } else {
          selectedPatchPath = ans.replace(/^["']|["']$/g, '');
        }
      } else {
        if (originUrl) {
          const ans = (
            await rl.question(
              `未在 Downloads 或项目目录发现 .patch 补丁文件。\n直接按 [回车] 从已绑定的 GitHub (${originUrl}) 拉取更新，或粘贴 .patch 文件路径: `
            )
          ).trim();
          if (!ans) {
            stageAndCommitChanges(rootDir, `chore: local snapshot before git pull`);
            const pullOk = runGitInteractive(rootDir, ['pull', '--rebase', 'origin', 'main']);
            if (!pullOk) {
              process.exitCode = 1;
              return false;
            }
            runPostUpgradeBuild(rootDir, false);
            console.log('\n🎉 GitHub 拉取与自动重编译完成！请去浏览器 chrome://extensions 刷新一次插件图标 ↻。');
            return true;
          }
          selectedPatchPath = ans.replace(/^["']|["']$/g, '');
        } else {
          console.log('[提示] 当前未在系统 Downloads 下载目录或项目 patches/ 目录中发现 .patch 升级补丁。');
          const manualPath = (
            await rl.question('您可以将 .patch 补丁文件拖入本窗口后按回车（或直接回车退出）: ')
          )
            .trim()
            .replace(/^["']|["']$/g, '');
          if (!manualPath) return false;
          selectedPatchPath = manualPath;
        }
      }
    }

    console.log(`\n正在校验并应用升级补丁: ${selectedPatchPath}`);
    const res = applyGitPatchFile(rootDir, selectedPatchPath, {
      autoCommit: true,
      archivePatch: true,
    });

    if (!res.ok) {
      console.error(`\n[升级未完成] ${res.error}`);
      process.exitCode = 1;
      return false;
    }

    if (res.status === 'ALREADY_APPLIED') {
      console.log(`\n[OK] ${res.message}`);
      return true;
    }

    console.log(`[OK] 补丁代码已无损合入！(当前版本: v${res.newVersion})`);
    if (res.archivedTo) {
      console.log(`[OK] 原补丁文件已自动归档至: patches/applied/${path.basename(res.archivedTo)}`);
    }

    runPostUpgradeBuild(rootDir, Boolean(res.touchedPackageJson));
    stageAndCommitChanges(rootDir, `chore: rebuild extension & assets for v${readProjectVersion(rootDir)}`);

    const originUrl = runGitCapture(rootDir, ['remote', 'get-url', 'origin']).stdout;
    if (originUrl) {
      const syncAns = (
        await rl.question(`\n检测到已绑定 GitHub (${originUrl})，是否顺便推送本次升级到云端？[回车/Y] 立即推送 | [N] 暂不推送: `)
      )
        .trim()
        .toUpperCase();
      if (!syncAns || syncAns === 'Y') {
        runGitInteractive(rootDir, ['push', 'origin', 'main']);
      }
    }

    console.log('');
    hr();
    console.log(`  🎉 Flow Studio 已秒级升级至 v${readProjectVersion(rootDir)} 并完成前端与插件重编译！`);
    console.log('  1. 请在 Chrome / Edge 的 chrome://extensions 页面点一下 Flow Studio 插件刷新图标 ↻');
    console.log('  2. 若后台【2_启动_FlowStudio本地全自动中枢.bat】正在运行，重启一次即可生效');
    hr();
    return true;
  } finally {
    rl.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runWin11UpgradeWizard(process.argv[2] || '');
}
