import {
  AspectRatioPreset,
  FlowProject,
  FlowShot,
  ShotAlignmentPlan,
  SubtitleBackdropStyleId,
  SubtitleCue,
  SubtitleFontFamilyId,
  TitleSubtitlePreset,
  VisualStylePreset,
} from '../types/studio';

export interface RenderFrameOptions {
  ctx: CanvasRenderingContext2D;
  canvasWidth: number;
  canvasHeight: number;
  currentTimeSec: number;
  project: FlowProject;
  visualStyle: VisualStylePreset;
  aspectRatio: AspectRatioPreset;
  titleSubtitle: TitleSubtitlePreset;
  alignmentPlans: ShotAlignmentPlan[];
  subtitles: SubtitleCue[];
  activeVideoElement?: HTMLVideoElement | null;
  showSafeZoneOverlay: boolean;
  isExporting: boolean;
  guardrailTimedTitleSec?: number;
}

/**
 * 查找当前时间点所在的镜头与幕起始时间
 */
export function findActiveShotAtTime(
  currentTimeSec: number,
  shots: FlowShot[],
  plans: ShotAlignmentPlan[]
): {
  shot: FlowShot;
  plan: ShotAlignmentPlan;
  shotElapsedSec: number;
  actElapsedSec: number;
} | null {
  if (shots.length === 0 || plans.length === 0) return null;

  let idx = plans.findIndex(
    (p) => currentTimeSec >= p.timelineStartSec && currentTimeSec < p.timelineEndSec
  );
  if (idx === -1) {
    idx = currentTimeSec >= plans[plans.length - 1].timelineEndSec ? plans.length - 1 : 0;
  }

  const shot = shots[idx];
  const plan = plans[idx];
  const shotElapsedSec = Math.max(0, currentTimeSec - plan.timelineStartSec);

  // 计算当前幕（Act）的起始时间，用于“每幕开头限时弹出防遮挡标题”计时
  const firstShotOfActIdx = shots.findIndex((s) => s.actIndex === shot.actIndex);
  const actStartSec = firstShotOfActIdx >= 0 && plans[firstShotOfActIdx]
    ? plans[firstShotOfActIdx].timelineStartSec
    : plan.timelineStartSec;
  const actElapsedSec = Math.max(0, currentTimeSec - actStartSec);

  return { shot, plan, shotElapsedSec, actElapsedSec };
}

/**
 * 绘制主题化程序化动态预演背景（当尚未拖入本地 Flow 视频时提供高清 60fps 动态分镜预演）
 */
