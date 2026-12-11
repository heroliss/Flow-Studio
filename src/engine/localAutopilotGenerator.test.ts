import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanPromptForFlowInput,
  compileLocalAutopilotBundle,
} from './localAutopilotGenerator';
import { BUILTIN_DEMO_BUNDLES } from '../data/demoProjects';

test('cleanPromptForFlowInput strips internal @ING_xx placeholders cleanly', () => {
  const raw =
    '16:9 XVIVO CGI. Using @ING_01, swarms of bacilli attack @ING_03 sapphire T-cell.';
  const cleaned = cleanPromptForFlowInput(raw);
  assert.equal(cleaned.includes('@ING_01'), false);
  assert.equal(cleaned.includes('@ING_03'), false);
  assert.ok(cleaned.includes('swarms of bacilli attack sapphire T-cell.'));
});

test('compileLocalAutopilotBundle generates complete F12 console bot, Userscript, Playwright CDP script, and Chrome 136+ launcher', () => {
  const immuneProject = BUILTIN_DEMO_BUNDLES[0].project;
  const bundle = compileLocalAutopilotBundle(immuneProject);

  // 1. In-page HUD & Userscript checks
  assert.ok(bundle.userscriptContent.includes('// ==UserScript=='));
  assert.ok(bundle.userscriptContent.includes('@match        https://flow.google.com/*'));
  assert.ok(bundle.consoleSnippetContent.includes('flow-studio-autopilot-hud'));
  assert.ok(bundle.consoleSnippetContent.includes(immuneProject.title));
  assert.equal(bundle.consoleSnippetContent.includes('@ING_01'), false);

  // 2. Playwright CDP local Chrome controller checks
  assert.ok(bundle.playwrightMjsContent.includes("connectOverCDP(CDP_URL)"));
  assert.ok(bundle.playwrightMjsContent.includes('http://127.0.0.1:9222'));
  assert.ok(bundle.playwrightMjsContent.includes('"flowAction": "EXTEND_10S"'));

  // 3. Windows launcher includes Chrome 136+ --user-data-dir requirement and edge-tts helper
  assert.ok(bundle.windowsBatContent.includes('--remote-debugging-port=9222'));
  assert.ok(bundle.windowsBatContent.includes('--user-data-dir='));
  assert.ok(bundle.ttsBatContent.includes('zh-CN-YunxiNeural'));
  assert.ok(bundle.narrationTxtContent.length > 500);
});
