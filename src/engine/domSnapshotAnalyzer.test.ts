import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeFlowDomXrayJson, FlowDomXrayReport } from './domSnapshotAnalyzer';

test('analyzeFlowDomXrayJson accurately diagnoses real flow.google.com Angular Material DOM X-ray snapshot (excluding mat-sidenav and Flow 智能体 spark_off, recognizing crop_square 1:1 and tail-cursor loop)', () => {
  const realUserXrayPayload: FlowDomXrayReport = {
    schema: 'flow_dom_xray_v3',
    capturedAt: '2026-12-08T11:19:08.866Z',
    host: 'flow.google.com',
    viewport: { w: 1965, h: 1483 },
    agentVersion: '3.0.0',
    detectedMode: {
      mode: 'image',
      ratio: 'unknown',
      rawText: '🍌 Nano Banana Pro crop_square x1',
    },
    promptInput: {
      index: 0,
      tag: 'div',
      role: 'textbox',
      text: '',
      ariaLabel: '您希望创作什么？',
      disabled: false,
      selector: 'div[aria-label="您希望创作什么？"]',
      rect: { x: 698, y: 1413, w: 324, h: 20 },
    },
    promptBarButtons: [
      {
        index: 0,
        tag: 'button',
        text: 'left_panel_close收起',
        disabled: false,
        iconSig: 'lig:left_panel_close',
        selector:
          '#main-content > flow-project-shell > flow-project-page > div > flow-project-sidenav-container > mat-sidenav-container > mat-sidenav > div > flow-project-nav-list > mat-nav-list > div:nth-of-type(2) > flow-sidenav-collapse-item > button',
        rect: { x: 16, y: 1387, w: 215, h: 48 },
      },
      {
        index: 1,
        tag: 'button',
        text: 'add',
        ariaLabel: '在提示框中添加素材',
        disabled: false,
        ariaExpanded: 'false',
        iconSig: 'lig:add',
        selector: 'button[aria-label="在提示框中添加素材"]',
        rect: { x: 654, y: 1407, w: 32, h: 32 },
      },
      {
        index: 2,
        tag: 'button',
        text: '🍌 Nano Banana Pro crop_square x1',
        ariaLabel: '设置触发器',
        disabled: false,
        iconSig: 'lig:crop_square',
        selector: 'button[aria-label="设置触发器"]',
        rect: { x: 1038, y: 1407, w: 170, h: 32 },
      },
      {
        index: 3,
        tag: 'button',
        text: 'spark_off',
        ariaLabel: 'Flow 智能体',
        disabled: false,
        iconSig: 'lig:spark_off',
        selector: 'button[aria-label="Flow 智能体"]',
        rect: { x: 1212, y: 1408, w: 48, h: 30 },
      },
      {
        index: 4,
        tag: 'button',
        text: 'arrow_forward',
        ariaLabel: '开始生成',
        disabled: true,
        iconSig: 'lig:arrow_forward',
        selector: 'button[aria-label="开始生成"]',
        rect: { x: 1264, y: 1407, w: 32, h: 32 },
      },
    ],
    openPopovers: [],
    canvasState: {
      videoCount: 2,
      imageCount: 13,
      canvasCardCount: 0,
      hasEmptyCanvasHint: false,
      isGenerating: false,
      visibleExtendButtons: [],
    },
    lastTrace: [
      '[11:17:48] 填入文本完成 (method=cdp_insertText, cdp=true, len=397)',
      '[11:17:49] ✅ 提交已被网页成功接收 (attempt=1, stage=1)',
      '[11:18:00] 填入文本完成 (method=cdp_insertText, cdp=true, len=397)',
      '[11:18:00] ✅ 提交已被网页成功接收 (attempt=1, stage=1)',
      '[11:18:11] 填入文本完成 (method=cdp_insertText, cdp=true, len=397)',
      '[11:18:12] ✅ 提交已被网页成功接收 (attempt=1, stage=1)',
      '[11:18:23] 填入文本完成 (method=cdp_insertText, cdp=true, len=397)',
      '[11:18:23] ✅ 提交已被网页成功接收 (attempt=1, stage=1)',
      '[11:18:37] 填入文本完成 (method=cdp_insertText, cdp=true, len=397)',
      '[11:18:38] ✅ 提交已被网页成功接收 (attempt=1, stage=1)',
    ],
  };

  const res = analyzeFlowDomXrayJson(JSON.stringify(realUserXrayPayload));
  assert.equal(res.valid, true);
  assert.equal(res.calibration?.inputAriaLabel, '您希望创作什么？');
  assert.equal(res.calibration?.plusAriaLabel, '在提示框中添加素材');
  assert.equal(res.calibration?.modeAriaLabel, '设置触发器');
  assert.equal(res.calibration?.submitAriaLabel, '开始生成');
  assert.equal(res.calibration?.submitIconSig, 'lig:arrow_forward');
  assert.ok(res.identifiedRoles.modeCapsuleDesc.includes('1:1'));
  assert.ok(res.findings.some((f) => f.text.includes('crop_square')));
  assert.ok(res.findings.some((f) => f.text.includes('无限重复生图')));
});

test('analyzeFlowDomXrayJson rejects malformed or non-xray JSON gracefully', () => {
  const bad = analyzeFlowDomXrayJson('{"hello":"world"}');
  assert.equal(bad.valid, false);
  assert.ok(bad.error?.includes('flow_dom_xray_v3'));
});