function drawProceduralAnimaticStage(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  shotElapsed: number,
  shot: FlowShot,
  style: VisualStylePreset
) {
  ctx.save();
  const theme = style.paletteTheme;

  if (theme === 'coaching') {
    // 明亮自然光极简实景教室风（固定全身三脚架视觉参考）
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#E8ECEF');
    bgGrad.addColorStop(0.68, '#DFE4E8');
    bgGrad.addColorStop(0.69, '#C7B299');
    bgGrad.addColorStop(1, '#B39B7D');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 左侧落地窗柔和晨光光束
    const lightGrad = ctx.createLinearGradient(0, 0, w * 0.65, h * 0.8);
    lightGrad.addColorStop(0, 'rgba(255, 252, 240, 0.55)');
    lightGrad.addColorStop(1, 'rgba(255, 252, 240, 0)');
    ctx.fillStyle = lightGrad;
    ctx.fillRect(0, 0, w, h);

    // 墙面基准线与人体全身中轴体态参考动效（固定机位无眩晕晃动）
    const cx = w * 0.5;
    const headY = h * 0.24;
    const footY = h * 0.78;
    const bodyH = footY - headY;
    const breathPhase = Math.sin(t * 1.6);

    // 体态中轴对齐参考线
    ctx.strokeStyle = 'rgba(45, 85, 75, 0.22)';
    ctx.lineWidth = Math.max(1, w * 0.0015);
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(cx, h * 0.14);
    ctx.lineTo(cx, h * 0.84);
    ctx.stroke();
    ctx.setLineDash([]);

    // 拟真人体体态剪影（演示 W-Y 靠墙天使舒展动作）
    const armLift = (Math.sin(t * 1.2) + 1) * 0.5; // 0(W) -> 1(Y)
    ctx.strokeStyle = '#3F6259';
    ctx.fillStyle = '#4A7268';
    ctx.lineWidth = Math.max(4, bodyH * 0.045);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 头部
    ctx.beginPath();
    ctx.arc(cx, headY, bodyH * 0.075, 0, Math.PI * 2);
    ctx.fill();

    // 躯干 (鼠尾草绿运动服)
    const shoulderY = headY + bodyH * 0.14;
    const hipY = headY + bodyH * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, shoulderY);
    ctx.lineTo(cx, hipY);
    ctx.stroke();

    // 双臂 W -> Y 滑动示范
    const shoulderOffset = bodyH * 0.12;
    const elbowXOffset = bodyH * (0.21 - armLift * 0.04);
    const elbowY = shoulderY + bodyH * (0.11 - armLift * 0.16);
    const handXOffset = bodyH * (0.25 + armLift * 0.03);
    const handY = shoulderY - bodyH * (0.06 + armLift * 0.24);

    [-1, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.moveTo(cx + dir * shoulderOffset * 0.7, shoulderY);
      ctx.lineTo(cx + dir * elbowXOffset, elbowY);
      ctx.lineTo(cx + dir * handXOffset, handY);
      ctx.stroke();
    });

    // 双腿稳定站姿
    ctx.strokeStyle = '#2B333C';
    [-1, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.moveTo(cx + dir * shoulderOffset * 0.42, hipY);
      ctx.lineTo(cx + dir * shoulderOffset * 0.52, footY);
      ctx.stroke();
    });

    // 呼吸节律光环
    ctx.strokeStyle = `rgba(56, 142, 118, ${0.28 + breathPhase * 0.12})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, shoulderY + bodyH * 0.15, bodyH * (0.14 + breathPhase * 0.015), 0, Math.PI * 2);
    ctx.stroke();
  } else if (theme === 'cosmos') {
    // NASA / IMAX 太空实拍级洛希极限天体动力学渲染
    const spaceGrad = ctx.createRadialGradient(w * 0.25, h * 0.5, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.9);
    spaceGrad.addColorStop(0, '#1B140E');
    spaceGrad.addColorStop(0.45, '#090D16');
    spaceGrad.addColorStop(1, '#030509');
    ctx.fillStyle = spaceGrad;
    ctx.fillRect(0, 0, w, h);

    // 恒星背景星点
    for (let i = 0; i < 70; i++) {
      const sx = ((i * 197.3) % 1) * w;
      const sy = ((i * 311.7) % 1) * h;
      const alpha = 0.25 + ((i * 53) % 60) / 100;
      ctx.fillStyle = `rgba(226, 236, 255, ${alpha})`;
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1.2, i % 5 === 0 ? 2 : 1.2);
    }

    // 左侧琥珀条纹气态巨行星
    const planetR = Math.min(w, h) * 0.58;
    const px = w * 0.18;
    const py = h * 0.54;
    const pGrad = ctx.createRadialGradient(px + planetR * 0.35, py - planetR * 0.25, planetR * 0.1, px, py, planetR);
    pGrad.addColorStop(0, '#E0A96D');
    pGrad.addColorStop(0.5, '#8E5B34');
    pGrad.addColorStop(0.85, '#2A1D17');
    pGrad.addColorStop(1, '#05070C');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(px, py, planetR, 0, Math.PI * 2);
    ctx.fill();

    // 潮汐撕裂碎冰星环流
    const progress = Math.min(1, (shot.globalIndex - 1) * 0.28 + shotElapsed * 0.025);
    ctx.save();
    ctx.translate(w * 0.52, h * 0.5);
    ctx.rotate(-0.18);
    for (let k = 0; k < 95; k++) {
      const angle = (k / 95) * Math.PI * 1.4 - 0.6 + t * 0.08;
      const rx = w * (0.36 + (k % 7) * 0.012);
      const ry = h * (0.12 + (k % 5) * 0.008);
      const ix = Math.cos(angle) * rx;
      const iy = Math.sin(angle) * ry;
      const sz = Math.max(1.5, (1.5 + (k % 4)) * (0.6 + progress * 0.7));
      ctx.fillStyle = k % 3 === 0 ? 'rgba(186, 230, 253, 0.85)' : 'rgba(248, 250, 252, 0.6)';
      ctx.fillRect(ix, iy, sz, sz * 0.8);
    }

    // 前景受潮汐拉伸的冰封卫星
    if (shot.globalIndex <= 3) {
      const stretch = 1 + progress * 0.55;
      const moonR = Math.min(w, h) * 0.085 * (1 - progress * 0.25);
      ctx.scale(stretch, 1 / Math.sqrt(stretch));
      const mGrad = ctx.createRadialGradient(w * 0.12, -h * 0.04, moonR * 0.1, w * 0.14, -h * 0.02, moonR);
      mGrad.addColorStop(0, '#E0F2FE');
      mGrad.addColorStop(0.65, '#38BDF8');
      mGrad.addColorStop(1, '#0C4A6E');
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.arc(w * 0.14, -h * 0.02, moonR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    // 默认 & XVIVO 硬核微观医学 3D 电子显微镜写实视觉（全六幕具象免疫细胞动态预演）
    const stageText = `${shot.actTitle || ''} ${shot.visualSummaryZh || ''}`;
    const isMemoryStage = stageText.includes('记忆') || stageText.includes('战场清扫');
    const isMacrophageStage = stageText.includes('巨噬') && !isMemoryStage;
    const isNetsStage = stageText.includes('诱捕网') || stageText.includes('中性粒');
    const isDendriticStage = stageText.includes('树突') && !stageText.includes('克隆');
    const isClonalStage = stageText.includes('克隆');

    const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
    if (isMemoryStage) {
      bgGrad.addColorStop(0, '#16243B');
      bgGrad.addColorStop(0.55, '#0C1424');
      bgGrad.addColorStop(1, '#050811');
    } else if (isDendriticStage) {
      bgGrad.addColorStop(0, '#1B1635');
      bgGrad.addColorStop(0.55, '#0D0E1F');
      bgGrad.addColorStop(1, '#05070E');
    } else {
      bgGrad.addColorStop(0, '#131E32');
      bgGrad.addColorStop(0.55, '#0B101D');
      bgGrad.addColorStop(1, '#05070D');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 组织液/血管流体景深悬浮微粒
    for (let i = 0; i < 36; i++) {
      const px = (((i * 73.1 + t * (3.5 + (i % 5))) % 100) / 100) * w;
      const py = (((i * 41.7 + Math.sin(t + i) * 3) % 100) / 100) * h;
      const pr = 1.5 + (i % 4) * 1.3;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.14)' : 'rgba(251, 191, 36, 0.10)';
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    const baseUnit = Math.min(w, h);
    const isPortrait = h > w;

    // 辅助函数：绘制带鞭毛的墨绿入侵杆菌 (ING_01 Bacilli)
    const drawBacillus = (bx: number, by: number, angle: number, scale = 1, trapped = false) => {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(angle);
      const len = baseUnit * 0.046 * scale;
      const rad = baseUnit * 0.013 * scale;

      // 摆动鞭毛
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.52)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      const wave = trapped ? 0.2 : 1;
      ctx.quadraticCurveTo(
        -len * 0.9,
        Math.sin(t * 7 + bx) * rad * 1.8 * wave,
        -len * 1.35,
        Math.cos(t * 7 + by) * rad * 1.5 * wave
      );
      ctx.stroke();

      // 胶囊状墨绿菌体
      const bGrad = ctx.createLinearGradient(0, -rad, 0, rad);
      bGrad.addColorStop(0, '#6EE7B7');
      bGrad.addColorStop(0.45, '#059669');
      bGrad.addColorStop(1, '#064E3B');
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.roundRect(-len * 0.5, -rad, len, rad * 2, rad);
      ctx.fill();
      ctx.restore();
    };

    if (isMacrophageStage) {
      // 第一幕：暖象牙琥珀巨噬细胞伸出章鱼般褶皱伪足围捕墨绿鞭毛杆菌
      const macX = isPortrait ? w * 0.42 : w * 0.36;
      const macY = h * 0.51 + Math.sin(t * 0.9) * 5;
      const macR = baseUnit * 0.21;

      // 入侵墨绿杆菌群（右侧涌入，部分被拉向伪足吞噬口）
      const swarmCount = shot.shotIndexInAct >= 3 ? 14 : 9;
      for (let b = 0; b < swarmCount; b++) {
        const pull = b < 3 && shot.shotIndexInAct >= 2 ? Math.min(0.75, 0.25 + shotElapsed * 0.05) : 0;
        const rawX = w * (0.62 + ((b * 17) % 28) / 100) + Math.sin(t * 1.4 + b) * 14;
        const rawY = h * (0.24 + ((b * 23) % 54) / 100) + Math.cos(t * 1.2 + b * 1.7) * 12;
        const bx = rawX * (1 - pull) + (macX + macR * 0.72) * pull;
        const by = rawY * (1 - pull) + (macY + (b - 1) * 18) * pull;
        drawBacillus(bx, by, Math.atan2(macY - by, macX - bx) + Math.PI, 0.95);
      }

      // 延伸抓取伪足触腕（向右侧入侵菌群自然张开合围）
      ctx.save();
      const armGrad = ctx.createLinearGradient(macX, macY, macX + macR * 1.9, macY);
      armGrad.addColorStop(0, 'rgba(217, 119, 6, 0.78)');
      armGrad.addColorStop(0.65, 'rgba(253, 230, 138, 0.55)');
      armGrad.addColorStop(1, 'rgba(254, 243, 199, 0.22)');
      ctx.strokeStyle = armGrad;
      ctx.lineWidth = baseUnit * 0.024;
      ctx.lineCap = 'round';
      [-0.45, 0, 0.45].forEach((offsetAngle, idx) => {
        const reach = macR * (1.72 + 0.16 * Math.sin(t * 1.7 + idx));
        ctx.beginPath();
        ctx.moveTo(macX + macR * 0.55, macY + offsetAngle * macR * 0.45);
        ctx.quadraticCurveTo(
          macX + reach * 0.62,
          macY + offsetAngle * macR * 0.85 + Math.sin(t * 2 + idx) * 10,
          macX + reach,
          macY + offsetAngle * macR * 1.05
        );
        ctx.stroke();
      });

      // 巨噬细胞波浪褶皱主体
      const macGrad = ctx.createRadialGradient(
        macX - macR * 0.25,
        macY - macR * 0.25,
        macR * 0.08,
        macX,
        macY,
        macR * 1.15
      );
      macGrad.addColorStop(0, '#FEF3C7');
      macGrad.addColorStop(0.5, '#D97706');
      macGrad.addColorStop(1, 'rgba(69, 26, 3, 0.92)');
      ctx.fillStyle = macGrad;
      ctx.beginPath();
      const folds = 32;
      for (let f = 0; f <= folds; f++) {
        const ang = (f / folds) * Math.PI * 2;
        const ruffle = 1 + 0.1 * Math.sin(ang * 6 + t * 1.5) + 0.05 * Math.cos(ang * 9 - t * 1.1);
        const vx = macX + Math.cos(ang) * macR * ruffle;
        const vy = macY + Math.sin(ang) * macR * ruffle;
        if (f === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();

      // 第3镜释放青色求救细胞因子信号微粒
      if (shot.shotIndexInAct >= 3) {
        for (let c = 0; c < 18; c++) {
          const ang = (c / 18) * Math.PI * 2 + t * 0.3;
          const dist = macR * (1.1 + ((t * 0.45 + c * 0.13) % 0.95));
          ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
          ctx.beginPath();
          ctx.arc(macX + Math.cos(ang) * dist, macY + Math.sin(ang) * dist, baseUnit * 0.006, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    } else if (isNetsStage) {
      // 第二幕：银白中性粒细胞冲锋与金色 DNA 胞外诱捕网 (NETs) 锁死菌群
      const centerX = w * 0.5;
      const centerY = h * 0.5;
      const webExpand = shot.shotIndexInAct === 1 ? 0.35 : Math.min(1, 0.55 + shotElapsed * 0.05);

      // 金色 DNA 染色质胞外诱捕巨网
      if (shot.shotIndexInAct >= 2) {
        ctx.save();
        const webR = baseUnit * 0.44 * webExpand;
        ctx.strokeStyle = 'rgba(253, 224, 71, 0.46)';
        ctx.lineWidth = 1.6;
        const spokes = 14;
        for (let s = 0; s < spokes; s++) {
          const ang = (s / spokes) * Math.PI * 2 + Math.sin(s) * 0.08;
          ctx.beginPath();
          ctx.moveTo(centerX, centerY);
          ctx.quadraticCurveTo(
            centerX + Math.cos(ang + 0.15) * webR * 0.55,
            centerY + Math.sin(ang + 0.15) * webR * 0.55,
            centerX + Math.cos(ang) * webR,
            centerY + Math.sin(ang) * webR
          );
          ctx.stroke();
        }
        // 环状交织 DNA 粘性横丝与杀菌蛋白节点
        for (let ring = 1; ring <= 4; ring++) {
          const rr = (webR * ring) / 4;
          ctx.beginPath();
          for (let s = 0; s <= spokes; s++) {
            const ang = (s / spokes) * Math.PI * 2;
            const jitter = 1 + 0.08 * Math.sin(s * 3 + ring + t);
            const nx = centerX + Math.cos(ang) * rr * jitter;
            const ny = centerY + Math.sin(ang) * rr * jitter;
            if (s === 0) ctx.moveTo(nx, ny);
            else ctx.lineTo(nx, ny);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // 被诱捕或围剿的墨绿杆菌
      for (let b = 0; b < 11; b++) {
        const ang = (b / 11) * Math.PI * 2 + 0.4;
        const dist = baseUnit * (0.14 + (b % 3) * 0.09);
        drawBacillus(
          centerX + Math.cos(ang) * dist,
          centerY + Math.sin(ang) * dist,
          ang + 1.2,
          0.88,
          shot.shotIndexInAct >= 2
        );
      }

      // 银白色分叶核中性粒细胞特遣队
      const neuPositions = [
        { x: centerX, y: centerY, r: baseUnit * (shot.shotIndexInAct >= 2 ? 0.095 : 0.12) },
        { x: w * 0.26, y: h * 0.36 + Math.sin(t * 1.4) * 6, r: baseUnit * 0.085 },
        { x: w * 0.74, y: h * 0.64 + Math.cos(t * 1.3) * 6, r: baseUnit * 0.082 },
      ];
      neuPositions.forEach((np, idx) => {
        const nGrad = ctx.createRadialGradient(np.x - np.r * 0.25, np.y - np.r * 0.25, np.r * 0.1, np.x, np.y, np.r);
        nGrad.addColorStop(0, '#FFFFFF');
        nGrad.addColorStop(0.6, '#CBD5E1');
        nGrad.addColorStop(1, 'rgba(51, 65, 85, 0.9)');
        ctx.fillStyle = nGrad;
        ctx.beginPath();
        ctx.arc(np.x, np.y, np.r, 0, Math.PI * 2);
        ctx.fill();

        // 内部三叶核特征结构
        for (let lobe = 0; lobe < 3; lobe++) {
          const la = (lobe / 3) * Math.PI * 2 + idx + t * 0.3;
          ctx.fillStyle = idx === 0 && shot.shotIndexInAct >= 2 ? 'rgba(250, 204, 21, 0.55)' : 'rgba(71, 85, 105, 0.55)';
          ctx.beginPath();
          ctx.arc(np.x + Math.cos(la) * np.r * 0.32, np.y + Math.sin(la) * np.r * 0.32, np.r * 0.24, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    } else if (isDendriticStage) {
      // 第三幕：星芒紫青色树突状哨兵细胞托举金色抗原肽段滑入淋巴结
      if (shot.shotIndexInAct >= 3) {
        // 淋巴结远景休眠蓝色初始 T 细胞星群
        for (let n = 0; n < 24; n++) {
          const nx = w * (0.54 + ((n * 19) % 40) / 100);
          const ny = h * (0.16 + ((n * 29) % 68) / 100);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
          ctx.beginPath();
          ctx.arc(nx, ny, baseUnit * 0.028, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const dcX = shot.shotIndexInAct >= 3 ? w * 0.38 : w * 0.48;
      const dcY = h * 0.5 + Math.sin(t * 1.1) * 6;
      const coreR = baseUnit * 0.105;
      const branches = 9;

      ctx.save();
      // 星芒树枝状触角与顶端金色 MHC-抗原肽“通缉令”
      for (let b = 0; b < branches; b++) {
        const ang = (b / branches) * Math.PI * 2 + Math.sin(t * 0.6 + b) * 0.08;
        const reach = coreR * (2.15 + 0.22 * Math.sin(t * 1.5 + b * 1.7));
        const tipX = dcX + Math.cos(ang) * reach;
        const tipY = dcY + Math.sin(ang) * reach;
        const midX = dcX + Math.cos(ang + 0.14) * reach * 0.55;
        const midY = dcY + Math.sin(ang + 0.14) * reach * 0.55;

        ctx.strokeStyle = 'rgba(167, 139, 250, 0.72)';
        ctx.lineWidth = baseUnit * 0.014;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(dcX, dcY);
        ctx.quadraticCurveTo(midX, midY, tipX, tipY);
        ctx.stroke();

        // 分叉次级小树突
        const subX = midX + Math.cos(ang - 0.55) * coreR * 0.75;
        const subY = midY + Math.sin(ang - 0.55) * coreR * 0.75;
        ctx.lineWidth = baseUnit * 0.008;
        ctx.beginPath();
        ctx.moveTo(midX, midY);
        ctx.lineTo(subX, subY);
        ctx.stroke();

        // 触角顶端金色发光抗原分子
        ctx.fillStyle = '#FBBF24';
        ctx.beginPath();
        ctx.arc(tipX, tipY, baseUnit * 0.012, 0, Math.PI * 2);
        ctx.fill();
      }

      const dcGrad = ctx.createRadialGradient(dcX - coreR * 0.25, dcY - coreR * 0.25, coreR * 0.1, dcX, dcY, coreR * 1.1);
      dcGrad.addColorStop(0, '#A5F3FC');
      dcGrad.addColorStop(0.55, '#7C3AED');
      dcGrad.addColorStop(1, '#2E1065');
      ctx.fillStyle = dcGrad;
      ctx.beginPath();
      ctx.arc(dcX, dcY, coreR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (isClonalStage) {
      // 第四幕：天选宝石蓝细胞毒性 T 细胞激活与几何级百万克隆特种军团扩增
      const cloneGrid =
        shot.shotIndexInAct === 1
          ? [{ x: w * 0.54, y: h * 0.5, scale: 1.15 }]
          : shot.shotIndexInAct === 2
            ? [
                { x: w * 0.38, y: h * 0.36, scale: 0.82 },
                { x: w * 0.62, y: h * 0.36, scale: 0.82 },
                { x: w * 0.38, y: h * 0.64, scale: 0.82 },
                { x: w * 0.62, y: h * 0.64, scale: 0.82 },
                { x: w * 0.5, y: h * 0.5, scale: 0.92 },
              ]
            : Array.from({ length: 11 }, (_, idx) => ({
                x: w * (0.18 + (idx % 4) * 0.21 + (Math.floor(idx / 4) % 2) * 0.06),
                y: h * (0.27 + Math.floor(idx / 4) * 0.23) + Math.sin(t * 1.8 + idx) * 5,
                scale: 0.64,
              }));

      // 第1镜左侧显示树突状细胞触角完成受体钥匙扣合
      if (shot.shotIndexInAct === 1) {
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.75)';
        ctx.lineWidth = baseUnit * 0.018;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(w * 0.22, h * 0.5);
        ctx.lineTo(w * 0.41, h * 0.5);
        ctx.stroke();

        const pulseR = baseUnit * (0.045 + ((t * 0.12) % 0.16));
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(w * 0.42, h * 0.5, pulseR, 0, Math.PI * 2);
        ctx.stroke();
      }

      cloneGrid.forEach((cell, idx) => {
        const cr = baseUnit * 0.115 * cell.scale;
        const cGrad = ctx.createRadialGradient(cell.x - cr * 0.3, cell.y - cr * 0.3, cr * 0.1, cell.x, cell.y, cr);
        cGrad.addColorStop(0, '#7DD3FC');
        cGrad.addColorStop(0.55, '#0284C7');
        cGrad.addColorStop(1, '#082F49');
        ctx.fillStyle = cGrad;
        ctx.beginPath();
        ctx.arc(cell.x, cell.y, cr, 0, Math.PI * 2);
        ctx.fill();

        // 内部装填的琥珀色穿孔素弹药囊泡
        for (let g = 0; g < 4; g++) {
          const ga = (g / 4) * Math.PI * 2 + t + idx;
          ctx.fillStyle = 'rgba(251, 191, 36, 0.88)';
          ctx.beginPath();
          ctx.arc(cell.x + Math.cos(ga) * cr * 0.42, cell.y + Math.sin(ga) * cr * 0.42, cr * 0.11, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    } else if (isMemoryStage) {
      // 第六幕：清澈血管中健康红细胞舒缓流动，披着淡金光环的记忆 T 细胞静静巡航守望
      for (let r = 0; r < 7; r++) {
        const rx = (((r * 19 + t * 5.5) % 110) / 100) * w - w * 0.05;
        const ry = h * (0.18 + ((r * 27) % 66) / 100) + Math.sin(t + r) * 6;
        const rr = baseUnit * 0.055;
        const rbcGrad = ctx.createRadialGradient(rx, ry, rr * 0.15, rx, ry, rr);
        rbcGrad.addColorStop(0, '#881337');
        rbcGrad.addColorStop(0.55, '#E11D48');
        rbcGrad.addColorStop(1, 'rgba(76, 5, 25, 0.85)');
        ctx.fillStyle = rbcGrad;
        ctx.beginPath();
        ctx.ellipse(rx, ry, rr, rr * 0.72, 0.25 * Math.sin(r + t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }

      const memCells = [
        { x: w * 0.44, y: h * 0.48 + Math.sin(t * 0.9) * 5, r: baseUnit * 0.125 },
        { x: w * 0.68, y: h * 0.56 + Math.cos(t * 0.8) * 5, r: baseUnit * 0.088 },
      ];
      memCells.forEach((mc) => {
        const mGrad = ctx.createRadialGradient(mc.x - mc.r * 0.3, mc.y - mc.r * 0.3, mc.r * 0.1, mc.x, mc.y, mc.r);
        mGrad.addColorStop(0, '#BAE6FD');
        mGrad.addColorStop(0.55, '#0284C7');
        mGrad.addColorStop(1, '#0C4A6E');
        ctx.fillStyle = mGrad;
        ctx.beginPath();
        ctx.arc(mc.x, mc.y, mc.r, 0, Math.PI * 2);
        ctx.fill();

        // 记忆 T 细胞标志性淡金色老兵守望光环
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
        ctx.lineWidth = Math.max(2.5, baseUnit * 0.005);
        ctx.beginPath();
        ctx.arc(mc.x, mc.y, mc.r * 1.12, 0, Math.PI * 2);
        ctx.stroke();
      });
    } else {
      // 第五幕 & 经典 T 细胞猎杀：宝石蓝细胞毒性 T 细胞锁死暗紫红病变/癌细胞并发射穿孔素破壁凋亡
      const tCellX = isPortrait ? w * 0.44 : w * 0.37;
      const tCellY = isPortrait ? h * 0.39 + Math.sin(t * 1.1) * 6 : h * 0.48 + Math.sin(t * 1.1) * 6;
      const tumorX = isPortrait ? w * 0.58 : w * 0.64;
      const tumorY = isPortrait ? h * 0.56 : h * 0.52;

      const isApoptosisShot = stageText.includes('凋亡') || stageText.includes('自毁') || shot.globalIndex === 4;
      const tRadius = baseUnit * 0.135;
      const tumorRadius = baseUnit * (isApoptosisShot ? Math.max(0.11, 0.22 - shotElapsed * 0.01) : 0.22);

      // 绘制变异暗紫红病变/癌细胞
      ctx.save();
      const tumorGrad = ctx.createRadialGradient(
        tumorX - tumorRadius * 0.25,
        tumorY - tumorRadius * 0.25,
        tumorRadius * 0.1,
        tumorX,
        tumorY,
        tumorRadius * 1.15
      );
      tumorGrad.addColorStop(0, '#9F1239');
      tumorGrad.addColorStop(0.65, '#4C0519');
      tumorGrad.addColorStop(1, 'rgba(30, 5, 15, 0.92)');
      ctx.fillStyle = tumorGrad;
      ctx.beginPath();
      const spikes = 28;
      for (let s = 0; s <= spikes; s++) {
        const ang = (s / spikes) * Math.PI * 2;
        const wobble = 1 + 0.09 * Math.sin(ang * 7 + t * 1.8) + 0.05 * Math.cos(ang * 11 - t);
        const r = tumorRadius * wobble;
        const vx = tumorX + Math.cos(ang) * r;
        const vy = tumorY + Math.sin(ang) * r;
        if (s === 0) ctx.moveTo(vx, vy);
        else ctx.lineTo(vx, vy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.42)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // 绘制宝石蓝细胞毒性 T 细胞及探测微绒毛
      ctx.save();
      const tGrad = ctx.createRadialGradient(
        tCellX - tRadius * 0.3,
        tCellY - tRadius * 0.3,
        tRadius * 0.08,
        tCellX,
        tCellY,
        tRadius
      );
      tGrad.addColorStop(0, '#7DD3FC');
      tGrad.addColorStop(0.55, '#0284C7');
      tGrad.addColorStop(1, '#082F49');

      ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
      ctx.lineWidth = 2.2;
      for (let m = 0; m < 18; m++) {
        const ang = (m / 18) * Math.PI * 2 + t * 0.15;
        const reach = tRadius * (1.18 + 0.12 * Math.sin(t * 2.5 + m));
        ctx.beginPath();
        ctx.moveTo(tCellX + Math.cos(ang) * tRadius * 0.88, tCellY + Math.sin(ang) * tRadius * 0.88);
        ctx.lineTo(tCellX + Math.cos(ang) * reach, tCellY + Math.sin(ang) * reach);
        ctx.stroke();
      }

      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.arc(tCellX, tCellY, tRadius, 0, Math.PI * 2);
      ctx.fill();

      // 内部琥珀色穿孔素囊泡与青色颗粒酶向突触界面定向轰击
      const synX = (tCellX + tumorX) * 0.48;
      const synY = (tCellY + tumorY) * 0.48;
      for (let g = 0; g < 10; g++) {
        const prog = (g * 0.09 + t * 0.22) % 0.9;
        const gx = tCellX + (tumorX - tCellX) * (0.2 + prog * 0.55) + Math.sin(g * 2.1) * 9;
        const gy = tCellY + (tumorY - tCellY) * (0.2 + prog * 0.55) + Math.cos(g * 1.7) * 9;
        ctx.fillStyle = prog > 0.52 ? 'rgba(34, 211, 238, 0.9)' : 'rgba(251, 191, 36, 0.9)';
        ctx.beginPath();
        ctx.arc(gx, gy, baseUnit * 0.0105, 0, Math.PI * 2);
        ctx.fill();
      }

      // 金色免疫突触锁定光环
      const pulse = 0.65 + 0.35 * Math.sin(t * 4);
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.78 * pulse})`;
      ctx.lineWidth = Math.max(2.5, baseUnit * 0.006);
      ctx.beginPath();
      ctx.arc(synX, synY, baseUnit * 0.05, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 电影光学暗角保证花字与字幕对比度
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.35, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.36)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  ctx.restore();
}

