import { FLOW_STUDIO_VERSION } from '../version';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  compileDirectorPrompt,
  computeAudioVideoAlignment,
  parseAndValidateProjectJson,
} from '../engine/promptCompiler';
import { INITIAL_PRESETS_COLLECTION, TITLE_SKIN_LABELS } from '../data/defaultPresets';
import {
  drawPlatformSafeZoneOverlay,
  renderCompositeFrame,
  splitChapterTitleParts,
  tokenizeSubtitleHighlights,
  wrapSubtitleLines,
} from '../engine/canvasRenderer';
import { DEFAULT_V70_HEMOSTASIS_300S_BUNDLE } from '../data/demoProjects';
import { planChronologicalHarvestSelection } from '../engine/autoHarvestPlanner';
import { buildUniversalChromeExtensionFiles } from '../engine/universalExtensionBuilder';
import {
  getFfmpegRenderJobStatus,
  listHarvestedClipsFromDiskCache,
  matchProjectAudioFiles,
  clearHarvestedClipsDiskCache,
  resolveHarvestedClipDiskPath,
  saveHarvestedClipToDiskCache,
  scanProjectRenderedOutputs,
  syncHarvestedClipsManifestInDiskCache,
  saveTempUploadedBuffer,
  startFfmpegMasterRenderJob,
} from './win11FfmpegHub';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

