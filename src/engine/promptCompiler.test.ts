import test from 'node:test';
import assert from 'node:assert/strict';
import {
  planFlowTimeline,
  compileDirectorPrompt,
  parseAndValidateProjectJson,
  buildTimelineSubtitles,
  computeAudioVideoAlignment,
  generateSrtContent,
  formatSrtTimestamp,
  serializeFullBlueprintJson,
} from './promptCompiler';
import {
  DEFAULT_VISUAL_STYLES,
  DEFAULT_ASPECT_RATIOS,
  DEFAULT_NARRATIVE_STYLES,
  DEFAULT_FLOW_STRATEGIES,
  DEFAULT_TITLE_SUBTITLES,
  DEFAULT_GUARDRAILS,
} from '../data/defaultPresets';
import { BUILTIN_DEMO_BUNDLES } from '../data/demoProjects';

test('planFlowTimeline strictly enforces Google Flow 15s NEW and 10s EXTEND caps in act_continuous mode', () => {
  const strategy = DEFAULT_FLOW_STRATEGIES.find((s) => s.mode === 'act_continuous')!;
  const slots = planFlowTimeline(50, strategy);
  const sumSec = slots.reduce((acc, s) => acc + s.durationSec, 0);

  assert.equal(sumSec, 50);
  // 50s with targetActDurationSec 25s => 2 acts of (15s NEW_15S + 10s EXTEND_10S)
  assert.equal(slots.length, 4);
  assert.equal(slots[0].flowAction, 'NEW_15S');
  assert.equal(slots[0].durationSec, 15);
  assert.equal(slots[1].flowAction, 'EXTEND_10S');
  assert.equal(slots[1].durationSec, 10);
  assert.equal(slots[2].flowAction, 'NEW_15S');
  assert.equal(slots[2].actIndex, 2);
  assert.equal(slots[3].flowAction, 'EXTEND_10S');
});

test('planFlowTimeline single_take_extend creates exactly 1 NEW_15S followed by EXTEND_10S slots', () => {
  const strategy = DEFAULT_FLOW_STRATEGIES.find((s) => s.mode === 'single_take_extend')!;
  const slots = planFlowTimeline(45, strategy);
  assert.equal(slots.length, 4);
  assert.equal(slots[0].flowAction, 'NEW_15S');
  assert.equal(slots[0].durationSec, 15);
  assert.ok(slots.slice(1).every((s) => s.flowAction === 'EXTEND_10S' && s.durationSec <= 10));
});

test('compileDirectorPrompt compiles complete zero-API prompt with guardrails and JSON schema', () => {
  const prompt = compileDirectorPrompt({
    topic: '深海抹香鲸大战大王乌贼',
    extraNotes: '强调声呐冲击波与吸盘伤痕细节',
    visualStyle: DEFAULT_VISUAL_STYLES[3],
    aspectRatio: DEFAULT_ASPECT_RATIOS[0],
    effectiveWidth: 1080,
    effectiveHeight: 1920,
    narrativeStyle: DEFAULT_NARRATIVE_STYLES[0],
    targetDurationSec: 50,
    charsPerMinute: 220,
    flowStrategy: DEFAULT_FLOW_STRATEGIES[0],
    titleSubtitle: DEFAULT_TITLE_SUBTITLES[0],
    activeGuardrails: DEFAULT_GUARDRAILS.filter((g) => g.enabled),
  });

  assert.ok(prompt.includes('深海抹香鲸大战大王乌贼'));
  assert.ok(prompt.includes('画面具象映射'));
  assert.ok(prompt.includes('NEW_15S'));
  assert.ok(prompt.includes('EXTEND_10S'));
  assert.ok(prompt.includes('"ingredients"'));
});

test('parseAndValidateProjectJson tolerates markdown code fences, trailing commas, and clamps excessive durations', () => {
  const messyLLMOutput = `好的导演，这是为您生成的分镜 JSON：
\`\`\`json
{
  "title": "测试容错工程",
  "topic": "测试",
  "ingredients": [
    {
      "id": "ING_01",
      "name": "测试角色",
      "imagePromptEn": "Reference prompt",
    },
  ],
  "shots": [
    {
      "actIndex": 1,
      "flowAction": "NEW_15S",
      "durationSec": 22,
      "actTitle": "序幕",
      "flowPromptEn": "First shot prompt",
      "narrationZh": "第一句旁白，带有逗号！第二句旁白。",
    },
    {
      "actIndex": 1,
      "flowAction": "EXTEND_10S",
      "durationSec": 14,
      "actTitle": "序幕",
      "flowPromptEn": "Omni Extend continuation",
      "narrationZh": "接续镜头解说词。",
    },
  ],
}
\`\`\`
希望您满意！`;

  const result = parseAndValidateProjectJson(messyLLMOutput);
  assert.equal(result.ok, true);
  assert.ok(result.project);
  assert.equal(result.project!.shots[0].durationSec, 15);
  assert.equal(result.project!.shots[1].durationSec, 10);
  assert.equal(result.project!.totalDurationSec, 25);
  assert.ok(result.warnings.length >= 2);
});

test('buildTimelineSubtitles and generateSrtContent split punctuation cleanly and produce valid SRT', () => {
  const demoProject = BUILTIN_DEMO_BUNDLES[0].project;
  const alignment = computeAudioVideoAlignment(demoProject.shots, [], [], 'per_act', true);
  const cues = buildTimelineSubtitles(demoProject.shots, alignment, 16, true);

  assert.ok(cues.length >= demoProject.shots.length * 2);
  assert.equal(cues[0].startSec >= 0, true);
  assert.equal(cues[cues.length - 1].endSec <= demoProject.totalDurationSec, true);
  assert.equal(
    cues.some((c) => /^[”’》）)]/.test(c.text)),
    false,
    'No subtitle cue should start with a dangling closing quote'
  );

  const srt = generateSrtContent(cues);
  assert.ok(srt.includes('00:00:'));
  assert.ok(srt.includes(' --> '));
  assert.equal(formatSrtTimestamp(65.432), '00:01:05,432');
});