test('analyzeFlowDomXrayJson extracts pinpoint fault root-cause card and merged flight timeline from v3.2 black-box diagnostic bundle', () => {
  const v32BlackBoxBundle: FlowDomXrayReport = {
    schema: 'flow_dom_xray_v3',
    capturedAt: '2026-12-08T12:40:00.000Z',
    host: 'flow.google.com',
    viewport: { w: 1920, h: 1080 },
    agentVersion: '3.2.0',
    detectedMode: {
      mode: 'video',
      ratio: '16:9',
      rawText: '🎬 Veo 2 crop_landscape 15s',
    },
    promptInput: {
      index: 0,
      tag: 'div',
      role: 'textbox',
      text: '',
      ariaLabel: '您希望创作什么？',
      selector: 'div[aria-label="您希望创作什么？"]',
      rect: { x: 680, y: 980, w: 420, h: 24 },
    },
    promptBarButtons: [
      {
        index: 0,
        tag: 'button',
        text: 'add',
        ariaLabel: '在提示框中添加素材',
        iconSig: 'lig:add',
        selector: 'button[aria-label="在提示框中添加素材"]',
        rect: { x: 636, y: 976, w: 32, h: 32 },
      },
      {
        index: 1,
        tag: 'button',
        text: '🎬 Veo 2 crop_landscape 15s',
        ariaLabel: '设置触发器',
        iconSig: 'lig:crop_landscape',
        selector: 'button[aria-label="设置触发器"]',
        rect: { x: 1110, y: 976, w: 175, h: 32 },
      },
      {
        index: 2,
        tag: 'button',
        text: 'arrow_forward',
        ariaLabel: '开始生成',
        disabled: true,
        iconSig: 'lig:arrow_forward',
        selector: 'button[aria-label="开始生成"]',
        rect: { x: 1345, y: 976, w: 32, h: 32 },
      },
    ],
    openPopovers: [],
    canvasState: {
      videoCount: 1,
      imageCount: 3,
      canvasCardCount: 4,
      hasEmptyCanvasHint: false,
      isGenerating: false,
      visibleExtendButtons: [],
    },
    lastTrace: [
      '[12:39:42] ❌ 未能自动定位视频详情页内的「延长/Extend」按钮，已安全拦截',
    ],
    flightRecorder: {
      sidepanelVersion: '3.2.0',
      exportedAt: '2026-12-08T12:40:00.000Z',
      queueMode: 'shots',
      cursor: 1,
      activeMicroStep: 'prep_context',
      cdpEnabled: true,
      checkpointSummary: {
        totalCount: 18,
        doneCount: 1,
        failedCount: 1,
        skippedCount: 0,
      },
      lastFailure: {
        occurredAt: '2026-12-08T12:39:42.000Z',
        queueMode: 'shots',
        cursor: 1,
        itemUid: 'shot_2',
        itemLabel: '第 #2 镜 [延长+10s]',
        microStep: 'extend_enter',
        errorCode: 'EXTEND_BTN_NOT_FOUND',
        errorMessage: '未能自动定位视频详情页内的「延长/Extend」按钮，已安全拦截（防止误在主画布生成断裂的新视频）！',
      },
      sidepanelLogs: [
        { ts: '12:38:50', level: 'OK', step: 'DONE', text: '🎬 第 #1 镜 [首镜15s] 视频渲染完成 (耗时 48s)' },
        { ts: '12:39:42', level: 'ERR', step: 'EXTEND_BTN_NOT_FOUND', text: '[第 #2 镜 [延长+10s]] 未能自动定位视频详情页内的「延长/Extend」按钮' },
      ],
    },
  };

  const res = analyzeFlowDomXrayJson(JSON.stringify(v32BlackBoxBundle));
  assert.equal(res.valid, true);
  assert.ok(res.pinpointFault);
  assert.equal(res.pinpointFault?.errorCode, 'EXTEND_BTN_NOT_FOUND');
  assert.ok(res.pinpointFault?.stageBadge.includes('微步 2/5'));
  assert.ok(res.pinpointFault?.checkpointBadge?.includes('1/18'));
  assert.ok((res.pinpointFault?.actionableFixSteps.length || 0) >= 2);
  assert.ok((res.mergedTimeline?.length || 0) >= 3);
  assert.equal(res.findings[0].level, 'error');
  assert.ok(res.findings[0].text.includes('EXTEND_BTN_NOT_FOUND'));
});

test('analyzeFlowDomXrayJson cross-correlates RENDER_TIMEOUT with canvasState.videoCount=1 to recognize late-landed 15s Veo video and flags 21:9 dropdown mis-click', () => {
  const realShot1LateVideoBundle: FlowDomXrayReport = {
    schema: 'flow_dom_xray_v3',
    capturedAt: '2026-12-08T12:59:47.615Z',
    host: 'flow.google.com',
    viewport: { w: 1965, h: 1421 },
    agentVersion: '3.2.0',
    detectedMode: {
      mode: 'video',
      ratio: '16:9',
      rawText: '视频 · 720p · 15 秒 crop_16_9 x1',
    },
    promptInput: {
      index: 0,
      tag: 'div',
      role: 'textbox',
      text: '',
      ariaLabel: '您希望创作什么？',
      disabled: false,
      selector: 'div[aria-label="您希望创作什么？"]',
      rect: { x: 698, y: 1343, w: 341, h: 20 },
    },
    promptBarButtons: [
      {
        index: 0,
        tag: 'button',
        text: 'add',
        ariaLabel: '在提示框中添加素材',
        iconSig: 'lig:add',
        selector: 'button[aria-label="在提示框中添加素材"]',
        rect: { x: 654, y: 1337, w: 32, h: 32 },
      },
      {
        index: 1,
        tag: 'button',
        text: '视频 · 720p · 15 秒 crop_16_9 x1',
        ariaLabel: '设置触发器',
        iconSig: 'lig:crop_16_9',
        selector: 'button[aria-label="设置触发器"]',
        rect: { x: 1055, y: 1337, w: 152, h: 32 },
      },
      {
        index: 2,
        tag: 'button',
        text: 'spark_off',
        ariaLabel: 'Flow 智能体',
        iconSig: 'lig:spark_off',
        selector: 'button[aria-label="Flow 智能体"]',
        rect: { x: 1212, y: 1338, w: 48, h: 30 },
      },
      {
        index: 3,
        tag: 'button',
        text: 'arrow_forward',
        ariaLabel: '开始生成',
        disabled: true,
        iconSig: 'lig:arrow_forward',
        selector: 'button[aria-label="开始生成"]',
        rect: { x: 1264, y: 1337, w: 32, h: 32 },
      },
    ],
    openPopovers: [],
    canvasState: {
      videoCount: 1,
      imageCount: 3,
      canvasCardCount: 4,
      hasEmptyCanvasHint: false,
      isGenerating: false,
      visibleExtendButtons: [],
    },
    lastTrace: [
      '[12:56:10] 点击二级画幅下拉框: <button> "宽高比：1:1"',
      '[12:56:11] 点击目标画幅项 (16:9): <button> "21:9 电影宽屏"',
      '[12:57:46] ✅ 提交已被网页成功接收 (attempt=1, stage=1)',
    ],
    flightRecorder: {
      sidepanelVersion: '3.2.0',
      exportedAt: '2026-12-08T12:59:47.615Z',
      queueMode: 'shots',
      cursor: 0,
      activeMicroStep: 'poll_render',
      cdpEnabled: true,
      checkpointSummary: {
        totalCount: 18,
        doneCount: 0,
        failedCount: 1,
        skippedCount: 0,
      },
      lastFailure: {
        occurredAt: '2026-12-08T12:59:28.000Z',
        queueMode: 'shots',
        cursor: 0,
        itemUid: 'shot_1',
        itemLabel: '第 #1 镜 [首镜15s]',
        microStep: 'poll_render',
        errorCode: 'RENDER_TIMEOUT',
        errorMessage: '等待 100s 后仍未检测到新生成媒体落地，已安全暂停在当前条防止错位。',
      },
      sidepanelLogs: [
        { ts: '20:57:46', level: 'OK', step: 'SUBMIT', text: '✅ 第 #1 镜 [首镜15s] 提交已被网页接收 (stage=1, attempt=1)' },
        { ts: '20:59:28', level: 'ERR', step: 'RENDER_TIMEOUT', text: '[第 #1 镜 [首镜15s]] 等待 100s 后仍未检测到新生成媒体落地' },
      ],
    },
  };

  const res = analyzeFlowDomXrayJson(JSON.stringify(realShot1LateVideoBundle));
  assert.equal(res.valid, true);
  assert.ok(res.pinpointFault);
  assert.equal(res.pinpointFault?.errorCode, 'RENDER_TIMEOUT');
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('1 个活跃 <video>'));
  assert.ok(res.pinpointFault?.actionableFixSteps[0].includes('#1已出片→续跑#2'));
  assert.ok(res.findings.some((f) => f.text.includes('videoCount=1')));
  assert.ok(res.findings.some((f) => f.text.includes('21:9 电影宽屏')));
});

