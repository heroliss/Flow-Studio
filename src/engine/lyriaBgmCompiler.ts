import {
  BgmMotif,
  BgmProceduralArchetype,
  BgmStructureTemplateId,
  BgmTimelineCue,
  FlowProject,
  ProjectBgmPlan,
  ShotAlignmentPlan,
} from '../types/studio';

export type LyriaBgmGenreId =
  | 'micro_life_epic'
  | 'cosmos_scifi'
  | 'mystery_crime'
  | 'history_dynasty'
  | 'nature_healing'
  | 'business_insight';

export interface LyriaBgmRelayConfig {
  genreId: LyriaBgmGenreId;
  /** 'auto' 自动定位中后段剧情反击/高潮转折幕，或指定具体幕序号 (actIndex >= 2) */
  handoffActIndex: 'auto' | number;
  /** 上下半场两首曲子交接处的余弦交叉淡入淡出秒数（影视剪辑黄金标准 2.0s） */
  crossfadeSec: number;
  /** 用户可选自定义覆盖或微调提示词补充 */
  customNotesEn: string;
}

export interface LyriaBgmGenrePreset {
  id: LyriaBgmGenreId;
  label: string;
  shortLabel: string;
  summaryZh: string;
  partATitleZh: string;
  partADescZh: string;
  partAPromptCoreEn: string;
  pursuitTitleZh: string;
  pursuitDescZh: string;
  pursuitPromptCoreEn: string;
  partBTitleZh: string;
  partBDescZh: string;
  partBPromptCoreEn: string;
  outroTitleZh: string;
  outroDescZh: string;
  outroPromptCoreEn: string;
}

/**
 * Lyria 官方提示词「不抢人声铁律」(Voiceover-Safe Spectral Guardrail)
 * 核心声学准则：重低频与宽声场铺底（大提琴、低音脉冲、定音战鼓、温暖弦乐垫音），
 * 严禁人声吟唱与 1kHz-4kHz 尖锐中高频独奏乐器（高音小号、电吉他 solo、刺耳高音小提琴），把人声频段彻底让给中文旁白。
 */
export const LYRIA_VOICEOVER_SAFE_IRON_LAW_EN =
  'Pure instrumental background score for narrated documentary, strictly NO vocals, NO choir chanting, NO humming, NO lyrics. ' +
  'Follow the voiceover-safe spectral mixing rule: anchor energy in deep low-end foundation and wide stereo bed ' +
  '(deep cello, double bass, deep synth bass pulse, warm low-mid string pads), while strictly excluding sharp 1kHz-4kHz midrange/high-frequency solo instruments ' +
  '(NO high trumpet solo, NO electric guitar solo, NO piercing violin/flute lead) so Mandarin narration remains crystal clear.';

export const BGM_STRUCTURE_TEMPLATES: {
  id: BgmStructureTemplateId;
  label: string;
  shortLabel: string;
  descZh: string;
}[] = [
  {
    id: 'ai_adaptive',
    label: 'AI 智能自适应多段/穿插编排（按片长与章节张力自动规划）',
    shortLabel: 'AI 自适应多段穿插',
    descZh: '短片单曲一气呵成，中长片自动规划 3~4 首母题并支持主题回旋穿插与高潮战鼓接力',
  },
  {
    id: 'rondo_interleave',
    label: '电影级主题回旋穿插（M1 潜伏 → M2 推进 → M1 穿插重现 → M3 高潮 → M4 余韵）',
    shortLabel: '主题回旋穿插',
    descZh: '好莱坞经典 Leitmotif 母题重现手法：仅需 3~4 首母题即可穿插交织出 5~8 段跌宕起伏的章节配乐',
  },
  {
    id: 'three_act_arc',
    label: '三幕剧情绪递进（M1 悬疑铺垫 → M2 战鼓高潮 → M3 温暖尾奏）',
    shortLabel: '三段式起承转合',
    descZh: '前段悬疑铺陈、中后段宏大反击高潮、终章温柔收束余韵',
  },
  {
    id: 'dual_relay',
    label: '经典上下半场双曲接力（M1 铺垫 → M2 战鼓高潮）',
    shortLabel: '上下半场双曲',
    descZh: '在中场剧情转折幕以 2.0s 等功率交叉淡化切入高潮交响',
  },
  {
    id: 'single_through',
    label: '单母题全片贯通（1 首母题平滑覆盖全片，适合短视频）',
    shortLabel: '单母题贯通',
    descZh: '全片保持统一深沉氛围底色，超长时自动无缝交叉循环',
  },
];

export const BGM_ARCHETYPE_OPTIONS: {
  id: BgmProceduralArchetype;
  label: string;
  defaultBpm: number;
  badgeColor: string;
}[] = [
  {
    id: 'suspense_pulse',
    label: '暗流潜伏（大提琴+低音心跳脉冲）',
    defaultBpm: 76,
    badgeColor: 'blue',
  },
  {
    id: 'tense_pursuit',
    label: '紧迫推进（低弦断奏追击+帧鼓）',
    defaultBpm: 96,
    badgeColor: 'indigo',
  },
  {
    id: 'war_drum_climax',
    label: '雷霆决战（交响定音战鼓+圆号高潮）',
    defaultBpm: 108,
    badgeColor: 'amber',
  },
  {
    id: 'warm_resolution',
    label: '辽阔余韵（温暖大提琴+毛毡低音钢琴）',
    defaultBpm: 68,
    badgeColor: 'emerald',
  },
];