test('computeAudioVideoAlignment calculates micro-speed playbackRate accurately', () => {
  const shots = BUILTIN_DEMO_BUNDLES[0].project.shots.slice(0, 2); // 15s + 10s = 25s act 1
  const mockActVideo = [
    {
      id: 'v1',
      fileName: 'act1_flow.mp4',
      objectUrl: 'blob:mock',
      naturalDurationSec: 27.5, // 10% longer than 25s narration
      width: 1080,
      height: 1920,
      assignedTargetId: 'act-1',
    },
  ];
  const plans = computeAudioVideoAlignment(shots, mockActVideo, [], 'per_act', true);
  assert.equal(plans.length, 2);
  assert.equal(plans[0].playbackRate, 1.1);
  assert.equal(plans[0].effectiveDurationSec, 15);
  assert.equal(plans[1].timelineStartSec, 15);
  assert.equal(plans[1].timelineEndSec, 25);
});

test('flagship 3m30s (210s) Human Immune Epic project obeys Google Flow 6-act 18-shot rules end-to-end', () => {
  const immuneBundle = BUILTIN_DEMO_BUNDLES[0];
  assert.equal(immuneBundle.id, 'demo-medical-immune-210s');
  const proj = immuneBundle.project;

  assert.equal(proj.totalDurationSec, 210);
  assert.equal(proj.ingredients.length, 3);
  assert.equal(proj.shots.length, 18);

  const sumDuration = proj.shots.reduce((sum, s) => sum + s.durationSec, 0);
  assert.equal(sumDuration, 210);

  const newShots = proj.shots.filter((s) => s.flowAction === 'NEW_15S');
  const extendShots = proj.shots.filter((s) => s.flowAction === 'EXTEND_10S');
  assert.equal(newShots.length, 6);
  assert.equal(extendShots.length, 12);
  assert.ok(newShots.every((s) => s.durationSec === 15));
  assert.ok(extendShots.every((s) => s.durationSec === 10));

  const alignment = computeAudioVideoAlignment(proj.shots, [], [], 'per_act', true);
  const cues = buildTimelineSubtitles(proj.shots, alignment, 18, true);
  assert.ok(cues.length >= 45);
  const lastEnd = cues[cues.length - 1].endSec;
  assert.ok(lastEnd >= 209.5 && lastEnd <= 210, `Expected last cue near 210s, got ${lastEnd}`);
});

test('v2 Full-Production Blueprint JSON round-trips voicePlan and interleaved multi-motif bgmPlan seamlessly', () => {
  const flagship = BUILTIN_DEMO_BUNDLES[0].project;
  const serialized = serializeFullBlueprintJson(flagship, {
    voiceName: 'Charon',
    tonePresetId: 'bbc_nature_epic',
    pace: 'standard',
    customStyle: '低沉权威且高潮富有爆发力',
  });

  const parsed = parseAndValidateProjectJson(serialized);
  assert.equal(parsed.ok, true);
  assert.ok(parsed.project);
  assert.equal(parsed.project!.voicePlan?.voiceName, 'Charon');
  assert.equal(parsed.project!.voicePlan?.tonePresetId, 'bbc_nature_epic');
  assert.ok(parsed.project!.bgmPlan, 'Must parse bgmPlan from v2 blueprint JSON');
  assert.equal(parsed.project!.bgmPlan!.motifs.length, 4);
  assert.equal(parsed.project!.bgmPlan!.cues.length, 5);
  assert.equal(parsed.project!.bgmPlan!.cues[2].motifId, 'M1', 'Interleaved M1 reprise must survive round-trip');
  assert.equal(parsed.project!.bgmPlan!.cues[2].sourceOffsetSec, 20);
});




test('v6.9 Audio-First Master Clock preserves untouched voice slot duration while smoothly pacing 15s Flow clip at <=1.42x with climax framing', () => {
  const shot = {
    ...BUILTIN_DEMO_BUNDLES[0].project.shots[0],
    id: 'v60-shot-1',
    durationSec: 8.2,
    flowAction: 'NEW_15S' as const,
  };
  const flow15sClip = [
    {
      id: 'vid-15s',
      fileName: 'Shot_01.mp4',
      objectUrl: 'blob:v1',
      naturalDurationSec: 15.0,
      width: 720,
      height: 1280,
      assignedTargetId: 'v60-shot-1',
    },
  ];
  const voice8s = [
    {
      id: 'nar-1',
      fileName: 'nar_01.wav',
      objectUrl: 'blob:a1',
      durationSec: 8.2,
      assignedShotId: 'v60-shot-1',
    },
  ];
  const plans = computeAudioVideoAlignment([shot], flow15sClip, voice8s, 'per_shot', true);
  assert.equal(plans.length, 1);
  assert.ok(plans[0].playbackRate > 1.0 && plans[0].playbackRate <= 1.42, `Expected smooth 1.00x-1.42x action-arc rate, got ${plans[0].playbackRate}`);
  assert.ok(plans[0].videoOffsetInFileSec > 0 && plans[0].videoOffsetInFileSec <= 1.1, `Expected smart lead-in inertia trim, got ${plans[0].videoOffsetInFileSec}`);
  assert.ok(plans[0].effectiveDurationSec >= 8.2, 'Slot duration must never shrink below real voice duration');
});