test('analyzeFlowDomXrayJson pinpoints v3.3.0 oversized 1726x1421 [tabindex="0"] wrapper and top-right "账号详情" mis-click behind Shot #2 EXTEND_BTN_NOT_FOUND', () => {
  const realV33Shot2ExtendBundle: FlowDomXrayReport = {
    schema: 'flow_dom_xray_v3',
    capturedAt: '2026-12-08T13:25:06.330Z',
    host: 'flow.google.com',
    viewport: { w: 1965, h: 1421 },
    agentVersion: '3.3.0',
    detectedMode: {
      mode: 'video',
      ratio: '16:9',
      rawText: '视频 · 720p · 15 秒 crop_16_9 x1',
    },
    promptInput: {
      index: 0,
      tag: 'div',
      role: 'textbox',
      text: '',
      ariaLabel: '您希望创作什么？',
      disabled: false,
      selector: 'div[aria-label="您希望创作什么？"]',
      rect: { x: 698, y: 1343, w: 341, h: 20 },
    },
    promptBarButtons: [
      {
        index: 0,
        tag: 'button',
        text: 'add',
        ariaLabel: '在提示框中添加素材',
        disabled: false,
        ariaExpanded: 'false',
        iconSig: 'lig:add',
        selector: 'button[aria-label="在提示框中添加素材"]',
        rect: { x: 654, y: 1337, w: 32, h: 32 },
      },
      {
        index: 1,
        tag: 'button',
        text: '视频 · 720p · 15 秒 crop_16_9 x1',
        ariaLabel: '设置触发器',
        disabled: false,
        iconSig: 'lig:crop_16_9',
        selector: 'button[aria-label="设置触发器"]',
        rect: { x: 1055, y: 1337, w: 152, h: 32 },
      },
      {
        index: 2,
        tag: 'button',
        text: 'spark_off',
        ariaLabel: 'Flow 智能体',
        disabled: false,
        iconSig: 'lig:spark_off',
        selector: 'button[aria-label="Flow 智能体"]',
        rect: { x: 1212, y: 1338, w: 48, h: 30 },
      },
      {
        index: 3,
        tag: 'button',
        text: 'arrow_forward',
        ariaLabel: '开始生成',
        disabled: true,
        iconSig: 'lig:arrow_forward',
        selector: 'button[aria-label="开始生成"]',
        rect: { x: 1264, y: 1337, w: 32, h: 32 },
      },
    ],
    openPopovers: [],
    canvasState: {
      videoCount: 1,
      maxVideoDurationSec: 15,
      imageCount: 3,
      canvasCardCount: 4,
      hasPendingPlaceholderCard: false,
      hasEmptyCanvasHint: false,
      isGenerating: false,
      visibleExtendButtons: [],
      mediaCardsSample: [
        {
          index: 0,
          wrapperTag: 'div',
          durationSec: 15,
          text: 'play_circlefavoriteredomore_vertplay_circl',
          rect: { x: 232, y: 0, w: 1726, h: 1421 },
        },
      ],
    },
    lastTrace: [
      '[13:24:49] 点击视频卡片详情入口: <div> "账号详情"',
      '[13:24:49] CDP真实点击 <div> "账号详情" @(1906,38)',
      '[13:24:50] 点击最新生成视频卡片进入详情: <div> "play_circlefavorit"',
      '[13:24:50] CDP真实点击 <video> "生成的视频" @(476,204)',
      '[13:24:51] 尝试点击视频卡片左上角进入详情 @(274,36)',
      '[13:24:52] ❌ 未能自动定位视频详情页内的「延长/Extend」按钮，已安全拦截',
    ],
    flightRecorder: {
      sidepanelVersion: '3.3.0',
      exportedAt: '2026-12-08T13:25:06.330Z',
      queueMode: 'shots',
      cursor: 1,
      activeMicroStep: 'extend_enter',
      cdpEnabled: true,
      checkpointSummary: {
        totalCount: 18,
        doneCount: 1,
        failedCount: 1,
        skippedCount: 0,
      },
      lastFailure: {
        occurredAt: '2026-12-08T13:24:52.000Z',
        queueMode: 'shots',
        cursor: 1,
        itemUid: 'shot_2',
        itemLabel: '第 #2 镜 [延长+10s]',
        microStep: 'extend_enter',
        errorCode: 'EXTEND_BTN_NOT_FOUND',
        errorMessage: '未能自动定位视频详情页内的「延长/Extend」按钮，已安全拦截（防止误在主画布生成断裂的新视频）！',
      },
    },
  };

  const res = analyzeFlowDomXrayJson(JSON.stringify(realV33Shot2ExtendBundle));
  assert.equal(res.valid, true);
  assert.ok(res.pinpointFault);
  assert.equal(res.pinpointFault?.errorCode, 'EXTEND_BTN_NOT_FOUND');
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('账号详情'));
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('play_circle'));
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('1726×1421'));
  assert.ok(res.pinpointFault?.actionableFixSteps.some((s) => s.includes('延续镜头')));
  assert.ok(res.findings[0].text.includes('▶️ 自动进详情重跑 #2'));
});

