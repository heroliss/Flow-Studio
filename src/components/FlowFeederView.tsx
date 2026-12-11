import { FLOW_STUDIO_VERSION } from '../version';
import React, { useState, useMemo } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileJson,
  Layers,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  ArrowRight,
  Columns2,
  FileText,
  HelpCircle,
  Bot,
  Terminal,
  MousePointerClick,
  Workflow,
  PackageCheck,
  ScanSearch,
} from 'lucide-react';
import {
  AutoExportMode,
  ExtensionBridgeStatus,
  FlowActionType,
  FlowIngredient,
  FlowProject,
  FlowShot,
} from '../types/studio';
import { parseAndValidateProjectJson } from '../engine/promptCompiler';
import { compileLocalAutopilotBundle } from '../engine/localAutopilotGenerator';
import {
  UNIVERSAL_PLATFORM_PROFILES,
  TargetVideoPlatformId,
  buildUniversalChromeExtensionZip,
  buildAutomaVisualWorkflowJson,
} from '../engine/universalExtensionBuilder';
import {
  analyzeFlowDomXrayJson,
  DomXrayDiagnosisResult,
} from '../engine/domSnapshotAnalyzer';

interface FlowFeederViewProps {
  project: FlowProject;
  extBridgeStatus: ExtensionBridgeStatus;
  onUpdateProject: (next: FlowProject) => void;
  onGoToMediaBin: () => void;
  onTriggerExtensionAutoHarvest: (exportMode: AutoExportMode, alsoDownloadMp4: boolean) => void;
  onOneClickLocalFilesAutoComplete: (
    files: FileList | File[],
    exportMode: AutoExportMode
  ) => Promise<void>;
}

