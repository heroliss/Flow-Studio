/**
 * Flow Studio · 全场景 AI 视频制片与自动合成工作台
 * 核心数据模型定义
 */

export type WorkspaceTab = 'ideation' | 'feeder' | 'mediabin' | 'synthesizer';

// 1. 视觉画风库
export interface VisualStylePreset {
  id: string;
  name: string;
  category: string;
  description: string;
  promptPrefix: string;
  promptSuffix: string;
  negativePrompt: string;
  lightingAndCamera: string;
  paletteTheme: 'medical' | 'cosmos' | 'history' | 'ocean' | 'mechanical' | 'coaching' | 'animation' | 'cyber' | 'commercial' | 'ink' | 'custom';
  isCustom?: boolean;
}

// 2. 画幅与平台规范库
export interface SafeZoneSpec {
  topPercent: number;
  bottomPercent: number;
  leftPercent: number;
  rightPercent: number;
  platformHint: string;
}

export interface AspectRatioPreset {
  id: string;
  name: string;
  ratioLabel: string;
  width: number;
  height: number;
  platformDesc: string;
  safeZone: SafeZoneSpec;
  isCustom?: boolean;
}

// 3. 叙事文风与节奏库
export interface NarrativeStylePreset {
  id: string;
  name: string;
  description: string;
  toneInstruction: string;
  hookStrategy: string;
  charsPerMinute: number; // 每分钟语速字数比
  defaultDurationSec: number; // 默认目标总时长（秒）
  isCustom?: boolean;
}

// 4. Google Flow 镜头编排策略库
export type FlowStrategyMode =
  | 'hybrid_variable_extend' // ⑥ 四档变速混排模式（短中镜 8s 独立快剪 + 15s~25s 超长镜头自动 Extend 视频接续）
  | 'act_continuous'         // ① 按幕连贯长镜头（每幕 = 15s 首镜新建 + N×10s Omni Extend）
  | 'single_take_extend'     // ② 一镜到底全程接续（1×15s + N×10s Extend）
  | 'independent_fast'       // ③ 独立分镜快剪模式（自由设定单镜秒数）
  | 'manual_override';       // ④ 单镜级别手动改写模式

export interface FlowStrategyPreset {
  id: string;
  name: string;
  mode: FlowStrategyMode;
  description: string;
  targetActDurationSec: number; // 按幕划分时的单幕建议时长（如 25s / 35s）
  independentShotSec: number;   // 独立分镜模式下的单镜时长（如 5s ~ 15s）
  firstShotMaxSec: number;      // Google Flow 首镜上限（默认 15s）
  extendShotMaxSec: number;     // Google Flow Omni Extend 单次上限（默认 10s）
  isCustom?: boolean;
}

// 5. 标题与字幕视觉行为库
export type TitleDisplayMode =
  | 'timed_popout'        // ① 限时弹出防遮挡模式（每幕开头弹出 N 秒后淡出消失）
  | 'minimal_corner_bar'  // ② 顶部/角落极简常驻栏目条
  | 'intro_cover_only'    // ③ 仅片头封面大标题模式
  | 'clean_none';         // ④ 纯净无标题模式

export type TitleSkinId =
  | 'doc_black_gold'      // 央视/BBC 曜石黑金双层眉标
  | 'cinema_serif_gold'   // 院线人文宋刻悬浮眉标
  | 'editorial_magazine'  // 现代深度杂志毛玻璃卡
  | 'modern_white_shadow' // IMAX 纯净无框光学柔影
  | 'tech_cyan_glow'      // 显微科技 HUD 冷光角标
  | 'viral_contrast'      // 短视频高对比立体撞色
  | 'clean_course_card';  // 温润课程清爽圆角角标

export type SubtitleFontFamilyId =
  | 'sans_modern'   // 现代人文黑体 (Noto Sans SC / Plus Jakarta Sans)
  | 'serif_cinema'  // 院线纪实宋体 (Noto Serif SC / Source Han Serif SC)
  | 'rounded_clean' // 温润亲和圆黑 (YouYuan / Microsoft YaHei UI / PingFang SC)
  | 'tech_mono';    // 精密科技数字等宽混排 (JetBrains Mono + Noto Sans SC)

export type SubtitleBackdropStyleId =
  | 'glass_pill'     // 磨砂圆角胶囊（微渐变曜石底衬 + 1px 顶部柔光细边）
  | 'cinema_shadow'  // 无底框电影悬浮柔影（双层光学柔影 + 清晰微描边）
  | 'lower_vignette' // 底部电影羽化渐晕柔光带（零矩形硬边）
  | 'editorial_tag'; // 现代高对比杂志签条（左侧强调色竖条）

