import type { DZoneRegion } from '../../shared/types';
import {
  BALL_PALETTE,
  BALL_RADIUS,
  BAULK_X,
  D_CENTER_Y,
  D_RADIUS,
  PLAY_AREA,
  POCKETS,
  TABLE_HEIGHT,
  TABLE_WIDTH,
} from '../physics/constants';
import type { AimGuideResult, SimBall } from '../physics/engine';

export interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface FloatingPopup {
  x: number;
  y: number;
  text: string;
  subText?: string;
  color: string;
  life: number;
  maxLife: number;
  isCrit?: boolean;
}

export interface TableRenderState {
  balls: SimBall[];
  aimAngle: number;
  showCueAndAim: boolean;
  cuePullbackPx: number;
  aimGuide: AimGuideResult | null;
  /** 开球模式时显示 D 区提示；showDZoneDebug 为 true 时额外画 3 分区色块 */
  isBreakMode: boolean;
  activeDZone?: DZoneRegion;
  showDZoneDebug: boolean;
  /** 塞尔比定格点标记（可选） */
  fixedStopMarker?: { x: number; y: number } | null;
  /** 塞尔比解球模式下显示红球直连被挡警示线 */
  showSnookerSightLine?: boolean;
  particles: SparkParticle[];
  popups: FloatingPopup[];
  shakeOffset: { x: number; y: number };
  timeSec: number;
  bannerOverlay?: { text: string; accent: string } | null;
}

/**
 * 渲染午夜 147 祖母绿雨夜斯诺克球桌（对齐 01_常规对抗.png & 02_超分残局.png）
 */
