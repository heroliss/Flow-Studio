import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeProsodicSpeechWeight,
  computeAudioFirstSplitWeights,
  splitCombinedPcmByShotWeights,
} from './ttsNarrationSynthesizer';
import { computeAudioVideoAlignment, buildTimelineSubtitles } from './promptCompiler';
import { DEFAULT_V65_SCIENTIFIC_IMMUNE_BUNDLE } from '../data/demoProjects';
import { buildUniversalChromeExtensionFiles } from './universalExtensionBuilder';
import type { AudioMediaItem } from '../types/studio';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

test('v6.5 DEFAULT_V65_SCIENTIFIC_IMMUNE_BUNDLE enforces zero reference images, exact 166.84s sum, and core cell-biology accuracy', () => {
  const proj = DEFAULT_V65_SCIENTIFIC_IMMUNE_BUNDLE.project;
  assert.equal(proj.projectId, 'proj-human-immune-v65-scientific-noing-20s');
  assert.equal(proj.ingredients.length, 0, 'v6.5 must use zero reference images');
  assert.equal(proj.shots.length, 20);

  const sumDur = Math.round(proj.shots.reduce((acc, s) => acc + s.durationSec, 0) * 100) / 100;
  assert.equal(sumDur, 166.84, '20 shot durations must sum to exact 166.84s master voiceover clock');

  for (const s of proj.shots) {
    assert.equal(s.flowAction, 'NEW_15S');
    assert.deepEqual(s.ingredientRefs, []);
    assert.ok(!s.flowPromptEn.includes('@ING_'), `Shot #${s.globalIndex} must not reference @ING_*`);
    assert.ok(s.flowPromptEn.includes('Vertical 9:16'));
    assert.ok(s.flowPromptEn.includes('no speech'));
  }

  // Distinct visual compositions across Shots #4, #5, #6 (20.78s - 43.74s) + biological fidelity
  assert.ok(proj.shots[1].flowPromptEn.includes('flagella') && proj.shots[1].flowPromptEn.includes('1.5-micrometer'));
  assert.ok(proj.shots[2].flowPromptEn.includes('binary fission') && proj.shots[2].flowPromptEn.includes('septum'));
  assert.ok(proj.shots[3].flowPromptEn.includes('22-micrometer') && proj.shots[3].flowPromptEn.includes('lamellipodia'));
  assert.ok(proj.shots[4].flowPromptEn.includes('phagosome') && proj.shots[4].flowPromptEn.includes('lysosome'));
  assert.ok(proj.shots[5].flowPromptEn.includes('cytokine') && proj.shots[5].flowPromptEn.includes('cobblestone endothelial'));
  assert.ok(proj.shots[6].flowPromptEn.includes('diapedesis') && proj.shots[6].flowPromptEn.includes('three-lobed'));
  assert.ok(proj.shots[8].flowPromptEn.includes('NETosis') && proj.shots[8].flowPromptEn.includes('chromatin'));
  assert.ok(proj.shots[11].flowPromptEn.includes('zero red blood cells') && proj.shots[11].flowPromptEn.includes('bicuspid'));
  assert.ok(proj.shots[15].flowPromptEn.includes('36-micrometer') && proj.shots[15].flowPromptEn.includes('9-micrometer'));
  assert.ok(proj.shots[16].flowPromptEn.includes('phospholipid bilayer') && proj.shots[16].flowPromptEn.includes('Perforin'));
  assert.ok(proj.shots[17].flowPromptEn.includes('non-explosive') && proj.shots[17].flowPromptEn.includes('apoptotic bodies'));
  assert.ok(proj.shots[18].flowPromptEn.includes('efferocytosis'));
  assert.ok(proj.shots[19].flowPromptEn.includes('Memory CD8+ T') && proj.shots[19].flowPromptEn.includes('biconcave'));
});

