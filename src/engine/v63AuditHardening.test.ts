import { analyzeFlowDomXrayJson } from './domSnapshotAnalyzer';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  planChronologicalHarvestSelection,
  sortClipsVisualNewestFirst,
  DiscoveredFlowClipMeta,
} from './autoHarvestPlanner';
import {
  computeAudioFirstSplitWeights,
  splitCombinedPcmByShotWeights,
} from './ttsNarrationSynthesizer';
import { BUILTIN_DEMO_BUNDLES } from '../data/demoProjects';
import { FlowShot } from '../types/studio';

test('v6.3 sortClipsVisualNewestFirst prevents 84px rounding boundary order flips within the same horizontal canvas row', () => {
  // Notice: 124 / 84 = 1.476 (Math.round -> 1), while 128 / 84 = 1.524 (Math.round -> 2)!
  // In pre-v6.3, Math.round(visualTop / 84) split these 3 same-row vertical tiles into different rows and flipped Shot order!
  const rawRowClips: DiscoveredFlowClipMeta[] = [
    {
      clipId: 'c_right',
      url: 'https://cdn.example/c3.mp4?sig=1',
      cleanUrl: 'https://cdn.example/c3.mp4',
      durationSec: 15,
      width: 720,
      height: 1280,
      visualTop: 123,
      visualLeft: 620,
    },
    {
      clipId: 'c_mid',
      url: 'https://cdn.example/c2.mp4?sig=1',
      cleanUrl: 'https://cdn.example/c2.mp4',
      durationSec: 15,
      width: 720,
      height: 1280,
      visualTop: 129,
      visualLeft: 430,
    },
    {
      clipId: 'c_left',
      url: 'https://cdn.example/c1.mp4?sig=1',
      cleanUrl: 'https://cdn.example/c1.mp4',
      durationSec: 15,
      width: 720,
      height: 1280,
      visualTop: 125,
      visualLeft: 240,
    },
    {
      clipId: 'c_row2_left',
      url: 'https://cdn.example/c4.mp4?sig=1',
      cleanUrl: 'https://cdn.example/c4.mp4',
      durationSec: 15,
      width: 720,
      height: 1280,
      visualTop: 392,
      visualLeft: 240,
    },
  ];

  const sortedNewestFirst = sortClipsVisualNewestFirst(rawRowClips, 56);
  assert.deepEqual(
    sortedNewestFirst.map((c) => c.clipId),
    ['c_left', 'c_mid', 'c_right', 'c_row2_left'],
    'Cards within <=56px vertical jitter must stay in the same row sorted strictly left-to-right'
  );

  // Verify full 20-shot Audio-First vertical blueprint chronological reversal
  const immune20Proj =
    BUILTIN_DEMO_BUNDLES.find((b) => b.project.shots.length === 20)?.project ||
    BUILTIN_DEMO_BUNDLES[0].project;
  const totalShots = immune20Proj.shots.length;
  const simulatedGrid: DiscoveredFlowClipMeta[] = [];
  // Google Flow puts NEWEST (Shot #N) at top-left (row 0, col 0) and OLDEST (Shot #1) at bottom-right
  for (let newestIdx = 0; newestIdx < totalShots; newestIdx++) {
    const shotChronoNum = totalShots - newestIdx; // N down to 1
    const row = Math.floor(newestIdx / 4);
    const col = newestIdx % 4;
    // Inject deliberate ±6px layout jitter right across 84px multiples (126px)
    const baseTop = 126 + row * 272 + (col % 2 === 0 ? -4 : 5);
    simulatedGrid.push({
      clipId: `shot_gen_${shotChronoNum}`,
      url: `https://cdn.example/shot_${shotChronoNum}.mp4?token=abc`,
      cleanUrl: `https://cdn.example/shot_${shotChronoNum}.mp4`,
      durationSec: 15,
      width: 720,
      height: 1280,
      visualTop: baseTop,
      visualLeft: 220 + col * 165,
    });
  }

  const plan = planChronologicalHarvestSelection(simulatedGrid, immune20Proj);
  assert.equal(plan.selectedClips.length, totalShots);
  for (let i = 0; i < totalShots; i++) {
    assert.equal(
      plan.selectedClips[i].cleanUrl,
      `https://cdn.example/shot_${i + 1}.mp4`,
      `Expected chronological slot ${i + 1} to map to shot_${i + 1}.mp4 without row-boundary flip`
    );
  }
});

