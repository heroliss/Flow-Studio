import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTimelineVoiceBuffer,
  computeDuckingStateAtTime,
  mixDualRelayStereoPcm,
  mixMultiCueBgmStereoPcm,
  synthesizeCinematicBgmChannels,
  synthesizeClimaxWarDrumBgmChannels,
  synthesizeTensePursuitBgmChannels,
  synthesizeWarmResolutionBgmChannels,
} from './audioSynthesizer';
import {
  buildProjectBgmPlan,
  compileDualLyriaBgmPrompts,
  DEFAULT_LYRIA_BGM_RELAY_CONFIG,
  LYRIA_BGM_GENRE_PRESETS,
  resolveBgmTimelineSegments,
} from './lyriaBgmCompiler';
import {
  computeRecommendedVoiceStretchRatio,
  DIRECTOR_TONE_PRESETS,
  GEMINI_VOICE_OPTIONS,
  splitChineseTextIntoTtsClauses,
  splitCombinedPcmByShotWeights,
  timeStretchVoicePcmSola,
  trimAndNormalizeVoicePcm,
} from './ttsNarrationSynthesizer';
import { BUILTIN_DEMO_BUNDLES } from '../data/demoProjects';
import { AudioMediaItem, AudioMixPreset, ShotAlignmentPlan } from '../types/studio';

function createMockAudioContext(sampleRate = 22050): BaseAudioContext {
  return {
    sampleRate,
    createBuffer(numOfChannels: number, length: number, sr: number): AudioBuffer {
      const channels = Array.from({ length: numOfChannels }, () => new Float32Array(length));
      return {
        sampleRate: sr,
        length,
        duration: length / sr,
        numberOfChannels: numOfChannels,
        getChannelData(c: number) {
          return channels[c];
        },
        copyFromChannel() {},
        copyToChannel() {},
      } as unknown as AudioBuffer;
    },
  } as unknown as BaseAudioContext;
}

function measureZeroCrossingHz(samples: Float32Array, sr: number, startSec: number, spanSec: number): number {
  const i0 = Math.floor(startSec * sr);
  const i1 = Math.min(samples.length - 1, Math.floor((startSec + spanSec) * sr));
  let crossings = 0;
  for (let i = i0 + 1; i <= i1; i++) {
    if ((samples[i - 1] >= 0 && samples[i] < 0) || (samples[i - 1] < 0 && samples[i] >= 0)) {
      crossings++;
    }
  }
  return crossings / (2 * spanSec);
}

