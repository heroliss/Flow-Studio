import { FLOW_STUDIO_VERSION } from '../version';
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
import {
  compileDirectorPrompt,
  computeAudioVideoAlignment,
  buildTimelineSubtitles,
} from './promptCompiler';
import {
  DEFAULT_VISUAL_STYLES,
  DEFAULT_ASPECT_RATIOS,
  DEFAULT_NARRATIVE_STYLES,
  DEFAULT_FLOW_STRATEGIES,
  DEFAULT_TITLE_SUBTITLES,
  DEFAULT_GUARDRAILS,
} from '../data/defaultPresets';
import {
  DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE,
  DEFAULT_V65_SCIENTIFIC_IMMUNE_BUNDLE,
  DEFAULT_V61_AUDIOFIRST_IMMUNE_BUNDLE,
} from '../data/demoProjects';
import { buildUniversalChromeExtensionFiles } from './universalExtensionBuilder';
import { matchProjectAudioFiles } from '../server/win11FfmpegHub';
import type { AudioMediaItem } from '../types/studio';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');

test('v6.8 narration/visual dual-track decoupling: zero ambiguous pseudo-physical terms in narrationZh & zero rhetorical/canyon/glowing bleed in flowPromptEn', () => {
  const proj = DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project;
  assert.equal(proj.projectId, 'proj-human-immune-v68-purescience-compare-20s');
  assert.equal(DEFAULT_V61_AUDIOFIRST_IMMUNE_BUNDLE.project.projectId, proj.projectId);
  assert.equal(proj.ingredients.length, 0, 'v6.8 comparison project must use zero reference images');
  assert.equal(proj.shots.length, 20);

  const sumDur = Math.round(proj.shots.reduce((acc, s) => acc + s.durationSec, 0) * 100) / 100;
  assert.equal(sumDur, 166.84, 'v6.8 must preserve exact 166.84s duration for 1:1 side-by-side comparison');

  // Verify musical stage boundary checkpoints match the 4-stage Lyria35 BGM transitions
  const act1End = Math.round(proj.shots.slice(0, 5).reduce((a, s) => a + s.durationSec, 0) * 100) / 100;
  const act2End = Math.round(proj.shots.slice(0, 10).reduce((a, s) => a + s.durationSec, 0) * 100) / 100;
  const shot18End = Math.round(proj.shots.slice(0, 18).reduce((a, s) => a + s.durationSec, 0) * 100) / 100;
  assert.ok(Math.abs(act1End - 36.0) <= 0.35, `Act 1 (${act1End}s) must align with 36.0s musical transition`);
  assert.ok(Math.abs(act2End - 76.0) <= 0.45, `Act 2 (${act2End}s) must align with 76.0s musical transition`);
  assert.ok(Math.abs(shot18End - 144.2) <= 0.35, `Shot 18 (${shot18End}s) must align with 144.2s healing piano transition`);

  // 1) Narration track: strictly ban misleading pseudo-physical colors, light-waves, crystals, pearl micro-bubbles, halos, and sunbeam canyons
  const bannedNarrationSubstrings = [
    '光波',
    '发光',
    '金色',
    '黄金',
    '青色',
    '蓝色铁骑',
    '特征晶体',
    '珍珠微泡',
    '珍珠',
    '晨曦',
    '光束',
    '峡谷',
    '光环',
  ];

  for (const s of proj.shots) {
    for (const bad of bannedNarrationSubstrings) {
      assert.ok(
        !s.narrationZh.includes(bad),
        `Shot #${s.globalIndex} narrationZh ("${s.narrationZh}") must NOT contain misleading pseudo-physical term "${bad}"`
      );
    }
  }

  // Confirm clearly marked vivid behavioral/role similes ARE preserved
  const fullNarration = proj.shots.map((s) => s.narrationZh).join('\n');
  assert.ok(fullNarration.includes('像失控的鱼雷群一样'), 'Explicit simile in Shot #2 should be preserved');
  assert.ok(fullNarration.includes('特种敢死队'), 'Explicit role metaphor in Shot #7 should be preserved');
  assert.ok(fullNarration.includes('像粘性天罗地网般'), 'Explicit simile in Shot #10 should be preserved');
  assert.ok(fullNarration.includes('像钥匙对准唯一锁孔'), 'Explicit receptor simile in Shot #14 should be preserved');

  // 2) Visual prompt track: strictly decoupled from rhetorical similes & fake glowing/canyon lighting
  const bannedVisualPromptRegex =
    /\b(torpedo|torpedoes|constellation|cathedral|beacon|beacons|canyon|canyons|sunbeam|sunbeams|halo|halos|glowing|luminous|pearl|laser)\b|light shaft/i;

  for (const s of proj.shots) {
    assert.equal(s.flowAction, 'NEW_15S');
    assert.deepEqual(s.ingredientRefs, []);
    assert.ok(s.flowPromptEn.includes('Vertical 9:16'));
    assert.ok(s.flowPromptEn.includes('Pure 3D spatial foley SFX:'));
    assert.ok(s.flowPromptEn.includes('strictly no speech, no dialogue, no background music, clean frame no text'));
    const badMatch = s.flowPromptEn.match(bannedVisualPromptRegex);
    assert.equal(
      badMatch,
      null,
      `Shot #${s.globalIndex} flowPromptEn must be strictly decoupled from rhetorical/glowing/canyon terms, found: ${badMatch?.[0]}`
    );
  }

  // Confirm key biological scale & anatomical constraints in decoupled visual prompts
  assert.ok(proj.shots[1].flowPromptEn.includes('1.5-micrometer') && proj.shots[1].flowPromptEn.includes('flagella'));
  assert.ok(proj.shots[3].flowPromptEn.includes('22-micrometer') && proj.shots[3].flowPromptEn.includes('no eyes, no mouth'));
  assert.ok(proj.shots[6].flowPromptEn.includes('13-micrometer') && proj.shots[6].flowPromptEn.includes('three-lobed'));
  assert.ok(proj.shots[11].flowPromptEn.includes('zero red blood cells') && proj.shots[11].flowPromptEn.includes('bicuspid'));
  assert.ok(proj.shots[15].flowPromptEn.includes('36-micrometer') && proj.shots[15].flowPromptEn.includes('9-micrometer'));
  assert.ok(proj.shots[16].flowPromptEn.includes('phospholipid bilayer') && proj.shots[16].flowPromptEn.includes('Perforin'));
  assert.ok(proj.shots[17].flowPromptEn.includes('never bursting') && proj.shots[17].flowPromptEn.includes('apoptotic bodies'));
});