test('v6.3 computeAudioFirstSplitWeights anchors full-track WAV cuts to measured shot.durationSec + acoustic silence valleys with zero mid-word cuts', () => {
  // Shot 1 has SHORT text (6 chars) but spoken slowly with dramatic pause (10.0s)
  // Shot 2 has LONG text (34 chars) spoken briskly (5.0s)
  // Shot 3 has MEDIUM text (14 chars) spoken over (5.0s)
  const makeShot = (idx: number, dur: number, text: string): FlowShot => ({
    id: `s-${idx}`,
    globalIndex: idx,
    actIndex: 1,
    actTitle: `第${idx}镜`,
    shotIndexInAct: idx,
    flowAction: 'NEW_15S',
    durationSec: dur,
    ingredientRefs: ['ING_01'],
    narrationZh: text,
    visualSummaryZh: text,
    cameraMovement: 'Dynamic macro dolly',
    flowPromptEn: 'Vertical 9:16 3D cinema',
  });

  const shots: FlowShot[] = [
    makeShot(1, 10.0, '防线轰然洞开！'),
    makeShot(2, 5.0, '数以百万计的入侵细菌顺着微血管裂口疯狂涌入皮下组织深处展开突袭！'),
    makeShot(3, 5.0, '免疫警报在一瞬间彻夜拉响。'),
  ];

  const sr = 8000;
  const totalSec = 20.0;
  const pcm = new Float32Array(sr * totalSec);
  // Fill active speech energy everywhere EXCEPT genuine silence valleys around 10.0s ([9.85s..10.15s]) and 15.0s ([14.85s..15.15s])
  for (let i = 0; i < pcm.length; i++) {
    const t = i / sr;
    const inValley1 = t >= 9.85 && t <= 10.15;
    const inValley2 = t >= 14.85 && t <= 15.15;
    pcm[i] = inValley1 || inValley2 ? 0.0001 : 0.28 * Math.sin(2 * Math.PI * 220 * t);
  }

  const weights = computeAudioFirstSplitWeights(shots, totalSec);
  assert.ok(
    weights[0] > weights[1] * 1.4,
    `Audio-First duration weight for 10s Shot 1 (${weights[0].toFixed(1)}) must exceed 5s Shot 2 (${weights[1].toFixed(1)}) despite shorter text!`
  );

  const segments = splitCombinedPcmByShotWeights(pcm, sr, weights, true);
  assert.equal(segments.length, 3);
  const cut1Sec = segments[0].length / sr;
  const cut2Sec = (segments[0].length + segments[1].length) / sr;

  assert.ok(
    cut1Sec >= 9.82 && cut1Sec <= 10.18,
    `Expected Cut 1 inside 10.0s silence valley, got ${cut1Sec.toFixed(3)}s`
  );
  assert.ok(
    cut2Sec >= 14.82 && cut2Sec <= 15.18,
    `Expected Cut 2 inside 15.0s silence valley, got ${cut2Sec.toFixed(3)}s`
  );
});


