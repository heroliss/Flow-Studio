import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Film,
  Mic,
  Music,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  AudioMediaItem,
  AutoExportMode,
  BgmMotif,
  BgmProceduralArchetype,
  BgmStructureTemplateId,
  BgmTimelineCue,
  ExtensionBridgeStatus,
  FlowProject,
  ProjectBgmPlan,
  ShotAlignmentPlan,
  VideoImportTopology,
  VideoMediaItem,
} from '../types/studio';
import { formatNleTimecode, groupProjectShotsIntoFlowTakes } from '../engine/promptCompiler';
import {
  buildTimelineBgmBuffer,
  synthesizeArchetypeBgmChannels,
} from '../engine/audioSynthesizer';
import {
  DIRECTOR_TONE_CATEGORIES,
  DIRECTOR_TONE_PRESETS,
  DirectorTonePresetId,
  EDGE_NATIVE_QUICK_PICKS,
  EDGE_VOICE_UI_INFO,
  findDirectorTonePreset,
  formatVoiceOptionLabelForEngine,
  formatVoiceOptionShortLabelForEngine,
  GEMINI_VOICE_CATEGORIES,
  GEMINI_VOICE_OPTIONS,
  GeminiVoiceName,
  TTS_ENGINE_OPTIONS,
  TtsEngineId,
  TtsSynthesisStatus,
  TtsVoiceConfig,
  VoicePaceId,
} from '../engine/ttsNarrationSynthesizer';
import {
  BGM_ARCHETYPE_OPTIONS,
  BGM_STRUCTURE_TEMPLATES,
  LYRIA_BGM_GENRE_PRESETS,
  LyriaBgmGenreId,
  LyriaBgmRelayConfig,
  resolveBgmCuePreviewWindow,
  ResolvedBgmTimelineSegment,
} from '../engine/lyriaBgmCompiler';

interface MediaBinAlignmentViewProps {
  project: FlowProject;
  topology: VideoImportTopology;
  autoSpeedAlign: boolean;
  videoItems: VideoMediaItem[];
  narrationItems: AudioMediaItem[];
  bgmItem: AudioMediaItem | null;
  bgmPartBItem: AudioMediaItem | null;
  effectiveBgmPlan: ProjectBgmPlan;
  resolvedBgmSegments: ResolvedBgmTimelineSegment[];
  motifAudioMap: Record<string, AudioMediaItem>;
  bgmRelayConfig: LyriaBgmRelayConfig;
  bgmGenStatus: {
    generatingSlot: string | null;
    batchRunning: boolean;
    error: string | null;
  };
  tryLyriaApiForBgm: boolean;
  onToggleTryLyriaApiForBgm: (enabled: boolean) => void;
  alignmentPlans: ShotAlignmentPlan[];
  ttsStatus: TtsSynthesisStatus;
  onUpdateTtsConfig: (patch: Partial<TtsVoiceConfig>) => void;
  onPreviewTtsVoice: (override?: Partial<TtsVoiceConfig>) => Promise<void>;
  onSynthesizeChineseVoiceover: (override?: Partial<TtsVoiceConfig>) => Promise<AudioMediaItem[]>;
  onChangeTopology: (topology: VideoImportTopology) => void;
  onToggleAutoSpeedAlign: (enabled: boolean) => void;
  onAddVideoFiles: (files: FileList | File[]) => Promise<void>;
  onReorderVideoItem: (index: number, direction: -1 | 1) => void;
  onReplaceVideoItem: (id: string, file: File) => Promise<void>;
  onAssignVideoTarget: (id: string, targetId: string) => void;
  onRemoveVideoItem: (id: string) => void;
  onAddNarrationFiles: (files: FileList | File[]) => Promise<void>;
  onAssignNarrationShot: (id: string, targetShotId: string) => void;
  onRemoveNarrationItem: (id: string) => void;
  onSetBgmFile: (file: File | null) => Promise<void>;
  onSetBgmPartBFile: (file: File | null) => Promise<void>;
  onBatchImportBgmFiles: (files: FileList | File[]) => Promise<void>;
  onUpdateBgmRelayConfig: (patch: Partial<LyriaBgmRelayConfig>) => void;
  onRebuildBgmPlan: (options: {
    genreId?: LyriaBgmGenreId;
    templateId?: BgmStructureTemplateId;
    defaultCrossfadeSec?: number;
    customNotesEn?: string;
  }) => void;
  onUpdateBgmMotif: (motifId: string, patch: Partial<BgmMotif>) => void;
  onAddBgmMotif: () => void;
  onRemoveBgmMotif: (motifId: string) => void;
  onUpdateBgmCue: (cueId: string, patch: Partial<BgmTimelineCue>) => void;
  onAddBgmCue: () => void;
  onRemoveBgmCue: (cueId: string) => void;
  onSetMotifAudioFile: (motifId: string, file: File | null) => Promise<void>;
  onGenerateMotifViaLyriaApi: (
    motifId: string,
    promptEn: string,
    silentOnQuotaError?: boolean
  ) => Promise<boolean>;
  onGenerateAllMotifsViaLyriaApi: (
    silentOnQuotaError?: boolean,
    forceRegenerate?: boolean
  ) => Promise<number>;
  onGoToSynthesizer: () => void;
  extBridgeStatus: ExtensionBridgeStatus;
  onTriggerExtensionAutoHarvest: (exportMode: AutoExportMode, alsoDownloadMp4: boolean) => void;
  onOneClickLocalFilesAutoComplete: (
    files: FileList | File[],
    exportMode: AutoExportMode
  ) => Promise<void>;
}

const TOPOLOGY_OPTIONS: { id: VideoImportTopology; label: string; desc: string }[] = [
  {
    id: 'per_act',
    label: '按幕分段视频（Flow 默认推荐）',
    desc: '每幕「15s首镜 + N×10s Extend」在 Flow 导出为 1 条合并视频，按幕序自动映射各分镜偏移',
  },
  {
    id: 'per_shot',
    label: '逐镜独立碎片视频',
    desc: '每条导出的短视频对应时间轴上的 1 个分镜槽位，支持拖拽排序与单镜替换',
  },
  {
    id: 'single_full',
    label: '单条完整长视频',
    desc: '一镜到底全程 Extend 导出的整条长视频，自动按各镜脚本权重切分时间段并对齐旁白',
  },
];

