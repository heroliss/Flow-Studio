import {
  AudioMediaItem,
  AudioMixPreset,
  BgmProceduralArchetype,
  ShotAlignmentPlan,
  SubtitleCue,
} from '../types/studio';
import type { ResolvedBgmTimelineSegment } from './lyriaBgmCompiler';

export interface DuckingTelemetry {
  isVoiceActive: boolean;
  voiceLevelDb: number;
  bgmTargetDb: number;
  gainReductionDb: number; // 例如 -6.5 表示当前正在压低 6.5dB
  voiceLinearGain: number;
  bgmLinearGain: number;
}

export function dbToLinear(db: number): number {
  if (db <= -60) return 0;
  return Math.pow(10, db / 20);
}

/**
 * 计算任意时刻的旁白活动状态与侧链闪避（Sidechain Ducking）平滑包络衰减值
 * 支持 Attack 下潜过渡、Release 恢复速度与尾幕渐强（Crescendo Boost）
 */
export function computeDuckingStateAtTime(
  currentTimeSec: number,
  totalDurationSec: number,
  subtitles: SubtitleCue[],
  mixPreset: AudioMixPreset
): DuckingTelemetry {
  const attackSec = Math.max(0.02, mixPreset.attackMs / 1000);
  const releaseSec = Math.max(0.08, mixPreset.releaseMs / 1000);

  let duckFactor = 0; // 0 = 无闪避, 1 = 满额压低 duckingDepthDb
  let isVoiceActive = false;

  for (const cue of subtitles) {
    if (currentTimeSec >= cue.startSec && currentTimeSec <= cue.endSec) {
      isVoiceActive = true;
      const intoCue = currentTimeSec - cue.startSec;
      const f = Math.min(1, intoCue / attackSec);
      duckFactor = Math.max(duckFactor, f);
    } else if (currentTimeSec > cue.endSec && currentTimeSec <= cue.endSec + releaseSec) {
      const sinceEnd = currentTimeSec - cue.endSec;
      const f = Math.max(0, 1 - sinceEnd / releaseSec);
      duckFactor = Math.max(duckFactor, f);
    }
  }

  if (!mixPreset.duckingEnabled) {
    duckFactor = 0;
  }

  const rawDrop = Math.round(duckFactor * mixPreset.duckingDepthDb * 10) / 10;
  const gainReductionDb = rawDrop === 0 ? 0 : -rawDrop;
  const progressRatio =
    totalDurationSec > 0 ? Math.min(1, Math.max(0, currentTimeSec / totalDurationSec)) : 0;
  const crescendoOffset = mixPreset.crescendoBoostDb * Math.pow(progressRatio, 1.4);

  const bgmTargetDb = Math.min(0, mixPreset.bgmBaseGainDb + crescendoOffset + gainReductionDb);
  const voiceModulation = isVoiceActive
    ? -2.8 + Math.sin(currentTimeSec * 19) * 2.0 + Math.cos(currentTimeSec * 31) * 1.2
    : -58;
  const voiceLevelDb = isVoiceActive ? Math.min(3, mixPreset.voiceGainDb + voiceModulation) : -60;

  return {
    isVoiceActive,
    voiceLevelDb: Math.round(voiceLevelDb * 10) / 10,
    bgmTargetDb: Math.round(bgmTargetDb * 10) / 10,
    gainReductionDb,
    voiceLinearGain: dbToLinear(mixPreset.voiceGainDb),
    bgmLinearGain: dbToLinear(bgmTargetDb),
  };
}

/**
 * 将 AudioBuffer 编码为标准 16-bit PCM WAV Blob，供专业剪辑软件与预览播放器直接使用
 */
export function encodeAudioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * 纯算法生成相位积分无损、8小节演进式纪录片交响氛围配乐 PCM（48s 无缝循环母带）
 * 修复说明：严格采用逐采样瞬时相位累加器（phase += 2π·f/sr），彻底杜绝 freq(t)*t 导致的随时间音调飙升畸变；
 * 同时通过和弦余弦交叉淡化、温暖低通滤波大提琴铺底与轻柔竖琴泛音律动，消除单调重复感并提升响度清晰度。
 */