test('v6.4 planChronologicalHarvestSelection keeps per_shot topology on partial 16/20 canvas and maps out-of-order re-run shots (#14,#15,#16,#18) 1:1 via URL fingerprints', () => {
  const immune20Proj =
    BUILTIN_DEMO_BUNDLES.find((b) => b.project.shots.length === 20)?.project!;
  assert.ok(immune20Proj && immune20Proj.shots.length === 20);

  const missedSet = new Set([14, 15, 16, 18]);
  // Stage A: Only 16 shots succeeded on canvas (4 failed with BotGuard inline card)
  const partial16Grid: DiscoveredFlowClipMeta[] = [];
  const survivingNums = Array.from({ length: 20 }, (_, i) => i + 1).filter((n) => !missedSet.has(n));
  // Flow grid puts newest at top, oldest at bottom
  const newestFirst16 = [...survivingNums].reverse();
  newestFirst16.forEach((shotNum, gridPos) => {
    const row = Math.floor(gridPos / 4);
    const col = gridPos % 4;
    partial16Grid.push({
      clipId: `c_${shotNum}`,
      url: `https://cdn.example/v_${shotNum}.mp4?sig=1`,
      cleanUrl: `https://cdn.example/v_${shotNum}.mp4`,
      tileImgNorm: `https://cdn.example/poster_${shotNum}.jpg`,
      durationSec: 15,
      width: 720,
      height: 1280,
      visualTop: 100 + row * 270,
      visualLeft: 200 + col * 165,
    });
  });

  const partialPlan = planChronologicalHarvestSelection(partial16Grid, immune20Proj);
  assert.equal(partialPlan.topology, 'per_shot', 'All-independent NEW_15S project must never collapse 16 clips into 4 per_act clips!');
  assert.equal(partialPlan.selectedClips.length, 16);

  // Stage B: User re-runs #14, #15, #16, #18 out-of-order AFTER #20!
  // Flow places newly generated #18, #16, #15, #14 at the TOP-LEFT of the grid (rows 0), pushing the older 16 down!
  const full20OutOfOrderGrid: DiscoveredFlowClipMeta[] = [];
  const fullNewestFirstOrder = [18, 16, 15, 14, ...newestFirst16];
  fullNewestFirstOrder.forEach((shotNum, gridPos) => {
    const row = Math.floor(gridPos / 4);
    const col = gridPos % 4;
    full20OutOfOrderGrid.push({
      clipId: `c_${shotNum}`,
      url: `https://cdn.example/v_${shotNum}.mp4?sig=2`,
      cleanUrl: `https://cdn.example/v_${shotNum}.mp4`,
      tileImgNorm: `https://cdn.example/poster_${shotNum}.jpg`,
      durationSec: 15,
      width: 720,
      height: 1280,
      visualTop: 100 + row * 270,
      visualLeft: 200 + col * 165,
    });
  });

  // Only the 4 newly re-run shots have learnedShotAssetUrls (the earlier 16 were generated in v6.2 without per-shot URL)
  const learnedUrls: Record<string, string> = {
    [immune20Proj.shots[13].id]: 'https://cdn.example/poster_14.jpg?size=w400',
    [immune20Proj.shots[14].id]: 'https://cdn.example/poster_15.jpg?size=w400',
    [immune20Proj.shots[15].id]: 'https://cdn.example/poster_16.jpg?size=w400',
    [immune20Proj.shots[17].id]: 'https://cdn.example/poster_18.jpg?size=w400',
  };

  const fullPlan = planChronologicalHarvestSelection(full20OutOfOrderGrid, immune20Proj, learnedUrls);
  assert.equal(fullPlan.topology, 'per_shot');
  assert.equal(fullPlan.selectedClips.length, 20);
  for (let i = 0; i < 20; i++) {
    assert.equal(
      fullPlan.selectedClips[i].cleanUrl,
      `https://cdn.example/v_${i + 1}.mp4`,
      `Slot #${i + 1} must bind to v_${i + 1}.mp4 even when #14,#15,#16,#18 were generated after #20!`
    );
  }
});

