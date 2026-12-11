import React, { useState, useMemo } from 'react';
import {
  Check,
  Copy,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  ArrowRight,
  Sliders,
  FolderOpen,
  Rocket,
  Sparkles,
  FileJson,
  RefreshCw,
  AlertTriangle,
  Music,
  Mic,
} from 'lucide-react';
import {
  ActivePresetSelection,
  AllPresetsCollection,
  AspectRatioPreset,
  AudioMixPreset,
  AutoExportMode,
  DirectorGuardrail,
  ExtensionBridgeStatus,
  FlowProject,
  FlowStrategyPreset,
  NarrativeStylePreset,
  ProjectBgmPlan,
  TitleSkinId,
  TitleSubtitlePreset,
  VisualStylePreset,
  ZeroTouchAutopilotOptions,
  ZeroTouchAutopilotState,
} from '../types/studio';
import { TITLE_SKIN_LABELS } from '../data/defaultPresets';
import { BUILTIN_DEMO_BUNDLES, DemoBundle } from '../data/demoProjects';
import {
  compileDirectorPrompt,
  planFlowTimeline,
  serializeFullBlueprintJson,
} from '../engine/promptCompiler';
import {
  formatVoiceOptionShortLabelForEngine,
  GEMINI_VOICE_OPTIONS,
  TtsSynthesisStatus,
} from '../engine/ttsNarrationSynthesizer';

type MatrixTabKey =
  | 'visual'
  | 'aspect'
  | 'narrative'
  | 'flow'
  | 'title'
  | 'audio';

interface IdeationMatrixViewProps {
  presets: AllPresetsCollection;
  selection: ActivePresetSelection;
  topic: string;
  extraNotes: string;
  activeProject: FlowProject;
  effectiveBgmPlan: ProjectBgmPlan;
  ttsStatus: TtsSynthesisStatus;
  extBridgeStatus: ExtensionBridgeStatus;
  autopilotState: ZeroTouchAutopilotState;
  tryLyriaApiForBgm: boolean;
  onToggleTryLyriaApiForBgm: (enabled: boolean) => void;
  onImportFullBlueprintJsonOnly: (rawJson: string) => {
    ok: boolean;
    error?: string;
    warnings: string[];
  };
  onGenerateAiBlueprintOnly: (compiledDirectorPrompt: string) => Promise<FlowProject | null>;
  onRunZeroTouchAutopilot: (opts: ZeroTouchAutopilotOptions) => Promise<void>;
  onChangeTopic: (topic: string, extraNotes: string) => void;
  onUpdateSelection: (patch: Partial<ActivePresetSelection>) => void;
  onUpdatePresets: (updater: (prev: AllPresetsCollection) => AllPresetsCollection) => void;
  onLoadDemoBundle: (bundle: DemoBundle) => void;
  onResetAllPresets: () => void;
  onGoToFeeder: () => void;
}

const MATRIX_TABS: { key: MatrixTabKey; label: string }[] = [
  { key: 'visual', label: '1. 视觉画风库' },
  { key: 'aspect', label: '2. 画幅与安全区' },
  { key: 'narrative', label: '3. 叙事文风节奏' },
  { key: 'flow', label: '4. Flow 镜头编排' },
  { key: 'title', label: '5. 标题与字幕行为' },
  { key: 'audio', label: '6. 混音与声学闪避' },
];

const AUTOPILOT_STEPS: { index: number; label: string }[] = [
  { index: 1, label: '1. AI 全案蓝图锁定' },
  { index: 2, label: '2. 多母题穿插配乐编织' },
  { index: 3, label: '3. Gemini 3.8 中文配音' },
  { index: 4, label: '4. Flow 收片 / 动态分镜' },
  { index: 5, label: '5. 1080p 母带合成出片' },
];

