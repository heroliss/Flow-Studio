import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EDGE_NEURAL_VOICE_MAP,
  buildEdgeNeuralSsml,
  computeSecMsGecToken,
  escapeSsmlText,
  resolveEdgeNeuralProsody,
} from './edgeNeuralTts';
import {
  EDGE_NATIVE_QUICK_PICKS,
  EDGE_VOICE_UI_INFO,
  GEMINI_VOICE_OPTIONS,
  computeRecommendedVoiceStretchRatio,
  formatVoiceOptionLabelForEngine,
} from '../engine/ttsNarrationSynthesizer';

test('all 30 workbench voice personas map consistently across server EDGE_NEURAL_VOICE_MAP and client EDGE_VOICE_UI_INFO', () => {
  assert.equal(GEMINI_VOICE_OPTIONS.length, 30);
  assert.equal(EDGE_NATIVE_QUICK_PICKS.length, 10);

  const allowedVoices = new Set([
    'zh-CN-YunyangNeural',
    'zh-CN-YunjianNeural',
    'zh-CN-YunxiNeural',
    'zh-CN-YunxiaNeural',
    'zh-CN-XiaoxiaoNeural',
    'zh-CN-XiaoyiNeural',
    'zh-CN-liaoning-XiaobeiNeural',
    'zh-TW-YunJheNeural',
    'zh-TW-HsiaoChenNeural',
    'zh-TW-HsiaoYuNeural',
  ]);

  for (const opt of GEMINI_VOICE_OPTIONS) {
    const serverMapped = EDGE_NEURAL_VOICE_MAP[opt.id];
    const uiMapped = EDGE_VOICE_UI_INFO[opt.id];
    assert.ok(serverMapped, `Missing server Edge mapping for ${opt.id}`);
    assert.ok(uiMapped, `Missing UI Edge mapping for ${opt.id}`);
    assert.equal(serverMapped.edgeVoice, uiMapped.edgeVoiceId);
    assert.ok(allowedVoices.has(serverMapped.edgeVoice), `Unexpected voice ${serverMapped.edgeVoice}`);

    const edgeLabel = formatVoiceOptionLabelForEngine(opt, 'edge-neural-free-tts');
    assert.ok(edgeLabel.startsWith(`【${uiMapped.kernelNameZh}`), `Expected Chinese Edge prefix in ${edgeLabel}`);
  }
});

test('buildEdgeNeuralSsml escapes XML special characters, matches xml:lang, and applies director tone prosody', () => {
  assert.equal(escapeSsmlText('A & B <C> "D" \'E\''), 'A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;');

  const { ssml, edgeVoice } = buildEdgeNeuralSsml({
    text: 'T细胞 <穿孔素> & 颗粒酶协同猎杀！',
    voiceName: 'Charon',
    pace: 'brisk',
    tonePresetId: 'bbc_nature_epic',
  });
  assert.equal(edgeVoice, 'zh-CN-YunyangNeural');
  assert.ok(ssml.includes('xml:lang="zh-CN"'));
  assert.ok(ssml.includes('T细胞 &lt;穿孔素&gt; &amp; 颗粒酶协同猎杀！'));
  assert.ok(ssml.includes('rate="+13%"'));
  assert.ok(ssml.includes('pitch="-3Hz"'));

  const twRes = buildEdgeNeuralSsml({
    text: '温柔治愈的深夜海岸。',
    voiceName: 'Vindemiatrix',
    pace: 'standard',
    tonePresetId: 'late_night_healing',
  });
  assert.equal(twRes.edgeVoice, 'zh-TW-HsiaoChenNeural');
  assert.ok(twRes.ssml.includes('xml:lang="zh-TW"'));
});

test('computeSecMsGecToken outputs deterministic 64-char uppercase SHA-256 hex bucketed by 300s window', () => {
  const t1 = computeSecMsGecToken(1_796_889_010);
  const t2 = computeSecMsGecToken(1_796_889_290);
  assert.match(t1, /^[0-9A-F]{64}$/);
  assert.equal(t1, t2);
});

test('computeRecommendedVoiceStretchRatio preserves 1.00x native waveform on edge-neural-free-tts', () => {
  const ratio = computeRecommendedVoiceStretchRatio({
    engine: 'edge-neural-free-tts',
    rawSpeechSec: 11.2,
    shotDurationSec: 12,
    pace: 'standard',
  });
  assert.equal(ratio, 1.0);

  const prosody = resolveEdgeNeuralProsody({
    voiceName: 'Kore',
    pace: 'standard',
    tonePresetId: 'late_night_healing',
  });
  assert.equal(prosody.edgeVoice, 'zh-CN-XiaoxiaoNeural');
  assert.equal(prosody.rateAttr, '-4%');
});