export function synthesizeCinematicBgmChannels(
  sampleRate: number,
  loopDurationSec = 48
): { left: Float32Array; right: Float32Array } {
  const barSec = 6.0;
  const chordProgression: number[][] = [
    [73.42, 146.83, 220.0, 261.63, 329.63],  // I:   Dm9 (深邃序幕)
    [58.27, 116.54, 174.61, 220.0, 293.66],  // bVI: Bbmaj7 (辽阔展开)
    [87.31, 174.61, 220.0, 261.63, 349.23],  // III: Fmaj7 (温暖叙事)
    [65.41, 130.81, 196.0, 246.94, 293.66],  // bVII: Cmaj9/G (悬念推进)
    [98.0, 146.83, 174.61, 220.0, 293.66],   // iv:  Gm9 (微观交锋)
    [73.42, 146.83, 174.61, 220.0, 349.23],  // i7:  Dm7 (坚守防线)
    [55.0, 110.0, 164.81, 220.0, 293.66],    // V4:  Asus4 (蓄势张力)
    [55.0, 110.0, 164.81, 207.65, 261.63],   // V7:  A7alt -> 自然回归 Dm9
  ];

  const effectiveDur = Math.max(6, loopDurationSec);
  const totalFrames = Math.ceil(effectiveDur * sampleRate);
  const left = new Float32Array(totalFrames);
  const right = new Float32Array(totalFrames);

  const numBars = chordProgression.length;
  const numVoices = 5;
  const twoPi = Math.PI * 2;

  // 为每个和弦槽位与声部维护独立相位累加器，杜绝任何相位跳变或线性时间乘积啁啾
  const phasesL = new Float64Array(numBars * numVoices);
  const phasesR = new Float64Array(numBars * numVoices);
  const subPhases = new Float64Array(numBars);
  let arpPhase1 = 0;
  let arpPhase2 = 0;
  let lfoPhaseL = 0;
  let lfoPhaseR = 1.1;

  // 一阶温暖低通滤波器状态（截止约 1.9kHz，让出 2kHz-4kHz 人声清晰度频段）
  const lpCutoffHz = 1900;
  const lpAlpha = Math.min(0.85, (twoPi * lpCutoffHz) / (twoPi * lpCutoffHz + sampleRate));
  let lpStateL = 0;
  let lpStateR = 0;

  const crossfadeSec = 1.6;
  const arpStepSec = 0.75; // 80 BPM 八分/四分轻柔律动泛音

  for (let i = 0; i < totalFrames; i++) {
    const t = i / sampleRate;
    const cyclePos = t % (numBars * barSec);
    const barFloat = cyclePos / barSec;
    const barIdx = Math.floor(barFloat) % numBars;
    const nextBarIdx = (barIdx + 1) % numBars;
    const inBarSec = cyclePos - Math.floor(barFloat) * barSec;

    // 和弦末端 1.6s 余弦平滑交叉淡化至下一小节（含第8小节无缝环回第1小节）
    let mixNext = 0;
    if (inBarSec > barSec - crossfadeSec) {
      const xfRatio = (inBarSec - (barSec - crossfadeSec)) / crossfadeSec;
      mixNext = 0.5 - 0.5 * Math.cos(Math.PI * xfRatio);
    }
    const mixCur = 1 - mixNext;

    lfoPhaseL += (twoPi * 0.31) / sampleRate;
    lfoPhaseR += (twoPi * 0.27) / sampleRate;
    if (lfoPhaseL > twoPi) lfoPhaseL -= twoPi;
    if (lfoPhaseR > twoPi) lfoPhaseR -= twoPi;

    const chorusCentsL = Math.sin(lfoPhaseL) * 0.0022;
    const chorusCentsR = Math.sin(lfoPhaseR) * 0.0022;
    const breathSwell = 0.86 + 0.14 * Math.sin((twoPi * inBarSec) / barSec - Math.PI * 0.5);

    let padL = 0;
    let padR = 0;

    // 零分配双小节交叉混合循环（当前小节 + 下一小节淡入）
    for (let pass = 0; pass < 2; pass++) {
      const bIdx = pass === 0 ? barIdx : nextBarIdx;
      const weight = pass === 0 ? mixCur : mixNext;
      if (weight <= 0.0005) continue;

      const chord = chordProgression[bIdx];
      let sL = 0;
      let sR = 0;

      // 1) 大提琴温暖根音低频铺底
      const rootFreq = chord[0];
      let sp = subPhases[bIdx] + (twoPi * rootFreq) / sampleRate;
      if (sp > twoPi) sp -= twoPi;
      subPhases[bIdx] = sp;
      const cello = Math.sin(sp) * 0.26 + Math.sin(sp * 2) * 0.09 + Math.sin(sp * 3) * 0.03;
      sL += cello;
      sR += cello;

      // 2) 立体声宽广弦乐群合奏
      const baseSlot = bIdx * numVoices;
      for (let v = 0; v < numVoices; v++) {
        const slot = baseSlot + v;
        const baseF = chord[v];
        const spread = 1 + v * 0.18;
        let pL = phasesL[slot] + (twoPi * baseF * (1 + chorusCentsL * spread)) / sampleRate;
        let pR = phasesR[slot] + (twoPi * baseF * (1 - chorusCentsR * spread)) / sampleRate;
        if (pL > twoPi) pL -= twoPi;
        if (pR > twoPi) pR -= twoPi;
        phasesL[slot] = pL;
        phasesR[slot] = pR;

        const amp = 0.16 / (1 + v * 0.32);
        sL += (Math.sin(pL) + 0.28 * Math.sin(pL * 2)) * amp;
        sR += (Math.sin(pR + 0.35) + 0.28 * Math.sin(pR * 2 + 0.35)) * amp;
      }

      const scaledWeight = weight * breathSwell;
      padL += sL * scaledWeight;
      padR += sR * scaledWeight;
    }

    // 3) 纪录片轻柔水晶钢琴/竖琴分解泛音律动（赋予画面呼吸前进感）
    const activeChord = mixNext > 0.5 ? chordProgression[nextBarIdx] : chordProgression[barIdx];
    const stepIndex = Math.floor(t / arpStepSec);
    const stepLocalT = t - stepIndex * arpStepSec;
    const arpVoiceIdx = ((stepIndex & 3) + 1); // 1..4 稳定无分配轮转
    const arpFreq = activeChord[arpVoiceIdx] * 2;
    arpPhase1 += (twoPi * arpFreq) / sampleRate;
    arpPhase2 += (twoPi * arpFreq * 2.0) / sampleRate;
    if (arpPhase1 > twoPi) arpPhase1 -= twoPi;
    if (arpPhase2 > twoPi) arpPhase2 -= twoPi;

    const arpAttack = Math.min(1, stepLocalT / 0.018);
    const arpDecay = Math.exp(-stepLocalT * 4.6);
    const arpEnv = arpAttack * arpDecay * 0.11;
    const arpSample = (Math.sin(arpPhase1) + 0.18 * Math.sin(arpPhase2)) * arpEnv;
    const pan = 0.5 + 0.28 * Math.sin(stepIndex * 1.3);

    const rawL = padL + arpSample * (1 - pan * 0.45);
    const rawR = padR + arpSample * (0.55 + pan * 0.45);

    lpStateL += lpAlpha * (rawL - lpStateL);
    lpStateR += lpAlpha * (rawR - lpStateR);

    // 首尾 40ms 微淡入淡出确保循环点零咔哒声
    const loopEdge =
      Math.min(1, i / (0.04 * sampleRate)) *
      Math.min(1, (totalFrames - 1 - i) / (0.04 * sampleRate));

    left[i] = lpStateL * loopEdge;
    right[i] = lpStateR * loopEdge;
  }

  // 峰值归一化至 -3.2 dBFS (0.69)，保证经过 -8dB 基准与 -6dB 闪避后依然饱满清晰可闻
  let peak = 0;
  for (let i = 0; i < totalFrames; i++) {
    const aL = Math.abs(left[i]);
    const aR = Math.abs(right[i]);
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
  }
  if (peak > 0.001) {
    const normGain = 0.69 / peak;
    for (let i = 0; i < totalFrames; i++) {
      left[i] *= normGain;
      right[i] *= normGain;
    }
  }

  return { left, right };
}

/**
 * 纯算法生成下半场「主力反击 / 史诗高潮」交响战鼓与宽声场低频管弦配乐 PCM（48s 无缝循环母带）
 * 严格遵循「不抢人声铁律」：重定音战鼓 (48Hz-135Hz) + 大提琴/圆号温暖和声铺底，1.75kHz 低通滤波避让中文旁白频段。
 */