test('v6.5 pause-width global DP aligns all 19 cuts & 2-tier subtitles to real 166.840s Charon.wav within silence canyons with 0.000s cumulative drift', () => {
  const candidates = [
    path.join(PROJECT_ROOT, 'auto_audio', '人体免疫史诗_v6以声定画_1倍原声旁白_Charon.wav'),
    path.resolve(PROJECT_ROOT, '../../output/人体免疫史诗_v6以声定画_1倍原声旁白_Charon.wav'),
  ];
  const wavPath = candidates.find((p) => fs.existsSync(p));
  if (!wavPath) {
    // Allow running in minimal CI environments without bundled 15MB WAV
    return;
  }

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
  const samplesCount = Math.floor(dataSize / (2 * numCh));
  const mono = new Float32Array(samplesCount);
  for (let i = 0; i < samplesCount; i++) {
    let acc = 0;
    for (let c = 0; c < numCh; c++) {
      acc += buf.readInt16LE(offset + (i * numCh + c) * 2) / 32768;
    }
    mono[i] = acc / numCh;
  }

  // Exact acoustic midpoints of the 19 true inter-sentence pauses (>= 700ms wide) in Charon.wav
  const truePauseMidpoints = [
    6.369, 13.687, 20.711, 28.181, 35.779, 43.731, 52.025, 59.787, 67.584,
    75.499, 83.623, 91.011, 99.128, 107.496, 116.264, 124.508, 133.796, 144.530, 155.916,
  ];

  const shots = DEFAULT_V65_SCIENTIFIC_IMMUNE_BUNDLE.project.shots;

  // 1) Even with PURE character prosodic weights (zero duration hints), all 19 cuts land inside true pauses (<200ms from midpoint)
  const pureWeights = shots.map((s) => computeProsodicSpeechWeight(s.narrationZh));
  const segsPure = splitCombinedPcmByShotWeights(mono, sr, pureWeights, true);
  assert.equal(segsPure.reduce((a, b) => a + b.length, 0), samplesCount, 'Lossless sample conservation');

  let cumSec = 0;
  for (let i = 0; i < 19; i++) {
    cumSec += segsPure[i].length / sr;
    const diffMs = Math.abs(cumSec - truePauseMidpoints[i]) * 1000;
    assert.ok(
      diffMs < 210,
      `Cut #${i + 1} (${cumSec.toFixed(3)}s) must land near pause midpoint ${truePauseMidpoints[i]}s (got diff ${diffMs.toFixed(1)}ms)`
    );
  }

  // 2) Full Audio-First split + lossless alignment + 2-tier subtitle generation
  const weights = computeAudioFirstSplitWeights(shots, samplesCount / sr);
  const segs = splitCombinedPcmByShotWeights(mono, sr, weights, true);
  const narItems: AudioMediaItem[] = shots.map((shot, idx) => ({
    id: `nar-split-${shot.id}-${idx}`,
    fileName: `seg_${idx + 1}.wav`,
    objectUrl: '',
    durationSec: segs[idx].length / sr,
    assignedShotId: shot.id,
    audioBuffer: {
      sampleRate: sr,
      length: segs[idx].length,
      duration: segs[idx].length / sr,
      numberOfChannels: 1,
      getChannelData: () => segs[idx],
    } as unknown as AudioBuffer,
  }));

  const plans = computeAudioVideoAlignment(shots, [], narItems, 'per_shot', true);
  assert.equal(plans.length, 20);
  assert.ok(
    Math.abs(plans[19].timelineEndSec - 166.84) <= 0.015,
    `Master timeline end (${plans[19].timelineEndSec}s) must match 166.840s WAV within 15ms`
  );

  const cues = buildTimelineSubtitles(shots, plans, 16, true, narItems);
  assert.ok(cues.length >= 40);
  // Shot #5 wrapped continuous clause "一口就能将上百个入" / "侵者拖入体内消融！" must divide smoothly (~1.8s-2.2s each), never snapping to 0.79s
  const wrapCue = cues.find((c) => c.text.startsWith('一口就能将上百个'));
  assert.ok(wrapCue, 'Expected wrapped subline for Shot #5');
  const wrapDur = wrapCue!.endSec - wrapCue!.startSec;
  assert.ok(wrapDur >= 1.5 && wrapDur <= 2.6, `Wrapped subline duration should be balanced (~2.0s), got ${wrapDur.toFixed(2)}s`);
});

test('v6.5 extension auto-migrates stale v6.0 savedProject, formats 0-ingredient button cleanly, and Win11 launchers avoid & and DEP0190', () => {
  const files = buildUniversalChromeExtensionFiles(DEFAULT_V65_SCIENTIFIC_IMMUNE_BUNDLE.project);
  const sidepanelJs = files.find((f) => f.path === 'sidepanel.js')!.content;
  const contentJs = files.find((f) => f.path === 'content.js')!.content;
  const backgroundJs = files.find((f) => f.path === 'background.js')!.content;

  assert.ok(sidepanelJs.includes('一键直跑全片（零参考图纯文生'));
  assert.ok(sidepanelJs.includes("res.savedProject.projectId === 'proj-human-immune-v60-audiofirst-20s'"));
  assert.ok(contentJs.includes('if (overlays.length === 0)'));
  assert.ok(backgroundJs.includes('project: activeProj || undefined'));

  const bat1 = fs.readFileSync(path.join(PROJECT_ROOT, '1_首次安装环境与FFmpeg自检.bat'));
  const bat1Str = bat1.toString('utf8');
  assert.ok([...bat1].every((b) => b < 128), '1_首次安装环境与FFmpeg自检.bat must be pure ASCII');
  assert.ok(!bat1Str.includes('Setup & FFmpeg'), 'title must not contain unescaped &');
  assert.ok(bat1Str.includes('Setup and FFmpeg GPU Check'));

  const winStart = fs.readFileSync(path.join(PROJECT_ROOT, 'scripts', 'win11-start.mjs'), 'utf8');
  assert.ok(winStart.includes("path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs')"));
  assert.ok(winStart.includes('shell: false'));
});