export interface TitleSubtitlePreset {
  id: string;
  name: string;
  description: string;
  titleMode: TitleDisplayMode;
  titleDurationSec: number;      // 限时弹出秒数（默认 3.5 秒可调）
  titleFadeOutSec: number;       // 淡出过渡秒数（默认 0.6 秒）
  titleSkin: TitleSkinId;
  titleScale: number;            // 标题字号缩放 (0.65 ~ 1.5)
  titleTopOffsetPercent: number; // 标题距顶部高度百分比 (6% ~ 38%)
  titleHorizontalPercent?: number; // 标题水平位置百分比 (18% ~ 82%, 默认 50% 居中)
  subtitleEnabled: boolean;
  smartPunctuationSplit: boolean;// 自动按标点智能断短句
  maxCharsPerSubtitleLine: number;
  subtitleFontSizePx: number;    // 基准字号（按 1080p 短边自动等比缩放）
  subtitleStrokeWidthPx: number;
  subtitleBgOpacity: number;     // 底衬不透明度 (0 ~ 0.88)
  subtitleBottomPercent: number; // 纵向位置（距底部百分比 5% ~ 45%）
  subtitleHorizontalPercent?: number; // 水平位置（20% ~ 80%, 默认 50% 居中）
  subtitleLetterSpacingPx?: number;   // 字间距像素 (0 ~ 6, 默认 1)
  fontFamily?: SubtitleFontFamilyId;  // 字体美学气质
  subtitleBackdropStyle?: SubtitleBackdropStyleId; // 底衬质感风格
  subtitleHighlightKeywords?: boolean;// 自动提亮数字、量词单位与引号重点词
  subtitleTextColor: string;
  subtitleAccentColor: string;
  isCustom?: boolean;
}

// 6. 混音与声学场景库
export type AcousticMode =
  | 'triple_full_100'     // 三轨 100% 原生满幅混音（配音100% + BGM 100% + Flow原生音效100% · 无压音）
  | 'epic_ducking'        // 史诗大片饱满配乐（-6dB 侧链闪避）
  | 'pure_voice'          // 纯净人声讲解模式
  | 'crescendo_climax'    // 情绪高潮渐强模式
  | 'ambient_whitenoise'; // 白噪音沉浸模式

export interface AudioMixPreset {
  id: string;
  name: string;
  mode: AcousticMode;
  description: string;
  voiceGainDb: number;       // 人声增益 (-12 ~ +6 dB)
  bgmBaseGainDb: number;     // 配乐基准音量 (-36 ~ 0 dB)
  duckingEnabled: boolean;   // 是否启用侧链闪避
  duckingDepthDb: number;    // 人声出现时压低深度 (0 ~ 24 dB，例如 6 表示压低 6dB)
  attackMs: number;          // 闪避下潜时间 (ms)
  releaseMs: number;         // 闪避恢复速度 (ms)
  crescendoBoostDb: number;  // 尾幕渐强提升量 (dB)
  nativeVideoSfxVolumePercent?: number; // Flow 原片自带音效音量百分比 (0 ~ 150, 默认 100)
  isCustom?: boolean;
}

// 特殊制片要求（Director Guardrails）规则引擎
export interface DirectorGuardrail {
  id: string;
  label: string;
  summary: string;
  promptDirective: string;
  enabled: boolean;
  // 可选联动合成器行为
  linkedBehavior?: {
    enforceTimedTitlePopout?: boolean;
    enforceIngredientsCount?: number;
    enforceStableCamera?: boolean;
    enforceCleanFrameNoText?: boolean;
  };
  paramValue?: number;
  paramLabel?: string;
  paramUnit?: string;
  isCustom?: boolean;
}

// Google Flow 制片工程 JSON 结构
export type FlowActionType = 'NEW_15S' | 'EXTEND_10S' | 'INDEPENDENT';

// v7.0 专业纪录片景别、四档变速节奏档位与选择性转场语法
export type ShotScaleType = 'EWS' | 'WS' | 'MS' | 'MCU' | 'CU' | 'ECU';

export type ShotRhythmGear =
  | 'rapid_impact'    // 疾速冲击短镜 (3.5s ~ 5.5s)：危急爆发、微观瞬态反应，直切硬剪
  | 'narrative_drive' // 叙事推进中镜 (6.5s ~ 9.8s)：因果链条展开、生理信号传导
  | 'deep_long_take'  // 沉浸纪实长镜 (10.8s ~ 14.2s)：复杂细胞形变、三维纤维织网、血管吻合长镜头
  | 'breathing_swell';// 章节留白呼吸镜 (10.0s ~ 14.8s)：句尾预留 2.2s~2.8s 交响乐与环境声效留白气口