export function synthesizeClimaxWarDrumBgmChannels(
  sampleRate: number,
  loopDurationSec = 48
): { left: Float32Array; right: Float32Array } {
  // 21 小节 × (4 拍 × 60/105s = 2.285714s) = 精确 48.0s 整数小节无缝循环
  const bpm = 105;
  const beatSec = 60 / bpm;
  const barSec = beatSec * 4;
  const chordProgression: number[][] = [
    [73.42, 146.83, 220.0, 293.66, 349.23],  // Dm (反击号角)
    [58.27, 116.54, 174.61, 233.08, 293.66], // Bb (铁流推进)
    [87.31, 174.61, 261.63, 349.23, 440.0],  // F  (气势攀升)
    [65.41, 130.81, 196.0, 261.63, 392.0],   // C  (决战交锋)
    [98.0, 146.83, 196.0, 233.08, 293.66],   // Gm (雷霆破壁)
    [73.42, 146.83, 220.0, 261.63, 349.23],  // Dm7 (横扫战场)
    [55.0, 110.0, 164.81, 220.0, 329.63],    // A5 (终极蓄势)
    [73.42, 146.83, 220.0, 293.66, 369.99],  // Dmaj (胜利曙光)
  ];

  // 每小节 4 拍内的交响定音战鼓击打点：[拍偏移, 力度, 基频Hz]
  const drumHits: [number, number, number][] = [
    [0.0, 1.0, 52.0],    // 第1拍重战鼓 (D1 低频轰鸣)
    [1.5, 0.56, 65.41],  // 附点切分定音鼓
    [2.5, 0.76, 58.27],  // 第3拍后半推动战鼓
    [3.5, 0.5, 73.42],   // 小节末推进鼓点
  ];

  const effectiveDur = Math.max(6, loopDurationSec);
  const totalFrames = Math.ceil(effectiveDur * sampleRate);
  const left = new Float32Array(totalFrames);
  const right = new Float32Array(totalFrames);

  const numChords = chordProgression.length;
  const numVoices = 5;
  const twoPi = Math.PI * 2;

  const phasesL = new Float64Array(numChords * numVoices);
  const phasesR = new Float64Array(numChords * numVoices);
  const bassPhases = new Float64Array(numChords);
  let drumPhase = 0;
  let drumSubPhase = 0;
  let lastHitUid = -1;

  // 1750Hz 温暖低通滤波，彻底避让 1.8kHz-4kHz 人声齿音与清晰度核心区
  const lpCutoffHz = 1750;
  const lpAlpha = Math.min(0.85, (twoPi * lpCutoffHz) / (twoPi * lpCutoffHz + sampleRate));
  let lpStateL = 0;
  let lpStateR = 0;

  const chordHoldBars = 2;
  const chordSpanSec = barSec * chordHoldBars;
  const crossfadeSec = 0.9;

  for (let i = 0; i < totalFrames; i++) {
    const t = i / sampleRate;

    // 1) 和声管弦与低音圆号群
    const chordFloat = t / chordSpanSec;
    const cIdx = Math.floor(chordFloat) % numChords;
    const nextCIdx = (cIdx + 1) % numChords;
    const inChordSec = t - Math.floor(chordFloat) * chordSpanSec;

    let mixNext = 0;
    if (inChordSec > chordSpanSec - crossfadeSec) {
      const xfRatio = (inChordSec - (chordSpanSec - crossfadeSec)) / crossfadeSec;
      mixNext = 0.5 - 0.5 * Math.cos(Math.PI * xfRatio);
    }
    const mixCur = 1 - mixNext;

    let orchL = 0;
    let orchR = 0;

    for (let pass = 0; pass < 2; pass++) {
      const idx = pass === 0 ? cIdx : nextCIdx;
      const weight = pass === 0 ? mixCur : mixNext;
      if (weight <= 0.0005) continue;

      const chord = chordProgression[idx];
      let sL = 0;
      let sR = 0;

      // 八分音符低音大提琴断奏脉冲 (Spiccato Pulse)
      const eighthPos = (t % (beatSec * 0.5)) / (beatSec * 0.5);
      const spiccatoEnv = 0.68 + 0.32 * Math.exp(-eighthPos * 3.2);

      let bp = bassPhases[idx] + (twoPi * chord[0]) / sampleRate;
      if (bp > twoPi) bp -= twoPi;
      bassPhases[idx] = bp;
      const lowCello =
        (Math.sin(bp) * 0.3 + Math.sin(bp * 2) * 0.12 + Math.sin(bp * 3) * 0.04) * spiccatoEnv;
      sL += lowCello;
      sR += lowCello;

      const baseSlot = idx * numVoices;
      for (let v = 0; v < numVoices; v++) {
        const slot = baseSlot + v;
        const f = chord[v];
        const detune = 0.0024 * (1 + v * 0.15);
        let pL = phasesL[slot] + (twoPi * f * (1 + detune)) / sampleRate;
        let pR = phasesR[slot] + (twoPi * f * (1 - detune)) / sampleRate;
        if (pL > twoPi) pL -= twoPi;
        if (pR > twoPi) pR -= twoPi;
        phasesL[slot] = pL;
        phasesR[slot] = pR;

        const amp = 0.17 / (1 + v * 0.28);
        // 柔和圆号+中提琴泛音结构（仅 1x/2x 偶次温暖泛音，无刺耳高频锯齿）
        sL += (Math.sin(pL) + 0.34 * Math.sin(pL * 2)) * amp;
        sR += (Math.sin(pR + 0.4) + 0.34 * Math.sin(pR * 2 + 0.4)) * amp;
      }

      orchL += sL * weight;
      orchR += sR * weight;
    }

    // 2) 交响定音鼓与史诗战鼓 (Orchestral War Drums & Timpani)
    const barNumber = Math.floor(t / barSec);
    const beatInBar = (t - barNumber * barSec) / beatSec;

    let activeHitIdx = 0;
    for (let h = 0; h < drumHits.length; h++) {
      if (beatInBar >= drumHits[h][0]) {
        activeHitIdx = h;
      }
    }
    const [hitBeat, hitVel, hitBaseHz] = drumHits[activeHitIdx];
    const hitUid = barNumber * 8 + activeHitIdx;
    if (hitUid !== lastHitUid) {
      lastHitUid = hitUid;
      drumPhase = 0;
      drumSubPhase = 0;
    }

    const hitElapsedSec = Math.max(0, (beatInBar - hitBeat) * beatSec);
    // 鼓皮瞬态下潜包络：鼓槌击打瞬间从 1.95x 基频迅速滑落至浑厚胸腔共鸣基频
    const instDrumHz = hitBaseHz * (1 + 0.95 * Math.exp(-hitElapsedSec * 28));
    drumPhase += (twoPi * instDrumHz) / sampleRate;
    drumSubPhase += (twoPi * hitBaseHz * 0.5) / sampleRate;
    if (drumPhase > twoPi) drumPhase -= twoPi;
    if (drumSubPhase > twoPi) drumSubPhase -= twoPi;

    const drumAttack = Math.min(1, hitElapsedSec / 0.006);
    const drumBodyEnv = drumAttack * Math.exp(-hitElapsedSec * 5.8) * hitVel;
    const drumSample =
      (Math.sin(drumPhase) * 0.42 + Math.sin(drumSubPhase) * 0.22 + Math.sin(drumPhase * 1.5) * 0.08) *
      drumBodyEnv;

    // 定音鼓微立体声厅堂扩散
    const stereoPan = activeHitIdx % 2 === 0 ? 0.06 : -0.06;
    const rawL = orchL + drumSample * (1 - stereoPan);
    const rawR = orchR + drumSample * (1 + stereoPan);

    lpStateL += lpAlpha * (rawL - lpStateL);
    lpStateR += lpAlpha * (rawR - lpStateR);

    const loopEdge =
      Math.min(1, i / (0.04 * sampleRate)) *
      Math.min(1, (totalFrames - 1 - i) / (0.04 * sampleRate));

    left[i] = lpStateL * loopEdge;
    right[i] = lpStateR * loopEdge;
  }

  let peak = 0;
  for (let i = 0; i < totalFrames; i++) {
    const aL = Math.abs(left[i]);
    const aR = Math.abs(right[i]);
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
  }
  if (peak > 0.001) {
    const normGain = 0.72 / peak;
    for (let i = 0; i < totalFrames; i++) {
      left[i] *= normGain;
      right[i] *= normGain;
    }
  }

  return { left, right };
}

/**
 * 程序化生成「紧迫追击乐章 (Tense Pursuit · 96 BPM)」：
 * 低音大提琴与低音提琴八分音符急促断奏 + 60Hz/73Hz 紧绷电影帧鼓推进（1600Hz 温暖低通避让人声）
 */
