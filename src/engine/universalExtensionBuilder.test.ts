import { FLOW_STUDIO_VERSION } from '../version';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIVERSAL_PLATFORM_PROFILES,
  buildUniversalChromeExtensionFiles,
  buildUniversalChromeExtensionZip,
  buildAutomaVisualWorkflowJson,
  computeCrc32,
} from './universalExtensionBuilder';
import { BUILTIN_DEMO_BUNDLES } from '../data/demoProjects';

test('computeCrc32 matches standard IEEE 802.3 CRC-32 check value (123456789 -> 0xCBF43926)', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(computeCrc32(bytes), 0xcbf43926);
});

test('buildUniversalChromeExtensionZip builds valid v4.1.0 Manifest V3 archive with anti-403 live signed-URL refresh, progressive auto-harvest resume, cross-tab/iframe chunked streaming bridge, and 8s duration optimizer', () => {
  const proj = BUILTIN_DEMO_BUNDLES[0].project;
  const files = buildUniversalChromeExtensionFiles(proj, {
    calibratedHost: 'flow.google.com',
    calibratedAt: '2026-12-08T11:19:08.866Z',
    inputAriaLabel: '您希望创作什么？',
    submitAriaLabel: '开始生成',
    submitIconSig: 'lig:arrow_forward',
    plusAriaLabel: '在提示框中添加素材',
    modeAriaLabel: '设置触发器',
  });
  assert.equal(files.length, 6);

  const manifestFile = files.find((f) => f.path === 'manifest.json')!;
  const manifest = JSON.parse(manifestFile.content);
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, FLOW_STUDIO_VERSION);
  assert.ok(manifest.permissions.includes('downloads'));
  assert.ok(manifest.permissions.includes('sidePanel'));
  assert.ok(manifest.permissions.includes('scripting'));
  assert.ok(manifest.permissions.includes('debugger'));
  assert.equal(manifest.content_scripts[0].all_frames, true);
  assert.equal(manifest.side_panel.default_path, 'sidepanel.html');

  const backgroundJs = files.find((f) => f.path === 'background.js')!.content;
  assert.ok(backgroundJs.includes('chrome.debugger.attach'));
  assert.ok(backgroundJs.includes('Input.dispatchMouseEvent'));
  assert.ok(backgroundJs.includes('CDP_REAL_HOVER'));
  assert.ok(backgroundJs.includes('CDP_REAL_DBLCLICK'));
  assert.ok(backgroundJs.includes('CDP_REAL_RIGHT_CLICK'));
  assert.ok(backgroundJs.includes('Input.insertText'));
  assert.ok(backgroundJs.includes('[role="textbox"]'));
  assert.ok(backgroundJs.includes('orchestrateAutoHarvestToStudio'));
  assert.ok(backgroundJs.includes('fetchBgVideoBlobSmart'));
  assert.ok(backgroundJs.includes('REFRESH_FLOW_CLIP_URL'));
  assert.ok(backgroundJs.includes('alreadyHarvestedTargets'));
  assert.ok(backgroundJs.includes('resumingExisting'));
  assert.ok(backgroundJs.includes('planChronologicalClipsForStudio'));
  assert.ok(backgroundJs.includes('STUDIO_PAGE_REQUEST_HARVEST'));
  assert.ok(backgroundJs.includes('SIDEPANEL_TRIGGER_HARVEST'));
  assert.ok(backgroundJs.includes('ingestCompletedDownloadItemToHub'));
  assert.ok(backgroundJs.includes('chrome.downloads.onChanged'));
  assert.ok(backgroundJs.includes('swKeepAliveTimer'));
  assert.ok(backgroundJs.includes('reopenCandidates'));

  const sidepanelHtml = files.find((f) => f.path === 'sidepanel.html')!.content;
  assert.ok(sidepanelHtml.includes(`v${FLOW_STUDIO_VERSION} Gemini×Win11无痕防漏枢纽`));
  assert.ok(sidepanelHtml.includes('id="sp-ver-badge"'));
  assert.ok(sidepanelHtml.includes('btn-report-gemini'));
  assert.ok(sidepanelHtml.includes('btn-auto-harvest-studio'));
  assert.ok(sidepanelHtml.includes('chk-auto-harvest-on-finish'));
  assert.ok(sidepanelHtml.includes('sel-auto-export-mode'));
  assert.ok(sidepanelHtml.includes('btn-dump-xray'));
  assert.ok(sidepanelHtml.includes('telemetry-strip'));
  assert.ok(sidepanelHtml.includes('micro-step-bar'));
  assert.ok(sidepanelHtml.includes('error-recovery-banner'));
  assert.ok(sidepanelHtml.includes('btn-err-already-in-extend'));
  assert.ok(sidepanelHtml.includes('btn-err-retry'));
  assert.ok(sidepanelHtml.includes('btn-err-manual-done'));
  assert.ok(sidepanelHtml.includes('btn-err-skip'));
  assert.ok(sidepanelHtml.includes('btn-err-copy-blackbox'));
  assert.ok(sidepanelHtml.includes('checkpoint-bar'));
  assert.ok(sidepanelHtml.includes('btn-mark-done-resume'));
  assert.ok(sidepanelHtml.includes('btn-ckpt-direct-extend'));
  assert.ok(sidepanelHtml.includes('btn-resume-checkpoint'));
  assert.ok(sidepanelHtml.includes('value="210"'));
  assert.ok(sidepanelHtml.includes('flight-log-list'));

  const sidepanelJs = files.find((f) => f.path === 'sidepanel.js')!.content;
  assert.ok(sidepanelJs.includes(`const SIDEPANEL_VER = '${FLOW_STUDIO_VERSION}';`));
  assert.ok(sidepanelJs.includes(`const EXPECTED_AGENT_VER = '${FLOW_STUDIO_VERSION}';`));
  assert.ok(sidepanelJs.includes('formatIdleFullPipelineLabel'));
  assert.ok(sidepanelJs.includes('FLOW_ANTIBOT_THROTTLE'));
  assert.ok(sidepanelJs.includes('findSuspectFastSkippedShotIndices'));
  assert.ok(backgroundJs.includes('cdpSelectAllAndClear'));
  assert.ok((sidepanelJs.match(/lockedTab:\s*tab/g) || []).length >= 6, 'All 6 queue run/resume paths must pass lockedTab');
  assert.ok(sidepanelJs.includes('lockedTab'));
  assert.ok(sidepanelJs.includes('SW_KEEPALIVE'));
  assert.ok(sidepanelJs.includes('triggerHarvestToStudioNow'));
  assert.ok(sidepanelJs.includes('lastHarvestBroadcastErrMsg'));
  assert.ok(sidepanelJs.includes('HARVEST_SIGNED_URL_EXPIRED_403'));
  assert.ok(sidepanelJs.includes('maybeAutoHarvestAfterFinish'));
  assert.ok(sidepanelJs.includes('healedOver15sBannerLabel'));
  assert.ok(sidepanelJs.includes('healedExtendTimeoutLabel'));
  assert.ok(sidepanelJs.includes('detailExtendSettledIdle'));
  assert.ok(sidepanelJs.includes('detailExtendIdleReady'));
  assert.ok(sidepanelJs.includes('afterHotInject'));
  assert.ok(sidepanelJs.includes('executedInThisRun'));
  assert.ok(sidepanelJs.includes('runCheckpointV32'));
  assert.ok(sidepanelJs.includes('sendTabMsgReliable'));
  assert.ok(sidepanelJs.includes('promptErrorRecoveryAction'));
  assert.ok(sidepanelJs.includes('skipExtendClick'));
  assert.ok(sidepanelJs.includes('detectHasNewMediaLanded'));
  assert.ok(sidepanelJs.includes('beforeMaxDur'));
  assert.ok(sidepanelJs.includes('state.isExtendingClip'));
  assert.ok(sidepanelJs.includes('isMainCanvasNewVideoShot'));
  assert.ok(sidepanelJs.includes('knownIngredientUrls'));
  assert.ok(sidepanelJs.includes('timelineExtended'));
  assert.ok(sidepanelJs.includes('timelineCycleFinished'));
  assert.ok(sidepanelJs.includes('详情时间轴'));
  assert.ok(sidepanelJs.includes('lateArrivalHealTimer'));
  assert.ok(sidepanelJs.includes('auto_late_done'));
  assert.ok(sidepanelJs.includes('isLegacyOver16sMountOnNew15s'));
  assert.ok(sidepanelJs.includes('/#d=(\\d+(?:\\.\\d+)?)/'));
  assert.ok(sidepanelJs.includes('exportBlackBoxDiagnosticBundle'));
  assert.ok(sidepanelJs.includes('syncLatestMediaAfterManualDone'));
  assert.ok(sidepanelJs.includes('const displayIdx = list.length ? Math.max(0, Math.min(cursor, list.length - 1)) : 0;'));
  assert.ok(!sidepanelJs.includes('cursor = Math.max(0, Math.min(cursor, Math.max(0, list.length - 1)));'));

  const contentJs = files.find((f) => f.path === 'content.js')!.content;
  assert.ok(contentJs.includes(`const AGENT_VER = '${FLOW_STUDIO_VERSION}';`));
  assert.ok(contentJs.includes('isStealthFlowHost'));
  assert.ok(contentJs.includes('failedGenCardCount'));
  assert.ok(contentJs.includes('wokenCardElements'));
  assert.ok(contentJs.includes('measureLiveCardElementShiftDy'));
  assert.ok(contentJs.includes('isImageDetailEditorView'));
  assert.ok(contentJs.includes('EXIT_DETAIL_IF_TRAPPED'));
  assert.ok(contentJs.includes('triggerGeminiTurnAudioDownloads'));
  assert.ok(contentJs.includes('isFlowStudioWorkbenchFrame'));
  assert.ok(contentJs.includes('DISCOVER_FLOW_VIDEOS'));
  assert.ok(contentJs.includes('REFRESH_FLOW_CLIP_URL'));
  assert.ok(contentJs.includes('findFlowScrollContainers'));
  assert.ok(contentJs.includes('mat-sidenav-content'));
  assert.ok(contentJs.includes('fetchFlowVideoBlobSmart'));
  assert.ok(contentJs.includes('SYNC_STUDIO_HARVEST_STATE'));
  assert.ok(contentJs.includes('PREP_FLOW_VIDEO_BLOB'));
  assert.ok(contentJs.includes('READ_FLOW_VIDEO_CHUNK'));
  assert.ok(contentJs.includes('TRIGGER_AUTO_HARVEST_FROM_STUDIO'));
  assert.ok(contentJs.includes('detectGenuineProgressStatusText'));
  assert.ok(contentJs.includes('generatingSignals'));
  assert.ok(contentJs.includes('isInExtendComposer'));
  assert.ok(contentJs.includes('parsePureDurationSec'));
  assert.ok(contentJs.includes('scoreDurationCandidate'));
  assert.ok(contentJs.includes('button[aria-label="设置触发器"]'));
  assert.ok(contentJs.includes('button[aria-label="开始生成"]'));
  assert.ok(contentJs.includes('button[aria-label="在提示框中添加素材"]'));
  assert.ok(contentJs.includes('button[aria-label="添加片段"]'));
  assert.ok(contentJs.includes('延续镜头'));
  assert.ok(contentJs.includes('keyboard_double_arrow_right'));
  assert.ok(contentJs.includes('isVideoDetailActivelyExtending'));
  assert.ok(contentJs.includes('isForbiddenPseudoExtendControl'));
  assert.ok(contentJs.includes('isBenignFlowResidentNotice'));
  assert.ok(contentJs.includes('剪辑至时长上限'));
  assert.ok(contentJs.includes('exactPosterTile'));
  assert.ok(contentJs.includes('重新延续'));
  assert.ok(contentJs.includes('退出延续'));
  assert.ok(contentJs.includes('正在扩展片段'));
  assert.ok(contentJs.includes('时长超过 15 秒的视频无法编辑'));
  assert.ok(contentJs.includes('scrollTimelineTrackToTailEnd'));
  assert.ok(contentJs.includes('asMmSsFf'));
  // Ensure completion check runs BEFORE state.pageErrorText check in sidepanelJs
  assert.ok(
    sidepanelJs.indexOf('detectHasNewMediaLanded(state') < sidepanelJs.indexOf('if (state.pageErrorText)'),
    'Completion check should precede pageErrorText check during render polling'
  );
  assert.ok(contentJs.includes('resolveClickableActionTarget'));
  assert.ok(contentJs.includes('dismissDetailPopupWithoutEscape'));
  assert.ok(contentJs.includes('resolveLatestVideoTargetWithWake'));
  assert.ok(contentJs.includes('inDetailEditorNow'));
  assert.ok(contentJs.includes('div[role="textbox"][aria-label="您希望创作什么？"]'));
  assert.ok(contentJs.includes('描述如何编辑此视频'));
  assert.ok(contentJs.includes('isInPlaceVideoEditInput'));
  assert.ok(contentJs.includes('findTimelineAddClipButton'));
  assert.ok(contentJs.includes('isVideoDetailEditorView'));
  assert.ok(contentJs.includes('activateExtendInVideoDetailView'));
  assert.ok(contentJs.includes('readTimelineMaxTimecodeSec'));
  assert.ok(contentJs.includes('resolveTightMediaCard'));
  assert.ok(contentJs.includes('isGlobalHeaderOrAccountControl'));
  assert.ok(contentJs.includes('readAriaLinkedText'));
  assert.ok(contentJs.includes('pickSafeCardDetailClickPoint'));
  assert.ok(contentJs.includes('isAlreadyInExtendComposerState'));
  assert.ok(contentJs.includes('pickBestAspectRatioOption'));
  assert.ok(contentJs.includes('电影宽屏'));
  assert.ok(contentJs.includes('hasPendingPlaceholderCard'));
  assert.ok(contentJs.includes('extractVideoFingerprint'));
  assert.ok(contentJs.includes('EXTEND_BTN_NOT_FOUND'));
  assert.ok(contentJs.includes('INGREDIENT_OVERLAY_STUCK'));
  assert.ok(contentJs.includes('isFlowAgentToggleBtn'));
  assert.ok(contentJs.includes('cdk-overlay-pane'));
  assert.ok(contentJs.includes('crop_square'));
  assert.ok(backgroundJs.includes('GEMINI_PUSH_BLUEPRINT_TO_HUB'));
  assert.ok(backgroundJs.includes('/api/hub/push-blueprint'));
  assert.ok(backgroundJs.includes('withHardTimeout'));
  assert.ok(backgroundJs.includes('AbortController'));
  assert.ok(backgroundJs.includes('fastLocalOnly'));
  assert.ok(backgroundJs.includes('SEND_STATUS_TO_GEMINI_CHAT'));
  assert.ok(contentJs.includes('isGeminiChatPage'));
  assert.ok(contentJs.includes('data-flow-studio-gemini-bar'));
  assert.ok(contentJs.includes('FILL_GEMINI_CHAT_INPUT'));
  assert.ok(sidepanelJs.includes('EXTERNAL_PROJECT_PUSHED'));
  assert.ok(sidepanelJs.includes('applyIncomingProjectLive'));

  // Validate generated extension scripts have 100% valid JS syntax
  assert.doesNotThrow(() => new Function(backgroundJs), 'background.js should have valid JS syntax');
  assert.doesNotThrow(() => new Function(contentJs), 'content.js should have valid JS syntax');
  assert.doesNotThrow(() => new Function(sidepanelJs), 'sidepanel.js should have valid JS syntax');

  const zipBytes = buildUniversalChromeExtensionZip(proj);
  const view = new DataView(zipBytes.buffer);
  assert.equal(view.getUint32(0, true), 0x04034b50);
  assert.equal(view.getUint32(zipBytes.length - 22, true), 0x06054b50);
  assert.equal(view.getUint16(zipBytes.length - 14, true), 6);
});

test('buildAutomaVisualWorkflowJson generates valid visual node-graph workflow for Chinese and English video platforms', () => {
  const proj = BUILTIN_DEMO_BUNDLES[0].project;
  const flowProfile = UNIVERSAL_PLATFORM_PROFILES.find((p) => p.id === 'google_flow')!;
  const jimengProfile = UNIVERSAL_PLATFORM_PROFILES.find((p) => p.id === 'jimeng')!;

  const flowAutoma = JSON.parse(buildAutomaVisualWorkflowJson(proj, flowProfile));
  assert.equal(flowAutoma.dataColumns.length, 18);
  assert.ok(flowAutoma.drawflow.nodes.length >= 6);
  assert.ok(flowAutoma.dataColumns[0].prompt.includes('XVIVO'));

  const jimengAutoma = JSON.parse(buildAutomaVisualWorkflowJson(proj, jimengProfile));
  assert.equal(jimengAutoma.dataColumns.length, 18);
  assert.ok(jimengAutoma.dataColumns[0].prompt.includes('巨噬细胞'));
});