test('v7.0 FFmpeg dissolve eliminates 1-frame previous-shot flash: all 72 frames (Red->Blue) transition monotonically with 100% Blue on final frame of Shot 1', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'v70_zero_flash_dissolve_'));
  const redClip = path.join(tmpRoot, 'red_3s.mp4');
  const blueClip = path.join(tmpRoot, 'blue_3s.mp4');
  const wavFile = path.join(tmpRoot, 'master_3s.wav');

  try {
    execFileSync('ffmpeg', [
      '-nostdin', '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=#FF0000:s=360x640:r=24:d=3.0',
      '-f', 'lavfi', '-i', 'sine=frequency=380:sample_rate=48000:d=3.0',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', redClip,
    ]);
    execFileSync('ffmpeg', [
      '-nostdin', '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=#0000FF:s=360x640:r=24:d=3.0',
      '-f', 'lavfi', '-i', 'sine=frequency=520:sample_rate=48000:d=3.0',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', blueClip,
    ]);
    execFileSync('ffmpeg', [
      '-nostdin', '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'sine=frequency=240:sample_rate=44100:d=3.0', '-ac', '2', wavFile,
    ]);

    const tRed = saveTempUploadedBuffer(fs.readFileSync(redClip), 'mp4');
    const tBlue = saveTempUploadedBuffer(fs.readFileSync(blueClip), 'mp4');
    const tWav = saveTempUploadedBuffer(fs.readFileSync(wavFile), 'wav');

    const started = startFfmpegMasterRenderJob(tmpRoot, {
      projectTitle: 'v7.0零闪帧单调性逐帧验证',
      width: 360,
      height: 640,
      fps: 24,
      totalDurationSec: 3.0,
      masterWavTempId: tWav,
      nativeVideoSfxVolumePercent: 80,
      segments: [
        {
          shotId: 's1',
          globalIndex: 1,
          actIndex: 1,
          effectiveDurationSec: 1.5,
          playbackRate: 1.0,
          videoTempId: tRed,
          videoOffsetInFileSec: 0,
          transitionToNext: 'dissolve',
        },
        {
          shotId: 's2',
          globalIndex: 2,
          actIndex: 1,
          effectiveDurationSec: 1.5,
          playbackRate: 1.0,
          videoTempId: tBlue,
          videoOffsetInFileSec: 0,
          transitionToNext: 'dip_dark',
        },
      ],
      overlayIntervals: [{ durationSec: 3.0, pngBase64: null }],
    });

    let snap = getFfmpegRenderJobStatus(started.jobId);
    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline && snap && snap.status === 'running') {
      await new Promise((r) => setTimeout(r, 90));
      snap = getFfmpegRenderJobStatus(started.jobId);
    }
    assert.equal(snap?.status, 'done', `Dissolve render failed: ${snap?.error}`);
    const mp4Path = snap!.result!.mp4Path;

    // Decode ALL 72 center-crop 1x1 RGB frames in one deterministic pass!
    const rawFrames = execFileSync('ffmpeg', [
      '-nostdin', '-hide_banner', '-loglevel', 'error',
      '-i', mp4Path,
      '-vf', 'format=rgb24,crop=2:2:180:320',
      '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
    ]);
    const frameCount = Math.floor(rawFrames.length / 12);
    assert.equal(frameCount, 72, `Expected exact 72 frames (36+36), got ${frameCount}`);

    // Inspect frames 10..55 (covering pre-dissolve, entire 9-frame dissolve 27..35, and post-cut 36..55;
    // frames 0..8 and 60..71 have intro/outro dark fade on >=2.2s clips, here 1.5s has zero chapter fade)
    const rSeries: number[] = [];
    const bSeries: number[] = [];
    for (let f = 0; f < frameCount; f++) {
      rSeries.push(rawFrames[f * 12]);
      bSeries.push(rawFrames[f * 12 + 2]);
    }

    // Strict monotonicity across ALL 72 frames: Red NEVER spikes back up, Blue NEVER drops back down!
    for (let f = 1; f < frameCount; f++) {
      assert.ok(
        rSeries[f] <= rSeries[f - 1] + 3,
        `1-FRAME FLASH DETECTED at frame ${f}: Red jumped from ${rSeries[f - 1]} up to ${rSeries[f]}! Series=${JSON.stringify(rSeries.slice(24, 40))}`
      );
      assert.ok(
        bSeries[f] >= bSeries[f - 1] - 3,
        `1-FRAME FLASH DETECTED at frame ${f}: Blue dropped from ${bSeries[f - 1]} down to ${bSeries[f]}! Series=${JSON.stringify(bSeries.slice(24, 40))}`
      );
    }

    // Specifically verify Frame 35 (last frame of Shot 1) and Frame 36 (first frame of Shot 2) are both ~100% pure Blue!
    assert.ok(
      rSeries[35] <= 20 && bSeries[35] >= 225,
      `Final frame 35 of Shot 1 must reach 100% opaque Shot 2 (Blue) before cut, got R=${rSeries[35]}, B=${bSeries[35]}`
    );
    assert.ok(
      rSeries[36] <= 20 && bSeries[36] >= 225,
      `First frame 36 of Shot 2 must seamlessly stay 100% Blue, got R=${rSeries[36]}, B=${bSeries[36]}`
    );
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('v7.0 FFmpeg selective transitionToNext="cut" produces razor-sharp 0-frame straight cut with zero ghost blending', async () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'v70_straight_cut_'));
  const redClip = path.join(tmpRoot, 'red_2s.mp4');
  const blueClip = path.join(tmpRoot, 'blue_2s.mp4');
  const wavFile = path.join(tmpRoot, 'master_3s.wav');

  try {
    execFileSync('ffmpeg', [
      '-nostdin', '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=#FF0000:s=360x640:r=24:d=2.5',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', redClip,
    ]);
    execFileSync('ffmpeg', [
      '-nostdin', '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'color=c=#0000FF:s=360x640:r=24:d=2.5',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', blueClip,
    ]);
    execFileSync('ffmpeg', [
      '-nostdin', '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'sine=frequency=240:sample_rate=44100:d=3.0', '-ac', '2', wavFile,
    ]);

    const tRed = saveTempUploadedBuffer(fs.readFileSync(redClip), 'mp4');
    const tBlue = saveTempUploadedBuffer(fs.readFileSync(blueClip), 'mp4');
    const tWav = saveTempUploadedBuffer(fs.readFileSync(wavFile), 'wav');

    const started = startFfmpegMasterRenderJob(tmpRoot, {
      projectTitle: 'v7.0利落硬切验证',
      width: 360,
      height: 640,
      fps: 24,
      totalDurationSec: 3.0,
      masterWavTempId: tWav,
      segments: [
        {
          shotId: 's1',
          globalIndex: 1,
          actIndex: 1,
          effectiveDurationSec: 1.5,
          playbackRate: 1.0,
          videoTempId: tRed,
          videoOffsetInFileSec: 0,
          transitionToNext: 'cut',
        },
        {
          shotId: 's2',
          globalIndex: 2,
          actIndex: 1,
          effectiveDurationSec: 1.5,
          playbackRate: 1.0,
          videoTempId: tBlue,
          videoOffsetInFileSec: 0,
          transitionToNext: 'cut',
        },
      ],
      overlayIntervals: [{ durationSec: 3.0, pngBase64: null }],
    });

    let snap = getFfmpegRenderJobStatus(started.jobId);
    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline && snap && snap.status === 'running') {
      await new Promise((r) => setTimeout(r, 90));
      snap = getFfmpegRenderJobStatus(started.jobId);
    }
    assert.equal(snap?.status, 'done', `Cut render failed: ${snap?.error}`);

    const rawFrames = execFileSync('ffmpeg', [
      '-nostdin', '-hide_banner', '-loglevel', 'error',
      '-i', snap!.result!.mp4Path,
      '-vf', 'format=rgb24,crop=2:2:180:320',
      '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-',
    ]);
    // Frame 35 (last frame of Shot 1) must remain 100% pure Red, Frame 36 (first frame of Shot 2) immediately 100% pure Blue
    const r35 = rawFrames[35 * 12];
    const b35 = rawFrames[35 * 12 + 2];
    const r36 = rawFrames[36 * 12];
    const b36 = rawFrames[36 * 12 + 2];
    assert.ok(r35 > 220 && b35 < 25, `Frame 35 before straight cut must stay pure Red, got R=${r35}, B=${b35}`);
    assert.ok(b36 > 220 && r36 < 25, `Frame 36 after straight cut must switch cleanly to pure Blue, got R=${r36}, B=${b36}`);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('v7.0 DEFAULT_V70_HEMOSTASIS_300S_BUNDLE enforces 36-shot 4-gear variable rhythm (3.5s..14.6s), Two Iron Laws, 300.000s WAV silence-canyon sync, and 4-gear alignment', () => {
  const proj = DEFAULT_V70_HEMOSTASIS_300S_BUNDLE.project;
  assert.equal(proj.projectId, 'proj-hemostasis-v70-variablerhythm-300s');
  assert.equal(proj.shots.length, 36);
  assert.equal(proj.ingredients.length, 0);

  const sumDur = Math.round(proj.shots.reduce((a, s) => a + s.durationSec, 0) * 100) / 100;
  assert.equal(sumDur, 300.0, 'All 36 variable-rhythm shots must sum to exact 300.00s');

  const durs = proj.shots.map((s) => s.durationSec);
  const minDur = Math.min(...durs);
  const maxDur = Math.max(...durs);
  assert.ok(minDur <= 3.6, `Expected rapid_impact shots <= 3.6s, got min=${minDur}`);
  assert.ok(maxDur >= 13.7 && maxDur <= 14.8, `Expected deep_long_take/breathing_swell shots 13.7s..14.8s (<15s), got max=${maxDur}`);

  // Verify all 4 rhythm gears & all 3 transition modes are actively utilized
  const gearCounts = new Map<string, number>();
  const transCounts = new Map<string, number>();
  const forbiddenZh = ['光波', '发光', '金色穿孔', '珍珠微泡', '晨曦', '峡谷', '光环', '魔法'];
  const forbiddenEn = [
    'torpedo', 'constellation', 'cathedral', 'canyon', 'sunbeam', 'morning',
    'caustic', 'halo', 'glowing', 'neon', 'laser', 'magic', 'grappling hook',
    'scissors', 'concrete', 'rebar', 'scaffolding', 'scaffold',
  ];

  for (const s of proj.shots) {
    assert.ok(s.rhythmGear, `Shot ${s.id} missing rhythmGear`);
    assert.ok(s.shotScale, `Shot ${s.id} missing shotScale`);
    assert.ok(s.transitionToNext, `Shot ${s.id} missing transitionToNext`);
    gearCounts.set(s.rhythmGear!, (gearCounts.get(s.rhythmGear!) || 0) + 1);
    transCounts.set(s.transitionToNext!, (transCounts.get(s.transitionToNext!) || 0) + 1);

    for (const badZh of forbiddenZh) {
      assert.ok(!s.narrationZh.includes(badZh), `Forbidden misleading term "${badZh}" in ${s.id}: ${s.narrationZh}`);
    }
    const lowEn = s.flowPromptEn.toLowerCase();
    for (const badEn of forbiddenEn) {
      assert.ok(!lowEn.includes(badEn), `Forbidden non-biological term "${badEn}" in ${s.id}: ${s.flowPromptEn}`);
    }
    assert.ok(lowEn.includes('vertical 9:16'), `Shot ${s.id} must lock Vertical 9:16 portrait`);
    assert.ok(lowEn.includes('strictly no speech, no dialogue, no background music'), `Shot ${s.id} must preserve pure 3D spatial foley SFX`);
  }

  assert.equal(gearCounts.get('rapid_impact'), 11);
  assert.equal(gearCounts.get('narrative_drive'), 13);
  assert.equal(gearCounts.get('deep_long_take'), 7);
  assert.equal(gearCounts.get('breathing_swell'), 5);
  assert.equal(transCounts.get('cut'), 22);
  assert.equal(transCounts.get('dissolve'), 9);
  assert.equal(transCounts.get('dip_dark'), 5);

  // Verify 4-Gear Alignment Pacing & JSON roundtrip preservation
  const videos = proj.shots.map((s, idx) => ({
    id: `v70-vid-${idx + 1}`,
    fileName: `Shot_${idx + 1}.mp4`,
    objectUrl: `blob:v70_${idx + 1}`,
    naturalDurationSec: 15.0,
    width: 720,
    height: 1280,
    assignedTargetId: s.id,
  }));
  const narrations = proj.shots.map((s, idx) => ({
    id: `nar-split-${s.id}-${idx}`,
    fileName: `nar_${idx + 1}.wav`,
    objectUrl: `blob:a70_${idx + 1}`,
    durationSec: s.durationSec,
    assignedShotId: s.id,
  }));
  const plans = computeAudioVideoAlignment(proj.shots, videos, narrations, 'per_shot', true);
  assert.equal(plans.length, 36);
  assert.equal(plans[35].timelineEndSec, 300.0);
  for (const p of plans) {
    if (p.rhythmGear === 'rapid_impact') {
      assert.ok(p.playbackRate <= 1.24, `rapid_impact shot ${p.shotId} rate ${p.playbackRate} must stay <= 1.24x crisp punchy range`);
    } else if (p.rhythmGear === 'deep_long_take') {
      assert.ok(p.playbackRate >= 1.05 && p.playbackRate <= 1.35, `deep_long_take shot ${p.shotId} rate ${p.playbackRate} must span full 15s Veo choreography smoothly`);
    }
    assert.ok(p.transitionToNext, `Alignment plan ${p.shotId} must propagate transitionToNext`);
  }

  const parsedRoundtrip = parseAndValidateProjectJson(JSON.stringify(proj));
  assert.ok(parsedRoundtrip.ok && parsedRoundtrip.project);
  assert.equal(parsedRoundtrip.project!.shots[1].rhythmGear, 'rapid_impact');
  assert.equal(parsedRoundtrip.project!.shots[5].transitionToNext, 'dissolve');
  assert.equal(parsedRoundtrip.project!.shots[6].transitionToNext, 'dip_dark');

  // Verify compileDirectorPrompt includes v7.0 4-gear variable-rhythm & selective transition instructions
  const directorPrompt = compileDirectorPrompt({
    topic: proj.topic,
    visualStyle: INITIAL_PRESETS_COLLECTION.visualStyles[0],
    aspectRatio: INITIAL_PRESETS_COLLECTION.aspectRatios.find((a) => a.id === 'ar-9-16')!,
    effectiveWidth: 720,
    effectiveHeight: 1280,
    narrativeStyle: INITIAL_PRESETS_COLLECTION.narrativeStyles[0],
    targetDurationSec: 300,
    charsPerMinute: 215,
    flowStrategy: INITIAL_PRESETS_COLLECTION.flowStrategies.find((f) => f.id === 'fs-independent-fast')!,
    titleSubtitle: INITIAL_PRESETS_COLLECTION.titleSubtitles[0],
    activeGuardrails: INITIAL_PRESETS_COLLECTION.guardrails.filter((g) => g.enabled),
  });
  assert.ok(directorPrompt.includes('rapid_impact') && directorPrompt.includes('deep_long_take'));
  assert.ok(directorPrompt.includes('transitionToNext'));

  // Verify Chrome Extension v7.0.2 embeds DEFAULT_V70_HEMOSTASIS_300S_BUNDLE and auto-migrates v6.8/v6.9 savedProject
  const extFiles = buildUniversalChromeExtensionFiles(proj);
  const sidepanelJs = extFiles.find((f) => f.path === 'sidepanel.js')!.content;
  assert.ok(sidepanelJs.includes(`const SIDEPANEL_VER = '${FLOW_STUDIO_VERSION}';`));
  assert.ok(sidepanelJs.includes('proj-hemostasis-v70-variablerhythm-300s'));
  assert.ok(sidepanelJs.includes("res.savedProject.projectId === 'proj-human-immune-v68-purescience-compare-20s'"));

  // Verify auto_audio auto-matching & real 300.000s WAV zero-RMS silence canyons across all 35 cuts
  const matched = matchProjectAudioFiles(PROJECT_ROOT, {
    projectTitle: proj.title,
    narrationFile: proj.expectedAudioAssets?.narrationFile,
    bgmFile: proj.expectedAudioAssets?.bgmFile,
    keywords: proj.expectedAudioAssets?.keywords,
  });
  assert.equal(matched.narration?.fileName, '黄金300秒凝血史诗_v70变速纪实版_1倍原声旁白_Charon.wav');
  assert.equal(matched.bgm?.fileName, '黄金300秒凝血史诗_v70五乐章交响配乐_Lyria35.mp3');

  const wavPath = path.join(PROJECT_ROOT, 'auto_audio', '黄金300秒凝血史诗_v70变速纪实版_1倍原声旁白_Charon.wav');
  assert.ok(fs.existsSync(wavPath), `Mastered 300s WAV missing at ${wavPath}`);
  const buf = fs.readFileSync(wavPath);
  const sr = buf.readUInt32LE(24);
  const numCh = buf.readUInt16LE(22);
  let offset = 12;
  let dataSize = 0;
  while (offset < buf.length - 8) {
    const id = buf.toString('ascii', offset, offset + 4);
    const sz = buf.readUInt32LE(offset + 4);
    if (id === 'data') {
      offset += 8;
      dataSize = sz;
      break;
    }
    offset += 8 + sz;
  }
  const totalSamples = Math.floor(dataSize / (2 * numCh));
  assert.equal(Math.round((totalSamples / sr) * 1000) / 1000, 300.0, 'Mastered v7.0 WAV must equal exact 300.000s');

  let cumSec = 0;
  const winSamples = Math.floor(0.10 * sr); // +/- 100ms around every cut
  for (let i = 0; i < proj.shots.length - 1; i++) {
    cumSec = Math.round((cumSec + proj.shots[i].durationSec) * 100) / 100;
    const centerSample = Math.round(cumSec * sr);
    let sumSq = 0;
    let cnt = 0;
    for (let s = centerSample - winSamples; s <= centerSample + winSamples; s++) {
      const val = buf.readInt16LE(offset + s * 2 * numCh) / 32768;
      sumSq += val * val;
      cnt++;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, cnt));
    assert.ok(rms < 0.0005, `Cut #${i + 1} at ${cumSec}s must sit inside pure zero-RMS silence canyon, got RMS=${rms}`);
  }
});

