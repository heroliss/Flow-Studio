import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Clock,
  Download,
  FileText,
  Film,
  FolderOpen,
  HardDrive,
  Loader2,
  Mic,
  Music,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  AudioMediaItem,
  AudioMixPreset,
  ExtensionBridgeStatus,
  FlowProject,
  ProjectBgmPlan,
  ShotAlignmentPlan,
  VideoImportTopology,
  VideoMediaItem,
  Win11HubStatus,
  WorkspaceTab,
} from '../types/studio';
import { TtsSynthesisStatus } from '../engine/ttsNarrationSynthesizer';

export interface ProjectRenderedOutputRecord {
  mp4Path: string;
  fileName: string;
  folderName: string;
  fileSizeMb: number;
  modifiedAtMs: number;
}

interface ProjectPipelineCommandBarProps {
  project: FlowProject;
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  topology: VideoImportTopology;
  videoItems: VideoMediaItem[];
  narrationItems: AudioMediaItem[];
  bgmItem: AudioMediaItem | null;
  motifAudioMap: Record<string, AudioMediaItem>;
  effectiveBgmPlan: ProjectBgmPlan;
  alignmentPlans: ShotAlignmentPlan[];
  audioMix: AudioMixPreset;
  ttsStatus: TtsSynthesisStatus;
  extBridgeStatus: ExtensionBridgeStatus;
  win11HubStatus: Win11HubStatus;
  pipelineStage: 'idle' | 'harvesting' | 'synthesizing' | 'done' | 'error';
  pipelinePercent?: number;
  videoPersistStatus: 'idle' | 'saving' | 'saved';
  persistedVideoCount: number;
  renderedOutputs: ProjectRenderedOutputRecord[];
  onClearProjectVideos: () => void;
  onRescanProjectAudio: () => void;
  onOpenOutputPath: (targetPath?: string) => void;
}

function formatRelativeTimeZh(tsMs: number): string {
  if (!tsMs) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 60) return '刚刚';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  const d = new Date(tsMs);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