test('v6.8 presets, guardrails, director prompt compiler, and Chrome extension enforce dual-track science decoupling & seamless upgrade', () => {
  const xvivo = DEFAULT_VISUAL_STYLES.find((v) => v.id === 'vs-medical-xvivo')!;
  assert.ok(xvivo, 'vs-medical-xvivo preset must exist');
  assert.ok(!xvivo.promptPrefix.includes('canyon'), 'vs-medical-xvivo must not inject tissue canyon');
  assert.ok(!xvivo.promptPrefix.includes('light shafts'), 'vs-medical-xvivo must not inject caustic light shafts');
  assert.ok(xvivo.negativePrompt.includes('outdoor rock canyon'));
  assert.ok(xvivo.negativePrompt.includes('underwater morning sunbeams'));

  const decouplingGuard = DEFAULT_GUARDRAILS.find((g) => g.id === 'gr-science-decoupling');
  assert.ok(decouplingGuard && decouplingGuard.enabled, 'gr-science-decoupling guardrail must exist and be enabled by default');

  const compiled = compileDirectorPrompt({
    topic: '人体免疫系统反击战',
    visualStyle: xvivo,
    aspectRatio: DEFAULT_ASPECT_RATIOS[0],
    effectiveWidth: 1080,
    effectiveHeight: 1920,
    narrativeStyle: DEFAULT_NARRATIVE_STYLES[0],
    targetDurationSec: 167,
    charsPerMinute: 235,
    flowStrategy: DEFAULT_FLOW_STRATEGIES[2],
    titleSubtitle: DEFAULT_TITLE_SUBTITLES[0],
    activeGuardrails: DEFAULT_GUARDRAILS.filter((g) => g.enabled),
  });

  assert.ok(compiled.includes('双轨严格解耦'), 'Director prompt must include dual-track decoupling section');
  assert.ok(compiled.includes('杀菌酶光波'), 'Director prompt must explicitly list banned misleading pseudo-physical examples');
  assert.ok(compiled.includes('torpedo'), 'Director prompt must explicitly forbid translating rhetorical similes into flowPromptEn');

  const extFiles = buildUniversalChromeExtensionFiles(DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project);
  const sidepanelJs = extFiles.find((f) => f.path === 'sidepanel.js')!.content;
  assert.ok(sidepanelJs.includes(`const SIDEPANEL_VER = '${FLOW_STUDIO_VERSION}';`));
  assert.ok(sidepanelJs.includes("res.savedProject.projectId === 'proj-human-immune-v65-scientific-noing-20s'"));
  assert.ok(sidepanelJs.includes('proj-human-immune-v68-purescience-compare-20s'));
});