test('analyzeFlowDomXrayJson pinpoints real v3.4.0 Google Flow Video Detail Timeline Editor (Omni 1.2 Flash + "描述如何编辑此视频…" + button[aria-label="添加片段"] @(1556,1177)) and excludes content_cut from plusCandidate', () => {
  const realV34VideoDetailBundle: FlowDomXrayReport = {
    schema: 'flow_dom_xray_v3',
    capturedAt: '2026-12-08T14:17:53.778Z',
    host: 'flow.google.com',
    viewport: { w: 1965, h: 1421 },
    agentVersion: '3.4.0',
    detectedMode: {
      mode: 'unknown',
      ratio: 'unknown',
      rawText: '',
    },
    promptInput: {
      index: 0,
      tag: 'div',
      role: 'textbox',
      text: '',
      ariaLabel: '描述如何编辑此视频…',
      disabled: false,
      selector: 'div[aria-label="描述如何编辑此视频…"]',
      rect: { x: 702, y: 1324, w: 560, h: 20 },
    },
    promptBarButtons: [
      {
        index: 0,
        tag: 'button',
        text: 'content_cut',
        ariaLabel: '将进度条指针移离片段边缘',
        disabled: true,
        iconSig: 'lig:content_cut',
        selector: 'button[aria-label="将进度条指针移离片段边缘"]',
        rect: { x: 25, y: 1234, w: 28, h: 28 },
      },
      {
        index: 1,
        tag: 'button',
        text: 'add',
        ariaLabel: '在提示框中添加素材',
        disabled: false,
        ariaExpanded: 'false',
        iconSig: 'lig:add',
        selector: 'button[aria-label="在提示框中添加素材"]',
        rect: { x: 694, y: 1364, w: 32, h: 32 },
      },
      {
        index: 2,
        tag: 'button',
        text: 'Omni 1.2 Flasharrow_drop_down',
        ariaLabel: '选择模型系列',
        disabled: false,
        ariaExpanded: 'false',
        iconSig: 'lig:arrow_drop_down',
        selector: 'button[aria-label="选择模型系列"]',
        rect: { x: 1114, y: 1364, w: 119, h: 32 },
      },
      {
        index: 3,
        tag: 'button',
        text: 'arrow_forward',
        ariaLabel: '开始生成',
        disabled: true,
        iconSig: 'lig:arrow_forward',
        selector: 'button[aria-label="开始生成"]',
        rect: { x: 1242, y: 1364, w: 32, h: 32 },
      },
    ],
    openPopovers: [],
    canvasState: {
      videoCount: 1,
      maxVideoDurationSec: 15,
      imageCount: 1,
      canvasCardCount: 0,
      hasPendingPlaceholderCard: false,
      hasEmptyCanvasHint: false,
      isGenerating: false,
      visibleExtendButtons: [],
      workspaceButtonsSample: [
        {
          index: 8,
          tag: 'button',
          text: 'add',
          ariaLabel: '添加片段',
          disabled: false,
          iconSig: 'lig:add',
          selector: 'button[aria-label="添加片段"]',
          rect: { x: 1556, y: 1177, w: 28, h: 28 },
        },
      ],
    },
    lastTrace: [
      '[14:17:43] 已锁定单视频紧致卡片 <flow-grid-tile-container> @(248,76) 456x257 -> 点击安全区 @(357,204)',
      '[14:17:47] ❌ 未能自动定位视频详情页内的「延长/Extend」按钮，已安全拦截',
    ],
    flightRecorder: {
      sidepanelVersion: '3.4.0',
      exportedAt: '2026-12-08T14:17:53.778Z',
      queueMode: 'shots',
      cursor: 1,
      activeMicroStep: 'prep_context',
      cdpEnabled: true,
      checkpointSummary: {
        totalCount: 18,
        doneCount: 1,
        failedCount: 1,
        skippedCount: 0,
      },
      lastFailure: {
        occurredAt: '2026-12-08T14:17:47.000Z',
        queueMode: 'shots',
        cursor: 1,
        itemUid: 'shot_2',
        itemLabel: '第 #2 镜 [延长+10s]',
        microStep: 'extend_enter',
        errorCode: 'EXTEND_BTN_NOT_FOUND',
        errorMessage: '未能自动定位视频详情页内的「延长/Extend」按钮，已安全拦截！',
      },
    },
  };

  const res = analyzeFlowDomXrayJson(JSON.stringify(realV34VideoDetailBundle));
  assert.equal(res.valid, true);
  assert.equal(res.calibration?.plusAriaLabel, '在提示框中添加素材');
  assert.equal(res.calibration?.submitAriaLabel, '开始生成');
  assert.ok(res.identifiedRoles.modeCapsuleDesc.includes('视频详情时间轴编辑器'));
  assert.ok(res.identifiedRoles.modeCapsuleDesc.includes('Omni 1.2 Flash'));
  assert.ok(res.identifiedRoles.modeCapsuleDesc.includes('1556,1177'));
  assert.ok(res.pinpointFault);
  assert.equal(res.pinpointFault?.errorCode, 'EXTEND_BTN_NOT_FOUND');
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('button[aria-label="添加片段"]'));
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('描述如何编辑此视频'));
  assert.ok(res.findings[0].text.includes('button[aria-label="添加片段"]'));
});

