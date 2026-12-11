import { FlowProject, VideoImportTopology } from '../types/studio';

export interface DiscoveredFlowClipMeta {
  clipId: string;
  url: string;
  cleanUrl: string;
  durationSec: number;
  width: number;
  height: number;
  visualTop: number;
  visualLeft: number;
  tileImgNorm?: string;
  cardKeySig?: string;
}

export function normalizeHarvestFingerprint(rawUrl?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim().split('#')[0];
  if (!trimmed || trimmed.startsWith('data:image/svg')) return '';
  if (trimmed.startsWith('blob:')) return trimmed;
  try {
    const u = new URL(trimmed, 'https://flow.google.com');
    const cleanPath = u.pathname.replace(/=[a-zA-Z0-9_-]+$/, '');
    return u.origin + cleanPath;
  } catch {
    return trimmed.split('?')[0].replace(/=[a-zA-Z0-9_-]+$/, '');
  }
}

export interface PlannedHarvestClip extends DiscoveredFlowClipMeta {
  chronologicalIndex: number;
  assignedTargetId: string;
  suggestedFileName: string;
}

export interface HarvestSelectionPlan {
  topology: VideoImportTopology;
  selectedClips: PlannedHarvestClip[];
  droppedRetryClipCount: number;
}

function sanitizeFileSegment(text: string): string {
  return (
    text
      .replace(/[\\/:*?"<>|\s]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28) || 'Clip'
  );
}

/**
 * Google Flow 主画布将最新生成的卡片排在最左上角（按行从上到下、同行从左到右为「最新 → 最旧」）。
 * 本函数纯确定性地完成：
 * 1. 按 cleanUrl 去重（若同一 URL 出现多次，保留已知真实时长更完整的一条）
 * 2. 按主画布视觉网格顺序（最新→最旧）排序后翻转为时间先后创建顺序（最旧→最新，即 第1幕 → 第N幕）
 * 3. 智能识别最佳拓扑（单条全片 / 按幕合并视频 / 逐镜独立碎片）：
 *    若因中途重试在画布留下了多余的短碎片（如 6 幕项目画布上有 7 条视频，多出 1 条未延长的 15s 废片），
 *    自动按有效时长择优保留 N 幕主成片并严格保持原本的时间先后幕序！
 */
/**
 * v6.3 零边界抖动同行聚类排序器（最新 -> 最旧）：
 * 先按 visualTop 升序扫描，将与当前行首卡片垂直偏移 <= rowTolerancePx (默认 56px) 的卡片归入同一水平行，
 * 再在每一行内部严格按 visualLeft 从左到右升序排列，彻底根治固定 84px 除法取整在临界点 (如 124px vs 128px) 把同行卡片拆成两行的隐藏 Bug！
 */
export function sortClipsVisualNewestFirst<
  T extends { visualTop?: number; visualLeft?: number }
>(items: T[], rowTolerancePx = 56): T[] {
  if (!Array.isArray(items) || items.length <= 1) return [...(items || [])];
  const byTop = [...items].sort((a, b) => {
    const tDiff = (a.visualTop || 0) - (b.visualTop || 0);
    if (tDiff !== 0) return tDiff;
    return (a.visualLeft || 0) - (b.visualLeft || 0);
  });

  const rows: T[][] = [];
  let currentRow: T[] = [];
  let rowAnchorTop = 0;

  for (const item of byTop) {
    const top = item.visualTop || 0;
    if (currentRow.length === 0) {
      currentRow = [item];
      rowAnchorTop = top;
    } else if (Math.abs(top - rowAnchorTop) <= rowTolerancePx) {
      currentRow.push(item);
    } else {
      currentRow.sort((a, b) => (a.visualLeft || 0) - (b.visualLeft || 0));
      rows.push(currentRow);
      currentRow = [item];
      rowAnchorTop = top;
    }
  }
  if (currentRow.length > 0) {
    currentRow.sort((a, b) => (a.visualLeft || 0) - (b.visualLeft || 0));
    rows.push(currentRow);
  }
  return rows.flat();
}

export function planChronologicalHarvestSelection(
  rawClips: DiscoveredFlowClipMeta[],
  project: FlowProject,
  learnedShotAssetUrls?: Record<string, string>,
  options?: { reachedCanvasBottom?: boolean }
): HarvestSelectionPlan {
  if (!Array.isArray(rawClips) || rawClips.length === 0) {
    return {
      topology: 'per_act',
      selectedClips: [],
      droppedRetryClipCount: 0,
    };
  }

  // 1. 按 cleanUrl 去重，保留元数据更完整的一条
  const byCleanUrl = new Map<string, DiscoveredFlowClipMeta>();
  for (const clip of rawClips) {
    const key = (clip.cleanUrl || clip.url || clip.clipId).trim();
    if (!key) continue;
    const prev = byCleanUrl.get(key);
    if (!prev || (clip.durationSec || 0) > (prev.durationSec || 0)) {
      byCleanUrl.set(key, clip);
    }
  }

  const deduped = Array.from(byCleanUrl.values());

  // 2. 按主画布视觉阅读序（v6.3 升级：基于 <=56px 动态行容差聚类替代 Math.round(top/84) 硬桶，彻底消除 84px 边界抖动导致同行左右顺序翻转！）
  const newestFirst = sortClipsVisualNewestFirst(deduped, 56);

  // 翻转为时间先后生成顺序：第 1 幕（最先生成，在画布最下方） → 最后一幕（最后生成，在画布最上方）
  const chronological = newestFirst.reverse();

  const uniqueActs = Array.from(new Set(project.shots.map((s) => s.actIndex))).sort(
    (a, b) => a - b
  );
  const actCount = Math.max(1, uniqueActs.length);
  const shotCount = Math.max(1, project.shots.length);

  // 情形 A：仅 1 条完整长视频（一镜到底全程 Extend）
  if (chronological.length === 1) {
    const only = chronological[0];
    return {
      topology: 'single_full',
      droppedRetryClipCount: 0,
      selectedClips: [
        {
          ...only,
          chronologicalIndex: 0,
          assignedTargetId: 'full',
          suggestedFileName: `${sanitizeFileSegment(project.title)}_FullMaster.mp4`,
        },
      ],
    };
  }

  const isAllIndependentShots =
    project.shots.length > 1 && !project.shots.some((s) => s.flowAction === 'EXTEND_10S');

  // 情形 B：逐镜独立视频模式（包含以声定画全独立 NEW_15S 工程 —— 即使因中途漏镜使有效视频数 < shotCount，也严禁退化坍缩为 4 条按幕合并 per_act！）
  if ((chronological.length >= shotCount && shotCount > actCount) || (isAllIndependentShots && chronological.length > 1)) {
    const fpMap = learnedShotAssetUrls || {};
    const activeFpNormSet = new Set(
      Object.values(fpMap)
        .map((u) => normalizeHarvestFingerprint(u))
        .filter(Boolean)
    );
    const clipMatchesKnownFp = (c: DiscoveredFlowClipMeta): boolean => {
      if (activeFpNormSet.size === 0) return false;
      const cImg = normalizeHarvestFingerprint(c.tileImgNorm);
      const cVid = normalizeHarvestFingerprint(c.cleanUrl || c.url);
      return Boolean((cImg && activeFpNormSet.has(cImg)) || (cVid && activeFpNormSet.has(cVid)));
    };

    const targetKeepCount = Math.min(shotCount, chronological.length);
    const pool = chronological
      .map((clip, idx) => ({ clip, idx, hasFp: clipMatchesKnownFp(clip) }))
      .sort((a, b) => {
        if (a.hasFp !== b.hasFp) return a.hasFp ? -1 : 1;
        const dDiff = (b.clip.durationSec || 0) - (a.clip.durationSec || 0);
        if (Math.abs(dDiff) >= 1.5) return dDiff;
        return b.idx - a.idx;
      })
      .slice(0, targetKeepCount)
      .sort((a, b) => a.idx - b.idx)
      .map((e) => e.clip);

    // 双通道对位（v6.4 支持乱序补跑漏镜后 100% 精准归位）：
    // 第一轮：按每镜完成时锁定的 URL 指纹 (tileImgNorm / cleanUrl) 精确锁定到对应分镜槽位（即使第 #14,#15,#16,#18 镜在 #20 之后补跑排在画布最左上角，也能 1:1 归位！）
    // 第二轮：其余未带单独指纹的存量分镜按时间先后顺序 (最旧 -> 最新) 依次填入剩余分镜槽位！
    const assignedByShotIdx = new Map<number, DiscoveredFlowClipMeta>();
    const usedClipIndices = new Set<number>();

    for (let sIdx = 0; sIdx < project.shots.length; sIdx++) {
      const shot = project.shots[sIdx];
      const rawExpected =
        fpMap[shot.id] ||
        fpMap[`shot_${sIdx}`] ||
        fpMap[String(shot.globalIndex)] ||
        '';
      const normExpected = normalizeHarvestFingerprint(rawExpected);
      if (!normExpected) continue;

      const hitClipIdx = pool.findIndex((c, cIdx) => {
        if (usedClipIndices.has(cIdx)) return false;
        const cImg = normalizeHarvestFingerprint(c.tileImgNorm);
        const cVid = normalizeHarvestFingerprint(c.cleanUrl || c.url);
        return cImg === normExpected || cVid === normExpected;
      });
      if (hitClipIdx >= 0) {
        usedClipIndices.add(hitClipIdx);
        assignedByShotIdx.set(sIdx, pool[hitClipIdx]);
      }
    }

    const remainingClips = pool.filter((_, cIdx) => !usedClipIndices.has(cIdx));
    const freeShotIndices: number[] = [];
    for (let sIdx = 0; sIdx < project.shots.length; sIdx++) {
      if (!assignedByShotIdx.has(sIdx)) freeShotIndices.push(sIdx);
    }
    // v7.0.1 防顶部截断错位：若某次扫描未滚到底部即中断 (reachedCanvasBottom === false)，画布顶部扫到的均是最新生成的尾部分镜，必须对齐到尾部剩余槽位而非强塞进第1镜！
    const alignFromTopNewest =
      options?.reachedCanvasBottom === false && remainingClips.length < freeShotIndices.length;
    const targetFreeSlots = alignFromTopNewest
      ? freeShotIndices.slice(freeShotIndices.length - remainingClips.length)
      : freeShotIndices.slice(0, remainingClips.length);
    for (let k = 0; k < targetFreeSlots.length && k < remainingClips.length; k++) {
      assignedByShotIdx.set(targetFreeSlots[k], remainingClips[k]);
    }

    const selectedClips: PlannedHarvestClip[] = Array.from(assignedByShotIdx.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([sIdx, clip], outOrder) => {
        const shot = project.shots[sIdx] || project.shots[project.shots.length - 1];
        const shotNum = String(shot?.globalIndex ?? sIdx + 1).padStart(2, '0');
        return {
          ...clip,
          chronologicalIndex: sIdx,
          assignedTargetId: shot?.id || `shot-${sIdx + 1}`,
          suggestedFileName: `Shot_${shotNum}_${sanitizeFileSegment(shot?.actTitle || 'Clip')}.mp4`,
          ...(outOrder >= 0 ? {} : {}),
        };
      });

    return {
      topology: 'per_shot',
      selectedClips,
      droppedRetryClipCount: Math.max(0, chronological.length - selectedClips.length),
    };
  }

  // 情形 C：默认按幕合并视频模式（per_act，适配 Google Flow 每幕 15s + N*Extend 合成 1 条长片段）
  let keptEntries = chronological.map((clip, idx) => ({ clip, idx }));
  if (keptEntries.length > actCount) {
    // 若画布上因中途重试多出了未延长的短废片，优先保留时长更长（若时长相近则保留后生成的重试成功版）的 actCount 条成片，再恢复时间先后顺序
    keptEntries = [...keptEntries]
      .sort((a, b) => {
        const dDiff = (b.clip.durationSec || 0) - (a.clip.durationSec || 0);
        if (Math.abs(dDiff) >= 1.5) return dDiff;
        return b.idx - a.idx;
      })
      .slice(0, actCount)
      .sort((a, b) => a.idx - b.idx);
  }

  const selectedClips: PlannedHarvestClip[] = keptEntries.map((entry, outIdx) => {
    const actNum = uniqueActs[outIdx] ?? uniqueActs[uniqueActs.length - 1] ?? outIdx + 1;
    const actShot = project.shots.find((s) => s.actIndex === actNum);
    const actPad = String(actNum).padStart(2, '0');
    const actLabel = sanitizeFileSegment(actShot?.actTitle || `Act_${actPad}`);
    return {
      ...entry.clip,
      chronologicalIndex: outIdx,
      assignedTargetId: `act-${actNum}`,
      suggestedFileName: `Act_${actPad}_${actLabel}.mp4`,
    };
  });

  return {
    topology: 'per_act',
    selectedClips,
    droppedRetryClipCount: Math.max(0, chronological.length - selectedClips.length),
  };
}

/**
 * 将二进制 Uint8Array 编码为 Base64 分片字符串（供跨标签页安全传输，规避 64MB IPC 上限）
 */
export function uint8ToBase64Chunk(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    const sub = bytes.subarray(i, Math.min(bytes.length, i + step));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

/**
 * 将单块 Base64 字符串还原为 Uint8Array
 */
export function base64ChunkToUint8(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * 将多块 Base64 分片无损拼接还原为浏览器原生 Blob
 */
export function reassembleBase64ChunksToBlob(
  chunks: string[],
  mimeType = 'video/mp4'
): Blob {
  const parts = chunks.map((c) => {
    const arr = base64ChunkToUint8(c);
    const copy = new Uint8Array(arr.byteLength);
    copy.set(arr);
    return copy;
  });
  return new Blob(parts, { type: mimeType || 'video/mp4' });
}
