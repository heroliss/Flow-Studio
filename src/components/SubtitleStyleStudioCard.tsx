import React, { useState } from 'react';
import {
  BookmarkPlus,
  Eye,
  EyeOff,
  Palette,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import {
  SubtitleBackdropStyleId,
  SubtitleFontFamilyId,
  TitleDisplayMode,
  TitleSkinId,
  TitleSubtitlePreset,
} from '../types/studio';
import { TITLE_SKIN_LABELS } from '../data/defaultPresets';

interface SubtitleStyleStudioCardProps {
  activePreset: TitleSubtitlePreset;
  allPresets: TitleSubtitlePreset[];
  showSafeZoneOverlay: boolean;
  effectiveHoldSec: number;
  onSelectPreset: (presetId: string) => void;
  onPatchPreset: (patch: Partial<TitleSubtitlePreset>) => void;
  onSaveAsCustomPreset: (customName: string) => void;
  onDeleteCustomPreset?: (presetId: string) => void;
  onToggleSafeZone: (show: boolean) => void;
}

const FONT_OPTIONS: Array<{ id: SubtitleFontFamilyId; label: string; sample: string }> = [
  { id: 'sans_modern', label: '现代人文黑体', sample: '清晰百搭' },
  { id: 'serif_cinema', label: '院线纪实宋体', sample: '人文大片' },
  { id: 'rounded_clean', label: '温润亲和圆黑', sample: '柔和舒适' },
  { id: 'tech_mono', label: '科技数字混排', sample: '精密硬核' },
];

const BACKDROP_OPTIONS: Array<{ id: SubtitleBackdropStyleId; label: string }> = [
  { id: 'glass_pill', label: '磨砂圆角胶囊' },
  { id: 'cinema_shadow', label: '无框电影柔影' },
  { id: 'lower_vignette', label: '底部羽化暗晕' },
  { id: 'editorial_tag', label: '现代杂志签条' },
];

const CURATED_COLOR_PAIRS: Array<{
  label: string;
  text: string;
  accent: string;
  highlight: boolean;
}> = [
  { label: '纪实珍珠金', text: '#F8FAFC', accent: '#FCD34D', highlight: true },
  { label: '院线纯白', text: '#FFFFFF', accent: '#FFFFFF', highlight: false },
  { label: '人文暖象牙', text: '#FAF7F0', accent: '#F59E0B', highlight: true },
  { label: '科技冰晶青', text: '#F0F9FF', accent: '#38BDF8', highlight: true },
  { label: '醒目明黄撞色', text: '#FEF08A', accent: '#FFFFFF', highlight: true },
  { label: '森系薄荷白', text: '#F8FAFC', accent: '#6EE7B7', highlight: true },
];

export const SubtitleStyleStudioCard: React.FC<SubtitleStyleStudioCardProps> = ({
  activePreset,
  allPresets,
  showSafeZoneOverlay,
  effectiveHoldSec,
  onSelectPreset,
  onPatchPreset,
  onSaveAsCustomPreset,
  onDeleteCustomPreset,
  onToggleSafeZone,
}) => {
  const [subTab, setSubTab] = useState<'presets' | 'subtitle' | 'title'>('presets');
  const [customName, setCustomName] = useState('');
  const [savedToast, setSavedToast] = useState('');

  const curFont: SubtitleFontFamilyId = activePreset.fontFamily || 'sans_modern';
  const curBackdrop: SubtitleBackdropStyleId =
    activePreset.subtitleBackdropStyle ||
    (activePreset.subtitleBgOpacity > 0.05 ? 'glass_pill' : 'cinema_shadow');
  const curHoriz = activePreset.subtitleHorizontalPercent ?? 50;
  const curLetterSpacing = activePreset.subtitleLetterSpacingPx ?? 1;
  const curHighlight = activePreset.subtitleHighlightKeywords ?? true;
  const curTitleHoriz = activePreset.titleHorizontalPercent ?? 50;

  const handleSaveCustom = () => {
    const clean = customName.trim() || `我的字幕方案 ${allPresets.filter((p) => p.isCustom).length + 1}`;
    onSaveAsCustomPreset(clean);
    setCustomName('');
    setSavedToast(`已保存预设「${clean}」`);
    window.setTimeout(() => setSavedToast(''), 2400);
  };

  return (
    <section className="p-4 bg-[#12161F] border border-[#1E2533] rounded-lg flex flex-col gap-3">
      {/* 顶栏标题 + 安全区参考开关 */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Type className="w-4 h-4 text-amber-400 shrink-0" />
          <h3 className="text-sm font-semibold text-white">字幕与标题美学工作台</h3>
          <span className="px-1.5 py-0.2 rounded bg-amber-950/60 border border-amber-500/35 text-[10px] font-mono text-amber-300">
            实时所见即所得
          </span>
        </div>

        <button
          type="button"
          onClick={() => onToggleSafeZone(!showSafeZoneOverlay)}
          title="调字幕上下左右位置时可开启平台安全参考线，导出视频时自动隐藏"
          className={`px-2 py-1 rounded text-[11px] font-medium border flex items-center gap-1 transition-colors ${
            showSafeZoneOverlay
              ? 'bg-amber-950/45 border-amber-500/50 text-amber-200'
              : 'bg-[#0B0E14] border-[#242C3D] text-slate-400 hover:text-slate-200'
          }`}
        >
          {showSafeZoneOverlay ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
          <span>安全区辅助线</span>
        </button>
      </div>

      {/* 三档紧凑分段切换：美学预设方案 / 底部字幕精调 / 章节标题精调 */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-md bg-[#0A0D14] border border-[#1C2434] text-xs">
        <button
          type="button"
          onClick={() => setSubTab('presets')}
          className={`py-1.5 px-2 rounded font-medium transition-colors flex items-center justify-center gap-1 ${
            subTab === 'presets'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-3 h-3" />
          <span>预设方案 ({allPresets.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('subtitle')}
          className={`py-1.5 px-2 rounded font-medium transition-colors ${
            subTab === 'subtitle'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          字幕大小与位置
        </button>
        <button
          type="button"
          onClick={() => setSubTab('title')}
          className={`py-1.5 px-2 rounded font-medium transition-colors ${
            subTab === 'title'
              ? 'bg-blue-600 text-white'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          标题皮肤与位置
        </button>
      </div>

      {/* 子面板 1：精选美学预设方案一键切换 */}
      {subTab === 'presets' && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[250px] overflow-y-auto pr-0.5">
            {allPresets.map((p) => {
              const isSelected = p.id === activePreset.id;
              return (
                <div
                  key={p.id}
                  className={`group relative rounded-md border p-2.5 transition-colors flex items-start justify-between gap-1.5 ${
                    isSelected
                      ? 'bg-blue-950/40 border-blue-500/70'
                      : 'bg-[#0C1018] border-[#1D2638] hover:border-[#31415F]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectPreset(p.id)}
                    className="text-left flex-1 min-w-0"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0"
                        style={{ backgroundColor: p.subtitleAccentColor || p.subtitleTextColor }}
                      />
                      <span className="text-xs font-semibold text-slate-100 truncate">
                        {p.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-2 leading-snug">
                      {p.description}
                    </p>
                  </button>
                  {p.isCustom && onDeleteCustomPreset && (
                    <button
                      type="button"
                      title="删除该自定义预设"
                      onClick={() => onDeleteCustomPreset(p.id)}
                      className="p-1 text-slate-500 hover:text-rose-400 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between gap-2 pt-0.5">
            <span>点选任意方案左侧监视器即刻生效，也可切到右侧两栏自由微调字号与位置。</span>
          </div>
        </div>
      )}

      {/* 子面板 2：底部字幕全方位自定义（开关 / 字体 / 底衬 / 字号 / 上下左右位置 / 字距 / 配色） */}
      {subTab === 'subtitle' && (
        <div className="flex flex-col gap-3 text-xs">
          {/* 快捷开关行 */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#0B0F17] border border-[#1C2536]">
            <label className="flex items-center gap-1.5 text-slate-200 cursor-pointer font-medium">
              <input
                type="checkbox"
                checked={activePreset.subtitleEnabled}
                onChange={(e) => onPatchPreset({ subtitleEnabled: e.target.checked })}
                className="accent-blue-500"
              />
              <span>启用画面内嵌字幕</span>
            </label>

            <label
              title="自动识别数字、百分比、科学量词（如 300秒、百亿、15微米）及引号重点词并用强调色优雅提亮"
              className="flex items-center gap-1.5 text-amber-200 cursor-pointer"
            >
              <input
                type="checkbox"
                checked={curHighlight}
                onChange={(e) => onPatchPreset({ subtitleHighlightKeywords: e.target.checked })}
                className="accent-amber-500"
              />
              <span>数字/重点词高亮</span>
            </label>
          </div>

          {/* 字体气质 + 底衬质感 */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="sub-font-family" className="block text-[11px] text-slate-400 mb-1">
                字体美学气质
              </label>
              <select
                id="sub-font-family"
                value={curFont}
                onChange={(e) =>
                  onPatchPreset({ fontFamily: e.target.value as SubtitleFontFamilyId })
                }
                className="w-full px-2 py-1.5 text-xs bg-[#0B0E14] border border-[#242C3D] rounded text-slate-200"
              >
                {FONT_OPTIONS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}（{f.sample}）
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sub-backdrop-style" className="block text-[11px] text-slate-400 mb-1">
                字幕底衬风格
              </label>
              <select
                id="sub-backdrop-style"
                value={curBackdrop}
                onChange={(e) => {
                  const nextStyle = e.target.value as SubtitleBackdropStyleId;
                  const patch: Partial<TitleSubtitlePreset> = {
                    subtitleBackdropStyle: nextStyle,
                  };
                  if (nextStyle !== 'cinema_shadow' && activePreset.subtitleBgOpacity < 0.12) {
                    patch.subtitleBgOpacity = 0.45;
                  }
                  onPatchPreset(patch);
                }}
                className="w-full px-2 py-1.5 text-xs bg-[#0B0E14] border border-[#242C3D] rounded text-slate-200"
              >
                {BACKDROP_OPTIONS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 大小 + 上下位置 + 左右位置 + 字距 */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <label htmlFor="sub-size-slider">字幕字号大小</label>
                <span className="font-mono text-blue-300 tabular-nums">
                  {activePreset.subtitleFontSizePx} px
                </span>
              </div>
              <input
                id="sub-size-slider"
                type="range"
                min={26}
                max={68}
                step={1}
                value={activePreset.subtitleFontSizePx}
                onChange={(e) => onPatchPreset({ subtitleFontSizePx: Number(e.target.value) })}
                className="w-full accent-blue-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <label htmlFor="sub-bottom-slider">上下位置 (距底部)</label>
                <span className="font-mono text-emerald-300 tabular-nums">
                  {activePreset.subtitleBottomPercent}%
                </span>
              </div>
              <input
                id="sub-bottom-slider"
                type="range"
                min={5}
                max={45}
                step={0.5}
                value={activePreset.subtitleBottomPercent}
                onChange={(e) => onPatchPreset({ subtitleBottomPercent: Number(e.target.value) })}
                className="w-full accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <label htmlFor="sub-horiz-slider">左右水平位置</label>
                <button
                  type="button"
                  title="点击一键恢复水平居中 (50%)"
                  onClick={() => onPatchPreset({ subtitleHorizontalPercent: 50 })}
                  className="font-mono text-cyan-300 hover:text-white flex items-center gap-0.5 tabular-nums"
                >
                  <span>{curHoriz === 50 ? '50% 居中' : `${curHoriz}%`}</span>
                  {curHoriz !== 50 && <RotateCcw className="w-2.5 h-2.5" />}
                </button>
              </div>
              <input
                id="sub-horiz-slider"
                type="range"
                min={20}
                max={80}
                step={1}
                value={curHoriz}
                onChange={(e) =>
                  onPatchPreset({ subtitleHorizontalPercent: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <label htmlFor="sub-spacing-slider">字间距与呼吸感</label>
                <span className="font-mono text-slate-200 tabular-nums">
                  +{curLetterSpacing.toFixed(1)} px
                </span>
              </div>
              <input
                id="sub-spacing-slider"
                type="range"
                min={0}
                max={6}
                step={0.5}
                value={curLetterSpacing}
                onChange={(e) =>
                  onPatchPreset({ subtitleLetterSpacingPx: Number(e.target.value) })
                }
                className="w-full accent-indigo-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <label htmlFor="sub-bg-slider">底衬不透明度</label>
                <span className="font-mono text-slate-300 tabular-nums">
                  {Math.round(activePreset.subtitleBgOpacity * 100)}%
                </span>
              </div>
              <input
                id="sub-bg-slider"
                type="range"
                min={0}
                max={0.88}
                step={0.04}
                value={activePreset.subtitleBgOpacity}
                onChange={(e) => onPatchPreset({ subtitleBgOpacity: Number(e.target.value) })}
                className="w-full accent-slate-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <label htmlFor="sub-stroke-slider">防发虚描边粗细</label>
                <span className="font-mono text-slate-300 tabular-nums">
                  {activePreset.subtitleStrokeWidthPx} px
                </span>
              </div>
              <input
                id="sub-stroke-slider"
                type="range"
                min={0}
                max={8}
                step={0.5}
                value={activePreset.subtitleStrokeWidthPx}
                onChange={(e) => onPatchPreset({ subtitleStrokeWidthPx: Number(e.target.value) })}
                className="w-full accent-slate-400"
              />
            </div>
          </div>

          {/* 电影级配色快选 + 自由拾色器 */}
          <div className="p-2.5 rounded bg-[#0B0F17] border border-[#1C2536] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-300 flex items-center gap-1 font-medium">
                <Palette className="w-3 h-3 text-amber-400" />
                精选电影配色一键切换
              </span>
              <div className="flex items-center gap-2 text-[11px]">
                <label className="flex items-center gap-1 text-slate-400 cursor-pointer">
                  <span>主字</span>
                  <input
                    type="color"
                    value={activePreset.subtitleTextColor || '#FFFFFF'}
                    onChange={(e) => onPatchPreset({ subtitleTextColor: e.target.value })}
                    className="w-5 h-5 rounded border border-white/20 bg-transparent cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-1 text-slate-400 cursor-pointer">
                  <span>重点</span>
                  <input
                    type="color"
                    value={activePreset.subtitleAccentColor || '#FCD34D'}
                    onChange={(e) =>
                      onPatchPreset({
                        subtitleAccentColor: e.target.value,
                        subtitleHighlightKeywords: true,
                      })
                    }
                    className="w-5 h-5 rounded border border-white/20 bg-transparent cursor-pointer"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {CURATED_COLOR_PAIRS.map((cp) => {
                const active =
                  activePreset.subtitleTextColor?.toUpperCase() === cp.text.toUpperCase() &&
                  activePreset.subtitleAccentColor?.toUpperCase() === cp.accent.toUpperCase() &&
                  curHighlight === cp.highlight;
                return (
                  <button
                    key={cp.label}
                    type="button"
                    onClick={() =>
                      onPatchPreset({
                        subtitleTextColor: cp.text,
                        subtitleAccentColor: cp.accent,
                        subtitleHighlightKeywords: cp.highlight,
                      })
                    }
                    className={`px-2 py-1 rounded text-[11px] border flex items-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-blue-950/60 border-blue-400 text-white'
                        : 'bg-[#121826] border-[#232F46] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <span className="inline-flex items-center">
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/40"
                        style={{ backgroundColor: cp.text }}
                      />
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/40 -ml-1"
                        style={{ backgroundColor: cp.accent }}
                      />
                    </span>
                    <span>{cp.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 子面板 3：章节大标题皮肤、大小与上下左右位置 */}
      {subTab === 'title' && (
        <div className="flex flex-col gap-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="live-title-mode-v72" className="block text-[11px] text-slate-400 mb-1">
                章节标题展示模式
              </label>
              <select
                id="live-title-mode-v72"
                value={activePreset.titleMode}
                onChange={(e) =>
                  onPatchPreset({ titleMode: e.target.value as TitleDisplayMode })
                }
                className="w-full px-2 py-1.5 text-xs bg-[#0B0E14] border border-[#242C3D] rounded text-slate-200"
              >
                <option value="timed_popout">每章开头限时弹出 ({effectiveHoldSec}s淡出)</option>
                <option value="minimal_corner_bar">左上极简常驻栏目角标</option>
                <option value="intro_cover_only">仅片头前 4s 封面主标题</option>
                <option value="clean_none">纯净无章节标题</option>
              </select>
            </div>

            <div>
              <label htmlFor="live-title-skin-v72" className="block text-[11px] text-slate-400 mb-1">
                标题花字视觉皮肤 (7款)
              </label>
              <select
                id="live-title-skin-v72"
                value={activePreset.titleSkin}
                onChange={(e) => onPatchPreset({ titleSkin: e.target.value as TitleSkinId })}
                className="w-full px-2 py-1.5 text-xs bg-[#0B0E14] border border-[#242C3D] rounded text-slate-200"
              >
                {(Object.keys(TITLE_SKIN_LABELS) as TitleSkinId[]).map((k) => (
                  <option key={k} value={k}>
                    {TITLE_SKIN_LABELS[k].name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <label htmlFor="title-scale-slider">标题字号缩放</label>
                <span className="font-mono text-amber-300 tabular-nums">
                  {Math.round((activePreset.titleScale || 1) * 100)}%
                </span>
              </div>
              <input
                id="title-scale-slider"
                type="range"
                min={0.65}
                max={1.5}
                step={0.05}
                value={activePreset.titleScale || 1}
                onChange={(e) => onPatchPreset({ titleScale: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <label htmlFor="title-hold-slider">弹出驻留秒数</label>
                <span className="font-mono text-slate-200 tabular-nums">
                  {activePreset.titleDurationSec} s
                </span>
              </div>
              <input
                id="title-hold-slider"
                type="range"
                min={1.5}
                max={8}
                step={0.5}
                value={Math.min(8, Math.max(1.5, activePreset.titleDurationSec || 3.5))}
                onChange={(e) => onPatchPreset({ titleDurationSec: Number(e.target.value) })}
                className="w-full accent-blue-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <label htmlFor="title-top-slider">标题上下位置 (距顶)</label>
                <span className="font-mono text-emerald-300 tabular-nums">
                  {activePreset.titleTopOffsetPercent}%
                </span>
              </div>
              <input
                id="title-top-slider"
                type="range"
                min={6}
                max={38}
                step={0.5}
                value={activePreset.titleTopOffsetPercent}
                onChange={(e) => onPatchPreset({ titleTopOffsetPercent: Number(e.target.value) })}
                className="w-full accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <label htmlFor="title-horiz-slider">标题左右位置</label>
                <button
                  type="button"
                  onClick={() => onPatchPreset({ titleHorizontalPercent: 50 })}
                  className="font-mono text-cyan-300 hover:text-white flex items-center gap-0.5 tabular-nums"
                >
                  <span>{curTitleHoriz === 50 ? '50% 居中' : `${curTitleHoriz}%`}</span>
                  {curTitleHoriz !== 50 && <RotateCcw className="w-2.5 h-2.5" />}
                </button>
              </div>
              <input
                id="title-horiz-slider"
                type="range"
                min={18}
                max={82}
                step={1}
                value={curTitleHoriz}
                onChange={(e) =>
                  onPatchPreset({ titleHorizontalPercent: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            提示：拖动左侧监视器进度条到每章开头前 3 秒（如 `00:00`），即可实时预览标题弹出位置与花字皮肤。
          </p>
        </div>
      )}

      {/* 底部：一键将当前精调好的样式另存为自定义预设 */}
      <div className="flex items-center gap-1.5 pt-2 border-t border-[#1D2535]">
        <input
          type="text"
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          placeholder="输入名称将当前字号/位置/配色存为预设..."
          className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#090C12] border border-[#222C40] rounded text-slate-200 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={handleSaveCustom}
          className="px-2.5 py-1.5 rounded bg-[#1B2840] hover:bg-[#253759] border border-blue-500/40 text-blue-200 text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <BookmarkPlus className="w-3.5 h-3.5" />
          <span>存为预设</span>
        </button>
      </div>
      {savedToast && <div className="text-[11px] text-emerald-300 font-medium">{savedToast}</div>}
    </section>
  );
};