export const LYRIA_BGM_GENRE_PRESETS: LyriaBgmGenrePreset[] = [
  {
    id: 'micro_life_epic',
    label: '生命科学 / 微观战场史诗（默认推荐 · 适配细胞免疫大片）',
    shortLabel: '生命微观史诗',
    summaryZh: '潜伏脉冲(M1) → 前线紧迫阻击(M2) → M1情报潜行穿插 → 王牌战鼓总攻(M3) → 生命守望余韵(M4)',
    partATitleZh: '母题 M1 · 危机潜伏与暗流脉冲',
    partADescZh: '76 BPM · 低沉合成器心跳脉冲 + 大提琴悬疑低音 + 慢速暗调弦乐铺垫',
    partAPromptCoreEn:
      'Full-length 2m45s cinematic dark science documentary underscore, Motif 1 (Crisis & Stealth). ' +
      '76 BPM in D minor. Deep pulsing analog synth bass heartbeat, brooding solo low cello ostinato, ' +
      'slow-moving warm dark string pads, subtle distant muffled timpani swells, wide microscopic abyss atmosphere.',
    pursuitTitleZh: '母题 M2 · 前线激战与紧迫阻击',
    pursuitDescZh: '96 BPM · 低音提琴急促八分断奏 + 深沉帧鼓推进 + 紧绷暗涌中提琴群',
    pursuitPromptCoreEn:
      'Full-length 2m30s urgent microscopic battle documentary score, Motif 2 (Frontline Clash & Pursuit). ' +
      '96 BPM in D minor. Urgent rhythmic low cello and contrabass spiccato ostinato, deep taut cinematic frame drums, ' +
      'dark warm viola swells building relentless pressure without high-pitched solo leads.',
    partBTitleZh: '母题 M3 · 王牌觉醒与终极反击',
    partBDescZh: '108 BPM · 宏大交响定音战鼓 + 厚重低音圆号和声 + 宽声场史诗弦乐齐奏高潮',
    partBPromptCoreEn:
      'Full-length 2m45s epic cinematic orchestral counterattack score, Motif 3 (Awakening & Climax). ' +
      '108 BPM in D minor resolving heroically to D major. Thunderous orchestral war drums and resonant timpani rhythm, ' +
      'driving low cello and double bass spiccato, broad warm French horn harmony chords, majestic wide string ensemble swell.',
    outroTitleZh: '母题 M4 · 硝烟散尽与生命守望',
    outroDescZh: '68 BPM · 温暖大提琴抒情长音 + 低音区柔和毛毡钢琴 + 辽阔治愈弦乐余韵',
    outroPromptCoreEn:
      'Full-length 2m15s serene aftermath and lifelong guardian documentary coda, Motif 4 (Healing & Warm Resolution). ' +
      '68 BPM in D major. Warm expressive low-register cello sustain, gentle low-octave felt piano chords, ' +
      'lush peaceful wide string pad horizon fading into quiet awe.',
  },
  {
    id: 'cosmos_scifi',
    label: '宇宙深空 / 硬核前沿科技（深邃脉冲 → 星际推进 → 太古战鼓交响 → 星海余韵）',
    shortLabel: '深空前沿科技',
    summaryZh: '深空模拟低音脉冲 → 轨道加速律动 → 管风琴低频共鸣+太古战鼓高潮 → 星海静谧尾奏',
    partATitleZh: '母题 M1 · 未知深空与原理拆解',
    partADescZh: '74 BPM · 深邃模拟超低音脉冲 + 温暖复古合成器宽垫音 + 低音区毛毡钢琴',
    partAPromptCoreEn:
      'Full-length 2m45s cosmic exploration documentary underscore, Motif 1 (Mystery & Discovery). ' +
      '74 BPM. Deep sub-bass analog pulse, warm wide low synth pads, gentle low-register felt piano chords, spacious reverberant cello sustain.',
    pursuitTitleZh: '母题 M2 · 引力加速与精密推演',
    pursuitDescZh: '94 BPM · 低频模块化琶音脉冲 + 大提琴律动推进 + 深沉电子电影鼓点',
    pursuitPromptCoreEn:
      'Full-length 2m30s forward-driving sci-fi documentary underscore, Motif 2 (Orbital Acceleration). ' +
      '94 BPM. Warm muted low-register analog synth arpeggio pulse, steady rhythmic cello and bass foundation, deep soft electronic tom heartbeat.',
    partBTitleZh: '母题 M3 · 维度突破与人类征途',
    partBDescZh: '104 BPM · 低频管风琴踏板共鸣 + 宏大电影定音战鼓 + 辽阔温暖交响低弦群',
    partBPromptCoreEn:
      'Full-length 2m45s grand interstellar climax orchestral-electronic hybrid score, Motif 3 (Breakthrough & Wonder). ' +
      '104 BPM. Deep resonant low pipe organ pedal, majestic cinematic war drums and timpani, wide warm symphonic cello and viola waves.',
    outroTitleZh: '母题 M4 · 苍穹回望与永恒微光',
    outroDescZh: '66 BPM · 温暖宽广合成器弦乐垫音 + 悠远大提琴与低音钢琴余音',
    outroPromptCoreEn:
      'Full-length 2m15s contemplative cosmic horizon outro score, Motif 4 (Pale Blue Dot Reflection). ' +
      '66 BPM. Warm ambient low synth and cello harmony, soft felt piano low chords, serene infinite space atmosphere.',
  },
  {
    id: 'mystery_crime',
    label: '悬疑迷雾 / 深度奇案追踪（暗流心跳 → 线索追缉 → 真相爆发 → 宿命沉思）',
    shortLabel: '悬疑奇案追踪',
    summaryZh: '极简心跳超低音 → 紧迫低弦追缉 → 震撼定音鼓真相反转 → 深沉大提琴余思',
    partATitleZh: '母题 M1 · 迷雾重重与暗流心跳',
    partADescZh: '72 BPM · 极简心跳超低音脉冲 + 低音提琴闷音拨弦 + 阴郁大提琴长音',
    partAPromptCoreEn:
      'Full-length 2m45s investigative thriller documentary underscore, Motif 1 (Clues & Suspense). ' +
      '72 BPM in C minor. Minimalist dark sub-bass heartbeat pulse, muted double bass pizzicato, low shadowy cello and bass clarinet sustain.',
    pursuitTitleZh: '母题 M2 · 抽丝剥茧与紧迫追踪',
    pursuitDescZh: '95 BPM · 紧促低音弦乐断奏 + 暗调电子低频律动 + 悬念递进打击垫音',
    pursuitPromptCoreEn:
      'Full-length 2m30s tense investigative pursuit underscore, Motif 2 (Closing In). ' +
      '95 BPM in C minor. Taut low cello ostinato, driving muted synth bass pulse, subtle deep percussion tension.',
    partBTitleZh: '母题 M3 · 真相浮现与高能反转',
    partBDescZh: '106 BPM · 紧迫交响低音战鼓 + 大提琴齐奏推进 + 浑厚低音铜管收束',
    partBPromptCoreEn:
      'Full-length 2m45s dramatic revelation cinematic score, Motif 3 (Turning Point & Truth Revealed). ' +
      '106 BPM in C minor. Driving cinematic low percussion and orchestral war drums, urgent low-register cello ostinato, broad dark-warm brass foundation swells.',
    outroTitleZh: '母题 M4 · 尘埃落定与人性回响',
    outroDescZh: '66 BPM · 克制温暖大提琴独白低音 + 柔和低八度钢琴和弦收尾',
    outroPromptCoreEn:
      'Full-length 2m15s reflective documentary epilogue score, Motif 4 (Aftermath & Reflection). ' +
      '66 BPM. Somber yet warm low cello sustain, sparse low-register felt piano chords, quiet dignified closure.',
  },
  {
    id: 'history_dynasty',
    label: '千年历史 / 大国重器纪实（苍茫古韵 → 风云汇聚 → 山河战鼓 → 青史丰碑）',
    shortLabel: '千年历史重器',
    summaryZh: '古朴低鼓与大提琴铺陈 → 风云紧迫推进 → 雷霆交响战鼓决胜 → 庄重青史余韵',
    partATitleZh: '母题 M1 · 岁月沧桑与时代序幕',
    partADescZh: '70 BPM · 浑厚古朴低音大鼓余韵 + 大提琴与低音提琴庄重叙事长音',
    partAPromptCoreEn:
      'Full-length 2m45s historical civilization documentary underscore, Motif 1 (Ancient Roots & Gathering Storm). ' +
      '70 BPM. Solemn deep cello and contrabass ensemble, subtle distant resonant low frame drum, warm dignified modal string harmony.',
    pursuitTitleZh: '母题 M2 · 风云激荡与铁骑蓄势',
    pursuitDescZh: '92 BPM · 沉稳行军低鼓律动 + 低音弦乐厚重推进',
    pursuitPromptCoreEn:
      'Full-length 2m30s historical march buildup documentary score, Motif 2 (Rising Momentum). ' +
      '92 BPM. Steady deep low war-drum pulse, rhythmic cello and double bass march foundation, solemn determination.',
    partBTitleZh: '母题 M3 · 铁血破局与山河决胜',
    partBDescZh: '104 BPM · 恢宏交响战鼓齐鸣 + 宽广圆号低频和声 + 磅礴温暖弦乐洪流',
    partBPromptCoreEn:
      'Full-length 2m45s grand historical epic orchestral climax score, Motif 3 (Monumental Triumph). ' +
      '104 BPM. Mighty orchestral war drums and deep timpani cadence, noble low French horns and trombones in warm harmony, sweeping full cello and warm string section.',
    outroTitleZh: '母题 M4 · 青史长卷与盛世回响',
    outroDescZh: '68 BPM · 宽广温润大提琴群和声 + 悠远低频钟鼓余韵',
    outroPromptCoreEn:
      'Full-length 2m15s noble historical documentary finale score, Motif 4 (Timeless Legacy). ' +
      '68 BPM. Broad warm cello and viola chorale, gentle resonant low drum decay, peaceful enduring pride.',
  },
  {
    id: 'nature_healing',
    label: '地理人文 / 自然疗愈漫游（静谧微光 → 溪流漫步 → 山海辽阔 → 暮色归途）',
    shortLabel: '地理人文疗愈',
    summaryZh: '温暖大提琴+毛毡钢琴 → 轻快自然律动 → 辽阔交响弦乐盛放 → 静谧治愈暮色',
    partATitleZh: '母题 M1 · 晨雾微光与静谧倾诉',
    partADescZh: '68 BPM · 温暖木质大提琴呼吸长音 + 轻柔低八度毛毡钢琴分解和弦',
    partAPromptCoreEn:
      'Full-length 2m45s warm nature and human-story documentary underscore, Motif 1 (Quiet Dawn & Intimate Reflection). ' +
      '68 BPM in F major. Warm expressive low cello sustain, soft low-mid felt piano chords, airy wide ambient string pad bed.',
    pursuitTitleZh: '母题 M2 · 山野漫行与生机流淌',
    pursuitDescZh: '84 BPM · 柔和木质低音马林巴律动 + 温暖大提琴拨弦与弦乐呼吸',
    pursuitPromptCoreEn:
      'Full-length 2m30s gentle flowing travelogue documentary score, Motif 2 (Journey & Motion). ' +
      '84 BPM in F major. Soft warm low marimba pulse, gentle cello pizzicato and warm viola sustain, organic forward motion.',
    partBTitleZh: '母题 M3 · 辽阔山海与生命礼赞',
    partBDescZh: '94 BPM · 温暖宽广交响弦乐渐强 + 柔和深沉电影帧鼓脉动',
    partBPromptCoreEn:
      'Full-length 2m45s uplifting geographic documentary climax score, Motif 3 (Vast Horizon & Hopeful Bloom). ' +
      '94 BPM in F major. Lush warm wide string orchestra swell, rich cello counter-harmony, soft deep cinematic percussion heartbeat.',
    outroTitleZh: '母题 M4 · 暮色微风与温柔归处',
    outroDescZh: '64 BPM · 极简温暖低音毛毡钢琴 + 大提琴柔和余韵淡出',
    outroPromptCoreEn:
      'Full-length 2m15s serene sunset documentary lullaby coda, Motif 4 (Peaceful Dusk). ' +
      '64 BPM in F major. Intimate soft low-register felt piano and warm cello sustain fading gently.',
  },
  {
    id: 'business_insight',
    label: '商业财经 / 科技深度复盘（暗流博弈 → 战略提速 → 破局高潮 → 远见收束）',
    shortLabel: '商业科技复盘',
    summaryZh: '现代克制低音脉冲 → 商业博弈提速 → 混合交响战鼓破局高潮 → 沉稳远见尾奏',
    partATitleZh: '母题 M1 · 行业困局与逻辑剖析',
    partADescZh: '82 BPM · 现代深沉合成器贝斯脉冲 + 低音木琴柔和律动 + 克制弦乐底衬',
    partAPromptCoreEn:
      'Full-length 2m45s modern business and technology documentary underscore, Motif 1 (Strategic Analysis). ' +
      '82 BPM. Clean deep analog synth bass pulse, soft muted low marimba rhythm, warm restrained low-mid string pads.',
    pursuitTitleZh: '母题 M2 · 赛道竞速与关键博弈',
    pursuitDescZh: '98 BPM · 紧凑现代电子低频律动 + 大提琴断奏推进',
    pursuitPromptCoreEn:
      'Full-length 2m30s high-stakes business competition documentary score, Motif 2 (Market Momentum). ' +
      '98 BPM. Focused driving deep synth bass ostinato, crisp muted low cello rhythm, modern analytical urgency.',
    partBTitleZh: '母题 M3 · 破局增长与时代浪潮',
    partBDescZh: '110 BPM · 现代电影混合打击乐与低音定音鼓 + 宽厚模拟合成器与交响低弦齐奏',
    partBPromptCoreEn:
      'Full-length 2m45s inspiring tech innovation climax hybrid score, Motif 3 (Breakthrough & Momentum). ' +
      '110 BPM. Driving deep cinematic hybrid drums and timpani pulse, wide warm analog synth brass-pad foundation, rich rhythmic cello ensemble.',
    outroTitleZh: '母题 M4 · 长期主义与未来展望',
    outroDescZh: '72 BPM · 温暖舒展模拟弦乐垫音 + 沉稳大提琴与低音钢琴收束',
    outroPromptCoreEn:
      'Full-length 2m15s forward-looking executive documentary outro score, Motif 4 (Visionary Horizon). ' +
      '72 BPM. Warm expansive analog synth pad and low cello sustain, clean low felt piano resolution.',
  },
];