test('v6.8 real 166.840s Charon WAV cuts cleanly inside all 19 >=0.90s silence canyons and matchProjectAudioFiles disambiguates v68 vs v65 WAVs', () => {
  const wavPath = path.join(
    PROJECT_ROOT,
    'auto_audio',
    '人体免疫史诗_v68硬核科普对比版_1倍原声旁白_Charon.wav'
  );
  assert.ok(fs.existsSync(wavPath), `Expected mastered v6.8 WAV at ${wavPath}`);

  // 1) Disambiguation check when BOTH v68 and v6 WAVs exist side-by-side in auto_audio/
  const matchV68 = matchProjectAudioFiles(PROJECT_ROOT, {
    projectTitle: DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project.title,
    narrationFile: DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project.expectedAudioAssets?.narrationFile,
    bgmFile: DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project.expectedAudioAssets?.bgmFile,
    keywords: DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project.expectedAudioAssets?.keywords,
  });
  assert.equal(
    matchV68.narration?.fileName,
    '人体免疫史诗_v68硬核科普对比版_1倍原声旁白_Charon.wav',
    'v6.8 project must auto-mount the v68 pure-science WAV without confusion'
  );
  assert.equal(
    matchV68.bgm?.fileName,
    '人体免疫史诗_v6以声定画_四阶多风格配乐_Lyria35.mp3',
    'v6.8 project must auto-mount the shared 4-stage Lyria35 BGM for fair comparison'
  );

  const matchV65 = matchProjectAudioFiles(PROJECT_ROOT, {
    projectTitle: DEFAULT_V65_SCIENTIFIC_IMMUNE_BUNDLE.project.title,
    narrationFile: DEFAULT_V65_SCIENTIFIC_IMMUNE_BUNDLE.project.expectedAudioAssets?.narrationFile,
    bgmFile: DEFAULT_V65_SCIENTIFIC_IMMUNE_BUNDLE.project.expectedAudioAssets?.bgmFile,
    keywords: DEFAULT_V65_SCIENTIFIC_IMMUNE_BUNDLE.project.expectedAudioAssets?.keywords,
  });
  assert.equal(
    matchV65.narration?.fileName,
    '人体免疫史诗_v6以声定画_1倍原声旁白_Charon.wav',
    'Historical v6.5 project must still auto-mount its own v6 WAV cleanly'
  );

  // 2) Full acoustic Viterbi silence-canyon verification on real 166.840s v68 WAV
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
  assert.equal(Math.round((samplesCount / sr) * 1000) / 1000, 166.84, 'v68 WAV must be exact 166.840s');

  const mono = new Float32Array(samplesCount);
  for (let i = 0; i < samplesCount; i++) {
    let acc = 0;
    for (let c = 0; c < numCh; c++) {
      acc += buf.readInt16LE(offset + (i * numCh + c) * 2) / 32768;
    }
    mono[i] = acc / numCh;
  }

  const expectedMidpoints = [
    6.49, 13.905, 20.955, 27.755, 35.75, 43.545, 51.25, 58.96, 67.245,
    75.605, 84.125, 92.04, 99.98, 108.54, 116.73, 125.495, 134.39, 143.9, 154.265,
  ];

  const shots = DEFAULT_V68_PURE_SCIENCE_IMMUNE_BUNDLE.project.shots;

  // Even pure character-prosody weights (without duration hints) must land cleanly inside all 19 silence canyons
  const pureWeights = shots.map((s) => computeProsodicSpeechWeight(s.narrationZh));
  const segsPure = splitCombinedPcmByShotWeights(mono, sr, pureWeights, true);
  assert.equal(segsPure.reduce((a, b) => a + b.length, 0), samplesCount);

  let cumPure = 0;
  const pureWin = Math.round(sr * 0.08);
  for (let i = 0; i < 19; i++) {
    cumPure += segsPure[i].length / sr;
    const cutIdx = Math.round(cumPure * sr);
    let sq = 0;
    const lo = Math.max(0, cutIdx - pureWin);
    const hi = Math.min(samplesCount, cutIdx + pureWin);
    for (let k = lo; k < hi; k++) sq += mono[k] * mono[k];
    const rms = Math.sqrt(sq / Math.max(1, hi - lo));
    assert.ok(
      rms < 0.0005 && Math.abs(cumPure - expectedMidpoints[i]) < 1.50,
      `Pure-prosody cut #${i + 1} (${cumPure.toFixed(3)}s) must land cleanly inside silence canyon ${expectedMidpoints[i]}s (RMS=${rms})`
    );
  }

  // Full runtime Audio-First split + 2-tier acoustic subtitle alignment
  const weights = computeAudioFirstSplitWeights(shots, samplesCount / sr);
  const segs = splitCombinedPcmByShotWeights(mono, sr, weights, true);

  let cumSec = 0;
  const winSamples = Math.round(sr * 0.12);
  for (let i = 0; i < 19; i++) {
    const cutSample = Math.round((cumSec + segs[i].length / sr) * sr);
    cumSec += segs[i].length / sr;
    const diffMs = Math.abs(cumSec - expectedMidpoints[i]) * 1000;
    assert.ok(
      diffMs < 220,
      `Audio-first cut #${i + 1} (${cumSec.toFixed(3)}s) must align within 220ms of exact silence midpoint ${expectedMidpoints[i]}s (diff=${diffMs.toFixed(1)}ms)`
    );
    // Verify +-120ms around every cut is pure digital silence (RMS < 0.0005)
    let sq = 0;
    const lo = Math.max(0, cutSample - winSamples);
    const hi = Math.min(samplesCount, cutSample + winSamples);
    for (let k = lo; k < hi; k++) sq += mono[k] * mono[k];
    const rms = Math.sqrt(sq / Math.max(1, hi - lo));
    assert.ok(rms < 0.0005, `Cut #${i + 1} at ${cumSec.toFixed(3)}s must be pure digital silence, got RMS=${rms}`);
  }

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
  assert.ok(Math.abs(plans[19].timelineEndSec - 166.84) <= 0.015);

  const cues = buildTimelineSubtitles(shots, plans, 16, true, narItems);
  assert.ok(cues.length >= 40, `Expected >=40 clean 2-tier subtitle cues, got ${cues.length}`);
  for (let i = 1; i < cues.length; i++) {
    assert.ok(cues[i].startSec >= cues[i - 1].endSec - 0.002, 'Subtitles must be monotonically non-overlapping');
  }
});