export function synthesizeTensePursuitBgmChannels(
  sampleRate: number,
  loopDurationSec = 36
): { left: Float32Array; right: Float32Array } {
  const totalFrames = Math.max(1, Math.floor(loopDurationSec * sampleRate));
  const left = new Float32Array(totalFrames);
  const right = new Float32Array(totalFrames);
  const twoPi = Math.PI * 2;
  const bpm = 96;
  const beatSec = 60 / bpm;
  const eighthSec = beatSec * 0.5;
  const roots = [73.42, 87.31, 65.41, 82.41]; // D2 -> F2 -> C2 -> E2
  const fifths = [110.0, 130.81, 98.0, 123.47];

  let rootPhase = 0;
  let fifthPhaseL = 0;
  let fifthPhaseR = 0;
  let drumPhase = 0;
  let lastEighthIdx = -1;

  const lpCutoffHz = 1580;
  const lpAlpha = Math.min(0.85, (twoPi * lpCutoffHz) / (twoPi * lpCutoffHz + sampleRate));
  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < totalFrames; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / (beatSec * 4)) % roots.length;
    const rootHz = roots[barIdx];
    const fifthHz = fifths[barIdx];

    const eighthIdx = Math.floor(t / eighthSec);
    const inEighth = (t - eighthIdx * eighthSec) / eighthSec;
    if (eighthIdx !== lastEighthIdx) {
      lastEighthIdx = eighthIdx;
      if (eighthIdx % 2 === 0) drumPhase = 0;
    }

    const spiccatoEnv = Math.min(1, inEighth / 0.08) * Math.exp(-inEighth * 3.1);
    rootPhase += (twoPi * rootHz) / sampleRate;
    fifthPhaseL += (twoPi * fifthHz * 1.002) / sampleRate;
    fifthPhaseR += (twoPi * fifthHz * 0.998) / sampleRate;
    if (rootPhase > twoPi) rootPhase -= twoPi;
    if (fifthPhaseL > twoPi) fifthPhaseL -= twoPi;
    if (fifthPhaseR > twoPi) fifthPhaseR -= twoPi;

    const ostinatoL =
      (Math.sin(rootPhase) * 0.36 + Math.sin(rootPhase * 2) * 0.14) * (0.35 + 0.65 * spiccatoEnv) +
      Math.sin(fifthPhaseL) * 0.18 * spiccatoEnv;
    const ostinatoR =
      (Math.sin(rootPhase) * 0.36 + Math.sin(rootPhase * 2) * 0.14) * (0.35 + 0.65 * spiccatoEnv) +
      Math.sin(fifthPhaseR + 0.35) * 0.18 * spiccatoEnv;

    // 紧迫切分帧鼓脉冲（重拍在每小节 1, 2.5, 4 拍）
    const eighthInBar = eighthIdx % 8;
    const isAccent = eighthInBar === 0 || eighthInBar === 3 || eighthInBar === 6;
    const drumElapsed = (t - Math.floor(t / eighthSec) * eighthSec);
    const instDrumHz = (isAccent ? 64 : 52) * (1 + 0.7 * Math.exp(-drumElapsed * 32));
    drumPhase += (twoPi * instDrumHz) / sampleRate;
    if (drumPhase > twoPi) drumPhase -= twoPi;
    const drumEnv = (isAccent ? 0.34 : 0.14) * Math.exp(-drumElapsed * 9.5);
    const drum = Math.sin(drumPhase) * drumEnv;

    lpL += lpAlpha * (ostinatoL + drum - lpL);
    lpR += lpAlpha * (ostinatoR + drum - lpR);

    const edge =
      Math.min(1, i / (0.04 * sampleRate)) *
      Math.min(1, (totalFrames - 1 - i) / (0.04 * sampleRate));
    left[i] = lpL * edge;
    right[i] = lpR * edge;
  }

  let peak = 0;
  for (let i = 0; i < totalFrames; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  if (peak > 0.001) {
    const g = 0.7 / peak;
    for (let i = 0; i < totalFrames; i++) {
      left[i] *= g;
      right[i] *= g;
    }
  }
  return { left, right };
}

/**
 * 程序化生成「辽阔温暖余韵尾奏 (Warm Resolution · 68 BPM)」：
 * D大调温暖大提琴和声长音 + 柔和低八度毛毡钢琴分解和弦（1400Hz 丝绒低通滤波）
 */