test('analyzeFlowDomXrayJson pinpoints real v3.5.0 popup menu discovery ("延续镜头" / keyboard_double_arrow_right) and Escape exit back to Main Canvas poster-tile state (videoCount=0, imageCount=4)', () => {
  const realV35ContinueShotBundle: FlowDomXrayReport = {
    schema: 'flow_dom_xray_v3',
    capturedAt: '2026-12-08T16:10:20.481Z',
    host: 'flow.google.com',
    viewport: { w: 1965, h: 1421 },
    agentVersion: '3.5.0',
    detectedMode: {
      mode: 'video',
      ratio: '16:9',
      rawText: '视频 · 720p · 15 秒 crop_16_9 x1',
    },
    promptInput: {
      index: 0,
      tag: 'div',
      role: 'textbox',
      text: '',
      ariaLabel: '您希望创作什么？',
      disabled: false,
      selector: 'div[aria-label="您希望创作什么？"]',
      rect: { x: 698, y: 1351, w: 341, h: 20 },
    },
    promptBarButtons: [
      {
        index: 0,
        tag: 'button',
        text: 'add',
        ariaLabel: '在提示框中添加素材',
        disabled: false,
        iconSig: 'lig:add',
        selector: 'button[aria-label="在提示框中添加素材"]',
        rect: { x: 654, y: 1345, w: 32, h: 32 },
      },
      {
        index: 1,
        tag: 'button',
        text: '视频 · 720p · 15 秒 crop_16_9 x1',
        ariaLabel: '设置触发器',
        disabled: false,
        iconSig: 'lig:crop_16_9',
        selector: 'button[aria-label="设置触发器"]',
        rect: { x: 1055, y: 1345, w: 152, h: 32 },
      },
      {
        index: 2,
        tag: 'button',
        text: 'spark_off',
        ariaLabel: 'Flow 智能体',
        disabled: false,
        iconSig: 'lig:spark_off',
        selector: 'button[aria-label="Flow 智能体"]',
        rect: { x: 1212, y: 1346, w: 48, h: 30 },
      },
      {
        index: 3,
        tag: 'button',
        text: 'arrow_forward',
        ariaLabel: '开始生成',
        disabled: true,
        iconSig: 'lig:arrow_forward',
        selector: 'button[aria-label="开始生成"]',
        rect: { x: 1264, y: 1345, w: 32, h: 32 },
      },
    ],
    openPopovers: [],
    canvasState: {
      inVideoDetailEditor: false,
      videoCount: 0,
      imageCount: 4,
      canvasCardCount: 4,
      hasPendingPlaceholderCard: false,
      hasEmptyCanvasHint: false,
      isGenerating: false,
      visibleExtendButtons: [],
    },
    lastTrace: [
      '[16:10:01] 当前已处于视频详情时间轴编辑器内，直接启动时间轴「添加片段 / 延长」五层引擎...',
      '[16:10:02] [详情页 Layer3] 点击时间轴末尾「添加片段 (+)」按钮: <button> "添加片段"',
      '[16:10:02] CDP真实点击 <button> "添加片段" @(1570,1191)',
      '[16:10:02] 「添加片段」点击后新增可交互项 (10): ["add添加片段" | "keyboard_double_arrow_ri" | "add添加片段" | "延续镜头" | "延续镜头"]',
      '[16:10:02] 「添加片段」打开了非延长浮层，正在按 Esc 收起以继续第 4 层探测...',
    ],
    flightRecorder: {
      sidepanelVersion: '3.5.0',
      exportedAt: '2026-12-08T16:10:20.481Z',
      queueMode: 'shots',
      cursor: 1,
      activeMicroStep: 'extend_enter',
      cdpEnabled: true,
      checkpointSummary: {
        totalCount: 18,
        doneCount: 1,
        failedCount: 1,
        skippedCount: 0,
      },
      lastFailure: {
        occurredAt: '2026-12-08T16:10:04.000Z',
        queueMode: 'shots',
        cursor: 1,
        itemUid: 'shot_2',
        itemLabel: '第 #2 镜 [延长+10s]',
        microStep: 'extend_enter',
        errorCode: 'EXTEND_BTN_NOT_FOUND',
        errorMessage: '已进入视频详情页，但未能自动激活时间轴「添加片段 (+) / 延长」续接状态，已安全刹车！',
      },
    },
  };

  const res = analyzeFlowDomXrayJson(JSON.stringify(realV35ContinueShotBundle));
  assert.equal(res.valid, true);
  assert.ok(res.pinpointFault);
  assert.equal(res.pinpointFault?.errorCode, 'EXTEND_BTN_NOT_FOUND');
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('延续镜头'));
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('keyboard_double_arrow_right'));
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('imageCount=4'));
  assert.ok(res.pinpointFault?.actionableFixSteps.some((s) => s.includes('v3.8')));
  assert.ok(res.findings[0].text.includes('延续镜头'));
});

test('analyzeFlowDomXrayJson pinpoints real v3.6.0 Shot #3 premature 12s completion (MM:SS:FF 00:19:00 placeholder + "正在扩展片段，无法拆分" mis-click -> SUBMIT_DISABLED) and recognizes active "接下来呢？" 19s continue-shot composer', () => {
  const realV36Shot3MultiExtendBundle: FlowDomXrayReport = {
    schema: 'flow_dom_xray_v3',
    capturedAt: '2026-12-08T17:05:23.564Z',
    host: 'flow.google.com',
    viewport: { w: 1965, h: 1421 },
    agentVersion: '3.6.0',
    detectedMode: {
      mode: 'video',
      ratio: 'unknown',
      rawText: '4 秒',
    },
    promptInput: {
      index: 0,
      tag: 'div',
      role: 'textbox',
      text: 'Omni Extend seamless continuation: Inside transl',
      ariaLabel: '接下来呢？',
      disabled: false,
      selector: 'div[aria-label="接下来呢？"]',
      rect: { x: 702, y: 1224, w: 528, h: 120 },
    },
    promptBarButtons: [
      {
        index: 0,
        tag: 'button',
        text: 'add',
        ariaLabel: '在提示框中添加素材',
        disabled: false,
        ariaExpanded: 'false',
        iconSig: 'lig:add',
        selector: 'button[aria-label="在提示框中添加素材"]',
        rect: { x: 694, y: 1364, w: 32, h: 32 },
      },
      {
        index: 1,
        tag: 'button',
        text: '4 秒',
        ariaLabel: '设置触发器',
        disabled: false,
        selector: 'button[aria-label="设置触发器"]',
        rect: { x: 969, y: 1364, w: 64, h: 32 },
      },
      {
        index: 2,
        tag: 'button',
        text: '延续镜头close',
        ariaLabel: '退出延续镜头模式',
        disabled: false,
        iconSig: 'lig:close',
        selector: 'button[aria-label="退出延续镜头模式"]',
        rect: { x: 1157, y: 1364, w: 80, h: 32 },
      },
      {
        index: 3,
        tag: 'button',
        text: 'content_cut',
        ariaLabel: '拆分片段',
        disabled: false,
        iconSig: 'lig:content_cut',
        selector: 'button[aria-label="拆分片段"]',
        rect: { x: 1236, y: 1134, w: 28, h: 28 },
      },
      {
        index: 4,
        tag: 'button',
        text: 'close',
        ariaLabel: '清除提示',
        disabled: false,
        iconSig: 'lig:close',
        selector: 'button[aria-label="清除提示"]',
        rect: { x: 1242, y: 1216, w: 32, h: 32 },
      },
      {
        index: 5,
        tag: 'button',
        text: 'arrow_forward',
        ariaLabel: '开始生成',
        disabled: false,
        iconSig: 'lig:arrow_forward',
        selector: 'button[aria-label="开始生成"]',
        rect: { x: 1242, y: 1364, w: 32, h: 32 },
      },
    ],
    openPopovers: [],
    canvasState: {
      inVideoDetailEditor: true,
      videoCount: 1,
      maxVideoDurationSec: 19,
      timelineTotalSec: 1140,
      timelineThumbCount: 19,
      imageCount: 2,
      canvasCardCount: 3,
      hasPendingPlaceholderCard: false,
      hasEmptyCanvasHint: false,
      isGenerating: false,
      visibleExtendButtons: [
        {
          index: 0,
          tag: 'button',
          text: 'keyboard_double_arrow_right',
          ariaLabel: '延续镜头',
          disabled: false,
          selector: 'button[aria-label="延续镜头"]',
          rect: { x: 1541, y: 1077, w: 28, h: 28 },
        },
        {
          index: 1,
          tag: 'button',
          text: '延续镜头close',
          ariaLabel: '退出延续镜头模式',
          disabled: false,
          iconSig: 'lig:close',
          selector: 'button[aria-label="退出延续镜头模式"]',
          rect: { x: 1157, y: 1364, w: 80, h: 32 },
        },
      ],
    },
    lastTrace: [
      '[17:01:31] ✅ 在时间轴「+」菜单精准命中「延续镜头」 (score=250): <button> "keyboard_double_ar"',
      '[17:01:32] ✅ 提交已被网页成功接收 (attempt=1, stage=1)',
      '[17:01:47] [详情页 Layer1] 直接命中「延续镜头/延长」按钮: <button> "正在扩展片段，无法拆分"',
      '[17:01:47] CDP真实点击 <button> "正在扩展片段，无法拆分" @(1505,1248)',
      '[17:01:56] ❌ 提交校验未通过 (SUBMIT_DISABLED): 发送键 [<button> "开始生成" @(1258,1380)] 仍处于灰态未亮起 ',
    ],
    flightRecorder: {
      sidepanelVersion: '3.6.0',
      exportedAt: '2026-12-08T17:05:23.565Z',
      queueMode: 'shots',
      cursor: 2,
      activeMicroStep: 'submit_verify',
      cdpEnabled: true,
      checkpointSummary: {
        totalCount: 18,
        doneCount: 2,
        failedCount: 1,
        skippedCount: 0,
      },
      lastFailure: {
        occurredAt: '2026-12-08T17:01:56.560Z',
        queueMode: 'shots',
        cursor: 2,
        itemUid: 'shot_3',
        itemLabel: '第 #3 镜 [延长+10s]',
        microStep: 'submit_verify',
        errorCode: 'SUBMIT_DISABLED',
        errorMessage: '提交校验未通过：发送键 [<button> "开始生成" @(1258,1380)] 仍处于灰态未亮起 ',
      },
      sidepanelLogs: [
        { ts: '01:01:44', level: 'OK', step: 'DONE', text: '🎬 第 #2 镜 [延长+10s] 视频渲染完成并已识别落地 (耗时 12s)' },
        { ts: '01:01:56', level: 'ERR', step: 'SUBMIT_DISABLED', text: '[第 #3 镜 [延长+10s]] 提交校验未通过：发送键 [<button> "开始生成" @(1258,1380)] 仍处于灰态未亮起 ' },
      ],
    },
  };

  const res = analyzeFlowDomXrayJson(JSON.stringify(realV36Shot3MultiExtendBundle));
  assert.equal(res.valid, true);
  assert.equal(res.calibration?.inputAriaLabel, '接下来呢？');
  assert.equal(res.calibration?.plusAriaLabel, '在提示框中添加素材');
  assert.equal(res.calibration?.submitAriaLabel, '开始生成');
  assert.ok(res.identifiedRoles.modeCapsuleDesc.includes('已激活「延续镜头」'));
  assert.ok(res.identifiedRoles.modeCapsuleDesc.includes('19s'));
  assert.ok(res.pinpointFault);
  assert.equal(res.pinpointFault?.errorCode, 'SUBMIT_DISABLED');
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('MM:SS:FF'));
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('正在扩展片段，无法拆分'));
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('重新延续镜头'));
  assert.ok(res.pinpointFault?.actionableFixSteps.some((s) => s.includes('v3.8')));
  assert.ok(res.findings[0].text.includes('正在扩展片段，无法拆分'));

  // Defensive check: malformed/object lastTrace should never throw traceLines.filter TypeError
  const malformedTracePayload = {
    ...realV36Shot3MultiExtendBundle,
    lastTrace: { steps: [{ phase: 'EXTEND', detail: '正在扩展片段，无法拆分' }] },
  };
  const malformedRes = analyzeFlowDomXrayJson(JSON.stringify(malformedTracePayload));
  assert.equal(malformedRes.valid, true);
  assert.ok(malformedRes.pinpointFault?.rootCauseSummary.includes('正在扩展片段，无法拆分'));
});