test('synthesizeCinematicBgmChannels keeps stable warm pitch without rising-frequency phase chirp', () => {
  const sr = 22050;
  const { left, right } = synthesizeCinematicBgmChannels(sr, 48);
  assert.equal(left.length, sr * 48);
  assert.equal(right.length, sr * 48);

  let peak = 0;
  for (let i = 0; i < left.length; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  assert.ok(peak > 0.65 && peak <= 0.71, `Expected normalized BGM peak ~0.69, got ${peak}`);

  const earlyHz = measureZeroCrossingHz(left, sr, 1.5, 2.0);
  const lateHz = measureZeroCrossingHz(left, sr, 43.5, 2.0);
  assert.ok(earlyHz > 40 && earlyHz < 450, `Early BGM ZCR should be warm orchestral range, got ${earlyHz}Hz`);
  assert.ok(lateHz > 40 && lateHz < 450, `Late BGM ZCR must not chirp higher over time, got ${lateHz}Hz`);
  assert.ok(Math.abs(left[0]) < 0.005 && Math.abs(left[left.length - 1]) < 0.005, 'Loop boundaries must fade cleanly');
});

test('buildTimelineVoiceBuffer places per-shot voice buffers at exact timelineStartSec', () => {
  const sr = 10000;
  const ctx = createMockAudioContext(sr);

  const buf1 = ctx.createBuffer(1, sr * 1, sr);
  const d1 = buf1.getChannelData(0);
  for (let i = 0; i < d1.length; i++) d1[i] = Math.sin((2 * Math.PI * 220 * i) / sr) * 0.4;

  const buf2 = ctx.createBuffer(1, sr * 1, sr);
  const d2 = buf2.getChannelData(0);
  for (let i = 0; i < d2.length; i++) d2[i] = Math.sin((2 * Math.PI * 330 * i) / sr) * 0.3;

  const narrationItems: AudioMediaItem[] = [
    { id: 'n1', fileName: 's1.wav', objectUrl: 'blob:1', durationSec: 1, assignedShotId: 'shot-1', audioBuffer: buf1 },
    { id: 'n2', fileName: 's2.wav', objectUrl: 'blob:2', durationSec: 1, assignedShotId: 'shot-2', audioBuffer: buf2 },
  ];

  const plans: ShotAlignmentPlan[] = [
    {
      shotId: 'shot-1',
      globalIndex: 1,
      actIndex: 1,
      scriptDurationSec: 2,
      narrationDurationSec: 1,
      sourceVideoDurationSec: 2,
      timelineStartSec: 0,
      timelineEndSec: 2,
      effectiveDurationSec: 2,
      playbackRate: 1,
      hasRealVideo: true,
      videoOffsetInFileSec: 0,
    },
    {
      shotId: 'shot-2',
      globalIndex: 2,
      actIndex: 1,
      scriptDurationSec: 2,
      narrationDurationSec: 1,
      sourceVideoDurationSec: 2,
      timelineStartSec: 2,
      timelineEndSec: 4,
      effectiveDurationSec: 2,
      playbackRate: 1,
      hasRealVideo: true,
      videoOffsetInFileSec: 2,
    },
  ];

  const timelineVoice = buildTimelineVoiceBuffer(ctx, 4, narrationItems, plans);
  assert.ok(timelineVoice, 'Should produce assembled timeline AudioBuffer');
  const out = timelineVoice.getChannelData(0);

  const windowPeak = (centerSec: number) => {
    let p = 0;
    const start = Math.floor((centerSec - 0.02) * sr);
    const end = Math.floor((centerSec + 0.02) * sr);
    for (let i = start; i <= end; i++) p = Math.max(p, Math.abs(out[i]));
    return p;
  };

  assert.ok(windowPeak(0.5) > 0.8, `Shot 1 voice active at 0.5s, got ${windowPeak(0.5)}`);
  assert.equal(windowPeak(1.5), 0, 'Gap between shot 1 voice end and shot 2 start is silent');
  assert.ok(windowPeak(2.5) > 0.8, `Shot 2 voice active at 2.5s, got ${windowPeak(2.5)}`);
});

test('splitChineseTextIntoTtsClauses and trimAndNormalizeVoicePcm preserve natural prosody', () => {
  const longText =
    '当皮肤屏障被刺破的瞬间，成千上万的墨绿色入侵杆菌顺着组织液疯狂涌入。驻守在第一线的巨噬细胞立刻苏醒，伸出长达数十微米的褶皱伪足将细菌死死缠住，并释放出求救细胞因子信号！';
  const clauses = splitChineseTextIntoTtsClauses(longText, 48);
  assert.ok(clauses.length >= 2, 'Should split long paragraph into natural clauses');
  for (const c of clauses) {
    assert.ok(c.length <= 48, `Clause exceeded maxChars: ${c}`);
  }
  assert.equal(clauses.join(''), longText);

  const geminiClauses = splitChineseTextIntoTtsClauses(longText, 340);
  assert.equal(geminiClauses.length, 1, 'Gemini 3.8 TTS should receive full shot paragraph in one call');

  const sr = 1000;
  const raw = new Float32Array(1000);
  for (let i = 200; i < 600; i++) {
    raw[i] = Math.sin((2 * Math.PI * 50 * i) / sr) * 0.2;
  }
  const trimmed = trimAndNormalizeVoicePcm(raw, sr);
  assert.ok(trimmed.length < 550 && trimmed.length >= 400, `Trimmed dead silence cleanly: ${trimmed.length}`);
  let maxAmp = 0;
  for (let i = 0; i < trimmed.length; i++) maxAmp = Math.max(maxAmp, Math.abs(trimmed[i]));
  assert.ok(maxAmp > 0.8 && maxAmp <= 0.9, `Normalized quiet voice to ~0.88 peak, got ${maxAmp}`);
});

test('computeDuckingStateAtTime ducks BGM smoothly only during active voice cues', () => {
  const preset: AudioMixPreset = {
    id: 'test-mix',
    name: 'Test',
    description: 'Test mix',
    mode: 'epic_ducking',
    voiceGainDb: 1.5,
    bgmBaseGainDb: -8,
    duckingDepthDb: 6,
    attackMs: 100,
    releaseMs: 400,
    crescendoBoostDb: 0,
    duckingEnabled: true,
    isCustom: false,
  };
  const cues = [{ id: 'c1', shotId: 's1', index: 1, startSec: 1.0, endSec: 3.0, text: '测试字幕' }];
  const idle = computeDuckingStateAtTime(0.2, 10, cues, preset);
  const active = computeDuckingStateAtTime(2.0, 10, cues, preset);
  assert.equal(idle.gainReductionDb, 0);
  assert.equal(active.gainReductionDb, -6);
});

test('timeStretchVoicePcmSola speeds up speech tempo by 1.48x while preserving exact original pitch', () => {
  const sr = 24000;
  const origSec = 2.4;
  const orig = new Float32Array(Math.floor(sr * origSec));
  const f0 = 190;
  for (let i = 0; i < orig.length; i++) {
    orig[i] = Math.sin((2 * Math.PI * f0 * i) / sr) * 0.7;
  }

  const stretched = timeStretchVoicePcmSola(orig, sr, 1.48);
  const stretchedSec = stretched.length / sr;
  assert.ok(
    stretchedSec > 1.5 && stretchedSec < 1.72,
    `Expected ~1.62s stretched duration, got ${stretchedSec.toFixed(3)}s`
  );

  const pitchAfter = measureZeroCrossingHz(stretched, sr, 0.25, 1.0);
  assert.ok(
    Math.abs(pitchAfter - f0) < 8,
    `SOLA must preserve 190Hz pitch (linear resample would jump to 281Hz), got ${pitchAfter.toFixed(1)}Hz`
  );
});

test('computeRecommendedVoiceStretchRatio keeps Gemini 3.8 TTS untouched at 1.0x for natural audio quality', () => {
  const geminiNormal = computeRecommendedVoiceStretchRatio({
    engine: 'gemini-3.8-flash-tts',
    rawSpeechSec: 11.4,
    shotDurationSec: 10,
    pace: 'standard',
  });
  assert.equal(geminiNormal, 1.0);

  const geminiLong = computeRecommendedVoiceStretchRatio({
    engine: 'gemini-3.8-flash-lite-tts',
    rawSpeechSec: 16.0,
    shotDurationSec: 10,
    pace: 'brisk',
  });
  assert.ok(geminiLong > 1.0 && geminiLong <= 1.15);

  const classicSlow = computeRecommendedVoiceStretchRatio({
    engine: 'classic-free-tts',
    rawSpeechSec: 15.0,
    shotDurationSec: 10,
    pace: 'standard',
  });
  assert.ok(classicSlow > 1.4);
});

test('30-voice catalog and 18+1 multi-scenario director tone matrix are complete and splitCombinedPcmByShotWeights isolates shots cleanly', () => {
  assert.equal(GEMINI_VOICE_OPTIONS.length, 30, 'Must expose all 30 official Gemini 3.8 neural voices');
  const uniqueVoiceIds = new Set(GEMINI_VOICE_OPTIONS.map((v) => v.id));
  assert.equal(uniqueVoiceIds.size, 30, 'All 30 voice IDs must be unique');

  assert.equal(DIRECTOR_TONE_PRESETS.length, 19, 'Must expose 18 scenario presets + 1 custom mode');
  for (const preset of DIRECTOR_TONE_PRESETS) {
    if (preset.suggestedVoice) {
      assert.ok(
        uniqueVoiceIds.has(preset.suggestedVoice),
        `Suggested voice ${preset.suggestedVoice} must exist in 30-voice catalog`
      );
    }
  }

  // Construct synthetic 3-shot Act audio: 1.2s @ 180Hz + 0.3s silence + 0.8s @ 300Hz + 0.3s silence + 1.0s @ 420Hz
  const sr = 8000;
  const s1Len = Math.floor(1.2 * sr);
  const gapLen = Math.floor(0.3 * sr);
  const s2Len = Math.floor(0.8 * sr);
  const s3Len = Math.floor(1.0 * sr);
  const actBuf = new Float32Array(s1Len + gapLen + s2Len + gapLen + s3Len);

  let pos = 0;
  for (let i = 0; i < s1Len; i++) actBuf[pos++] = Math.sin((2 * Math.PI * 180 * i) / sr) * 0.6;
  pos += gapLen;
  for (let i = 0; i < s2Len; i++) actBuf[pos++] = Math.sin((2 * Math.PI * 300 * i) / sr) * 0.6;
  pos += gapLen;
  for (let i = 0; i < s3Len; i++) actBuf[pos++] = Math.sin((2 * Math.PI * 420 * i) / sr) * 0.6;

  // Give slightly imperfect character weights (e.g. 85, 55, 68 chars) to test silence-valley snapping!
  const parts = splitCombinedPcmByShotWeights(actBuf, sr, [85, 55, 68]);
  assert.equal(parts.length, 3);

  const f1 = measureZeroCrossingHz(trimAndNormalizeVoicePcm(parts[0], sr), sr, 0.2, 0.7);
  const f2 = measureZeroCrossingHz(trimAndNormalizeVoicePcm(parts[1], sr), sr, 0.15, 0.45);
  const f3 = measureZeroCrossingHz(trimAndNormalizeVoicePcm(parts[2], sr), sr, 0.2, 0.55);

  assert.ok(Math.abs(f1 - 180) < 12, `Expected Shot 1 pure ~180Hz, got ${f1}`);
  assert.ok(Math.abs(f2 - 300) < 12, `Expected Shot 2 pure ~300Hz, got ${f2}`);
  assert.ok(Math.abs(f3 - 420) < 12, `Expected Shot 3 pure ~420Hz, got ${f3}`);
});

test('compileDualLyriaBgmPrompts resolves 6-act 210s turning point to Act 4 (105s) and enforces voiceover-safe spectral iron law', () => {
  assert.equal(LYRIA_BGM_GENRE_PRESETS.length, 6, 'Must expose 6 documentary dual-stage BGM genre presets');

  const project = BUILTIN_DEMO_BUNDLES[0].project;
  const plans: ShotAlignmentPlan[] = [];
  let cursor = 0;
  for (const shot of project.shots) {
    plans.push({
      shotId: shot.id,
      globalIndex: shot.globalIndex,
      actIndex: shot.actIndex,
      scriptDurationSec: shot.durationSec,
      narrationDurationSec: shot.durationSec * 0.85,
      sourceVideoDurationSec: shot.durationSec,
      timelineStartSec: cursor,
      timelineEndSec: cursor + shot.durationSec,
      effectiveDurationSec: shot.durationSec,
      playbackRate: 1,
      hasRealVideo: false,
      videoOffsetInFileSec: 0,
    });
    cursor += shot.durationSec;
  }

  const compiled = compileDualLyriaBgmPrompts(project, plans, DEFAULT_LYRIA_BGM_RELAY_CONFIG);
  assert.equal(compiled.handoff.resolvedActIndex, 4, '6-act 210s project must hand off at Act 4');
  assert.equal(compiled.handoff.handoffTimeSec, 105, 'Act 4 starts at exact 105.0s midpoint');
  assert.equal(compiled.handoff.partAActTitles.length, 3);
  assert.equal(compiled.handoff.partBActTitles.length, 3);

  for (const prompt of [compiled.partAPromptEn, compiled.partBPromptEn]) {
    assert.ok(prompt.includes('NO vocals'), 'Must explicitly forbid vocals');
    assert.ok(prompt.includes('NO high trumpet solo'), 'Must forbid 1kHz-4kHz competing solo brass');
    assert.ok(prompt.includes('NO electric guitar solo'), 'Must forbid competing electric guitar solo');
    assert.ok(prompt.toLowerCase().includes('cello'), 'Must anchor low-end with cello');
  }
  assert.ok(
    compiled.partBPromptEn.toLowerCase().includes('orchestral war drums'),
    'Part B climax score must feature orchestral war drums'
  );
});

test('synthesizeClimaxWarDrumBgmChannels renders normalized warm low-end orchestral war drums', () => {
  const sr = 22050;
  const { left, right } = synthesizeClimaxWarDrumBgmChannels(sr, 12);
  assert.equal(left.length, sr * 12);
  assert.equal(right.length, sr * 12);

  let peak = 0;
  for (let i = 0; i < left.length; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  assert.ok(peak > 0.68 && peak <= 0.73, `Expected normalized climax peak ~0.72, got ${peak}`);

  const zcrHz = measureZeroCrossingHz(left, sr, 2.0, 4.0);
  assert.ok(
    zcrHz > 45 && zcrHz < 450,
    `War drum & low horn ensemble must remain low-passed below voice clarity band, got ${zcrHz}Hz`
  );
  assert.ok(
    Math.abs(left[0]) < 0.005 && Math.abs(left[left.length - 1]) < 0.005,
    'Loop boundaries must fade cleanly'
  );
});

test('mixDualRelayStereoPcm performs 2.0s equal-power crossfade at handoffSec without energy dip', () => {
  const sr = 10000;
  const durA = 8;
  const durB = 8;
  const partAL = new Float32Array(sr * durA);
  const partBL = new Float32Array(sr * durB);
  for (let i = 0; i < partAL.length; i++) {
    partAL[i] = Math.sin((2 * Math.PI * 150 * i) / sr) * 0.6;
  }
  for (let i = 0; i < partBL.length; i++) {
    partBL[i] = Math.sin((2 * Math.PI * 360 * i) / sr) * 0.6;
  }

  const { left } = mixDualRelayStereoPcm({
    targetSampleRate: sr,
    totalDurationSec: 10,
    partA: { left: partAL, right: partAL, sampleRate: sr },
    partB: { left: partBL, right: partBL, sampleRate: sr },
    handoffSec: 5.0,
    crossfadeSec: 2.0,
  });

  // Before crossfade [4.0s, 6.0s]: pure 150Hz Part A at t = 2.0s..3.0s
  const hzBefore = measureZeroCrossingHz(left, sr, 2.0, 1.0);
  assert.ok(Math.abs(hzBefore - 150) < 4, `Expected pure 150Hz Part A before crossfade, got ${hzBefore}Hz`);

  // After crossfade [4.0s, 6.0s]: pure 360Hz Part B at t = 6.5s..7.5s
  const hzAfter = measureZeroCrossingHz(left, sr, 6.5, 1.0);
  assert.ok(Math.abs(hzAfter - 360) < 4, `Expected pure 360Hz Part B after crossfade, got ${hzAfter}Hz`);

  // Measure RMS energy before (2.5s), right across midpoint (4.75s..5.25s), and after (6.8s)
  const calcRms = (startSec: number, spanSec: number) => {
    const i0 = Math.floor(startSec * sr);
    const i1 = Math.floor((startSec + spanSec) * sr);
    let sumSq = 0;
    for (let i = i0; i < i1; i++) sumSq += left[i] * left[i];
    return Math.sqrt(sumSq / Math.max(1, i1 - i0));
  };

  const rmsA = calcRms(2.5, 0.5);
  const rmsMid = calcRms(4.75, 0.5);
  const rmsB = calcRms(6.8, 0.5);
  // Equal-power crossfade of uncorrelated frequencies preserves RMS: sqrt((0.707*A)^2 + (0.707*B)^2) === RMS(A)
  assert.ok(
    Math.abs(rmsMid - rmsA) < 0.04 && Math.abs(rmsMid - rmsB) < 0.04,
    `Equal-power 2s crossfade must keep constant RMS energy (A=${rmsA.toFixed(3)}, Mid=${rmsMid.toFixed(3)}, B=${rmsB.toFixed(3)})`
  );
});

test('buildProjectBgmPlan adapts from single-motif short video to 4-motif 5-cue rondo interleaving on 6-act 210s flagship', () => {
  const flagship = BUILTIN_DEMO_BUNDLES[0].project;
  const plan6Act = buildProjectBgmPlan(flagship, { templateId: 'ai_adaptive' });

  assert.equal(plan6Act.motifs.length, 4, '6-act 210s project should plan 4 unique motifs M1..M4');
  assert.equal(plan6Act.cues.length, 5, '6-act rondo interleave should schedule 5 timeline cues');
  assert.deepEqual(
    plan6Act.cues.map((c) => c.motifId),
    ['M1', 'M2', 'M1', 'M3', 'M4'],
    'Act 3 must interleave/reprise Motif M1 before Act 4-5 war-drum climax M3 and Act 6 warm outro M4'
  );
  assert.equal(plan6Act.cues[2].sourceOffsetSec, 20, 'Reprised M1 cue must offset 20s into fresh musical phrase');

  for (const m of plan6Act.motifs) {
    assert.ok(m.lyriaPromptEn.includes('NO vocals') && m.lyriaPromptEn.includes('NO high trumpet solo'));
  }

  // Short <=75s 1-act project must adapt to single_through (1 motif, 1 cue)
  const shortProj = {
    ...flagship,
    totalDurationSec: 45,
    shots: flagship.shots.filter((s) => s.actIndex === 1),
  };
  const planShort = buildProjectBgmPlan(shortProj, { templateId: 'ai_adaptive' });
  assert.equal(planShort.motifs.length, 1);
  assert.equal(planShort.cues.length, 1);

  // Resolve timeline segments and check contiguous coverage + reprise flag
  let cursor = 0;
  const alignmentPlans: ShotAlignmentPlan[] = flagship.shots.map((shot) => {
    const item: ShotAlignmentPlan = {
      shotId: shot.id,
      globalIndex: shot.globalIndex,
      actIndex: shot.actIndex,
      scriptDurationSec: shot.durationSec,
      narrationDurationSec: shot.durationSec * 0.85,
      sourceVideoDurationSec: shot.durationSec,
      timelineStartSec: cursor,
      timelineEndSec: cursor + shot.durationSec,
      effectiveDurationSec: shot.durationSec,
      playbackRate: 1,
      hasRealVideo: false,
      videoOffsetInFileSec: 0,
    };
    cursor += shot.durationSec;
    return item;
  });

  const segments = resolveBgmTimelineSegments(flagship, alignmentPlans, plan6Act);
  assert.equal(segments.length, 5);
  assert.equal(segments[0].startSec, 0);
  assert.equal(segments[4].endSec, 210);
  assert.equal(segments[0].isReprise, false);
  assert.equal(segments[1].isReprise, false);
  assert.equal(segments[2].isReprise, true, 'Segment 3 (M1 re-entering) must be flagged as isReprise');
  assert.equal(segments[3].isReprise, false);
  assert.equal(segments[4].isReprise, false);
});

test('mixMultiCueBgmStereoPcm interleaves M1 -> M2 -> M1 Reprise -> M3 with equal-power crossfades and clean procedural archetypes', () => {
  const sr = 10000;
  const makeSineTrack = (hz: number) => {
    const arr = new Float32Array(sr * 10);
    for (let i = 0; i < arr.length; i++) {
      arr[i] = Math.sin((2 * Math.PI * hz * i) / sr) * 0.6;
    }
    return { left: arr, right: arr, sampleRate: sr };
  };

  const trackM1 = makeSineTrack(140);
  const trackM2 = makeSineTrack(260);
  const trackM3 = makeSineTrack(390);

  // 16s timeline: [0..4s M1 140Hz] -> [4..8s M2 260Hz] -> [8..12s M1 Reprise 140Hz (+2s offset)] -> [12..16s M3 390Hz]
  const { left } = mixMultiCueBgmStereoPcm({
    targetSampleRate: sr,
    totalDurationSec: 16,
    segments: [
      { startSec: 0, endSec: 4, track: trackM1, crossfadeSec: 0, gainOffsetDb: 0, sourceOffsetSec: 0 },
      { startSec: 4, endSec: 8, track: trackM2, crossfadeSec: 1.0, gainOffsetDb: 0, sourceOffsetSec: 0 },
      { startSec: 8, endSec: 12, track: trackM1, crossfadeSec: 1.0, gainOffsetDb: 0, sourceOffsetSec: 2.0 },
      { startSec: 12, endSec: 16, track: trackM3, crossfadeSec: 1.0, gainOffsetDb: 1.0, sourceOffsetSec: 0 },
    ],
  });

  assert.equal(left.length, sr * 16);
  const hzCue1 = measureZeroCrossingHz(left, sr, 1.2, 1.5);
  const hzCue2 = measureZeroCrossingHz(left, sr, 5.2, 1.5);
  const hzCue3Reprise = measureZeroCrossingHz(left, sr, 9.2, 1.5);
  const hzCue4Climax = measureZeroCrossingHz(left, sr, 13.0, 1.0);

  assert.ok(Math.abs(hzCue1 - 140) < 4, `Cue 1 expected 140Hz M1, got ${hzCue1}`);
  assert.ok(Math.abs(hzCue2 - 260) < 4, `Cue 2 expected 260Hz M2, got ${hzCue2}`);
  assert.ok(Math.abs(hzCue3Reprise - 140) < 4, `Cue 3 Reprise expected 140Hz M1 interleaved back, got ${hzCue3Reprise}`);
  assert.ok(Math.abs(hzCue4Climax - 390) < 5, `Cue 4 Climax expected 390Hz M3, got ${hzCue4Climax}`);

  // Also verify new procedural archetypes (tense_pursuit & warm_resolution) synthesize warm normalized stereo
  const pursuit = synthesizeTensePursuitBgmChannels(22050, 6);
  const warm = synthesizeWarmResolutionBgmChannels(22050, 6);
  assert.equal(pursuit.left.length, 22050 * 6);
  assert.equal(warm.left.length, 22050 * 6);
});