test('v7.0.2 36-shot 9-row virtual-scroll harvest maps all 36 shots 1:1 and prevents partial top-only scans from scrambling Shot #17 into Shot #1', () => {
  const proj = DEFAULT_V70_HEMOSTASIS_300S_BUNDLE.project;
  // Simulate 36 Google Flow cards arranged 4 per row across 9 rows (index 0 = Shot #36 at top-left; index 35 = Shot #1 at bottom-right)
  const full36Canvas = Array.from({ length: 36 }, (_, gridIdx) => {
    const shotNumber = 36 - gridIdx; // 36 down to 1
    const row = Math.floor(gridIdx / 4);
    const col = gridIdx % 4;
    return {
      clipId: `flow_clip_${gridIdx + 1}`,
      url: `https://storage.googleapis.com/flow/vid_shot_${shotNumber}.mp4?sig=abc`,
      cleanUrl: `https://storage.googleapis.com/flow/vid_shot_${shotNumber}.mp4`,
      durationSec: 15,
      width: 720,
      height: 1280,
      visualTop: 76 + row * 266,
      visualLeft: 718 + col * 156,
      tileImgNorm: `https://lh3.googleusercontent.com/poster_shot_${shotNumber}`,
    };
  });

  const fullPlan = planChronologicalHarvestSelection(full36Canvas, proj, {}, { reachedCanvasBottom: true });
  assert.equal(fullPlan.topology, 'per_shot');
  assert.equal(fullPlan.selectedClips.length, 36);
  for (let i = 0; i < 36; i++) {
    assert.equal(fullPlan.selectedClips[i].assignedTargetId, proj.shots[i].id);
    assert.equal(fullPlan.selectedClips[i].cleanUrl, `https://storage.googleapis.com/flow/vid_shot_${i + 1}.mp4`);
  }

  // Simulate an interrupted top-only scan (reachedCanvasBottom = false) returning only top 20 newest cards (Shots #36..#17)
  const top20Only = full36Canvas.slice(0, 20);
  const partialPlan = planChronologicalHarvestSelection(top20Only, proj, {}, { reachedCanvasBottom: false });
  assert.equal(partialPlan.selectedClips.length, 20);
  assert.equal(partialPlan.selectedClips[0].assignedTargetId, 'hem-v70-s17', 'Oldest of top-20 must stay at Shot #17, never shift to Shot #1!');
  assert.equal(partialPlan.selectedClips[19].assignedTargetId, 'hem-v70-s36');

  // Verify computeAudioVideoAlignment never duplicates s17 video onto s01 when explicit shot IDs are bound
  const partialVideos = partialPlan.selectedClips.map((c, idx) => ({
    id: `pv-${idx}`,
    fileName: c.suggestedFileName,
    objectUrl: c.url,
    naturalDurationSec: 15,
    width: 720,
    height: 1280,
    assignedTargetId: c.assignedTargetId,
  }));
  const alignPlans = computeAudioVideoAlignment(proj.shots, partialVideos, [], 'per_shot', true);
  assert.equal(alignPlans[0].hasRealVideo, false, 'Unbound Shot #1 must NOT borrow Shot #17 video');
  assert.equal(alignPlans[16].hasRealVideo, true, 'Bound Shot #17 must match its exact video');
  assert.equal(alignPlans[35].hasRealVideo, true, 'Bound Shot #36 must match its exact video');

  // Verify extension content.js & background.js contain v7.0.2 Shadow-DOM + Wheel + Overlap-Anchor Harvester
  const extFiles = buildUniversalChromeExtensionFiles(proj);
  const contentJs = extFiles.find((f) => f.path === 'content.js')!.content;
  const bgJs = extFiles.find((f) => f.path === 'background.js')!.content;
  assert.ok(contentJs.includes('canElementActuallyScroll'));
  assert.ok(contentJs.includes('extractAnyCardPosterNorm'));
  assert.ok(contentJs.includes('virtualGlobalOffset'));
  assert.ok(contentJs.includes('snapshotLiveCardElementTops'));
  assert.ok(contentJs.includes('measureLiveCardElementShiftDy'));
  assert.ok(contentJs.includes('computeSafeUnoccludedCardHoverPoint'));
  assert.ok(contentJs.includes('CDP_MOUSE_WHEEL'));
  assert.ok(bgJs.includes("if (msg.type === 'CDP_MOUSE_WHEEL')"));
  assert.ok(bgJs.includes('forceReharvestAll: msg.forceReharvestAll !== false'));
});


