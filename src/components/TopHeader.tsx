import { FLOW_STUDIO_VERSION } from '../version';
import React, { useState } from 'react';
import { FolderOpen, Download, MessageSquareShare, RefreshCw, Cpu, Music } from 'lucide-react';
import { Win11HubStatus, WorkspaceTab } from '../types/studio';

export interface NavTabStatusBadge {
  text: string;
  tone: 'emerald' | 'amber' | 'blue' | 'slate';
}

interface TopHeaderProps {
  activeTab: WorkspaceTab;
  tabBadges?: Partial<Record<WorkspaceTab, NavTabStatusBadge>>;
  onSelectTab: (tab: WorkspaceTab) => void;
  onQuickJumpExport: () => void;
  win11HubStatus?: Win11HubStatus;
  onRefreshHubStatus?: () => void;
  onImportDownloadMedia?: (
    fileName: string,
    targetRole: 'narration_full' | 'bgm_M1' | 'bgm_M2' | 'video'
  ) => Promise<void>;
  onOpenOutputFolder?: () => void;
  onOpenAutoAudioFolder?: () => void;
  onReportToGemini?: () => void;
}

const NAV_ITEMS: { id: WorkspaceTab; label: string }[] = [
  { id: 'ideation', label: '01. 立项与预设编译' },
  { id: 'feeder', label: '02. Flow 极速投喂台' },
  { id: 'mediabin', label: '03. 素材仓与音画对齐' },
  { id: 'synthesizer', label: '04. 合成监视器与导出' },
];