export const DEFAULT_LYRIA_BGM_RELAY_CONFIG: LyriaBgmRelayConfig = {
  genreId: 'micro_life_epic',
  handoffActIndex: 'auto',
  crossfadeSec: 2.0,
  customNotesEn: '',
};

const LYRIA_BGM_STORAGE_KEY = 'flow_studio_lyria_bgm_relay_v1';

export function loadStoredLyriaBgmConfig(): LyriaBgmRelayConfig {
  try {
    const raw = localStorage.getItem(LYRIA_BGM_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LYRIA_BGM_RELAY_CONFIG };
    const parsed = JSON.parse(raw) as Partial<LyriaBgmRelayConfig>;
    const validGenre = LYRIA_BGM_GENRE_PRESETS.some((g) => g.id === parsed.genreId)
      ? (parsed.genreId as LyriaBgmGenreId)
      : DEFAULT_LYRIA_BGM_RELAY_CONFIG.genreId;
    const handoffActIndex =
      parsed.handoffActIndex === 'auto'
        ? 'auto'
        : typeof parsed.handoffActIndex === 'number' &&
          Number.isInteger(parsed.handoffActIndex) &&
          parsed.handoffActIndex >= 2
        ? parsed.handoffActIndex
        : 'auto';
    const crossfadeSec =
      typeof parsed.crossfadeSec === 'number' && Number.isFinite(parsed.crossfadeSec)
        ? Math.max(0.5, Math.min(6, Number(parsed.crossfadeSec.toFixed(1))))
        : 2.0;
    const customNotesEn =
      typeof parsed.customNotesEn === 'string' ? parsed.customNotesEn.slice(0, 240) : '';
    return {
      genreId: validGenre,
      handoffActIndex,
      crossfadeSec,
      customNotesEn,
    };
  } catch {
    return { ...DEFAULT_LYRIA_BGM_RELAY_CONFIG };
  }
}