test('v7.0.3 single-source version sync (zero stale v6.8/v6.9.0/127.0.2.1) & persistent local harvested-clip disk cache for instant volume re-synthesis', () => {
  const repoRoot = path.resolve(__dirname, '../..');
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8')) as {
    version: string;
  };
  assert.equal(pkg.version, '7.2.1');
  assert.equal(FLOW_STUDIO_VERSION, pkg.version);

  // 1. Verify zero 127.0.2.1 typo or hardcoded stale server/header versions
  const startScript = fs.readFileSync(path.join(repoRoot, 'scripts/win11-start.mjs'), 'utf8');
  assert.ok(startScript.includes('http://127.0.0.1:${PORT}'), 'win11-start must bind 127.0.0.1');
  assert.ok(!startScript.includes('127.0.2.1'), 'win11-start must not contain 127.0.2.1');

  const serverSrc = fs.readFileSync(path.join(repoRoot, 'server.ts'), 'utf8');
  assert.ok(!serverSrc.includes('6.9.0'), 'server.ts must not contain hardcoded 6.9.0');
  assert.ok(serverSrc.includes('hubVersion: APP_VERSION'), 'server.ts must expose dynamic APP_VERSION');

  const topHeaderSrc = fs.readFileSync(path.join(repoRoot, 'src/components/TopHeader.tsx'), 'utf8');
  assert.ok(!topHeaderSrc.includes('>v6.8<'), 'TopHeader must not hardcode v6.8');
  assert.ok(topHeaderSrc.includes('v{FLOW_STUDIO_VERSION}'), 'TopHeader must render dynamic FLOW_STUDIO_VERSION');
  assert.ok(!/\blg:h-14\b/.test(topHeaderSrc), 'TopHeader must not lock fixed lg:h-14 height on flex-wrap header');
  assert.ok(topHeaderSrc.includes('min-h-14'), 'TopHeader must use adaptive min-h-14 so medium viewports never overlap below');

  for (const batName of [
    '1_首次安装环境与FFmpeg自检.bat',
    '2_启动_FlowStudio本地全自动中枢.bat',
    '4_初始化Git并推送到GitHub.bat',
    '5_一键应用Git升级补丁.bat',
  ]) {
    const batRaw = fs.readFileSync(path.join(repoRoot, batName));
    const batStr = batRaw.toString('utf8');
    assert.ok(!batStr.includes('v6.9.0'), `${batName} must not carry stale v6.9.0 window title`);
    assert.ok(batRaw.every((b) => b < 128), `${batName} must stay pure 7-bit ASCII`);
  }

  const extFiles = buildUniversalChromeExtensionFiles(DEFAULT_V70_HEMOSTASIS_300S_BUNDLE.project);
  for (const f of extFiles) {
    assert.ok(!f.content.includes('127.0.2.1'), `Extension file ${f.path} must not contain 127.0.2.1`);
  }
  const mf = JSON.parse(extFiles.find((f) => f.path === 'manifest.json')!.content) as {
    version: string;
    name: string;
    action: { default_title: string };
  };
  assert.equal(mf.version, FLOW_STUDIO_VERSION);
  assert.ok(mf.name.includes(`v${FLOW_STUDIO_VERSION}`));
  assert.ok(mf.action.default_title.includes(`v${FLOW_STUDIO_VERSION}`));

  // 2. Verify persistent local harvested-clip disk cache round-trip & path-traversal protection
  const tmpProjectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-v703-harvest-cache-'));
  try {
    const fakeMp4A = Buffer.alloc(128, 0x41);
    const fakeMp4B = Buffer.alloc(256, 0x42);
    saveHarvestedClipToDiskCache(tmpProjectRoot, {
      projectId: 'proj-v70-hemostasis-300s-9x16',
      assignedTargetId: 'shot-01',
      fileName: 'Shot_01_Rupture.mp4',
      topology: 'per_shot',
      naturalDurationSec: 8,
      width: 720,
      height: 1280,
      buffer: fakeMp4A,
    });
    saveHarvestedClipToDiskCache(tmpProjectRoot, {
      projectId: 'proj-v70-hemostasis-300s-9x16',
      assignedTargetId: 'shot-36',
      fileName: 'Shot_36_Finale.mp4',
      topology: 'per_shot',
      naturalDurationSec: 8,
      width: 720,
      height: 1280,
      buffer: fakeMp4B,
    });

    const manifest = listHarvestedClipsFromDiskCache(
      tmpProjectRoot,
      'proj-v70-hemostasis-300s-9x16'
    );
    assert.ok(manifest, 'Expected saved harvest cache manifest');
    assert.equal(manifest!.topology, 'per_shot');
    assert.equal(manifest!.clips.length, 2);
    assert.equal(manifest!.clips[0].assignedTargetId, 'shot-01');
    assert.equal(manifest!.clips[1].assignedTargetId, 'shot-36');

    const resolved01 = resolveHarvestedClipDiskPath(
      tmpProjectRoot,
      'proj-v70-hemostasis-300s-9x16',
      manifest!.clips[0].storedFile
    );
    assert.ok(resolved01 && fs.existsSync(resolved01));
    assert.equal(fs.readFileSync(resolved01!).byteLength, 128);

    // Reject path traversal or reading manifest.json via clip endpoint
    assert.equal(
      resolveHarvestedClipDiskPath(tmpProjectRoot, 'proj-v70-hemostasis-300s-9x16', '../evil.mp4'),
      null
    );
    assert.equal(
      resolveHarvestedClipDiskPath(tmpProjectRoot, 'proj-v70-hemostasis-300s-9x16', 'manifest.json'),
      null
    );
  } finally {
    fs.rmSync(tmpProjectRoot, { recursive: true, force: true });
  }
});