export const FlowFeederView: React.FC<FlowFeederViewProps> = ({
  project,
  extBridgeStatus,
  onUpdateProject,
  onGoToMediaBin,
  onTriggerExtensionAutoHarvest,
  onOneClickLocalFilesAutoComplete,
}) => {
  const [showJsonImporter, setShowJsonImporter] = useState(false);
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [compactSplitMode, setCompactSplitMode] = useState(false);
  const [stripIngTagOnCopy, setStripIngTagOnCopy] = useState(true);
  const [showFlowGuide, setShowFlowGuide] = useState(false);
  const [showAutopilotCenter, setShowAutopilotCenter] = useState(true);
  const [showDomXrayPanel, setShowDomXrayPanel] = useState(false);
  const [rawXrayInput, setRawXrayInput] = useState('');
  const [xrayDiagnosis, setXrayDiagnosis] = useState<DomXrayDiagnosisResult | null>(null);
  const [selectedPlatformId, setSelectedPlatformId] =
    useState<TargetVideoPlatformId>('google_flow');
  const [autoExportMode, setAutoExportMode] = useState<AutoExportMode>('both');
  const [alsoDownloadMp4, setAlsoDownloadMp4] = useState<boolean>(false);

  const selectedPlatform = useMemo(
    () =>
      UNIVERSAL_PLATFORM_PROFILES.find((p) => p.id === selectedPlatformId) ||
      UNIVERSAL_PLATFORM_PROFILES[0],
    [selectedPlatformId]
  );

  const autopilotBundle = useMemo(
    () => compileLocalAutopilotBundle(project),
    [project]
  );

  // 当前极速投喂器聚焦的镜头索引 (0-based)
  const [activeShotIdx, setActiveShotIdx] = useState(0);
  const [flashCopiedId, setFlashCopiedId] = useState<string | null>(null);

  const safeShotIdx = Math.min(Math.max(0, activeShotIdx), Math.max(0, project.shots.length - 1));
  const focusedShot = project.shots[safeShotIdx];

  const completedShotsCount = useMemo(
    () => project.shots.filter((s) => s.fedCompleted).length,
    [project.shots]
  );

  const actGroups = useMemo(() => {
    const map = new Map<number, FlowShot[]>();
    project.shots.forEach((shot) => {
      const list = map.get(shot.actIndex) || [];
      list.push(shot);
      map.set(shot.actIndex, list);
    });
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [project.shots]);

  const copyTextToClipboard = async (text: string, flashId: string) => {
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
    setFlashCopiedId(flashId);
    setTimeout(() => setFlashCopiedId(null), 1600);
  };

  // 自动清理内部 @ING_01 占位符，避免粘贴到中文版 flow.google.com 时残留无效标签文本
  const formatShotPromptForClipboard = (rawPrompt: string) => {
    if (!stripIngTagOnCopy) return rawPrompt;
    return rawPrompt
      .replace(/\bUsing\s+@ING_\d+\s*,\s*/gi, '')
      .replace(/@ING_\d+\s*/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
  };

  const handleCopyFullNarrationScript = async () => {
    const fullText = project.shots
      .map((s) => s.narrationZh.trim())
      .filter(Boolean)
      .join('\n\n');
    await copyTextToClipboard(fullText, 'copy-full-narration');
  };

  // 核心交互：极速连点复制当前英文 Prompt -> 标记已投喂 -> 自动跳至下一条镜头
  const handleRapidCopyAndAdvance = async () => {
    if (!focusedShot) return;
    await copyTextToClipboard(
      formatShotPromptForClipboard(focusedShot.flowPromptEn),
      `rapid-${focusedShot.id}`
    );

    const updatedShots = project.shots.map((s, idx) =>
      idx === safeShotIdx ? { ...s, fedCompleted: true } : s
    );
    onUpdateProject({
      ...project,
      shots: updatedShots,
    });

    if (safeShotIdx < project.shots.length - 1) {
      setActiveShotIdx(safeShotIdx + 1);
    }
  };

  const handleResetFeedProgress = () => {
    onUpdateProject({
      ...project,
      ingredients: project.ingredients.map((ing) => ({ ...ing, copied: false })),
      shots: project.shots.map((s) => ({ ...s, fedCompleted: false })),
    });
    setActiveShotIdx(0);
  };

  const handleParseAndImportJson = () => {
    const res = parseAndValidateProjectJson(rawJsonInput);
    if (!res.ok || !res.project) {
      setImportError(res.error || 'JSON 解析失败');
      setImportWarnings([]);
      return;
    }
    setImportError(null);
    setImportWarnings(res.warnings);
    onUpdateProject(res.project);
    setActiveShotIdx(0);
    setShowJsonImporter(false);
    setRawJsonInput('');
  };

  const handleUploadJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const res = parseAndValidateProjectJson(content);
      if (!res.ok || !res.project) {
        setImportError(res.error || 'JSON 文件格式无效');
        setShowJsonImporter(true);
        setRawJsonInput(content);
      } else {
        setImportError(null);
        setImportWarnings(res.warnings);
        onUpdateProject(res.project);
        setActiveShotIdx(0);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const triggerTextFileDownload = (fileName: string, content: string, mime = 'text/plain;charset=utf-8') => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadExtensionZip = () => {
    const zipBytes = buildUniversalChromeExtensionZip(
      project,
      xrayDiagnosis?.valid ? xrayDiagnosis.calibration : null
    );
    const blob = new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = xrayDiagnosis?.valid
      ? `FlowStudio_通用可视化Chrome侧边栏插件_v${FLOW_STUDIO_VERSION}_${xrayDiagnosis.calibration?.calibratedHost || '专属校准'}.zip`
      : `FlowStudio_通用可视化Chrome侧边栏插件_v${FLOW_STUDIO_VERSION}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAnalyzeDomXray = () => {
    setXrayDiagnosis(analyzeFlowDomXrayJson(rawXrayInput));
  };

  const handleDownloadAutomaWorkflow = () => {
    const jsonStr = buildAutomaVisualWorkflowJson(project, selectedPlatform);
    triggerTextFileDownload(
      `FlowStudio_${selectedPlatform.id}_可视化流程图.automa.json`,
      jsonStr,
      'application/json;charset=utf-8'
    );
  };

  const handleDownloadFullLocalCdpSuite = () => {
    // 依次触发下载本地 Playwright CDP 接管脚本 + Windows 启动器 + 免费配音生成器 + 旁白文稿
    const files: [string, string][] = [
      [autopilotBundle.windowsBatFileName, autopilotBundle.windowsBatContent],
      [autopilotBundle.playwrightMjsFileName, autopilotBundle.playwrightMjsContent],
      [autopilotBundle.ttsBatFileName, autopilotBundle.ttsBatContent],
      [autopilotBundle.narrationTxtFileName, autopilotBundle.narrationTxtContent],
    ];
    files.forEach(([name, text], index) => {
      setTimeout(() => {
        triggerTextFileDownload(name, text);
      }, index * 240);
    });
  };

  const handleDownloadProjectJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.replace(/[\\/:*?"<>|]/g, '_') || 'flow_project'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateIngredient = (id: string, patch: Partial<FlowIngredient>) => {
    onUpdateProject({
      ...project,
      ingredients: project.ingredients.map((ing) => (ing.id === id ? { ...ing, ...patch } : ing)),
    });
  };

  const addIngredient = () => {
    const nextNum = project.ingredients.length + 1;
    const newIng: FlowIngredient = {
      id: `ING_0${nextNum}`,
      name: `新增主体基准 ${nextNum}`,
      role: '视觉一致性参考',
      imagePromptEn: 'Detailed reference image generation prompt, clean studio lighting, no text.',
      notesZh: '跨镜外观固定特征描述',
    };
    onUpdateProject({
      ...project,
      ingredients: [...project.ingredients, newIng],
    });
  };

  const removeIngredient = (id: string) => {
    onUpdateProject({
      ...project,
      ingredients: project.ingredients.filter((i) => i.id !== id),
      shots: project.shots.map((s) => ({
        ...s,
        ingredientRefs: (s.ingredientRefs || []).filter((ref) => ref !== id),
      })),
    });
  };

  // 单镜多参考图切换（严格遵循 Google Flow 单次最多同时挂载 3 张 Ingredients 上限）
  const toggleShotIngredientRef = (shotId: string, ingId: string) => {
    const nextShots = project.shots.map((s) => {
      if (s.id !== shotId) return s;
      const current = s.ingredientRefs || [];
      if (current.includes(ingId)) {
        return { ...s, ingredientRefs: current.filter((r) => r !== ingId) };
      }
      if (current.length >= 3) {
        // 满 3 张时用新选替换最早一张，保证不突破 3 张硬上限
        return { ...s, ingredientRefs: [...current.slice(1), ingId] };
      }
      return { ...s, ingredientRefs: [...current, ingId] };
    });
    onUpdateProject({ ...project, shots: nextShots });
  };

  // 整幕（章节）一键同步绑定/解绑某张参考图（支持一幕组合 1~3 张不同参考图）
  const toggleActIngredientRef = (actNum: number, ingId: string) => {
    const actShots = project.shots.filter((s) => s.actIndex === actNum);
    const allHaveIt = actShots.every((s) => (s.ingredientRefs || []).includes(ingId));
    const nextShots = project.shots.map((s) => {
      if (s.actIndex !== actNum) return s;
      const current = s.ingredientRefs || [];
      if (allHaveIt) {
        return { ...s, ingredientRefs: current.filter((r) => r !== ingId) };
      }
      if (current.includes(ingId)) return s;
      if (current.length >= 3) {
        return { ...s, ingredientRefs: [...current.slice(1), ingId] };
      }
      return { ...s, ingredientRefs: [...current, ingId] };
    });
    onUpdateProject({ ...project, shots: nextShots });
  };

  const recomputeTotals = (shots: FlowShot[]): FlowProject => {
    const actCounters = new Map<number, number>();
    const indexed = shots.map((s, i) => {
      const nextInAct = (actCounters.get(s.actIndex) || 0) + 1;
      actCounters.set(s.actIndex, nextInAct);
      return { ...s, globalIndex: i + 1, shotIndexInAct: nextInAct };
    });
    const totalSec = indexed.reduce((acc, s) => acc + s.durationSec, 0);
    const words = indexed.reduce((acc, s) => acc + s.narrationZh.replace(/\s+/g, '').length, 0);
    return {
      ...project,
      shots: indexed,
      totalDurationSec: Math.round(totalSec * 10) / 10,
      estimatedWordCount: words,
    };
  };

  const updateShot = (shotId: string, patch: Partial<FlowShot>) => {
    const nextShots = project.shots.map((s) => {
      if (s.id !== shotId) return s;
      const merged = { ...s, ...patch };
      if (merged.flowAction === 'NEW_15S' && merged.durationSec > 15) merged.durationSec = 15;
      if (merged.flowAction === 'EXTEND_10S' && merged.durationSec > 10) merged.durationSec = 10;
      return merged;
    });
    onUpdateProject(recomputeTotals(nextShots));
  };

  const addShotToEnd = () => {
    const last = project.shots[project.shots.length - 1];
    const actIndex = last ? last.actIndex : 1;
    const shotIndexInAct = last ? last.shotIndexInAct + 1 : 1;
    const newShot: FlowShot = {
      id: `shot-${Date.now()}`,
      actIndex,
      shotIndexInAct,
      globalIndex: project.shots.length + 1,
      flowAction: 'EXTEND_10S',
      durationSec: 10,
      actTitle: last?.actTitle || `第 ${actIndex} 幕`,
      visualSummaryZh: '新增接续镜头画面动作说明',
      flowPromptEn: 'Omni Extend seamless continuation: continue smooth physical motion from previous frame, clean frame no text.',
      narrationZh: '新增镜头的中文旁白解说词。',
      ingredientRefs: project.ingredients[0] ? [project.ingredients[0].id] : [],
      cameraMovement: '稳定延续运镜',
    };
    onUpdateProject(recomputeTotals([...project.shots, newShot]));
    setActiveShotIdx(project.shots.length);
  };

  const insertExtendAfterShot = (anchorShotId: string) => {
    const idx = project.shots.findIndex((s) => s.id === anchorShotId);
    if (idx < 0) return;
    const anchor = project.shots[idx];
    const upgradedAnchor: FlowShot = {
      ...anchor,
      flowAction: anchor.flowAction === 'INDEPENDENT' ? 'NEW_15S' : anchor.flowAction,
      transitionToNext: 'cut',
    };
    const extendShot: FlowShot = {
      id: `shot-ext-${Date.now()}`,
      actIndex: anchor.actIndex,
      shotIndexInAct: anchor.shotIndexInAct + 1,
      globalIndex: anchor.globalIndex + 1,
      flowAction: 'EXTEND_10S',
      durationSec: 8,
      actTitle: anchor.actTitle,
      visualSummaryZh: `接续第 #${anchor.globalIndex} 镜尾帧连续推进（合为 15s+ 超长连贯镜头）`,
      flowPromptEn:
        'Omni Extend seamless continuation: smoothly continue the ongoing cellular/physical motion and camera trajectory from the final frame without scene cut, pure 3D spatial foley SFX, clean frame no text.',
      narrationZh: '在此填写接续后半段超长镜头的解说词。',
      ingredientRefs: [...(anchor.ingredientRefs || [])],
      cameraMovement: anchor.cameraMovement || '无缝延续运镜',
      shotScale: anchor.shotScale,
      rhythmGear: 'deep_long_take',
      transitionToNext: anchor.transitionToNext || 'cut',
    };
    const nextShots = [
      ...project.shots.slice(0, idx),
      upgradedAnchor,
      extendShot,
      ...project.shots.slice(idx + 1),
    ];
    onUpdateProject(recomputeTotals(nextShots));
    setActiveShotIdx(idx + 1);
  };

  const deleteShot = (shotId: string) => {
    if (project.shots.length <= 1) return;
    const nextShots = project.shots.filter((s) => s.id !== shotId);
    onUpdateProject(recomputeTotals(nextShots));
    setActiveShotIdx((prev) => Math.max(0, Math.min(prev, nextShots.length - 1)));
  };

  return (
    <div
      className={`flex flex-col gap-5 p-6 mx-auto w-full ${
        compactSplitMode ? 'max-w-[760px]' : 'max-w-[1600px]'
      }`}
    >
      {/* 顶部工程概览与 JSON 导入导出栏 */}
      <section className="flex flex-wrap items-center justify-between gap-4 p-4 bg-[#12161F] border border-[#1E2533] rounded-lg">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <input
              type="text"
              aria-label="当前工程标题"
              value={project.title}
              onChange={(e) => onUpdateProject({ ...project, title: e.target.value })}
              className="text-base font-bold text-white bg-transparent border-b border-transparent hover:border-slate-600 focus:border-blue-500 focus:outline-none truncate w-full sm:w-[420px]"
            />
          </div>
          <div className="text-xs text-slate-400 mt-1 tabular-nums">
            <span>共 {actGroups.length} 幕</span>
            <span className="mx-1.5">·</span>
            <span>{project.shots.length} 条镜头指令</span>
            <span className="mx-1.5">·</span>
            <span>总时长 {project.totalDurationSec}s</span>
            <span className="mx-1.5">·</span>
            <span>旁白 {project.estimatedWordCount} 字</span>
            <span className="mx-1.5">·</span>
            <span>已投喂 {completedShotsCount}/{project.shots.length}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCompactSplitMode((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
              compactSplitMode
                ? 'bg-blue-600/20 text-blue-300 border-blue-500/50'
                : 'bg-[#181E2B] text-slate-300 border-[#283146] hover:text-white'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            {compactSplitMode ? '退出左半屏紧凑布局' : '半屏分屏投喂布局'}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowJsonImporter((v) => !v);
              if (!showJsonImporter) {
                setRawJsonInput(JSON.stringify(project, null, 2));
              }
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#181E2B] hover:bg-[#222B3D] border border-[#283146] rounded-md transition-colors whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5 text-blue-400" />
            粘贴 / 编辑 JSON
          </button>

          <label className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#181E2B] hover:bg-[#222B3D] border border-[#283146] rounded-md transition-colors cursor-pointer whitespace-nowrap">
            <Upload className="w-3.5 h-3.5 text-slate-400" />
            导入 .json 文件
            <input
              type="file"
              accept=".json,application/json,text/plain"
              onChange={handleUploadJsonFile}
              className="sr-only"
            />
          </label>

          <button
            type="button"
            onClick={handleCopyFullNarrationScript}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-300 bg-emerald-950/35 hover:bg-emerald-900/45 border border-emerald-500/40 rounded-md transition-colors whitespace-nowrap"
          >
            {flashCopiedId === 'copy-full-narration' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                已复制全片配音稿
              </>
            ) : (
              <>
                <FileText className="w-3.5 h-3.5" />
                复制全片配音文案
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowAutopilotCenter((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap ${
              showAutopilotCenter
                ? 'bg-blue-600 text-white border-blue-400'
                : 'bg-blue-950/40 text-blue-300 border-blue-500/45 hover:bg-blue-900/50'
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            {showAutopilotCenter ? '收起通用可视化自动化舱' : '通用可视化自动化舱'}
          </button>

          <button
            type="button"
            onClick={() => setShowFlowGuide((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-200 bg-amber-950/30 hover:bg-amber-900/40 border border-amber-500/40 rounded-md transition-colors whitespace-nowrap"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {showFlowGuide ? '收起手动分屏教程' : '手动分屏教程'}
          </button>

          <button
            type="button"
            onClick={handleDownloadProjectJson}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#181E2B] hover:bg-[#222B3D] border border-[#283146] rounded-md transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-slate-400" />
            备份 JSON
          </button>
        </div>
      </section>

      {/* 通用多平台可视化自动化中心：可视化 Chrome 侧边栏插件 (.zip) + Automa 无代码流程图 + 本地 CDP 套件 */}
      {showAutopilotCenter && (
        <section
          aria-label="通用多平台可视化自动化工作流中心"
          className="p-5 bg-[#101726] border border-blue-500/55 rounded-lg flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-blue-400 shrink-0" />
                通用多平台可视化自动化中心（免敲代码 · 鼠标点选自适应任意 AI 视频网站）
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                不再局限于单一平台或命令行：选择目标视频平台即可预览自动化流水线，推荐直接下载<strong>「通用可视化 Chrome 侧边栏插件」</strong>（装一次永久通用于 Google Flow、即梦、可灵、海螺、Vidu 等所有网页）。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAutopilotCenter(false)}
              className="text-xs text-slate-400 hover:text-slate-200 whitespace-nowrap shrink-0"
            >
              收起面板
            </button>
          </div>

          {/* 多平台可视化选择器 */}
          <div className="flex flex-col gap-2.5 p-3.5 bg-[#0A0E17] border border-[#1E2A42] rounded-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                目标 AI 视频生成平台切换（中/英文提示词与续写策略自动适配）：
              </span>
              <span className="text-[11px] font-mono text-blue-300">
                {selectedPlatform.domainHint}
              </span>
            </div>

            <div role="tablist" aria-label="目标 AI 视频平台选择" className="flex flex-wrap gap-2">
              {UNIVERSAL_PLATFORM_PROFILES.map((plat) => {
                const active = plat.id === selectedPlatform.id;
                return (
                  <button
                    key={plat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedPlatformId(plat.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors ${
                      active
                        ? 'bg-blue-600 text-white border-blue-400'
                        : 'bg-[#131A29] text-slate-300 border-[#25324D] hover:border-slate-500 hover:text-white'
                    }`}
                  >
                    {plat.name}
                  </button>
                );
              })}
            </div>

            {/* 可视化四步流程图积木预览 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2 pt-1 text-xs">
              <div className="p-2.5 bg-[#111827] border border-[#1F2B42] rounded flex flex-col gap-1">
                <span className="font-mono text-[11px] text-blue-300">节点 01 · 复用已登录网页</span>
                <span className="text-slate-200 font-medium">直连 {selectedPlatform.name}</span>
                <span className="text-[11px] text-slate-400">复用当前浏览器账号，零封号/扫码风控</span>
              </div>
              <div className="p-2.5 bg-[#111827] border border-[#1F2B42] rounded flex flex-col gap-1">
                <span className="font-mono text-[11px] text-amber-300">节点 02 · 视觉点选学习</span>
                <span className="text-slate-200 font-medium">鼠标点一下记住按钮</span>
                <span className="text-[11px] text-slate-400">锁定 {selectedPlatform.defaultInputHint}</span>
              </div>
              <div className="p-2.5 bg-[#111827] border border-[#1F2B42] rounded flex flex-col gap-1">
                <span className="font-mono text-[11px] text-emerald-300">节点 03 · 循环注入剧本</span>
                <span className="text-slate-200 font-medium">
                  自动排队 {project.shots.length} 条分镜
                </span>
                <span className="text-[11px] text-slate-400">
                  {['jimeng', 'kling', 'hailuo', 'vidu'].includes(selectedPlatform.id)
                    ? '自动切换中文具象画面描述词投喂'
                    : '自动清洗标签并以英文专业指令投喂'}
                </span>
              </div>
              <div className="p-2.5 bg-[#111827] border border-[#1F2B42] rounded flex flex-col gap-1">
                <span className="font-mono text-[11px] text-purple-300">节点 04 · 渲染监测与续接</span>
                <span className="text-slate-200 font-medium">
                  {selectedPlatform.supportsExtend ? '自动识别新视频并点击延长' : '侦测生成完毕自动发下一镜'}
                </span>
                <span className="text-[11px] text-slate-400">{selectedPlatform.workflowTip}</span>
              </div>
            </div>
          </div>

          {/* 三大自动化落地形态卡片（按可视化易用性与通用性排序） */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 形态一：最推荐 · 独立可视化 Chrome 侧边栏扩展插件 (.zip) */}
            <div className="p-4 bg-[#0A0E17] border border-blue-500/60 rounded-lg flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-300 flex items-center gap-1.5 min-w-0 truncate">
                    <MousePointerClick className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">形态一（最推荐 · 以声定画全自动枢纽版 v{FLOW_STUDIO_VERSION}）</span>
                  </span>
                  <span className="text-[11px] font-mono text-emerald-300 whitespace-nowrap shrink-0">
                    防403实时续签直传
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  <strong>全新 v{FLOW_STUDIO_VERSION} 以声定画全自动闭环版：</strong>针对 Google Flow 画布 60 秒短效临时签名链接，新增<strong>逐幕拉流前实时重唤醒最新签名流 + 跨域免 Cookie 防 403 拉流 + 逐幕即时落盘断点续收</strong>，以 2MB 分片跨页直传回本工作台自动完成音画对齐与高清成片合成下载！已跑完的页面覆盖升级 v4.1 后无需重跑，点下方一键收片即可直接出成片。
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={handleDownloadExtensionZip}
                  className="w-full py-2.5 px-3 text-xs font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-md flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <PackageCheck className="w-4 h-4" />
                  {xrayDiagnosis?.valid
                    ? `下载已注入 X光校准指纹的 v${FLOW_STUDIO_VERSION} 专属插件 (.zip)`
                    : `一键下载防403全自动收片合成版 Chrome 插件 v${FLOW_STUDIO_VERSION} (.zip)`}
                </button>
                <button
                  type="button"
                  onClick={() => setShowDomXrayPanel((v) => !v)}
                  className="w-full py-1.5 px-2.5 text-xs font-medium text-indigo-200 bg-indigo-950/50 hover:bg-indigo-900/60 border border-indigo-500/45 rounded-md flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <ScanSearch className="w-3.5 h-3.5 text-indigo-300" />
                  {showDomXrayPanel ? '收起黑匣子故障诊断与 DOM 校准舱' : '打开黑匣子故障诊断与 1:1 DOM 校准舱'}
                </button>
              </div>
            </div>

            {/* 形态二：开源无代码可视化画布 RPA 平台 (Automa .json) */}
            <div className="p-4 bg-[#0A0E17] border border-[#23304A] rounded-lg flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Workflow className="w-3.5 h-3.5" />
                    形态二（现成无代码拖拽画布 RPA）
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">Automa 流程图</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  如果您喜欢成熟的<strong>无代码拖拽连线 RPA 平台</strong>（如 Chrome 商店免费的 <strong>Automa</strong> 插件），点击下方即可导出针对「{selectedPlatform.name}」编译好的可视化节点流程图文件，拖入 Automa 即可在画布上自由编辑每个点击与等待节点！
                </p>
              </div>

              <button
                type="button"
                onClick={handleDownloadAutomaWorkflow}
                className="w-full py-2.5 px-3 text-xs font-bold text-amber-100 bg-amber-700/80 hover:bg-amber-600 border border-amber-500/50 rounded-md flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                导出 {selectedPlatform.name.split(' ')[0]} 可视化流程图 (.automa.json)
              </button>
            </div>

            {/* 形态三：本地电脑无人值守 Playwright 进程接管 + 一键免费 BBC 配音合成 */}
            <div className="p-4 bg-[#0A0E17] border border-[#23304A] rounded-lg flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5" />
                    形态三（本地进程接管 + 免费生成配音）
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">Playwright + TTS</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  适合电脑端批量挂机与配音合成：下载后双击 <code className="text-emerald-300">generate_bbc_voiceover.bat</code> 可<strong>10 秒免费合成整条 3分30秒 BBC 沉稳男声配音 MP3</strong>；双击 <code className="text-slate-200">start_chrome_autopilot.bat</code> 可通过 9222 端口后台操控本地 Chrome。
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadFullLocalCdpSuite}
                  className="flex-1 py-2.5 px-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-md flex items-center justify-center gap-1 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  下载本地套件 + 免费配音器
                </button>
                <button
                  type="button"
                  title="免安装临时在网页内呼出悬浮窗"
                  onClick={() =>
                    copyTextToClipboard(autopilotBundle.consoleSnippetContent, 'copy-f12-bot')
                  }
                  className="py-2.5 px-2.5 text-xs font-medium text-slate-200 bg-[#182032] hover:bg-[#222D45] border border-[#2B3957] rounded-md whitespace-nowrap"
                >
                  {flashCopiedId === 'copy-f12-bot' ? '已复制代码' : 'F12 快捷码'}
                </button>
              </div>
            </div>
          </div>

          {/* 📦 黑匣子故障诊断 + 网页现场 DOM X光快照解析与 1:1 定制校准舱 */}
          {showDomXrayPanel && (
            <div
              aria-label="网页 DOM X光快照诊断与校准舱"
              className="p-4 bg-[#0B1020] border border-indigo-500/55 rounded-lg flex flex-col gap-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-indigo-200 flex items-center gap-1.5">
                    <ScanSearch className="w-4 h-4 text-indigo-400" />
                    黑匣子故障精确定位 & 1:1 校准舱：粘贴侧边栏导出的「📦 黑匣子故障诊断包 / DOM X光快照 JSON」
                  </div>
                  <p className="text-slate-400 mt-0.5">
                    遇到任何卡点时，点击侧边栏顶部（或报错恢复横幅内）的「📦 复制黑匣子故障诊断包」，粘贴到下方即可秒级看清卡在第几步、报错根因、修复处方及全程时间轴日志！
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDomXrayPanel(false)}
                  className="text-slate-400 hover:text-white"
                >
                  关闭
                </button>
              </div>

              <textarea
                aria-label="网页 DOM X光快照 JSON 输入框"
                rows={4}
                value={rawXrayInput}
                onChange={(e) => setRawXrayInput(e.target.value)}
                placeholder={`在此粘贴从 Chrome 侧边栏 v${FLOW_STUDIO_VERSION} 点击「一键复制黑匣子故障诊断包」得到的 JSON ("schema": "flow_dom_xray_v3"...)`}
                className="w-full p-2.5 font-mono text-xs text-slate-200 bg-[#070A12] border border-[#24304D] rounded focus:border-indigo-400 focus:outline-none"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAnalyzeDomXray}
                  className="px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-md whitespace-nowrap"
                >
                  立即解析黑匣子断点根因并生成 1:1 校准参数
                </button>
                {xrayDiagnosis?.valid && (
                  <button
                    type="button"
                    onClick={handleDownloadExtensionZip}
                    className="px-3.5 py-2 text-xs font-bold text-emerald-100 bg-emerald-700 hover:bg-emerald-600 border border-emerald-400/50 rounded-md whitespace-nowrap"
                  >
                    下载已烤入该网页专属特征的定制 v{FLOW_STUDIO_VERSION} 插件 (.zip)
                  </button>
                )}
              </div>

              {xrayDiagnosis && !xrayDiagnosis.valid && (
                <div className="p-2.5 bg-red-950/40 border border-red-500/40 text-red-200 rounded">
                  {xrayDiagnosis.error}
                </div>
              )}

              {xrayDiagnosis && xrayDiagnosis.valid && (
                <div className="flex flex-col gap-3">
                  {/* 黑匣子故障精确定位与处方卡（当诊断包内携带最近一次拦截现场时自动展示） */}
                  {xrayDiagnosis.pinpointFault && (
                    <div
                      aria-label="黑匣子故障根因精确定位卡"
                      className="p-3.5 bg-rose-950/35 border border-rose-500/55 rounded-lg flex flex-col gap-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold text-rose-200 text-xs flex items-center gap-2">
                          <span>🛑 黑匣子断点精确定位：{xrayDiagnosis.pinpointFault.itemLabel}</span>
                          <span className="px-2 py-0.5 font-mono text-[11px] bg-rose-900/70 border border-rose-400/50 text-rose-100 rounded">
                            {xrayDiagnosis.pinpointFault.stageBadge}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-[11px]">
                          {xrayDiagnosis.pinpointFault.checkpointBadge && (
                            <span className="px-2 py-0.5 bg-sky-950/70 border border-sky-500/40 text-sky-200 rounded">
                              {xrayDiagnosis.pinpointFault.checkpointBadge}
                            </span>
                          )}
                          <span className="px-2 py-0.5 bg-rose-950 border border-rose-400/50 text-rose-300 rounded">
                            {xrayDiagnosis.pinpointFault.errorCode}
                          </span>
                        </div>
                      </div>
                      <p className="text-rose-100 leading-relaxed">
                        <strong>根因判定：</strong>{xrayDiagnosis.pinpointFault.rootCauseSummary}
                      </p>
                      <div className="p-2.5 bg-[#090D18] border border-rose-500/30 rounded flex flex-col gap-1 text-amber-100">
                        <div className="font-bold text-amber-300">💡 现场不断流自愈修复步骤：</div>
                        <ol className="list-decimal list-inside space-y-1 text-slate-200">
                          {xrayDiagnosis.pinpointFault.actionableFixSteps.map((step, sIdx) => (
                            <li key={sIdx}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 bg-[#080C16] border border-[#1E2B48] rounded">
                    <div className="flex flex-col gap-1.5 text-slate-300">
                      <div className="font-bold text-indigo-300">现场真实控件特征提取结果：</div>
                      <div><strong className="text-slate-100">主输入框：</strong>{xrayDiagnosis.identifiedRoles.inputDesc}</div>
                      <div><strong className="text-slate-100">最右侧发送键：</strong>{xrayDiagnosis.identifiedRoles.submitDesc}</div>
                      <div><strong className="text-slate-100">模式胶囊：</strong>{xrayDiagnosis.identifiedRoles.modeCapsuleDesc}</div>
                      <div><strong className="text-slate-100">参考图 [+] 键：</strong>{xrayDiagnosis.identifiedRoles.plusBtnDesc}</div>
                      <div><strong className="text-slate-100">当前展开浮层：</strong>{xrayDiagnosis.identifiedRoles.openPopoverDesc}</div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <div className="font-bold text-emerald-300">零瞎猜自动体检结论：</div>
                      {xrayDiagnosis.findings.map((f, idx) => (
                        <div
                          key={idx}
                          className={`p-2 rounded border ${
                            f.level === 'error'
                              ? 'bg-red-950/35 border-red-500/40 text-red-200'
                              : f.level === 'warn'
                              ? 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                              : 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200'
                          }`}
                        >
                          {f.text}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 黑匣子全程时间轴日志回放 */}
                  {xrayDiagnosis.mergedTimeline && xrayDiagnosis.mergedTimeline.length > 0 && (
                    <div className="p-3 bg-[#060911] border border-[#1B263E] rounded flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sky-300">
                          📜 黑匣子执行时间轴回放（最近 {xrayDiagnosis.mergedTimeline.length} 条真实轨迹）
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          Agent v{xrayDiagnosis.report?.agentVersion || '3.x'}
                        </span>
                      </div>
                      <div className="max-h-40 overflow-y-auto font-mono text-[11px] leading-relaxed text-slate-300 space-y-0.5 pr-1">
                        {xrayDiagnosis.mergedTimeline.map((line, lIdx) => (
                          <div
                            key={lIdx}
                            className={
                              line.includes('[ERR]') || line.includes('❌') || line.includes('🛑')
                                ? 'text-rose-300 font-semibold'
                                : line.includes('[WARN]') || line.includes('⚠️')
                                ? 'text-amber-300'
                                : line.includes('[OK]') || line.includes('✅') || line.includes('🎉')
                                ? 'text-emerald-300'
                                : 'text-slate-300'
                            }
                          >
                            {line}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* v4.0 跑完后续全程一键全自动闭环舱：免手动下载拖入，一键跨页收片 / 本地选片直通合成导出 */}
          <div
            aria-label="全自动收片与合成导出闭环直通舱"
            className="p-4 bg-[#0B1220] border border-emerald-500/45 rounded-lg flex flex-col gap-3 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-white">
                  断点续跑完成后：后续全程一键全自动收片 → 音画对齐 → 合成导出成片
                </div>
                <p className="text-slate-300 mt-0.5">
                  无需逐条下载拖片或切页点按钮：已升级 v{FLOW_STUDIO_VERSION} 插件可实时续签跨页拉取 Google Flow 画布全部成片（防 60s 签名过期 403，逐幕落盘断点续收）并自动合成下载；若您已把 MP4 下载在电脑上，也可点右侧按钮一次选完自动合成导出。
                </p>
              </div>
              <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                {extBridgeStatus.connected
                  ? `插件桥已就绪 v${extBridgeStatus.version} · ${
                      extBridgeStatus.hasFlowTab ? '已检测到 Google Flow 标签页' : '请保持 Flow 标签页打开'
                    }`
                  : `待连接 v${FLOW_STUDIO_VERSION} 插件跨页直通桥（支持右侧本地一键全自动兜底）`}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-slate-300">
                  <span className="whitespace-nowrap">自动导出内容：</span>
                  <select
                    aria-label="全自动合成导出模式"
                    value={autoExportMode}
                    onChange={(e) => setAutoExportMode(e.target.value as AutoExportMode)}
                    className="px-2.5 py-1.5 text-xs bg-[#070B14] border border-[#24324D] rounded text-slate-100"
                  >
                    <option value="both">全套导出：母带 WAV+SRT+JSON + 录制全片高清视频</option>
                    <option value="pro_bundle">极速母带三件套：混音 WAV + 精准 SRT + 工程 JSON</option>
                    <option value="video_only">仅浏览器录制导出合成高清视频</option>
                  </select>
                </label>

                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={alsoDownloadMp4}
                    onChange={(e) => setAlsoDownloadMp4(e.target.checked)}
                    className="accent-emerald-500 rounded"
                  />
                  收片时顺带保存原画 MP4 到本地
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={extBridgeStatus.harvestRunning}
                  onClick={() => onTriggerExtensionAutoHarvest(autoExportMode, alsoDownloadMp4)}
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  {extBridgeStatus.harvestRunning
                    ? '正在从 Google Flow 全自动收片回传...'
                    : '从已打开的 Google Flow 全自动收片并合成导出'}
                </button>

                <label className="px-3.5 py-2 text-xs font-semibold text-slate-100 bg-[#172236] hover:bg-[#20304C] border border-[#2E4268] rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0">
                  选本地视频一键全自动完成对齐+合成+导出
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
            </div>
          </div>

          {/* v4.1 全片贯通 + 防403全自动收片回传合成导出 5 步闭环说明 */}
          <div className="p-3.5 bg-[#0A0E17] border border-[#1E2A42] rounded-lg flex flex-col gap-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-100">
                Google Flow v{FLOW_STUDIO_VERSION}（全片自动跑完 → 防403实时续签收片回传 → 自动音画对齐与合成导出成片）使用说明：
              </span>
              <span className="text-[11px] text-emerald-300 font-mono">
                注意：运行前请先关闭 Google Flow 网页的 F12 窗口，让 CDP 硬件真鼠标独占生效
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-2 text-slate-300 leading-relaxed">
              <div className="p-2.5 bg-[#111827] border border-[#1F2B42] rounded">
                <div className="font-bold text-blue-300 mb-1">1. 覆盖升级 v{FLOW_STUDIO_VERSION} 免重跑</div>
                加载 chrome-extension-v5 或解压 v{FLOW_STUDIO_VERSION} 覆盖原插件目录，在 <code className="text-slate-100">chrome://extensions</code> 点刷新 ↻；已跑完的 18 镜无需重新生成。
              </div>
              <div className="p-2.5 bg-[#111827] border border-[#1F2B42] rounded">
                <div className="font-bold text-emerald-300 mb-1">2. 一键跨页自动收片</div>
                直接点击上方（或侧边栏底部）<strong>「从已打开的 Google Flow 全自动收片并合成导出」</strong>，自动退出详情并唤醒画布全部视频。
              </div>
              <div className="p-2.5 bg-[#111827] border border-[#1F2B42] rounded">
                <div className="font-bold text-amber-300 mb-1">3. 自动排序与废片剔除</div>
                自动按第 1→6 幕时间先后翻转画布网格并过滤中途未延长的重试短废片，以 2MB 分片零损直传回本工作台。
              </div>
              <div className="p-2.5 bg-[#111827] border border-[#1F2B42] rounded">
                <div className="font-bold text-rose-300 mb-1">4. 自动对齐与双通道导出</div>
                工作台收到全部片段后自动开启微变速音画对齐、跳转合成监视器并自动下载母带 WAV+SRT 与合成成片视频。
              </div>
              <div className="p-2.5 bg-[#111827] border border-[#1F2B42] rounded">
                <div className="font-bold text-indigo-300 mb-1">5. 新项目全程无人值守</div>
                侧边栏已默认勾选<strong>「全片跑完自动收片回传并合成导出」</strong>，下次从第 1 镜开跑直到导出成片全程 0 点击！
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 中文版 flow.google.com 左右分屏手把手对照操作卡 */}
      {showFlowGuide && (
        <section
          aria-label="中文版 Google Flow 分屏实操对照指引"
          className="p-4 bg-[#111826] border border-blue-500/40 rounded-lg flex flex-col gap-2.5 text-xs text-slate-200"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-blue-300 text-sm">
              对照右侧中文版 Google Flow（flow.google.com）四步傻瓜式操作法：
            </span>
            <button
              type="button"
              onClick={() => setShowFlowGuide(false)}
              className="text-slate-400 hover:text-slate-200 whitespace-nowrap shrink-0"
            >
              知道了，隐藏
            </button>
          </div>
          <ol className="grid grid-cols-1 md:grid-cols-2 gap-2.5 leading-relaxed text-slate-300 list-decimal list-inside">
            <li className="p-2.5 bg-[#0B0E14] border border-[#1E2533] rounded">
              <strong className="text-white">先改横屏 & 生 3 张细胞基准图：</strong>
              点右侧 Flow 底部输入框右下角的胶囊（如 <code className="text-amber-300">视频 · 720p · 15 秒 ▯</code>），先切成 <strong className="text-amber-300">图片 + 横屏 16:9 (▭)</strong>；依次点左下方 3 张基准图的「复制生图词」，粘贴到右侧 <code className="text-blue-300">+ 您希望创作什么？</code> 点 <code className="text-blue-300">↑</code> 生成 3 张参考图。
            </li>
            <li className="p-2.5 bg-[#0B0E14] border border-[#1E2533] rounded">
              <strong className="text-white">生成每幕第 1 镜（15秒新建）：</strong>
              把右侧 Flow 右下角胶囊切回 <strong className="text-blue-300">视频 · 横屏 16:9 (▭) · 15 秒 · x1</strong>；点输入框左侧 <strong className="text-blue-300">+ 号</strong> 选中本幕提示的参考图，再点下方蓝色「一键复制 Prompt 并跳至下一镜」，粘贴点 <code className="text-blue-300">↑</code>。
            </li>
            <li className="p-2.5 bg-[#0B0E14] border border-[#1E2533] rounded">
              <strong className="text-white">无缝接续第 2、3 镜（延长 10秒×2）：</strong>
              等 15 秒视频生成出来后，在右侧点开该视频选择 <strong className="text-amber-300">延长 / 扩展 (Extend · 10 秒)</strong>，复制第 2 镜词粘贴生成；完成后再点一次 <strong className="text-amber-300">延长 (10 秒)</strong> 粘贴第 3 镜词，即可得到一条完整的 <strong className="text-emerald-300">35 秒连贯视频</strong> 并下载 MP4（6 幕共下载 6 个 MP4）。
            </li>
            <li className="p-2.5 bg-[#0B0E14] border border-[#1E2533] rounded">
              <strong className="text-white">拖回工作台一键合成：</strong>
              点上方顶栏「03. 素材仓与音画对齐」把下载的 MP4 拖进去（可点上方「复制全片配音文案」用剪映/豆包免费转一段配音 MP3 一起拖入；不拖音频也会自动用内置示范节奏配乐），再去「04. 合成监视器与导出」一键导出成片！
            </li>
          </ol>
        </section>
      )}

      {importWarnings.length > 0 && (
        <div className="px-4 py-2.5 bg-amber-950/30 border border-amber-500/40 rounded-md text-xs text-amber-200">
          智能校准提示：{importWarnings.join(' ')}
        </div>
      )}

      {/* 粘贴与在线编辑 JSON 抽屉（带智能容错剥离 ```json 围栏与尾逗号） */}
      {showJsonImporter && (
        <section className="p-5 bg-[#12161F] border border-blue-500/50 rounded-lg flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                导入外部大模型生成的 JSON 剧本工程（自带容错解析与 Flow 时长上限校验）
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                支持直接粘贴带 ```json 代码块围栏的原始回复，系统会自动清洗并校验首镜 15s / Extend 10s 合规性
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRawJsonInput('')}
              className="text-xs text-slate-400 hover:text-slate-200"
            >
              清空输入框
            </button>
          </div>

          <textarea
            aria-label="JSON 工程粘贴输入框"
            rows={10}
            value={rawJsonInput}
            onChange={(e) => setRawJsonInput(e.target.value)}
            placeholder='在此粘贴从外部网页对话生成的完整 JSON 代码...'
            className="w-full p-3 text-xs font-mono bg-[#090C12] border border-[#242C3D] rounded-md text-slate-200 focus:outline-none focus:border-blue-500"
          />

          {importError && (
            <div role="alert" className="text-xs text-rose-400 font-medium">
              {importError}
            </div>
          )}

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowJsonImporter(false)}
              className="px-3.5 py-1.5 text-xs text-slate-400 hover:text-slate-200"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleParseAndImportJson}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md"
            >
              校验并载入工作台
            </button>
          </div>
        </section>
      )}

      {/* 核心利器：Google Flow 极速连点复制器主控舱（专为左工作台、右 Flow 半屏投喂设计） */}
      {focusedShot && (
        <section
          aria-label="Google Flow 极速连点投喂主控舱"
          className="p-5 bg-[#131926] border border-[#29354D] rounded-lg flex flex-col gap-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                当前镜头 {safeShotIdx + 1} / {project.shots.length} · 第 {focusedShot.actIndex} 幕第 {focusedShot.shotIndexInAct} 镜
              </span>
              {focusedShot.fedCompleted && (
                <span className="text-xs font-medium text-emerald-400">已复制投喂</span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveShotIdx(Math.max(0, safeShotIdx - 1))}
                disabled={safeShotIdx === 0}
                aria-label="上一条镜头"
                className="p-1.5 bg-[#0B0E14] border border-[#242C3D] rounded text-slate-300 hover:text-white disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveShotIdx(Math.min(project.shots.length - 1, safeShotIdx + 1))}
                disabled={safeShotIdx >= project.shots.length - 1}
                aria-label="下一条镜头"
                className="p-1.5 bg-[#0B0E14] border border-[#242C3D] rounded text-slate-300 hover:text-white disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetFeedProgress}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200 bg-[#0B0E14] border border-[#242C3D] rounded"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                重置进度
              </button>
            </div>
          </div>

          {/* 醒目的 Google Flow 操作指令横幅：直接对应中文版 flow.google.com 按钮名称 */}
          <div
            className={`p-3.5 rounded-md border flex flex-wrap items-center justify-between gap-3 ${
              focusedShot.flowAction === 'NEW_15S'
                ? 'bg-blue-950/35 border-blue-500/50 text-blue-100'
                : focusedShot.flowAction === 'EXTEND_10S'
                ? 'bg-amber-950/35 border-amber-500/55 text-amber-100'
                : 'bg-slate-800/60 border-slate-500/50 text-slate-100'
            }`}
          >
            <div>
              <div className="text-sm font-bold">
                {focusedShot.flowAction === 'NEW_15S' &&
                  `右侧 Flow 操作：【底部胶囊选“视频 · 横屏16:9(▭) · ${focusedShot.durationSec}秒” → 粘贴直接点 ↑ 生成新视频】`}
                {focusedShot.flowAction === 'EXTEND_10S' &&
                  `右侧 Flow 操作：【点刚才生成的视频选“延长 / Extend (${focusedShot.durationSec}秒)” → 粘贴接续动作点 ↑】`}
                {focusedShot.flowAction === 'INDEPENDENT' &&
                  `右侧 Flow 操作：【独立新建视频 · 设定时长 ${focusedShot.durationSec}秒】`}
              </div>
              <div className="text-xs opacity-85 mt-0.5">
                {focusedShot.ingredientRefs.length > 0
                  ? `请在右侧 Flow 输入框点「+」号挂载参考图：${focusedShot.ingredientRefs
                      .map((r) => {
                        const found = project.ingredients.find((i) => i.id === r);
                        return found ? `${r} (${found.name.split(' ')[0]})` : r;
                      })
                      .join(' 、 ')} · 机位：${focusedShot.cameraMovement}`
                  : `机位要求：${focusedShot.cameraMovement}`}
              </div>
            </div>
            <div className="text-lg font-mono font-bold tabular-nums shrink-0">
              {focusedShot.flowAction === 'EXTEND_10S' ? `+${focusedShot.durationSec}s 延长` : `${focusedShot.durationSec}s 新建`}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-8 flex flex-col gap-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-400">
                  当前待复制英文 Google Flow Prompt（可直接在此微调）：
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stripIngTagOnCopy}
                    onChange={(e) => setStripIngTagOnCopy(e.target.checked)}
                    className="accent-blue-500"
                  />
                  复制时自动剔除 @ING 内部编号（适配直接点 Flow "+" 传参考图）
                </label>
              </div>
              <textarea
                aria-label="当前聚焦镜头英文提示词"
                rows={4}
                value={focusedShot.flowPromptEn}
                onChange={(e) => updateShot(focusedShot.id, { flowPromptEn: e.target.value })}
                className="w-full p-3 text-xs font-mono leading-relaxed bg-[#090C12] border border-[#242C3D] rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="lg:col-span-4 flex flex-col justify-between gap-3">
              <div className="p-3 bg-[#0B0E14] border border-[#1E2533] rounded-md text-xs text-slate-300 flex-1">
                <div className="text-[11px] text-slate-400 mb-1">画面动作校验 & 同步旁白：</div>
                <p className="text-slate-200 line-clamp-2">{focusedShot.visualSummaryZh}</p>
                <p className="text-slate-400 mt-1.5 line-clamp-2">“{focusedShot.narrationZh}”</p>
              </div>

              <button
                type="button"
                onClick={handleRapidCopyAndAdvance}
                className="w-full py-3 px-4 text-sm font-bold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors flex items-center justify-center gap-2 whitespace-nowrap shadow-sm"
              >
                {flashCopiedId === `rapid-${focusedShot.id}` ? (
                  <>
                    <Check className="w-4 h-4" />
                    已复制！已自动推进下一镜
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    一键复制 Prompt 并跳至下一镜
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 步骤一：Ingredients 主体一致性基准参考图队列 */}
      <section className="p-5 bg-[#12161F] border border-[#1E2533] rounded-lg flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              第一步：Google Flow Ingredients 主体一致性参考图队列 ({project.ingredients.length})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              先在 Flow 中生成或上传以下基准图，锁定全片角色、细胞或实景空间外观，杜绝跨幕变脸
            </p>
          </div>
          <button
            type="button"
            onClick={addIngredient}
            className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#1B2230] hover:bg-[#252E42] border border-[#2C374F] rounded-md whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            新增 Ingredient 基准图
          </button>
        </div>

        {project.ingredients.length === 0 ? (
          <div className="p-6 text-center bg-[#0B0E14] border border-[#1E2533] rounded-md text-xs text-slate-400">
            当前工程未配置 Ingredients 参考图，可点击右上角新增主体锁定基准。
          </div>
        ) : (
          <div className={`grid grid-cols-1 ${compactSplitMode ? '' : 'md:grid-cols-2'} gap-3`}>
            {project.ingredients.map((ing) => (
              <div
                key={ing.id}
                className="p-4 bg-[#0B0E14] border border-[#1E2533] rounded-md flex flex-col gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="font-mono text-xs font-semibold text-blue-300 shrink-0">
                      @{ing.id}
                    </span>
                    <input
                      type="text"
                      aria-label={`基准图 ${ing.id} 名称`}
                      value={ing.name}
                      onChange={(e) => updateIngredient(ing.id, { name: e.target.value })}
                      className="text-xs font-semibold text-slate-100 bg-transparent border-b border-transparent hover:border-slate-700 focus:border-blue-500 focus:outline-none truncate flex-1"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        copyTextToClipboard(ing.imagePromptEn, `ing-${ing.id}`);
                        updateIngredient(ing.id, { copied: true });
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-100 bg-[#1D2536] hover:bg-blue-600 rounded transition-colors whitespace-nowrap"
                    >
                      {flashCopiedId === `ing-${ing.id}` ? (
                        <>
                          <Check className="w-3 h-3" />
                          已复制
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          复制生图词
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`删除基准图 ${ing.name}`}
                      onClick={() => removeIngredient(ing.id)}
                      className="p-1 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <textarea
                  aria-label={`基准图 ${ing.id} 英文生图提示词`}
                  rows={2}
                  value={ing.imagePromptEn}
                  onChange={(e) => updateIngredient(ing.id, { imagePromptEn: e.target.value })}
                  className="w-full p-2.5 text-xs font-mono bg-[#12161F] border border-[#222A3A] rounded text-slate-300 focus:outline-none focus:border-blue-500"
                />
                <div className="text-[11px] text-slate-400">
                  {ing.role} · {ing.notesZh}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 步骤二：分幕镜头队列（支持单镜级别手动改写模式、英文 Prompt 与中文旁白二次微调） */}
      <section className="p-5 bg-[#12161F] border border-[#1E2533] rounded-lg flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              第二步：分幕镜头队列与在线二次精修 ({project.shots.length} 镜)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              点击任意镜头可切换为当前极速投喂焦点；支持单独改写任一镜的「新建 15s / Extend 10s」、秒数、英文提示词与旁白解说
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={addShotToEnd}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#1B2230] hover:bg-[#252E42] border border-[#2C374F] rounded-md whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              末尾追加镜头
            </button>
            <button
              type="button"
              onClick={onGoToMediaBin}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md whitespace-nowrap"
            >
              导出完毕，进入素材仓对齐
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-5">
          {actGroups.map(([actNum, shotsInAct]) => {
            const actSumSec = shotsInAct.reduce((a, b) => a + b.durationSec, 0);
            const extendCount = shotsInAct.filter((s) => s.flowAction === 'EXTEND_10S').length;
            return (
              <div
                key={actNum}
                className="p-4 bg-[#0B0E14] border border-[#1E2533] rounded-lg flex flex-col gap-3"
              >
                <div className="flex flex-col gap-2 pb-2.5 border-b border-[#1E2533]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <Layers className="w-4 h-4 text-blue-400" />
                      <span className="text-sm font-semibold text-white">
                        {shotsInAct[0]?.actTitle?.startsWith('第')
                          ? shotsInAct[0].actTitle
                          : `第 ${actNum} 幕：${shotsInAct[0]?.actTitle || ''}`}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 font-mono tabular-nums">
                      本幕共 {shotsInAct.length} 镜 ({actSumSec}s) · 在 Flow 中合并导出 1 条视频（15s 新建 + {extendCount} 次进视频延长）
                    </div>
                  </div>

                  {/* 整幕（章节）多参考图一键组合绑定栏（最多同时挂载 3 张） */}
                  {project.ingredients.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-slate-400 mr-1">
                        本章节整幕快绑参考图 (Flow上限≤3张)：
                      </span>
                      {project.ingredients.map((ing) => {
                        const allBound = shotsInAct.every((s) =>
                          (s.ingredientRefs || []).includes(ing.id)
                        );
                        const someBound =
                          !allBound &&
                          shotsInAct.some((s) => (s.ingredientRefs || []).includes(ing.id));
                        return (
                          <button
                            key={ing.id}
                            type="button"
                            onClick={() => toggleActIngredientRef(actNum, ing.id)}
                            className={`px-2 py-0.5 rounded border font-mono transition-colors ${
                              allBound
                                ? 'bg-blue-600/30 border-blue-400 text-blue-200'
                                : someBound
                                ? 'bg-blue-950/40 border-blue-500/40 text-blue-300'
                                : 'bg-[#121723] border-[#253047] text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {allBound ? '✓ ' : someBound ? '◐ ' : '+ '}@{ing.id}{' '}
                            {ing.name.split(' ')[0].slice(0, 8)}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-3">
                  {shotsInAct.map((shot) => {
                    const globalZeroIdx = project.shots.findIndex((s) => s.id === shot.id);
                    const isFocused = globalZeroIdx === safeShotIdx;

                    return (
                      <div
                        key={shot.id}
                        onClick={() => setActiveShotIdx(globalZeroIdx)}
                        className={`p-3.5 rounded-md border transition-colors cursor-pointer ${
                          isFocused
                            ? 'bg-[#141B2B] border-blue-500/65'
                            : 'bg-[#10141D] border-[#1E2533] hover:border-slate-600'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono text-xs font-bold text-slate-200 tabular-nums">
                              #{shot.globalIndex}
                            </span>

                            {/* 单镜级别手动改写模式选择器 */}
                            <select
                              aria-label={`镜头 ${shot.globalIndex} Flow 操作类型`}
                              value={shot.flowAction}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) =>
                                updateShot(shot.id, { flowAction: e.target.value as FlowActionType })
                              }
                              className={`px-2 py-1 text-xs font-semibold rounded border ${
                                shot.flowAction === 'NEW_15S'
                                  ? 'bg-blue-950/50 border-blue-500/50 text-blue-200'
                                  : shot.flowAction === 'EXTEND_10S'
                                  ? 'bg-amber-950/45 border-amber-500/50 text-amber-200'
                                  : 'bg-slate-800 border-slate-600 text-slate-200'
                              }`}
                            >
                              <option value="NEW_15S">首镜新建 (≤15s)</option>
                              <option value="EXTEND_10S">Omni Extend 接续 (≤10s)</option>
                              <option value="INDEPENDENT">独立新建分镜</option>
                            </select>

                            <div
                              className="flex items-center gap-1 text-xs text-slate-300"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <input
                                type="number"
                                aria-label={`镜头 ${shot.globalIndex} 时长秒数`}
                                min={2}
                                max={shot.flowAction === 'EXTEND_10S' ? 10 : 15}
                                value={shot.durationSec}
                                onChange={(e) =>
                                  updateShot(shot.id, { durationSec: Math.max(2, Number(e.target.value) || 8) })
                                }
                                className="w-14 px-1.5 py-0.5 text-xs font-mono bg-[#0B0E14] border border-[#242C3D] rounded text-right text-slate-100 tabular-nums"
                              />
                              <span className="font-mono">s</span>
                            </div>

                            <input
                              type="text"
                              aria-label={`镜头 ${shot.globalIndex} 幕章节标题`}
                              value={shot.actTitle}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => updateShot(shot.id, { actTitle: e.target.value })}
                              placeholder="章节标题"
                              className="px-2 py-0.5 text-xs bg-[#0B0E14] border border-[#242C3D] rounded text-slate-200 w-44"
                            />
                          </div>

                          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                            <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(shot.fedCompleted)}
                                onChange={(e) => updateShot(shot.id, { fedCompleted: e.target.checked })}
                                className="accent-emerald-500"
                              />
                              已投喂
                            </label>

                            <button
                              type="button"
                              title="在该镜后无缝追加一段 +8s Google Flow 视频接续 (Omni Extend)，合成为 15s~24s+ 一镜到底超长镜头"
                              onClick={() => insertExtendAfterShot(shot.id)}
                              className="px-2 py-1 text-[11px] font-medium text-amber-200 bg-amber-950/50 hover:bg-amber-900/60 border border-amber-500/40 rounded whitespace-nowrap"
                            >
                              +Extend 接续长镜
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                copyTextToClipboard(
                                  formatShotPromptForClipboard(shot.flowPromptEn),
                                  `shot-${shot.id}`
                                );
                                updateShot(shot.id, { fedCompleted: true });
                              }}
                              className="flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-blue-600/90 hover:bg-blue-500 rounded whitespace-nowrap"
                            >
                              {flashCopiedId === `shot-${shot.id}` ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  已复制
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  复制英文词
                                </>
                              )}
                            </button>

                            {project.shots.length > 1 && (
                              <button
                                type="button"
                                aria-label={`删除镜头 ${shot.globalIndex}`}
                                onClick={() => deleteShot(shot.id)}
                                className="p-1 text-slate-500 hover:text-rose-400"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* 单镜级别多参考图（Ingredients 1~3 张）自由组合开关条 */}
                        {project.ingredients.length > 0 && (
                          <div
                            className="flex flex-wrap items-center gap-1.5 mb-2.5 text-[11px]"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span className="text-slate-400 font-mono">
                              本镜挂载参考图 ({(shot.ingredientRefs || []).length}/3)：
                            </span>
                            {project.ingredients.map((ing) => {
                              const active = (shot.ingredientRefs || []).includes(ing.id);
                              return (
                                <button
                                  key={ing.id}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => toggleShotIngredientRef(shot.id, ing.id)}
                                  className={`px-2 py-0.5 rounded border font-mono transition-colors ${
                                    active
                                      ? 'bg-sky-600/25 border-sky-400 text-sky-200'
                                      : 'bg-[#0B0E14] border-[#222B3E] text-slate-500 hover:text-slate-300'
                                  }`}
                                >
                                  {active ? '✓ ' : ''}@{ing.id} {ing.name.split(' ')[0].slice(0, 8)}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        <div
                          className={`grid grid-cols-1 ${compactSplitMode ? '' : 'lg:grid-cols-12'} gap-3`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className={compactSplitMode ? '' : 'lg:col-span-7'}>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              Google Flow 英文视觉指令 (flowPromptEn)
                            </label>
                            <textarea
                              rows={2}
                              value={shot.flowPromptEn}
                              onChange={(e) => updateShot(shot.id, { flowPromptEn: e.target.value })}
                              className="w-full p-2 text-xs font-mono bg-[#0B0E14] border border-[#222A3A] rounded text-slate-200 focus:outline-none focus:border-blue-500"
                            />
                          </div>

                          <div className={compactSplitMode ? '' : 'lg:col-span-5'}>
                            <label className="block text-[11px] text-slate-400 mb-1">
                              同步中文旁白词（自动映射底部动态字幕与时长对齐）
                            </label>
                            <textarea
                              rows={2}
                              value={shot.narrationZh}
                              onChange={(e) => updateShot(shot.id, { narrationZh: e.target.value })}
                              className="w-full p-2 text-xs bg-[#0B0E14] border border-[#222A3A] rounded text-slate-200 focus:outline-none focus:border-blue-500"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