export type ShotTransitionType =
  | 'cut'      // 0 帧利落直切 + 35ms 音频防爆音微淡化（危机快剪、动作顺接、景别跳切首选）
  | 'dissolve' // 9 帧 (0.375s@24fps) 零闪回满幅 Alpha 光学叠化（延时聚合、空间平滑漫游）
  | 'dip_dark';// 跨乐章呼吸黑场淡出/淡入（同步交响乐章转折）

export interface FlowIngredient {
  id: string;
  name: string;
  role: string; // 如 "核心细胞主体" / "教练服装与实景空间" / "行星与卫星材质基准"
  imagePromptEn: string;
  notesZh: string;
  copied?: boolean;
}

export interface FlowShot {
  id: string;
  actIndex: number;       // 所属幕序号 (1-based)
  shotIndexInAct: number; // 幕内镜号 (1-based)
  globalIndex: number;    // 全片总镜号 (1-based)
  flowAction: FlowActionType;
  durationSec: number;    // 首镜 ≤ 15s，Extend ≤ 10s
  actTitle: string;       // 章节标题（通常在每幕第 1 镜触发显示）
  visualSummaryZh: string;// 中文画面动作说明（具象映射校验）
  flowPromptEn: string;   // 投喂给 Google Flow 的英文提示词
  narrationZh: string;    // 对应时间段的中文解说旁白词
  ingredientRefs: string[]; // 引用的 Ingredient ID 列表
  cameraMovement: string;
  shotScale?: ShotScaleType;          // v7.0 镜头景别 (EWS/WS/MS/MCU/CU/ECU)
  rhythmGear?: ShotRhythmGear;        // v7.0 四档变速剪辑档位
  transitionToNext?: ShotTransitionType; // v7.0 到下一镜的转场方式 ('cut' | 'dissolve' | 'dip_dark')
  fedCompleted?: boolean; // 在投喂台中是否已复制投喂完成
}

// 多母题曲库 + 多段自由穿插/回旋 BGM 配乐规划模型
export type BgmProceduralArchetype =
  | 'suspense_pulse'   // 暗流潜伏 · 低沉大提琴与模拟低音心跳脉冲 (~75 BPM)
  | 'tense_pursuit'    // 紧迫推进 · 低弦八分断奏追击与低音帧鼓 (~94 BPM)
  | 'war_drum_climax'  // 雷霆决战 · 宏大交响定音战鼓与圆号宽弦高潮 (~108 BPM)
  | 'warm_resolution'; // 辽阔余韵 · 温暖大提琴长音与柔和低音毛毡钢琴尾奏 (~68 BPM)

export type BgmStructureTemplateId =
  | 'ai_adaptive'      // AI 按片长与章节情绪自适应编排（含智能主题回旋穿插）
  | 'single_through'   // 单母题一气呵成（适合 ≤75s 短视频）
  | 'dual_relay'       // 经典上下半场双曲接力（M1 铺垫 → M2 高潮）
  | 'three_act_arc'    // 三幕剧递进（M1 悬疑铺垫 → M2 决战高潮 → M3 温暖余韵）
  | 'rondo_interleave';// 多段主题回旋穿插（M1 → M2 → M1' 穿插重现 → M3 高潮 → M4/M1' 首尾呼应）

export interface BgmMotif {
  id: string; // 如 "M1", "M2", "M3", "M4"
  name: string;
  archetype: BgmProceduralArchetype;
  bpm: number;
  moodZh: string;
  lyriaPromptEn: string;
}

export interface BgmTimelineCue {
  id: string;
  motifId: string; // 引用 BgmMotif.id，支持多段重复引用同一母题实现回旋穿插
  labelZh: string;
  startActIndex: number; // 1-based 起始幕
  endActIndex: number;   // 1-based 结束幕（含）
  crossfadeSec: number;  // 与上一段交接处的等功率余弦交叉淡化秒数（首段为 0）
  gainOffsetDb: number;  // 段落动态音量微调 (-6 ~ +4 dB)
  sourceOffsetSec: number; // 母题重现时的切入偏移秒数（避开重复前奏，切入新乐句）
}

export interface ProjectBgmPlan {
  genreId?: string;
  templateId?: BgmStructureTemplateId;
  strategySummaryZh: string;
  customNotesEn?: string;
  motifs: BgmMotif[];
  cues: BgmTimelineCue[];
}

export interface ProjectVoicePlan {
  voiceName: string;
  tonePresetId: string;
  pace: 'standard' | 'brisk';
  customStyle?: string;
}

export interface ProjectRenderPlan {
  visualStyleId?: string;
  aspectRatioId?: string;
  titleMode?: TitleDisplayMode;
  titleSkin?: TitleSkinId;
  bgmBaseGainDb?: number;
  duckingDepthDb?: number;
}

export interface ExpectedAudioAssets {
  narrationFile?: string;
  bgmFile?: string;
  motifFiles?: Record<string, string>;
  keywords?: string[];
}