export function saveStoredLyriaBgmConfig(cfg: LyriaBgmRelayConfig): void {
  try {
    localStorage.setItem(LYRIA_BGM_STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore storage quota errors
  }
}

export function findLyriaBgmGenrePreset(id?: string): LyriaBgmGenrePreset {
  return LYRIA_BGM_GENRE_PRESETS.find((g) => g.id === id) || LYRIA_BGM_GENRE_PRESETS[0];
}

/**
 * 确保任意母题提示词 100% 注入「不抢人声铁律」（避免重复拼接）
 */
export function ensureVoiceoverSafeLyriaPrompt(
  corePromptEn: string,
  customNotesEn?: string
): string {
  const trimmed = corePromptEn.trim();
  const hasIronLaw =
    trimmed.includes('NO vocals') && trimmed.includes('NO high trumpet solo');
  const base = hasIronLaw ? trimmed : `${trimmed} ${LYRIA_VOICEOVER_SAFE_IRON_LAW_EN}`;
  const extra = customNotesEn?.trim()
    ? ` Additional director scoring notes: ${customNotesEn.trim()}.`
    : '';
  return `${base}${extra}`.trim();
}

/**
 * 根据题材关键词自动推断最匹配的配乐流派
 */
export function inferBgmGenreFromProject(project: FlowProject): LyriaBgmGenreId {
  const text = `${project.title} ${project.topic} ${project.synopsis}`.toLowerCase();
  if (/(宇宙|星际|黑洞|量子|芯片|ai|深空|火箭|天体|space|quantum)/i.test(text)) {
    return 'cosmos_scifi';
  }
  if (/(悬疑|奇案|迷雾|谜团|追踪|刑侦|真相|骗局|阴谋)/i.test(text)) {
    return 'mystery_crime';
  }
  if (/(历史|王朝|帝国|战争|古文明|青铜|秦|唐|宋|明|大国重器)/i.test(text)) {
    return 'history_dynasty';
  }
  if (/(自然|地理|旅行|人文|疗愈|森林|海洋|山川|漫步|美食)/i.test(text)) {
    return 'nature_healing';
  }
  if (/(商业|财经|经济|创业|品牌|财报|金融|市场|复盘)/i.test(text)) {
    return 'business_insight';
  }
  return 'micro_life_epic';
}

/**
 * 核心 AI 智能多母题与回旋穿插配乐编排器：
 * 根据视频总长、分幕结构与编排模板，动态规划 1~4 首独立音乐母题 (Motifs) 及 1~N 段可重复穿插的时间轴排期 (Cues)！
 */
export function buildProjectBgmPlan(
  project: FlowProject,
  options?: {
    genreId?: LyriaBgmGenreId;
    templateId?: BgmStructureTemplateId;
    defaultCrossfadeSec?: number;
    customNotesEn?: string;
  }
): ProjectBgmPlan {
  const genreId = options?.genreId || (project.bgmPlan?.genreId as LyriaBgmGenreId) || inferBgmGenreFromProject(project);
  const preset = findLyriaBgmGenrePreset(genreId);
  const requestedTemplate = options?.templateId || 'ai_adaptive';
  const xf = Math.max(0.8, Math.min(5.0, options?.defaultCrossfadeSec ?? 2.0));
  const customNotesEn = options?.customNotesEn ?? project.bgmPlan?.customNotesEn ?? '';

  const uniqueActs = Array.from(new Set(project.shots.map((s) => s.actIndex))).sort(
    (a, b) => a - b
  );
  const actCount = Math.max(1, uniqueActs.length);
  const firstAct = uniqueActs[0] || 1;
  const lastAct = uniqueActs[uniqueActs.length - 1] || 1;
  const totalSec =
    project.totalDurationSec ||
    project.shots.reduce((sum, s) => sum + (s.durationSec || 10), 0);

  const actTitleMap = new Map<number, string>();
  for (const shot of project.shots) {
    if (!actTitleMap.has(shot.actIndex) && shot.actTitle) {
      actTitleMap.set(shot.actIndex, shot.actTitle);
    }
  }
  const describeActRange = (aStart: number, aEnd: number): string => {
    const picked = uniqueActs
      .filter((a) => a >= aStart && a <= aEnd)
      .map((a) => actTitleMap.get(a) || `第 ${a} 幕`);
    return picked.join(' -> ');
  };

  // 决定最终生效的结构形态
  let effectiveTemplate: Exclude<BgmStructureTemplateId, 'ai_adaptive'>;
  if (requestedTemplate !== 'ai_adaptive') {
    effectiveTemplate = requestedTemplate;
  } else if (totalSec <= 75 || actCount <= 1) {
    effectiveTemplate = 'single_through';
  } else if (totalSec <= 135 || actCount === 2) {
    effectiveTemplate = 'dual_relay';
  } else if (actCount <= 4) {
    effectiveTemplate = 'three_act_arc';
  } else {
    effectiveTemplate = 'rondo_interleave';
  }

  // 1. 单母题全片贯通（适合短视频或 1 幕一镜到底）
  if (effectiveTemplate === 'single_through' || actCount <= 1) {
    const m1: BgmMotif = {
      id: 'M1',
      name: preset.partATitleZh,
      archetype: 'suspense_pulse',
      bpm: 78,
      moodZh: preset.partADescZh,
      lyriaPromptEn: ensureVoiceoverSafeLyriaPrompt(
        `${preset.partAPromptCoreEn} Scoring "${project.title}".`,
        customNotesEn
      ),
    };
    return {
      genreId,
      templateId: requestedTemplate,
      strategySummaryZh: `单母题一气呵成（1 首母题覆盖全片 ${Math.round(totalSec)}s）`,
      customNotesEn,
      motifs: [m1],
      cues: [
        {
          id: 'cue-1',
          motifId: 'M1',
          labelZh: '全片主基调贯通配乐',
          startActIndex: firstAct,
          endActIndex: lastAct,
          crossfadeSec: 0,
          gainOffsetDb: 0,
          sourceOffsetSec: 0,
        },
      ],
    };
  }

  // 2. 经典上下半场双曲接力
  if (effectiveTemplate === 'dual_relay' || actCount === 2) {
    const midIdx = Math.max(1, Math.floor(uniqueActs.length / 2));
    const handoffAct = uniqueActs[midIdx];
    const prevAct = uniqueActs[midIdx - 1];

    const m1: BgmMotif = {
      id: 'M1',
      name: preset.partATitleZh,
      archetype: 'suspense_pulse',
      bpm: 76,
      moodZh: preset.partADescZh,
      lyriaPromptEn: ensureVoiceoverSafeLyriaPrompt(
        `${preset.partAPromptCoreEn} Scoring opening acts (${describeActRange(firstAct, prevAct)}) of "${project.title}".`,
        customNotesEn
      ),
    };
    const m2: BgmMotif = {
      id: 'M2',
      name: preset.partBTitleZh.replace('M3', 'M2'),
      archetype: 'war_drum_climax',
      bpm: 108,
      moodZh: preset.partBDescZh,
      lyriaPromptEn: ensureVoiceoverSafeLyriaPrompt(
        `${preset.partBPromptCoreEn} Scoring climax acts (${describeActRange(handoffAct, lastAct)}) of "${project.title}".`,
        customNotesEn
      ),
    };

    return {
      genreId,
      templateId: requestedTemplate,
      strategySummaryZh: `上下半场双母题接力（第 ${handoffAct} 幕以 ${xf.toFixed(1)}s 交叉淡化切入高潮曲）`,
      customNotesEn,
      motifs: [m1, m2],
      cues: [
        {
          id: 'cue-1',
          motifId: 'M1',
          labelZh: '上半场 · 悬念危机铺垫',
          startActIndex: firstAct,
          endActIndex: prevAct,
          crossfadeSec: 0,
          gainOffsetDb: 0,
          sourceOffsetSec: 0,
        },
        {
          id: 'cue-2',
          motifId: 'M2',
          labelZh: '下半场 · 决战高潮推进',
          startActIndex: handoffAct,
          endActIndex: lastAct,
          crossfadeSec: xf,
          gainOffsetDb: 1.0,
          sourceOffsetSec: 0,
        },
      ],
    };
  }

  // 3. 三幕剧起承转合（3 首母题 -> 3 段递进）
  if (effectiveTemplate === 'three_act_arc' || actCount === 3) {
    const climaxStartPos = Math.max(1, Math.floor(uniqueActs.length * 0.45));
    const outroStartPos = Math.max(climaxStartPos + 1, uniqueActs.length - 1);
    const actAEnd = uniqueActs[climaxStartPos - 1];
    const actBStart = uniqueActs[climaxStartPos];
    const actBEnd = uniqueActs[outroStartPos - 1];
    const actCStart = uniqueActs[outroStartPos];

    const m1: BgmMotif = {
      id: 'M1',
      name: preset.partATitleZh,
      archetype: 'suspense_pulse',
      bpm: 76,
      moodZh: preset.partADescZh,
      lyriaPromptEn: ensureVoiceoverSafeLyriaPrompt(
        `${preset.partAPromptCoreEn} Scoring setup acts (${describeActRange(firstAct, actAEnd)}) of "${project.title}".`,
        customNotesEn
      ),
    };
    const m2: BgmMotif = {
      id: 'M2',
      name: preset.partBTitleZh.replace('M3', 'M2'),
      archetype: 'war_drum_climax',
      bpm: 108,
      moodZh: preset.partBDescZh,
      lyriaPromptEn: ensureVoiceoverSafeLyriaPrompt(
        `${preset.partBPromptCoreEn} Scoring turning-point & climax acts (${describeActRange(actBStart, actBEnd)}) of "${project.title}".`,
        customNotesEn
      ),
    };
    const m3: BgmMotif = {
      id: 'M3',
      name: preset.outroTitleZh.replace('M4', 'M3'),
      archetype: 'warm_resolution',
      bpm: 68,
      moodZh: preset.outroDescZh,
      lyriaPromptEn: ensureVoiceoverSafeLyriaPrompt(
        `${preset.outroPromptCoreEn} Scoring finale act (${describeActRange(actCStart, lastAct)}) of "${project.title}".`,
        customNotesEn
      ),
    };

    return {
      genreId,
      templateId: requestedTemplate,
      strategySummaryZh: `三幕剧递进配乐（3 首母题 · 铺垫 → 第 ${actBStart} 幕高潮 → 第 ${actCStart} 幕温暖尾奏）`,
      customNotesEn,
      motifs: [m1, m2, m3],
      cues: [
        {
          id: 'cue-1',
          motifId: 'M1',
          labelZh: '起承 · 悬念潜伏铺陈',
          startActIndex: firstAct,
          endActIndex: actAEnd,
          crossfadeSec: 0,
          gainOffsetDb: 0,
          sourceOffsetSec: 0,
        },
        {
          id: 'cue-2',
          motifId: 'M2',
          labelZh: '转折 · 交响战鼓高潮',
          startActIndex: actBStart,
          endActIndex: actBEnd,
          crossfadeSec: xf,
          gainOffsetDb: 1.5,
          sourceOffsetSec: 0,
        },
        {
          id: 'cue-3',
          motifId: 'M3',
          labelZh: '收束 · 温暖余韵尾奏',
          startActIndex: actCStart,
          endActIndex: lastAct,
          crossfadeSec: Number((xf + 0.5).toFixed(1)),
          gainOffsetDb: -1.0,
          sourceOffsetSec: 0,
        },
      ],
    };
  }

  // 4. 电影级多段主题回旋穿插（Rondo / Leitmotif Interleaving，适用于 4 幕及以上中长片！）
  // 仅用 4 首高辨识度母题（M1 潜伏、M2 阻击追击、M3 决战高潮、M4 温暖余韵），通过母题穿插重现编织出丰富多乐章层次！
  const motifs: BgmMotif[] = [
    {
      id: 'M1',
      name: preset.partATitleZh,
      archetype: 'suspense_pulse',
      bpm: 76,
      moodZh: preset.partADescZh,
      lyriaPromptEn: ensureVoiceoverSafeLyriaPrompt(
        `${preset.partAPromptCoreEn} Primary recurring suspense leitmotif for "${project.title}".`,
        customNotesEn
      ),
    },
    {
      id: 'M2',
      name: preset.pursuitTitleZh,
      archetype: 'tense_pursuit',
      bpm: 96,
      moodZh: preset.pursuitDescZh,
      lyriaPromptEn: ensureVoiceoverSafeLyriaPrompt(
        `${preset.pursuitPromptCoreEn} Urgent escalating pursuit motif for "${project.title}".`,
        customNotesEn
      ),
    },
    {
      id: 'M3',
      name: preset.partBTitleZh,
      archetype: 'war_drum_climax',
      bpm: 108,
      moodZh: preset.partBDescZh,
      lyriaPromptEn: ensureVoiceoverSafeLyriaPrompt(
        `${preset.partBPromptCoreEn} Main heroic counterattack war-drum climax theme for "${project.title}".`,
        customNotesEn
      ),
    },
    {
      id: 'M4',
      name: preset.outroTitleZh,
      archetype: 'warm_resolution',
      bpm: 68,
      moodZh: preset.outroDescZh,
      lyriaPromptEn: ensureVoiceoverSafeLyriaPrompt(
        `${preset.outroPromptCoreEn} Warm emotional epilogue resolution for "${project.title}".`,
        customNotesEn
      ),
    },
  ];

  const cues: BgmTimelineCue[] = [];
  if (actCount === 4) {
    // 4 幕回旋：Act 1 (M1) -> Act 2 (M2) -> Act 3 (M3 高潮) -> Act 4 (M1' 首尾呼应穿插重现)
    cues.push(
      {
        id: 'cue-1',
        motifId: 'M1',
        labelZh: '开篇 · 潜伏与危机降临',
        startActIndex: uniqueActs[0],
        endActIndex: uniqueActs[0],
        crossfadeSec: 0,
        gainOffsetDb: 0,
        sourceOffsetSec: 0,
      },
      {
        id: 'cue-2',
        motifId: 'M2',
        labelZh: '升级 · 紧迫交锋推进',
        startActIndex: uniqueActs[1],
        endActIndex: uniqueActs[1],
        crossfadeSec: xf,
        gainOffsetDb: 0.5,
        sourceOffsetSec: 0,
      },
      {
        id: 'cue-3',
        motifId: 'M3',
        labelZh: '高潮 · 决战总攻爆发',
        startActIndex: uniqueActs[2],
        endActIndex: uniqueActs[2],
        crossfadeSec: xf,
        gainOffsetDb: 1.5,
        sourceOffsetSec: 0,
      },
      {
        id: 'cue-4',
        motifId: 'M1',
        labelZh: '尾章 · 主母题回旋呼应 (M1穿插)',
        startActIndex: uniqueActs[3],
        endActIndex: uniqueActs[3],
        crossfadeSec: Number((xf + 0.5).toFixed(1)),
        gainOffsetDb: -1.2,
        sourceOffsetSec: 22,
      }
    );
  } else {
    // 5~N 幕经典好莱坞回旋穿插（如 6 幕免疫大片：Act1 M1 -> Act2 M2 -> Act3 M1穿插蓄势 -> Act4~N-1 M3战鼓高潮 -> ActN M4温暖余韵）
    // 若幕数 >= 8，高潮区间内还可穿插一段 M2 二次蓄力再推回 M3 终极高潮！
    const act1 = uniqueActs[0];
    const act2 = uniqueActs[1];
    const act3 = uniqueActs[2];
    const climaxStartIdx = 3;
    const finaleIdx = uniqueActs.length - 1;
    const climaxEndIdx = Math.max(climaxStartIdx, finaleIdx - 1);

    cues.push(
      {
        id: 'cue-1',
        motifId: 'M1',
        labelZh: '第一乐章 · 危机潜伏铺垫',
        startActIndex: act1,
        endActIndex: act1,
        crossfadeSec: 0,
        gainOffsetDb: 0,
        sourceOffsetSec: 0,
      },
      {
        id: 'cue-2',
        motifId: 'M2',
        labelZh: '第二乐章 · 前线紧迫阻击',
        startActIndex: act2,
        endActIndex: act2,
        crossfadeSec: xf,
        gainOffsetDb: 0.5,
        sourceOffsetSec: 0,
      },
      {
        id: 'cue-3',
        motifId: 'M1',
        labelZh: '第三乐章 · 暗流潜行蓄势 (M1回旋穿插)',
        startActIndex: act3,
        endActIndex: act3,
        crossfadeSec: xf,
        gainOffsetDb: -0.5,
        sourceOffsetSec: 20,
      }
    );

    if (climaxEndIdx - climaxStartIdx >= 2) {
      // 超长多幕大片（>=7 幕）：高潮上半程 M3 -> 中途穿插 M2 悬念再蓄力 -> 终极决战重返 M3！
      const midBreakIdx = climaxStartIdx + 1;
      cues.push(
        {
          id: 'cue-4',
          motifId: 'M3',
          labelZh: '第四乐章 · 王牌觉醒反击',
          startActIndex: uniqueActs[climaxStartIdx],
          endActIndex: uniqueActs[climaxStartIdx],
          crossfadeSec: xf,
          gainOffsetDb: 1.2,
          sourceOffsetSec: 0,
        },
        {
          id: 'cue-5',
          motifId: 'M2',
          labelZh: '第五乐章 · 决战前夜博弈 (M2穿插重现)',
          startActIndex: uniqueActs[midBreakIdx],
          endActIndex: uniqueActs[midBreakIdx],
          crossfadeSec: xf,
          gainOffsetDb: 0.5,
          sourceOffsetSec: 18,
        },
        {
          id: 'cue-6',
          motifId: 'M3',
          labelZh: '第六乐章 · 终极战鼓总攻 (M3高潮重返)',
          startActIndex: uniqueActs[midBreakIdx + 1],
          endActIndex: uniqueActs[climaxEndIdx],
          crossfadeSec: xf,
          gainOffsetDb: 1.8,
          sourceOffsetSec: 24,
        }
      );
    } else {
      cues.push({
        id: 'cue-4',
        motifId: 'M3',
        labelZh: '第四乐章 · 王牌军团战鼓总攻',
        startActIndex: uniqueActs[climaxStartIdx],
        endActIndex: uniqueActs[climaxEndIdx],
        crossfadeSec: xf,
        gainOffsetDb: 1.5,
        sourceOffsetSec: 0,
      });
    }

    if (finaleIdx > climaxStartIdx) {
      cues.push({
        id: `cue-${cues.length + 1}`,
        motifId: 'M4',
        labelZh: '终章尾奏 · 硝烟散尽与温暖余韵',
        startActIndex: uniqueActs[finaleIdx],
        endActIndex: uniqueActs[finaleIdx],
        crossfadeSec: Number((xf + 0.5).toFixed(1)),
        gainOffsetDb: -1.0,
        sourceOffsetSec: 0,
      });
    }
  }

  const usedMotifIds = new Set(cues.map((c) => c.motifId));
  const activeMotifs = motifs.filter((m) => usedMotifIds.has(m.id));
  const interleaveCount = cues.length - new Set(cues.map((c) => c.motifId)).size;

  return {
    genreId,
    templateId: requestedTemplate,
    strategySummaryZh: `${activeMotifs.length} 首独立母题编织 ${cues.length} 段章节配乐${
      interleaveCount > 0 ? `（含 ${interleaveCount} 处母题回旋穿插）` : ''
    }`,
    customNotesEn,
    motifs: activeMotifs,
    cues,
  };
}

/**
 * 获取工程当前有效的 ProjectBgmPlan（若工程尚未显式携带 bgmPlan，则自动按时长与分幕智能生成）
 */
export function getEffectiveProjectBgmPlan(
  project: FlowProject,
  fallbackRelayConfig?: LyriaBgmRelayConfig
): ProjectBgmPlan {
  if (
    project.bgmPlan &&
    Array.isArray(project.bgmPlan.motifs) &&
    project.bgmPlan.motifs.length > 0 &&
    Array.isArray(project.bgmPlan.cues) &&
    project.bgmPlan.cues.length > 0
  ) {
    return project.bgmPlan;
  }
  return buildProjectBgmPlan(project, {
    genreId: fallbackRelayConfig?.genreId,
    templateId: 'ai_adaptive',
    defaultCrossfadeSec: fallbackRelayConfig?.crossfadeSec ?? 2.0,
    customNotesEn: fallbackRelayConfig?.customNotesEn ?? '',
  });
}

export interface ResolvedBgmTimelineSegment {
  cue: BgmTimelineCue;
  motif: BgmMotif;
  segmentIndex: number;
  startSec: number;
  endSec: number;
  durationSec: number;
  /** 是否为前序已出现母题的回旋穿插重现 */
  isReprise: boolean;
  /** 段落涉及的章节标题摘要 */
  actRangeLabel: string;
}

/**
 * 将基于「幕序号」的弹性配乐排期表精确解析为连续无空隙的秒级时间轴切片 [startSec, endSec]
 */
export function resolveBgmTimelineSegments(
  project: FlowProject,
  alignmentPlans: ShotAlignmentPlan[],
  bgmPlan: ProjectBgmPlan
): ResolvedBgmTimelineSegment[] {
  const totalSec =
    alignmentPlans.length > 0
      ? Math.max(1, alignmentPlans[alignmentPlans.length - 1].timelineEndSec)
      : Math.max(1, project.totalDurationSec || 10);

  const fallbackMotif: BgmMotif = bgmPlan.motifs[0] || {
    id: 'M1',
    name: '主母题 M1',
    archetype: 'suspense_pulse',
    bpm: 76,
    moodZh: '低沉大提琴与低音脉冲铺垫',
    lyriaPromptEn: LYRIA_VOICEOVER_SAFE_IRON_LAW_EN,
  };

  if (bgmPlan.cues.length === 0) {
    return [
      {
        cue: {
          id: 'cue-1',
          motifId: fallbackMotif.id,
          labelZh: '全片贯通配乐',
          startActIndex: 1,
          endActIndex: 1,
          crossfadeSec: 0,
          gainOffsetDb: 0,
          sourceOffsetSec: 0,
        },
        motif: fallbackMotif,
        segmentIndex: 0,
        startSec: 0,
        endSec: totalSec,
        durationSec: totalSec,
        isReprise: false,
        actRangeLabel: '全片',
      },
    ];
  }

  // 计算每一幕在时间轴上的精确起止秒数
  const uniqueActs = Array.from(new Set(project.shots.map((s) => s.actIndex))).sort(
    (a, b) => a - b
  );
  const actBounds = new Map<number, { startSec: number; endSec: number; title: string }>();
  uniqueActs.forEach((actNum, idx) => {
    const firstShotIdx = project.shots.findIndex((s) => s.actIndex === actNum);
    let lastShotIdx = -1;
    for (let k = project.shots.length - 1; k >= 0; k--) {
      if (project.shots[k].actIndex === actNum) {
        lastShotIdx = k;
        break;
      }
    }
    const startSec =
      firstShotIdx >= 0 && alignmentPlans[firstShotIdx]
        ? alignmentPlans[firstShotIdx].timelineStartSec
        : (idx / Math.max(1, uniqueActs.length)) * totalSec;
    const endSec =
      lastShotIdx >= 0 && alignmentPlans[lastShotIdx]
        ? alignmentPlans[lastShotIdx].timelineEndSec
        : ((idx + 1) / Math.max(1, uniqueActs.length)) * totalSec;
    const title =
      (firstShotIdx >= 0 ? project.shots[firstShotIdx]?.actTitle : '') || `第 ${actNum} 幕`;
    actBounds.set(actNum, { startSec, endSec, title });
  });

  const motifMap = new Map<string, BgmMotif>(bgmPlan.motifs.map((m) => [m.id, m]));
  const seenMotifIds = new Set<string>();
  const resolved: ResolvedBgmTimelineSegment[] = [];

  let cursorSec = 0;
  for (let i = 0; i < bgmPlan.cues.length; i++) {
    const cue = bgmPlan.cues[i];
    const motif = motifMap.get(cue.motifId) || fallbackMotif;
    const isReprise = seenMotifIds.has(motif.id);
    seenMotifIds.add(motif.id);

    const isFirst = i === 0;
    const isLast = i === bgmPlan.cues.length - 1;

    const endBound = actBounds.get(cue.endActIndex);
    const startSec = isFirst ? 0 : cursorSec;
    let rawEndSec = isLast
      ? totalSec
      : endBound
      ? endBound.endSec
      : startSec + (totalSec - startSec) / (bgmPlan.cues.length - i);

    // 保证每段至少有 1.0 秒有效长度且单调递增直达片尾
    const minRemainingForLater = (bgmPlan.cues.length - 1 - i) * 1.0;
    rawEndSec = Math.max(
      startSec + 0.8,
      Math.min(totalSec - minRemainingForLater, rawEndSec)
    );
    if (isLast) rawEndSec = totalSec;

    const actRangeLabel =
      cue.startActIndex === cue.endActIndex
        ? `第 ${cue.startActIndex} 幕`
        : `第 ${cue.startActIndex}~${cue.endActIndex} 幕`;

    resolved.push({
      cue,
      motif,
      segmentIndex: i,
      startSec: Number(startSec.toFixed(3)),
      endSec: Number(rawEndSec.toFixed(3)),
      durationSec: Number(Math.max(0.5, rawEndSec - startSec).toFixed(3)),
      isReprise,
      actRangeLabel,
    });
    cursorSec = rawEndSec;
  }

  return resolved;
}

export interface BgmCuePreviewWindow {
  offsetSec: number;
  durationSec: number;
}

/**
 * 计算在素材仓点击「听开篇 / 听交接」时最佳的纯配乐试听时间窗：
 * - 首段 (#1)：从 0.0s 起播，试听前 14 秒；
 * - 交接段 (#2..#N)：自动回退到交叉淡化窗口左缘前 2.0 秒起播，让用户完整听清「前曲 → 等功率余弦交叉淡化 → 新曲/穿插乐句」的真实过渡效果。
 */
export function resolveBgmCuePreviewWindow(
  segment: {
    segmentIndex: number;
    startSec: number;
    cue: Pick<BgmTimelineCue, 'crossfadeSec'>;
  },
  totalDurationSec: number,
  maxPreviewSpanSec = 14
): BgmCuePreviewWindow {
  const safeTotal = Math.max(1, totalDurationSec);
  const clampedSpan = Math.max(3, maxPreviewSpanSec);

  if (segment.segmentIndex <= 0) {
    return {
      offsetSec: 0,
      durationSec: Number(Math.min(safeTotal, clampedSpan).toFixed(2)),
    };
  }

  const halfXf = Math.max(0.25, (segment.cue.crossfadeSec || 2.0) * 0.5);
  const leadInSec = halfXf + 2.0;
  const offsetSec = Math.max(0, Math.min(safeTotal - 1, segment.startSec - leadInSec));
  const durationSec = Math.max(1, Math.min(clampedSpan, safeTotal - offsetSec));

  return {
    offsetSec: Number(offsetSec.toFixed(2)),
    durationSec: Number(durationSec.toFixed(2)),
  };
}

/**
 * 当用户导入全新 AI 制片蓝图（含新设计的 bgmPlan.motifs）时，找出哪些已挂载的母题音频需要清理重生成：
 * - 若新蓝图中已不存在某个旧 motifId，清理该槽位；
 * - 若该槽位是由 API 自动生成的曲目（文件名以 Lyria 开头）且新蓝图的 lyriaPromptEn 已变化，清理旧音频以便全自动流水线按新提示词重新生成；
 * - 若提示词未变，或用户在同一工程内手动拖入了自定义外部 MP3，则安全保留。
 */
export function findStaleAutoGeneratedMotifIds(
  prevPlan: ProjectBgmPlan | undefined,
  nextPlan: ProjectBgmPlan,
  existingFiles: Record<string, { fileName: string } | undefined>,
  isDifferentProject = false
): string[] {
  const nextPromptById = new Map<string, string>(
    nextPlan.motifs.map((m) => [m.id, m.lyriaPromptEn.trim()])
  );
  const prevPromptById = new Map<string, string>(
    (prevPlan?.motifs || []).map((m) => [m.id, m.lyriaPromptEn.trim()])
  );

  const staleIds: string[] = [];
  for (const [motifId, item] of Object.entries(existingFiles)) {
    if (!item) continue;
    const nextPrompt = nextPromptById.get(motifId);
    if (!nextPrompt) {
      staleIds.push(motifId);
      continue;
    }
    const prevPrompt = prevPromptById.get(motifId) || '';
    const isAutoLyriaFile = /^Lyria/i.test(item.fileName);
    if (isAutoLyriaFile && nextPrompt !== prevPrompt) {
      staleIds.push(motifId);
    } else if (isDifferentProject && nextPrompt !== prevPrompt) {
      staleIds.push(motifId);
    }
  }
  return staleIds;
}

// ============================================================================
// 向后兼容接口：保留原有的双曲接力转折点与提示词编译器供既有调用与单元测试无缝运行
// ============================================================================

export interface ResolvedBgmHandoffPoint {
  resolvedActIndex: number;
  handoffTimeSec: number;
  handoffActTitle: string;
  partAActTitles: string[];
  partBActTitles: string[];
}

export function resolveBgmHandoffPoint(
  project: FlowProject,
  alignmentPlans: ShotAlignmentPlan[],
  handoffActIndex: 'auto' | number
): ResolvedBgmHandoffPoint {
  const uniqueActs = Array.from(new Set(project.shots.map((s) => s.actIndex))).sort(
    (a, b) => a - b
  );
  const totalTimelineSec =
    alignmentPlans.length > 0
      ? Math.max(2, alignmentPlans[alignmentPlans.length - 1].timelineEndSec)
      : Math.max(2, project.totalDurationSec);

  if (uniqueActs.length <= 1) {
    const singleTitle = project.shots[0]?.actTitle || project.title;
    return {
      resolvedActIndex: uniqueActs[0] || 1,
      handoffTimeSec: Number((totalTimelineSec * 0.5).toFixed(2)),
      handoffActTitle: `${singleTitle}（中场 50% 转折点）`,
      partAActTitles: [singleTitle],
      partBActTitles: [singleTitle],
    };
  }

  let targetAct: number;
  if (
    typeof handoffActIndex === 'number' &&
    uniqueActs.includes(handoffActIndex) &&
    handoffActIndex !== uniqueActs[0]
  ) {
    targetAct = handoffActIndex;
  } else {
    const idealTime = totalTimelineSec * 0.5;
    let bestAct = uniqueActs[Math.floor(uniqueActs.length / 2)];
    let bestDist = Infinity;
    for (let k = 1; k < uniqueActs.length; k++) {
      const actNum = uniqueActs[k];
      const firstShotIdx = project.shots.findIndex((s) => s.actIndex === actNum);
      const actStartSec =
        firstShotIdx >= 0 && alignmentPlans[firstShotIdx]
          ? alignmentPlans[firstShotIdx].timelineStartSec
          : (k / uniqueActs.length) * totalTimelineSec;
      const dist = Math.abs(actStartSec - idealTime);
      if (dist < bestDist) {
        bestDist = dist;
        bestAct = actNum;
      }
    }
    targetAct = bestAct;
  }

  const firstTargetShotIdx = project.shots.findIndex((s) => s.actIndex === targetAct);
  const handoffTimeSec =
    firstTargetShotIdx >= 0 && alignmentPlans[firstTargetShotIdx]
      ? alignmentPlans[firstTargetShotIdx].timelineStartSec
      : Number((totalTimelineSec * 0.5).toFixed(2));
  const handoffActTitle =
    (firstTargetShotIdx >= 0 ? project.shots[firstTargetShotIdx]?.actTitle : '') ||
    `第 ${targetAct} 幕`;

  const actTitleMap = new Map<number, string>();
  for (const shot of project.shots) {
    if (!actTitleMap.has(shot.actIndex) && shot.actTitle) {
      actTitleMap.set(shot.actIndex, shot.actTitle);
    }
  }

  const partAActTitles = uniqueActs
    .filter((a) => a < targetAct)
    .map((a) => actTitleMap.get(a) || `第 ${a} 幕`);
  const partBActTitles = uniqueActs
    .filter((a) => a >= targetAct)
    .map((a) => actTitleMap.get(a) || `第 ${a} 幕`);

  return {
    resolvedActIndex: targetAct,
    handoffTimeSec: Number(handoffTimeSec.toFixed(2)),
    handoffActTitle,
    partAActTitles,
    partBActTitles,
  };
}

export interface CompiledDualLyriaPrompts {
  partAPromptEn: string;
  partBPromptEn: string;
  partADurationTargetSec: number;
  partBDurationTargetSec: number;
  handoff: ResolvedBgmHandoffPoint;
}

export function compileDualLyriaBgmPrompts(
  project: FlowProject,
  alignmentPlans: ShotAlignmentPlan[],
  config: LyriaBgmRelayConfig
): CompiledDualLyriaPrompts {
  const preset = findLyriaBgmGenrePreset(config.genreId);
  const handoff = resolveBgmHandoffPoint(project, alignmentPlans, config.handoffActIndex);
  const totalSec =
    alignmentPlans.length > 0
      ? Math.max(10, alignmentPlans[alignmentPlans.length - 1].timelineEndSec)
      : Math.max(10, project.totalDurationSec);

  const partADurationTargetSec = Math.max(
    30,
    Math.round(handoff.handoffTimeSec + config.crossfadeSec)
  );
  const partBDurationTargetSec = Math.max(
    30,
    Math.round(totalSec - handoff.handoffTimeSec + config.crossfadeSec)
  );

  const partAContext =
    handoff.partAActTitles.length > 0
      ? ` Scoring the opening narrative acts (${handoff.partAActTitles.join(' -> ')}) of "${project.title}".`
      : '';
  const partBContext =
    handoff.partBActTitles.length > 0
      ? ` Scoring the turning-point & climax acts (${handoff.partBActTitles.join(' -> ')}) of "${project.title}".`
      : '';

  const partAPromptEn = ensureVoiceoverSafeLyriaPrompt(
    `${preset.partAPromptCoreEn}${partAContext}`,
    config.customNotesEn
  );
  const partBPromptEn = ensureVoiceoverSafeLyriaPrompt(
    `${preset.partBPromptCoreEn}${partBContext}`,
    config.customNotesEn
  );

  return {
    partAPromptEn,
    partBPromptEn,
    partADurationTargetSec,
    partBDurationTargetSec,
    handoff,
  };
}