test('v7.1.0 full-lifecycle media persistence (manual upload clipId, reorder, target reassign, single delete, explicit clear) & rendered MP4 output discovery across F5 reloads', () => {
  const tmpProjectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'flow-v710-persist-'));
  try {
    const projId = 'proj-v71-refresh-proof';
    // 1. Simulate manual drag-and-drop of 3 local video clips with distinct clipIds
    saveHarvestedClipToDiskCache(tmpProjectRoot, {
      projectId: projId,
      clipId: 'vid_1000_0',
      replaceByTarget: false,
      assignedTargetId: 'shot-01',
      fileName: 'Local_Clip_A.mp4',
      topology: 'per_shot',
      autoSpeedAlign: true,
      naturalDurationSec: 8,
      width: 720,
      height: 1280,
      buffer: Buffer.alloc(160, 0x11),
    });
    saveHarvestedClipToDiskCache(tmpProjectRoot, {
      projectId: projId,
      clipId: 'vid_1000_1',
      replaceByTarget: false,
      assignedTargetId: 'shot-02',
      fileName: 'Local_Clip_B.mp4',
      topology: 'per_shot',
      autoSpeedAlign: true,
      naturalDurationSec: 8,
      width: 720,
      height: 1280,
      buffer: Buffer.alloc(200, 0x22),
    });
    saveHarvestedClipToDiskCache(tmpProjectRoot, {
      projectId: projId,
      clipId: 'vid_1000_2',
      replaceByTarget: false,
      assignedTargetId: 'shot-03',
      fileName: 'Local_Clip_C.mp4',
      topology: 'per_shot',
      autoSpeedAlign: true,
      naturalDurationSec: 8,
      width: 720,
      height: 1280,
      buffer: Buffer.alloc(240, 0x33),
    });

    // 2. Simulate user reordering B before A, re-binding B -> shot-01 & A -> shot-02, and deleting C!
    const synced = syncHarvestedClipsManifestInDiskCache(tmpProjectRoot, {
      projectId: projId,
      topology: 'per_shot',
      autoSpeedAlign: false,
      items: [
        { clipId: 'vid_1000_1', assignedTargetId: 'shot-01', fileName: 'Local_Clip_B.mp4' },
        { clipId: 'vid_1000_0', assignedTargetId: 'shot-02', fileName: 'Local_Clip_A.mp4' },
      ],
    });
    assert.ok(synced, 'Synced manifest should be persisted');
    assert.equal(synced!.clips.length, 2, 'Deleted clip C must be removed from manifest');
    assert.equal(synced!.autoSpeedAlign, false, 'Updated autoSpeedAlign must persist');
    assert.equal(synced!.clips[0].clipId, 'vid_1000_1');
    assert.equal(synced!.clips[0].assignedTargetId, 'shot-01');
    assert.equal(synced!.clips[1].clipId, 'vid_1000_0');
    assert.equal(synced!.clips[1].assignedTargetId, 'shot-02');

    // Verify orphaned C binary file was garbage-collected on disk
    assert.equal(
      resolveHarvestedClipDiskPath(tmpProjectRoot, projId, 'vid_1000_2.mp4'),
      null,
      'Deleted clip C binary file must be cleaned from disk cache'
    );

    // Simulate F5 reload reading back from disk
    const reloaded = listHarvestedClipsFromDiskCache(tmpProjectRoot, projId);
    assert.ok(reloaded);
    assert.equal(reloaded!.clips.length, 2);
    assert.equal(reloaded!.clips[0].fileName, 'Local_Clip_B.mp4');

    // 3. Verify scanProjectRenderedOutputs discovers rendered Master MP4 versions for the active project
    const title = '皮肤划破后的黄金300秒：百亿血小板、纤维蛋白结网与血管重塑工程';
    const outDir1 = path.join(
      tmpProjectRoot,
      'output',
      '20261212_010000_皮肤划破后的黄金300秒_百亿血小板_纤维蛋白结网与血管重塑工程'
    );
    const outDir2 = path.join(
      tmpProjectRoot,
      'output',
      '20261212_011500_皮肤划破后的黄金300秒_百亿血小板_纤维蛋白结网与血管重塑工程'
    );
    const unrelatedDir = path.join(tmpProjectRoot, 'output', '20261212_011000_人体免疫史诗');
    fs.mkdirSync(outDir1, { recursive: true });
    fs.mkdirSync(outDir2, { recursive: true });
    fs.mkdirSync(unrelatedDir, { recursive: true });

    const mp4V1 = path.join(outDir1, '黄金300秒_v1_720p_Master.mp4');
    const mp4V2 = path.join(outDir2, '黄金300秒_v2_降人声_720p_Master.mp4');
    fs.writeFileSync(mp4V1, Buffer.alloc(4096, 0xaa));
    fs.utimesSync(mp4V1, new Date(1700000000000), new Date(1700000000000));
    fs.writeFileSync(mp4V2, Buffer.alloc(8192, 0xbb));
    fs.utimesSync(mp4V2, new Date(1700000600000), new Date(1700000600000));
    fs.writeFileSync(path.join(unrelatedDir, '免疫_Master.mp4'), Buffer.alloc(4096, 0xcc));

    const foundOutputs = scanProjectRenderedOutputs(tmpProjectRoot, title, 5);
    assert.equal(foundOutputs.length, 2, 'Must find both rendered versions and ignore unrelated projects');
    assert.equal(foundOutputs[0].fileName, '黄金300秒_v2_降人声_720p_Master.mp4', 'Newest render must be first');
    assert.equal(foundOutputs[1].fileName, '黄金300秒_v1_720p_Master.mp4');

    // 4. Verify explicit clear removes project video cache
    assert.equal(clearHarvestedClipsDiskCache(tmpProjectRoot, projId), true);
    assert.equal(listHarvestedClipsFromDiskCache(tmpProjectRoot, projId), null);
  } finally {
    fs.rmSync(tmpProjectRoot, { recursive: true, force: true });
  }
});