export const ProjectPipelineCommandBar: React.FC<ProjectPipelineCommandBarProps> = ({
  project,
  activeTab,
  onSelectTab,
  topology,
  videoItems,
  narrationItems,
  bgmItem,
  motifAudioMap,
  effectiveBgmPlan,
  alignmentPlans,
  audioMix,
  ttsStatus,
  extBridgeStatus,
  win11HubStatus,
  pipelineStage,
  pipelinePercent,
  videoPersistStatus,
  persistedVideoCount,
  renderedOutputs,
  onClearProjectVideos,
  onRescanProjectAudio,
  onOpenOutputPath,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const totalShots = project.shots.length;
  const totalActs = useMemo(
    () => new Set(project.shots.map((s) => s.actIndex)).size,
    [project.shots]
  );

  // 逐镜就绪度精确统计
  const shotStatusList = useMemo(() => {
    const hasFullNarration = narrationItems.some((n) => n.assignedShotId === 'full');
    const narByShot = new Set(
      narrationItems.map((n) => n.assignedShotId).filter((id): id is string => Boolean(id))
    );
    const vidNameById = new Map(videoItems.map((v) => [v.id, v.fileName]));

    return project.shots.map((shot, idx) => {
      const plan = alignmentPlans[idx];
      const hasVideo = Boolean(plan?.hasRealVideo);
      const hasVoice = hasFullNarration || narByShot.has(shot.id) || Boolean(narrationItems[idx]);
      const boundVideoName = plan?.videoItemId ? vidNameById.get(plan.videoItemId) || '' : '';
      return {
        shot,
        globalIndex: shot.globalIndex || idx + 1,
        hasVideo,
        hasVoice,
        effectiveDurationSec: plan?.effectiveDurationSec ?? shot.durationSec,
        timelineStartSec: plan?.timelineStartSec ?? 0,
        boundVideoName,
      };
    });
  }, [alignmentPlans, narrationItems, project.shots, videoItems]);

  const boundVideoShotCount = useMemo(
    () => shotStatusList.filter((s) => s.hasVideo).length,
    [shotStatusList]
  );
  const missingVideoShotIndices = useMemo(
    () => shotStatusList.filter((s) => !s.hasVideo).map((s) => s.globalIndex),
    [shotStatusList]
  );
  const readyVoiceShotCount = useMemo(
    () => shotStatusList.filter((s) => s.hasVoice).length,
    [shotStatusList]
  );

  const externalBgmFiles = useMemo(() => {
    const names = new Set<string>();
    if (bgmItem?.fileName) names.add(bgmItem.fileName);
    Object.values(motifAudioMap).forEach((m) => {
      if (m?.fileName) names.add(m.fileName);
    });
    return Array.from(names);
  }, [bgmItem, motifAudioMap]);

  const primaryNarrationName = useMemo(() => {
    if (narrationItems.length === 0) return '';
    const raw = narrationItems[0].fileName || '';
    return raw.replace(/\s*\[镜#\d+.*$/, '').trim() || raw;
  }, [narrationItems]);

  const isVoiceAllReady = totalShots > 0 && readyVoiceShotCount >= totalShots;
  const isBgmExternalReady = externalBgmFiles.length > 0;
  const isVideoAllReady = totalShots > 0 && boundVideoShotCount >= totalShots;
  const isHarvesting = extBridgeStatus.harvestRunning || pipelineStage === 'harvesting';
  const isSynthesizing = pipelineStage === 'synthesizing';
  const hasRenderedMaster = renderedOutputs.length > 0;

  // 当前进行到哪一步 + 下一步明确操作建议
  const currentProgressSummary = useMemo(() => {
    if (isHarvesting) {
      return {
        stepBadge: '第 3/4 步进行中',
        tone: 'blue' as const,
        headline: `正在从 Google Flow 跨页收片入仓（已就位 ${boundVideoShotCount}/${totalShots} 镜），每收完一镜自动落盘保存`,
        ctaLabel: '查看素材仓实时入仓',
        ctaTab: 'mediabin' as WorkspaceTab,
      };
    }
    if (isSynthesizing) {
      const pctStr = typeof pipelinePercent === 'number' ? ` ${Math.round(pipelinePercent)}%` : '';
      return {
        stepBadge: `第 4/4 步压制中${pctStr}`,
        tone: 'blue' as const,
        headline: `正在按当前混音参数（人声 ${audioMix.voiceGainDb >= 0 ? '+' : ''}${audioMix.voiceGainDb}dB / 配乐 ${audioMix.bgmBaseGainDb}dB）合成导出高清 MP4`,
        ctaLabel: '打开合成监视器看进度',
        ctaTab: 'synthesizer' as WorkspaceTab,
      };
    }
    if (isVideoAllReady && isVoiceAllReady && hasRenderedMaster) {
      const latest = renderedOutputs[0];
      return {
        stepBadge: '4/4 全部就绪 · 已出成片',
        tone: 'emerald' as const,
        headline: `全片 ${totalShots}/${totalShots} 镜视频与双轨音轨均已持久保存（刷新网页不丢失）· 最新成片：${latest.fileName} (${latest.fileSizeMb} MB)`,
        ctaLabel: activeTab === 'synthesizer' ? '直接在下方调音量重出成片' : '去调音量 / 字幕秒级重出成片 →',
        ctaTab: 'synthesizer' as WorkspaceTab,
      };
    }
    if (isVideoAllReady && isVoiceAllReady) {
      return {
        stepBadge: '第 3/4 步已完成 · 待导出成片',
        tone: 'emerald' as const,
        headline: `全部 ${totalShots} 镜视频、中文旁白与配乐已 100% 对位并本地持久保存，可立即试听混音并一键直出成片`,
        ctaLabel: '前往 04 试听并合成导出 →',
        ctaTab: 'synthesizer' as WorkspaceTab,
      };
    }
    if (boundVideoShotCount > 0 && boundVideoShotCount < totalShots) {
      const previewMissing = missingVideoShotIndices
        .slice(0, 6)
        .map((n) => `#${n}`)
        .join('、');
      const moreSuffix =
        missingVideoShotIndices.length > 6 ? ` 等 ${missingVideoShotIndices.length} 镜` : '';
      return {
        stepBadge: `第 3/4 步部分完成 (${boundVideoShotCount}/${totalShots} 镜)`,
        tone: 'amber' as const,
        headline: `已持久保存 ${boundVideoShotCount} 镜视频（F5 刷新不会丢），尚缺分镜：${previewMissing}${moreSuffix}`,
        ctaLabel: extBridgeStatus.connected ? '去 02 跨页补收缺失分镜 →' : '去 03 素材仓补齐视频 →',
        ctaTab: (extBridgeStatus.connected ? 'feeder' : 'mediabin') as WorkspaceTab,
      };
    }
    if (!isVoiceAllReady) {
      return {
        stepBadge: '当前在第 2/4 步 · 待准备音轨',
        tone: 'amber' as const,
        headline: ttsStatus.loading
          ? `正在合成中文旁白 (${ttsStatus.completed}/${ttsStatus.total})...`
          : `剧本共 ${totalShots} 镜 (${project.totalDurationSec}s) 已就绪；请先放入 auto_audio 自动挂载或一键合成中文旁白，再投喂/收割 Flow 视频`,
        ctaLabel: '前往 03 准备配音与配乐 →',
        ctaTab: 'mediabin' as WorkspaceTab,
      };
    }
    return {
      stepBadge: '当前在第 3/4 步 · 待导入/收割视频',
      tone: 'amber' as const,
      headline: `中文旁白 (${readyVoiceShotCount}/${totalShots} 段) 与配乐已就绪！下一步前往 Google Flow 生成/跨页收片，或在素材仓拖入本地 MP4`,
      ctaLabel: '前往 02 Flow 投喂与一键收片 →',
      ctaTab: 'feeder' as WorkspaceTab,
    };
  }, [
    activeTab,
    audioMix.bgmBaseGainDb,
    audioMix.voiceGainDb,
    boundVideoShotCount,
    extBridgeStatus.connected,
    hasRenderedMaster,
    isHarvesting,
    isSynthesizing,
    isVideoAllReady,
    isVoiceAllReady,
    missingVideoShotIndices,
    pipelinePercent,
    project.totalDurationSec,
    readyVoiceShotCount,
    renderedOutputs,
    totalShots,
    ttsStatus.completed,
    ttsStatus.loading,
    ttsStatus.total,
  ]);

  const topologyLabel =
    topology === 'per_shot'
      ? '逐镜 1:1 独立对位'
      : topology === 'per_act'
      ? '按幕连续长镜头切分'
      : '单条整轨长视频';

  return (
    <section
      aria-label="当前工程资源全景与制片进度总览"
      className="bg-[#0D121C] border-b border-[#1E283A] px-4 lg:px-6 py-2.5 text-xs select-none"
    >
      {/* 第一行：4步全流程可视化步进卡片 + 右侧详情展开开关 */}
      <div className="max-w-[1680px] mx-auto flex flex-col gap-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
          {/* Step 1: 剧本分镜 */}
          <button
            type="button"
            onClick={() => onSelectTab('ideation')}
            className={`text-left px-3 py-2 rounded-md border transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'ideation'
                ? 'bg-[#151E30] border-blue-500/60'
                : 'bg-[#111723] border-[#1E2738] hover:border-[#2E3C56]'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>① 剧本蓝图</span>
                <span className="px-1.5 py-0.2 rounded bg-emerald-950/70 border border-emerald-500/40 text-[10px] font-mono text-emerald-300">
                  已就绪
                </span>
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5" title={project.title}>
                {totalShots} 镜 · {totalActs} 章 · {project.totalDurationSec}s · {project.title}
              </div>
            </div>
          </button>

          {/* Step 2: 配音与配乐 */}
          <button
            type="button"
            onClick={() => onSelectTab('mediabin')}
            className={`text-left px-3 py-2 rounded-md border transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'mediabin'
                ? 'bg-[#151E30] border-blue-500/60'
                : 'bg-[#111723] border-[#1E2738] hover:border-[#2E3C56]'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                <Mic
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isVoiceAllReady ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                />
                <span>② 配音与配乐</span>
                {ttsStatus.loading ? (
                  <span className="px-1.5 py-0.2 rounded bg-blue-950/70 border border-blue-400/40 text-[10px] font-mono text-blue-200 flex items-center gap-1">
                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                    {ttsStatus.completed}/{ttsStatus.total}
                  </span>
                ) : isVoiceAllReady ? (
                  <span className="px-1.5 py-0.2 rounded bg-emerald-950/70 border border-emerald-500/40 text-[10px] font-mono text-emerald-300">
                    双轨就绪
                  </span>
                ) : (
                  <span className="px-1.5 py-0.2 rounded bg-amber-950/70 border border-amber-500/40 text-[10px] font-mono text-amber-300">
                    待挂载配音
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                旁白 {readyVoiceShotCount}/{totalShots} 段 ·{' '}
                {isBgmExternalReady
                  ? `独立配乐 (${externalBgmFiles.length} 轨)`
                  : `内置 ${effectiveBgmPlan.cues.length} 段交响`}
              </div>
            </div>
          </button>

          {/* Step 3: 视频素材入仓 + 本地持久化护盾 */}
          <button
            type="button"
            onClick={() =>
              onSelectTab(boundVideoShotCount === 0 && extBridgeStatus.connected ? 'feeder' : 'mediabin')
            }
            className={`text-left px-3 py-2 rounded-md border transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'feeder'
                ? 'bg-[#151E30] border-blue-500/60'
                : 'bg-[#111723] border-[#1E2738] hover:border-[#2E3C56]'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 font-semibold text-slate-100 flex-wrap">
                <Film
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isVideoAllReady
                      ? 'text-emerald-400'
                      : boundVideoShotCount > 0
                      ? 'text-amber-400'
                      : 'text-slate-400'
                  }`}
                />
                <span>③ 视频素材仓</span>
                <span
                  className={`px-1.5 py-0.2 rounded border text-[10px] font-mono ${
                    isHarvesting
                      ? 'bg-blue-950/70 border-blue-400/50 text-blue-200'
                      : isVideoAllReady
                      ? 'bg-emerald-950/70 border-emerald-500/40 text-emerald-300'
                      : boundVideoShotCount > 0
                      ? 'bg-amber-950/70 border-amber-500/40 text-amber-300'
                      : 'bg-slate-800/80 border-slate-600/50 text-slate-300'
                  }`}
                >
                  {isHarvesting
                    ? `收片中 ${boundVideoShotCount}/${totalShots}`
                    : `${boundVideoShotCount}/${totalShots} 镜`}
                </span>
                {videoItems.length > 0 && (
                  <span
                    title="所有导入或收割的视频均已自动写入本地磁盘持久仓与浏览器离线仓，F5 刷新网页或重启服务绝不丢失"
                    className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-mono border ${
                      videoPersistStatus === 'saving'
                        ? 'bg-blue-950/60 border-blue-400/40 text-blue-200'
                        : 'bg-emerald-950/55 border-emerald-500/35 text-emerald-300'
                    }`}
                  >
                    <HardDrive className="w-2.5 h-2.5" />
                    {videoPersistStatus === 'saving' ? '落盘中...' : '刷新不丢'}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                {videoItems.length === 0
                  ? extBridgeStatus.connected
                    ? '插件已连接 · 可在 02 一键收片或 03 拖入视频'
                    : '尚未导入视频 · 可在 02 收片或 03 拖入 MP4'
                  : isVideoAllReady
                  ? `已集齐 ${videoItems.length} 条原片 (${topologyLabel})`
                  : `已入仓 ${videoItems.length} 条 · 尚缺 ${missingVideoShotIndices.length} 镜`}
              </div>
            </div>
          </button>

          {/* Step 4: 混音与成片合成 */}
          <button
            type="button"
            onClick={() => onSelectTab('synthesizer')}
            className={`text-left px-3 py-2 rounded-md border transition-colors flex items-center justify-between gap-2 ${
              activeTab === 'synthesizer'
                ? 'bg-[#151E30] border-blue-500/60'
                : 'bg-[#111723] border-[#1E2738] hover:border-[#2E3C56]'
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 font-semibold text-slate-100">
                <Clapperboard
                  className={`w-3.5 h-3.5 shrink-0 ${
                    hasRenderedMaster
                      ? 'text-emerald-400'
                      : isVideoAllReady && isVoiceAllReady
                      ? 'text-cyan-400'
                      : 'text-slate-400'
                  }`}
                />
                <span>④ 混音与成片</span>
                {isSynthesizing ? (
                  <span className="px-1.5 py-0.2 rounded bg-blue-950/70 border border-blue-400/50 text-[10px] font-mono text-blue-200 flex items-center gap-1">
                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                    {typeof pipelinePercent === 'number' ? `${Math.round(pipelinePercent)}%` : '合成中'}
                  </span>
                ) : hasRenderedMaster ? (
                  <span className="px-1.5 py-0.2 rounded bg-emerald-950/70 border border-emerald-500/40 text-[10px] font-mono text-emerald-300">
                    已出 {renderedOutputs.length} 版成片
                  </span>
                ) : isVideoAllReady && isVoiceAllReady ? (
                  <span className="px-1.5 py-0.2 rounded bg-cyan-950/70 border border-cyan-500/40 text-[10px] font-mono text-cyan-300">
                    可立即出片
                  </span>
                ) : (
                  <span className="px-1.5 py-0.2 rounded bg-slate-800/80 border border-slate-600/50 text-[10px] font-mono text-slate-400">
                    待素材集齐
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-400 truncate mt-0.5 font-mono">
                人声 {audioMix.voiceGainDb >= 0 ? '+' : ''}
                {audioMix.voiceGainDb}dB · 配乐 {audioMix.bgmBaseGainDb}dB · 音效{' '}
                {audioMix.nativeVideoSfxVolumePercent ?? 100}%
              </div>
            </div>
          </button>
        </div>

        {/* 第二行：当前所处步骤明确结论 + 36格分镜微型就绪矩阵条 + 展开资源清单开关（中等宽度自动优雅换行不挤字） */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2 rounded-md bg-[#111724] border border-[#1E293D]">
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 min-w-0 sm:min-w-[420px] flex-1">
            <span
              className={`px-2 py-0.5 rounded font-mono font-bold text-[11px] whitespace-nowrap shrink-0 border ${
                currentProgressSummary.tone === 'emerald'
                  ? 'bg-emerald-950/70 border-emerald-500/45 text-emerald-300'
                  : currentProgressSummary.tone === 'blue'
                  ? 'bg-blue-950/70 border-blue-400/50 text-blue-200'
                  : 'bg-amber-950/70 border-amber-500/45 text-amber-300'
              }`}
            >
              {currentProgressSummary.stepBadge}
            </span>
            <span className="text-slate-200 leading-snug break-words min-w-0" title={currentProgressSummary.headline}>
              {currentProgressSummary.headline}
            </span>
          </div>

          {/* 36 格分镜音画就绪矩阵热力条 */}
          <div className="flex flex-wrap items-center gap-2 shrink-0 ml-auto">
            <div
              className="hidden sm:flex items-center gap-[2px] px-2 py-1 rounded bg-[#090D14] border border-[#1C2536] max-w-full overflow-x-auto"
              aria-label="逐镜音画就绪热力条"
            >
              {shotStatusList.map((st) => {
                const colorCls =
                  st.hasVideo && st.hasVoice
                    ? 'bg-emerald-400 hover:bg-emerald-300'
                    : st.hasVideo
                    ? 'bg-cyan-400 hover:bg-cyan-300'
                    : st.hasVoice
                    ? 'bg-amber-500/65 hover:bg-amber-400'
                    : 'bg-slate-700 hover:bg-slate-500';
                const tip = `镜 #${st.globalIndex} (${st.shot.actTitle}) · ${st.effectiveDurationSec.toFixed(
                  1
                )}s\n视频：${st.hasVideo ? st.boundVideoName || '已绑定' : '未入仓'}\n配音：${
                  st.hasVoice ? '已对齐' : '未挂载'
                }`;
                return (
                  <button
                    key={st.shot.id}
                    type="button"
                    title={tip}
                    onClick={() => onSelectTab(st.hasVideo ? 'synthesizer' : 'mediabin')}
                    className={`w-2 h-3.5 rounded-[1px] transition-transform hover:scale-y-125 ${colorCls}`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onSelectTab(currentProgressSummary.ctaTab)}
              className="px-2.5 py-1 rounded bg-blue-600/90 hover:bg-blue-500 text-white font-semibold text-[11px] whitespace-nowrap transition-colors"
            >
              {currentProgressSummary.ctaLabel}
            </button>

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="px-2.5 py-1 rounded bg-[#182235] hover:bg-[#212F49] border border-[#2C3E5E] text-slate-200 font-medium text-[11px] flex items-center gap-1 whitespace-nowrap"
            >
              <span>已就绪资源清单</span>
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* 第三区（可折叠）：三大核心资源与历史成片全景清单抽屉 */}
        {expanded && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 p-3 rounded-md bg-[#0A0E17] border border-[#223049]">
            {/* 卡片 1：视频素材与磁盘持久仓状态 */}
            <div className="p-3 rounded bg-[#101623] border border-[#1E2A40] flex flex-col justify-between gap-2.5">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-100 flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-emerald-400" />
                    视频素材与持久化状态
                  </span>
                  <span className="font-mono text-[11px] text-emerald-300">
                    {boundVideoShotCount}/{totalShots} 镜已对位
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 leading-relaxed">
                  <div>
                    · 导入拓扑：<span className="text-white font-medium">{topologyLabel}</span>（共{' '}
                    {videoItems.length} 个视频文件）
                  </div>
                  <div>
                    · 防刷新保护：
                    <span className="text-emerald-300 font-medium">
                      {videoItems.length > 0
                        ? `已本地持久保存 ${Math.max(persistedVideoCount, videoItems.length)} 条（F5 刷新/重启服务自动秒级恢复）`
                        : '导入或跨页收片后自动写入本地持久仓'}
                    </span>
                  </div>
                  {missingVideoShotIndices.length > 0 && (
                    <div className="text-amber-300 mt-0.5">
                      · 尚缺镜号：
                      {missingVideoShotIndices.map((n) => `#${n}`).join('、')}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1A2336]">
                <button
                  type="button"
                  onClick={() => onSelectTab('mediabin')}
                  className="px-2.5 py-1 rounded bg-[#1A263C] hover:bg-[#243554] text-blue-200 border border-blue-500/30 text-[11px] font-medium"
                >
                  管理分镜对位 (03)
                </button>
                {videoItems.length > 0 && (
                  <div>
                    {!confirmClear ? (
                      <button
                        type="button"
                        onClick={() => setConfirmClear(true)}
                        className="px-2 py-1 rounded bg-rose-950/40 hover:bg-rose-900/50 text-rose-300 border border-rose-500/30 text-[11px] flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        清空本工程缓存视频
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmClear(false);
                            onClearProjectVideos();
                          }}
                          className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-bold text-[11px]"
                        >
                          确认清空
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClear(false)}
                          className="px-2 py-1 rounded bg-slate-800 text-slate-300 text-[11px]"
                        >
                          取消
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 卡片 2：配音、配乐与实时混音台参数 */}
            <div className="p-3 rounded bg-[#101623] border border-[#1E2A40] flex flex-col justify-between gap-2.5">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-100 flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-blue-400" />
                    配音、配乐与当前混音音量
                  </span>
                  <button
                    type="button"
                    onClick={onRescanProjectAudio}
                    className="text-[11px] text-emerald-300 hover:text-emerald-200 underline"
                  >
                    重扫 auto_audio
                  </button>
                </div>
                <div className="text-[11px] text-slate-300 leading-relaxed">
                  <div className="truncate" title={primaryNarrationName}>
                    · 中文旁白：
                    {isVoiceAllReady ? (
                      <span className="text-emerald-300 font-medium">
                        已就绪 ({readyVoiceShotCount} 段 · {primaryNarrationName || '整轨声波切分'})
                      </span>
                    ) : (
                      <span className="text-amber-300">尚未挂载完整旁白</span>
                    )}
                  </div>
                  <div className="truncate" title={externalBgmFiles.join(', ')}>
                    · 背景配乐：
                    {isBgmExternalReady ? (
                      <span className="text-emerald-300 font-medium">
                        {externalBgmFiles[0]}
                        {externalBgmFiles.length > 1 ? ` 等 ${externalBgmFiles.length} 首` : ''}
                      </span>
                    ) : (
                      <span className="text-slate-300">
                        内置程序交响 ({effectiveBgmPlan.cues.length} 段章节母题)
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-cyan-200 mt-0.5">
                    · 混音增益：人声 {audioMix.voiceGainDb >= 0 ? '+' : ''}
                    {audioMix.voiceGainDb} dB | 配乐 {audioMix.bgmBaseGainDb} dB | 闪避 -
                    {audioMix.duckingDepthDb} dB | 原片音效 {audioMix.nativeVideoSfxVolumePercent ?? 100}%
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1A2336]">
                <button
                  type="button"
                  onClick={() => onSelectTab('synthesizer')}
                  className="px-2.5 py-1 rounded bg-emerald-700/80 hover:bg-emerald-600 text-white text-[11px] font-semibold flex items-center gap-1"
                >
                  <Sliders className="w-3 h-3" />
                  仅调音量 / 字幕并重新合成成片 (04)
                </button>
              </div>
            </div>

            {/* 卡片 3：本工程已生成成片记录（支持多版本对比与一键定位） */}
            <div className="p-3 rounded bg-[#101623] border border-[#1E2A40] flex flex-col justify-between gap-2.5">
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-100 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    本工程已导出成片 ({renderedOutputs.length})
                  </span>
                  {win11HubStatus.online && (
                    <button
                      type="button"
                      onClick={() => onOpenOutputPath(renderedOutputs[0]?.mp4Path)}
                      className="text-[11px] text-blue-300 hover:text-white flex items-center gap-1"
                    >
                      <FolderOpen className="w-3 h-3" />
                      打开 output 目录
                    </button>
                  )}
                </div>

                {renderedOutputs.length === 0 ? (
                  <div className="text-[11px] text-slate-400 py-2">
                    当前工程尚未在 output 目录检出已导出的成片 MP4；集齐音画后可在「04. 合成监视器与导出」一键直出。
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5 max-h-[96px] overflow-y-auto pr-1">
                    {renderedOutputs.slice(0, 3).map((out, i) => (
                      <div
                        key={out.mp4Path}
                        className="px-2 py-1 rounded bg-[#0B0F18] border border-[#1D283D] flex items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="text-slate-200 font-medium truncate" title={out.mp4Path}>
                            {i === 0 ? '★ 最新：' : `历史 #${i + 1}：`}
                            {out.fileName}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
                            <span>{out.fileSizeMb} MB</span>
                            <span>·</span>
                            <Clock className="w-2.5 h-2.5 inline" />
                            <span>{formatRelativeTimeZh(out.modifiedAtMs)}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            title="在 Windows 资源管理器中定位并高亮该成片"
                            onClick={() => onOpenOutputPath(out.mp4Path)}
                            className="px-1.5 py-0.5 rounded bg-[#18243A] hover:bg-[#243656] text-blue-200 border border-blue-500/30 text-[10px]"
                          >
                            定位
                          </button>
                          <a
                            href={`/api/hub/download-output-mp4?path=${encodeURIComponent(out.mp4Path)}`}
                            download={out.fileName}
                            title="通过浏览器另存下载该版 MP4"
                            className="px-1.5 py-0.5 rounded bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-200 border border-emerald-500/30 text-[10px] flex items-center gap-0.5"
                          >
                            <Download className="w-2.5 h-2.5" />
                            另存
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