export const TopHeader: React.FC<TopHeaderProps> = ({
  activeTab,
  tabBadges,
  onSelectTab,
  onQuickJumpExport,
  win11HubStatus,
  onRefreshHubStatus,
  onImportDownloadMedia,
  onOpenOutputFolder,
  onOpenAutoAudioFolder,
  onReportToGemini,
}) => {
  const [showDownloadsMenu, setShowDownloadsMenu] = useState(false);
  const [importingName, setImportingName] = useState<string | null>(null);

  const recentMedia = win11HubStatus?.recentDownloadsMedia || [];

  const handleQuickMount = async (
    fileName: string,
    role: 'narration_full' | 'bgm_M1' | 'bgm_M2' | 'video'
  ) => {
    if (!onImportDownloadMedia) return;
    setImportingName(`${fileName}:${role}`);
    try {
      await onImportDownloadMedia(fileName, role);
      setShowDownloadsMenu(false);
    } finally {
      setImportingName(null);
    }
  };

  return (
    <header className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 lg:px-6 py-2 2xl:py-1.5 min-h-14 bg-[#0E121A] border-b border-[#1E2533] shrink-0 z-30">
      {/* Zone 1: Brand + Win11 Native Hub Badge */}
      <div className="flex items-center gap-2.5 shrink-0">
        <a
          href="#studio-top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('ideation');
          }}
          className="text-base font-bold tracking-tight text-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
        >
          Flow Studio <span className="text-xs font-mono text-emerald-400">v{FLOW_STUDIO_VERSION}</span>
        </a>

        {win11HubStatus?.online && (
          <span
            title={
              win11HubStatus.ffmpegAvailable
                ? `Win11 本地 FFmpeg 已就绪 (${win11HubStatus.preferredEncoder}) · 输出目录: ${win11HubStatus.outputRootDir}`
                : '本地中枢在线，未检出系统 FFmpeg（将自动使用浏览器内置 1080p 录制器）'
            }
            className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono border ${
              win11HubStatus.ffmpegAvailable
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-950/40 border-amber-500/40 text-amber-300'
            }`}
          >
            <Cpu className="w-3 h-3" />
            {win11HubStatus.ffmpegAvailable
              ? `FFmpeg · ${win11HubStatus.preferredEncoder}`
              : '浏览器合成模式'}
          </span>
        )}
      </div>

      {/* Zone 2: 4 Single-line Navigation Links (auto full-width second row below 1536px so medium/sidepanel viewports never collide) */}
      <nav
        aria-label="主工作流导航"
        className="order-3 2xl:order-2 w-full 2xl:w-auto flex items-center justify-between sm:justify-start gap-3 sm:gap-5 border-t 2xl:border-t-0 border-[#181E2B] pt-1.5 2xl:pt-0 overflow-x-auto"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative py-1.5 2xl:py-2.5 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isActive
                  ? 'text-white after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-blue-500'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <span>{item.label}</span>
                {tabBadges?.[item.id] && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-mono border ${
                      tabBadges[item.id]!.tone === 'emerald'
                        ? 'bg-emerald-950/75 border-emerald-500/40 text-emerald-300'
                        : tabBadges[item.id]!.tone === 'blue'
                        ? 'bg-blue-950/75 border-blue-400/50 text-blue-200'
                        : tabBadges[item.id]!.tone === 'amber'
                        ? 'bg-amber-950/75 border-amber-500/40 text-amber-300'
                        : 'bg-slate-800/80 border-slate-600/45 text-slate-300'
                    }`}
                  >
                    {tabBadges[item.id]!.text}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Hub Quick Actions + Export */}
      <div className="order-2 2xl:order-3 flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 shrink-0">
        {win11HubStatus?.online && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                onRefreshHubStatus?.();
                setShowDownloadsMenu((v) => !v);
              }}
              title="一键挂载刚从 Gemini 聊天框下载到电脑 Downloads 目录的中文配音 (.wav) 或 Lyria 配乐 (.mp3)"
              className="px-2.5 py-1.5 text-xs font-medium text-emerald-200 bg-emerald-950/45 hover:bg-emerald-900/60 border border-emerald-500/40 rounded-md flex items-center gap-1 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>吸纳下载区音轨</span>
              {recentMedia.length > 0 && (
                <span className="px-1 rounded bg-emerald-500/25 text-[10px] font-mono">
                  {recentMedia.length}
                </span>
              )}
            </button>

            {showDownloadsMenu && (
              <div className="absolute right-0 mt-2 w-[380px] max-w-[92vw] bg-[#121722] border border-[#28354E] rounded-lg shadow-2xl p-3 flex flex-col gap-2 z-50">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    Downloads 最近音视频（免选文件一键入仓）
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRefreshHubStatus?.()}
                      className="text-blue-300 hover:text-white flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      刷新
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDownloadsMenu(false)}
                      className="text-slate-400 hover:text-white"
                    >
                      关闭
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  在 Gemini 对话框下载配音或 Lyria 配乐后，直接点下方对应槽位即可自动载入合成台：
                </p>

                {recentMedia.length === 0 ? (
                  <div className="py-4 text-center text-xs text-slate-500">
                    Downloads 目录暂无最近下载的音频或视频文件
                  </div>
                ) : (
                  <div className="max-h-64 overflow-y-auto flex flex-col gap-1.5 pr-1">
                    {recentMedia.map((m) => (
                      <div
                        key={m.fileName}
                        className="p-2 rounded bg-[#0B0E14] border border-[#1E273A] flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-200 font-medium truncate" title={m.fileName}>
                            {m.sourceDir === 'auto_audio' ? '🎵 [auto_audio] ' : ''}
                            {m.fileName}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400 shrink-0">
                            {(m.sizeBytes / (1024 * 1024)).toFixed(1)} MB
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {m.kind === 'audio' ? (
                            <>
                              <button
                                type="button"
                                disabled={Boolean(importingName)}
                                onClick={() => handleQuickMount(m.fileName, 'narration_full')}
                                className="px-2 py-0.5 rounded text-[11px] bg-emerald-700/80 hover:bg-emerald-600 text-white"
                              >
                                设为整轨旁白
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(importingName)}
                                onClick={() => handleQuickMount(m.fileName, 'bgm_M1')}
                                className="px-2 py-0.5 rounded text-[11px] bg-blue-700/80 hover:bg-blue-600 text-white"
                              >
                                设为配乐 M1(铺垫)
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(importingName)}
                                onClick={() => handleQuickMount(m.fileName, 'bgm_M2')}
                                className="px-2 py-0.5 rounded text-[11px] bg-amber-700/80 hover:bg-amber-600 text-white"
                              >
                                设为配乐 M2(高潮)
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={Boolean(importingName)}
                                onClick={() => handleQuickMount(m.fileName, 'video')}
                                className="px-2 py-0.5 rounded text-[11px] bg-blue-700/80 hover:bg-blue-600 text-white"
                              >
                                导入视频素材仓
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(importingName)}
                                onClick={() => handleQuickMount(m.fileName, 'bgm_M1')}
                                className="px-2 py-0.5 rounded text-[11px] bg-indigo-700/80 hover:bg-indigo-600 text-white"
                              >
                                提取音轨作配乐 M1
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {win11HubStatus?.online && onOpenAutoAudioFolder && (
          <button
            type="button"
            onClick={onOpenAutoAudioFolder}
            title="在 Windows 11 资源管理器中打开项目专属音轨自动挂载热目录 (auto_audio/) —— 放入配音或配乐即按文件名自动挂载！"
            className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-200 bg-[#112220] hover:bg-[#17302C] border border-emerald-500/35 rounded-md whitespace-nowrap"
          >
            <Music className="w-3.5 h-3.5 text-emerald-400" />
            <span>音轨自动仓</span>
          </button>
        )}

        {win11HubStatus?.online && onOpenOutputFolder && (
          <button
            type="button"
            onClick={onOpenOutputFolder}
            title="在 Windows 11 资源管理器中打开本地成片输出目录 (output/)"
            className="hidden md:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#161D2B] hover:bg-[#202B40] border border-[#293650] rounded-md whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
            <span>成片目录</span>
          </button>
        )}

        {onReportToGemini && (
          <button
            type="button"
            onClick={onReportToGemini}
            title="一键将当前工程状态与素材就绪度回填到 Gemini 网页聊天框"
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-blue-200 bg-blue-950/45 hover:bg-blue-900/60 border border-blue-500/40 rounded-md whitespace-nowrap"
          >
            <MessageSquareShare className="w-3.5 h-3.5" />
            <span>回传 Gemini</span>
          </button>
        )}

        <button
          type="button"
          onClick={onQuickJumpExport}
          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          合成预览与导出
        </button>
      </div>
    </header>
  );
};