test('v7.2.0 cinema typography engine: 8 curated subtitle presets, 7 title skins, 2-tier chapter split, smart scientific keyword highlighting & balanced 9:16 wrapping', () => {
  // 1. Verify 8 curated presets & 7 title skins
  assert.equal(INITIAL_PRESETS_COLLECTION.titleSubtitles.length, 8);
  assert.equal(Object.keys(TITLE_SKIN_LABELS).length, 7);
  const presetIds = new Set(INITIAL_PRESETS_COLLECTION.titleSubtitles.map((p) => p.id));
  for (const expectedId of [
    'ts-timed-antimask',
    'ts-cinema-serif',
    'ts-tech-hud',
    'ts-editorial-mag',
    'ts-intro-cover-only',
    'ts-corner-persistent',
    'ts-clean-immersive',
    'ts-pure-raw-clean',
  ]) {
    assert.ok(presetIds.has(expectedId), `Missing built-in subtitle preset ${expectedId}`);
  }

  // 2. Verify two-tier chapter eyebrow + headline split & intro cover colon split
  const chap = splitChapterTitleParts('第一章·真皮破口与微动脉急缩', 1, false);
  assert.equal(chap.eyebrow, 'CHAPTER 01  ·  第一章');
  assert.equal(chap.headline, '真皮破口与微动脉急缩');
  assert.equal(chap.subheadline, '');

  const cover = splitChapterTitleParts(
    '皮肤划破后的黄金300秒：百亿血小板、纤维蛋白结网与血管重塑工程',
    1,
    true
  );
  assert.equal(cover.headline, '皮肤划破后的黄金300秒');
  assert.equal(cover.subheadline, '百亿血小板、纤维蛋白结网与血管重塑工程');

  // 3. Verify smart number/unit/quoted-term highlight tokenization preserves 100% verbatim text
  const line = '短短300秒内，百亿血小板筑起15微米“初级止血栓”';
  const tokens = tokenizeSubtitleHighlights(line, true);
  assert.equal(tokens.map((t) => t.text).join(''), line, 'Tokenizer must preserve exact text');
  const highlighted = tokens.filter((t) => t.isHighlight).map((t) => t.text);
  assert.ok(highlighted.includes('300秒'));
  assert.ok(highlighted.includes('百亿'));
  assert.ok(highlighted.includes('15微米'));
  assert.ok(highlighted.includes('“初级止血栓”'));

  // Disabled highlight returns single monochrome token
  const mono = tokenizeSubtitleHighlights(line, false);
  assert.equal(mono.length, 1);
  assert.equal(mono[0].isHighlight, false);

  // 4. Verify balanced 2-line comma split (<= 2*cap) & 3-line safety cap (> 2*cap) never split numbers from units
  const wrapped2 = wrapSubtitleLines('血管破口在0.1秒内触发急缩，瞬间把失血量压低70%', 16);
  assert.equal(wrapped2.length, 2);
  assert.equal(wrapped2.join(''), '血管破口在0.1秒内触发急缩，瞬间把失血量压低70%');
  assert.ok(wrapped2[0].endsWith('，'), 'Should prefer splitting cleanly right after Chinese comma');

  const wrapped3 = wrapSubtitleLines('血管破口在0.1秒内触发平滑肌剧烈反射收缩，瞬间把失血流速压低70%', 16);
  assert.equal(wrapped3.length, 3);
  assert.equal(wrapped3.join(''), '血管破口在0.1秒内触发平滑肌剧烈反射收缩，瞬间把失血流速压低70%');
});


