import {
  AspectRatioPreset,
  FlowProject,
  FlowShot,
  ShotAlignmentPlan,
  SubtitleCue,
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

/**
 * 绘制章节标题层（支持限时弹出防遮挡淡出、角落常驻条、仅片头封面、纯净无标题 4 种策略 + 5 套皮肤）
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
  let displayTitle = shot.actTitle || projectTitle;
  let slideOffsetY = 0;

  if (preset.titleMode === 'timed_popout') {
    if (actElapsedSec > effectiveHoldSec + fadeSec) return;
    if (actElapsedSec > 0.01 && actElapsedSec < 0.28) {
      const enterP = actElapsedSec / 0.28;
      opacity = enterP;
      slideOffsetY = (1 - enterP) * 14;
    } else if (actElapsedSec > effectiveHoldSec) {
      opacity = Math.max(0, 1 - (actElapsedSec - effectiveHoldSec) / fadeSec);
      slideOffsetY = -((actElapsedSec - effectiveHoldSec) / fadeSec) * 8;
    }
  } else if (preset.titleMode === 'intro_cover_only') {
    if (currentTimeSec > effectiveHoldSec + fadeSec) return;
    displayTitle = projectTitle || shot.actTitle;
    if (currentTimeSec > 0.01 && currentTimeSec < 0.3) {
      opacity = currentTimeSec / 0.3;
    } else if (currentTimeSec > effectiveHoldSec) {
      opacity = Math.max(0, 1 - (currentTimeSec - effectiveHoldSec) / fadeSec);
    }
  }

  if (opacity <= 0.01 || !displayTitle) return;

  ctx.save();
  ctx.globalAlpha = opacity;

  const shortSide = Math.min(w, h);
  const baseFontPx = Math.round(shortSide * 0.042 * (preset.titleScale || 1));

  if (preset.titleMode === 'minimal_corner_bar') {
    // 左上安全角极简栏目条（自动避开顶部安全边界，不遮挡中央核心画面）
    const padX = Math.round(w * 0.055);
    const safeTopPct = Math.max(13, preset.titleTopOffsetPercent);
    const padY = Math.round(h * (safeTopPct / 100)) + slideOffsetY;
    const fontPx = Math.max(16, Math.round(baseFontPx * 0.72));
    ctx.font = `600 ${fontPx}px "Plus Jakarta Sans", "Noto Sans SC", sans-serif`;
    const metrics = ctx.measureText(displayTitle);
    const boxW = metrics.width + fontPx * 1.5;
    const boxH = fontPx * 1.85;

    ctx.fillStyle = preset.titleSkin === 'clean_course_card'
      ? 'rgba(15, 23, 42, 0.76)'
      : 'rgba(10, 14, 22, 0.80)';
    ctx.beginPath();
    ctx.roundRect(padX, padY, boxW, boxH, 6);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(displayTitle, padX + fontPx * 0.75, padY + boxH / 2 + 1);
    ctx.restore();
    return;
  }

  // 居中偏上限时弹出标题渲染（横屏自动贴近顶部 10% 电影标题位，扩大中央画面视野）
  const effectiveTopPct = w > h ? Math.min(preset.titleTopOffsetPercent, 10.5) : preset.titleTopOffsetPercent;
  const centerY = Math.round(h * (effectiveTopPct / 100)) + slideOffsetY;
  const centerX = w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (preset.titleSkin === 'viral_contrast') {
    const fontPx = Math.round(baseFontPx * 1.08);
    ctx.font = `700 ${fontPx}px "Noto Sans SC", "Plus Jakarta Sans", sans-serif`;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#090D16';
    ctx.lineWidth = Math.max(5, fontPx * 0.18);
    ctx.strokeText(displayTitle, centerX, centerY);
    ctx.fillStyle = '#FACC15';
    ctx.fillText(displayTitle, centerX, centerY);
  } else if (preset.titleSkin === 'tech_cyan_glow') {
    ctx.font = `600 ${baseFontPx}px "Plus Jakarta Sans", "Noto Sans SC", sans-serif`;
    const tw = ctx.measureText(displayTitle).width;
    const bw = tw + baseFontPx * 1.8;
    const bh = baseFontPx * 1.9;
    ctx.fillStyle = 'rgba(8, 18, 32, 0.78)';
    ctx.fillRect(centerX - bw / 2, centerY - bh / 2, bw, bh);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(centerX - bw / 2, centerY - bh / 2, bw, bh);
    ctx.shadowColor = 'rgba(56, 189, 248, 0.55)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#E0F2FE';
    ctx.fillText(displayTitle, centerX, centerY + 1);
  } else if (preset.titleSkin === 'modern_white_shadow') {
    ctx.font = `600 ${baseFontPx}px "Plus Jakarta Sans", "Noto Sans SC", sans-serif`;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(displayTitle, centerX, centerY);
  } else {
    // doc_black_gold 纪录片黑金极简（默认推荐）
    ctx.font = `600 ${baseFontPx}px "Noto Sans SC", "Plus Jakarta Sans", sans-serif`;
    const tw = ctx.measureText(displayTitle).width;
    const bw = tw + baseFontPx * 2.0;
    const bh = baseFontPx * 2.0;

    ctx.fillStyle = 'rgba(10, 12, 18, 0.76)';
    ctx.beginPath();
    ctx.roundRect(centerX - bw / 2, centerY - bh / 2, bw, bh, 4);
    ctx.fill();

    // 上下克制暖金细丝线
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(centerX - bw * 0.35, centerY - bh / 2);
    ctx.lineTo(centerX + bw * 0.35, centerY - bh / 2);
    ctx.moveTo(centerX - bw * 0.35, centerY + bh / 2);
    ctx.lineTo(centerX + bw * 0.35, centerY + bh / 2);
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(displayTitle, centerX, centerY + 1);
  }

  ctx.restore();
}

/**
 * 绘制底部动态智能断句字幕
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
  // 基准字号按 1080 短边比例自适应当前画布像素尺寸
  const scaledFontPx = Math.max(
    14,
    Math.round((preset.subtitleFontSizePx / 1080) * shortSide)
  );
  // 16:9 横屏采用标准电影底部字幕边距 (~8.5%)，避免沿用 9:16 竖屏防底部文案遮挡的 18% 高悬位置
  const effectiveBottomPct =
    w > h && preset.subtitleBottomPercent >= 14
      ? 8.5
      : preset.subtitleBottomPercent;
  const subY = Math.round(h * (1 - effectiveBottomPct / 100));
  const subX = w / 2;

  ctx.font = `600 ${scaledFontPx}px "Noto Sans SC", "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 轻微渐变底衬保证亮背景画面同样具备高可读对比度
  const textWidth = ctx.measureText(activeCue.text).width;
  if (preset.subtitleBgOpacity > 0.01) {
    const padX = scaledFontPx * 0.65;
    const padY = scaledFontPx * 0.38;
    ctx.fillStyle = `rgba(8, 11, 18, ${preset.subtitleBgOpacity})`;
    ctx.beginPath();
    ctx.roundRect(
      subX - textWidth / 2 - padX,
      subY - scaledFontPx / 2 - padY,
      textWidth + padX * 2,
      scaledFontPx + padY * 2,
      6
    );
    ctx.fill();
  }

  if (preset.subtitleStrokeWidthPx > 0) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(6, 9, 15, 0.94)';
    ctx.lineWidth = Math.max(2, (preset.subtitleStrokeWidthPx / 1080) * shortSide * 1.8);
    ctx.strokeText(activeCue.text, subX, subY);
  }

  ctx.fillStyle = preset.subtitleTextColor || '#FFFFFF';
  ctx.fillText(activeCue.text, subX, subY);
  ctx.restore();
}

/**
 * 绘制平台 UI 遮挡安全区辅助框（仅预览辅助，导出成片时自动隐藏）
 */
function drawPlatformSafeZoneOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  aspectRatio: AspectRatioPreset
) {
  const { topPercent, bottomPercent, leftPercent, rightPercent, platformHint } = aspectRatio.safeZone;
  const topPx = Math.round((h * topPercent) / 100);
  const bottomPx = Math.round((h * bottomPercent) / 100);
  const leftPx = Math.round((w * leftPercent) / 100);
  const rightPx = Math.round((w * rightPercent) / 100);

  ctx.save();
  // 半透斜纹警示遮挡带
  ctx.fillStyle = 'rgba(245, 158, 11, 0.11)';
  // Top strip
  ctx.fillRect(0, 0, w, topPx);
  // Bottom strip (文案/进度条遮挡区)
  ctx.fillRect(0, h - bottomPx, w, bottomPx);
  // Right strip (竖屏点赞头像列遮挡区)
  if (rightPercent >= 10) {
    ctx.fillRect(w - rightPx, topPx, rightPx, h - topPx - bottomPx);
  }

  // 安全内框虚线
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
  ctx.lineWidth = Math.max(1.5, Math.min(w, h) * 0.002);
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(leftPx, topPx, w - leftPx - rightPx, h - topPx - bottomPx);
  ctx.setLineDash([]);

  // 右上安全线外侧微型辅助说明文字（避开左上常驻栏目条，且严格限制在安全区宽度内）
  const innerWidth = Math.max(80, w - leftPx - rightPx - 16);
  const labelPx = Math.max(11, Math.round(Math.min(w, h) * 0.020));
  ctx.font = `500 ${labelPx}px "Plus Jakarta Sans", "Noto Sans SC", sans-serif`;
  ctx.fillStyle = 'rgba(251, 191, 36, 0.92)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  const fullLabel = `安全参考区（导出自动隐藏）· ${platformHint}`;
  const shortLabel = `安全参考区（导出隐藏）· ${aspectRatio.ratioLabel}`;
  const chosenLabel = ctx.measureText(fullLabel).width <= innerWidth ? fullLabel : shortLabel;
  ctx.fillText(chosenLabel, w - rightPx - 6, Math.max(labelPx + 4, topPx - 5), innerWidth);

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