test('analyzeFlowDomXrayJson pinpoints real v3.7.0 Shot #3 false-positive PAGE_ALERT_ERROR ("时长超过 15 秒的视频无法编辑 · 自动剪辑") after 27s full Act 1 video successfully finished rendering', () => {
  const realV37Shot3Over15sBannerBundle: FlowDomXrayReport = {
    schema: 'flow_dom_xray_v3',
    capturedAt: '2026-12-09T18:15:35.044Z',
    host: 'flow.google.com',
    viewport: { w: 1965, h: 1421 },
    agentVersion: '3.7.0',
    detectedMode: { mode: 'unknown', ratio: 'unknown', rawText: '' },
    promptInput: {
      index: 0,
      tag: 'div',
      role: 'textbox',
      text: '',
      ariaLabel: '描述如何编辑此视频…',
      disabled: false,
      selector: 'div[aria-label="描述如何编辑此视频…"]',
      rect: { x: 702, y: 1324, w: 560, h: 20 },
    },
    promptBarButtons: [
      {
        index: 0,
        tag: 'button',
        text: 'content_cut',
        ariaLabel: '将进度条指针移离片段边缘',
        disabled: true,
        iconSig: 'lig:content_cut',
        selector: 'button[aria-label="将进度条指针移离片段边缘"]',
        rect: { x: 25, y: 1234, w: 28, h: 28 },
      },
      {
        index: 1,
        tag: 'button',
        text: 'add',
        ariaLabel: '在提示框中添加素材',
        disabled: false,
        ariaExpanded: 'false',
        iconSig: 'lig:add',
        selector: 'button[aria-label="在提示框中添加素材"]',
        rect: { x: 694, y: 1364, w: 32, h: 32 },
      },
      {
        index: 2,
        tag: 'button',
        text: '自动剪辑',
        ariaLabel: '将片段剪辑至时长上限',
        disabled: false,
        selector: 'button[aria-label="将片段剪辑至时长上限"]',
        rect: { x: 1193, y: 1339, w: 72, h: 34 },
      },
      {
        index: 3,
        tag: 'button',
        text: 'arrow_forward',
        ariaLabel: '开始生成',
        disabled: true,
        iconSig: 'lig:arrow_forward',
        selector: 'button[aria-label="开始生成"]',
        rect: { x: 1242, y: 1364, w: 32, h: 32 },
      },
    ],
    openPopovers: [],
    canvasState: {
      inVideoDetailEditor: true,
      isExtendingClip: false,
      hasTimelineAddClipBtn: true,
      videoCount: 1,
      maxVideoDurationSec: 27,
      timelineTotalSec: 27,
      timelineThumbCount: 25,
      imageCount: 3,
      canvasCardCount: 4,
      hasPendingPlaceholderCard: false,
      hasEmptyCanvasHint: false,
      isGenerating: false,
      visibleExtendButtons: [
        {
          index: 0,
          tag: 'button',
          text: 'refresh重新延续镜头',
          ariaLabel: '重新延续镜头',
          disabled: false,
          iconSig: 'lig:refresh',
          selector: 'button[aria-label="重新延续镜头"]',
          rect: { x: 1753, y: 1175, w: 113, h: 32 },
        },
      ],
    },
    lastTrace: [
      '[18:13:01] [详情页 主路径#1] 点击时间轴末尾「+ 添加片段」按钮: <button> "添加片段"',
      '[18:13:02] ✅ 在时间轴「+」菜单精准命中「延续镜头」 (score=250)',
      '[18:13:03] ✅ 提交已被网页成功接收 (attempt=1, stage=1)',
    ],
    flightRecorder: {
      sidepanelVersion: '3.7.0',
      exportedAt: '2026-12-09T18:15:35.045Z',
      queueMode: 'shots',
      cursor: 2,
      activeMicroStep: 'poll_render',
      cdpEnabled: true,
      checkpointSummary: { totalCount: 18, doneCount: 2, failedCount: 1, skippedCount: 0 },
      lastFailure: {
        occurredAt: '2026-12-09T18:15:06.803Z',
        queueMode: 'shots',
        cursor: 2,
        itemUid: 'shot_3',
        itemLabel: '第 #3 镜 [延长+10s]',
        microStep: 'poll_render',
        errorCode: 'PAGE_ALERT_ERROR',
        errorMessage: '网页返回错误提示：“block\n时长超过 15 秒的视频无法编辑。将时长剪辑至 15 秒或更短，即可开始编辑。\n自动剪辑”',
      },
      sidepanelLogs: [
        { ts: '02:13:03', level: 'OK', step: 'SUBMIT', text: '✅ 第 #3 镜 [延长+10s] 提交已被网页接收 (stage=1, attempt=1)' },
        { ts: '02:15:06', level: 'ERR', step: 'PAGE_ALERT_ERROR', text: '[第 #3 镜 [延长+10s]] 网页返回错误提示：“block\n时长超过 15 秒的视频无法编辑。将时长剪辑至 15 秒或更短，即可开始编辑。\n自动剪辑”' },
      ],
    },
  };

  const res = analyzeFlowDomXrayJson(JSON.stringify(realV37Shot3Over15sBannerBundle));
  assert.equal(res.valid, true);
  assert.equal(res.calibration?.plusAriaLabel, '在提示框中添加素材');
  assert.equal(res.calibration?.submitAriaLabel, '开始生成');
  assert.ok(res.pinpointFault);
  assert.equal(res.pinpointFault?.errorCode, 'PAGE_ALERT_ERROR');
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('27 秒'));
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('role="alert"'));
  assert.ok(res.pinpointFault?.actionableFixSteps.some((s) => s.includes('v3.9') && s.includes('#4')));
  assert.equal(res.findings[0].level, 'warn');
  assert.ok(res.findings[0].text.includes('27s'));
});