export const IdeationMatrixView: React.FC<IdeationMatrixViewProps> = ({
  presets,
  selection,
  topic,
  extraNotes,
  activeProject,
  effectiveBgmPlan,
  ttsStatus,
  extBridgeStatus,
  autopilotState,
  tryLyriaApiForBgm,
  onToggleTryLyriaApiForBgm,
  onImportFullBlueprintJsonOnly,
  onGenerateAiBlueprintOnly,
  onRunZeroTouchAutopilot,
  onChangeTopic,
  onUpdateSelection,
  onUpdatePresets,
  onLoadDemoBundle,
  onResetAllPresets,
  onGoToFeeder,
}) => {
  const [activeMatrixTab, setActiveMatrixTab] = useState<MatrixTabKey>('visual');
  const [newPresetName, setNewPresetName] = useState('');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // 全流程无人值守自动出片总控台状态
  const [autopilotExportMode, setAutopilotExportMode] = useState<AutoExportMode>('both');
  const [showBlueprintPasteDrawer, setShowBlueprintPasteDrawer] = useState<boolean>(false);
  const [blueprintJsonDraft, setBlueprintJsonDraft] = useState<string>('');
  const [blueprintFeedback, setBlueprintFeedback] = useState<{ ok: boolean; msg: string } | null>(
    null
  );
  const [copiedBlueprintJson, setCopiedBlueprintJson] = useState<boolean>(false);
  const [isGeneratingBlueprintOnly, setIsGeneratingBlueprintOnly] = useState<boolean>(false);
  const [lastAutopilotSourceMode, setLastAutopilotSourceMode] = useState<
    'current_project' | 'pasted_json' | 'ai_generate'
  >('current_project');

  // 新增自定义特殊要求表单状态
  const [showAddGuardrail, setShowAddGuardrail] = useState(false);
  const [customGrLabel, setCustomGrLabel] = useState('');
  const [customGrSummary, setCustomGrSummary] = useState('');
  const [customGrDirective, setCustomGrDirective] = useState('');

  // 当前激活的六大预设实例
  const currentVisual = useMemo(
    () => presets.visualStyles.find((v) => v.id === selection.visualStyleId) || presets.visualStyles[0],
    [presets.visualStyles, selection.visualStyleId]
  );
  const currentAspect = useMemo(
    () => presets.aspectRatios.find((a) => a.id === selection.aspectRatioId) || presets.aspectRatios[0],
    [presets.aspectRatios, selection.aspectRatioId]
  );
  const currentNarrative = useMemo(
    () => presets.narrativeStyles.find((n) => n.id === selection.narrativeStyleId) || presets.narrativeStyles[0],
    [presets.narrativeStyles, selection.narrativeStyleId]
  );
  const currentFlow = useMemo(
    () => presets.flowStrategies.find((f) => f.id === selection.flowStrategyId) || presets.flowStrategies[0],
    [presets.flowStrategies, selection.flowStrategyId]
  );
  const currentTitle = useMemo(
    () => presets.titleSubtitles.find((t) => t.id === selection.titleSubtitleId) || presets.titleSubtitles[0],
    [presets.titleSubtitles, selection.titleSubtitleId]
  );
  const currentAudio = useMemo(
    () => presets.audioMixes.find((m) => m.id === selection.audioMixId) || presets.audioMixes[0],
    [presets.audioMixes, selection.audioMixId]
  );

  const effectiveWidth = currentAspect.id === 'ar-custom' ? selection.customWidth : currentAspect.width;
  const effectiveHeight = currentAspect.id === 'ar-custom' ? selection.customHeight : currentAspect.height;

  const activeGuardrails = useMemo(
    () => presets.guardrails.filter((g) => g.enabled),
    [presets.guardrails]
  );

  const plannedSlots = useMemo(
    () => planFlowTimeline(selection.targetDurationSec, currentFlow),
    [selection.targetDurationSec, currentFlow]
  );

  const compiledPrompt = useMemo(
    () =>
      compileDirectorPrompt({
        topic,
        extraNotes,
        visualStyle: currentVisual,
        aspectRatio: currentAspect,
        effectiveWidth,
        effectiveHeight,
        narrativeStyle: currentNarrative,
        targetDurationSec: selection.targetDurationSec,
        charsPerMinute: selection.targetCharsPerMinute,
        flowStrategy: currentFlow,
        titleSubtitle: currentTitle,
        activeGuardrails,
      }),
    [
      topic,
      extraNotes,
      currentVisual,
      currentAspect,
      effectiveWidth,
      effectiveHeight,
      currentNarrative,
      selection.targetDurationSec,
      selection.targetCharsPerMinute,
      currentFlow,
      currentTitle,
      activeGuardrails,
    ]
  );

  const triggerSaveNotice = (msg: string) => {
    setSaveFeedback(msg);
    setTimeout(() => setSaveFeedback(null), 2400);
  };

  const handleCopyDirectorPrompt = async () => {
    try {
      await navigator.clipboard.writeText(compiledPrompt);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = compiledPrompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2200);
  };

  const handleCopyCurrentFullBlueprintJson = async () => {
    const serialized = serializeFullBlueprintJson(activeProject, {
      voiceName: ttsStatus.voiceName,
      tonePresetId: ttsStatus.tonePresetId,
      pace: ttsStatus.pace,
      customStyle: ttsStatus.customStyle,
    });
    try {
      await navigator.clipboard.writeText(serialized);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = serialized;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedBlueprintJson(true);
    setTimeout(() => setCopiedBlueprintJson(false), 2200);
  };

  const handleImportBlueprintOnlyClick = () => {
    if (!blueprintJsonDraft.trim()) {
      setBlueprintFeedback({
        ok: false,
        msg: '请先粘贴 AI 生成的 v2 全案制片蓝图 JSON 内容',
      });
      return;
    }
    const res = onImportFullBlueprintJsonOnly(blueprintJsonDraft);
    if (!res.ok) {
      setBlueprintFeedback({
        ok: false,
        msg: res.error || '蓝图 JSON 校验未通过，请检查格式',
      });
      return;
    }
    const warnSuffix = res.warnings.length > 0 ? `（含 ${res.warnings.length} 条自动校准提醒）` : '';
    setBlueprintFeedback({
      ok: true,
      msg: `已一键载入全案制片蓝图（分镜 + 配音选角 + 多母题穿插配乐已同步就位）${warnSuffix}`,
    });
  };

  const handleLaunchAutopilot = async (
    sourceMode: 'current_project' | 'pasted_json' | 'ai_generate'
  ) => {
    if (sourceMode === 'pasted_json' && !blueprintJsonDraft.trim()) {
      setBlueprintFeedback({
        ok: false,
        msg: '请先在下方文本框粘贴全案蓝图 JSON 再启动全流程自动出片',
      });
      setShowBlueprintPasteDrawer(true);
      return;
    }
    setLastAutopilotSourceMode(sourceMode);
    setBlueprintFeedback(null);
    await onRunZeroTouchAutopilot({
      sourceMode,
      pastedJson: sourceMode === 'pasted_json' ? blueprintJsonDraft : undefined,
      compiledDirectorPrompt: sourceMode === 'ai_generate' ? compiledPrompt : undefined,
      exportMode: autopilotExportMode,
      tryLyriaApiForBgm,
      preferFlowHarvestIfConnected: true,
    });
  };

  const handleAiPlanOnlyClick = async () => {
    setIsGeneratingBlueprintOnly(true);
    setBlueprintFeedback(null);
    try {
      const created = await onGenerateAiBlueprintOnly(compiledPrompt);
      if (created) {
        setBlueprintFeedback({
          ok: true,
          msg: `AI 已生成全案蓝图：《${created.title}》（${created.shots.length} 镜 + ${
            created.bgmPlan?.motifs.length || 1
          } 首母题 ${created.bgmPlan?.cues.length || 1} 段配乐排期）`,
        });
      }
    } finally {
      setIsGeneratingBlueprintOnly(false);
    }
  };

  // 原地微调当前激活预设参数（立即持久化到本地存储）
  const patchVisualStyle = (patch: Partial<VisualStylePreset>) => {
    onUpdatePresets((prev) => ({
      ...prev,
      visualStyles: prev.visualStyles.map((item) =>
        item.id === currentVisual.id ? { ...item, ...patch } : item
      ),
    }));
  };

  const patchAspectRatio = (patch: Partial<AspectRatioPreset>) => {
    onUpdatePresets((prev) => ({
      ...prev,
      aspectRatios: prev.aspectRatios.map((item) =>
        item.id === currentAspect.id ? { ...item, ...patch } : item
      ),
    }));
  };

  const patchNarrativeStyle = (patch: Partial<NarrativeStylePreset>) => {
    onUpdatePresets((prev) => ({
      ...prev,
      narrativeStyles: prev.narrativeStyles.map((item) =>
        item.id === currentNarrative.id ? { ...item, ...patch } : item
      ),
    }));
  };

  const patchFlowStrategy = (patch: Partial<FlowStrategyPreset>) => {
    onUpdatePresets((prev) => ({
      ...prev,
      flowStrategies: prev.flowStrategies.map((item) =>
        item.id === currentFlow.id ? { ...item, ...patch } : item
      ),
    }));
  };

  const patchTitleSubtitle = (patch: Partial<TitleSubtitlePreset>) => {
    onUpdatePresets((prev) => ({
      ...prev,
      titleSubtitles: prev.titleSubtitles.map((item) =>
        item.id === currentTitle.id ? { ...item, ...patch } : item
      ),
    }));
  };

  const patchAudioMix = (patch: Partial<AudioMixPreset>) => {
    onUpdatePresets((prev) => ({
      ...prev,
      audioMixes: prev.audioMixes.map((item) =>
        item.id === currentAudio.id ? { ...item, ...patch } : item
      ),
    }));
  };

  // “另存为我的预设”通用处理
  const handleSaveAsCustomPreset = () => {
    const cleanName = newPresetName.trim();
    if (!cleanName) {
      triggerSaveNotice('请先输入新预设名称再点击另存');
      return;
    }
    const uid = `custom-${activeMatrixTab}-${Date.now()}`;

    if (activeMatrixTab === 'visual') {
      const copy: VisualStylePreset = {
        ...currentVisual,
        id: uid,
        name: cleanName,
        category: '我的预设',
        isCustom: true,
      };
      onUpdatePresets((prev) => ({ ...prev, visualStyles: [copy, ...prev.visualStyles] }));
      onUpdateSelection({ visualStyleId: uid });
    } else if (activeMatrixTab === 'aspect') {
      const copy: AspectRatioPreset = {
        ...currentAspect,
        id: uid,
        name: cleanName,
        width: effectiveWidth,
        height: effectiveHeight,
        isCustom: true,
      };
      onUpdatePresets((prev) => ({ ...prev, aspectRatios: [copy, ...prev.aspectRatios] }));
      onUpdateSelection({ aspectRatioId: uid });
    } else if (activeMatrixTab === 'narrative') {
      const copy: NarrativeStylePreset = {
        ...currentNarrative,
        id: uid,
        name: cleanName,
        charsPerMinute: selection.targetCharsPerMinute,
        defaultDurationSec: selection.targetDurationSec,
        isCustom: true,
      };
      onUpdatePresets((prev) => ({ ...prev, narrativeStyles: [copy, ...prev.narrativeStyles] }));
      onUpdateSelection({ narrativeStyleId: uid });
    } else if (activeMatrixTab === 'flow') {
      const copy: FlowStrategyPreset = {
        ...currentFlow,
        id: uid,
        name: cleanName,
        isCustom: true,
      };
      onUpdatePresets((prev) => ({ ...prev, flowStrategies: [copy, ...prev.flowStrategies] }));
      onUpdateSelection({ flowStrategyId: uid });
    } else if (activeMatrixTab === 'title') {
      const copy: TitleSubtitlePreset = {
        ...currentTitle,
        id: uid,
        name: cleanName,
        isCustom: true,
      };
      onUpdatePresets((prev) => ({ ...prev, titleSubtitles: [copy, ...prev.titleSubtitles] }));
      onUpdateSelection({ titleSubtitleId: uid });
    } else if (activeMatrixTab === 'audio') {
      const copy: AudioMixPreset = {
        ...currentAudio,
        id: uid,
        name: cleanName,
        isCustom: true,
      };
      onUpdatePresets((prev) => ({ ...prev, audioMixes: [copy, ...prev.audioMixes] }));
      onUpdateSelection({ audioMixId: uid });
    }

    setNewPresetName('');
    triggerSaveNotice(`已另存至本地预设库：「${cleanName}」`);
  };

  const handleDeleteCustomPreset = (tab: MatrixTabKey, id: string) => {
    onUpdatePresets((prev) => {
      if (tab === 'visual') {
        const next = prev.visualStyles.filter((i) => i.id !== id);
        if (selection.visualStyleId === id && next[0]) onUpdateSelection({ visualStyleId: next[0].id });
        return { ...prev, visualStyles: next };
      }
      if (tab === 'aspect') {
        const next = prev.aspectRatios.filter((i) => i.id !== id);
        if (selection.aspectRatioId === id && next[0]) onUpdateSelection({ aspectRatioId: next[0].id });
        return { ...prev, aspectRatios: next };
      }
      if (tab === 'narrative') {
        const next = prev.narrativeStyles.filter((i) => i.id !== id);
        if (selection.narrativeStyleId === id && next[0]) onUpdateSelection({ narrativeStyleId: next[0].id });
        return { ...prev, narrativeStyles: next };
      }
      if (tab === 'flow') {
        const next = prev.flowStrategies.filter((i) => i.id !== id);
        if (selection.flowStrategyId === id && next[0]) onUpdateSelection({ flowStrategyId: next[0].id });
        return { ...prev, flowStrategies: next };
      }
      if (tab === 'title') {
        const next = prev.titleSubtitles.filter((i) => i.id !== id);
        if (selection.titleSubtitleId === id && next[0]) onUpdateSelection({ titleSubtitleId: next[0].id });
        return { ...prev, titleSubtitles: next };
      }
      const next = prev.audioMixes.filter((i) => i.id !== id);
      if (selection.audioMixId === id && next[0]) onUpdateSelection({ audioMixId: next[0].id });
      return { ...prev, audioMixes: next };
    });
  };

  const toggleGuardrail = (id: string) => {
    const target = presets.guardrails.find((g) => g.id === id);
    const nextEnabled = target ? !target.enabled : false;

    onUpdatePresets((prev) => ({
      ...prev,
      guardrails: prev.guardrails.map((g) => (g.id === id ? { ...g, enabled: nextEnabled } : g)),
    }));

    // 特殊制片要求联动合成器：若勾选 [标题限时让位]，自动切换到限时弹出防遮挡标题策略
    if (nextEnabled && target?.linkedBehavior?.enforceTimedTitlePopout) {
      patchTitleSubtitle({
        titleMode: 'timed_popout',
        titleDurationSec: target.paramValue || 3.5,
      });
    }
  };

  const updateGuardrailField = (id: string, patch: Partial<DirectorGuardrail>) => {
    onUpdatePresets((prev) => ({
      ...prev,
      guardrails: prev.guardrails.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    }));
  };

  const handleAddCustomGuardrail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customGrLabel.trim() || !customGrDirective.trim()) return;
    const newGr: DirectorGuardrail = {
      id: `gr-custom-${Date.now()}`,
      label: customGrLabel.trim(),
      summary: customGrSummary.trim() || customGrDirective.trim().slice(0, 48),
      promptDirective: customGrDirective.trim(),
      enabled: true,
      isCustom: true,
    };
    onUpdatePresets((prev) => ({
      ...prev,
      guardrails: [...prev.guardrails, newGr],
    }));
    setCustomGrLabel('');
    setCustomGrSummary('');
    setCustomGrDirective('');
    setShowAddGuardrail(false);
    triggerSaveNotice(`已新增并启用特殊要求：「${newGr.label}」`);
  };

  const deleteCustomGuardrail = (id: string) => {
    onUpdatePresets((prev) => ({
      ...prev,
      guardrails: prev.guardrails.filter((g) => g.id !== id),
    }));
  };

  const actCount = new Set(plannedSlots.map((s) => s.actIndex)).size;
  const exportClipCount = plannedSlots.filter((s) => s.flowAction !== 'EXTEND_10S').length;
  const estWords = Math.round((selection.targetDurationSec / 60) * selection.targetCharsPerMinute);

  return (
    <div className="flex flex-col gap-5 p-6 max-w-[1600px] mx-auto w-full">
      {/* 工作台子工具栏：内置演示工程一键体验切换 & 本地预设重置 */}
      <section
        aria-label="内置演示工程快速载入栏"
        className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 bg-[#12161F] border border-[#1E2533] rounded-lg"
      >
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 whitespace-nowrap">
            <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
            内置完整演示工程（开箱即预览）：
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {BUILTIN_DEMO_BUNDLES.map((bundle) => {
              const isCurrent = activeProject.projectId === bundle.project.projectId;
              return (
                <button
                  key={bundle.id}
                  type="button"
                  onClick={() => onLoadDemoBundle(bundle)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    isCurrent
                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/40'
                      : 'bg-[#171C28] text-slate-300 border border-[#242C3D] hover:text-white hover:border-slate-600'
                  }`}
                >
                  {bundle.project.title}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-400">
          <span>零后台聊天模型 API 消耗 · 本地确定性编译</span>
          <button
            type="button"
            onClick={onResetAllPresets}
            className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            title="恢复出厂默认预设库"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            恢复默认预设
          </button>
        </div>
      </section>

      {/* 核心新总控台：全流程无人值守自动出片 · AI 全案总规划 & 蓝图一键粘贴自动出片 */}
      <section
        aria-label="全流程无人值守自动出片总控台"
        className="p-5 bg-gradient-to-r from-[#131926] via-[#141C2B] to-[#121824] border border-blue-500/35 rounded-lg flex flex-col gap-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Rocket className="w-4 h-4 text-blue-400 shrink-0" />
              <h2 className="text-sm sm:text-base font-semibold text-white">
                全流程无人值守自动出片总控台 · AI 全案规划 / 一键粘贴蓝图自动出片
              </h2>
              <span className="px-2 py-0.5 text-[11px] font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 rounded">
                v2 全案蓝图（分镜 + 配音 + 多母题穿插 BGM + 自动混音合成）
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              与 AI 敲定视频大方向后，既可直接点击「AI 一键总规划并全自动出片」，也可将完整 v2 蓝图 JSON 一键粘贴进来全自动执行「多段穿插配乐编织 → Gemini 3.8 中文配音 → Flow 收片/动态分镜 → 1080p 成品母带导出」，全程零手工介入（遇异常自动暂停并支持一键重试）。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCurrentFullBlueprintJson}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#1A2233] hover:bg-[#232E45] border border-[#2D3A56] rounded-md transition-colors whitespace-nowrap"
            >
              {copiedBlueprintJson ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  已复制当前全案 JSON
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-blue-300" />
                  复制当前全案蓝图 JSON
                </>
              )}
            </button>

            <button
              type="button"
              aria-expanded={showBlueprintPasteDrawer}
              onClick={() => setShowBlueprintPasteDrawer((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                showBlueprintPasteDrawer
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                  : 'bg-[#1A2233] text-amber-200 hover:bg-[#232E45] border-amber-500/35'
              }`}
            >
              <FileJson className="w-3.5 h-3.5 text-amber-300" />
              {showBlueprintPasteDrawer
                ? '收起蓝图 JSON 粘贴舱'
                : '粘贴全案蓝图 JSON 导入 / 自动出片'}
            </button>
          </div>
        </div>

        {/* 当前已挂载全案快照摘要条 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 bg-[#0B0F17] border border-[#1F283A] rounded-md items-center">
          <div className="lg:col-span-7 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <span className="font-semibold text-white">
              当前工程：《{activeProject.title}》
            </span>
            <span className="text-slate-400 font-mono tabular-nums">
              {activeProject.shots.length} 镜 / {activeProject.totalDurationSec}s
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <Mic className="w-3.5 h-3.5" />
              配音：{(() => {
                const opt = GEMINI_VOICE_OPTIONS.find((v) => v.id === ttsStatus.voiceName);
                return opt ? formatVoiceOptionShortLabelForEngine(opt, ttsStatus.engine) : ttsStatus.voiceName;
              })()} (
              {ttsStatus.tonePresetId})
            </span>
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Music className="w-3.5 h-3.5" />
              配乐：{effectiveBgmPlan.strategySummaryZh}
            </span>
            {extBridgeStatus.connected && (
              <span className="px-2 py-0.5 text-[11px] bg-emerald-950/50 text-emerald-300 border border-emerald-500/40 rounded">
                Flow 扩展 v{extBridgeStatus.version} 已连接
              </span>
            )}
          </div>

          <div className="lg:col-span-5 flex flex-wrap items-center justify-start lg:justify-end gap-3 text-xs">
            <label className="flex items-center gap-1.5 text-slate-300">
              <span className="text-slate-400 whitespace-nowrap">交付产物：</span>
              <select
                aria-label="全自动出片交付模式"
                value={autopilotExportMode}
                onChange={(e) => setAutopilotExportMode(e.target.value as AutoExportMode)}
                className="px-2.5 py-1 text-xs bg-[#141B29] border border-[#2A364F] rounded text-slate-100"
              >
                <option value="both">1080p 成片视频 + WAV/SRT/JSON 母带全套</option>
                <option value="pro_bundle">极速仅导 WAV 混音母带 + SRT + JSON（秒级完成）</option>
                <option value="video_only">仅录制导出 1080p 高码率成片视频</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={tryLyriaApiForBgm}
                onChange={(e) => onToggleTryLyriaApiForBgm(e.target.checked)}
                className="accent-blue-500 rounded"
              />
              <span>自动用 Lyria Pro 生成全案配乐（扣抵 Ultra $100/月赠金；无计费 Key 自动回退内置交响）</span>
            </label>
          </div>
        </div>

        {/* 可展开：粘贴完整 v2 全案制片蓝图 JSON 抽屉 */}
        {showBlueprintPasteDrawer && (
          <div className="p-3.5 bg-[#0B0E14] border border-amber-500/35 rounded-md flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <label
                htmlFor="full-blueprint-json-textarea"
                className="font-semibold text-amber-200"
              >
                粘贴 AI 生成的 v2 全案制片蓝图 JSON（一次包含分镜脚本 + 配音选角 + 动态多母题回旋穿插 BGM）
              </label>
              <button
                type="button"
                onClick={() =>
                  setBlueprintJsonDraft(
                    serializeFullBlueprintJson(activeProject, {
                      voiceName: ttsStatus.voiceName,
                      tonePresetId: ttsStatus.tonePresetId,
                      pace: ttsStatus.pace,
                      customStyle: ttsStatus.customStyle,
                    })
                  )
                }
                className="text-[11px] text-blue-300 hover:text-blue-200 underline underline-offset-2"
              >
                填入当前工程蓝图作为参考模板
              </button>
            </div>

            <textarea
              id="full-blueprint-json-textarea"
              aria-label="粘贴全案制片蓝图 JSON"
              rows={7}
              value={blueprintJsonDraft}
              onChange={(e) => setBlueprintJsonDraft(e.target.value)}
              placeholder='在此粘贴完整 JSON 蓝图（包含 title, voicePlan, bgmPlan.motifs, bgmPlan.cues, ingredients, shots）...'
              className="w-full px-3 py-2 text-xs font-mono bg-[#121722] border border-[#27324A] rounded text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleImportBlueprintOnlyClick}
                disabled={autopilotState.running}
                className="px-3.5 py-2 text-xs font-medium text-slate-100 bg-[#1B2334] hover:bg-[#253047] border border-[#31405E] disabled:opacity-50 rounded-md transition-colors"
              >
                仅导入全案蓝图配置（不立即合成）
              </button>
              <button
                type="button"
                onClick={() => handleLaunchAutopilot('pasted_json')}
                disabled={autopilotState.running}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 rounded-md transition-colors"
              >
                <Rocket className="w-3.5 h-3.5" />
                导入蓝图并一键全自动出片
              </button>
            </div>
          </div>
        )}

        {/* 主操作按钮栏 */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={autopilotState.running}
              onClick={() => handleLaunchAutopilot('current_project')}
              className="flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-md shadow-xs transition-colors"
            >
              <Rocket className="w-4 h-4" />
              {autopilotState.running
                ? '全流程无人值守出片执行中...'
                : '一键启动当前工程全流程自动出片'}
            </button>

            <button
              type="button"
              disabled={autopilotState.running || isGeneratingBlueprintOnly}
              onClick={() => handleLaunchAutopilot('ai_generate')}
              className="flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-100 bg-emerald-700/80 hover:bg-emerald-600/90 border border-emerald-400/40 disabled:opacity-50 rounded-md transition-colors"
            >
              <Sparkles className="w-4 h-4 text-emerald-300" />
              AI 一键总规划新全案并全自动出片
            </button>

            <button
              type="button"
              disabled={autopilotState.running || isGeneratingBlueprintOnly}
              onClick={handleAiPlanOnlyClick}
              className="flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium text-slate-200 bg-[#192131] hover:bg-[#232E44] border border-[#2C3A55] disabled:opacity-50 rounded-md transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-blue-300 ${
                  isGeneratingBlueprintOnly ? 'animate-spin' : ''
                }`}
              />
              {isGeneratingBlueprintOnly ? 'AI 正在规划全案...' : '仅 AI 生成全案蓝图'}
            </button>
          </div>

          <span className="text-[11px] text-slate-400">
            提示：下方修改选题、时长或预设后，点「AI 一键总规划」即可由内置 Gemini 自动产出全套分镜与穿插配乐方案
          </span>
        </div>

        {/* 蓝图导入/生成即时反馈 */}
        {blueprintFeedback && (
          <div
            role="status"
            className={`px-3.5 py-2 rounded text-xs border ${
              blueprintFeedback.ok
                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
            }`}
          >
            {blueprintFeedback.msg}
          </div>
        )}

        {/* 5 步流水线实时进度指示器 & 异常中断重试栏 */}
        {(autopilotState.stage !== 'idle' || autopilotState.error) && (
          <div className="p-3 bg-[#0A0E15] border border-[#222C40] rounded-md flex flex-col gap-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {AUTOPILOT_STEPS.map((st) => {
                const isDone =
                  autopilotState.stage === 'completed' || autopilotState.stepIndex > st.index;
                const isCurrent =
                  autopilotState.running && autopilotState.stepIndex === st.index;
                const isFailed =
                  autopilotState.stage === 'error' && autopilotState.stepIndex === st.index;
                return (
                  <div
                    key={st.index}
                    className={`px-2.5 py-1.5 rounded text-[11px] font-medium border flex items-center justify-between gap-1.5 ${
                      isFailed
                        ? 'bg-rose-950/50 border-rose-500/50 text-rose-200'
                        : isCurrent
                        ? 'bg-blue-950/60 border-blue-400/60 text-blue-200'
                        : isDone
                        ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-300'
                        : 'bg-[#111622] border-[#1E2638] text-slate-500'
                    }`}
                  >
                    <span className="truncate">{st.label}</span>
                    <span className="shrink-0 font-mono text-[10px]">
                      {isFailed ? '中断' : isCurrent ? '执行中' : isDone ? '✓' : '待命'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-200">
                {autopilotState.stage === 'error' && (
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <span>{autopilotState.error || autopilotState.message}</span>
              </div>

              {autopilotState.stage === 'error' && (
                <button
                  type="button"
                  onClick={() => handleLaunchAutopilot(lastAutopilotSourceMode)}
                  className="px-3 py-1 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded transition-colors whitespace-nowrap"
                >
                  重试全流程自动出片
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* 双栏主工作区：左侧立项 + 六大预设矩阵 + 特殊要求引擎；右侧实时编译导演指令输出 */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* 左栏 (7 cols) */}
        <div className="xl:col-span-7 flex flex-col gap-6">
          {/* 模块 A：视频主题立项与全局时长语速控制 */}
          <section className="p-5 bg-[#12161F] border border-[#1E2533] rounded-lg flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-base font-semibold text-white">01. 视频选题与目标体量设定</h2>
              <div className="text-xs text-slate-400 tabular-nums">
                <span>规划 {actCount} 幕</span>
                <span className="mx-1.5">·</span>
                <span>共 {plannedSlots.length} 镜</span>
                <span className="mx-1.5">·</span>
                <span>Flow 导出 {exportClipCount} 条文件</span>
                <span className="mx-1.5">·</span>
                <span>约 {estWords} 字旁白</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label htmlFor="topic-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                  核心创作主题（支持任意科普、商业、教学跟练或剧情命题）
                </label>
                <input
                  id="topic-input"
                  type="text"
                  value={topic}
                  onChange={(e) => onChangeTopic(e.target.value, extraNotes)}
                  placeholder="例如：人体免疫T细胞是如何精准识别并穿孔消灭变异癌细胞的？"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0B0E14] border border-[#242C3D] rounded-md text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="extra-notes-input" className="block text-xs font-medium text-slate-400 mb-1.5">
                  补充创作细节 / 必现知识点（选填）
                </label>
                <input
                  id="extra-notes-input"
                  type="text"
                  value={extraNotes}
                  onChange={(e) => onChangeTopic(topic, e.target.value)}
                  placeholder="例如：必须包含微绒毛扫描识别、穿孔素打孔、颗粒酶注入三个核心物理阶段"
                  className="w-full px-3.5 py-2 text-xs bg-[#0B0E14] border border-[#242C3D] rounded-md text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="duration-range" className="font-medium text-slate-300">
                    目标成片总时长
                  </label>
                  <span className="font-mono text-blue-300 tabular-nums">
                    {selection.targetDurationSec} 秒 ({Math.floor(selection.targetDurationSec / 60)}分{selection.targetDurationSec % 60}秒)
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <input
                    id="duration-range"
                    type="range"
                    min={15}
                    max={660}
                    step={5}
                    value={selection.targetDurationSec}
                    onChange={(e) => onUpdateSelection({ targetDurationSec: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                  <input
                    type="number"
                    aria-label="精确目标总秒数"
                    min={10}
                    max={1800}
                    value={selection.targetDurationSec}
                    onChange={(e) =>
                      onUpdateSelection({ targetDurationSec: Math.max(10, Number(e.target.value) || 30) })
                    }
                    className="w-20 px-2 py-1 text-xs font-mono bg-[#0B0E14] border border-[#242C3D] rounded text-right text-slate-100 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="cpm-range" className="font-medium text-slate-300">
                    每分钟语速字数比 (CPM)
                  </label>
                  <span className="font-mono text-slate-200 tabular-nums">
                    {selection.targetCharsPerMinute} 字/分钟
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <input
                    id="cpm-range"
                    type="range"
                    min={120}
                    max={340}
                    step={5}
                    value={selection.targetCharsPerMinute}
                    onChange={(e) => onUpdateSelection({ targetCharsPerMinute: Number(e.target.value) })}
                    className="w-full accent-blue-500"
                  />
                  <input
                    type="number"
                    aria-label="精确每分钟语速字数"
                    min={100}
                    max={400}
                    value={selection.targetCharsPerMinute}
                    onChange={(e) =>
                      onUpdateSelection({ targetCharsPerMinute: Math.max(100, Number(e.target.value) || 220) })
                    }
                    className="w-20 px-2 py-1 text-xs font-mono bg-[#0B0E14] border border-[#242C3D] rounded text-right text-slate-100 tabular-nums"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 模块 B：六大高自由度预设矩阵（全参数可调 + 自定义另存） */}
          <section className="p-5 bg-[#12161F] border border-[#1E2533] rounded-lg flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-white">02. 六大高自由度预设矩阵（全参数可调与本地保存）</h2>
              {saveFeedback && (
                <span className="text-xs font-medium text-emerald-400">{saveFeedback}</span>
              )}
            </div>

            {/* 6 大分类切换栏 */}
            <div
              role="tablist"
              aria-label="六大预设分类"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 p-1 bg-[#0B0E14] border border-[#1E2533] rounded-lg"
            >
              {MATRIX_TABS.map((tab) => {
                const active = activeMatrixTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    role="tab"
                    type="button"
                    aria-selected={active}
                    onClick={() => setActiveMatrixTab(tab.key)}
                    className={`px-2.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-[#1D2434] text-white shadow-xs'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* 分类 1：视觉画风库 */}
            {activeMatrixTab === 'visual' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-1">
                  {presets.visualStyles.map((vs) => {
                    const selected = vs.id === currentVisual.id;
                    return (
                      <div
                        key={vs.id}
                        className={`flex items-start justify-between gap-2 p-3 rounded-md border transition-colors ${
                          selected
                            ? 'bg-blue-950/25 border-blue-500/60'
                            : 'bg-[#0E121A] border-[#1E2533] hover:border-slate-600'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onUpdateSelection({ visualStyleId: vs.id })}
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {vs.name}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1 line-clamp-2">
                            {vs.category} · {vs.description}
                          </div>
                        </button>
                        {vs.isCustom && (
                          <button
                            type="button"
                            aria-label={`删除自定义画风 ${vs.name}`}
                            onClick={() => handleDeleteCustomPreset('visual', vs.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* 当前画风全参数精细可调 */}
                <div className="p-4 bg-[#0B0E14] border border-[#1E2533] rounded-md flex flex-col gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Sliders className="w-3.5 h-3.5 text-blue-400" />
                    <span>当前画风参数微调：{currentVisual.name}</span>
                  </div>
                  <div>
                    <label htmlFor="vs-prefix" className="block text-[11px] text-slate-400 mb-1">
                      英文画风前缀词缀 (Prompt Prefix)
                    </label>
                    <textarea
                      id="vs-prefix"
                      rows={2}
                      value={currentVisual.promptPrefix}
                      onChange={(e) => patchVisualStyle({ promptPrefix: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="vs-suffix" className="block text-[11px] text-slate-400 mb-1">
                        英文质感与镜头后缀 (Prompt Suffix)
                      </label>
                      <textarea
                        id="vs-suffix"
                        rows={2}
                        value={currentVisual.promptSuffix}
                        onChange={(e) => patchVisualStyle({ promptSuffix: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-200 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="vs-neg" className="block text-[11px] text-slate-400 mb-1">
                        严禁出现的负向元素 (Negative Prompt)
                      </label>
                      <textarea
                        id="vs-neg"
                        rows={2}
                        value={currentVisual.negativePrompt}
                        onChange={(e) => patchVisualStyle({ negativePrompt: e.target.value })}
                        className="w-full px-3 py-2 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-200 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 分类 2：画幅与平台规范库 */}
            {activeMatrixTab === 'aspect' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {presets.aspectRatios.map((ar) => {
                    const selected = ar.id === currentAspect.id;
                    return (
                      <div
                        key={ar.id}
                        className={`flex items-start justify-between gap-2 p-3 rounded-md border transition-colors ${
                          selected
                            ? 'bg-blue-950/25 border-blue-500/60'
                            : 'bg-[#0E121A] border-[#1E2533] hover:border-slate-600'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSelection({
                              aspectRatioId: ar.id,
                              customWidth: ar.width,
                              customHeight: ar.height,
                            })
                          }
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {ar.name}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                            {ar.width}×{ar.height} · {ar.platformDesc}
                          </div>
                        </button>
                        {ar.isCustom && (
                          <button
                            type="button"
                            aria-label={`删除自定义画幅 ${ar.name}`}
                            onClick={() => handleDeleteCustomPreset('aspect', ar.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 bg-[#0B0E14] border border-[#1E2533] rounded-md flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-200">
                      分辨率与平台 UI 遮挡安全框设置
                    </span>
                    <label className="flex items-center gap-2 text-xs text-amber-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selection.showSafeZoneOverlay}
                        onChange={(e) => onUpdateSelection({ showSafeZoneOverlay: e.target.checked })}
                        className="accent-amber-500 rounded"
                      />
                      开启平台 UI 遮挡安全区辅助框（导出成片自动隐藏）
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label htmlFor="ar-width" className="block text-[11px] text-slate-400 mb-1">
                        画布宽度 (px)
                      </label>
                      <input
                        id="ar-width"
                        type="number"
                        min={360}
                        max={3840}
                        step={2}
                        value={effectiveWidth}
                        onChange={(e) => {
                          const w = Math.max(360, Number(e.target.value) || 1080);
                          onUpdateSelection({ customWidth: w });
                          patchAspectRatio({ width: w });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="ar-height" className="block text-[11px] text-slate-400 mb-1">
                        画布高度 (px)
                      </label>
                      <input
                        id="ar-height"
                        type="number"
                        min={360}
                        max={3840}
                        step={2}
                        value={effectiveHeight}
                        onChange={(e) => {
                          const h = Math.max(360, Number(e.target.value) || 1920);
                          onUpdateSelection({ customHeight: h });
                          patchAspectRatio({ height: h });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="sz-bottom" className="block text-[11px] text-slate-400 mb-1">
                        底部遮挡安全边界 (%)
                      </label>
                      <input
                        id="sz-bottom"
                        type="number"
                        min={0}
                        max={40}
                        value={currentAspect.safeZone.bottomPercent}
                        onChange={(e) =>
                          patchAspectRatio({
                            safeZone: {
                              ...currentAspect.safeZone,
                              bottomPercent: Number(e.target.value) || 15,
                            },
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="sz-right" className="block text-[11px] text-slate-400 mb-1">
                        右侧图标栏边界 (%)
                      </label>
                      <input
                        id="sz-right"
                        type="number"
                        min={0}
                        max={35}
                        value={currentAspect.safeZone.rightPercent}
                        onChange={(e) =>
                          patchAspectRatio({
                            safeZone: {
                              ...currentAspect.safeZone,
                              rightPercent: Number(e.target.value) || 6,
                            },
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 分类 3：叙事文风与节奏库 */}
            {activeMatrixTab === 'narrative' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {presets.narrativeStyles.map((ns) => {
                    const selected = ns.id === currentNarrative.id;
                    return (
                      <div
                        key={ns.id}
                        className={`flex items-start justify-between gap-2 p-3 rounded-md border transition-colors ${
                          selected
                            ? 'bg-blue-950/25 border-blue-500/60'
                            : 'bg-[#0E121A] border-[#1E2533] hover:border-slate-600'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateSelection({
                              narrativeStyleId: ns.id,
                              targetCharsPerMinute: ns.charsPerMinute,
                              targetDurationSec: ns.defaultDurationSec,
                            })
                          }
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {ns.name}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-1">
                            建议语速 {ns.charsPerMinute} 字/分 · {ns.description}
                          </div>
                        </button>
                        {ns.isCustom && (
                          <button
                            type="button"
                            aria-label={`删除自定义文风 ${ns.name}`}
                            onClick={() => handleDeleteCustomPreset('narrative', ns.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 bg-[#0B0E14] border border-[#1E2533] rounded-md flex flex-col gap-3">
                  <div>
                    <label htmlFor="ns-tone" className="block text-[11px] text-slate-400 mb-1">
                      叙事语态与节奏核心指令
                    </label>
                    <textarea
                      id="ns-tone"
                      rows={2}
                      value={currentNarrative.toneInstruction}
                      onChange={(e) => patchNarrativeStyle({ toneInstruction: e.target.value })}
                      className="w-full px-3 py-2 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label htmlFor="ns-hook" className="block text-[11px] text-slate-400 mb-1">
                      开篇黄金钩子策略 (Hook Strategy)
                    </label>
                    <input
                      id="ns-hook"
                      type="text"
                      value={currentNarrative.hookStrategy}
                      onChange={(e) => patchNarrativeStyle({ hookStrategy: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-200 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 分类 4：Google Flow 镜头编排策略库 */}
            {activeMatrixTab === 'flow' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 gap-2.5">
                  {presets.flowStrategies.map((fs) => {
                    const selected = fs.id === currentFlow.id;
                    return (
                      <div
                        key={fs.id}
                        className={`flex items-start justify-between gap-2 p-3 rounded-md border transition-colors ${
                          selected
                            ? 'bg-blue-950/25 border-blue-500/60'
                            : 'bg-[#0E121A] border-[#1E2533] hover:border-slate-600'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onUpdateSelection({ flowStrategyId: fs.id })}
                          className="text-left flex-1"
                        >
                          <div className="text-xs font-semibold text-slate-100">{fs.name}</div>
                          <div className="text-[11px] text-slate-400 mt-1">{fs.description}</div>
                        </button>
                        {fs.isCustom && (
                          <button
                            type="button"
                            aria-label={`删除自定义编排策略 ${fs.name}`}
                            onClick={() => handleDeleteCustomPreset('flow', fs.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 bg-[#0B0E14] border border-[#1E2533] rounded-md grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="fs-act-dur" className="block text-[11px] text-slate-400 mb-1">
                      单幕目标跨度秒数 (如 25s=15+10)
                    </label>
                    <input
                      id="fs-act-dur"
                      type="number"
                      min={15}
                      max={120}
                      step={5}
                      value={currentFlow.targetActDurationSec}
                      onChange={(e) =>
                        patchFlowStrategy({ targetActDurationSec: Math.max(15, Number(e.target.value) || 25) })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="fs-first-max" className="block text-[11px] text-slate-400 mb-1">
                      Flow 首镜新建秒数上限 (≤15s)
                    </label>
                    <input
                      id="fs-first-max"
                      type="number"
                      min={5}
                      max={15}
                      value={currentFlow.firstShotMaxSec}
                      onChange={(e) =>
                        patchFlowStrategy({
                          firstShotMaxSec: Math.min(15, Math.max(5, Number(e.target.value) || 15)),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="fs-indep-sec" className="block text-[11px] text-slate-400 mb-1">
                      独立快剪单镜秒数 (3s~15s)
                    </label>
                    <input
                      id="fs-indep-sec"
                      type="number"
                      min={3}
                      max={15}
                      value={currentFlow.independentShotSec}
                      onChange={(e) =>
                        patchFlowStrategy({
                          independentShotSec: Math.min(15, Math.max(3, Number(e.target.value) || 8)),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 分类 5：标题与字幕视觉行为库 */}
            {activeMatrixTab === 'title' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {presets.titleSubtitles.map((ts) => {
                    const selected = ts.id === currentTitle.id;
                    return (
                      <div
                        key={ts.id}
                        className={`flex items-start justify-between gap-2 p-3 rounded-md border transition-colors ${
                          selected
                            ? 'bg-blue-950/25 border-blue-500/60'
                            : 'bg-[#0E121A] border-[#1E2533] hover:border-slate-600'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onUpdateSelection({ titleSubtitleId: ts.id })}
                          className="text-left flex-1"
                        >
                          <div className="text-xs font-semibold text-slate-100">{ts.name}</div>
                          <div className="text-[11px] text-slate-400 mt-1">{ts.description}</div>
                        </button>
                        {ts.isCustom && (
                          <button
                            type="button"
                            aria-label={`删除自定义字幕预设 ${ts.name}`}
                            onClick={() => handleDeleteCustomPreset('title', ts.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 bg-[#0B0E14] border border-[#1E2533] rounded-md grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="col-span-2">
                    <label htmlFor="ts-skin" className="block text-[11px] text-slate-400 mb-1">
                      标题花字视觉皮肤
                    </label>
                    <select
                      id="ts-skin"
                      value={currentTitle.titleSkin}
                      onChange={(e) => patchTitleSubtitle({ titleSkin: e.target.value as TitleSkinId })}
                      className="w-full px-2.5 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100"
                    >
                      {(Object.keys(TITLE_SKIN_LABELS) as TitleSkinId[]).map((skinKey) => (
                        <option key={skinKey} value={skinKey}>
                          {TITLE_SKIN_LABELS[skinKey].name} — {TITLE_SKIN_LABELS[skinKey].desc}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="ts-hold-sec" className="block text-[11px] text-slate-400 mb-1">
                      限时弹出显示秒数 (s)
                    </label>
                    <input
                      id="ts-hold-sec"
                      type="number"
                      step={0.5}
                      min={1}
                      max={15}
                      value={currentTitle.titleDurationSec}
                      onChange={(e) =>
                        patchTitleSubtitle({ titleDurationSec: Math.max(0.5, Number(e.target.value) || 3.5) })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>

                  <div>
                    <label htmlFor="ts-max-chars" className="block text-[11px] text-slate-400 mb-1">
                      字幕单句断行字数
                    </label>
                    <input
                      id="ts-max-chars"
                      type="number"
                      min={8}
                      max={30}
                      value={currentTitle.maxCharsPerSubtitleLine}
                      onChange={(e) =>
                        patchTitleSubtitle({
                          maxCharsPerSubtitleLine: Math.max(8, Number(e.target.value) || 16),
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>

                  <div>
                    <label htmlFor="ts-font-px" className="block text-[11px] text-slate-400 mb-1">
                      字幕基准字号 (px)
                    </label>
                    <input
                      id="ts-font-px"
                      type="number"
                      min={24}
                      max={76}
                      value={currentTitle.subtitleFontSizePx}
                      onChange={(e) =>
                        patchTitleSubtitle({ subtitleFontSizePx: Number(e.target.value) || 42 })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>

                  <div>
                    <label htmlFor="ts-stroke" className="block text-[11px] text-slate-400 mb-1">
                      字幕描边粗细 (px)
                    </label>
                    <input
                      id="ts-stroke"
                      type="number"
                      min={0}
                      max={12}
                      value={currentTitle.subtitleStrokeWidthPx}
                      onChange={(e) =>
                        patchTitleSubtitle({ subtitleStrokeWidthPx: Number(e.target.value) || 0 })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>

                  <div>
                    <label htmlFor="ts-bottom-pct" className="block text-[11px] text-slate-400 mb-1">
                      字幕距底部安全高度 (%)
                    </label>
                    <input
                      id="ts-bottom-pct"
                      type="number"
                      min={5}
                      max={40}
                      value={currentTitle.subtitleBottomPercent}
                      onChange={(e) =>
                        patchTitleSubtitle({ subtitleBottomPercent: Number(e.target.value) || 18 })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>

                  <div className="flex flex-col justify-end gap-1.5">
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={currentTitle.smartPunctuationSplit}
                        onChange={(e) => patchTitleSubtitle({ smartPunctuationSplit: e.target.checked })}
                        className="accent-blue-500"
                      />
                      标点智能断短句
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* 分类 6：混音与声学场景库 */}
            {activeMatrixTab === 'audio' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {presets.audioMixes.map((am) => {
                    const selected = am.id === currentAudio.id;
                    return (
                      <div
                        key={am.id}
                        className={`flex items-start justify-between gap-2 p-3 rounded-md border transition-colors ${
                          selected
                            ? 'bg-blue-950/25 border-blue-500/60'
                            : 'bg-[#0E121A] border-[#1E2533] hover:border-slate-600'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onUpdateSelection({ audioMixId: am.id })}
                          className="text-left flex-1"
                        >
                          <div className="text-xs font-semibold text-slate-100">{am.name}</div>
                          <div className="text-[11px] text-slate-400 mt-1">{am.description}</div>
                        </button>
                        {am.isCustom && (
                          <button
                            type="button"
                            aria-label={`删除自定义混音预设 ${am.name}`}
                            onClick={() => handleDeleteCustomPreset('audio', am.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 bg-[#0B0E14] border border-[#1E2533] rounded-md grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="am-voice-db" className="block text-[11px] text-slate-400 mb-1">
                      旁白人声增益 (dB)
                    </label>
                    <input
                      id="am-voice-db"
                      type="number"
                      step={0.5}
                      min={-12}
                      max={6}
                      value={currentAudio.voiceGainDb}
                      onChange={(e) => patchAudioMix({ voiceGainDb: Number(e.target.value) || 0 })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="am-bgm-db" className="block text-[11px] text-slate-400 mb-1">
                      配乐基准音量 (dB)
                    </label>
                    <input
                      id="am-bgm-db"
                      type="number"
                      step={0.5}
                      min={-36}
                      max={0}
                      value={currentAudio.bgmBaseGainDb}
                      onChange={(e) => patchAudioMix({ bgmBaseGainDb: Number(e.target.value) || -10 })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="am-duck-db" className="block text-[11px] text-slate-400 mb-1">
                      人声侧链闪避压低深度 (dB)
                    </label>
                    <input
                      id="am-duck-db"
                      type="number"
                      step={0.5}
                      min={0}
                      max={24}
                      value={currentAudio.duckingDepthDb}
                      onChange={(e) => patchAudioMix({ duckingDepthDb: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="am-release-ms" className="block text-[11px] text-slate-400 mb-1">
                      气口配乐恢复速度 (ms)
                    </label>
                    <input
                      id="am-release-ms"
                      type="number"
                      step={20}
                      min={80}
                      max={2000}
                      value={currentAudio.releaseMs}
                      onChange={(e) => patchAudioMix({ releaseMs: Math.max(80, Number(e.target.value) || 400) })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-slate-100 tabular-nums"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 通用“另存为我的预设”持久化保存条 */}
            <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#1E2533]">
              <input
                type="text"
                aria-label="自定义新预设名称"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                placeholder="输入自定义预设名称，将当前微调参数持久化另存到浏览器本地..."
                className="flex-1 min-w-[220px] px-3 py-1.5 text-xs bg-[#0B0E14] border border-[#242C3D] rounded-md text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleSaveAsCustomPreset}
                className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-100 bg-[#1F2737] hover:bg-[#2A354B] border border-[#313D54] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5 text-blue-400" />
                另存为我的预设
              </button>
            </div>
          </section>

          {/* 模块 C：可拔插“特殊制片要求（Director Guardrails）”规则引擎 */}
          <section className="p-5 bg-[#12161F] border border-[#1E2533] rounded-lg flex flex-col gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-white">
                  03. 特殊制片要求规则引擎 (Director Guardrails)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  按需勾选制片约束：同时注入外部导演提示词并联动控制后期合成器行为（已启用 {activeGuardrails.length} 项）
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddGuardrail((v) => !v)}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-300 bg-blue-950/40 hover:bg-blue-900/50 border border-blue-500/40 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                新增自定义特殊要求
              </button>
            </div>

            {showAddGuardrail && (
              <form
                onSubmit={handleAddCustomGuardrail}
                className="p-4 bg-[#0B0E14] border border-blue-500/40 rounded-md flex flex-col gap-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="gr-new-label" className="block text-[11px] text-slate-300 mb-1">
                      规则短名称（必填）
                    </label>
                    <input
                      id="gr-new-label"
                      type="text"
                      required
                      value={customGrLabel}
                      onChange={(e) => setCustomGrLabel(e.target.value)}
                      placeholder="例如：解剖比例零夸张 / 严禁人物正脸特写"
                      className="w-full px-3 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="gr-new-summary" className="block text-[11px] text-slate-300 mb-1">
                      简短说明（选填）
                    </label>
                    <input
                      id="gr-new-summary"
                      type="text"
                      value={customGrSummary}
                      onChange={(e) => setCustomGrSummary(e.target.value)}
                      placeholder="一句话概括该规则的作用"
                      className="w-full px-3 py-1.5 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="gr-new-dir" className="block text-[11px] text-slate-300 mb-1">
                    注入导演提示词的详细强制指令（必填）
                  </label>
                  <textarea
                    id="gr-new-dir"
                    rows={2}
                    required
                    value={customGrDirective}
                    onChange={(e) => setCustomGrDirective(e.target.value)}
                    placeholder="输入将自动编译进外部大模型导演指令的具体规范要求..."
                    className="w-full px-3 py-2 text-xs bg-[#12161F] border border-[#242C3D] rounded text-slate-100"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAddGuardrail(false)}
                    className="px-3 py-1.5 text-xs text-slate-400 hover:text-slate-200"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-md"
                  >
                    保存并启用该特殊要求
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 gap-2.5">
              {presets.guardrails.map((gr) => (
                <div
                  key={gr.id}
                  className={`p-3.5 rounded-md border transition-colors ${
                    gr.enabled
                      ? 'bg-[#0E1524] border-blue-500/45'
                      : 'bg-[#0B0E14] border-[#1E2533] opacity-75'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-[220px]">
                      <input
                        type="checkbox"
                        checked={gr.enabled}
                        onChange={() => toggleGuardrail(gr.id)}
                        className="mt-0.5 accent-blue-500 rounded"
                      />
                      <div>
                        <div className="text-xs font-semibold text-slate-100">
                          [{gr.label}]
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{gr.summary}</div>
                      </div>
                    </label>

                    <div className="flex items-center gap-2">
                      {gr.paramValue !== undefined && (
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                          <span>{gr.paramLabel}:</span>
                          <input
                            type="number"
                            aria-label={`${gr.label} ${gr.paramLabel}`}
                            step={gr.paramUnit === 's' ? 0.5 : 1}
                            min={1}
                            max={15}
                            value={gr.paramValue}
                            onChange={(e) => {
                              const val = Math.max(1, Number(e.target.value) || 1);
                              updateGuardrailField(gr.id, { paramValue: val });
                              if (gr.enabled && gr.linkedBehavior?.enforceTimedTitlePopout) {
                                patchTitleSubtitle({ titleDurationSec: val });
                              }
                            }}
                            className="w-14 px-1.5 py-0.5 text-xs font-mono bg-[#12161F] border border-[#242C3D] rounded text-right text-blue-300 tabular-nums"
                          />
                          <span>{gr.paramUnit}</span>
                        </div>
                      )}
                      {gr.isCustom && (
                        <button
                          type="button"
                          aria-label={`删除特殊要求 ${gr.label}`}
                          onClick={() => deleteCustomGuardrail(gr.id)}
                          className="p-1 text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {gr.enabled && (
                    <div className="mt-2.5 pl-6">
                      <input
                        type="text"
                        aria-label={`微调 ${gr.label} 提示词指令`}
                        value={gr.promptDirective}
                        onChange={(e) => updateGuardrailField(gr.id, { promptDirective: e.target.value })}
                        className="w-full px-2.5 py-1 text-[11px] bg-[#12161F] border border-[#1E2533] rounded text-slate-300 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* 右栏 (5 cols)：零 API 导演指令编译器输出检视器 */}
        <aside className="xl:col-span-5 xl:sticky xl:top-6 p-5 bg-[#12161F] border border-[#1E2533] rounded-lg flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-white">零 API 导演指令编译器</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                复制下方指令前往任意免费外部网页对话生成标准 JSON，随后导入投喂台
              </p>
            </div>
          </div>

          {/* Google Flow 槽位排期预览摘要 */}
          <div className="p-3 bg-[#0B0E14] border border-[#1E2533] rounded-md flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">Google Flow 镜头排期拓扑预览</span>
              <span className="font-mono text-slate-400 tabular-nums">
                总计 {selection.targetDurationSec}s
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
              {plannedSlots.map((slot) => (
                <div
                  key={slot.globalIndex}
                  className={`px-2 py-1 rounded text-[11px] font-mono tabular-nums border ${
                    slot.flowAction === 'NEW_15S'
                      ? 'bg-blue-950/40 border-blue-500/40 text-blue-200'
                      : slot.flowAction === 'EXTEND_10S'
                      ? 'bg-amber-950/35 border-amber-500/40 text-amber-200'
                      : 'bg-slate-800/60 border-slate-600/50 text-slate-200'
                  }`}
                >
                  M{slot.actIndex}-S{slot.shotIndexInAct}{' '}
                  {slot.flowAction === 'NEW_15S'
                    ? `新建${slot.durationSec}s`
                    : slot.flowAction === 'EXTEND_10S'
                    ? `Extend+${slot.durationSec}s`
                    : `独立${slot.durationSec}s`}
                </div>
              ))}
            </div>
          </div>

          {/* 编译出的完整提示词文本框 */}
          <div>
            <label htmlFor="compiled-prompt-box" className="sr-only">
              编译生成的外部大模型导演指令
            </label>
            <textarea
              id="compiled-prompt-box"
              readOnly
              value={compiledPrompt}
              rows={18}
              className="w-full p-3.5 text-xs font-mono leading-relaxed bg-[#090C12] border border-[#1E2533] rounded-md text-slate-300 focus:outline-none focus:border-blue-500 resize-y"
            />
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyDirectorPrompt}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap"
            >
              {copiedPrompt ? (
                <>
                  <Check className="w-4 h-4" />
                  已复制完整导演指令（去网页粘贴生成 JSON）
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  一键复制导演指令
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onGoToFeeder}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium text-slate-200 bg-[#1B2230] hover:bg-[#252E42] border border-[#2C374F] rounded-md transition-colors whitespace-nowrap"
            >
              前往 Flow 投喂台
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