/**
 * 绘制视频元素（自适应 cover 居中裁切铺满目标画布）
 */
function drawVideoCover(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  cw: number,
  ch: number
) {
  const vw = video.videoWidth || cw;
  const vh = video.videoHeight || ch;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const scale = Math.max(cw / vw, ch / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const dx = (cw - dw) / 2;
  const dy = (ch - dh) / 2;
  ctx.drawImage(video, dx, dy, dw, dh);
}

export interface ParsedChapterTitleParts {
  eyebrow: string;
  headline: string;
  subheadline: string;
}

export interface SubtitleStyledToken {
  text: string;
  isHighlight: boolean;
}

export function resolveSubtitleFontStack(family?: SubtitleFontFamilyId): string {
  switch (family) {
    case 'serif_cinema':
      return '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", "SimSun", serif';
    case 'rounded_clean':
      return '"Microsoft YaHei UI", "PingFang SC", "YouYuan", "Noto Sans SC", sans-serif';
    case 'tech_mono':
      return '"JetBrains Mono", "Plus Jakarta Sans", "Noto Sans SC", sans-serif';
    case 'sans_modern':
    default:
      return '"Plus Jakarta Sans", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';
  }
}

/**
 * v7.2 智能拆解章节标题或全片大标题为「眉标 (Eyebrow) + 主标题 (Headline) + 副标题 (Subheadline)」双层院线层级，
 * 彻底杜绝长标题在 9:16 竖屏中单行溢出左右边缘的问题。
 */
export function splitChapterTitleParts(
  rawTitle: string,
  actIndex: number,
  isIntroCover = false
): ParsedChapterTitleParts {
  const clean = String(rawTitle || '').trim();
  if (!clean) {
    return { eyebrow: '', headline: '', subheadline: '' };
  }

  const actNum = String(Math.max(1, actIndex || 1)).padStart(2, '0');

  if (isIntroCover) {
    const colonMatch = clean.match(/^([^：:—–-]{4,22})[：:]\s*(.+)$/);
    if (colonMatch) {
      return {
        eyebrow: 'FEATURE DOCUMENTARY',
        headline: colonMatch[1].trim(),
        subheadline: colonMatch[2].trim(),
      };
    }
    return {
      eyebrow: 'FEATURE DOCUMENTARY',
      headline: clean,
      subheadline: '',
    };
  }

  // 匹配 "第一章·真皮破口与微动脉急缩" / "第一幕：哨兵防线" / "Chapter 1 - ..."
  const zhChapMatch = clean.match(/^(第[一二三四五六七八九十百0-9]+[章幕篇节部])\s*[·:：—–\-\s]\s*(.+)$/);
  if (zhChapMatch) {
    return {
      eyebrow: `CHAPTER ${actNum}  ·  ${zhChapMatch[1]}`,
      headline: zhChapMatch[2].trim(),
      subheadline: '',
    };
  }

  const enChapMatch = clean.match(/^((?:CHAPTER|ACT|PART)\s*\d+)\s*[·:：—–\-]\s*(.+)$/i);
  if (enChapMatch) {
    return {
      eyebrow: enChapMatch[1].toUpperCase(),
      headline: enChapMatch[2].trim(),
      subheadline: '',
    };
  }

  return {
    eyebrow: `CHAPTER ${actNum}`,
    headline: clean,
    subheadline: '',
  };
}

/**
 * v7.2 智能重点词与科学量词着色分词器：
 * 自动提取数值+量词单位（如 300秒、0.1秒、百亿、15微米、7.5μm、100%、3D、第1道）以及中文引号 “...” / 「...」重点术语
 */
const HIGHLIGHT_TOKEN_REGEX =
  /(“[^”]{1,14}”|「[^」]{1,14}」|第[一二三四五六七八九十0-9]+[道层步级代波]|[0-9]+(?:\.[0-9]+)?\s*(?:%|％|秒|毫秒|分钟|小时|微米|纳米|毫米|厘米|米|μm|nm|mm|ms|s|倍|个|条|根|张|层|万亿|千亿|百亿|十亿|亿|千万|百万|十万|万|D|K|fps|Hz|dB|BPM)?|(?:万亿|千亿|百亿|十亿|数亿|百万|千万)(?:级|个|颗|条)?)/g;

export function tokenizeSubtitleHighlights(
  lineText: string,
  enableHighlight: boolean
): SubtitleStyledToken[] {
  if (!lineText) return [];
  if (!enableHighlight) {
    return [{ text: lineText, isHighlight: false }];
  }
  const tokens: SubtitleStyledToken[] = [];
  let lastIndex = 0;
  HIGHLIGHT_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = HIGHLIGHT_TOKEN_REGEX.exec(lineText)) !== null) {
    const mText = match[0];
    if (!mText) break;
    if (match.index > lastIndex) {
      tokens.push({
        text: lineText.slice(lastIndex, match.index),
        isHighlight: false,
      });
    }
    tokens.push({
      text: mText,
      isHighlight: true,
    });
    lastIndex = match.index + mText.length;
  }
  if (lastIndex < lineText.length) {
    tokens.push({
      text: lineText.slice(lastIndex),
      isHighlight: false,
    });
  }
  return tokens.length > 0 ? tokens : [{ text: lineText, isHighlight: false }];
}