export const MediaBinAlignmentView: React.FC<MediaBinAlignmentViewProps> = ({
  project,
  topology,
  autoSpeedAlign,
  videoItems,
  narrationItems,
  effectiveBgmPlan,
  resolvedBgmSegments,
  motifAudioMap,
  bgmRelayConfig,
  bgmGenStatus,
  tryLyriaApiForBgm,
  onToggleTryLyriaApiForBgm,
  alignmentPlans,
  ttsStatus,
  onUpdateTtsConfig,
  onPreviewTtsVoice,
  onSynthesizeChineseVoiceover,
  onChangeTopology,
  onToggleAutoSpeedAlign,
  onAddVideoFiles,
  onReorderVideoItem,
  onReplaceVideoItem,
  onAssignVideoTarget,
  onRemoveVideoItem,
  onAddNarrationFiles,
  onAssignNarrationShot,
  onRemoveNarrationItem,
  onBatchImportBgmFiles,
  onRebuildBgmPlan,
  onUpdateBgmMotif,
  onAddBgmMotif,
  onRemoveBgmMotif,
  onUpdateBgmCue,
  onAddBgmCue,
  onRemoveBgmCue,
  onSetMotifAudioFile,
  onGenerateMotifViaLyriaApi,
  onGenerateAllMotifsViaLyriaApi,
  onGoToSynthesizer,
  extBridgeStatus,
  onTriggerExtensionAutoHarvest,
  onOneClickLocalFilesAutoComplete,
}) => {
  const [dragActiveZone, setDragActiveZone] = useState<'video' | 'narration' | 'bgm' | null>(null);
  const [dragVideoIdx, setDragVideoIdx] = useState<number | null>(null);
  const [autoExportMode, setAutoExportMode] = useState<AutoExportMode>('both');
  const [copiedMotifId, setCopiedMotifId] = useState<string | null>(null);
  const [showLyriaPromptsDetail, setShowLyriaPromptsDetail] = useState<boolean>(false);
  const [activeBgmPreviewKey, setActiveBgmPreviewKey] = useState<string | null>(null);
  const bgmPreviewCtxRef = useRef<AudioContext | null>(null);
  const bgmPreviewSourceRef = useRef<AudioBufferSourceNode | null>(null);

  const uniqueActs = useMemo(
    () => Array.from(new Set(project.shots.map((s) => s.actIndex))).sort((a, b) => a - b),
    [project.shots]
  );
  const activeVoiceOption =
    GEMINI_VOICE_OPTIONS.find((v) => v.id === ttsStatus.voiceName) || GEMINI_VOICE_OPTIONS[0];
  const activeTonePreset = findDirectorTonePreset(ttsStatus.tonePresetId);
  const suggestedVoiceOption = activeTonePreset.suggestedVoice
    ? GEMINI_VOICE_OPTIONS.find((v) => v.id === activeTonePreset.suggestedVoice)
    : undefined;

  const stopBgmPreview = useCallback(() => {
    if (bgmPreviewSourceRef.current) {
      bgmPreviewSourceRef.current.onended = null;
      try {
        bgmPreviewSourceRef.current.stop();
      } catch {
        // ignore already stopped
      }
      bgmPreviewSourceRef.current.disconnect();
      bgmPreviewSourceRef.current = null;
    }
    setActiveBgmPreviewKey(null);
  }, []);

  useEffect(() => {
    return () => {
      if (bgmPreviewSourceRef.current) {
        bgmPreviewSourceRef.current.onended = null;
        try {
          bgmPreviewSourceRef.current.stop();
        } catch {
          // ignore
        }
        bgmPreviewSourceRef.current = null;
      }
      if (bgmPreviewCtxRef.current && bgmPreviewCtxRef.current.state !== 'closed') {
        bgmPreviewCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const ensureBgmPreviewCtx = useCallback((): AudioContext => {
    if (!bgmPreviewCtxRef.current || bgmPreviewCtxRef.current.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      bgmPreviewCtxRef.current = new AudioCtx();
    }
    if (bgmPreviewCtxRef.current.state === 'suspended') {
      bgmPreviewCtxRef.current.resume().catch(() => {});
    }
    return bgmPreviewCtxRef.current;
  }, []);

  const startBgmBufferPlayback = useCallback(
    (previewKey: string, buffer: AudioBuffer, offsetSec = 0, durationSec?: number) => {
      stopBgmPreview();
      const ctx = ensureBgmPreviewCtx();
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buffer;
      gain.gain.value = 0.85;
      src.connect(gain);
      gain.connect(ctx.destination);
      src.onended = () => {
        if (bgmPreviewSourceRef.current === src) {
          bgmPreviewSourceRef.current = null;
          setActiveBgmPreviewKey(null);
        }
      };
      bgmPreviewSourceRef.current = src;
      setActiveBgmPreviewKey(previewKey);
      const clampedOffset = Math.max(0, Math.min(Math.max(0, buffer.duration - 0.1), offsetSec));
      if (typeof durationSec === 'number' && durationSec > 0) {
        src.start(0, clampedOffset, Math.min(durationSec, buffer.duration - clampedOffset));
      } else {
        src.start(0, clampedOffset);
      }
    },
    [ensureBgmPreviewCtx, stopBgmPreview]
  );

  const handleToggleMotifPreview = useCallback(
    (motif: BgmMotif) => {
      const key = `motif:${motif.id}`;
      if (activeBgmPreviewKey === key) {
        stopBgmPreview();
        return;
      }
      const ctx = ensureBgmPreviewCtx();
      const boundBuf = motifAudioMap[motif.id]?.audioBuffer;
      if (boundBuf) {
        startBgmBufferPlayback(key, boundBuf, 0, Math.min(20, boundBuf.duration));
        return;
      }
      const sr = ctx.sampleRate || 44100;
      const proc = synthesizeArchetypeBgmChannels(motif.archetype, sr, 18);
      const buf = ctx.createBuffer(2, proc.left.length, sr);
      buf.getChannelData(0).set(proc.left);
      buf.getChannelData(1).set(proc.right);
      startBgmBufferPlayback(key, buf, 0, 16);
    },
    [activeBgmPreviewKey, ensureBgmPreviewCtx, motifAudioMap, startBgmBufferPlayback, stopBgmPreview]
  );

  const buildCurrentTimelineBgmPreviewBuffer = useCallback((): AudioBuffer => {
    const ctx = ensureBgmPreviewCtx();
    const totalSec =
      alignmentPlans.length > 0
        ? Math.max(1, alignmentPlans[alignmentPlans.length - 1].timelineEndSec)
        : Math.max(1, project.totalDurationSec);
    const motifBuffers: Record<string, AudioBuffer | null> = {};
    for (const [id, item] of Object.entries(motifAudioMap)) {
      motifBuffers[id] = item?.audioBuffer || null;
    }
    return buildTimelineBgmBuffer({
      ctx,
      totalDurationSec: totalSec,
      resolvedBgmSegments,
      motifAudioBuffers: motifBuffers,
      crossfadeSec: bgmRelayConfig.crossfadeSec,
    });
  }, [
    alignmentPlans,
    bgmRelayConfig.crossfadeSec,
    ensureBgmPreviewCtx,
    motifAudioMap,
    project.totalDurationSec,
    resolvedBgmSegments,
  ]);

  const handleToggleFullBgmPreview = useCallback(() => {
    const key = 'timeline:full';
    if (activeBgmPreviewKey === key) {
      stopBgmPreview();
      return;
    }
    const fullBuf = buildCurrentTimelineBgmPreviewBuffer();
    startBgmBufferPlayback(key, fullBuf, 0);
  }, [activeBgmPreviewKey, buildCurrentTimelineBgmPreviewBuffer, startBgmBufferPlayback, stopBgmPreview]);

  const handleToggleCuePreview = useCallback(
    (seg: ResolvedBgmTimelineSegment) => {
      const key = `cue:${seg.cue.id}`;
      if (activeBgmPreviewKey === key) {
        stopBgmPreview();
        return;
      }
      const fullBuf = buildCurrentTimelineBgmPreviewBuffer();
      const win = resolveBgmCuePreviewWindow(seg, fullBuf.duration);
      startBgmBufferPlayback(key, fullBuf, win.offsetSec, win.durationSec);
    },
    [activeBgmPreviewKey, buildCurrentTimelineBgmPreviewBuffer, startBgmBufferPlayback, stopBgmPreview]
  );

  const hasAnyBoundMotifAudio = useMemo(
    () => effectiveBgmPlan.motifs.some((m) => Boolean(motifAudioMap[m.id]?.audioBuffer)),
    [effectiveBgmPlan.motifs, motifAudioMap]
  );

  const handleCopyMotifPrompt = async (motifId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedMotifId(motifId);
    setTimeout(() => {
      setCopiedMotifId((cur) => (cur === motifId ? null : cur));
    }, 2200);
  };

  const handleVideoDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragActiveZone(null);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onAddVideoFiles(e.dataTransfer.files);
    }
  };

  const handleNarrationDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragActiveZone(null);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onAddNarrationFiles(e.dataTransfer.files);
    }
  };

  const handleBgmDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragActiveZone(null);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await onBatchImportBgmFiles(e.dataTransfer.files);
    }
  };

  const handleDragSortDrop = (targetIdx: number) => {
    if (dragVideoIdx === null || dragVideoIdx === targetIdx) return;
    const step = targetIdx > dragVideoIdx ? 1 : -1;
    let cur = dragVideoIdx;
    while (cur !== targetIdx) {
      onReorderVideoItem(cur, step);
      cur += step;
    }
    setDragVideoIdx(null);
  };

  const totalEffectiveSec =
    alignmentPlans.length > 0
      ? alignmentPlans[alignmentPlans.length - 1].timelineEndSec
      : project.totalDurationSec;

  return (
    <div className="flex flex-col gap-6 p-6 max-w-[1600px] mx-auto w-full">
      {/* 顶部模式控制条 */}
      <section className="p-4 bg-[#12161F] border border-[#1E2533] rounded-lg flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-white">
            多模态素材仓与智能音画时长对齐
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            支持批量拖入 Google Flow 视频、旁白音频与背景配乐；未拖入本地素材时，合成器将自动使用内置 60fps 动态分镜与声景预演
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 px-3 py-1.5 bg-[#0B0E14] border border-[#242C3D] rounded-md text-xs font-medium text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={autoSpeedAlign}
              onChange={(e) => onToggleAutoSpeedAlign(e.target.checked)}
              className="accent-blue-500 rounded"
            />
            开启音画时长自动微变速对齐
          </label>

          <button
            type="button"
            onClick={onGoToSynthesizer}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap"
          >
            进入实时合成监视器
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* 全自动收片回传与一键本地成片直通条 */}
      <section
        aria-label="素材仓全自动收片与一键合成直通栏"
        className="p-4 bg-[#0E1524] border border-emerald-500/40 rounded-lg flex flex-wrap items-center justify-between gap-3 text-xs"
      >
        <div className="min-w-0">
          <div className="font-semibold text-white">
            免手动逐条拖拽排期：支持从 Google Flow 跨页全自动收片直传，或选本地视频后一键全自动对齐并合成导出
          </div>
          <div className="text-slate-400 mt-0.5 tabular-nums">
            {extBridgeStatus.connected
              ? `已连接 v${extBridgeStatus.version} 插件跨页直通桥（自动按第 1→${uniqueActs.length} 幕时间顺序绑定并自动启动合成导出）`
              : `选定视频后将自动按第 1→${uniqueActs.length} 幕绑定、开启微变速对齐并自动跳转合成器导出成片`}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label
            title="绑定领了 Ultra 20x 每月 $100 API 赠金的计费密钥后，全自动收片时自动调 Lyria Pro 生成全案配乐；未绑计费密钥时自动无感回退四乐章内置交响"
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#080C14] border border-[#24324D] rounded text-[11px] text-slate-200 cursor-pointer"
          >
            <input
              type="checkbox"
              checked={tryLyriaApiForBgm}
              onChange={(e) => onToggleTryLyriaApiForBgm(e.target.checked)}
              className="accent-emerald-500 rounded"
            />
            <span>自动 Lyria 生曲（无计费 Key 自动回退内置交响）</span>
          </label>

          <select
            aria-label="素材仓全自动导出策略"
            value={autoExportMode}
            onChange={(e) => setAutoExportMode(e.target.value as AutoExportMode)}
            className="px-2.5 py-1.5 text-xs bg-[#080C14] border border-[#24324D] rounded text-slate-200"
          >
            <option value="both">全套导出：母带三件套 + 合成高清视频</option>
            <option value="pro_bundle">极速母带三件套：WAV + SRT + JSON</option>
            <option value="video_only">仅录制导出合成高清视频</option>
          </select>

          <button
            type="button"
            disabled={extBridgeStatus.harvestRunning}
            onClick={() => onTriggerExtensionAutoHarvest(autoExportMode, false)}
            className="px-3.5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {extBridgeStatus.harvestRunning
              ? '正在从 Google Flow 自动收片...'
              : '从 Google Flow 全自动收片并合成导出'}
          </button>

          <label className="px-3.5 py-2 text-xs font-semibold text-slate-100 bg-[#172236] hover:bg-[#21314E] border border-[#2D4268] rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0">
            选本地视频一键全自动对齐+合成+导出
            <input
              type="file"
              accept="video/*"
              multiple
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onOneClickLocalFilesAutoComplete(e.target.files, autoExportMode);
                }
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>
      </section>

      {/* 三轨多模态素材仓网格 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* 左侧 7 列：视频素材仓（拓扑模式 + 拖拽导入排序替换） */}
        <section className="lg:col-span-7 p-5 bg-[#12161F] border border-[#1E2533] rounded-lg flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Film className="w-4 h-4 text-blue-400" />
              <h3 className="text-sm font-semibold text-white">
                V1 视频画面轨素材仓 ({videoItems.length} 条已导入)
              </h3>
            </div>

            <label className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              批量导入视频 (.mp4 / .webm)
              <input
                type="file"
                accept="video/*"
                multiple
                onChange={(e) => {
                  if (e.target.files?.length) onAddVideoFiles(e.target.files);
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>
          </div>

          {/* 视频拓扑结构切换 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {TOPOLOGY_OPTIONS.map((opt) => {
              const active = topology === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTopology(opt.id)}
                  className={`p-2.5 rounded-md border text-left transition-colors ${
                    active
                      ? 'bg-blue-950/30 border-blue-500/60 text-slate-100'
                      : 'bg-[#0B0E14] border-[#1E2533] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-xs font-semibold truncate">{opt.label}</div>
                  <div className="text-[11px] opacity-80 mt-1 line-clamp-2">{opt.desc}</div>
                </button>
              );
            })}
          </div>

          {/* 拖拽上传热区与素材列表 */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActiveZone('video');
            }}
            onDragLeave={() => setDragActiveZone(null)}
            onDrop={handleVideoDrop}
            className={`p-4 rounded-md border border-dashed transition-colors ${
              dragActiveZone === 'video'
                ? 'bg-blue-950/30 border-blue-400'
                : 'bg-[#0B0E14] border-[#263044]'
            }`}
          >
            {videoItems.length === 0 ? (
              <div className="py-6 text-center flex flex-col items-center gap-2">
                <p className="text-xs font-medium text-slate-300">
                  将 Google Flow 导出的视频文件批量拖入此处（支持按幕视频、逐镜碎片或整条长视频）
                </p>
                <p className="text-[11px] text-slate-400">
                  当前未导入外部 MP4：工作台已启用「60fps 程序化动态分镜预演引擎」，可直接前往合成监视器实时播放体验
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {videoItems.map((item, idx) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setDragVideoIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDragSortDrop(idx)}
                    className="flex flex-wrap items-center justify-between gap-3 p-2.5 bg-[#12161F] border border-[#1E2533] rounded-md hover:border-slate-600"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="font-mono text-xs text-slate-400 tabular-nums shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-slate-100 truncate">
                          {item.fileName}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {item.naturalDurationSec.toFixed(2)}s · {item.width}×{item.height}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {/* 绑定槽位选择 */}
                      <select
                        aria-label={`视频素材 ${item.fileName} 绑定目标`}
                        value={item.assignedTargetId}
                        onChange={(e) => onAssignVideoTarget(item.id, e.target.value)}
                        className="px-2 py-1 text-xs bg-[#0B0E14] border border-[#242C3D] rounded text-slate-200"
                      >
                        {topology === 'per_act' &&
                          uniqueActs.map((actNum) => (
                            <option key={`act-${actNum}`} value={`act-${actNum}`}>
                              绑定：第 {actNum} 幕
                            </option>
                          ))}
                        {topology === 'per_shot' &&
                          (() => {
                            const takes = groupProjectShotsIntoFlowTakes(project.shots);
                            const leadTakeMap = new Map(takes.map((t) => [t.leadShot.id, t]));
                            return project.shots.map((s) => {
                              const leadTake = leadTakeMap.get(s.id);
                              if (leadTake && leadTake.isExtendedTake) {
                                return (
                                  <option key={s.id} value={s.id}>
                                    绑定：长镜头组 #{leadTake.leadShot.globalIndex}~#{leadTake.lastShot.globalIndex} (共{leadTake.plannedTotalSec}s · 含{leadTake.memberShots.length - 1}次Extend接续)
                                  </option>
                                );
                              }
                              if (s.flowAction === 'EXTEND_10S') {
                                return (
                                  <option key={s.id} value={s.id}>
                                    绑定：镜头 #{s.globalIndex} (+{s.durationSec}s Extend · 默认随组首长片自动切分)
                                  </option>
                                );
                              }
                              return (
                                <option key={s.id} value={s.id}>
                                  绑定：镜头 #{s.globalIndex} ({s.durationSec}s)
                                </option>
                              );
                            });
                          })()}
                        {topology === 'single_full' && <option value="full">绑定：全片完整轨道</option>}
                      </select>

                      <button
                        type="button"
                        aria-label="上移视频顺序"
                        disabled={idx === 0}
                        onClick={() => onReorderVideoItem(idx, -1)}
                        className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="下移视频顺序"
                        disabled={idx === videoItems.length - 1}
                        onClick={() => onReorderVideoItem(idx, 1)}
                        className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>

                      <label
                        title="替换该条视频"
                        className="p-1 text-slate-400 hover:text-blue-400 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="video/*"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) onReplaceVideoItem(item.id, f);
                            e.target.value = '';
                          }}
                          className="sr-only"
                        />
                      </label>

                      <button
                        type="button"
                        aria-label={`移除视频 ${item.fileName}`}
                        onClick={() => onRemoveVideoItem(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 右侧 5 列：A1 旁白音频轨 & A2 背景配乐轨 */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* A1 旁白配音仓 */}
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDragActiveZone('narration');
            }}
            onDragLeave={() => setDragActiveZone(null)}
            onDrop={handleNarrationDrop}
            className={`p-5 bg-[#12161F] border rounded-lg flex flex-col gap-3 ${
              dragActiveZone === 'narration' ? 'border-blue-400' : 'border-[#1E2533]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">
                  A1 旁白解说音轨（已就绪 {narrationItems.length}/{project.shots.length} 镜）
                </h3>
              </div>

              <label className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#1B2230] hover:bg-[#252E42] border border-[#2C374F] rounded-md cursor-pointer whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5" />
                导入外部配音
                <input
                  type="file"
                  accept="audio/*"
                  multiple
                  onChange={(e) => {
                    if (e.target.files?.length) onAddNarrationFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            {/* Gemini 3.8 导演级中文人声配音控制台（全量 30 款神经音色 + 18 大场景语气矩阵） */}
            <div className="p-3 bg-[#0B0E14] border border-[#1E2533] rounded-md flex flex-col gap-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="mediabin-tts-engine"
                    className="block text-[11px] text-slate-400 mb-1"
                  >
                    AI 人声配音引擎（免费额度可用）
                  </label>
                  <select
                    id="mediabin-tts-engine"
                    value={ttsStatus.engine}
                    disabled={ttsStatus.loading}
                    onChange={(e) =>
                      onUpdateTtsConfig({ engine: e.target.value as TtsEngineId })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100"
                  >
                    {TTS_ENGINE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="mediabin-tts-voice"
                    className="block text-[11px] text-slate-400 mb-1"
                  >
                    {ttsStatus.engine === 'edge-neural-free-tts'
                      ? 'Edge 免费神经音色选择（10 大微软原声内核 · 30 款声线精调）'
                      : 'Gemini 3.8 主播音色库（全量 30 款神经音色 · 男16 / 女14）'}
                  </label>
                  <select
                    id="mediabin-tts-voice"
                    value={ttsStatus.voiceName}
                    disabled={ttsStatus.loading || ttsStatus.engine === 'classic-free-tts'}
                    onChange={(e) =>
                      onUpdateTtsConfig({ voiceName: e.target.value as GeminiVoiceName })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100 disabled:opacity-45"
                  >
                    {GEMINI_VOICE_CATEGORIES.map((cat) => (
                      <optgroup key={cat} label={cat}>
                        {GEMINI_VOICE_OPTIONS.filter((v) => v.category === cat).map((v) => (
                          <option key={v.id} value={v.id}>
                            {formatVoiceOptionLabelForEngine(v, ttsStatus.engine)}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              </div>

              {ttsStatus.engine === 'edge-neural-free-tts' && (
                <div className="p-2 bg-[#101622] border border-[#212C40] rounded flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-emerald-300 font-medium">
                      Edge 10 大官方原生音色一键直选（点击即切，也可在上方音色框选 30 款细分调校）：
                    </span>
                    <span className="text-slate-400 font-mono text-[10px]">
                      {EDGE_VOICE_UI_INFO[ttsStatus.voiceName]?.edgeVoiceId}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1">
                    {EDGE_NATIVE_QUICK_PICKS.map((pick) => {
                      const isSelectedKernel =
                        EDGE_VOICE_UI_INFO[ttsStatus.voiceName]?.edgeVoiceId === pick.edgeVoiceId;
                      return (
                        <button
                          key={pick.edgeVoiceId}
                          type="button"
                          title={pick.descZh}
                          disabled={ttsStatus.loading}
                          onClick={() => onUpdateTtsConfig({ voiceName: pick.voiceName })}
                          className={`px-2 py-1 text-[11px] rounded border text-left truncate transition-colors ${
                            isSelectedKernel
                              ? 'bg-emerald-900/45 border-emerald-500/60 text-emerald-200 font-medium'
                              : 'bg-[#141A26] border-[#253047] text-slate-300 hover:bg-[#1B2334] hover:text-white'
                          }`}
                        >
                          {pick.chipLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="text-[11px] text-slate-400 px-0.5">
                {ttsStatus.engine === 'edge-neural-free-tts' ? (
                  <>
                    当前 Edge 原声内核：
                    <span className="text-emerald-300 font-medium">
                      [{activeVoiceOption.genderLabel}]{' '}
                      {EDGE_VOICE_UI_INFO[ttsStatus.voiceName]?.kernelNameZh} (
                      {EDGE_VOICE_UI_INFO[ttsStatus.voiceName]?.edgeVoiceId} ·{' '}
                      {EDGE_VOICE_UI_INFO[ttsStatus.voiceName]?.tuningBadgeZh})
                    </span>
                    {' — '}
                    {activeVoiceOption.desc}
                  </>
                ) : (
                  <>
                    当前音色特征：
                    <span className="text-slate-200 font-medium">
                      [{activeVoiceOption.genderLabel}] {activeVoiceOption.shortLabel}
                    </span>
                    {' — '}
                    {activeVoiceOption.desc}
                  </>
                )}
              </div>

              {/* 多场景导演语气指令预设选择器 */}
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="mediabin-tts-tone"
                    className="text-[11px] text-slate-400"
                  >
                    多场景导演语气预设（6 大领域 · 18 款专业场景 + 自由手写）
                  </label>
                  {suggestedVoiceOption &&
                    suggestedVoiceOption.id !== ttsStatus.voiceName &&
                    ttsStatus.engine !== 'classic-free-tts' && (
                      <button
                        type="button"
                        disabled={ttsStatus.loading}
                        onClick={() =>
                          onUpdateTtsConfig({ voiceName: suggestedVoiceOption.id })
                        }
                        className="text-[11px] text-blue-300 hover:text-blue-200 underline underline-offset-2 disabled:opacity-45"
                      >
                        套用该场景推荐搭档音色：
                        {formatVoiceOptionShortLabelForEngine(
                          suggestedVoiceOption,
                          ttsStatus.engine
                        )}
                      </button>
                    )}
                </div>

                <select
                  id="mediabin-tts-tone"
                  value={ttsStatus.tonePresetId}
                  disabled={ttsStatus.loading || ttsStatus.engine === 'classic-free-tts'}
                  onChange={(e) =>
                    onUpdateTtsConfig({
                      tonePresetId: e.target.value as DirectorTonePresetId,
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100 disabled:opacity-45"
                >
                  {DIRECTOR_TONE_CATEGORIES.map((cat) => (
                    <optgroup key={cat} label={cat}>
                      {DIRECTOR_TONE_PRESETS.filter((p) => p.category === cat).map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                <div className="text-[11px] text-slate-400 px-0.5">
                  语气调性：{activeTonePreset.summaryZh}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                <div className="sm:col-span-4">
                  <label
                    htmlFor="mediabin-tts-pace"
                    className="block text-[11px] text-slate-400 mb-1"
                  >
                    播音节奏
                  </label>
                  <select
                    id="mediabin-tts-pace"
                    value={ttsStatus.pace}
                    disabled={ttsStatus.loading}
                    onChange={(e) =>
                      onUpdateTtsConfig({ pace: e.target.value as VoicePaceId })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100"
                  >
                    <option value="standard">沉稳纪实语速（无损原声）</option>
                    <option value="brisk">紧凑科普语速（明快节奏）</option>
                  </select>
                </div>

                <div className="sm:col-span-8">
                  <label
                    htmlFor="mediabin-tts-style"
                    className="block text-[11px] text-slate-400 mb-1"
                  >
                    {ttsStatus.tonePresetId === 'custom_only'
                      ? '自定义导演语气指令（必填，直接控制演播情绪）'
                      : '补充微调语气指令（可选，叠加在上述场景预设之上）'}
                  </label>
                  <input
                    id="mediabin-tts-style"
                    type="text"
                    value={ttsStatus.customStyle}
                    disabled={ttsStatus.loading || ttsStatus.engine === 'classic-free-tts'}
                    onChange={(e) => onUpdateTtsConfig({ customStyle: e.target.value })}
                    placeholder="例如：在免疫细胞反击段落加快语速并增强史诗决战感，专有名词字字清晰..."
                    className="w-full px-2.5 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100 placeholder:text-slate-500 disabled:opacity-45"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={ttsStatus.loading}
                  onClick={() => onPreviewTtsVoice()}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#161E2E] hover:bg-[#1F2B42] border border-[#2B3B59] rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  {ttsStatus.previewing ? (
                    <>
                      <Square className="w-3.5 h-3.5 text-amber-400" />
                      停止音色试听
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 text-blue-400" />
                      试听当前音色与语气 (首镜样音)
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={ttsStatus.loading}
                  onClick={() => onSynthesizeChineseVoiceover()}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${ttsStatus.loading ? 'animate-spin' : ''}`} />
                  {ttsStatus.loading
                    ? `正在按幕合成 ${ttsStatus.voiceName} (${ttsStatus.completed}/${ttsStatus.total})...`
                    : narrationItems.length > 0
                    ? `用当前音色+语气重配全片 (${project.shots.length}镜)`
                    : ttsStatus.engine === 'edge-neural-free-tts'
                    ? '一键生成全片 Edge 免费神经配音'
                    : '一键生成全片中文神经配音'}
                </button>
              </div>
            </div>

            {ttsStatus.error && (
              <div className="p-2.5 bg-rose-950/35 border border-rose-500/40 rounded text-xs text-rose-200 flex flex-col gap-2">
                <div>{ttsStatus.error}</div>
                {ttsStatus.engine !== 'edge-neural-free-tts' && (
                  <div>
                    <button
                      type="button"
                      onClick={() => onUpdateTtsConfig({ engine: 'edge-neural-free-tts' })}
                      className="px-2.5 py-1 text-xs font-medium bg-emerald-700 hover:bg-emerald-600 text-white rounded transition-colors"
                    >
                      一键切换至「Edge 24kHz 免费无限神经语音（央视云扬/云健/云希/晓晓 · 零限额）」
                    </button>
                  </div>
                )}
              </div>
            )}

            {narrationItems.length === 0 ? (
              <div className="p-3.5 bg-[#0B0E14] border border-[#1E2533] rounded-md text-xs text-slate-400">
                支持双主力神经引擎：<span className="text-emerald-300 font-medium">Edge 24kHz 免费无限神经语音（零 API 限额 · 央视云扬/云健/云希/晓晓）</span> 与 <span className="text-slate-200 font-medium">Gemini 3.8 Flash / Lite TTS（30 款音色 · 18 款导演语气）</span>。若 Gemini 免费日额度（10次/天）用尽，可随时切至 Edge 免费无限神经语音零成本畅配全片！
              </div>
            ) : (
              <div className="flex flex-col gap-2 max-h-[260px] overflow-y-auto pr-1">
                {narrationItems.map((nar) => (
                  <div
                    key={nar.id}
                    className="flex items-center justify-between gap-2 p-2.5 bg-[#0B0E14] border border-[#1E2533] rounded-md"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-200 truncate">
                        {nar.fileName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                        {nar.durationSec.toFixed(2)}s
                      </div>
                    </div>

                    <select
                      aria-label={`旁白文件 ${nar.fileName} 分配范围`}
                      value={nar.assignedShotId || 'full'}
                      onChange={(e) => onAssignNarrationShot(nar.id, e.target.value)}
                      className="px-2 py-1 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-200"
                    >
                      <option value="full">整轨全局旁白</option>
                      {project.shots.map((s) => (
                        <option key={s.id} value={s.id}>
                          镜头 #{s.globalIndex} 旁白
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      aria-label={`移除旁白 ${nar.fileName}`}
                      onClick={() => onRemoveNarrationItem(nar.id)}
                      className="p-1 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* A2 背景音乐仓：动态多母题曲库 (M1..Mn) + 多段自由排期与母题回旋穿插工作站 */}
          <section
            onDragOver={(e) => {
              e.preventDefault();
              setDragActiveZone('bgm');
            }}
            onDragLeave={() => setDragActiveZone(null)}
            onDrop={handleBgmDrop}
            className={`p-5 bg-[#12161F] border rounded-lg flex flex-col gap-3.5 ${
              dragActiveZone === 'bgm' ? 'border-blue-400' : 'border-[#1E2533]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-col gap-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Music className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-white">
                    A2 动态多母题曲库与多段回旋穿插工作站
                  </h3>
                  <span className="px-2 py-0.5 text-[11px] font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded">
                    {effectiveBgmPlan.strategySummaryZh}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  不再受限于固定两段：支持 1~N 首独立音乐母题自由增删，并在时间轴上按章节自由多段接力、主题回旋穿插重现与逐段等功率余弦交叉淡化
                </p>
              </div>

              <label className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#1B2230] hover:bg-[#252E42] border border-[#2C374F] rounded-md cursor-pointer whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5" />
                批量导入母题 MP3
                <input
                  type="file"
                  accept="audio/*"
                  multiple
                  onChange={(e) => {
                    if (e.target.files?.length) onBatchImportBgmFiles(e.target.files);
                    e.target.value = '';
                  }}
                  className="sr-only"
                />
              </label>
            </div>

            {/* 顶层 AI 配乐流派、多段结构与默认交叉淡化控制栏 */}
            <div className="p-3 bg-[#0B0E14] border border-[#1E2533] rounded-md flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div className="sm:col-span-5">
                  <label
                    htmlFor="mediabin-bgm-genre"
                    className="block text-[11px] text-slate-400 mb-1"
                  >
                    配乐声学流派（全部锁定不抢人声铁律）
                  </label>
                  <select
                    id="mediabin-bgm-genre"
                    value={effectiveBgmPlan.genreId || bgmRelayConfig.genreId}
                    onChange={(e) =>
                      onRebuildBgmPlan({ genreId: e.target.value as LyriaBgmGenreId })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100"
                  >
                    {LYRIA_BGM_GENRE_PRESETS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-5">
                  <label
                    htmlFor="mediabin-bgm-template"
                    className="block text-[11px] text-slate-400 mb-1"
                  >
                    多段结构与穿插模板（切换自动重排）
                  </label>
                  <select
                    id="mediabin-bgm-template"
                    value={effectiveBgmPlan.templateId || 'ai_adaptive'}
                    onChange={(e) =>
                      onRebuildBgmPlan({
                        templateId: e.target.value as BgmStructureTemplateId,
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100"
                  >
                    {BGM_STRUCTURE_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="mediabin-bgm-xfade"
                    className="block text-[11px] text-slate-400 mb-1"
                  >
                    默认交叉淡化
                  </label>
                  <select
                    id="mediabin-bgm-xfade"
                    value={String(bgmRelayConfig.crossfadeSec)}
                    onChange={(e) =>
                      onRebuildBgmPlan({ defaultCrossfadeSec: Number(e.target.value) })
                    }
                    className="w-full px-2 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100"
                  >
                    <option value="1.5">1.5 秒</option>
                    <option value="2">2.0 秒</option>
                    <option value="3">3.0 秒</option>
                    <option value="4">4.0 秒</option>
                  </select>
                </div>
              </div>

              {/* 子面板 1：独立母题曲库 (Motif Pool M1..Mn) */}
              <div className="flex flex-col gap-2 pt-1 border-t border-[#1A2232]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-200">
                    1. 独立母题曲库（仅需准备 {effectiveBgmPlan.motifs.length} 首母题，即可在全片多段复用与回旋穿插）
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleToggleFullBgmPreview}
                      className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border rounded transition-colors ${
                        activeBgmPreviewKey === 'timeline:full'
                          ? 'bg-emerald-900/60 text-emerald-100 border-emerald-400/70'
                          : 'bg-emerald-950/35 hover:bg-emerald-900/45 text-emerald-200 border-emerald-500/40'
                      }`}
                    >
                      {activeBgmPreviewKey === 'timeline:full' ? (
                        <>
                          <Square className="w-3 h-3 fill-current" />
                          停止纯配乐试听
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3 h-3 text-emerald-400" />
                          试听全片纯配乐
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopBgmPreview();
                        onRebuildBgmPlan({});
                      }}
                      title="按当前流派与结构模板一键重置/重新规划全部母题与章节穿插排期"
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-200 bg-[#182030] hover:bg-[#222D43] border border-[#2C3954] rounded transition-colors"
                    >
                      <RefreshCw className="w-3 h-3 text-amber-400" />
                      AI 重新规划排期
                    </button>
                    <button
                      type="button"
                      onClick={onAddBgmMotif}
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-200 bg-[#182030] hover:bg-[#222D43] border border-[#2C3954] rounded transition-colors"
                    >
                      <Plus className="w-3 h-3 text-blue-400" />
                      新增母题
                    </button>
                    <button
                      type="button"
                      disabled={bgmGenStatus.batchRunning || bgmGenStatus.generatingSlot !== null}
                      onClick={() => {
                        stopBgmPreview();
                        onGenerateAllMotifsViaLyriaApi(false, true);
                      }}
                      title="若已绑定付费 API Key ($0.08/首) 可一键直连生成/重新生成全部母题；未导入时自动启用内置四乐章交响声景"
                      className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-200 bg-blue-950/40 hover:bg-blue-900/50 border border-blue-500/40 disabled:opacity-50 rounded transition-colors"
                    >
                      <Sparkles className="w-3 h-3 text-blue-400" />
                      {bgmGenStatus.batchRunning
                        ? '批量生成母题中...'
                        : hasAnyBoundMotifAudio
                        ? '一键 API 重新生成母题'
                        : '一键 API 生成全部母题'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {effectiveBgmPlan.motifs.map((motif) => {
                    const boundAudio = motifAudioMap[motif.id];
                    const archMeta =
                      BGM_ARCHETYPE_OPTIONS.find((a) => a.id === motif.archetype) ||
                      BGM_ARCHETYPE_OPTIONS[0];
                    const usedCueCount = effectiveBgmPlan.cues.filter(
                      (c) => c.motifId === motif.id
                    ).length;

                    return (
                      <div
                        key={motif.id}
                        className="p-2.5 bg-[#12161F] border border-[#222B3C] rounded-md flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded shrink-0">
                                {motif.id}
                              </span>
                              <span className="text-xs font-semibold text-slate-100 truncate">
                                {motif.name}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                              排期引用 {usedCueCount} 次 · {motif.bpm} BPM
                            </div>
                          </div>

                          {effectiveBgmPlan.motifs.length > 1 && (
                            <button
                              type="button"
                              aria-label={`删除母题 ${motif.id}`}
                              onClick={() => onRemoveBgmMotif(motif.id)}
                              className="p-1 text-slate-500 hover:text-rose-400 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div>
                          <label
                            htmlFor={`motif-arch-${motif.id}`}
                            className="sr-only"
                          >
                            {motif.id} 内置声景原型
                          </label>
                          <select
                            id={`motif-arch-${motif.id}`}
                            aria-label={`${motif.id} 声景原型`}
                            value={motif.archetype}
                            onChange={(e) =>
                              onUpdateBgmMotif(motif.id, {
                                archetype: e.target.value as BgmProceduralArchetype,
                              })
                            }
                            className="w-full px-2 py-1 text-[11px] bg-[#0C1018] border border-[#222C3F] rounded text-slate-200"
                          >
                            {BGM_ARCHETYPE_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                内置兜底原型：{opt.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        {boundAudio ? (
                          <div className="flex items-center justify-between gap-1.5 px-2 py-1.5 bg-emerald-950/30 border border-emerald-500/40 rounded text-[11px]">
                            <div className="min-w-0 flex-1">
                              <div className="text-emerald-200 font-medium truncate">
                                {boundAudio.fileName}
                              </div>
                              <div className="text-emerald-300/80 font-mono tabular-nums">
                                {boundAudio.durationSec.toFixed(1)}s 真曲已绑定
                              </div>
                            </div>
                            <button
                              type="button"
                              aria-label={`移除母题 ${motif.id} 音频`}
                              onClick={() => onSetMotifAudioFile(motif.id, null)}
                              className="p-1 text-slate-400 hover:text-rose-400 shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="px-2 py-1 bg-[#0B0E14] border border-[#1C2332] rounded text-[11px] text-slate-400 truncate">
                            自动兜底：{archMeta.label}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            aria-label={
                              activeBgmPreviewKey === `motif:${motif.id}`
                                ? `停止试听母题 ${motif.id}`
                                : `试听母题 ${motif.id}`
                            }
                            onClick={() => handleToggleMotifPreview(motif)}
                            className={`flex items-center justify-center gap-1 px-2.5 py-1.5 text-[11px] font-medium border rounded transition-colors whitespace-nowrap shrink-0 ${
                              activeBgmPreviewKey === `motif:${motif.id}`
                                ? 'bg-emerald-900/65 text-emerald-100 border-emerald-400/70'
                                : 'bg-emerald-950/35 hover:bg-emerald-900/45 text-emerald-200 border-emerald-500/40'
                            }`}
                          >
                            {activeBgmPreviewKey === `motif:${motif.id}` ? (
                              <>
                                <Square className="w-3 h-3 fill-current" />
                                停止
                              </>
                            ) : (
                              <>
                                <Play className="w-3 h-3 fill-current" />
                                试听
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleCopyMotifPrompt(motif.id, motif.lyriaPromptEn)
                            }
                            className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 text-[11px] font-medium text-amber-200 bg-amber-950/35 hover:bg-amber-900/45 border border-amber-500/40 rounded transition-colors whitespace-nowrap"
                          >
                            {copiedMotifId === motif.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                已复制 {motif.id} 词
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                复制 Lyria 词
                              </>
                            )}
                          </button>

                          <label className="px-2 py-1.5 text-[11px] text-slate-200 bg-[#1B2230] hover:bg-[#252E42] border border-[#2C374F] rounded cursor-pointer whitespace-nowrap shrink-0">
                            选音频
                            <input
                              type="file"
                              accept="audio/*"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  stopBgmPreview();
                                  onSetMotifAudioFile(motif.id, f);
                                }
                                e.target.value = '';
                              }}
                              className="sr-only"
                            />
                          </label>

                          <button
                            type="button"
                            disabled={
                              bgmGenStatus.batchRunning ||
                              bgmGenStatus.generatingSlot !== null
                            }
                            onClick={() => {
                              stopBgmPreview();
                              onGenerateMotifViaLyriaApi(motif.id, motif.lyriaPromptEn, false);
                            }}
                            className="px-2 py-1.5 text-[11px] text-slate-300 bg-[#161D2B] hover:bg-[#202B40] border border-[#27354F] disabled:opacity-50 rounded flex items-center gap-1 whitespace-nowrap shrink-0"
                          >
                            <Sparkles className="w-3 h-3 text-blue-400" />
                            {bgmGenStatus.generatingSlot === motif.id
                              ? '生成中...'
                              : boundAudio
                              ? '重生成'
                              : 'API生成'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 子面板 2：时间轴多段自由排期与穿插表 (Interleaved Timeline Cues) */}
              <div className="flex flex-col gap-2 pt-2 border-t border-[#1A2232]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-slate-200">
                    2. 时间轴多段排期与穿插表（共 {resolvedBgmSegments.length} 段 · 支持任意母题跨幕重复穿插呼应）
                  </div>
                  <button
                    type="button"
                    onClick={onAddBgmCue}
                    className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-purple-200 bg-purple-950/40 hover:bg-purple-900/50 border border-purple-500/40 rounded transition-colors"
                  >
                    <Plus className="w-3 h-3 text-purple-300" />
                    新增穿插排期段
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  {resolvedBgmSegments.map((seg, idx) => {
                    const { cue } = seg;
                    return (
                      <div
                        key={cue.id}
                        className={`p-2 rounded border flex flex-col gap-2 text-xs ${
                          seg.isReprise
                            ? 'bg-purple-950/20 border-purple-500/35'
                            : 'bg-[#111622] border-[#20293B]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              #{idx + 1}
                            </span>
                            <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                              {formatNleTimecode(seg.startSec)}→{formatNleTimecode(seg.endSec)}
                            </span>
                            <span className="font-medium text-slate-100 truncate">
                              {cue.labelZh}
                            </span>
                            {seg.isReprise && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium bg-purple-950/70 text-purple-200 border border-purple-400/45 rounded">
                                <Repeat className="w-2.5 h-2.5" />
                                回旋穿插 (+{cue.sourceOffsetSec}s 新乐句切入)
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              aria-label={
                                activeBgmPreviewKey === `cue:${cue.id}`
                                  ? `停止试听排期段 #${idx + 1}`
                                  : idx === 0
                                  ? `试听排期段 #1 开篇`
                                  : `试听排期段 #${idx + 1} 交叉淡化交接`
                              }
                              onClick={() => handleToggleCuePreview(seg)}
                              className={`flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium border rounded transition-colors whitespace-nowrap ${
                                activeBgmPreviewKey === `cue:${cue.id}`
                                  ? 'bg-emerald-900/65 text-emerald-100 border-emerald-400/70'
                                  : 'bg-[#161E2E] hover:bg-[#1E2A40] text-emerald-200 border-[#283754]'
                              }`}
                            >
                              {activeBgmPreviewKey === `cue:${cue.id}` ? (
                                <>
                                  <Square className="w-2.5 h-2.5 fill-current" />
                                  停止
                                </>
                              ) : (
                                <>
                                  <Play className="w-2.5 h-2.5 fill-current" />
                                  {idx === 0 ? '听开篇' : '听交接'}
                                </>
                              )}
                            </button>
                            {effectiveBgmPlan.cues.length > 1 && (
                              <button
                                type="button"
                                aria-label={`删除排期段 #${idx + 1}`}
                                onClick={() => onRemoveBgmCue(cue.id)}
                                className="p-1 text-slate-500 hover:text-rose-400 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[11px]">
                          <select
                            aria-label={`排期段 #${idx + 1} 绑定母题`}
                            value={cue.motifId}
                            onChange={(e) =>
                              onUpdateBgmCue(cue.id, { motifId: e.target.value })
                            }
                            className="px-2 py-1 bg-[#0A0E15] border border-[#242E42] rounded text-slate-100"
                          >
                            {effectiveBgmPlan.motifs.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.id} · {m.name.slice(0, 14)}
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label={`排期段 #${idx + 1} 起始幕`}
                            value={String(cue.startActIndex)}
                            onChange={(e) =>
                              onUpdateBgmCue(cue.id, {
                                startActIndex: Number(e.target.value),
                              })
                            }
                            className="px-2 py-1 bg-[#0A0E15] border border-[#242E42] rounded text-slate-200"
                          >
                            {uniqueActs.map((actNum) => (
                              <option key={`s-${cue.id}-${actNum}`} value={String(actNum)}>
                                起：第 {actNum} 幕
                              </option>
                            ))}
                          </select>

                          <select
                            aria-label={`排期段 #${idx + 1} 结束幕`}
                            value={String(cue.endActIndex)}
                            onChange={(e) =>
                              onUpdateBgmCue(cue.id, {
                                endActIndex: Number(e.target.value),
                              })
                            }
                            className="px-2 py-1 bg-[#0A0E15] border border-[#242E42] rounded text-slate-200"
                          >
                            {uniqueActs
                              .filter((actNum) => actNum >= cue.startActIndex)
                              .map((actNum) => (
                                <option key={`e-${cue.id}-${actNum}`} value={String(actNum)}>
                                  止：第 {actNum} 幕
                                </option>
                              ))}
                          </select>

                          {idx === 0 ? (
                            <div className="px-2 py-1 bg-[#0A0E15] border border-[#1B2232] rounded text-slate-500 flex items-center">
                              片头直入 (0s)
                            </div>
                          ) : (
                            <select
                              aria-label={`排期段 #${idx + 1} 交叉淡化秒数`}
                              value={String(cue.crossfadeSec)}
                              onChange={(e) =>
                                onUpdateBgmCue(cue.id, {
                                  crossfadeSec: Number(e.target.value),
                                })
                              }
                              className="px-2 py-1 bg-[#0A0E15] border border-[#242E42] rounded text-slate-200"
                            >
                              <option value="1">淡化 1.0s</option>
                              <option value="1.5">淡化 1.5s</option>
                              <option value="2">淡化 2.0s</option>
                              <option value="2.5">淡化 2.5s</option>
                              <option value="3">淡化 3.0s</option>
                              <option value="4">淡化 4.0s</option>
                            </select>
                          )}

                          <select
                            aria-label={`排期段 #${idx + 1} 段落音量微调`}
                            value={String(cue.gainOffsetDb)}
                            onChange={(e) =>
                              onUpdateBgmCue(cue.id, {
                                gainOffsetDb: Number(e.target.value),
                              })
                            }
                            className="px-2 py-1 bg-[#0A0E15] border border-[#242E42] rounded text-slate-200"
                          >
                            <option value="-2">-2.0 dB (轻柔)</option>
                            <option value="-1">-1.0 dB (收敛)</option>
                            <option value="-0.5">-0.5 dB</option>
                            <option value="0">0.0 dB (基准)</option>
                            <option value="0.5">+0.5 dB</option>
                            <option value="1">+1.0 dB (推进)</option>
                            <option value="1.5">+1.5 dB (高潮)</option>
                            <option value="2">+2.0 dB (强奏)</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 可展开预览与补充微调全部母题 Lyria 3.5 不抢人声提示词 */}
              <div className="flex items-center justify-between pt-1 text-[11px]">
                <span className="text-slate-400">
                  全部母题已强制锁定「不抢人声铁律」：重低频与宽声场，禁人声吟唱与 1k-4kHz 尖锐独奏
                </span>
                <button
                  type="button"
                  onClick={() => setShowLyriaPromptsDetail((v) => !v)}
                  className="text-blue-300 hover:text-blue-200 underline underline-offset-2 whitespace-nowrap shrink-0 ml-2"
                >
                  {showLyriaPromptsDetail ? '收起母题英文提示词' : '预览/编辑全部母题英文提示词'}
                </button>
              </div>

              {showLyriaPromptsDetail && (
                <div className="flex flex-col gap-2 pt-1.5 border-t border-[#1C2332] text-[11px]">
                  <div>
                    <label
                      htmlFor="mediabin-lyria-custom-notes"
                      className="block text-slate-400 mb-1"
                    >
                      全局附加配乐微调指令（英文可选，自动注入所有母题提示词）
                    </label>
                    <input
                      id="mediabin-lyria-custom-notes"
                      type="text"
                      value={effectiveBgmPlan.customNotesEn || ''}
                      onChange={(e) =>
                        onRebuildBgmPlan({ customNotesEn: e.target.value })
                      }
                      placeholder="e.g., extra deep sub-bass warmth, slower gentle outro fade..."
                      className="w-full px-2.5 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100 placeholder:text-slate-500"
                    />
                  </div>
                  {effectiveBgmPlan.motifs.map((m) => (
                    <div key={`prompt-edit-${m.id}`} className="flex flex-col gap-1">
                      <label
                        htmlFor={`lyria-prompt-${m.id}`}
                        className="text-amber-300 font-semibold"
                      >
                        [{m.id}] {m.name}
                      </label>
                      <textarea
                        id={`lyria-prompt-${m.id}`}
                        rows={2}
                        value={m.lyriaPromptEn}
                        onChange={(e) =>
                          onUpdateBgmMotif(m.id, { lyriaPromptEn: e.target.value })
                        }
                        className="w-full p-2 bg-[#12161F] border border-[#1E2533] rounded font-mono text-[10px] text-slate-200 leading-relaxed"
                      />
                    </div>
                  ))}
                </div>
              )}

              {bgmGenStatus.error && (
                <div className="p-2.5 bg-amber-950/35 border border-amber-500/40 rounded text-[11px] text-amber-200 leading-relaxed">
                  {bgmGenStatus.error}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* 底部高密度表格：音画时长自动微变速对齐矩阵 */}
      <section className="p-5 bg-[#12161F] border border-[#1E2533] rounded-lg flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              音画切点对齐计算矩阵（成片有效总长 {totalEffectiveSec.toFixed(2)}s）
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              自动计算每个分镜的视频播放速率 (Playback Rate)，让画面切点精准贴合旁白呼吸节点
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#1E2533] text-slate-400">
                <th className="py-2.5 px-3 font-medium">镜头槽位</th>
                <th className="py-2.5 px-3 font-medium">章节与旁白摘要</th>
                <th className="py-2.5 px-3 font-medium text-right">剧本秒数</th>
                <th className="py-2.5 px-3 font-medium text-right">源画面切片</th>
                <th className="py-2.5 px-3 font-medium text-right">旁白节点时长</th>
                <th className="py-2.5 px-3 font-medium text-right">微变速倍率</th>
                <th className="py-2.5 px-3 font-medium text-right">成片时间码区间</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1A202D]">
              {alignmentPlans.map((plan, idx) => {
                const shot = project.shots[idx];
                const rateDiff = Math.abs(plan.playbackRate - 1);
                return (
                  <tr key={plan.shotId} className="hover:bg-[#161C28] transition-colors">
                    <td className="py-2.5 px-3 font-mono text-slate-200 tabular-nums whitespace-nowrap">
                      #{plan.globalIndex} [M{plan.actIndex}]
                    </td>
                    <td className="py-2.5 px-3 text-slate-300 max-w-md truncate">
                      {shot?.actTitle} — {shot?.narrationZh}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-400 tabular-nums">
                      {plan.scriptDurationSec.toFixed(2)}s
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-300 tabular-nums">
                      {plan.hasRealVideo ? `${plan.sourceVideoDurationSec.toFixed(2)}s` : '动态预演源'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums">
                      {plan.narrationDurationSec.toFixed(2)}s
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-semibold tabular-nums ${
                        rateDiff > 0.25 ? 'text-amber-300' : 'text-blue-300'
                      }`}
                    >
                      {plan.playbackRate.toFixed(2)}x
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                      {formatNleTimecode(plan.timelineStartSec)} → {formatNleTimecode(plan.timelineEndSec)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