test('v6.4 analyzeFlowDomXrayJson pinpoints 12s-18s BotGuard inline failed-card skipped shots (#14, #15, #16, #18)', () => {
  const sampleXray = JSON.stringify({
    schema: 'flow_dom_xray_v3',
    capturedAt: '2026-12-10T17:36:08.717Z',
    host: 'flow.google.com',
    viewport: { w: 2075, h: 1536 },
    detectedMode: { mode: 'video', ratio: '9:16', rawText: '视频 · 720p · 15 秒 crop_9_16 x1' },
    promptInput: { index: 0, tag: 'div', role: 'textbox', ariaLabel: '您希望创作什么？', rect: { x: 753, y: 1467, w: 341, h: 20 } },
    promptBarButtons: [
      { index: 0, tag: 'button', text: 'add', ariaLabel: '在提示框中添加素材', iconSig: 'lig:add', rect: { x: 709, y: 1461, w: 32, h: 32 } },
      { index: 1, tag: 'button', text: '视频 · 720p · 15 秒', ariaLabel: '设置触发器', iconSig: 'lig:crop_9_16', rect: { x: 1110, y: 1461, w: 152, h: 32 } },
      { index: 2, tag: 'button', text: 'arrow_forward', ariaLabel: '开始生成', disabled: true, iconSig: 'lig:arrow_forward', rect: { x: 1319, y: 1460, w: 32, h: 32 } },
    ],
    canvasState: { imageCount: 22, canvasCardCount: 22, videoCount: 0 },
    flightRecorder: {
      sidepanelVersion: '6.2.0',
      queueMode: 'shots',
      cursor: 19,
      checkpointSummary: { totalCount: 20, doneCount: 20, failedCount: 0, skippedCount: 0 },
      lastFailure: null,
      sidepanelLogs: [
        { ts: '01:29:11', level: 'OK', step: 'DONE', text: '🎬 第 #13 镜 [首镜7.02s] 视频渲染完成并已识别落地 (耗时 51s · 当前总长 15s)' },
        { ts: '01:29:28', level: 'OK', step: 'DONE', text: '🎬 第 #14 镜 [首镜8.1s] 视频渲染完成并已识别落地 (耗时 12s · 当前总长 15s)' },
        { ts: '01:29:45', level: 'OK', step: 'DONE', text: '🎬 第 #15 镜 [首镜10s] 视频渲染完成并已识别落地 (耗时 12s · 当前总长 15s)' },
        { ts: '01:30:01', level: 'OK', step: 'DONE', text: '🎬 第 #16 镜 [首镜8.11s] 视频渲染完成并已识别落地 (耗时 12s · 当前总长 15s)' },
        { ts: '01:31:00', level: 'OK', step: 'DONE', text: '🎬 第 #17 镜 [首镜9.93s] 视频渲染完成并已识别落地 (耗时 54s · 当前总长 15s)' },
        { ts: '01:31:23', level: 'OK', step: 'DONE', text: '🎬 第 #18 镜 [首镜7.1s] 视频渲染完成并已识别落地 (耗时 18s · 当前总长 15s)' },
        { ts: '01:32:40', level: 'OK', step: 'DONE', text: '🎬 第 #19 镜 [首镜10.91s] 视频渲染完成并已识别落地 (耗时 72s · 当前总长 15s)' },
        { ts: '01:33:47', level: 'OK', step: 'DONE', text: '🎬 第 #20 镜 [首镜9.49s] 视频渲染完成并已识别落地 (耗时 63s)' },
        { ts: '01:35:21', level: 'OK', step: 'HARVEST', text: '🎉 已自动回传 4 条成片至 Flow Studio 工作台并启动全自动音画对齐与合成导出！' },
      ],
    },
  });

  const diag = analyzeFlowDomXrayJson(sampleXray);
  assert.equal(diag.valid, true);
  assert.equal(diag.pinpointFault?.errorCode, 'FLOW_ANTIBOT_INLINE_CARD_SKIPPED');
  assert.ok(diag.pinpointFault?.itemLabel.includes('#14(12s)'));
  assert.ok(diag.pinpointFault?.itemLabel.includes('#15(12s)'));
  assert.ok(diag.pinpointFault?.itemLabel.includes('#16(12s)'));
  assert.ok(diag.pinpointFault?.itemLabel.includes('#18(18s)'));
});