export interface FlowProject {
  projectId: string;
  title: string;
  topic: string;
  synopsis: string;
  createdAt: string;
  totalDurationSec: number;
  estimatedWordCount: number;
  ingredients: FlowIngredient[];
  shots: FlowShot[];
  voicePlan?: ProjectVoicePlan;
  bgmPlan?: ProjectBgmPlan;
  renderPlan?: ProjectRenderPlan;
  expectedAudioAssets?: ExpectedAudioAssets;
}

// 多模态素材仓模型
export type VideoImportTopology =
  | 'per_shot'     // 逐镜碎片视频（每镜对应一个视频片段）
  | 'per_act'      // 按幕长镜头视频（Google Flow 默认推荐：每幕导出一条合并视频）
  | 'single_full'; // 整条完整长视频

export interface VideoMediaItem {
  id: string;
  fileName: string;
  objectUrl: string;
  naturalDurationSec: number;
  width: number;
  height: number;
  assignedTargetId: string; // shot.id 或 `act-${actIndex}` 或 'full'
}

export interface AudioMediaItem {
  id: string;
  fileName: string;
  objectUrl: string;
  durationSec: number;
  assignedShotId?: string; // 若为整轨旁白则为 'full'，分段则为 shot.id
  audioBuffer?: AudioBuffer;
}

export interface SubtitleCue {
  id: string;
  shotId: string;
  index: number;
  startSec: number;
  endSec: number;
  text: string;
}

export interface ShotAlignmentPlan {
  shotId: string;
  globalIndex: number;
  actIndex: number;
  scriptDurationSec: number;
  narrationDurationSec: number;
  sourceVideoDurationSec: number;
  timelineStartSec: number;
  timelineEndSec: number;
  effectiveDurationSec: number;
  playbackRate: number; // 音画自动微变速倍率（如 1.00, 0.94, 1.08）
  hasRealVideo: boolean;
  videoItemId?: string;
  videoOffsetInFileSec: number; // 当按幕或整条视频导入时，在源视频内的起始偏移秒数
  rhythmGear?: ShotRhythmGear;
  transitionToNext?: ShotTransitionType;
}

export interface AllPresetsCollection {
  visualStyles: VisualStylePreset[];
  aspectRatios: AspectRatioPreset[];
  narrativeStyles: NarrativeStylePreset[];
  flowStrategies: FlowStrategyPreset[];
  titleSubtitles: TitleSubtitlePreset[];
  audioMixes: AudioMixPreset[];
  guardrails: DirectorGuardrail[];
}

export interface ActivePresetSelection {
  visualStyleId: string;
  aspectRatioId: string;
  customWidth: number;
  customHeight: number;
  showSafeZoneOverlay: boolean;
  narrativeStyleId: string;
  targetDurationSec: number;
  targetCharsPerMinute: number;
  flowStrategyId: string;
  titleSubtitleId: string;
  audioMixId: string;
  preferNativeSourceResolution?: boolean; // 默认 true：若 Flow 源片为 720p 则点对点直出 720p，绝不强拉 1080p
}

export type AutoExportMode = 'both' | 'pro_bundle' | 'video_only';

export interface AutoSynthesisTrigger {
  runId: number;
  mode: AutoExportMode;
  sourceLabel?: string;
}

export interface ExtensionBridgeStatus {
  connected: boolean;
  version: string;
  hasFlowTab: boolean;
  flowTabTitle: string;
  harvestRunning: boolean;
}

export type AutopilotStageId =
  | 'idle'
  | 'planning_blueprint'
  | 'preparing_video'
  | 'synthesizing_voice'
  | 'generating_bgm'
  | 'exporting_master'
  | 'completed'
  | 'error';

export interface ZeroTouchAutopilotState {
  running: boolean;
  stage: AutopilotStageId;
  stepIndex: number; // 0..5
  message: string;
  error: string | null;
  lastBlueprintModel?: string;
}

export interface ZeroTouchAutopilotOptions {
  sourceMode: 'current_project' | 'pasted_json' | 'ai_generate';
  pastedJson?: string;
  compiledDirectorPrompt?: string;
  exportMode: AutoExportMode;
  tryLyriaApiForBgm?: boolean;
  preferFlowHarvestIfConnected?: boolean;
}



export interface RecentDownloadMediaEntry {
  fileName: string;
  ext: string;
  kind: 'audio' | 'video';
  sizeBytes: number;
  modifiedAtMs: number;
  sourceDir?: 'auto_audio' | 'downloads';
}

export interface Win11HubStatus {
  online: boolean;
  ffmpegAvailable: boolean;
  preferredEncoder: string;
  outputRootDir: string;
  autoAudioDir?: string;
  downloadsDir: string;
  recentDownloadsMedia: RecentDownloadMediaEntry[];
}