test('analyzeFlowDomXrayJson pinpoints real v3.8.0 Shot #8 19s completed extend false-positive RENDER_TIMEOUT (4s default Omni Extend + right-side English prompt history "extending" locking isGenerating=true)', () => {
  const realV38Shot8CompletedExtendTimeoutBundle: FlowDomXrayReport = {
    schema: 'flow_dom_xray_v3',
    capturedAt: '2026-12-09T18:50:04.335Z',
    host: 'flow.google.com',
    viewport: { w: 1965, h: 1421 },
    agentVersion: '3.8.0',
    detectedMode: { mode: 'unknown', ratio: 'unknown', rawText: '' },
    promptInput: {
      index: 0,
      tag: 'div',
      role: 'textbox',
      text: '',
      ariaLabel: '描述如何编辑此视频…',
      disabled: false,
      selector: 'div[aria-label="描述如何编辑此视频…"]',
      rect: { x: 702, y: 1324, w: 560, h: 20 },
    },
    promptBarButtons: [
      {
        index: 0,
        tag: 'button',
        text: 'content_cut',
        ariaLabel: '将进度条指针移离片段边缘',
        disabled: true,
        iconSig: 'lig:content_cut',
        selector: 'button[aria-label="将进度条指针移离片段边缘"]',
        rect: { x: 25, y: 1234, w: 28, h: 28 },
      },
      {
        index: 1,
        tag: 'button',
        text: 'add',
        ariaLabel: '在提示框中添加素材',
        disabled: false,
        ariaExpanded: 'false',
        iconSig: 'lig:add',
        selector: 'button[aria-label="在提示框中添加素材"]',
        rect: { x: 694, y: 1364, w: 32, h: 32 },
      },
      {
        index: 2,
        tag: 'button',
        text: '自动剪辑',
        ariaLabel: '将片段剪辑至时长上限',
        disabled: false,
        selector: 'button[aria-label="将片段剪辑至时长上限"]',
        rect: { x: 1193, y: 1339, w: 72, h: 34 },
      },
      {
        index: 3,
        tag: 'button',
        text: 'arrow_forward',
        ariaLabel: '开始生成',
        disabled: true,
        iconSig: 'lig:arrow_forward',
        selector: 'button[aria-label="开始生成"]',
        rect: { x: 1242, y: 1364, w: 32, h: 32 },
      },
    ],
    openPopovers: [],
    canvasState: {
      inVideoDetailEditor: true,
      isExtendingClip: false,
      hasTimelineAddClipBtn: true,
      videoCount: 1,
      maxVideoDurationSec: 19,
      timelineTotalSec: 19,
      timelineThumbCount: 25,
      imageCount: 2,
      canvasCardCount: 3,
      hasPendingPlaceholderCard: false,
      hasEmptyCanvasHint: false,
      isGenerating: true,
      visibleExtendButtons: [
        {
          index: 0,
          tag: 'button',
          text: 'refresh重新延续镜头',
          ariaLabel: '重新延续镜头',
          disabled: false,
          iconSig: 'lig:refresh',
          selector: 'button[aria-label="重新延续镜头"]',
          rect: { x: 1753, y: 1175, w: 113, h: 32 },
        },
      ],
      workspaceButtonsSample: [
        {
          index: 19,
          tag: 'button',
          text: 'add',
          ariaLabel: '添加片段',
          disabled: false,
          iconSig: 'lig:add',
          selector: 'button[aria-label="添加片段"]',
          rect: { x: 1883, y: 1177, w: 28, h: 28 },
        },
      ],
    },
    lastTrace: [
      '[18:44:48] [精确新幕海报] 悬停唤醒刚落地的本幕首镜海报卡 @(524,231)',
      '[18:44:50] [详情页 主路径#1] 点击时间轴末尾「+ 添加片段」按钮: <button> "添加片段" @(1569,1191)',
      '[18:44:50] ✅ 在时间轴「+」菜单精准命中「延续镜头」 (score=250)',
      '[18:44:52] ✅ 提交已被网页成功接收 (attempt=1, stage=1)',
    ],
    flightRecorder: {
      sidepanelVersion: '3.8.0',
      exportedAt: '2026-12-09T18:50:04.336Z',
      queueMode: 'shots',
      cursor: 7,
      activeMicroStep: 'poll_render',
      cdpEnabled: true,
      checkpointSummary: { totalCount: 18, doneCount: 7, failedCount: 1, skippedCount: 0 },
      lastFailure: {
        occurredAt: '2026-12-09T18:49:52.900Z',
        queueMode: 'shots',
        cursor: 7,
        itemUid: 'shot_8',
        itemLabel: '第 #8 镜 [延长+10s]',
        microStep: 'poll_render',
        errorCode: 'RENDER_TIMEOUT',
        errorMessage: '等待 300s 后暂未检出新媒体落地，已安全暂停防错位（后台仍在持续监测：一旦视频随后落地将全自动自愈续接下一镜！）。',
      },
      sidepanelLogs: [
        { ts: '02:44:46', level: 'OK', step: 'DONE', text: '🎬 第 #7 镜 [新建15s] 视频渲染完成并已识别落地 (耗时 75s)' },
        { ts: '02:44:52', level: 'OK', step: 'SUBMIT', text: '✅ 第 #8 镜 [延长+10s] 提交已被网页接收 (stage=1, attempt=1)' },
        { ts: '02:48:22', level: 'INFO', step: 'WAIT', text: '检测到网页仍在云端活跃渲染中，已自动延长等待上限 +90s (总 300s)' },
        { ts: '02:49:52', level: 'ERR', step: 'RENDER_TIMEOUT', text: '[第 #8 镜 [延长+10s]] 等待 300s 后暂未检出新媒体落地' },
      ],
    },
  };

  const res = analyzeFlowDomXrayJson(JSON.stringify(realV38Shot8CompletedExtendTimeoutBundle));
  assert.equal(res.valid, true);
  assert.ok(res.pinpointFault);
  assert.equal(res.pinpointFault?.errorCode, 'RENDER_TIMEOUT');
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('19 秒'));
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('4 秒'));
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('extending'));
  assert.ok(res.pinpointFault?.actionableFixSteps.some((s) => s.includes('v3.9') && s.includes('#9')));
  assert.equal(res.findings[0].level, 'warn');
  assert.ok(res.findings[0].text.includes('19s'));
  assert.ok(res.findings[0].text.includes('#9'));
});