/**
 * v7.2 自适应安全边界智能均衡折行器（保证竖屏 9:16 绝不撑破左右安全边，双行字数均衡优美）
 */
export function wrapSubtitleLines(text: string, maxCharsPerLine: number): string[] {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const cap = Math.max(8, maxCharsPerLine || 16);
  if (clean.length <= cap) return [clean];

  // 若不超过 2 行容量，寻找最接近中点的自然语义/标点断点做黄金均衡双行切分
  if (clean.length <= cap * 2) {
    const mid = Math.ceil(clean.length / 2);
    const breakChars = '，、；：·— ';
    let bestSplit = mid;
    let bestDist = 999;
    for (let i = Math.max(3, mid - 4); i <= Math.min(clean.length - 3, mid + 4); i++) {
      if (breakChars.includes(clean[i])) {
        const dist = Math.abs(i + 1 - mid);
        if (dist < bestDist) {
          bestDist = dist;
          bestSplit = i + 1;
        }
      }
    }
    // 避免把数字和后面的单位拆成两行（如 "300" | "秒"）
    while (
      bestSplit < clean.length - 2 &&
      /[0-9.]/.test(clean[bestSplit - 1]) &&
      /[0-9.%％a-zA-Zμ秒分米倍亿万个条层]/.test(clean[bestSplit])
    ) {
      bestSplit++;
    }
    const line1 = clean.slice(0, bestSplit).trim();
    const line2 = clean.slice(bestSplit).trim();
    return line2 ? [line1, line2] : [line1];
  }

  const lines: string[] = [];
  let cursor = 0;
  while (cursor < clean.length && lines.length < 3) {
    if (clean.length - cursor <= cap || lines.length === 2) {
      lines.push(clean.slice(cursor).trim());
      break;
    }
    let end = cursor + cap;
    while (
      end < clean.length - 1 &&
      /[0-9.]/.test(clean[end - 1]) &&
      /[0-9.%％a-zA-Zμ秒分米倍亿万]/.test(clean[end])
    ) {
      end++;
    }
    lines.push(clean.slice(cursor, end).trim());
    cursor = end;
  }
  return lines.filter(Boolean);
}

function measureTrackedTextWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  letterSpacingPx: number
): number {
  if (!text) return 0;
  const glyphs = Array.from(text);
  const rawW = ctx.measureText(text).width;
  return rawW + Math.max(0, glyphs.length - 1) * letterSpacingPx;
}

function drawTrackedStyledTokensLine(
  ctx: CanvasRenderingContext2D,
  tokens: SubtitleStyledToken[],
  centerX: number,
  centerY: number,
  letterSpacingPx: number,
  primaryColor: string,
  accentColor: string,
  strokeWidthPx: number,
  strokeColor: string,
  shadowBlurPx: number,
  shadowColor: string,
  shadowOffsetY: number
): void {
  const fullText = tokens.map((t) => t.text).join('');
  if (!fullText) return;
  const totalW = measureTrackedTextWidth(ctx, fullText, letterSpacingPx);
  let cursorX = centerX - totalW / 2;

  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  // Pass 1: 柔和光学投影 + 圆润防发虚外描边
  if (strokeWidthPx > 0.2 || shadowBlurPx > 0.5) {
    let sx = cursorX;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.miterLimit = 2;
    if (shadowBlurPx > 0.5) {
      ctx.shadowColor = shadowColor;
      ctx.shadowBlur = shadowBlurPx;
      ctx.shadowOffsetY = shadowOffsetY;
    }
    for (const tk of tokens) {
      const chars = Array.from(tk.text);
      for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];
        const cw = ctx.measureText(ch).width;
        if (strokeWidthPx > 0.2) {
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = strokeWidthPx;
          ctx.strokeText(ch, sx, centerY);
        } else {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
          ctx.fillText(ch, sx, centerY);
        }
        sx += cw + letterSpacingPx;
      }
    }
    ctx.restore();
  }

  // Pass 2: 高锐度纯净字面填充（主字色 vs 重点高亮色）
  let fx = cursorX;
  for (const tk of tokens) {
    ctx.fillStyle = tk.isHighlight ? accentColor : primaryColor;
    const chars = Array.from(tk.text);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const cw = ctx.measureText(ch).width;
      ctx.fillText(ch, fx, centerY);
      fx += cw + letterSpacingPx;
    }
  }
  ctx.restore();
}

/**
 * 绘制章节标题层（v7.2 升级：7 款院线/杂志/科技花字皮肤 + 双层眉标自动拆解 + 上下左右自由定位）
 */
function drawTitleOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  currentTimeSec: number,
  actElapsedSec: number,
  shot: FlowShot,
  projectTitle: string,
  preset: TitleSubtitlePreset,
  guardrailTimedTitleSec?: number
) {
  if (preset.titleMode === 'clean_none') return;

  const effectiveHoldSec = guardrailTimedTitleSec ?? preset.titleDurationSec ?? 3.5;
  const fadeSec = Math.max(0.2, preset.titleFadeOutSec || 0.6);
  let opacity = 1;
  const isIntro = preset.titleMode === 'intro_cover_only';
  const rawDisplayTitle = isIntro ? projectTitle || shot.actTitle : shot.actTitle || projectTitle;
  let slideOffsetY = 0;

  if (preset.titleMode === 'timed_popout') {
    if (actElapsedSec > effectiveHoldSec + fadeSec) return;
    if (actElapsedSec > 0.01 && actElapsedSec < 0.32) {
      const p = actElapsedSec / 0.32;
      const easeOut = 1 - Math.pow(1 - p, 3);
      opacity = easeOut;
      slideOffsetY = (1 - easeOut) * 12;
    } else if (actElapsedSec > effectiveHoldSec) {
      const p = Math.min(1, (actElapsedSec - effectiveHoldSec) / fadeSec);
      opacity = Math.max(0, 1 - p);
      slideOffsetY = -p * 7;
    }
  } else if (isIntro) {
    if (currentTimeSec > effectiveHoldSec + fadeSec) return;
    if (currentTimeSec > 0.01 && currentTimeSec < 0.35) {
      const p = currentTimeSec / 0.35;
      opacity = 1 - Math.pow(1 - p, 3);
      slideOffsetY = (1 - opacity) * 14;
    } else if (currentTimeSec > effectiveHoldSec) {
      opacity = Math.max(0, 1 - (currentTimeSec - effectiveHoldSec) / fadeSec);
    }
  }

  if (opacity <= 0.01 || !rawDisplayTitle) return;

  ctx.save();
  ctx.globalAlpha = opacity;

  const shortSide = Math.min(w, h);
  const baseFontPx = Math.max(18, Math.round(shortSide * 0.042 * (preset.titleScale || 1)));
  const parts = splitChapterTitleParts(rawDisplayTitle, shot.actIndex, isIntro);
  const serifStack = resolveSubtitleFontStack('serif_cinema');
  const sansStack = resolveSubtitleFontStack('sans_modern');
  const accentHex = preset.subtitleAccentColor || '#FCD34D';

  if (preset.titleMode === 'minimal_corner_bar') {
    const padX = Math.round(w * 0.052);
    const safeTopPct = Math.max(6, Math.min(40, preset.titleTopOffsetPercent || 9));
    const padY = Math.round(h * (safeTopPct / 100)) + slideOffsetY;
    const fontPx = Math.max(15, Math.round(baseFontPx * 0.68));
    const badgeText = `0${Math.max(1, shot.actIndex)}`;
    const mainLabel = parts.headline || rawDisplayTitle;

    ctx.font = `600 ${fontPx}px ${sansStack}`;
    const labelW = ctx.measureText(mainLabel).width;
    const badgeW = fontPx * 1.65;
    const boxW = Math.min(w - padX * 2, badgeW + labelW + fontPx * 1.45);
    const boxH = Math.round(fontPx * 1.88);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = 'rgba(11, 16, 26, 0.80)';
    ctx.beginPath();
    ctx.roundRect(padX, padY, boxW, boxH, boxH / 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(padX, padY, boxW, boxH, boxH / 2);
    ctx.stroke();

    // 左侧胶囊章节号色块
    ctx.fillStyle = preset.titleSkin === 'clean_course_card' ? 'rgba(16, 185, 129, 0.28)' : 'rgba(245, 158, 11, 0.26)';
    ctx.beginPath();
    ctx.roundRect(padX + 4, padY + 4, badgeW, boxH - 8, (boxH - 8) / 2);
    ctx.fill();

    ctx.font = `700 ${Math.round(fontPx * 0.78)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = preset.titleSkin === 'clean_course_card' ? '#6EE7B7' : '#FCD34D';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, padX + 4 + badgeW / 2, padY + boxH / 2 + 0.5);

    ctx.font = `600 ${fontPx}px ${sansStack}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.fillText(mainLabel, padX + badgeW + fontPx * 0.55, padY + boxH / 2 + 0.5, boxW - badgeW - fontPx * 0.9);
    ctx.restore();
    return;
  }

  // 居中或自定义左右/上下位置的章节花字标题
  const topPct = Math.max(6, Math.min(45, preset.titleTopOffsetPercent || 13.5));
  const horizPct = Math.max(15, Math.min(85, preset.titleHorizontalPercent ?? 50));
  const centerY = Math.round(h * (topPct / 100)) + slideOffsetY;
  const maxCardW = w * 0.88;

  // 若主标题在当前字号下超出 84% 画布宽，自动拆成均衡两行确保 9:16 竖屏绝不裁边
  const useSerif = preset.titleSkin === 'cinema_serif_gold';
  const activeTitleFont = useSerif ? serifStack : sansStack;
  let headlinePx = preset.titleSkin === 'viral_contrast' ? Math.round(baseFontPx * 1.08) : baseFontPx;
  ctx.font = `700 ${headlinePx}px ${activeTitleFont}`;
  const maxTextW = w * 0.80;
  let headlineLines = [parts.headline];
  if (ctx.measureText(parts.headline).width > maxTextW && parts.headline.length > 8) {
    const capChars = Math.max(7, Math.floor((maxTextW / headlinePx) * 0.94));
    headlineLines = wrapSubtitleLines(parts.headline, capChars);
  }
  if (parts.subheadline) {
    const subCap = Math.max(10, Math.floor((maxTextW / (headlinePx * 0.64)) * 0.95));
    const wrappedSub = wrapSubtitleLines(parts.subheadline, subCap);
    headlineLines = [...headlineLines, ...wrappedSub.map((s) => `@@SUB@@${s}`)];
  }

  const eyebrowPx = Math.max(11, Math.round(headlinePx * 0.42));
  const lineGap = Math.round(headlinePx * 1.28);
  let widestLineW = 0;
  for (const ln of headlineLines) {
    const isSub = ln.startsWith('@@SUB@@');
    const txt = isSub ? ln.slice(7) : ln;
    ctx.font = isSub ? `500 ${Math.round(headlinePx * 0.62)}px ${sansStack}` : `700 ${headlinePx}px ${activeTitleFont}`;
    widestLineW = Math.max(widestLineW, ctx.measureText(txt).width + txt.length * 1.2);
  }
  ctx.font = `600 ${eyebrowPx}px "JetBrains Mono", ${sansStack}`;
  const eyebrowW = parts.eyebrow ? ctx.measureText(parts.eyebrow).width + eyebrowPx * 3.2 : 0;

  const contentW = Math.min(maxCardW, Math.max(widestLineW, eyebrowW) + headlinePx * 1.85);
  const contentH =
    (parts.eyebrow ? eyebrowPx * 1.85 : 0) + headlineLines.length * lineGap + headlinePx * 0.72;
  const safeHalfW = contentW / 2 + w * 0.04;
  const centerX = Math.max(safeHalfW, Math.min(w - safeHalfW, Math.round(w * (horizPct / 100))));
  const topY = centerY - contentH / 2;

  if (preset.titleSkin === 'cinema_serif_gold') {
    // 院线人文宋刻悬浮：无硬边羽化椭球暗晕 + 香槟金菱形眉标 + 象牙白思源宋体
    const aura = ctx.createRadialGradient(
      centerX,
      centerY,
      headlinePx * 0.2,
      centerX,
      centerY,
      Math.max(contentW * 0.68, contentH * 0.9)
    );
    aura.addColorStop(0, 'rgba(6, 8, 14, 0.66)');
    aura.addColorStop(0.65, 'rgba(6, 8, 14, 0.30)');
    aura.addColorStop(1, 'rgba(6, 8, 14, 0)');
    ctx.fillStyle = aura;
    ctx.fillRect(centerX - contentW * 0.75, centerY - contentH, contentW * 1.5, contentH * 2);

    let curY = topY + headlinePx * 0.45;
    if (parts.eyebrow) {
      ctx.font = `600 ${eyebrowPx}px "Plus Jakarta Sans", ${sansStack}`;
      const ebText = `◆   ${parts.eyebrow}   ◆`;
      drawTrackedStyledTokensLine(
        ctx,
        [{ text: ebText, isHighlight: true }],
        centerX,
        curY,
        1.8,
        '#FDE68A',
        '#F59E0B',
        0,
        'transparent',
        8,
        'rgba(0,0,0,0.85)',
        2
      );
      curY += eyebrowPx * 1.7 + headlinePx * 0.32;
    }

    for (const ln of headlineLines) {
      const isSub = ln.startsWith('@@SUB@@');
      const txt = isSub ? ln.slice(7) : ln;
      ctx.font = isSub
        ? `500 ${Math.round(headlinePx * 0.6)}px ${sansStack}`
        : `700 ${headlinePx}px ${serifStack}`;
      drawTrackedStyledTokensLine(
        ctx,
        [{ text: txt, isHighlight: false }],
        centerX,
        curY,
        isSub ? 1.0 : 2.2,
        isSub ? '#E2E8F0' : '#FAF7F0',
        accentHex,
        Math.max(2, headlinePx * 0.07),
        'rgba(8, 10, 16, 0.85)',
        14,
        'rgba(0, 0, 0, 0.85)',
        3
      );
      curY += isSub ? Math.round(lineGap * 0.76) : lineGap;
    }
  } else if (preset.titleSkin === 'editorial_magazine') {
    // 现代深度杂志毛玻璃签卡：微圆角深色磨砂卡 + 左侧亮色强调竖条 + 左对齐双层刊头
    const cardX = centerX - contentW / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 5;
    const bgG = ctx.createLinearGradient(cardX, topY, cardX + contentW, topY + contentH);
    bgG.addColorStop(0, 'rgba(13, 18, 29, 0.88)');
    bgG.addColorStop(1, 'rgba(9, 13, 22, 0.82)');
    ctx.fillStyle = bgG;
    ctx.beginPath();
    ctx.roundRect(cardX, topY, contentW, contentH, 10);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(cardX, topY, contentW, contentH, 10);
    ctx.stroke();

    // 左侧强调色竖条
    const barW = Math.max(4, Math.round(headlinePx * 0.13));
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.roundRect(cardX + 10, topY + 10, barW, contentH - 20, barW / 2);
    ctx.fill();

    const textLeft = cardX + 10 + barW + Math.round(headlinePx * 0.48);
    let curY = topY + headlinePx * 0.52;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    if (parts.eyebrow) {
      ctx.font = `700 ${eyebrowPx}px "JetBrains Mono", ${sansStack}`;
      ctx.fillStyle = accentHex;
      ctx.fillText(parts.eyebrow, textLeft, curY);
      curY += eyebrowPx * 1.55 + headlinePx * 0.34;
    }
    for (const ln of headlineLines) {
      const isSub = ln.startsWith('@@SUB@@');
      const txt = isSub ? ln.slice(7) : ln;
      ctx.font = isSub
        ? `500 ${Math.round(headlinePx * 0.6)}px ${sansStack}`
        : `700 ${headlinePx}px ${sansStack}`;
      ctx.fillStyle = isSub ? '#CBD5E1' : '#FFFFFF';
      ctx.fillText(txt, textLeft, curY, contentW - (textLeft - cardX) - 14);
      curY += isSub ? Math.round(lineGap * 0.76) : lineGap;
    }
  } else if (preset.titleSkin === 'tech_cyan_glow') {
    // 显微科技 HUD 冷光：深海蓝底衬 + 四角精密光学刻度角标 + 冰青微发光字效
    const cardX = centerX - contentW / 2;
    ctx.fillStyle = 'rgba(6, 15, 28, 0.82)';
    ctx.beginPath();
    ctx.roundRect(cardX, topY, contentW, contentH, 4);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cardX, topY, contentW, contentH);

    // 四角 L 型精密 HUD 瞄准角标
    const tick = Math.max(8, Math.round(headlinePx * 0.32));
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cardX, topY + tick);
    ctx.lineTo(cardX, topY);
    ctx.lineTo(cardX + tick, topY);
    ctx.moveTo(cardX + contentW - tick, topY);
    ctx.lineTo(cardX + contentW, topY);
    ctx.lineTo(cardX + contentW, topY + tick);
    ctx.moveTo(cardX, topY + contentH - tick);
    ctx.lineTo(cardX, topY + contentH);
    ctx.lineTo(cardX + tick, topY + contentH);
    ctx.moveTo(cardX + contentW - tick, topY + contentH);
    ctx.lineTo(cardX + contentW, topY + contentH);
    ctx.lineTo(cardX + contentW, topY + contentH - tick);
    ctx.stroke();

    let curY = topY + headlinePx * 0.5;
    if (parts.eyebrow) {
      ctx.font = `600 ${eyebrowPx}px "JetBrains Mono", ${sansStack}`;
      drawTrackedStyledTokensLine(
        ctx,
        [{ text: `[ ${parts.eyebrow} ]`, isHighlight: true }],
        centerX,
        curY,
        1.4,
        '#7DD3FC',
        '#38BDF8',
        0,
        'transparent',
        8,
        'rgba(56, 189, 248, 0.55)',
        0
      );
      curY += eyebrowPx * 1.55 + headlinePx * 0.34;
    }
    for (const ln of headlineLines) {
      const isSub = ln.startsWith('@@SUB@@');
      const txt = isSub ? ln.slice(7) : ln;
      ctx.font = isSub
        ? `500 ${Math.round(headlinePx * 0.58)}px ${sansStack}`
        : `700 ${headlinePx}px ${sansStack}`;
      drawTrackedStyledTokensLine(
        ctx,
        [{ text: txt, isHighlight: false }],
        centerX,
        curY,
        1.2,
        isSub ? '#BAE6FD' : '#F0F9FF',
        '#38BDF8',
        0,
        'transparent',
        12,
        'rgba(56, 189, 248, 0.55)',
        0
      );
      curY += isSub ? Math.round(lineGap * 0.76) : lineGap;
    }
  } else if (preset.titleSkin === 'viral_contrast') {
    // 短视频醒目撞色：胶囊高反差眉标 + 立体粗黑描边明黄主字
    let curY = topY + headlinePx * 0.45;
    if (parts.eyebrow) {
      ctx.font = `700 ${eyebrowPx}px ${sansStack}`;
      const ebw = ctx.measureText(parts.eyebrow).width + eyebrowPx * 1.6;
      const ebh = eyebrowPx * 1.65;
      ctx.fillStyle = '#090D16';
      ctx.beginPath();
      ctx.roundRect(centerX - ebw / 2, curY - ebh / 2, ebw, ebh, ebh / 2);
      ctx.fill();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(parts.eyebrow, centerX, curY + 0.5);
      curY += eyebrowPx * 1.65 + headlinePx * 0.38;
    }
    for (const ln of headlineLines) {
      const isSub = ln.startsWith('@@SUB@@');
      const txt = isSub ? ln.slice(7) : ln;
      const fpx = isSub ? Math.round(headlinePx * 0.66) : headlinePx;
      ctx.font = `700 ${fpx}px ${sansStack}`;
      drawTrackedStyledTokensLine(
        ctx,
        [{ text: txt, isHighlight: !isSub }],
        centerX,
        curY,
        1.0,
        '#FFFFFF',
        '#FACC15',
        Math.max(5, fpx * 0.17),
        '#070A12',
        12,
        'rgba(0,0,0,0.75)',
        4
      );
      curY += isSub ? Math.round(lineGap * 0.78) : lineGap;
    }
  } else if (preset.titleSkin === 'modern_white_shadow') {
    // IMAX 纯净悬浮柔影：零底框，双层柔和光学暗影
    let curY = topY + headlinePx * 0.45;
    if (parts.eyebrow) {
      ctx.font = `600 ${eyebrowPx}px "Plus Jakarta Sans", ${sansStack}`;
      drawTrackedStyledTokensLine(
        ctx,
        [{ text: parts.eyebrow, isHighlight: false }],
        centerX,
        curY,
        2.0,
        'rgba(226, 232, 240, 0.90)',
        '#FFFFFF',
        0,
        'transparent',
        10,
        'rgba(0,0,0,0.85)',
        2
      );
      curY += eyebrowPx * 1.6 + headlinePx * 0.34;
    }
    for (const ln of headlineLines) {
      const isSub = ln.startsWith('@@SUB@@');
      const txt = isSub ? ln.slice(7) : ln;
      ctx.font = isSub
        ? `500 ${Math.round(headlinePx * 0.6)}px ${sansStack}`
        : `700 ${headlinePx}px ${sansStack}`;
      drawTrackedStyledTokensLine(
        ctx,
        [{ text: txt, isHighlight: false }],
        centerX,
        curY,
        1.4,
        '#FFFFFF',
        '#FFFFFF',
        Math.max(1.8, headlinePx * 0.06),
        'rgba(8, 12, 20, 0.72)',
        16,
        'rgba(0,0,0,0.88)',
        3
      );
      curY += isSub ? Math.round(lineGap * 0.76) : lineGap;
    }
  } else {
    // doc_black_gold（默认：央视/BBC 曜石黑金双层卡） & clean_course_card 居中态
    const isCourse = preset.titleSkin === 'clean_course_card';
    const cardX = centerX - contentW / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.46)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    const bgGrad = ctx.createLinearGradient(cardX, topY, cardX, topY + contentH);
    bgGrad.addColorStop(0, isCourse ? 'rgba(15, 25, 38, 0.84)' : 'rgba(12, 15, 24, 0.84)');
    bgGrad.addColorStop(1, isCourse ? 'rgba(11, 19, 30, 0.90)' : 'rgba(7, 9, 15, 0.90)');
    ctx.fillStyle = bgGrad;
    ctx.beginPath();
    ctx.roundRect(cardX, topY, contentW, contentH, isCourse ? 14 : 8);
    ctx.fill();
    ctx.restore();

    // 上下渐隐金属细丝线（两端透明羽化，中间高光）
    const lineAccent = isCourse ? '110, 231, 183' : '245, 158, 11';
    const ruleGrad = ctx.createLinearGradient(cardX + contentW * 0.08, 0, cardX + contentW * 0.92, 0);
    ruleGrad.addColorStop(0, `rgba(${lineAccent}, 0)`);
    ruleGrad.addColorStop(0.5, `rgba(${lineAccent}, 0.85)`);
    ruleGrad.addColorStop(1, `rgba(${lineAccent}, 0)`);
    ctx.strokeStyle = ruleGrad;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cardX + contentW * 0.08, topY + 0.8);
    ctx.lineTo(cardX + contentW * 0.92, topY + 0.8);
    ctx.moveTo(cardX + contentW * 0.08, topY + contentH - 0.8);
    ctx.lineTo(cardX + contentW * 0.92, topY + contentH - 0.8);
    ctx.stroke();

    let curY = topY + headlinePx * 0.5;
    if (parts.eyebrow) {
      ctx.font = `600 ${eyebrowPx}px "JetBrains Mono", ${sansStack}`;
      drawTrackedStyledTokensLine(
        ctx,
        [{ text: parts.eyebrow, isHighlight: true }],
        centerX,
        curY,
        1.6,
        isCourse ? '#6EE7B7' : '#FCD34D',
        isCourse ? '#6EE7B7' : '#FCD34D',
        0,
        'transparent',
        0,
        'transparent',
        0
      );
      curY += eyebrowPx * 1.55 + headlinePx * 0.34;
    }
    for (const ln of headlineLines) {
      const isSub = ln.startsWith('@@SUB@@');
      const txt = isSub ? ln.slice(7) : ln;
      ctx.font = isSub
        ? `500 ${Math.round(headlinePx * 0.58)}px ${sansStack}`
        : `700 ${headlinePx}px ${sansStack}`;
      drawTrackedStyledTokensLine(
        ctx,
        [{ text: txt, isHighlight: false }],
        centerX,
        curY,
        1.2,
        isSub ? '#CBD5E1' : '#F8FAFC',
        accentHex,
        0,
        'transparent',
        8,
        'rgba(0,0,0,0.65)',
        2
      );
      curY += isSub ? Math.round(lineGap * 0.76) : lineGap;
    }
  }

  ctx.restore();
}