export function renderSnookerTable(
  ctx: CanvasRenderingContext2D,
  state: TableRenderState,
): void {
  ctx.save();
  ctx.clearRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);
  ctx.translate(state.shakeOffset.x, state.shakeOffset.y);

  // 1. 外部红木台框
  const frameGrad = ctx.createLinearGradient(0, 0, 0, TABLE_HEIGHT);
  frameGrad.addColorStop(0, '#4E2A14');
  frameGrad.addColorStop(0.5, '#3A1E0E');
  frameGrad.addColorStop(1, '#261207');
  ctx.fillStyle = frameGrad;
  roundRect(ctx, 16, 14, TABLE_WIDTH - 32, TABLE_HEIGHT - 28, 18);
  ctx.fill();

  // 边框金属细镶边
  ctx.strokeStyle = '#8B5A2B';
  ctx.lineWidth = 3;
  roundRect(ctx, 18, 16, TABLE_WIDTH - 36, TABLE_HEIGHT - 32, 16);
  ctx.stroke();

  // 四角黄铜护角高光
  ctx.strokeStyle = '#C89B4B';
  ctx.lineWidth = 2.5;
  roundRect(ctx, 56, 52, PLAY_AREA.width + 24, PLAY_AREA.height + 24, 10);
  ctx.stroke();

  // 2. 深绿库边内槽
  ctx.fillStyle = '#093428';
  ctx.fillRect(
    PLAY_AREA.left - 8,
    PLAY_AREA.top - 8,
    PLAY_AREA.width + 16,
    PLAY_AREA.height + 16,
  );

  // 3. 祖母绿台呢 + 三盏吊灯暖光渐变
  const feltGrad = ctx.createRadialGradient(
    TABLE_WIDTH * 0.5,
    TABLE_HEIGHT * 0.48,
    40,
    TABLE_WIDTH * 0.5,
    TABLE_HEIGHT * 0.5,
    540,
  );
  feltGrad.addColorStop(0, '#14624B');
  feltGrad.addColorStop(0.58, '#0F4C3A');
  feltGrad.addColorStop(1, '#0A3528');
  ctx.fillStyle = feltGrad;
  ctx.fillRect(PLAY_AREA.left, PLAY_AREA.top, PLAY_AREA.width, PLAY_AREA.height);

  // 库边微阴影（立体感）
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.lineWidth = 6;
  ctx.strokeRect(
    PLAY_AREA.left + 3,
    PLAY_AREA.top + 3,
    PLAY_AREA.width - 6,
    PLAY_AREA.height - 6,
  );

  // 4. 库边菱形铜钉点（参照模拟图）
  const diamondXs = [0.16, 0.33, 0.67, 0.84];
  ctx.fillStyle = '#E2B857';
  for (const frac of diamondXs) {
    const dx = PLAY_AREA.left + PLAY_AREA.width * frac;
    drawDiamond(ctx, dx, 36, 4);
    drawDiamond(ctx, dx, TABLE_HEIGHT - 36, 4);
  }
  drawDiamond(ctx, 38, TABLE_HEIGHT * 0.5, 4);
  drawDiamond(ctx, TABLE_WIDTH - 38, TABLE_HEIGHT * 0.5, 4);

  // 5. 开球线、D 区半圆与参考置球点
  ctx.save();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.32)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(BAULK_X, PLAY_AREA.top);
  ctx.lineTo(BAULK_X, PLAY_AREA.bottom);
  ctx.stroke();

  // D 区半圆（朝左侧）
  ctx.beginPath();
  ctx.arc(BAULK_X, D_CENTER_Y, D_RADIUS, Math.PI * 0.5, Math.PI * 1.5);
  ctx.stroke();

  // 若处于开球模式：高亮 D 区可放置区域（及 3 分区调试层）
  if (state.isBreakMode) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(BAULK_X, D_CENTER_Y, D_RADIUS, Math.PI * 0.5, Math.PI * 1.5);
    ctx.closePath();
    ctx.clip();

    if (state.showDZoneDebug) {
      const bandTop = D_CENTER_Y - D_RADIUS;
      const bandH = (D_RADIUS * 2) / 3;
      const bands: Array<{ region: DZoneRegion; y: number; color: string; tag: string }> = [
        { region: 'D_TOP', y: bandTop, color: 'rgba(52, 211, 153, 0.22)', tag: '上区' },
        { region: 'D_MID', y: bandTop + bandH, color: 'rgba(226, 184, 87, 0.24)', tag: '中区' },
        { region: 'D_BOT', y: bandTop + bandH * 2, color: 'rgba(56, 189, 248, 0.22)', tag: '下区' },
      ];
      for (const b of bands) {
        ctx.fillStyle =
          state.activeDZone === b.region ? b.color.replace('0.22', '0.42').replace('0.24', '0.45') : b.color;
        ctx.fillRect(BAULK_X - D_RADIUS, b.y, D_RADIUS, bandH);
        ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(b.tag, BAULK_X - D_RADIUS * 0.48, b.y + bandH * 0.58);
      }
    } else {
      ctx.fillStyle = 'rgba(226, 184, 87, 0.12)';
      ctx.fillRect(BAULK_X - D_RADIUS, D_CENTER_Y - D_RADIUS, D_RADIUS, D_RADIUS * 2);
    }
    ctx.restore();

    // 呼吸发光边框提示可拖动白球
    const pulse = 0.55 + Math.sin(state.timeSec * 4) * 0.25;
    ctx.strokeStyle = `rgba(226, 184, 87, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(BAULK_X, D_CENTER_Y, D_RADIUS, Math.PI * 0.5, Math.PI * 1.5);
    ctx.closePath();
    ctx.stroke();
  }

  // 中心点、粉球点、黑球点微小白点
  ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
  for (const nx of [0.5, 0.71, 0.91]) {
    ctx.beginPath();
    ctx.arc(PLAY_AREA.left + PLAY_AREA.width * nx, D_CENTER_Y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 6. 六个黄铜镶边袋口
  for (const p of POCKETS) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius + 3, 0, Math.PI * 2);
    ctx.fillStyle = '#B8893D';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius - 1, 0, Math.PI * 2);
    ctx.fillStyle = '#070B12';
    ctx.fill();
    ctx.restore();
  }

  // 7. 塞尔比固定落位提示圈（调试/视觉锚点）
  if (state.fixedStopMarker) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(226, 184, 87, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(state.fixedStopMarker.x, state.fixedStopMarker.y, BALL_RADIUS + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 8. 塞尔比解球模式下：画出红球被彩球直连遮挡的红虚线（对齐 02_超分残局.png）
  if (state.showSnookerSightLine) {
    const cue = state.balls.find((b) => b.color === 'cue' && !b.potted);
    const target = state.balls.find((b) => b.isTarget && !b.potted);
    if (cue && target) {
      ctx.save();
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = 'rgba(225, 29, 72, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cue.x, cue.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 9. 瞄准辅助线 + 幽灵球接触圈 + 目标球预测线 + 一库反弹金线
  if (state.showCueAndAim && state.aimGuide) {
    const g = state.aimGuide;
    ctx.save();

    // 主瞄准虚线
    ctx.setLineDash([8, 6]);
    ctx.strokeStyle = g.isBlockedByNonTarget
      ? 'rgba(225, 29, 72, 0.8)'
      : 'rgba(248, 250, 252, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(g.cueStart.x, g.cueStart.y);
    ctx.lineTo(g.firstImpact.x, g.firstImpact.y);
    ctx.stroke();

    // 幽灵白球接触圈
    ctx.setLineDash([]);
    ctx.strokeStyle = g.isBlockedByNonTarget
      ? 'rgba(225, 29, 72, 0.7)'
      : 'rgba(226, 184, 87, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(g.firstImpact.x, g.firstImpact.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.stroke();

    // 目标球预测去向线
    if (g.objectPathEnd) {
      const hitBall = state.balls.find((b) => b.id === g.hitBallId);
      if (hitBall) {
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = g.isBlockedByNonTarget
          ? 'rgba(225, 29, 72, 0.5)'
          : 'rgba(226, 184, 87, 0.92)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(hitBall.x, hitBall.y);
        ctx.lineTo(g.objectPathEnd.x, g.objectPathEnd.y);
        ctx.stroke();
      }
    }

    // 一库反弹黄金虚线（塞尔比解球专用！）
    if (g.cushionBounceEnd) {
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = '#E2B857';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(g.firstImpact.x, g.firstImpact.y);
      ctx.lineTo(g.cushionBounceEnd.x, g.cushionBounceEnd.y);
      ctx.stroke();

      // 库边反射金色菱形锚点
      ctx.setLineDash([]);
      ctx.fillStyle = '#E2B857';
      drawDiamond(ctx, g.firstImpact.x, g.firstImpact.y, 6);
    }

    ctx.restore();
  }

  // 10. 所有台球（阴影 + 径向渐变 + 高光 + 目标球脉冲光环）
  for (const b of state.balls) {
    if (b.potted) continue;
    const palette = BALL_PALETTE[b.color];

    // 目标球柔和提示光环（仅 2~4 球关卡高亮目标球）
    if (b.isTarget && !state.isBreakMode) {
      const ringAlpha = 0.35 + Math.sin(state.timeSec * 5) * 0.2;
      ctx.save();
      ctx.strokeStyle = `rgba(226, 184, 87, ${ringAlpha.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, BALL_RADIUS + 4.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 底部阴影
    ctx.beginPath();
    ctx.arc(b.x + 2.5, b.y + 3.5, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.fill();

    // 球体渐变
    const grad = ctx.createRadialGradient(
      b.x - BALL_RADIUS * 0.35,
      b.y - BALL_RADIUS * 0.35,
      BALL_RADIUS * 0.15,
      b.x,
      b.y,
      BALL_RADIUS,
    );
    grad.addColorStop(0, palette.light);
    grad.addColorStop(0.55, palette.main);
    grad.addColorStop(1, palette.dark);

    ctx.beginPath();
    ctx.arc(b.x, b.y, BALL_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // 像素感细深色描边
    ctx.strokeStyle = 'rgba(11, 19, 30, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 高光小点
    ctx.beginPath();
    ctx.arc(b.x - BALL_RADIUS * 0.35, b.y - BALL_RADIUS * 0.35, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    ctx.fill();
  }

  // 11. 球杆渲染（随瞄准角度旋转 + 蓄力后拉）
  const cueBall = state.balls.find((b) => b.color === 'cue' && !b.potted);
  if (state.showCueAndAim && cueBall) {
    drawCueStick(ctx, cueBall.x, cueBall.y, state.aimAngle, state.cuePullbackPx);
  }

  // 12. 碰撞火花粒子
  for (const pt of state.particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    ctx.restore();
  }

  // 13. 飘字提示（伤害/分支/犯规/解球结果）
  for (const pop of state.popups) {
    const progress = 1 - pop.life / pop.maxLife;
    const alpha = pop.life < 0.25 * pop.maxLife ? pop.life / (0.25 * pop.maxLife) : 1;
    const py = pop.y - progress * 34;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.textAlign = 'center';
    ctx.font = pop.isCrit ? '900 28px system-ui, sans-serif' : '800 21px system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0B131E';
    ctx.strokeText(pop.text, pop.x, py);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, py);

    if (pop.subText) {
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.strokeText(pop.subText, pop.x, py + 20);
      ctx.fillStyle = '#F8FAFC';
      ctx.fillText(pop.subText, pop.x, py + 20);
    }
    ctx.restore();
  }

  // 14. 过场状态横幅（如「塞尔比正在做斯诺克防守...」）
  if (state.bannerOverlay) {
    ctx.save();
    ctx.fillStyle = 'rgba(11, 19, 30, 0.78)';
    roundRect(ctx, TABLE_WIDTH * 0.5 - 220, 78, 440, 42, 8);
    ctx.fill();
    ctx.strokeStyle = state.bannerOverlay.accent;
    ctx.lineWidth = 1.6;
    roundRect(ctx, TABLE_WIDTH * 0.5 - 220, 78, 440, 42, 8);
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.bannerOverlay.text, TABLE_WIDTH * 0.5, 104);
    ctx.restore();
  }

  ctx.restore();
}

function drawCueStick(
  ctx: CanvasRenderingContext2D,
  cueX: number,
  cueY: number,
  angle: number,
  pullbackPx: number,
): void {
  ctx.save();
  ctx.translate(cueX, cueY);
  ctx.rotate(angle + Math.PI); // 杆身在瞄准反方向

  const startX = BALL_RADIUS + 10 + pullbackPx;
  const length = 260;

  // 球杆投影
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(startX, 4);
  ctx.lineTo(startX + length, 6);
  ctx.stroke();

  // 蓝巧粉皮头
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(startX, -2.5, 4, 5);

  // 黄铜先角
  ctx.fillStyle = '#E2B857';
  ctx.fillRect(startX + 4, -2.5, 7, 5);

  // 浅木前节
  const shaftGrad = ctx.createLinearGradient(startX + 11, 0, startX + 150, 0);
  shaftGrad.addColorStop(0, '#F3D7A5');
  shaftGrad.addColorStop(1, '#C9975B');
  ctx.fillStyle = shaftGrad;
  ctx.beginPath();
  ctx.moveTo(startX + 11, -2.6);
  ctx.lineTo(startX + 155, -4);
  ctx.lineTo(startX + 155, 4);
  ctx.lineTo(startX + 11, 2.6);
  ctx.closePath();
  ctx.fill();

  // 深色黑檀后把
  ctx.fillStyle = '#1F130D';
  ctx.beginPath();
  ctx.moveTo(startX + 155, -4);
  ctx.lineTo(startX + length, -5.8);
  ctx.lineTo(startX + length, 5.8);
  ctx.lineTo(startX + 155, 4);
  ctx.closePath();
  ctx.fill();

  // 尾端金环
  ctx.fillStyle = '#E2B857';
  ctx.fillRect(startX + length - 6, -5.6, 5, 11.2);

  ctx.restore();
}

function drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fill();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