test('analyzeFlowDomXrayJson pinpoints real v4.0.0 HARVEST Act 6/6 HTTP 403 signed URL expiration after 66s sequential transfer of Acts 1-5', () => {
  const realV40Harvest403Bundle: FlowDomXrayReport = {
    schema: 'flow_dom_xray_v3',
    capturedAt: '2026-12-10T02:12:57.919Z',
    host: 'flow.google.com',
    viewport: { w: 1965, h: 1483 },
    agentVersion: '4.0.0',
    detectedMode: {
      mode: 'video',
      ratio: '16:9',
      rawText: '视频 · 720p · 15 秒 crop_16_9 x1',
    },
    promptInput: {
      index: 0,
      tag: 'div',
      role: 'textbox',
      text: '',
      ariaLabel: '您希望创作什么？',
      disabled: false,
      selector: 'div[aria-label="您希望创作什么？"]',
      rect: { x: 698, y: 1413, w: 341, h: 20 },
    },
    promptBarButtons: [
      {
        index: 0,
        tag: 'button',
        text: 'add',
        ariaLabel: '在提示框中添加素材',
        disabled: false,
        iconSig: 'lig:add',
        rect: { x: 654, y: 1407, w: 32, h: 32 },
      },
      {
        index: 1,
        tag: 'button',
        text: '视频 · 720p · 15 秒 crop_16_9 x1',
        ariaLabel: '设置触发器',
        disabled: false,
        iconSig: 'lig:crop_16_9',
        rect: { x: 1055, y: 1407, w: 152, h: 32 },
      },
      {
        index: 2,
        tag: 'button',
        text: 'arrow_forward',
        ariaLabel: '开始生成',
        disabled: true,
        iconSig: 'lig:arrow_forward',
        rect: { x: 1264, y: 1407, w: 32, h: 32 },
      },
    ],
    openPopovers: [],
    canvasState: {
      inVideoDetailEditor: false,
      videoCount: 3,
      maxVideoDurationSec: 27,
      imageCount: 3,
      canvasCardCount: 6,
      hasEmptyCanvasHint: false,
      isGenerating: false,
      visibleExtendButtons: [],
    },
    flightRecorder: {
      sidepanelVersion: '4.0.0',
      exportedAt: '2026-12-10T02:12:57.920Z',
      queueMode: 'shots',
      cursor: 17,
      activeMicroStep: 'idle',
      cdpEnabled: true,
      checkpointSummary: { totalCount: 18, doneCount: 18, failedCount: 0, skippedCount: 0 },
      lastFailure: null,
      sidepanelLogs: [
        { ts: '10:11:18', level: 'INFO', step: 'HARVEST', text: '🎬 启动全自动收片：正在扫描 Google Flow 画布全部成片并直传 Flow Studio 工作台...' },
        { ts: '10:11:29', level: 'INFO', step: 'HARVEST', text: '正在跨页直传第 1/6 幕视频 (Act_01_第一幕_·_防线破口与巨噬先锋.mp4)...' },
        { ts: '10:12:18', level: 'INFO', step: 'HARVEST', text: '正在跨页直传第 5/6 幕视频 (Act_05_第五幕_·_免疫突触与穿孔素破壁.mp4)...' },
        { ts: '10:12:35', level: 'INFO', step: 'HARVEST', text: '正在跨页直传第 6/6 幕视频 (Act_06_第六幕_·_战场清扫与记忆守望.mp4)...' },
        { ts: '10:12:36', level: 'ERR', step: 'HARVEST', text: '拉取第 6 条视频流失败 (HTTP 403)' },
      ],
    },
  };

  const res = analyzeFlowDomXrayJson(JSON.stringify(realV40Harvest403Bundle));
  assert.equal(res.valid, true);
  assert.ok(res.pinpointFault);
  assert.equal(res.pinpointFault?.errorCode, 'HARVEST_SIGNED_URL_EXPIRED_403');
  assert.ok(res.pinpointFault?.itemLabel.includes('6/6'));
  assert.ok(res.pinpointFault?.rootCauseSummary.includes('60 秒'));
  assert.ok(res.pinpointFault?.actionableFixSteps.some((s) => s.includes('v4.1')));
  assert.equal(res.findings[0].level, 'error');
  assert.ok(res.findings[0].text.includes('HTTP 403'));
});