test('v7.2.1 high-contrast dual-stroke platform safe-zone overlay renders mock UI labels in preview and auto-hides 100% during export', () => {
  const ops: string[] = [];
  const drawnTexts: string[] = [];
  const mockCtx = {
    save: () => ops.push('save'),
    restore: () => ops.push('restore'),
    clearRect: () => ops.push('clearRect'),
    fillRect: () => ops.push('fillRect'),
    strokeRect: () => ops.push('strokeRect'),
    beginPath: () => ops.push('beginPath'),
    closePath: () => ops.push('closePath'),
    moveTo: () => ops.push('moveTo'),
    lineTo: () => ops.push('lineTo'),
    quadraticCurveTo: () => ops.push('qCurve'),
    arc: () => ops.push('arc'),
    ellipse: () => ops.push('ellipse'),
    roundRect: () => ops.push('roundRect'),
    fill: () => ops.push('fill'),
    stroke: () => ops.push('stroke'),
    setLineDash: () => ops.push('setLineDash'),
    translate: () => {},
    rotate: () => {},
    scale: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    measureText: (txt: string) => ({ width: txt.length * 14 }),
    fillText: (txt: string) => {
      drawnTexts.push(txt);
    },
    strokeText: () => {},
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    miterLimit: 10,
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D;

  const ar916 = INITIAL_PRESETS_COLLECTION.aspectRatios.find((a) => a.id === 'ar-9-16')!;
  drawPlatformSafeZoneOverlay(mockCtx, 1080, 1920, ar916);

  // Must draw dual-layer strokeRect (dark backing + bright dashed foreground) and clear Chinese UI zone labels
  const strokeRectCount = ops.filter((o) => o === 'strokeRect').length;
  assert.equal(strokeRectCount, 2, 'Safe-zone box must use dual-stroke (dark backing + bright foreground) for universal contrast');
  assert.ok(drawnTexts.some((t) => t.includes('安全净空参考')));
  assert.ok(drawnTexts.some((t) => t.includes('右侧图标 16%')));
  assert.ok(drawnTexts.some((t) => t.includes('底部账号 / 简介文案遮挡区 (20%)')));
  assert.ok(drawnTexts.includes('点赞') && drawnTexts.includes('评论'));

  // Verify renderCompositeFrame NEVER draws safe-zone overlay when isExporting === true even if showSafeZoneOverlay === true!
  drawnTexts.length = 0;
  const proj = DEFAULT_V70_HEMOSTASIS_300S_BUNDLE.project;
  const plans = computeAudioVideoAlignment(proj.shots, [], [], 'per_shot', true);
  renderCompositeFrame({
    ctx: mockCtx,
    canvasWidth: 1080,
    canvasHeight: 1920,
    currentTimeSec: 5.0,
    project: proj,
    visualStyle: INITIAL_PRESETS_COLLECTION.visualStyles[0],
    aspectRatio: ar916,
    titleSubtitle: INITIAL_PRESETS_COLLECTION.titleSubtitles[0],
    alignmentPlans: plans,
    subtitles: [],
    showSafeZoneOverlay: true,
    isExporting: true,
  });
  assert.ok(
    !drawnTexts.some((t) => t.includes('安全净空参考')),
    'Safe-zone overlay must be 100% hidden when isExporting is true'
  );
});