/**
 * 绘制底部动态智能断句字幕（v7.2 升级：支持 4 种字体美学、4 种底衬质感、智能数字/重点词提亮、双行安全自适应折行与上下左右自由定位）
 */
function drawSubtitleLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  currentTimeSec: number,
  subtitles: SubtitleCue[],
  preset: TitleSubtitlePreset
) {
  if (!preset.subtitleEnabled) return;
  const activeCue = subtitles.find(
    (c) => currentTimeSec >= c.startSec && currentTimeSec <= c.endSec
  );
  if (!activeCue || !activeCue.text) return;

  ctx.save();
  const shortSide = Math.min(w, h);
  const scaleRatio = shortSide / 1080;
  const scaledFontPx = Math.max(15, Math.round((preset.subtitleFontSizePx || 42) * scaleRatio));
  const scaledLetterSpacing = Math.max(0, (preset.subtitleLetterSpacingPx ?? 1) * scaleRatio);
  const fontStack = resolveSubtitleFontStack(preset.fontFamily);
  const fontWeight = preset.fontFamily === 'serif_cinema' ? 600 : 600;

  ctx.font = `${fontWeight} ${scaledFontPx}px ${fontStack}`;

  // 计算画布左右安全边内的最大单行字数，防止大字号或竖屏窄画布文字撞边
  const maxSafeLineWidthPx = w * 0.88;
  const approxCharPx = scaledFontPx + scaledLetterSpacing;
  const pixelSafeCharCap = Math.max(8, Math.floor(maxSafeLineWidthPx / Math.max(12, approxCharPx)));
  const effectiveCharCap = Math.min(preset.maxCharsPerSubtitleLine || 16, pixelSafeCharCap);
  const lines = wrapSubtitleLines(activeCue.text, effectiveCharCap);
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  const lineGapPx = Math.round(scaledFontPx * 1.34);
  const blockTextHeight = (lines.length - 1) * lineGapPx + scaledFontPx;
  let widestLinePx = 0;
  for (const ln of lines) {
    widestLinePx = Math.max(widestLinePx, measureTrackedTextWidth(ctx, ln, scaledLetterSpacing));
  }

  // 直接忠实响应用户设定的上下与左右百分比位置（同时自动防越界保护）
  const bottomPct = Math.max(3, Math.min(60, preset.subtitleBottomPercent ?? 16));
  const horizPct = Math.max(15, Math.min(85, preset.subtitleHorizontalPercent ?? 50));
  const blockCenterY = Math.round(h * (1 - bottomPct / 100)) - Math.round((lines.length - 1) * lineGapPx * 0.35);
  const padX = Math.round(scaledFontPx * 0.72);
  const padY = Math.round(scaledFontPx * 0.40);
  const boxW = Math.min(w * 0.94, widestLinePx + padX * 2);
  const boxH = blockTextHeight + padY * 2;
  const minCenterX = boxW / 2 + w * 0.03;
  const maxCenterX = w - boxW / 2 - w * 0.03;
  const subX =
    minCenterX <= maxCenterX
      ? Math.max(minCenterX, Math.min(maxCenterX, Math.round(w * (horizPct / 100))))
      : Math.round(w / 2);

  const backdropStyle: SubtitleBackdropStyleId =
    preset.subtitleBackdropStyle ||
    (preset.subtitleBgOpacity > 0.05 ? 'glass_pill' : 'cinema_shadow');
  const bgOpacity = Math.max(0, Math.min(0.92, preset.subtitleBgOpacity ?? 0.45));
  const primaryColor = preset.subtitleTextColor || '#F8FAFC';
  const accentColor = preset.subtitleAccentColor || '#FCD34D';
  const enableHighlight =
    Boolean(preset.subtitleHighlightKeywords ?? true) &&
    accentColor.toUpperCase() !== primaryColor.toUpperCase();

  // 1. 绘制对应的字幕底衬质感层
  const boxLeft = subX - boxW / 2;
  const boxTop = blockCenterY - boxH / 2;

  if (backdropStyle === 'glass_pill' && bgOpacity > 0.02) {
    const radius = lines.length === 1 ? Math.min(boxH / 2, scaledFontPx * 0.92) : Math.min(16, scaledFontPx * 0.48);
    ctx.save();
    ctx.shadowColor = `rgba(0, 0, 0, ${Math.min(0.45, bgOpacity * 0.75).toFixed(2)})`;
    ctx.shadowBlur = Math.round(scaledFontPx * 0.45);
    ctx.shadowOffsetY = Math.max(2, Math.round(scaledFontPx * 0.08));
    const pillGrad = ctx.createLinearGradient(0, boxTop, 0, boxTop + boxH);
    pillGrad.addColorStop(0, `rgba(14, 19, 30, ${Math.min(0.92, bgOpacity * 0.96).toFixed(3)})`);
    pillGrad.addColorStop(1, `rgba(7, 10, 17, ${Math.min(0.95, bgOpacity * 1.06).toFixed(3)})`);
    ctx.fillStyle = pillGrad;
    ctx.beginPath();
    ctx.roundRect(boxLeft, boxTop, boxW, boxH, radius);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = `rgba(255, 255, 255, ${(Math.min(0.22, bgOpacity * 0.30)).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, scaleRatio * 1.15);
    ctx.beginPath();
    ctx.roundRect(boxLeft, boxTop, boxW, boxH, radius);
    ctx.stroke();
  } else if (backdropStyle === 'editorial_tag' && bgOpacity > 0.02) {
    const radius = Math.max(5, Math.round(scaledFontPx * 0.22));
    const stripeW = Math.max(3, Math.round(scaledFontPx * 0.12));
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.40)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = `rgba(10, 14, 23, ${bgOpacity.toFixed(3)})`;
    ctx.beginPath();
    ctx.roundRect(boxLeft, boxTop, boxW, boxH, radius);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(boxLeft + 6, boxTop + 6, stripeW, boxH - 12, stripeW / 2);
    ctx.fill();
  } else if (backdropStyle === 'lower_vignette' && bgOpacity > 0.02) {
    const rx = Math.max(boxW * 0.72, w * 0.34);
    const ry = Math.max(boxH * 1.35, scaledFontPx * 2.1);
    ctx.save();
    ctx.translate(subX, blockCenterY);
    ctx.scale(1, ry / rx);
    const vigGrad = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
    vigGrad.addColorStop(0, `rgba(5, 8, 14, ${Math.min(0.85, bgOpacity * 0.95).toFixed(3)})`);
    vigGrad.addColorStop(0.62, `rgba(5, 8, 14, ${(bgOpacity * 0.42).toFixed(3)})`);
    vigGrad.addColorStop(1, 'rgba(5, 8, 14, 0)');
    ctx.fillStyle = vigGrad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 2. 逐行绘制高锐度描边 + 柔和电影投影 + 智能重点词高亮字面
  const strokePx =
    preset.subtitleStrokeWidthPx > 0
      ? Math.max(1.6, preset.subtitleStrokeWidthPx * scaleRatio * 1.55)
      : 0;
  const shadowBlurPx =
    backdropStyle === 'cinema_shadow' || bgOpacity < 0.08
      ? Math.max(6, Math.round(scaledFontPx * 0.36))
      : Math.max(3, Math.round(scaledFontPx * 0.18));
  const shadowOffsetY = Math.max(1.5, Math.round(scaledFontPx * 0.06));
  const firstLineY = blockCenterY - ((lines.length - 1) * lineGapPx) / 2;

  for (let idx = 0; idx < lines.length; idx++) {
    const lineY = firstLineY + idx * lineGapPx;
    const styledTokens = tokenizeSubtitleHighlights(lines[idx], enableHighlight);
    drawTrackedStyledTokensLine(
      ctx,
      styledTokens,
      subX,
      lineY,
      scaledLetterSpacing,
      primaryColor,
      accentColor,
      strokePx,
      'rgba(6, 9, 16, 0.92)',
      shadowBlurPx,
      'rgba(0, 0, 0, 0.82)',
      shadowOffsetY
    );
  }

  ctx.restore();
}

/**
 * 绘制平台 UI 遮挡安全区辅助框（v7.2.1 升级：黑白金双层高反差取景框 + 画面 50% 中轴准星 + 半透明短视频/横屏 App 真实遮挡组件示意，导出成片时 100% 自动隐藏）
 */
export function drawPlatformSafeZoneOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  aspectRatio: AspectRatioPreset
) {
  const { topPercent, bottomPercent, leftPercent, rightPercent } = aspectRatio.safeZone;
  const topPx = Math.round((h * topPercent) / 100);
  const bottomPx = Math.round((h * bottomPercent) / 100);
  const leftPx = Math.round((w * leftPercent) / 100);
  const rightPx = Math.round((w * rightPercent) / 100);
  const safeW = Math.max(40, w - leftPx - rightPx);
  const safeH = Math.max(40, h - topPx - bottomPx);
  const shortSide = Math.min(w, h);
  const sansStack = '"Plus Jakarta Sans", "Noto Sans SC", "Microsoft YaHei", sans-serif';

  const drawLabelPill = (
    text: string,
    cx: number,
    cy: number,
    fontPx: number,
    fgColor = '#FDE68A',
    bgColor = 'rgba(7, 11, 20, 0.84)',
    borderColor = 'rgba(253, 224, 71, 0.45)',
    align: 'center' | 'left' | 'right' = 'center'
  ) => {
    ctx.save();
    ctx.font = `600 ${fontPx}px ${sansStack}`;
    const tw = ctx.measureText(text).width;
    const pw = tw + fontPx * 1.15;
    const ph = fontPx * 1.62;
    const rx = align === 'center' ? cx - pw / 2 : align === 'left' ? cx : cx - pw;
    const ry = cy - ph / 2;
    ctx.fillStyle = bgColor;
    ctx.beginPath();
    ctx.roundRect(rx, ry, pw, ph, ph / 2);
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = fgColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, rx + pw / 2, cy + 0.5);
    ctx.restore();
  };

  ctx.save();

  // 1. 四周非重叠冷深灰遮罩带（保证中间安全净空区 100% 原画通透，亮黄/暖白画面也能一眼看清四边边界）
  ctx.fillStyle = 'rgba(7, 11, 20, 0.42)';
  // Top full-width band
  if (topPx > 0) ctx.fillRect(0, 0, w, topPx);
  // Bottom full-width band
  if (bottomPx > 0) ctx.fillRect(0, h - bottomPx, w, bottomPx);
  // Left middle band
  if (leftPx > 0) ctx.fillRect(0, topPx, leftPx, safeH);
  // Right middle band
  if (rightPx > 0) ctx.fillRect(w - rightPx, topPx, rightPx, safeH);

  // 2. 双层高反差安全框：底层深黑实线衬底 + 顶层亮金黄虚线 + 四角高亮 L 型取景器角标（任何背景色下四条边 100% 清晰闭合）
  const baseLineW = Math.max(1.8, shortSide * 0.0026);
  ctx.strokeStyle = 'rgba(5, 8, 15, 0.92)';
  ctx.lineWidth = baseLineW + 2.2;
  ctx.setLineDash([]);
  ctx.strokeRect(leftPx, topPx, safeW, safeH);

  ctx.strokeStyle = '#FDE047';
  ctx.lineWidth = baseLineW;
  ctx.setLineDash([9, 6]);
  ctx.strokeRect(leftPx, topPx, safeW, safeH);
  ctx.setLineDash([]);

  // 四角 L 型高亮取景器角标
  const cornerLen = Math.max(12, Math.round(shortSide * 0.026));
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = baseLineW + 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  // Top-left
  ctx.moveTo(leftPx, topPx + cornerLen);
  ctx.lineTo(leftPx, topPx);
  ctx.lineTo(leftPx + cornerLen, topPx);
  // Top-right
  ctx.moveTo(leftPx + safeW - cornerLen, topPx);
  ctx.lineTo(leftPx + safeW, topPx);
  ctx.lineTo(leftPx + safeW, topPx + cornerLen);
  // Bottom-left
  ctx.moveTo(leftPx, topPx + safeH - cornerLen);
  ctx.lineTo(leftPx, topPx + safeH);
  ctx.lineTo(leftPx + cornerLen, topPx + safeH);
  // Bottom-right
  ctx.moveTo(leftPx + safeW - cornerLen, topPx + safeH);
  ctx.lineTo(leftPx + safeW, topPx + safeH);
  ctx.lineTo(leftPx + safeW, topPx + safeH - cornerLen);
  ctx.stroke();

  // 3. 画面真实 50% 水平中轴准星（消除右侧 16% 留白比左侧 5% 宽导致的视觉错觉，方便对齐居中字幕）
  const trueCenterX = Math.round(w / 2);
  const tickH = Math.max(6, Math.round(shortSide * 0.012));
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.lineWidth = Math.max(1.5, baseLineW * 0.85);
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(trueCenterX, Math.max(4, topPx - tickH));
  ctx.lineTo(trueCenterX, topPx + tickH * 1.4);
  ctx.moveTo(trueCenterX, h - bottomPx - tickH * 1.4);
  ctx.lineTo(trueCenterX, Math.min(h - 4, h - bottomPx + tickH));
  ctx.stroke();
  ctx.setLineDash([]);

  const tagFontPx = Math.max(11, Math.round(shortSide * 0.0185));
  const smallFontPx = Math.max(10, Math.round(shortSide * 0.016));

  // 顶部栏说明胶囊
  if (topPx >= tagFontPx * 1.6) {
    drawLabelPill(
      `安全净空参考 (导出自动隐藏) · 顶部栏 ${topPercent}%`,
      trueCenterX,
      Math.round(topPx * 0.52),
      tagFontPx,
      '#FEF08A',
      'rgba(7, 11, 20, 0.86)',
      'rgba(253, 224, 71, 0.55)',
      'center'
    );
  }

  // 4. 右侧竖屏互动图标列半透明微缩示意（当 rightPercent >= 10，如 9:16 抖音/视频号/Reels/Shorts）
  if (rightPercent >= 10 && rightPx >= 36) {
    const iconCx = Math.round(w - rightPx / 2);
    const colTopY = Math.round(topPx + safeH * 0.24);
    const iconRadius = Math.max(10, Math.min(Math.round(rightPx * 0.24), Math.round(shortSide * 0.032)));
    const stepY = Math.round(iconRadius * 2.85);

    drawLabelPill(
      `右侧图标 ${rightPercent}%`,
      w - 6,
      Math.max(topPx + smallFontPx * 1.2, colTopY - iconRadius * 1.9),
      smallFontPx,
      '#BAE6FD',
      'rgba(8, 15, 28, 0.84)',
      'rgba(56, 189, 248, 0.45)',
      'right'
    );

    const mockIcons: Array<{ glyph: string; label: string; isAvatar?: boolean }> = [
      { glyph: '+', label: '头像', isAvatar: true },
      { glyph: '♥', label: '点赞' },
      { glyph: '•••', label: '评论' },
      { glyph: '★', label: '收藏' },
      { glyph: '↗', label: '分享' },
    ];

    mockIcons.forEach((ic, idx) => {
      const cy = colTopY + idx * stepY;
      if (cy + iconRadius * 1.6 > h - bottomPx) return;

      ctx.save();
      ctx.fillStyle = ic.isAvatar ? 'rgba(15, 23, 42, 0.78)' : 'rgba(15, 23, 42, 0.62)';
      ctx.strokeStyle = ic.isAvatar ? 'rgba(253, 224, 71, 0.65)' : 'rgba(226, 232, 240, 0.42)';
      ctx.lineWidth = ic.isAvatar ? 1.6 : 1.2;
      ctx.beginPath();
      ctx.arc(iconCx, cy, iconRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = `700 ${Math.round(iconRadius * (ic.glyph.length > 1 ? 0.58 : 0.92))}px ${sansStack}`;
      ctx.fillStyle = ic.isAvatar ? '#FDE047' : 'rgba(248, 250, 252, 0.78)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ic.glyph, iconCx, cy + 0.5);

      ctx.font = `500 ${Math.max(9, Math.round(smallFontPx * 0.86))}px ${sansStack}`;
      ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
      ctx.fillText(ic.label, iconCx, cy + iconRadius + Math.max(8, Math.round(smallFontPx * 0.68)));
      ctx.restore();
    });
  }

  // 5. 底部遮挡区半透明模拟组件（竖屏显示 @账号 + 简介文案骨架 + 进度条；横屏显示播放控制栏骨架）
  if (bottomPx >= 28) {
    const bTop = h - bottomPx;
    const padL = Math.max(12, leftPx);
    const availW = Math.max(120, w - padL - Math.max(12, rightPx));

    if (h >= w) {
      // 竖屏短视频底部 @账号名 + 两行文案占位条 + 底部播放进度条
      drawLabelPill(
        `底部账号 / 简介文案遮挡区 (${bottomPercent}%)`,
        padL,
        bTop + Math.min(Math.round(bottomPx * 0.20), smallFontPx * 1.35),
        smallFontPx,
        '#FDE68A',
        'rgba(7, 11, 20, 0.84)',
        'rgba(253, 224, 71, 0.45)',
        'left'
      );

      const skelTop = bTop + Math.round(bottomPx * 0.38);
      const barH = Math.max(6, Math.round(shortSide * 0.011));
      ctx.fillStyle = 'rgba(248, 250, 252, 0.26)';
      // @Account handle skeleton
      ctx.beginPath();
      ctx.roundRect(padL, skelTop, Math.min(availW * 0.42, shortSide * 0.26), barH * 1.25, barH * 0.6);
      ctx.fill();
      // Caption line 1 & line 2 skeletons
      ctx.fillStyle = 'rgba(226, 232, 240, 0.18)';
      if (skelTop + barH * 3.1 < h - 14) {
        ctx.beginPath();
        ctx.roundRect(padL, skelTop + barH * 2.1, Math.min(availW * 0.84, shortSide * 0.56), barH, barH * 0.5);
        ctx.fill();
      }
      if (skelTop + barH * 5.0 < h - 14) {
        ctx.beginPath();
        ctx.roundRect(padL, skelTop + barH * 3.8, Math.min(availW * 0.60, shortSide * 0.40), barH, barH * 0.5);
        ctx.fill();
      }
    } else {
      // 横屏播放器底部进度与控制栏示意
      drawLabelPill(
        `底部播放器进度与控制栏遮挡区 (${bottomPercent}%) · 中轴 50%`,
        trueCenterX,
        bTop + Math.round(bottomPx * 0.42),
        smallFontPx,
        '#FDE68A',
        'rgba(7, 11, 20, 0.84)',
        'rgba(253, 224, 71, 0.45)',
        'center'
      );
    }

    // 底部模拟播放器进度细条
    const progY = h - Math.max(8, Math.round(bottomPx * 0.10));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(padL, progY, w - padL * 2, 2.5);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
    ctx.fillRect(padL, progY, (w - padL * 2) * 0.36, 2.5);
    ctx.beginPath();
    ctx.arc(padL + (w - padL * 2) * 0.36, progY + 1.25, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * 主合成帧渲染入口：视频/动态预演基底 + 标题行为层 + 动态字幕层 + 安全区参考层
 */
export function renderCompositeFrame(opts: RenderFrameOptions): void {
  const {
    ctx,
    canvasWidth: w,
    canvasHeight: h,
    currentTimeSec,
    project,
    visualStyle,
    aspectRatio,
    titleSubtitle,
    alignmentPlans,
    subtitles,
    activeVideoElement,
    showSafeZoneOverlay,
    isExporting,
    guardrailTimedTitleSec,
  } = opts;

  ctx.clearRect(0, 0, w, h);

  const activeInfo = findActiveShotAtTime(currentTimeSec, project.shots, alignmentPlans);
  if (!activeInfo) {
    ctx.fillStyle = '#0B0E14';
    ctx.fillRect(0, 0, w, h);
    return;
  }

  const { shot, shotElapsedSec, actElapsedSec } = activeInfo;

  // 1. 视频画面基底（优先绘制用户已导入的真实视频帧，否则绘制高帧率主题动态预演画面）
  if (activeVideoElement && activeVideoElement.readyState >= 2) {
    drawVideoCover(ctx, activeVideoElement, w, h);
  } else {
    drawProceduralAnimaticStage(ctx, w, h, currentTimeSec, shotElapsedSec, shot, visualStyle);
  }

  // 1.5 v7.0 监视器实时预览跨乐章呼吸黑场（仅在片头、片尾与 'dip_dark' 跨章边界启用；直切 'cut' 与光学叠化 'dissolve' 零闪烁黑遮罩！）
  const activePlan = activeInfo.plan;
  const shotDur = Math.max(0.2, activePlan.effectiveDurationSec);
  if (shotDur >= 2.2) {
    const shotIdx = project.shots.findIndex((s) => s.id === shot.id);
    const isFirst = shotIdx === 0;
    const isLast = shotIdx === project.shots.length - 1;
    const prevShot = shotIdx > 0 ? project.shots[shotIdx - 1] : null;
    const prevWasDipDark = Boolean(
      prevShot && (prevShot.transitionToNext === 'dip_dark' || (!prevShot.transitionToNext && prevShot.actIndex !== shot.actIndex))
    );
    const curIsDipDark = Boolean(
      !isLast &&
      shotIdx >= 0 &&
      (shot.transitionToNext === 'dip_dark' ||
        (!shot.transitionToNext && project.shots[shotIdx + 1].actIndex !== shot.actIndex))
    );
    const remSec = Math.max(0, shotDur - shotElapsedSec);

    let darkAlpha = 0;
    if (isFirst && shotElapsedSec < 0.30) {
      darkAlpha = Math.max(darkAlpha, (1 - shotElapsedSec / 0.30) * 0.85);
    } else if (prevWasDipDark && shotElapsedSec < 0.30) {
      darkAlpha = Math.max(darkAlpha, (1 - shotElapsedSec / 0.30) * 0.82);
    }

    if (isLast && remSec < 0.48) {
      darkAlpha = Math.max(darkAlpha, (1 - remSec / 0.48) * 0.92);
    } else if (curIsDipDark && remSec < 0.34) {
      darkAlpha = Math.max(darkAlpha, (1 - remSec / 0.34) * 0.82);
    }

    if (darkAlpha > 0.01) {
      ctx.save();
      ctx.fillStyle = `rgba(7, 10, 16, ${Math.min(0.95, darkAlpha).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }

  // 2. 章节标题包装层（支持限时淡出防遮挡）
  drawTitleOverlay(
    ctx,
    w,
    h,
    currentTimeSec,
    actElapsedSec,
    shot,
    project.title,
    titleSubtitle,
    guardrailTimedTitleSec
  );

  // 3. 底部智能断句动态字幕层
  drawSubtitleLayer(ctx, w, h, currentTimeSec, subtitles, titleSubtitle);

  // 4. 平台 UI 遮挡安全区辅助框（严格仅在非导出预览时绘制）
  if (showSafeZoneOverlay && !isExporting) {
    drawPlatformSafeZoneOverlay(ctx, w, h, aspectRatio);
  }
}

export interface ExportedOverlayInterval {
  durationSec: number;
  pngBase64: string | null;
}

/**
 * 为 Win11 本地原生 FFmpeg 极速合成引擎预渲染全时间轴透明花字大标题（含 3.5s 限时淡出）与动态字幕 PNG 序列
 * 自动合并空白段与相同状态段，100% 还原工作台 5 款花字皮肤且彻底规避 Windows 字体缺失与盘符路径转义问题
 */
export async function buildOverlayTimelineIntervalsForFfmpegAsync(
  opts: {
    canvasWidth: number;
    canvasHeight: number;
    totalDurationSec: number;
    project: FlowProject;
    titleSubtitle: TitleSubtitlePreset;
    alignmentPlans: ShotAlignmentPlan[];
    subtitles: SubtitleCue[];
    guardrailTimedTitleSec?: number;
  },
  onProgress?: (completedIntervals: number, totalIntervals: number, uniquePngCount: number) => void
): Promise<ExportedOverlayInterval[]> {
  const {
    canvasWidth: w,
    canvasHeight: h,
    totalDurationSec,
    project,
    titleSubtitle,
    alignmentPlans,
    subtitles,
    guardrailTimedTitleSec,
  } = opts;

  const totalDur = Math.max(1, totalDurationSec);
  if (typeof document === 'undefined') {
    return [{ durationSec: totalDur, pngBase64: null }];
  }

  const effectiveHoldSec = guardrailTimedTitleSec ?? titleSubtitle.titleDurationSec ?? 3.5;
  const fadeSec = Math.max(0.2, titleSubtitle.titleFadeOutSec || 0.6);

  const rawPoints = new Set<number>([0, totalDur]);
  const addPt = (t: number) => {
    if (Number.isFinite(t) && t > 0.01 && t < totalDur - 0.01) {
      rawPoints.add(Math.round(t * 1000) / 1000);
    }
  };

  for (const plan of alignmentPlans) {
    addPt(plan.timelineStartSec);
    addPt(plan.timelineEndSec);
  }

  const uniqueActs = Array.from(new Set(project.shots.map((s) => s.actIndex)));
  for (const actIdx of uniqueActs) {
    const firstShotIdx = project.shots.findIndex((s) => s.actIndex === actIdx);
    const actStart =
      firstShotIdx >= 0 && alignmentPlans[firstShotIdx]
        ? alignmentPlans[firstShotIdx].timelineStartSec
        : 0;
    if (titleSubtitle.titleMode === 'timed_popout' || titleSubtitle.titleMode === 'intro_cover_only') {
      const base = titleSubtitle.titleMode === 'intro_cover_only' ? 0 : actStart;
      addPt(base + 0.14);
      addPt(base + 0.28);
      addPt(base + effectiveHoldSec);
      addPt(base + effectiveHoldSec + fadeSec * 0.35);
      addPt(base + effectiveHoldSec + fadeSec * 0.7);
      addPt(base + effectiveHoldSec + fadeSec);
    }
  }

  for (const cue of subtitles) {
    addPt(cue.startSec);
    addPt(cue.endSec);
  }

  const sortedPts = Array.from(rawPoints).sort((a, b) => a - b);
  const totalSteps = Math.max(1, sortedPts.length - 1);
  const offscreen = document.createElement('canvas');
  offscreen.width = w;
  offscreen.height = h;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    return [{ durationSec: totalDur, pngBase64: null }];
  }

  const pngCache = new Map<string, string | null>();
  const rawIntervals: ExportedOverlayInterval[] = [];
  let renderedSinceYield = 0;

  for (let i = 0; i < sortedPts.length - 1; i++) {
    const t0 = sortedPts[i];
    const t1 = sortedPts[i + 1];
    const dur = t1 - t0;
    if (dur < 0.035) continue;

    const midT = (t0 + t1) / 2;
    const activeInfo = findActiveShotAtTime(midT, project.shots, alignmentPlans);
    const activeCue = titleSubtitle.subtitleEnabled
      ? subtitles.find((c) => midT >= c.startSec && midT <= c.endSec)
      : undefined;

    let titleActiveKey = 'no-title';
    if (activeInfo && titleSubtitle.titleMode !== 'clean_none') {
      const { shot, actElapsedSec } = activeInfo;
      if (titleSubtitle.titleMode === 'timed_popout') {
        if (actElapsedSec <= effectiveHoldSec + fadeSec) {
          const phaseBucket =
            actElapsedSec < 0.28
              ? `in_${Math.round((actElapsedSec / 0.28) * 4)}`
              : actElapsedSec <= effectiveHoldSec
              ? 'hold'
              : `out_${Math.round(((actElapsedSec - effectiveHoldSec) / fadeSec) * 4)}`;
          titleActiveKey = `tp:${shot.actIndex}:${shot.actTitle}:${phaseBucket}`;
        }
      } else if (titleSubtitle.titleMode === 'intro_cover_only') {
        if (midT <= effectiveHoldSec + fadeSec) {
          const phaseBucket =
            midT < 0.3
              ? 'in'
              : midT <= effectiveHoldSec
              ? 'hold'
              : `out_${Math.round(((midT - effectiveHoldSec) / fadeSec) * 3)}`;
          titleActiveKey = `ic:${project.title}:${phaseBucket}`;
        }
      } else if (titleSubtitle.titleMode === 'minimal_corner_bar') {
        titleActiveKey = `bar:${shot.actIndex}:${shot.actTitle}`;
      }
    }

    const subKey = activeCue?.text ? `sub:${activeCue.text}` : 'no-sub';
    const stateKey = `${titleActiveKey}||${subKey}`;

    let pngBase64: string | null;
    if (titleActiveKey === 'no-title' && subKey === 'no-sub') {
      pngBase64 = null;
    } else if (pngCache.has(stateKey)) {
      pngBase64 = pngCache.get(stateKey) ?? null;
    } else {
      ctx.clearRect(0, 0, w, h);
      if (activeInfo && titleActiveKey !== 'no-title') {
        drawTitleOverlay(
          ctx,
          w,
          h,
          midT,
          activeInfo.actElapsedSec,
          activeInfo.shot,
          project.title,
          titleSubtitle,
          guardrailTimedTitleSec
        );
      }
      if (activeCue?.text) {
        drawSubtitleLayer(ctx, w, h, midT, subtitles, titleSubtitle);
      }
      const dataUrl = offscreen.toDataURL('image/png');
      pngBase64 = dataUrl.replace(/^data:image\/png;base64,/i, '');
      pngCache.set(stateKey, pngBase64);
      renderedSinceYield++;
      if (renderedSinceYield >= 5) {
        renderedSinceYield = 0;
        onProgress?.(i + 1, totalSteps, pngCache.size);
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    const prev = rawIntervals[rawIntervals.length - 1];
    if (prev && prev.pngBase64 === pngBase64) {
      prev.durationSec += dur;
    } else {
      rawIntervals.push({ durationSec: dur, pngBase64 });
    }
  }

  onProgress?.(totalSteps, totalSteps, pngCache.size);
  return rawIntervals.length > 0 ? rawIntervals : [{ durationSec: totalDur, pngBase64: null }];
}

export function buildOverlayTimelineIntervalsForFfmpeg(opts: {
  canvasWidth: number;
  canvasHeight: number;
  totalDurationSec: number;
  project: FlowProject;
  titleSubtitle: TitleSubtitlePreset;
  alignmentPlans: ShotAlignmentPlan[];
  subtitles: SubtitleCue[];
  guardrailTimedTitleSec?: number;
}): ExportedOverlayInterval[] {
  const {
    canvasWidth: w,
    canvasHeight: h,
    totalDurationSec,
    project,
    titleSubtitle,
    alignmentPlans,
    subtitles,
    guardrailTimedTitleSec,
  } = opts;

  const totalDur = Math.max(1, totalDurationSec);
  if (typeof document === 'undefined') {
    return [{ durationSec: totalDur, pngBase64: null }];
  }

  const effectiveHoldSec = guardrailTimedTitleSec ?? titleSubtitle.titleDurationSec ?? 3.5;
  const fadeSec = Math.max(0.2, titleSubtitle.titleFadeOutSec || 0.6);

  // 收集全时间轴所有视觉文字变化切点（镜头切点 + 标题淡入/驻留结束/淡出三阶点 + 每条字幕起止点）
  const rawPoints = new Set<number>([0, totalDur]);

  const addPt = (t: number) => {
    if (Number.isFinite(t) && t > 0.01 && t < totalDur - 0.01) {
      rawPoints.add(Math.round(t * 1000) / 1000);
    }
  };

  for (const plan of alignmentPlans) {
    addPt(plan.timelineStartSec);
    addPt(plan.timelineEndSec);
  }

  const uniqueActs = Array.from(new Set(project.shots.map((s) => s.actIndex)));
  for (const actIdx of uniqueActs) {
    const firstShotIdx = project.shots.findIndex((s) => s.actIndex === actIdx);
    const actStart =
      firstShotIdx >= 0 && alignmentPlans[firstShotIdx]
        ? alignmentPlans[firstShotIdx].timelineStartSec
        : 0;
    if (titleSubtitle.titleMode === 'timed_popout' || titleSubtitle.titleMode === 'intro_cover_only') {
      const base = titleSubtitle.titleMode === 'intro_cover_only' ? 0 : actStart;
      addPt(base + 0.14);
      addPt(base + 0.28);
      addPt(base + effectiveHoldSec);
      addPt(base + effectiveHoldSec + fadeSec * 0.35);
      addPt(base + effectiveHoldSec + fadeSec * 0.7);
      addPt(base + effectiveHoldSec + fadeSec);
    }
  }

  for (const cue of subtitles) {
    addPt(cue.startSec);
    addPt(cue.endSec);
  }

  const sortedPts = Array.from(rawPoints).sort((a, b) => a - b);
  const offscreen = document.createElement('canvas');
  offscreen.width = w;
  offscreen.height = h;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    return [{ durationSec: totalDur, pngBase64: null }];
  }

  const pngCache = new Map<string, string | null>();
  const rawIntervals: ExportedOverlayInterval[] = [];

  for (let i = 0; i < sortedPts.length - 1; i++) {
    const t0 = sortedPts[i];
    const t1 = sortedPts[i + 1];
    const dur = t1 - t0;
    if (dur < 0.035) continue;

    const midT = (t0 + t1) / 2;
    const activeInfo = findActiveShotAtTime(midT, project.shots, alignmentPlans);
    const activeCue = titleSubtitle.subtitleEnabled
      ? subtitles.find((c) => midT >= c.startSec && midT <= c.endSec)
      : undefined;

    let titleActiveKey = 'no-title';
    if (activeInfo && titleSubtitle.titleMode !== 'clean_none') {
      const { shot, actElapsedSec } = activeInfo;
      if (titleSubtitle.titleMode === 'timed_popout') {
        if (actElapsedSec <= effectiveHoldSec + fadeSec) {
          const phaseBucket =
            actElapsedSec < 0.28
              ? `in_${Math.round((actElapsedSec / 0.28) * 4)}`
              : actElapsedSec <= effectiveHoldSec
              ? 'hold'
              : `out_${Math.round(((actElapsedSec - effectiveHoldSec) / fadeSec) * 4)}`;
          titleActiveKey = `tp:${shot.actIndex}:${shot.actTitle}:${phaseBucket}`;
        }
      } else if (titleSubtitle.titleMode === 'intro_cover_only') {
        if (midT <= effectiveHoldSec + fadeSec) {
          const phaseBucket =
            midT < 0.3
              ? 'in'
              : midT <= effectiveHoldSec
              ? 'hold'
              : `out_${Math.round(((midT - effectiveHoldSec) / fadeSec) * 3)}`;
          titleActiveKey = `ic:${project.title}:${phaseBucket}`;
        }
      } else if (titleSubtitle.titleMode === 'minimal_corner_bar') {
        titleActiveKey = `bar:${shot.actIndex}:${shot.actTitle}`;
      }
    }

    const subKey = activeCue?.text ? `sub:${activeCue.text}` : 'no-sub';
    const stateKey = `${titleActiveKey}||${subKey}`;

    let pngBase64: string | null;
    if (titleActiveKey === 'no-title' && subKey === 'no-sub') {
      pngBase64 = null;
    } else if (pngCache.has(stateKey)) {
      pngBase64 = pngCache.get(stateKey) ?? null;
    } else {
      ctx.clearRect(0, 0, w, h);
      if (activeInfo && titleActiveKey !== 'no-title') {
        drawTitleOverlay(
          ctx,
          w,
          h,
          midT,
          activeInfo.actElapsedSec,
          activeInfo.shot,
          project.title,
          titleSubtitle,
          guardrailTimedTitleSec
        );
      }
      if (activeCue?.text) {
        drawSubtitleLayer(ctx, w, h, midT, subtitles, titleSubtitle);
      }
      const dataUrl = offscreen.toDataURL('image/png');
      pngBase64 = dataUrl.replace(/^data:image\/png;base64,/i, '');
      pngCache.set(stateKey, pngBase64);
    }

    const prev = rawIntervals[rawIntervals.length - 1];
    if (prev && prev.pngBase64 === pngBase64) {
      prev.durationSec += dur;
    } else {
      rawIntervals.push({ durationSec: dur, pngBase64 });
    }
  }

  return rawIntervals.length > 0 ? rawIntervals : [{ durationSec: totalDur, pngBase64: null }];
}