export function synthesizeWarmResolutionBgmChannels(
  sampleRate: number,
  loopDurationSec = 36
): { left: Float32Array; right: Float32Array } {
  const totalFrames = Math.max(1, Math.floor(loopDurationSec * sampleRate));
  const left = new Float32Array(totalFrames);
  const right = new Float32Array(totalFrames);
  const twoPi = Math.PI * 2;

  // D major -> Bm7 -> Gmaj7 -> Asus4 (温暖治愈大调归宿)
  const chords: number[][] = [
    [73.42, 146.83, 185.0, 220.0],
    [61.74, 123.47, 185.0, 220.0],
    [49.0, 98.0, 146.83, 185.0],
    [55.0, 110.0, 164.81, 220.0],
  ];
  const chordSpanSec = 4.5;
  const xfSec = 1.2;
  const phasesL = new Float64Array(chords.length * 4);
  const phasesR = new Float64Array(chords.length * 4);
  let bellPhase = 0;
  let lastNoteIdx = -1;

  const lpCutoffHz = 1380;
  const lpAlpha = Math.min(0.85, (twoPi * lpCutoffHz) / (twoPi * lpCutoffHz + sampleRate));
  let lpL = 0;
  let lpR = 0;

  for (let i = 0; i < totalFrames; i++) {
    const t = i / sampleRate;
    const cf = t / chordSpanSec;
    const cIdx = Math.floor(cf) % chords.length;
    const nIdx = (cIdx + 1) % chords.length;
    const inChord = t - Math.floor(cf) * chordSpanSec;

    let mixNext = 0;
    if (inChord > chordSpanSec - xfSec) {
      const r = (inChord - (chordSpanSec - xfSec)) / xfSec;
      mixNext = 0.5 - 0.5 * Math.cos(Math.PI * r);
    }
    const mixCur = 1 - mixNext;

    let padL = 0;
    let padR = 0;
    for (let pass = 0; pass < 2; pass++) {
      const idx = pass === 0 ? cIdx : nIdx;
      const w = pass === 0 ? mixCur : mixNext;
      if (w <= 0.001) continue;
      const ch = chords[idx];
      let sL = 0;
      let sR = 0;
      for (let v = 0; v < 4; v++) {
        const slot = idx * 4 + v;
        const f = ch[v];
        let pL = phasesL[slot] + (twoPi * f * 1.0018) / sampleRate;
        let pR = phasesR[slot] + (twoPi * f * 0.9982) / sampleRate;
        if (pL > twoPi) pL -= twoPi;
        if (pR > twoPi) pR -= twoPi;
        phasesL[slot] = pL;
        phasesR[slot] = pR;
        const amp = 0.22 / (1 + v * 0.35);
        sL += (Math.sin(pL) + 0.22 * Math.sin(pL * 2)) * amp;
        sR += (Math.sin(pR + 0.5) + 0.22 * Math.sin(pR * 2 + 0.5)) * amp;
      }
      padL += sL * w;
      padR += sR * w;
    }

    // 低音区柔和毛毡钢琴慢速分解音（每 1.5s 轻触一颗和弦内音）
    const noteSpan = 1.5;
    const noteIdx = Math.floor(t / noteSpan);
    if (noteIdx !== lastNoteIdx) {
      lastNoteIdx = noteIdx;
      bellPhase = 0;
    }
    const noteElapsed = t - noteIdx * noteSpan;
    const activeChord = chords[cIdx];
    const feltHz = activeChord[(noteIdx % 3) + 1];
    bellPhase += (twoPi * feltHz) / sampleRate;
    if (bellPhase > twoPi) bellPhase -= twoPi;
    const feltEnv = Math.min(1, noteElapsed / 0.025) * Math.exp(-noteElapsed * 2.1) * 0.2;
    const feltSample = (Math.sin(bellPhase) + 0.15 * Math.sin(bellPhase * 2)) * feltEnv;

    lpL += lpAlpha * (padL + feltSample * 0.95 - lpL);
    lpR += lpAlpha * (padR + feltSample * 1.05 - lpR);

    const edge =
      Math.min(1, i / (0.05 * sampleRate)) *
      Math.min(1, (totalFrames - 1 - i) / (0.05 * sampleRate));
    left[i] = lpL * edge;
    right[i] = lpR * edge;
  }

  let peak = 0;
  for (let i = 0; i < totalFrames; i++) {
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  if (peak > 0.001) {
    const g = 0.66 / peak;
    for (let i = 0; i < totalFrames; i++) {
      left[i] *= g;
      right[i] *= g;
    }
  }
  return { left, right };
}

const proceduralArchetypeCache = new Map<string, { left: Float32Array; right: Float32Array }>();

/**
 * 按音乐母题的情绪原型生成对应的无版权内置交响声景（带内存缓存，零重复运算）
 */
export function synthesizeArchetypeBgmChannels(
  archetype: BgmProceduralArchetype,
  sampleRate: number,
  loopDurationSec = 36
): { left: Float32Array; right: Float32Array } {
  const key = `${archetype}:${sampleRate}:${loopDurationSec}`;
  const cached = proceduralArchetypeCache.get(key);
  if (cached) return cached;

  let generated: { left: Float32Array; right: Float32Array };
  if (archetype === 'war_drum_climax') {
    generated = synthesizeClimaxWarDrumBgmChannels(sampleRate, loopDurationSec);
  } else if (archetype === 'tense_pursuit') {
    generated = synthesizeTensePursuitBgmChannels(sampleRate, loopDurationSec);
  } else if (archetype === 'warm_resolution') {
    generated = synthesizeWarmResolutionBgmChannels(sampleRate, loopDurationSec);
  } else {
    generated = synthesizeCinematicBgmChannels(sampleRate, loopDurationSec);
  }

  if (proceduralArchetypeCache.size > 24) {
    const firstKey = proceduralArchetypeCache.keys().next().value;
    if (firstKey) proceduralArchetypeCache.delete(firstKey);
  }
  proceduralArchetypeCache.set(key, generated);
  return generated;
}

export interface StereoPcmTrack {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
}

/**
 * 从单首源立体声轨道按经过时间采样；若源曲长小于所需区间，自动在循环接缝处做平滑等功率交叉淡化（绝无生硬死循环跳变）
 */
function sampleTrackWithSeamlessLoop(
  track: StereoPcmTrack,
  elapsedSec: number,
  neededSpanSec: number,
  loopCrossfadeSec: number
): [number, number] {
  const srcLen = track.left.length;
  if (srcLen < 4 || elapsedSec < 0) return [0, 0];
  const durSec = srcLen / track.sampleRate;
  if (durSec <= 0.05) return [0, 0];

  const readAt = (sec: number): [number, number] => {
    const clamped = Math.max(0, Math.min(durSec - 1 / track.sampleRate, sec));
    const pos = clamped * track.sampleRate;
    const idx0 = Math.min(srcLen - 1, Math.floor(pos));
    const idx1 = Math.min(srcLen - 1, idx0 + 1);
    const frac = pos - idx0;
    const l = track.left[idx0] + (track.left[idx1] - track.left[idx0]) * frac;
    const r = track.right[idx0] + (track.right[idx1] - track.right[idx0]) * frac;
    return [l, r];
  };

  // 当 Lyria 3.5 单曲时长（~2m45s）已足以覆盖该半场时长时，直接 1:1 无循环原样采样
  if (durSec >= neededSpanSec + 0.02 && elapsedSec < durSec) {
    return readAt(elapsedSec);
  }

  const xf = Math.max(0.05, Math.min(loopCrossfadeSec, durSec * 0.25));
  const stride = Math.max(0.05, durSec - xf);
  const cycleIdx = Math.floor(elapsedSec / stride);
  const inCycleSec = elapsedSec - cycleIdx * stride;

  if (cycleIdx === 0 || inCycleSec >= xf) {
    return readAt(inCycleSec);
  }

  // 循环交接区 [0, xf)：上一遍尾段 [stride, durSec) 淡出 + 新一遍头段 [0, xf) 淡入
  const u = inCycleSec / xf;
  const gainPrev = Math.cos(0.5 * Math.PI * u);
  const gainCurr = Math.sin(0.5 * Math.PI * u);
  const [prevL, prevR] = readAt(stride + inCycleSec);
  const [currL, currR] = readAt(inCycleSec);
  return [prevL * gainPrev + currL * gainCurr, prevR * gainPrev + currR * gainCurr];
}

/**
 * 纯函数：将「上半场铺垫曲 Part A」与「下半场高潮曲 Part B」在剧情转折点 handoffSec 处
 * 执行 2 秒等功率余弦交叉淡入淡出（Equal-Power Crossfade）接力混音，彻底告别长视频一首歌死循环！
 */
export function mixDualRelayStereoPcm(params: {
  targetSampleRate: number;
  totalDurationSec: number;
  partA: StereoPcmTrack;
  partB?: StereoPcmTrack | null;
  handoffSec: number;
  crossfadeSec?: number;
}): { left: Float32Array; right: Float32Array } {
  const {
    targetSampleRate,
    totalDurationSec,
    partA,
    partB,
    handoffSec,
    crossfadeSec = 2.0,
  } = params;

  const safeDur = Math.max(1, totalDurationSec);
  const totalFrames = Math.ceil(safeDur * targetSampleRate);
  const outL = new Float32Array(totalFrames);
  const outR = new Float32Array(totalFrames);

  const xf = Math.max(0.1, Math.min(crossfadeSec, safeDur * 0.4));
  const hasRelayPartB = Boolean(partB && partB.left.length >= 4);

  const clampedHandoff = Math.max(xf * 0.6, Math.min(safeDur - xf * 0.6, handoffSec));
  const xfStart = clampedHandoff - xf * 0.5;
  const xfEnd = clampedHandoff + xf * 0.5;
  const partASpanNeeded = hasRelayPartB ? xfEnd : safeDur;
  const partBSpanNeeded = hasRelayPartB ? Math.max(1, safeDur - xfStart) : 0;

  const headFadeSec = Math.min(0.08, safeDur * 0.05);
  const tailFadeSec = Math.min(2.2, safeDur * 0.18);

  for (let i = 0; i < totalFrames; i++) {
    const t = i / targetSampleRate;
    let sampleL = 0;
    let sampleR = 0;

    if (!hasRelayPartB || t <= xfStart) {
      const [aL, aR] = sampleTrackWithSeamlessLoop(partA, t, partASpanNeeded, xf);
      sampleL = aL;
      sampleR = aR;
    } else if (t >= xfEnd && partB) {
      const [bL, bR] = sampleTrackWithSeamlessLoop(partB, t - xfStart, partBSpanNeeded, xf);
      sampleL = bL;
      sampleR = bR;
    } else if (partB) {
      const u = (t - xfStart) / xf;
      const gainA = Math.cos(0.5 * Math.PI * u);
      const gainB = Math.sin(0.5 * Math.PI * u);
      const [aL, aR] = sampleTrackWithSeamlessLoop(partA, t, partASpanNeeded, xf);
      const [bL, bR] = sampleTrackWithSeamlessLoop(partB, t - xfStart, partBSpanNeeded, xf);
      sampleL = aL * gainA + bL * gainB;
      sampleR = aR * gainA + bR * gainB;
    }

    // 片头防爆音微淡入 + 片尾电影级余韵淡出
    let masterEnv = 1.0;
    if (headFadeSec > 0 && t < headFadeSec) {
      masterEnv *= t / headFadeSec;
    }
    if (tailFadeSec > 0 && t > safeDur - tailFadeSec) {
      const remain = Math.max(0, (safeDur - t) / tailFadeSec);
      masterEnv *= 0.5 - 0.5 * Math.cos(Math.PI * remain);
    }

    outL[i] = Math.max(-0.98, Math.min(0.98, sampleL * masterEnv));
    outR[i] = Math.max(-0.98, Math.min(0.98, sampleR * masterEnv));
  }

  return { left: outL, right: outR };
}

export interface MultiCueBgmSegmentInput {
  startSec: number;
  endSec: number;
  track: StereoPcmTrack;
  /** 与上一段交接处的等功率余弦交叉淡入淡出时长（秒） */
  crossfadeSec: number;
  /** 段落情绪音量微调（dB） */
  gainOffsetDb?: number;
  /** 穿插重现母题时从源曲第 N 秒乐句切入，避免重复前奏 */
  sourceOffsetSec?: number;
}

/**
 * 纯函数：多母题 N 段自由排期 + 母题回旋穿插（Interleaving / Reprise）等功率余弦交叉混音引擎
 * 支持任意段数（1~N 段）及同一母题跨章节反复穿插重现，所有接缝均执行相位连续的 Equal-Power Crossfade！
 */
export function mixMultiCueBgmStereoPcm(params: {
  targetSampleRate: number;
  totalDurationSec: number;
  segments: MultiCueBgmSegmentInput[];
}): { left: Float32Array; right: Float32Array } {
  const { targetSampleRate, totalDurationSec, segments } = params;
  const safeDur = Math.max(1, totalDurationSec);
  const totalFrames = Math.ceil(safeDur * targetSampleRate);
  const outL = new Float32Array(totalFrames);
  const outR = new Float32Array(totalFrames);

  if (segments.length === 0) {
    return { left: outL, right: outR };
  }

  // 归一化连续边界 B[0]=0 < B[1] < ... < B[N]=safeDur
  const count = segments.length;
  const bounds = new Float64Array(count + 1);
  bounds[0] = 0;
  for (let k = 1; k < count; k++) {
    const rawB = segments[k].startSec;
    bounds[k] = Math.max(bounds[k - 1] + 0.4, Math.min(safeDur - (count - k) * 0.4, rawB));
  }
  bounds[count] = safeDur;

  // 每个交接点 k (1..count-1) 的半交叉窗口半径 halfXf[k]
  const halfXf = new Float64Array(count);
  for (let k = 1; k < count; k++) {
    const prevSpan = bounds[k] - bounds[k - 1];
    const nextSpan = bounds[k + 1] - bounds[k];
    const maxAllowedXf = Math.max(0.08, Math.min(prevSpan, nextSpan) * 0.75);
    const reqXf = Math.max(0.08, Math.min(maxAllowedXf, segments[k].crossfadeSec || 2.0));
    halfXf[k] = reqXf * 0.5;
  }

  // 每段开始发声的绝对时间起点（在进入交叉淡入窗口左边缘时即从 sourceOffsetSec 起步，确保全程相位连续无跳变！）
  const entryOrigin = new Float64Array(count);
  const neededSpan = new Float64Array(count);
  const linearGains = new Float64Array(count);

  for (let k = 0; k < count; k++) {
    entryOrigin[k] = k === 0 ? 0 : bounds[k] - halfXf[k];
    const exitEnd = k === count - 1 ? safeDur : bounds[k + 1] + halfXf[k + 1];
    neededSpan[k] = Math.max(1, exitEnd - entryOrigin[k] + (segments[k].sourceOffsetSec || 0));
    linearGains[k] = dbToLinear(segments[k].gainOffsetDb || 0);
  }

  const sampleSegAt = (segIdx: number, timelineSec: number): [number, number] => {
    const seg = segments[segIdx];
    const localElapsed = Math.max(0, timelineSec - entryOrigin[segIdx]) + Math.max(0, seg.sourceOffsetSec || 0);
    const xfLoop = seg.crossfadeSec > 0.2 ? seg.crossfadeSec : 2.0;
    const [l, r] = sampleTrackWithSeamlessLoop(seg.track, localElapsed, neededSpan[segIdx], xfLoop);
    const g = linearGains[segIdx];
    return [l * g, r * g];
  };

  const headFadeSec = Math.min(0.08, safeDur * 0.05);
  const tailFadeSec = Math.min(2.2, safeDur * 0.18);

  let activeIdx = 0;
  for (let i = 0; i < totalFrames; i++) {
    const t = i / targetSampleRate;
    while (activeIdx < count - 1 && t >= bounds[activeIdx + 1] + halfXf[activeIdx + 1]) {
      activeIdx++;
    }

    let sampleL = 0;
    let sampleR = 0;

    // 检查是否正处于 activeIdx 与 activeIdx+1 的等功率余弦交叉窗口 [B[k+1]-halfXf, B[k+1]+halfXf]
    if (
      activeIdx < count - 1 &&
      t >= bounds[activeIdx + 1] - halfXf[activeIdx + 1] &&
      t <= bounds[activeIdx + 1] + halfXf[activeIdx + 1]
    ) {
      const h = halfXf[activeIdx + 1];
      const u = Math.max(0, Math.min(1, (t - (bounds[activeIdx + 1] - h)) / (2 * h)));
      const wPrev = Math.cos(0.5 * Math.PI * u);
      const wNext = Math.sin(0.5 * Math.PI * u);
      const [pL, pR] = sampleSegAt(activeIdx, t);
      const [nL, nR] = sampleSegAt(activeIdx + 1, t);
      sampleL = pL * wPrev + nL * wNext;
      sampleR = pR * wPrev + nR * wNext;
    } else {
      const [sL, sR] = sampleSegAt(activeIdx, t);
      sampleL = sL;
      sampleR = sR;
    }

    let masterEnv = 1.0;
    if (headFadeSec > 0 && t < headFadeSec) {
      masterEnv *= t / headFadeSec;
    }
    if (tailFadeSec > 0 && t > safeDur - tailFadeSec) {
      const remain = Math.max(0, (safeDur - t) / tailFadeSec);
      masterEnv *= 0.5 - 0.5 * Math.cos(Math.PI * remain);
    }

    outL[i] = Math.max(-0.98, Math.min(0.98, sampleL * masterEnv));
    outR[i] = Math.max(-0.98, Math.min(0.98, sampleR * masterEnv));
  }

  return { left: outL, right: outR };
}

function audioBufferToStereoTrack(buf: AudioBuffer): StereoPcmTrack {
  const ch0 = buf.getChannelData(0);
  const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
  return {
    left: ch0,
    right: ch1,
    sampleRate: buf.sampleRate,
  };
}

/**
 * 构建全片时间轴 A2 背景配乐母带缓冲：
 * 优先支持「AI 多母题自由排期 + 回旋穿插 (resolvedBgmSegments + motifAudioBuffers)」，同时 100% 兼容原有的双槽位/单槽位调用。
 */
export function buildTimelineBgmBuffer(params: {
  ctx: BaseAudioContext;
  totalDurationSec: number;
  resolvedBgmSegments?: ResolvedBgmTimelineSegment[];
  motifAudioBuffers?: Record<string, AudioBuffer | null | undefined>;
  partABuffer?: AudioBuffer | null;
  partBBuffer?: AudioBuffer | null;
  handoffSec?: number;
  crossfadeSec?: number;
}): AudioBuffer {
  const {
    ctx,
    totalDurationSec,
    resolvedBgmSegments,
    motifAudioBuffers,
    partABuffer,
    partBBuffer,
    handoffSec,
    crossfadeSec = 2.0,
  } = params;

  const targetSr = ctx.sampleRate || 44100;
  const safeDur = Math.max(1, totalDurationSec);

  // 智能整曲直通保护（v5.1）：当用户仅挂载了 1 首足以覆盖全片（>=70% 总时长）的高保真整曲配乐（如 Gemini Lyria 3.5 212s 交响母带）时，
  // 自动整曲一气呵成贯通全片，避免在多母题模板下切入第 2/3 幕时误混入内置程序合成器音色！
  const uploadedMotifBufs = motifAudioBuffers
    ? Object.values(motifAudioBuffers).filter((b): b is AudioBuffer => Boolean(b))
    : [];
  const singleFullTrackCandidate =
    uploadedMotifBufs.length === 1
      ? uploadedMotifBufs[0]
      : uploadedMotifBufs.length === 0 && partABuffer && !partBBuffer
      ? partABuffer
      : null;

  if (singleFullTrackCandidate && singleFullTrackCandidate.duration >= safeDur * 0.7) {
    const fullTrack = audioBufferToStereoTrack(singleFullTrackCandidate);
    const mixedSingle = mixDualRelayStereoPcm({
      targetSampleRate: targetSr,
      totalDurationSec: safeDur,
      partA: fullTrack,
      partB: null,
      handoffSec: safeDur,
      crossfadeSec: 0,
    });
    const outSingle = ctx.createBuffer(2, mixedSingle.left.length, targetSr);
    outSingle.getChannelData(0).set(mixedSingle.left);
    outSingle.getChannelData(1).set(mixedSingle.right);
    return outSingle;
  }

  if (resolvedBgmSegments && resolvedBgmSegments.length > 0) {
    const trackByMotifId = new Map<string, StereoPcmTrack>();
    const multiSegments: MultiCueBgmSegmentInput[] = resolvedBgmSegments.map((seg, idx) => {
      let track = trackByMotifId.get(seg.motif.id);
      if (!track) {
        const directBuf =
          motifAudioBuffers?.[seg.motif.id] ||
          (seg.motif.id === 'M1' ? partABuffer : null) ||
          ((seg.motif.id === 'M2' || seg.motif.id === 'M3') && seg.motif.archetype === 'war_drum_climax'
            ? partBBuffer
            : null);

        if (directBuf) {
          track = audioBufferToStereoTrack(directBuf);
        } else {
          const proc = synthesizeArchetypeBgmChannels(seg.motif.archetype, targetSr, 36);
          track = { left: proc.left, right: proc.right, sampleRate: targetSr };
        }
        trackByMotifId.set(seg.motif.id, track);
      }

      return {
        startSec: seg.startSec,
        endSec: seg.endSec,
        track,
        crossfadeSec: idx === 0 ? 0 : seg.cue.crossfadeSec || crossfadeSec,
        gainOffsetDb: seg.cue.gainOffsetDb || 0,
        sourceOffsetSec: seg.cue.sourceOffsetSec || 0,
      };
    });

    const mixed = mixMultiCueBgmStereoPcm({
      targetSampleRate: targetSr,
      totalDurationSec: safeDur,
      segments: multiSegments,
    });
    const outBuf = ctx.createBuffer(2, mixed.left.length, targetSr);
    outBuf.getChannelData(0).set(mixed.left);
    outBuf.getChannelData(1).set(mixed.right);
    return outBuf;
  }

  const resolvedHandoff =
    typeof handoffSec === 'number' && Number.isFinite(handoffSec)
      ? handoffSec
      : safeDur * 0.5;

  let trackA: StereoPcmTrack;
  let trackB: StereoPcmTrack | null = null;

  if (partABuffer && partBBuffer) {
    trackA = audioBufferToStereoTrack(partABuffer);
    trackB = audioBufferToStereoTrack(partBBuffer);
  } else if (partABuffer && !partBBuffer) {
    trackA = audioBufferToStereoTrack(partABuffer);
    trackB = null;
  } else if (!partABuffer && partBBuffer) {
    const procUpper = synthesizeCinematicBgmChannels(targetSr, 48);
    trackA = { left: procUpper.left, right: procUpper.right, sampleRate: targetSr };
    trackB = audioBufferToStereoTrack(partBBuffer);
  } else {
    const procUpper = synthesizeCinematicBgmChannels(targetSr, 48);
    const procLower = synthesizeClimaxWarDrumBgmChannels(targetSr, 48);
    trackA = { left: procUpper.left, right: procUpper.right, sampleRate: targetSr };
    trackB = { left: procLower.left, right: procLower.right, sampleRate: targetSr };
  }

  const mixed = mixDualRelayStereoPcm({
    targetSampleRate: targetSr,
    totalDurationSec: safeDur,
    partA: trackA,
    partB: trackB,
    handoffSec: resolvedHandoff,
    crossfadeSec,
  });

  const outBuf = ctx.createBuffer(2, mixed.left.length, targetSr);
  outBuf.getChannelData(0).set(mixed.left);
  outBuf.getChannelData(1).set(mixed.right);
  return outBuf;
}

/**
 * 将素材仓中的整轨或逐镜分段旁白（含自动合成的 18 镜中文真人语音 TTS）精确拼装到全片时间轴人声母带
 */
export function buildTimelineVoiceBuffer(
  ctx: BaseAudioContext,
  totalDurationSec: number,
  narrationItems: AudioMediaItem[],
  alignmentPlans: ShotAlignmentPlan[]
): AudioBuffer | null {
  const validItems = narrationItems.filter((item) => Boolean(item.audioBuffer));
  if (validItems.length === 0) return null;

  const targetSr = ctx.sampleRate || 44100;
  const safeTotalSec = Math.max(1, totalDurationSec);
  const totalFrames = Math.ceil(safeTotalSec * targetSr);
  const outBuf = ctx.createBuffer(1, totalFrames, targetSr);
  const outData = outBuf.getChannelData(0);

  // v6.5 若为同一整轨母带切分出的 nar-split-* 序列，统一采用整轨全局峰值归一化，100% 保留播音员原本的轻重缓急动态对比
  const allMasterSplits = validItems.length > 1 && validItems.every((it) => it.id.startsWith('nar-split-'));
  let unifiedSplitPeak = 0;
  if (allMasterSplits) {
    for (const it of validItems) {
      const b = it.audioBuffer!;
      const c0 = b.getChannelData(0);
      const c1 = b.numberOfChannels > 1 ? b.getChannelData(1) : null;
      for (let i = 0; i < b.length; i += 4) {
        const av = Math.abs(c1 ? (c0[i] + c1[i]) * 0.5 : c0[i]);
        if (av > unifiedSplitPeak) unifiedSplitPeak = av;
      }
    }
  }

  const resampleAndMixInto = (
    srcBuf: AudioBuffer,
    destStartSec: number,
    maxSlotDurationSec?: number,
    sharedMasterPeak?: number
  ) => {
    const srcLen = srcBuf.length;
    if (srcLen === 0) return;

    // 合并源声道为单声道清晰对白中置轨
    const ch0 = srcBuf.getChannelData(0);
    const ch1 = srcBuf.numberOfChannels > 1 ? srcBuf.getChannelData(1) : null;

    let srcPeak = sharedMasterPeak && sharedMasterPeak > 0.01 ? sharedMasterPeak : 0;
    if (srcPeak <= 0.01) {
      for (let i = 0; i < srcLen; i++) {
        const v = ch1 ? (ch0[i] + ch1[i]) * 0.5 : ch0[i];
        const av = Math.abs(v);
        if (av > srcPeak) srcPeak = av;
      }
    }
    // 对过低音量配音自动做广播级人声增益均衡（目标峰值 0.88，最大提升 3.2 倍防底噪放大）
    const vocalNorm = srcPeak > 0.01 ? Math.min(3.2, 0.88 / srcPeak) : 1.0;

    // v6.0 以声定画铁律：永久锁死 1.000x 原始采样率与音高，彻底废除会导致人声变尖变调的线性重采样提速！
    const naturalDurSec = srcLen / srcBuf.sampleRate;
    const speedFit = 1.0;
    const renderedDurSec = naturalDurSec;
    const cappedDurSec = maxSlotDurationSec
      ? Math.min(renderedDurSec, Math.max(0.2, maxSlotDurationSec))
      : renderedDurSec;
    const outFramesCount = Math.min(
      totalFrames - Math.max(0, Math.floor(destStartSec * targetSr)),
      Math.floor(cappedDurSec * targetSr)
    );
    if (outFramesCount <= 0) return;

    const destOffset = Math.max(0, Math.floor(destStartSec * targetSr));
    const fadeSamples = Math.min(Math.floor(0.012 * targetSr), Math.floor(outFramesCount / 4));
    const ratio = (srcBuf.sampleRate * speedFit) / targetSr;

    for (let j = 0; j < outFramesCount; j++) {
      const srcPos = j * ratio;
      const idx0 = Math.floor(srcPos);
      if (idx0 >= srcLen) break;
      const idx1 = Math.min(srcLen - 1, idx0 + 1);
      const frac = srcPos - idx0;

      const s0 = ch1 ? (ch0[idx0] + ch1[idx0]) * 0.5 : ch0[idx0];
      const s1 = ch1 ? (ch0[idx1] + ch1[idx1]) * 0.5 : ch0[idx1];
      let sample = (s0 + (s1 - s0) * frac) * vocalNorm;

      if (fadeSamples > 0) {
        if (j < fadeSamples) {
          sample *= j / fadeSamples;
        } else if (j > outFramesCount - fadeSamples) {
          sample *= (outFramesCount - j) / fadeSamples;
        }
      }

      const destIdx = destOffset + j;
      if (destIdx < totalFrames) {
        outData[destIdx] = Math.max(-0.98, Math.min(0.98, outData[destIdx] + sample));
      }
    }
  };

  // 优先检查是否存在整轨全局旁白
  const fullTrack = validItems.find(
    (n) => n.assignedShotId === 'full' || (validItems.length === 1 && !n.assignedShotId)
  );
  if (fullTrack && fullTrack.audioBuffer) {
    resampleAndMixInto(fullTrack.audioBuffer, 0);
    return outBuf;
  }

  // 按分镜对齐计划表将每镜独立配音精准排布到对应 timelineStartSec
  let placedAny = false;
  for (let i = 0; i < alignmentPlans.length; i++) {
    const plan = alignmentPlans[i];
    const matched =
      validItems.find((n) => n.assignedShotId === plan.shotId) ||
      (!validItems[i]?.assignedShotId ? validItems[i] : undefined);
    if (matched && matched.audioBuffer) {
      resampleAndMixInto(
        matched.audioBuffer,
        plan.timelineStartSec,
        plan.effectiveDurationSec,
        allMasterSplits ? unifiedSplitPeak : undefined
      );
      placedAny = true;
    }
  }

  if (!placedAny && validItems[0]?.audioBuffer) {
    resampleAndMixInto(validItems[0].audioBuffer, 0);
  }

  return outBuf;
}

/**
 * 生成内置工程的默认背景配乐与静音人声占位缓冲
 * 注意：未加载真实中文人声配音时，voiceBuffer 严格保持纯净静音（绝不播放任何电子脉冲或变调蜂鸣声）！
 */
export function generateProceduralDemoAudio(
  ctx: BaseAudioContext,
  durationSec: number,
  _subtitles: SubtitleCue[],
  handoffSec?: number,
  crossfadeSec = 2.0
): { voiceBuffer: AudioBuffer; bgmBuffer: AudioBuffer } {
  const sampleRate = ctx.sampleRate || 44100;
  const bgmBuffer = buildTimelineBgmBuffer({
    ctx,
    totalDurationSec: durationSec,
    partABuffer: null,
    partBBuffer: null,
    handoffSec,
    crossfadeSec,
  });

  // 纯净静音占位缓冲（仅 1 秒极轻量内存占用，真实中文人声由 buildTimelineVoiceBuffer 提供）
  const voiceBuffer = ctx.createBuffer(1, sampleRate, sampleRate);

  return { voiceBuffer, bgmBuffer };
}

/**
 * 离线渲染导出“已带动态人声侧链闪避 + 上下半场双曲 2s 交叉淡化接力的混音母带 WAV”
 */
export async function renderMixedMasterWavBlob(params: {
  durationSec: number;
  subtitles: SubtitleCue[];
  mixPreset: AudioMixPreset;
  userVoiceBuffer?: AudioBuffer | null;
  narrationItems?: AudioMediaItem[];
  alignmentPlans?: ShotAlignmentPlan[];
  resolvedBgmSegments?: ResolvedBgmTimelineSegment[];
  motifAudioBuffers?: Record<string, AudioBuffer | null | undefined>;
  userBgmBuffer?: AudioBuffer | null;
  userBgmPartBBuffer?: AudioBuffer | null;
  bgmHandoffSec?: number;
  bgmCrossfadeSec?: number;
}): Promise<Blob> {
  const {
    durationSec,
    subtitles,
    mixPreset,
    userVoiceBuffer,
    narrationItems,
    alignmentPlans,
    resolvedBgmSegments,
    motifAudioBuffers,
    userBgmBuffer,
    userBgmPartBBuffer,
    bgmHandoffSec,
    bgmCrossfadeSec = 2.0,
  } = params;
  const sampleRate = 44100;
  const safeDur = Math.max(2, Math.min(900, durationSec));
  const offlineCtx = new OfflineAudioContext(2, Math.ceil(safeDur * sampleRate), sampleRate);

  let vBuf: AudioBuffer | null = userVoiceBuffer || null;
  if (!vBuf && narrationItems && narrationItems.length > 0 && alignmentPlans) {
    vBuf = buildTimelineVoiceBuffer(offlineCtx, safeDur, narrationItems, alignmentPlans);
  }

  const bBuf = buildTimelineBgmBuffer({
    ctx: offlineCtx,
    totalDurationSec: safeDur,
    resolvedBgmSegments,
    motifAudioBuffers,
    partABuffer: userBgmBuffer || null,
    partBBuffer: userBgmPartBBuffer || null,
    handoffSec: bgmHandoffSec,
    crossfadeSec: bgmCrossfadeSec,
  });

  // 母带级透明防爆音限制器（确保配音 100% + BGM 100% 双满幅叠加时峰值不削波破音）
  const masterLimiter = offlineCtx.createDynamicsCompressor();
  masterLimiter.threshold.setValueAtTime(-1.2, 0);
  masterLimiter.knee.setValueAtTime(3.0, 0);
  masterLimiter.ratio.setValueAtTime(16.0, 0);
  masterLimiter.attack.setValueAtTime(0.003, 0);
  masterLimiter.release.setValueAtTime(0.08, 0);
  masterLimiter.connect(offlineCtx.destination);

  // 1. 真实中文人声旁白轨
  if (vBuf) {
    const vSource = offlineCtx.createBufferSource();
    vSource.buffer = vBuf;
    const vGain = offlineCtx.createGain();
    vGain.gain.setValueAtTime(dbToLinear(mixPreset.voiceGainDb), 0);
    vSource.connect(vGain).connect(masterLimiter);
    vSource.start(0);
  }

  // 2. 配乐轨（支持 100% 满幅无压音直出或按需侧链闪避）
  const effectiveSubtitlesForDucking = vBuf ? subtitles : [];
  if (bBuf) {
    const bSource = offlineCtx.createBufferSource();
    bSource.buffer = bBuf;
    bSource.loop = false;
    const bGain = offlineCtx.createGain();

    const stepSec = 0.025;
    for (let t = 0; t <= safeDur; t += stepSec) {
      const state = computeDuckingStateAtTime(
        t,
        safeDur,
        effectiveSubtitlesForDucking,
        mixPreset
      );
      bGain.gain.setValueAtTime(state.bgmLinearGain, t);
    }

    bSource.connect(bGain).connect(masterLimiter);
    bSource.start(0);
  }

  const rendered = await offlineCtx.startRendering();
  return encodeAudioBufferToWavBlob(rendered);
}

