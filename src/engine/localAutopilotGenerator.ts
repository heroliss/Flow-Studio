import { FlowProject } from '../types/studio';

export interface AutopilotBundleFiles {
  userscriptFileName: string;
  userscriptContent: string;
  consoleSnippetContent: string;
  playwrightMjsFileName: string;
  playwrightMjsContent: string;
  windowsBatFileName: string;
  windowsBatContent: string;
  macShFileName: string;
  macShContent: string;
  ttsBatFileName: string;
  ttsBatContent: string;
  narrationTxtFileName: string;
  narrationTxtContent: string;
}

/**
 * 清理镜头提示词中的内部 @ING_xx 占位标记，确保直接注入 flow.google.com 输入框时干净可用
 */
export function cleanPromptForFlowInput(rawPrompt: string): string {
  return rawPrompt
    .replace(/\bUsing\s+@ING_\d+\s*,\s*/gi, '')
    .replace(/@ING_\d+\s*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * 生成可直接注入 flow.google.com 页面运行的悬浮全自动投喂机器人核心 JS
 * 同时兼容：① Chrome F12 控制台一键粘贴直跑；② Tampermonkey 油猴扩展持久化自动挂载
 */
function buildInPageAutopilotCoreJs(project: FlowProject): string {
  const payload = {
    title: project.title,
    totalDurationSec: project.totalDurationSec,
    ingredients: project.ingredients.map((ing) => ({
      id: ing.id,
      name: ing.name,
      prompt: ing.imagePromptEn,
    })),
    shots: project.shots.map((s) => ({
      globalIndex: s.globalIndex,
      actIndex: s.actIndex,
      shotIndexInAct: s.shotIndexInAct,
      flowAction: s.flowAction,
      durationSec: s.durationSec,
      actTitle: s.actTitle,
      prompt: cleanPromptForFlowInput(s.flowPromptEn),
      ingredientRefs: s.ingredientRefs,
    })),
  };

  const serializedPayload = JSON.stringify(payload, null, 2);

  return `(function() {
  if (document.getElementById('flow-studio-autopilot-hud')) {
    document.getElementById('flow-studio-autopilot-hud').remove();
  }

  const PROJECT = ${serializedPayload};
  let currentMode = 'shots'; // 'ingredients' | 'shots'
  let cursor = 0;
  let autoRunning = false;
  let customInputEl = null;
  let customSendEl = null;
  let pickingTarget = null; // 'input' | 'send' | null

  // 智能定位 flow.google.com 底部输入框（支持 textarea 与 contenteditable）
  function findFlowInput() {
    if (customInputEl && document.contains(customInputEl)) return customInputEl;
    const candidates = Array.from(document.querySelectorAll('textarea, [contenteditable="true"], input[type="text"]'));
    for (const el of candidates) {
      if (el.closest('#flow-studio-autopilot-hud')) continue;
      const ph = (el.getAttribute('placeholder') || el.getAttribute('aria-label') || el.textContent || '').toLowerCase();
      if (ph.includes('创作') || ph.includes('create') || ph.includes('prompt') || ph.includes('describe')) {
        return el;
      }
    }
    // 兜底：取页面底部可见的最大输入区
    const visible = candidates.filter((el) => {
      if (el.closest('#flow-studio-autopilot-hud')) return false;
      const r = el.getBoundingClientRect();
      return r.width > 180 && r.height > 20;
    });
    return visible[visible.length - 1] || null;
  }

  // 智能定位发送按钮 (↑)
  function findFlowSendButton(inputEl) {
    if (customSendEl && document.contains(customSendEl)) return customSendEl;
    const scope = (inputEl && inputEl.closest('form, [role="region"], div')) || document;
    const btns = Array.from(document.querySelectorAll('button')).filter((b) => {
      if (b.closest('#flow-studio-autopilot-hud')) return false;
      const r = b.getBoundingClientRect();
      return r.width > 16 && r.height > 16;
    });
    for (const b of btns) {
      const label = ((b.getAttribute('aria-label') || b.title || b.textContent || '')).toLowerCase();
      if (label.includes('send') || label.includes('submit') || label.includes('发送') || label.includes('生成') || label.includes('create')) {
        return b;
      }
    }
    if (inputEl) {
      const ir = inputEl.getBoundingClientRect();
      // 找位于输入框右侧最近的圆形图标按钮（即 ↑ 发送键）
      const rightBtns = btns
        .filter((b) => {
          const br = b.getBoundingClientRect();
          return Math.abs(br.top - ir.top) < 120 && br.left >= ir.left;
        })
        .sort((a, b) => b.getBoundingClientRect().left - a.getBoundingClientRect().left);
      if (rightBtns[0]) return rightBtns[0];
    }
    return null;
  }

  // 兼容 React / Lit / Angular 受控组件的原生文本注入
  function setNativeInputText(el, text) {
    el.focus();
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
      if (setter) setter.call(el, text);
      else el.value = text;
      el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    } else {
      el.focus();
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, text);
      el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: text }));
    }
  }

  function countMediaVideos() {
    return document.querySelectorAll('video').length;
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  // 构建右上角深色悬浮机器人面板
  const hud = document.createElement('div');
  hud.id = 'flow-studio-autopilot-hud';
  hud.style.cssText = 'position:fixed;top:16px;right:16px;width:340px;z-index:2147483647;background:#0E131D;color:#F1F5F9;border:1px solid #3B82F6;border-radius:10px;padding:14px;font-family:system-ui,-apple-system,sans-serif;font-size:12px;box-shadow:0 16px 40px rgba(0,0,0,0.65);line-height:1.5;';

  hud.innerHTML = \`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;border-bottom:1px solid #1E293B;padding-bottom:8px;">
      <strong style="color:#60A5FA;font-size:13px;">Flow Studio 自动投喂机器人</strong>
      <button id="fs-ap-close" style="background:none;border:none;color:#94A3B8;cursor:pointer;font-size:13px;">✕</button>
    </div>
    <div style="color:#CBD5E1;font-weight:600;margin-bottom:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">\${PROJECT.title}</div>
    <div style="display:flex;gap:6px;margin-bottom:8px;">
      <button id="fs-ap-tab-ing" style="flex:1;padding:5px;border-radius:5px;border:1px solid #334155;background:#1E293B;color:#E2E8F0;cursor:pointer;font-size:11px;">1. 批量生基准图 (\${PROJECT.ingredients.length})</button>
      <button id="fs-ap-tab-shot" style="flex:1;padding:5px;border-radius:5px;border:1px solid #2563EB;background:#1D4ED8;color:#FFF;cursor:pointer;font-size:11px;">2. 自动跑分镜 (\${PROJECT.shots.length})</button>
    </div>
    <div id="fs-ap-status" style="background:#090C12;border:1px solid #1E293B;border-radius:6px;padding:8px;margin-bottom:8px;color:#E2E8F0;min-height:48px;"></div>
    <div style="display:flex;gap:6px;margin-bottom:8px;">
      <button id="fs-ap-prev" style="padding:6px 10px;border-radius:5px;border:1px solid #334155;background:#161E2E;color:#CBD5E1;cursor:pointer;">◀</button>
      <button id="fs-ap-fill-one" style="flex:1;padding:6px;border-radius:5px;border:1px solid #2563EB;background:#2563EB;color:#FFF;font-weight:600;cursor:pointer;">填入并发送当前条</button>
      <button id="fs-ap-next" style="padding:6px 10px;border-radius:5px;border:1px solid #334155;background:#161E2E;color:#CBD5E1;cursor:pointer;">▶</button>
    </div>
    <button id="fs-ap-autorun" style="width:100%;padding:7px;border-radius:5px;border:1px solid #059669;background:#065F46;color:#A7F3D0;font-weight:700;cursor:pointer;margin-bottom:8px;">▶ 开启新建首镜连续自动排队投喂</button>
    <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#94A3B8;border-top:1px solid #1E293B;padding-top:6px;">
      <span>若未识别按钮可手动拾取：</span>
      <div style="display:flex;gap:6px;">
        <button id="fs-ap-pick-in" style="background:#161E2E;border:1px solid #334155;color:#CBD5E1;border-radius:4px;padding:2px 6px;cursor:pointer;">拾取输入框</button>
        <button id="fs-ap-pick-btn" style="background:#161E2E;border:1px solid #334155;color:#CBD5E1;border-radius:4px;padding:2px 6px;cursor:pointer;">拾取↑发送键</button>
      </div>
    </div>
  \`;
  document.body.appendChild(hud);

  const statusEl = document.getElementById('fs-ap-status');
  const tabIng = document.getElementById('fs-ap-tab-ing');
  const tabShot = document.getElementById('fs-ap-tab-shot');
  const autoBtn = document.getElementById('fs-ap-autorun');

  function renderStatus(extraMsg) {
    const list = currentMode === 'ingredients' ? PROJECT.ingredients : PROJECT.shots;
    const item = list[cursor];
    if (!item) return;
    if (currentMode === 'ingredients') {
      statusEl.innerHTML = \`<div style="color:#FBBF24;font-weight:600;">[基准图 \${cursor + 1}/\${list.length}] \${item.id} · \${item.name}</div><div style="color:#94A3B8;font-size:11px;margin-top:2px;">请确认底部已切为「图片 · 横屏16:9」</div>\` + (extraMsg ? \`<div style="color:#34D399;margin-top:4px;">\${extraMsg}</div>\` : '');
    } else {
      const actionBadge = item.flowAction === 'EXTEND_10S'
        ? \`<span style="color:#FBBF24;">[第\${item.actIndex}幕·延长+\${item.durationSec}s] 先点上一条视频的“延长”</span>\`
        : \`<span style="color:#60A5FA;">[第\${item.actIndex}幕·首镜新建\${item.durationSec}s]</span>\`;
      statusEl.innerHTML = \`<div style="font-weight:600;">镜 #\${item.globalIndex}/\${list.length} \${actionBadge}</div><div style="color:#94A3B8;font-size:11px;margin-top:2px;">\${item.actTitle}（参考：\${item.ingredientRefs.join(',') || '无'}）</div>\` + (extraMsg ? \`<div style="color:#34D399;margin-top:4px;">\${extraMsg}</div>\` : '');
    }
  }

  async function executeSingleItem() {
    const list = currentMode === 'ingredients' ? PROJECT.ingredients : PROJECT.shots;
    const item = list[cursor];
    if (!item) return false;
    const inputEl = findFlowInput();
    if (!inputEl) {
      renderStatus('未找到底部输入框，请点右下角“拾取输入框”点一下 Flow 输入处');
      return false;
    }
    setNativeInputText(inputEl, item.prompt);
    await sleep(350);
    const sendBtn = findFlowSendButton(inputEl);
    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
      renderStatus('已自动填入并触发 ↑ 发送！');
    } else {
      inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      renderStatus('已自动填入文字（若未自动发送请点一下 ↑）');
    }
    return true;
  }

  document.getElementById('fs-ap-close').onclick = () => { autoRunning = false; hud.remove(); };
  tabIng.onclick = () => {
    currentMode = 'ingredients'; cursor = 0;
    tabIng.style.background = '#1D4ED8'; tabShot.style.background = '#1E293B';
    renderStatus();
  };
  tabShot.onclick = () => {
    currentMode = 'shots'; cursor = 0;
    tabShot.style.background = '#1D4ED8'; tabIng.style.background = '#1E293B';
    renderStatus();
  };
  document.getElementById('fs-ap-prev').onclick = () => {
    const list = currentMode === 'ingredients' ? PROJECT.ingredients : PROJECT.shots;
    cursor = Math.max(0, cursor - 1);
    renderStatus();
  };
  document.getElementById('fs-ap-next').onclick = () => {
    const list = currentMode === 'ingredients' ? PROJECT.ingredients : PROJECT.shots;
    cursor = Math.min(list.length - 1, cursor + 1);
    renderStatus();
  };
  document.getElementById('fs-ap-fill-one').onclick = async () => {
    const ok = await executeSingleItem();
    const list = currentMode === 'ingredients' ? PROJECT.ingredients : PROJECT.shots;
    if (ok && cursor < list.length - 1) {
      cursor++;
      setTimeout(() => renderStatus('已就绪下一条'), 900);
    }
  };

  // 自动连续排队模式：遇到 EXTEND_10S 会智能尝试点击最新视频的“延长/Extend”按钮，若需确认则语音/高亮提示
  autoBtn.onclick = async () => {
    if (autoRunning) {
      autoRunning = false;
      autoBtn.textContent = '▶ 开启连续自动排队投喂';
      renderStatus('已暂停自动队列');
      return;
    }
    autoRunning = true;
    autoBtn.textContent = '■ 停止自动排队 (运行中...)';
    const list = currentMode === 'ingredients' ? PROJECT.ingredients : PROJECT.shots;

    while (autoRunning && cursor < list.length) {
      const item = list[cursor];
      if (currentMode === 'shots' && item.flowAction === 'EXTEND_10S') {
        // 尝试自动寻找页面上最新视频卡片的“延长 / Extend”按钮
        const extendBtns = Array.from(document.querySelectorAll('button, [role="menuitem"]')).filter((b) => {
          const t = (b.textContent || b.getAttribute('aria-label') || '').toLowerCase();
          return t.includes('延长') || t.includes('扩展') || t.includes('extend');
        });
        if (extendBtns.length > 0) {
          extendBtns[extendBtns.length - 1].click();
          await sleep(800);
        } else {
          autoRunning = false;
          autoBtn.textContent = '▶ 继续自动排队投喂';
          renderStatus('请先在页面上点一下刚生成视频的「延长」，再点“填入并发送”或“继续自动排队”');
          break;
        }
      }

      const beforeVideos = countMediaVideos();
      const ok = await executeSingleItem();
      if (!ok) {
        autoRunning = false;
        autoBtn.textContent = '▶ 继续自动排队投喂';
        break;
      }

      // 等待生成完成（检测新 video 元素出现或等待间隔）
      let waited = 0;
      const maxWaitSec = currentMode === 'ingredients' ? 35 : 130;
      while (autoRunning && waited < maxWaitSec) {
        await sleep(3000);
        waited += 3;
        renderStatus(\`正在等待 Google Flow 渲染完成... 已等待 \${waited}s\`);
        if (currentMode === 'shots' && countMediaVideos() > beforeVideos && waited >= 15) {
          await sleep(4000);
          break;
        }
      }

      cursor++;
    }

    if (cursor >= list.length) {
      autoRunning = false;
      autoBtn.textContent = '全部队列投喂完成！';
      renderStatus('当前队列已全部投喂完毕！');
    }
  };

  // 元素手动拾取校准器
  document.getElementById('fs-ap-pick-in').onclick = () => {
    pickingTarget = 'input';
    renderStatus('请用鼠标在页面底部点击一下 Google Flow 的文字输入框...');
  };
  document.getElementById('fs-ap-pick-btn').onclick = () => {
    pickingTarget = 'send';
    renderStatus('请用鼠标点击一下 Google Flow 输入框右侧的「↑」发送按钮...');
  };
  document.addEventListener('click', (e) => {
    if (!pickingTarget) return;
    if (e.target.closest('#flow-studio-autopilot-hud')) return;
    e.preventDefault();
    e.stopPropagation();
    if (pickingTarget === 'input') {
      customInputEl = e.target;
      renderStatus('已成功锁定 Flow 输入框！');
    } else if (pickingTarget === 'send') {
      customSendEl = e.target.closest('button') || e.target;
      renderStatus('已成功锁定 Flow 发送按钮！');
    }
    pickingTarget = null;
  }, true);

  renderStatus();
})();`;
}

/**
 * 生成本地 Node.js + Playwright CDP 接管本机已登录 Google Chrome 的全自动脚本 (.mjs)
 */
function buildPlaywrightCdpScript(project: FlowProject): string {
  const cleanShots = project.shots.map((s) => ({
    globalIndex: s.globalIndex,
    actIndex: s.actIndex,
    shotIndexInAct: s.shotIndexInAct,
    flowAction: s.flowAction,
    durationSec: s.durationSec,
    actTitle: s.actTitle,
    prompt: cleanPromptForFlowInput(s.flowPromptEn),
  }));

  const cleanIngs = project.ingredients.map((i) => ({
    id: i.id,
    name: i.name,
    prompt: i.imagePromptEn,
  }));

  return `/**
 * Flow Studio · 本地 Google Chrome (CDP) 全自动接管投喂脚本
 * 工程：《${project.title}》（共 ${project.shots.length} 镜 · ${project.totalDurationSec}s）
 *
 * 运行原理：通过 Chrome 官方 9222 调试端口连接您电脑上已登录 Google 账号的真实 Chrome 浏览器，
 * 免去重复扫码/风控拦截，自动打开或接管 flow.google.com 标签页并注入全自动队列引擎。
 */
import { chromium } from 'playwright';

const CDP_URL = process.env.CHROME_CDP_URL || 'http://127.0.0.1:9222';
const INGREDIENTS = ${JSON.stringify(cleanIngs, null, 2)};
const SHOTS = ${JSON.stringify(cleanShots, null, 2)};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log('====================================================');
  console.log(' Flow Studio 本地 Chrome 全自动控制器启动');
  console.log(' 正在连接本地 Chrome 调试端口:', CDP_URL);
  console.log('====================================================');

  let browser;
  try {
    browser = await chromium.connectOverCDP(CDP_URL);
  } catch (err) {
    console.error('\\n[连接失败] 未检测到开启 9222 调试端口的 Chrome！');
    console.error('请先双击运行同目录下的 start-chrome-autopilot.bat 启动专用 Chrome 窗口并登录 Google Flow。');
    process.exit(1);
  }

  const context = browser.contexts()[0];
  let page = context.pages().find((p) => p.url().includes('flow.google.com') || p.url().includes('labs.google'));
  if (!page) {
    page = await context.newPage();
    await page.goto('https://flow.google.com', { waitUntil: 'domcontentloaded' });
  }
  await page.bringToFront();
  console.log('[已接管页面]', page.url());
  console.log('提示：请确认您已进入一个新建的 Flow 专案画面，并已将右下角画幅设为【横屏 16:9】。');
  console.log('5 秒后开始自动执行投喂队列...\\n');
  await sleep(5000);

  // 自动定位底部创作输入框
  async function fillAndSubmitPrompt(promptText, label) {
    console.log(\`\\n>>> 正在投喂 \${label} ...\`);
    const inputLocator = page
      .locator('textarea, [contenteditable="true"]')
      .filter({ hasNotText: 'Flow Studio' })
      .last();

    await inputLocator.waitFor({ state: 'visible', timeout: 30000 });
    await inputLocator.click();
    await inputLocator.fill(promptText);
    await sleep(500);

    // 优先点击输入框右侧发送按钮，否则回车提交
    const sendBtn = page.locator('button[aria-label*="发送"], button[aria-label*="Send"], button[type="submit"]').last();
    if ((await sendBtn.count()) > 0 && (await sendBtn.isEnabled())) {
      await sendBtn.click();
    } else {
      await page.keyboard.press('Enter');
    }
    console.log('    已发送指令，等待 Google Flow 云端渲染...');
  }

  // 按幕依次执行分镜生成与自动延长
  for (const shot of SHOTS) {
    const tag = \`[第\${shot.actIndex}幕·镜#\${shot.globalIndex}/\${SHOTS.length}·\${shot.flowAction}]\`;

    if (shot.flowAction === 'EXTEND_10S') {
      console.log(\`\${tag} 尝试点击最新生成视频的「延长 / Extend」按钮...\`);
      const extendBtn = page.getByRole('button', { name: /延长|扩展|Extend/i }).last();
      if ((await extendBtn.count()) > 0) {
        await extendBtn.click();
        await sleep(1000);
      } else {
        console.log('    [等待辅助] 未自动发现展开的“延长”菜单，请在浏览器点一下上一段视频的“延长”（等待 12 秒）...');
        await sleep(12000);
      }
    }

    const beforeVideoCount = await page.locator('video').count();
    await fillAndSubmitPrompt(shot.prompt, \`\${tag} \${shot.actTitle}\`);

    // 轮询等待新视频节点渲染出来（最长等待 180 秒）
    let elapsed = 0;
    while (elapsed < 180) {
      await sleep(5000);
      elapsed += 5;
      const nowCount = await page.locator('video').count();
      process.stdout.write(\`\\r    渲染等待中: \${elapsed}s (页面视频数: \${beforeVideoCount} -> \${nowCount})\`);
      if (nowCount > beforeVideoCount && elapsed >= 20) {
        await sleep(5000);
        break;
      }
    }
    console.log(\`\\n    \${tag} 完成！\`);
  }

  console.log('\\n====================================================');
  console.log(' 全片 18 个镜头已在 Google Flow 中自动执行完毕！');
  console.log(' 请将生成的 6 条连贯 MP4 下载后拖入 Flow Studio [03.素材仓] 一键合成！');
  console.log('====================================================');
}

main().catch((e) => {
  console.error('自动化执行异常:', e);
  process.exit(1);
});
`;
}

/**
 * 编译整套本地自动化与免费配音工具包文件
 */
export function compileLocalAutopilotBundle(project: FlowProject): AutopilotBundleFiles {
  const safeSlug =
    project.projectId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'flow_immune_project';
  const coreInPageJs = buildInPageAutopilotCoreJs(project);

  const userscriptHeader = `// ==UserScript==
// @name         Flow Studio 全自动投喂机器人 · ${project.title}
// @namespace    https://flowstudio.local/autopilot
// @version      1.0.0
// @description  在 Google Flow (flow.google.com) 页面右上角自动挂载分镜连发与自动排队机器人
// @match        https://flow.google.com/*
// @match        https://labs.google/fx/tools/flow*
// @grant        none
// ==/UserScript==

`;

  const narrationText = project.shots
    .map((s) => s.narrationZh.trim())
    .filter(Boolean)
    .join('\n\n');

  // Windows 一键启动 Chrome CDP + Playwright 脚本（兼容 Chrome 136+ 必须指定独立 --user-data-dir 才开放 9222 端口的新规）
  const windowsBatContent = `@echo off
chcp 65001 >nul
title Flow Studio - 本地 Chrome 全自动接管启动器
echo ====================================================================
echo  Flow Studio · 本地 Google Chrome 自动化接管启动器 (Windows)
echo  提示：Chrome 136+ 安全规范要求使用独立配置目录开启 9222 调试端口。
echo  首次弹出 Chrome 窗口时请登录一次您的 Google 账号并进入 flow.google.com 专案，
echo  登录状态会永久保存在本地 FlowAutopilotProfile 中，以后无需再登录！
echo ====================================================================
echo.

set "CHROME_PATH=C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
if not exist "%CHROME_PATH%" set "CHROME_PATH=C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe"

start "" "%CHROME_PATH%" --remote-debugging-port=9222 --user-data-dir="%LOCALAPPDATA%\\FlowAutopilotProfile" "https://flow.google.com"

echo [1/2] 已启动带 9222 自动化接口的 Google Chrome！
echo       请确认浏览器已进入 Google Flow 新专案页面，准备好后按任意键开始全自动投喂...
pause >nul

if not exist "node_modules\\playwright" (
  echo [初始化] 正在首次安装轻量级 Playwright 连接驱动...
  call npm init -y >nul 2>&1
  call npm install playwright
)

echo [2/2] 正在接管 Chrome 自动执行《${project.title}》全部镜头...
node "${safeSlug}_autopilot.mjs"
pause
`;

  const macShContent = `#!/usr/bin/env bash
set -e
echo "===================================================================="
echo " Flow Studio · 本地 Google Chrome 自动化接管启动器 (macOS)"
echo "===================================================================="

"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \\
  --remote-debugging-port=9222 \\
  --user-data-dir="$HOME/.flow-autopilot-chrome-profile" \\
  "https://flow.google.com" >/dev/null 2>&1 &

echo "[1/2] 已启动带 9222 接口的 Chrome，请确认已登录并进入 Google Flow 专案后按回车继续..."
read -r

if [ ! -d "node_modules/playwright" ]; then
  npm init -y >/dev/null 2>&1 || true
  npm install playwright
fi

node "${safeSlug}_autopilot.mjs"
`;

  // 附赠：Windows 一键调用微软免费神经网络语音 (zh-CN-YunxiNeural 纪录片沉稳男声) 10 秒生成全片 210s MP3 配音
  const ttsBatContent = `@echo off
chcp 65001 >nul
title Flow Studio - 一键免费生成 BBC 纪录片级中文配音 MP3
echo ====================================================================
echo  正在调用微软 Edge Neural TTS (zh-CN-YunxiNeural 沉稳纪录片男声)
echo  将 ${safeSlug}_narration.txt 免费合成为高清配音 MP3...
echo ====================================================================

where edge-tts >nul 2>&1
if %errorlevel% neq 0 (
  echo 正在使用 pip 安装免费开源的 edge-tts 工具...
  pip install edge-tts
)

edge-tts --voice zh-CN-YunxiNeural --rate=-4%% --file "${safeSlug}_narration.txt" --write-media "${safeSlug}_voiceover.mp3"
echo.
echo [生成完毕] 已在当前文件夹生成 ${safeSlug}_voiceover.mp3 ！
echo 请直接将该 MP3 拖入 Flow Studio「03. 素材仓与音画对齐」的 A1 配音槽位！
pause
`;

  return {
    userscriptFileName: `${safeSlug}_flow_autopilot.user.js`,
    userscriptContent: userscriptHeader + coreInPageJs,
    consoleSnippetContent: coreInPageJs,
    playwrightMjsFileName: `${safeSlug}_autopilot.mjs`,
    playwrightMjsContent: buildPlaywrightCdpScript(project),
    windowsBatFileName: `start_chrome_autopilot.bat`,
    windowsBatContent,
    macShFileName: `start_chrome_autopilot.sh`,
    macShContent,
    ttsBatFileName: `generate_bbc_voiceover.bat`,
    ttsBatContent,
    narrationTxtFileName: `${safeSlug}_narration.txt`,
    narrationTxtContent: narrationText,
  };
}
