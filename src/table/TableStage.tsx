import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  BallColor,
  DZoneRegion,
  PhysicsShotRequest,
  PhysicsShotResult,
  TableAnimCommand,
  TableStageProps,
} from '../shared/types';
import { soundManager } from '../audio/soundManager';
import {
  BALL_PALETTE,
  BALL_POINTS,
  BALL_RADIUS,
  BAULK_X,
  D_CENTER_Y,
  D_RADIUS,
  D_ZONE_LABELS,
  OFFICIAL_COLOR_SPOTS,
  PLAY_AREA,
  clampToDZone,
  getDZoneRegion,
  isPointNearDZone,
  normToWorld,
  worldToNorm,
} from './physics/constants';
import { SnookerPhysicsWorld } from './physics/engine';
import {
  type BankShotCheckResult,
  checkBankShotPrecondition,
  createRealCardShotDemo,
  findRealDirectShot,
} from './physics/cardShots';
import {
  type ScriptedBreakPlan,
  createBreakRackBalls,
  getScriptedBreakPlan,
  resolveBreakBranch,
} from './presets/breakBranches';
import {
  OPPONENT_OPENING_BREAK_PLAN,
  type OpponentBreakRunPlan,
  getOpponentBreakRunPlan,
  getPocketById,
} from './presets/opponentRun';
import { FIXED_SHOT_PRESETS, createBallsFromPreset } from './presets/shotPresets';
import { type CameraMode3D, SnookerTable3D } from './render3d/SnookerTable3D';

interface ExtendedTableStageProps extends TableStageProps {
  /** 调试用：显示 D 区 3 分区颜色覆盖层 */
  showDZoneDebug?: boolean;
  /** 强制重摆计数器 */
  resetNonce?: number;
  /** 实时回调当前台面的一库翻袋物理前置条件校验结果（供卡牌出牌校验/高亮） */
  onBankCheckChange?: (result: BankShotCheckResult) => void;
}

interface ActiveScriptAnim {
  cmd: TableAnimCommand;
  elapsedMs: number;
  durationMs: number;
  fromCue: { x: number; y: number };
  targetBallStart: { x: number; y: number };
  targetPocket: { x: number; y: number };
  midBounce?: { x: number; y: number };
  cueEnd: { x: number; y: number };
  impactFired: boolean;
  pocketFired: boolean;
}

interface CueGlideAnim {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  elapsedMs: number;
  durationMs: number;
  pendingResult: PhysicsShotResult;
}

interface CompiledBallTrack {
  ballId: string;
  delayMs: number;
  durationMs: number;
  points: Array<{ x: number; y: number; railHit?: boolean }>;
  cumLengths: number[];
  totalLength: number;
  firedRailIndices: Set<number>;
}

interface AutoBreakSimState {
  /** 玩家开球请求（若为对手开球演播则为空，改用 animCmd） */
  req?: PhysicsShotRequest;
  animCmd?: TableAnimCommand;
  plan: ScriptedBreakPlan;
  dZone: DZoneRegion;
  cueStart: { x: number; y: number };
  impactWorld: { x: number; y: number };
  tracks: CompiledBallTrack[];
  elapsedMs: number;
  totalDurationMs: number;
  impactFired: boolean;
}

type OpponentCuePhase = 'enter' | 'feather' | 'strike_roll' | 'pause';

interface OpponentRunState {
  cmd: TableAnimCommand;
  plan: OpponentBreakRunPlan;
  shotIndex: number;
  phase: OpponentCuePhase;
  phaseElapsedMs: number;
  cueStart: { x: number; y: number };
  /** 白球撞击目标球的精确幽灵球接触点（保证出杆角度自然合理！） */
  impactPoint: { x: number; y: number };
  targetStart: { x: number; y: number };
  cueEnd: { x: number; y: number };
  pocketWorld: { x: number; y: number };
  missBounceWorld?: { x: number; y: number };
  missFinalWorld?: { x: number; y: number };
  shotAngle: number;
  impactFired: boolean;
  resolvedFired: boolean;
  breakTotal: number;
}

/** 计算白球击打目标球进目标袋口的真实幽灵球接触点 */
function computeGhostImpact(
  target: { x: number; y: number },
  pocket: { x: number; y: number },
): { x: number; y: number } {
  const dx = pocket.x - target.x;
  const dy = pocket.y - target.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x: target.x - (dx / len) * (BALL_RADIUS * 2),
    y: target.y - (dy / len) * (BALL_RADIUS * 2),
  };
}

/** 职业斯诺克运杆（Feathering）曲线：2 次优雅前后试杆 → 蓄力后拉微停 → 准备出杆 */
function computeFeatherPullback(u: number): number {
  if (u < 0.30) {
    // 第一次试杆前推后拉
    return 0.14 + Math.sin((u / 0.30) * Math.PI) * 0.36;
  }
  if (u < 0.62) {
    // 第二次试杆节奏更稳
    return 0.12 + Math.sin(((u - 0.30) / 0.32) * Math.PI) * 0.42;
  }
  if (u < 0.88) {
    // 最后一杆蓄力长拉
    const t = (u - 0.62) / 0.26;
    return 0.12 + (1 - Math.pow(1 - t, 2)) * 0.64;
  }
  // 顶点极短蓄力停顿（职业选手出杆前的标志停顿）
  return 0.76;
}

const OPP_ENTER_MS = 340;   // 收杆后再出杆的架杆滑入时长
const OPP_FEATHER_MS = 960; // 完整运杆展示时长
const OPP_PAUSE_MS = 650;   // 进球/停球后的清晰停顿时长

const CAMERA_MODE_LABELS: Record<CameraMode3D, string> = {
  cue_3d: '3D 跟杆瞄准',
  broadcast_3d: '3D 斜俯视',
  top_3d: '3D 战术顶视',
};

/**
 * 午夜 147 — 成员 B 核心 3D-POOL 球桌舞台组件（严格遵守 TableStageProps 契约）
 *
 * 底层采用确定性 2D 子步进物理引擎，顶层采用开源 Three.js WebGL 实时 3D 渲染：
 * - 真实 PBR 台呢/红木/黄铜/绿罩台球吊灯 + 实时软阴影 + 6点花纹白球四元数滚动 + 真实落袋下坠
 * - 支持 3D 跟杆低视角 / 3D 经典斜俯视 / 3D 顶视一键切换（快捷键 V）
 * - 完整支持 v0.7 全部 5 大模式：先手 D 区 6 分支、后手仅瞄准 2 分支、3 关递增斩杀、塞尔比防守与解球、卡牌演出
 */
export function TableStage({
  phase,
  redsLeft,
  tableTagLabels = [],
  lastAnim,
  pendingShot,
  overlayCards,
  onPickOverlayCard,
  onOpponentScoreTick,
  onAnimComplete,
  onShotComplete,
  showDZoneDebug = false,
  resetNonce = 0,
  onBankCheckChange,
}: ExtendedTableStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const scene3dRef = useRef<SnookerTable3D | null>(null);
  const worldRef = useRef(new SnookerPhysicsWorld());

  const [cameraMode, setCameraMode] = useState<CameraMode3D>('broadcast_3d');
  const [powerPercent, setPowerPercent] = useState(55);
  const [dZone, setDZone] = useState<DZoneRegion>('D_BOT');
  const [shotLocked, setShotLocked] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string>('');
  const [cornerNotice, setCornerNotice] = useState<{ id: number; text: string } | null>(null);
  const [overlayBanner, setOverlayBanner] = useState<{ text: string; accent: string } | null>(null);

  const aimAngleRef = useRef(0);
  const cameraModeRef = useRef<CameraMode3D>('broadcast_3d');
  const draggingCueRef = useRef(false);
  const orbitDraggingRef = useRef(false);
  const lastPointerXRef = useRef(0);
  const shakeRef = useRef(0);
  const activeScriptRef = useRef<ActiveScriptAnim | null>(null);
  const pendingCardAnimRef = useRef<{ cmd: TableAnimCommand } | null>(null);
  const cueGlideRef = useRef<CueGlideAnim | null>(null);
  const autoBreakSimRef = useRef<AutoBreakSimState | null>(null);
  const opponentRunRef = useRef<OpponentRunState | null>(null);
  const [isOpponentRunning, setIsOpponentRunning] = useState(false);
  const handledAnimIdRef = useRef<string | null>(null);
  const activeRequestRef = useRef<PhysicsShotRequest | null>(null);
  const strikeMetaRef = useRef<{
    dZone: DZoneRegion;
    powerPercent: number;
    tipX: number;
    tipY: number;
  }>({ dZone: 'D_MID', powerPercent: 55, tipX: 0, tipY: 0 });

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    void soundManager.init();
  }, []);

  const showCornerNotice = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setCornerNotice({ id, text });
    window.setTimeout(() => {
      setCornerNotice((curr) => (curr?.id === id ? null : curr));
    }, 2600);
  }, []);

  const refreshBankCheck = useCallback(() => {
    if (!onBankCheckChange) return;
    onBankCheckChange(checkBankShotPrecondition(worldRef.current.balls, 'red'));
  }, [onBankCheckChange]);

  const isPhysicsInteractive = Boolean(
    pendingShot &&
      !(overlayCards && overlayCards.length > 0) &&
      (phase === 'OPENING_BREAK' ||
        phase === 'OPENING_SECOND_SHOT' ||
        phase === 'PLAYER_OPPORTUNITY_SHOT' ||
        phase === 'FINISHER_SHOT' ||
        phase === 'SELBY_ESCAPE_SHOT'),
  );

  const isBreakMode = Boolean(pendingShot?.mode === 'break_free' && isPhysicsInteractive);
  const lockPowerAndSpin = Boolean(pendingShot?.lockPowerAndSpin);

  // 初始化 Three.js 3D 球桌实例与自适应 ResizeObserver
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const table3d = new SnookerTable3D(el);
    scene3dRef.current = table3d;

    const observer = new ResizeObserver(() => {
      table3d.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      table3d.dispose();
      scene3dRef.current = null;
    };
  }, []);

  // 加载物理请求对应的固定球型或 D 区开球
  useEffect(() => {
    if (!pendingShot) {
      activeRequestRef.current = null;
      return;
    }

    activeRequestRef.current = pendingShot;
    activeScriptRef.current = null;
    pendingCardAnimRef.current = null;
    cueGlideRef.current = null;
    autoBreakSimRef.current = null;
    opponentRunRef.current = null;
    setIsOpponentRunning(false);
    setOverlayBanner(null);
    setCornerNotice(null);
    setShotLocked(false);

    if (pendingShot.mode === 'break_free') {
      const rack = createBreakRackBalls();
      worldRef.current.loadBalls(rack, 1.05);
      const cue = worldRef.current.getCueBall();
      if (cue) {
        const initZone = getDZoneRegion(cue.y);
        setDZone(initZone);
        const plan = getScriptedBreakPlan(initZone);
        const imp = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
        aimAngleRef.current = Math.atan2(imp.y - cue.y, imp.x - cue.x);
      }
      setPowerPercent(72);
      setCameraMode('broadcast_3d');
      setStatusBanner('开球：仅需将白球放在 D上区 或 D下区，按空格即可自动开球');
      refreshBankCheck();
      return;
    }

    // 承接当前真实台面（绝不重置球型！）：对手失误或对手开球后留给玩家的上手机会
    if (pendingShot.mode === 'player_opportunity') {
      worldRef.current.pocketAssist = 1.25;
      for (const b of worldRef.current.balls) {
        b.isTarget = b.color === 'red' && !b.potted;
      }
      const cue = worldRef.current.getCueBall();
      const reds = worldRef.current.balls.filter((b) => b.color === 'red' && !b.potted);
      if (cue && reds.length > 0) {
        // 自动朝向距离白球最近的一颗可进攻红球，方便玩家微调
        let nearest = reds[0];
        let bestDist = Infinity;
        for (const r of reds) {
          const d = Math.hypot(r.x - cue.x, r.y - cue.y);
          if (d < bestDist) {
            bestDist = d;
            nearest = r;
          }
        }
        aimAngleRef.current = Math.atan2(nearest.y - cue.y, nearest.x - cue.x);
      }
      setPowerPercent(54);
      setCameraMode('cue_3d');
      setStatusBanner(pendingShot.hintText || '轮到你上手击球：打进红球即弹出三张半透明卡牌');
      refreshBankCheck();
      return;
    }

    if (pendingShot.presetId) {
      const preset = FIXED_SHOT_PRESETS[pendingShot.presetId];
      if (preset) {
        const balls = createBallsFromPreset(preset);
        worldRef.current.loadBalls(balls, preset.pocketAssist);

        const cue = worldRef.current.getCueBall();
        const target = worldRef.current.balls.find((b) => b.isTarget);
        if (cue && target) {
          if (preset.showCushionBounce) {
            const mirrorY = PLAY_AREA.top + BALL_RADIUS - (target.y - (PLAY_AREA.top + BALL_RADIUS));
            aimAngleRef.current = Math.atan2(mirrorY - cue.y, target.x - cue.x);
          } else {
            aimAngleRef.current = Math.atan2(target.y - cue.y, target.x - cue.x);
          }
        }

        // 解球默认斜俯视方便看全库反弹线；斩杀/后手首杆默认 3D-POOL 低视角跟杆瞄准！
        setCameraMode(preset.showCushionBounce ? 'broadcast_3d' : 'cue_3d');

        if (pendingShot.lockPowerAndSpin) {
          setPowerPercent(preset.lockedPowerPercent ?? 58);
          setStatusBanner('后手首杆（仅瞄准）：力度已锁定 · 按住拖动旋转瞄准，空格或点「出杆」击球');
        } else {
          setPowerPercent(preset.mode === 'selby_escape' ? 56 : 52);
          setStatusBanner(pendingShot.hintText || preset.hintText);
        }
        refreshBankCheck();
      }
    }
  }, [pendingShot, refreshBankCheck, resetNonce]);

  // 无物理请求且台面为空时初始化静态卡牌展示桌（已有台面球型时保持连续一致，不重置！）
  useEffect(() => {
    if (
      pendingShot ||
      activeScriptRef.current ||
      pendingCardAnimRef.current ||
      worldRef.current.balls.length > 0
    ) {
      return;
    }
    const specs: Array<{ id: string; color: BallColor | 'cue'; x: number; y: number }> = [
      { id: 'cue', color: 'cue', ...normToWorld(0.32, 0.52) },
      { id: 'green', color: 'green', ...normToWorld(OFFICIAL_COLOR_SPOTS.green.x, OFFICIAL_COLOR_SPOTS.green.y) },
      { id: 'brown', color: 'brown', ...normToWorld(OFFICIAL_COLOR_SPOTS.brown.x, OFFICIAL_COLOR_SPOTS.brown.y) },
      { id: 'yellow', color: 'yellow', ...normToWorld(OFFICIAL_COLOR_SPOTS.yellow.x, OFFICIAL_COLOR_SPOTS.yellow.y) },
      { id: 'blue', color: 'blue', ...normToWorld(OFFICIAL_COLOR_SPOTS.blue.x, OFFICIAL_COLOR_SPOTS.blue.y) },
      { id: 'pink', color: 'pink', ...normToWorld(OFFICIAL_COLOR_SPOTS.pink.x, OFFICIAL_COLOR_SPOTS.pink.y) },
      { id: 'black', color: 'black', ...normToWorld(OFFICIAL_COLOR_SPOTS.black.x, OFFICIAL_COLOR_SPOTS.black.y) },
    ];
    const displayReds = Math.max(1, Math.min(6, redsLeft));
    for (let i = 0; i < displayReds; i++) {
      specs.push({
        id: `idle_red_${i}`,
        color: 'red',
        ...normToWorld(0.62 + (i % 3) * 0.06, 0.36 + Math.floor(i / 3) * 0.24),
      });
    }
    worldRef.current.loadBalls(specs, 1.1);
    refreshBankCheck();
  }, [pendingShot, redsLeft, refreshBankCheck]);

  // 接收卡牌演出与塞尔比防守动画指令（所有碰撞击球一律使用真实刚体物理引擎！）
  useEffect(() => {
    if (!lastAnim || handledAnimIdRef.current === lastAnim.id) return;
    handledAnimIdRef.current = lastAnim.id;

    const durationMs =
      lastAnim.durationMs ?? (lastAnim.animType === 'selby_snooker_defense' ? 1300 : 680);

    if (lastAnim.animType === 'selby_snooker_defense') {
      const targetPreset = FIXED_SHOT_PRESETS[lastAnim.targetEscapePresetId ?? 'selby_escape_1'];
      const balls = createBallsFromPreset(targetPreset);
      // 从白球当前真实停位出发，保持台面 6 彩球 + 同颗红球 100% 一致，不凭空增减任何球！
      const currCue = worldRef.current.getCueBall();
      const startCue =
        currCue && !currCue.potted
          ? { x: currCue.x, y: currCue.y }
          : normToWorld(0.42, 0.34);
      const destCue = normToWorld(targetPreset.cueBallNorm.x, targetPreset.cueBallNorm.y);
      const animBalls = balls.map((b) =>
        b.color === 'cue' ? { ...b, x: startCue.x, y: startCue.y } : b,
      );
      worldRef.current.loadBalls(animBalls, 1.0);
      setCameraMode('broadcast_3d');
      setOverlayBanner({ text: '马克·塞尔比 · 正在做一杆斯诺克防守...', accent: '#E11D48' });

      activeScriptRef.current = {
        cmd: lastAnim,
        elapsedMs: 0,
        durationMs,
        fromCue: startCue,
        targetBallStart: destCue,
        targetPocket: destCue,
        cueEnd: destCue,
        impactFired: false,
        pocketFired: false,
      };
      soundManager.playSfx('cue.strike.medium', 0.65);
      return;
    }

    if (lastAnim.animType === 'chalk_buff') {
      const cue = worldRef.current.getCueBall();
      if (cue) scene3dRef.current?.spawnSparks(cue.x, cue.y, '#38BDF8', 18);
      showCornerNotice(lastAnim.popupText ?? '巧粉增益');
      const doneId = lastAnim.id;
      window.setTimeout(() => onAnimComplete(doneId), 450);
      return;
    }

    // 对手先手开球：满编 15 红开球，直接留出机会红球给玩家上手！
    if (lastAnim.animType === 'opponent_break') {
      const rack = createBreakRackBalls();
      worldRef.current.loadBalls(rack, 1.08);
      const cue = worldRef.current.getCueBall();
      const plan = OPPONENT_OPENING_BREAK_PLAN;
      const impactWorld = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
      const cueStart = cue ? { x: cue.x, y: cue.y } : normToWorld(0.16, 0.56);

      const tracks: CompiledBallTrack[] = [];
      let maxTrackEnd = 0;
      for (const tr of plan.trajectories) {
        const b = worldRef.current.balls.find((item) => item.id === tr.ballId);
        if (!b) continue;
        const startPt = tr.ballId === 'cue' ? { ...impactWorld } : { x: b.x, y: b.y };
        const pts: Array<{ x: number; y: number; railHit?: boolean }> = [startPt];
        if (tr.waypoints) {
          for (const wp of tr.waypoints) {
            const w = normToWorld(wp.x, wp.y);
            pts.push({ x: w.x, y: w.y, railHit: wp.railHit });
          }
        }
        const endW = normToWorld(tr.end.x, tr.end.y);
        pts.push({ x: endW.x, y: endW.y });
        const cumLengths: number[] = [0];
        let total = 0;
        for (let i = 1; i < pts.length; i++) {
          total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
          cumLengths.push(total);
        }
        tracks.push({
          ballId: tr.ballId,
          delayMs: tr.delayMs,
          durationMs: tr.durationMs,
          points: pts,
          cumLengths,
          totalLength: total,
          firedRailIndices: new Set<number>(),
        });
        maxTrackEnd = Math.max(maxTrackEnd, tr.delayMs + tr.durationMs);
      }

      setCameraMode('broadcast_3d');
      setOverlayBanner({ text: '对手开球', accent: '#E2B857' });
      aimAngleRef.current = Math.atan2(impactWorld.y - cueStart.y, impactWorld.x - cueStart.x);
      scene3dRef.current?.triggerStrikeImpulse();
      soundManager.playSfx('cue.strike.medium', 0.85);
      autoBreakSimRef.current = {
        animCmd: lastAnim,
        plan,
        dZone: 'D_BOT',
        cueStart,
        impactWorld,
        tracks,
        elapsedMs: 0,
        totalDurationMs: plan.approachMs + maxTrackEnd + 80,
        impactFired: false,
      };
      return;
    }

    // 玩家开球无进球后：对手在当前台面连续打进 7 组「红 → 彩」，第 8 红失误留给玩家上手机会！
    if (lastAnim.animType === 'opponent_break_run') {
      const zone = lastAnim.breakZone ?? dZone;
      const plan = getOpponentBreakRunPlan(zone);
      // 若当前台面尚无 15 红（例如调试台直接单点此按钮），自动补齐对应开球后的 15 红球型
      if (worldRef.current.balls.filter((b) => b.color === 'red' && !b.potted).length < 10) {
        const breakPlan = getScriptedBreakPlan(zone);
        const rack = createBreakRackBalls();
        worldRef.current.loadBalls(rack, 1.05);
        for (const tr of breakPlan.trajectories) {
          const b = worldRef.current.balls.find((item) => item.id === tr.ballId);
          if (b) {
            const endW = normToWorld(tr.end.x, tr.end.y);
            b.x = endW.x;
            b.y = endW.y;
          }
        }
      }

      const firstShot = plan.shots[0];
      const cue = worldRef.current.getCueBall();
      const firstTarget = worldRef.current.balls.find((b) => b.id === firstShot.ballId);
      const pocket = getPocketById(firstShot.pocketId);
      const cueStart = cue ? { x: cue.x, y: cue.y } : normToWorld(0.785, 0.775);
      const targetStart = firstTarget ? { x: firstTarget.x, y: firstTarget.y } : normToWorld(0.85, 0.65);
      const pocketWorld = { x: pocket.x, y: pocket.y };
      const impactPoint = computeGhostImpact(targetStart, pocketWorld);
      const shotAngle = Math.atan2(impactPoint.y - cueStart.y, impactPoint.x - cueStart.x);

      setCameraMode('broadcast_3d');
      setIsOpponentRunning(true);
      setOverlayBanner({ text: '对手连续围球得分中', accent: '#E2B857' });
      opponentRunRef.current = {
        cmd: lastAnim,
        plan,
        shotIndex: 0,
        phase: 'enter',
        phaseElapsedMs: 0,
        cueStart,
        impactPoint,
        targetStart,
        cueEnd: normToWorld(firstShot.cueEndNorm.x, firstShot.cueEndNorm.y),
        pocketWorld,
        missBounceWorld: firstShot.missBounceNorm
          ? normToWorld(firstShot.missBounceNorm.x, firstShot.missBounceNorm.y)
          : undefined,
        missFinalWorld: firstShot.missFinalNorm
          ? normToWorld(firstShot.missFinalNorm.x, firstShot.missFinalNorm.y)
          : undefined,
        shotAngle,
        impactFired: false,
        resolvedFired: false,
        breakTotal: 0,
      };
      return;
    }

    const ballColor: BallColor = lastAnim.ballColor ?? 'red';
    setCameraMode('broadcast_3d');
    if (lastAnim.animType === 'forced_defeat_combo') {
      setOverlayBanner({ text: '三次机会耗尽 · 对手发动必杀清台反扑！', accent: '#E11D48' });
    } else {
      setOverlayBanner(null);
    }

    // 核心：一库翻袋卡牌 —— 严格执行真实物理碰撞前置条件校验与真实刚体弹性碰撞！
    if (lastAnim.animType === 'pot_bank') {
      const isExplicitDemo = lastAnim.subText === 'demo_setup';
      if (isExplicitDemo) {
        const demo = createRealCardShotDemo('pot_bank', ballColor);
        if (demo) {
          worldRef.current.loadBalls(demo.balls, 1.08);
          const verify = checkBankShotPrecondition(worldRef.current.balls, ballColor);
          const cue = worldRef.current.getCueBall();
          aimAngleRef.current = demo.strikeAngle;
          pendingCardAnimRef.current = { cmd: lastAnim };
          scene3dRef.current?.triggerStrikeImpulse();
          soundManager.playSfx('cue.strike.medium', demo.powerPercent / 100);
          if (cue) scene3dRef.current?.spawnSparks(cue.x, cue.y, '#F8FAFC', 8);
          worldRef.current.strike(demo.strikeAngle, demo.powerPercent, demo.tipX, demo.tipY);
          showCornerNotice(
            verify.solution ? `一库翻袋 · ${verify.solution.summary}` : '一库翻袋',
          );
          return;
        }
      }

      // 优先在当前真实台面上校验一库翻袋物理前置条件（切角≤52° + 无遮挡 + 真实碰撞反弹进袋）
      const check = checkBankShotPrecondition(worldRef.current.balls, ballColor);
      if (!check.playable || !check.solution) {
        showCornerNotice('当前球型不满足一库翻袋物理条件');
        onAnimComplete(lastAnim.id);
        return;
      }

      const sol = check.solution;
      const cue = worldRef.current.getCueBall();
      worldRef.current.pocketAssist = 1.08;
      for (const b of worldRef.current.balls) {
        b.isTarget = b.id === sol.targetBallId;
      }
      aimAngleRef.current = sol.strikeAngle;
      pendingCardAnimRef.current = { cmd: lastAnim };
      scene3dRef.current?.triggerStrikeImpulse();
      soundManager.playSfx('cue.strike.medium', sol.powerPercent / 100);
      if (cue) scene3dRef.current?.spawnSparks(cue.x, cue.y, '#F8FAFC', 8);
      worldRef.current.strike(sol.strikeAngle, sol.powerPercent, 0, 0);
      showCornerNotice(`一库翻袋 · ${sol.summary}`);
      return;
    }

    // 其余卡牌击球同样全部走真实物理引擎（杜绝反物理直线补间）
    if (lastAnim.animType === 'pot_direct' || lastAnim.animType === 'pot_long') {
      const liveDirect = findRealDirectShot(
        worldRef.current.balls,
        ballColor,
        lastAnim.animType === 'pot_long' ? 80 : 60,
      );
      if (liveDirect) {
        const cue = worldRef.current.getCueBall();
        worldRef.current.pocketAssist = 1.15;
        for (const b of worldRef.current.balls) {
          b.isTarget = b.id === liveDirect.targetBallId;
        }
        aimAngleRef.current = liveDirect.strikeAngle;
        pendingCardAnimRef.current = { cmd: lastAnim };
        scene3dRef.current?.triggerStrikeImpulse();
        soundManager.playSfx('cue.strike.medium', liveDirect.powerPercent / 100);
        if (cue) scene3dRef.current?.spawnSparks(cue.x, cue.y, '#F8FAFC', 8);
        worldRef.current.strike(liveDirect.strikeAngle, liveDirect.powerPercent, 0, 0);
        return;
      }
    }

    const demo = createRealCardShotDemo(lastAnim.animType, ballColor);
    if (demo) {
      worldRef.current.loadBalls(demo.balls, 1.15);
      const cue = worldRef.current.getCueBall();
      aimAngleRef.current = demo.strikeAngle;
      pendingCardAnimRef.current = { cmd: lastAnim };
      scene3dRef.current?.triggerStrikeImpulse();
      soundManager.playSfx('cue.strike.medium', demo.powerPercent / 100);
      if (cue) scene3dRef.current?.spawnSparks(cue.x, cue.y, '#F8FAFC', 8);
      worldRef.current.strike(demo.strikeAngle, demo.powerPercent, demo.tipX, demo.tipY);
      return;
    }

    onAnimComplete(lastAnim.id);
  }, [lastAnim, onAnimComplete, showCornerNotice]);

  // 快捷将白球放入 D上区 或 D下区（无需手动瞄准）
  const placeCueInZone = useCallback((zone: 'D_TOP' | 'D_BOT') => {
    if (!isBreakMode || shotLocked) return;
    const cue = worldRef.current.getCueBall();
    if (!cue) return;
    const targetX = BAULK_X - D_RADIUS * 0.42;
    const targetY = zone === 'D_TOP' ? D_CENTER_Y - D_RADIUS * 0.45 : D_CENTER_Y + D_RADIUS * 0.45;
    const clamped = clampToDZone(targetX, targetY);
    cue.x = clamped.x;
    cue.y = clamped.y;
    setDZone(zone);
    const plan = getScriptedBreakPlan(zone);
    const imp = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
    aimAngleRef.current = Math.atan2(imp.y - cue.y, imp.x - cue.x);
  }, [isBreakMode, shotLocked]);

  // 真实物理出杆（开球模式按空格自动按预设轨迹开球，无需选方向/击球点）
  const fireShot = useCallback(() => {
    const req = activeRequestRef.current;
    if (
      !req ||
      shotLocked ||
      worldRef.current.isSimulating ||
      cueGlideRef.current ||
      autoBreakSimRef.current
    ) {
      return;
    }

    const cue = worldRef.current.getCueBall();
    if (!cue || cue.potted) return;

    // 1. 开球模式：仅由 D上区 / D下区 决定，自动模拟所有球运动轨迹直到形成目标球型
    if (req.mode === 'break_free') {
      const usedDZone = getDZoneRegion(cue.y);
      const plan = getScriptedBreakPlan(usedDZone);
      const impactWorld = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
      aimAngleRef.current = Math.atan2(impactWorld.y - cue.y, impactWorld.x - cue.x);

      const tracks: CompiledBallTrack[] = [];
      let maxTrackEnd = 0;

      for (const tr of plan.trajectories) {
        const b = worldRef.current.balls.find((item) => item.id === tr.ballId);
        if (!b) continue;
        const startPt =
          tr.ballId === 'cue'
            ? { x: impactWorld.x, y: impactWorld.y }
            : { x: b.x, y: b.y };

        const pts: Array<{ x: number; y: number; railHit?: boolean }> = [startPt];
        if (tr.waypoints) {
          for (const wp of tr.waypoints) {
            const w = normToWorld(wp.x, wp.y);
            pts.push({ x: w.x, y: w.y, railHit: wp.railHit });
          }
        }
        const endW = normToWorld(tr.end.x, tr.end.y);
        pts.push({ x: endW.x, y: endW.y });

        const cumLengths: number[] = [0];
        let total = 0;
        for (let i = 1; i < pts.length; i++) {
          total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
          cumLengths.push(total);
        }

        tracks.push({
          ballId: tr.ballId,
          delayMs: tr.delayMs,
          durationMs: tr.durationMs,
          points: pts,
          cumLengths,
          totalLength: total,
          firedRailIndices: new Set<number>(),
        });
        maxTrackEnd = Math.max(maxTrackEnd, tr.delayMs + tr.durationMs);
      }

      setShotLocked(true);
      scene3dRef.current?.triggerStrikeImpulse();
      soundManager.playSfx('cue.strike.medium', 0.85);
      scene3dRef.current?.spawnSparks(cue.x, cue.y, '#F8FAFC', 8);

      autoBreakSimRef.current = {
        req,
        plan,
        dZone: usedDZone,
        cueStart: { x: cue.x, y: cue.y },
        impactWorld,
        tracks,
        elapsedMs: 0,
        totalDurationMs: plan.approachMs + maxTrackEnd + 80,
        impactFired: false,
      };
      return;
    }

    // 2. 其余模式（后手首杆 / 收官杆 / 塞尔比解球）：真实物理引擎出杆
    const usedPower = req.lockPowerAndSpin
      ? (req.presetId ? FIXED_SHOT_PRESETS[req.presetId]?.lockedPowerPercent ?? 58 : 58)
      : powerPercent;
    const usedDZone = getDZoneRegion(cue.y);

    strikeMetaRef.current = {
      dZone: usedDZone,
      powerPercent: usedPower,
      tipX: 0,
      tipY: 0,
    };

    setShotLocked(true);
    scene3dRef.current?.triggerStrikeImpulse();
    soundManager.playSfx('cue.strike.medium', usedPower / 100);
    if (usedPower >= 70) shakeRef.current = 1.0;
    scene3dRef.current?.spawnSparks(cue.x, cue.y, '#F8FAFC', 8);

    worldRef.current.strike(aimAngleRef.current, usedPower, 0, 0);
  }, [powerPercent, shotLocked]);

  // 快进跳过对手 7 组红彩围球演播（按空格或点击右下角跳过）：精确结算剩余得分与 8 红台面
  const skipOpponentRun = useCallback(() => {
    const run = opponentRunRef.current;
    if (!run) return;
    const world = worldRef.current;

    for (let idx = run.shotIndex; idx < run.plan.shots.length; idx++) {
      const shot = run.plan.shots[idx];
      const alreadyCounted = idx === run.shotIndex && run.resolvedFired;
      const target = world.balls.find((b) => b.id === shot.ballId);
      if (shot.willPot) {
        if (!alreadyCounted) {
          const pts = BALL_POINTS[shot.ballColor];
          run.breakTotal += pts;
          onOpponentScoreTick?.(pts, shot.ballColor, run.breakTotal);
        }
        if (target) {
          if (shot.ballColor === 'red') {
            target.potted = true;
          } else {
            const spot = normToWorld(
              OFFICIAL_COLOR_SPOTS[shot.ballColor].x,
              OFFICIAL_COLOR_SPOTS[shot.ballColor].y,
            );
            target.potted = false;
            target.x = spot.x;
            target.y = spot.y;
          }
        }
      } else if (target && shot.missFinalNorm) {
        const fin = normToWorld(shot.missFinalNorm.x, shot.missFinalNorm.y);
        target.potted = false;
        target.x = fin.x;
        target.y = fin.y;
      }
      if (idx === run.plan.shots.length - 1) {
        const cue = world.getCueBall();
        if (cue) {
          const cueEnd = normToWorld(shot.cueEndNorm.x, shot.cueEndNorm.y);
          cue.potted = false;
          cue.x = cueEnd.x;
          cue.y = cueEnd.y;
        }
      }
    }

    world.respotPottedColors();
    const doneId = run.cmd.id;
    opponentRunRef.current = null;
    setIsOpponentRunning(false);
    setOverlayBanner(null);
    showCornerNotice('正常击球，球权转换');
    refreshBankCheck();
    onAnimComplete(doneId);
  }, [onAnimComplete, onOpponentScoreTick, refreshBankCheck, showCornerNotice]);

  // 键盘快捷键（空格出杆或跳过对手演播、V 切换 3D 机位、←/→ 微调准星、↑/↓ 调力度）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyV') {
        setCameraMode((m) =>
          m === 'cue_3d' ? 'broadcast_3d' : m === 'broadcast_3d' ? 'top_3d' : 'cue_3d',
        );
        return;
      }
      if (e.code === 'Space' && opponentRunRef.current) {
        e.preventDefault();
        skipOpponentRun();
        return;
      }
      if (!isPhysicsInteractive || shotLocked) return;
      if (e.code === 'Space') {
        e.preventDefault();
        fireShot();
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        aimAngleRef.current -= e.shiftKey ? 0.004 : 0.018;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        aimAngleRef.current += e.shiftKey ? 0.004 : 0.018;
      } else if (!lockPowerAndSpin && e.code === 'ArrowUp') {
        e.preventDefault();
        setPowerPercent((p) => Math.min(100, p + 5));
      } else if (!lockPowerAndSpin && e.code === 'ArrowDown') {
        e.preventDefault();
        setPowerPercent((p) => Math.max(15, p - 5));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fireShot, isPhysicsInteractive, lockPowerAndSpin, shotLocked, skipOpponentRun]);

  // 主 60fps 物理 + 3D 渲染循环
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(40, now - lastTs);
      lastTs = now;
      const dtSec = dtMs / 1000;
      const world = worldRef.current;

      // A0. 自动开球全轨迹模拟（D上区 / D下区 → 丝滑形成指定目标球型）
      if (autoBreakSimRef.current) {
        const sim = autoBreakSimRef.current;
        sim.elapsedMs += dtMs;
        const cue = world.getCueBall();

        if (sim.elapsedMs <= sim.plan.approachMs) {
          // 阶段 1：白球高速冲向红球堆
          const p = Math.min(1, sim.elapsedMs / sim.plan.approachMs);
          const ease = Math.pow(p, 0.92);
          if (cue) {
            cue.x = sim.cueStart.x + (sim.impactWorld.x - sim.cueStart.x) * ease;
            cue.y = sim.cueStart.y + (sim.impactWorld.y - sim.cueStart.y) * ease;
          }
        } else {
          if (!sim.impactFired) {
            sim.impactFired = true;
            soundManager.playSfx('ball.hit.medium', 0.95);
            scene3dRef.current?.spawnSparks(sim.impactWorld.x, sim.impactWorld.y, '#E2B857', 16);
            shakeRef.current = 0.95;
          }

          const afterImpactMs = sim.elapsedMs - sim.plan.approachMs;
          for (const track of sim.tracks) {
            const b = world.balls.find((item) => item.id === track.ballId);
            if (!b) continue;
            const localMs = afterImpactMs - track.delayMs;
            if (localMs <= 0) continue;

            const u = Math.min(1, localMs / track.durationMs);
            // 台呢滑动摩擦真实减速曲线
            const s = 1 - Math.pow(1 - u, 2.35);
            const targetDist = s * track.totalLength;

            // 沿折线段采样精确位置，并在碰库点触发碰库音效与火花
            let segIdx = 0;
            while (
              segIdx < track.cumLengths.length - 2 &&
              track.cumLengths[segIdx + 1] < targetDist
            ) {
              const nextWp = track.points[segIdx + 1];
              if (nextWp.railHit && !track.firedRailIndices.has(segIdx + 1)) {
                track.firedRailIndices.add(segIdx + 1);
                soundManager.playSfx('rail.hit.medium', 0.65);
                scene3dRef.current?.spawnSparks(nextWp.x, nextWp.y, '#38BDF8', 6);
              }
              segIdx += 1;
            }

            const segStartLen = track.cumLengths[segIdx];
            const segEndLen = track.cumLengths[segIdx + 1];
            const segSpan = Math.max(0.0001, segEndLen - segStartLen);
            const segT = Math.min(1, Math.max(0, (targetDist - segStartLen) / segSpan));
            const p0 = track.points[segIdx];
            const p1 = track.points[segIdx + 1];

            b.x = p0.x + (p1.x - p0.x) * segT;
            b.y = p0.y + (p1.y - p0.y) * segT;
          }
        }

        if (sim.elapsedMs >= sim.totalDurationMs) {
          // 精确落位所有球
          for (const track of sim.tracks) {
            const b = world.balls.find((item) => item.id === track.ballId);
            const lastPt = track.points[track.points.length - 1];
            if (b && lastPt) {
              b.x = lastPt.x;
              b.y = lastPt.y;
            }
          }
          const finalCue = world.getCueBall();
          const finalNorm = finalCue
            ? worldToNorm(finalCue.x, finalCue.y)
            : { x: 0.78, y: 0.77 };
          const doneReq = sim.req;
          const doneAnim = sim.animCmd;
          autoBreakSimRef.current = null;
          setOverlayBanner(null);
          refreshBankCheck();
          showCornerNotice('正常击球，球权转换');

          if (doneAnim) {
            onAnimComplete(doneAnim.id);
          } else if (doneReq) {
            const breakResult = resolveBreakBranch(sim.dZone, 72, 0, 0);
            onShotComplete({
              requestId: doneReq.requestId,
              mode: doneReq.mode,
              breakResult,
              potted: false,
              escaped: false,
              foul: false,
              pointsScored: 0,
              foulPoints: 0,
              playerHpDelta: 0,
              enemyHpDelta: 0,
              firstHitBall: 'red',
              cueBallFinalPos: finalNorm,
              summaryText: '正常击球，球权转换',
            });
          }
        }
      }

      // A1. 对手连续 7 组「红 → 彩」围球 + 第 8 红失误演播（架杆 → 运杆 → 出杆收杆 → 进球停顿 → 再出杆）
      if (opponentRunRef.current) {
        const run = opponentRunRef.current;
        const shot = run.plan.shots[run.shotIndex];
        run.phaseElapsedMs += dtMs;
        const cue = world.getCueBall();
        const target = world.balls.find((b) => b.id === shot.ballId);

        if (run.phase === 'enter') {
          // 阶段 1：球杆从后方平稳架入，对准当前合理击球角度
          if (run.phaseElapsedMs >= OPP_ENTER_MS) {
            run.phase = 'feather';
            run.phaseElapsedMs = 0;
          }
        } else if (run.phase === 'feather') {
          // 阶段 2：展现 2 次真实斯诺克运杆推拉与蓄力微停
          if (run.phaseElapsedMs >= OPP_FEATHER_MS) {
            run.phase = 'strike_roll';
            run.phaseElapsedMs = 0;
            scene3dRef.current?.triggerStrikeImpulse();
            soundManager.playSfx('cue.strike.medium', 0.72);
            if (cue) scene3dRef.current?.spawnSparks(cue.x, cue.y, '#F8FAFC', 5);
          }
        } else if (run.phase === 'strike_roll') {
          // 阶段 3：出杆击球、球杆顺势收杆退回、球体平稳减速滚入袋口与走位
          const t = Math.min(1, run.phaseElapsedMs / shot.rollMs);
          const approachFrac = 0.28;

          if (t < approachFrac) {
            const p = t / approachFrac;
            if (cue) {
              cue.x = run.cueStart.x + (run.impactPoint.x - run.cueStart.x) * p;
              cue.y = run.cueStart.y + (run.impactPoint.y - run.cueStart.y) * p;
            }
          } else {
            if (!run.impactFired) {
              run.impactFired = true;
              soundManager.playSfx('ball.hit.medium', 0.74);
              scene3dRef.current?.spawnSparks(run.targetStart.x, run.targetStart.y, '#E2B857', 8);
            }

            const p = (t - approachFrac) / (1 - approachFrac);
            const easeOut = 1 - Math.pow(1 - p, 2.3);

            // 白球沿自然走位减速滑停
            if (cue) {
              cue.x = run.impactPoint.x + (run.cueEnd.x - run.impactPoint.x) * easeOut;
              cue.y = run.impactPoint.y + (run.cueEnd.y - run.impactPoint.y) * easeOut;
            }

            if (target) {
              if (shot.willPot) {
                const potProgress = Math.min(1, p * 1.18);
                const potEase = 1 - Math.pow(1 - potProgress, 1.55);
                target.x = run.targetStart.x + (run.pocketWorld.x - run.targetStart.x) * potEase;
                target.y = run.targetStart.y + (run.pocketWorld.y - run.targetStart.y) * potEase;
                if (potProgress >= 0.94 && !run.resolvedFired) {
                  run.resolvedFired = true;
                  target.potted = true;
                  soundManager.playSfx('pocket.corner.medium', 0.82);
                  scene3dRef.current?.spawnSparks(run.pocketWorld.x, run.pocketWorld.y, '#E2B857', 12);
                  const pts = BALL_POINTS[shot.ballColor];
                  run.breakTotal += pts;
                  onOpponentScoreTick?.(pts, shot.ballColor, run.breakTotal);
                  showCornerNotice(
                    `对手进${BALL_PALETTE[shot.ballColor].label} +${pts}（单杆 ${run.breakTotal}）`,
                  );
                }
              } else {
                // 第 8 颗红球失误：撞袋角弹回留出机会球
                const bounce = run.missBounceWorld ?? run.pocketWorld;
                const fin = run.missFinalWorld ?? run.targetStart;
                if (p < 0.42) {
                  const bp = p / 0.42;
                  target.x = run.targetStart.x + (bounce.x - run.targetStart.x) * bp;
                  target.y = run.targetStart.y + (bounce.y - run.targetStart.y) * bp;
                } else {
                  if (!run.resolvedFired) {
                    run.resolvedFired = true;
                    soundManager.playSfx('rail.hit.medium', 0.78);
                    scene3dRef.current?.spawnSparks(bounce.x, bounce.y, '#38BDF8', 8);
                  }
                  const bp = (p - 0.42) / 0.58;
                  const bEase = 1 - Math.pow(1 - bp, 2.3);
                  target.x = bounce.x + (fin.x - bounce.x) * bEase;
                  target.y = bounce.y + (fin.y - bounce.y) * bEase;
                }
              }
            }
          }

          if (t >= 1) {
            // 球体全部停稳 → 彩球复位 → 进入进球后停顿阶段（球杆完全收起）
            if (shot.willPot && shot.ballColor !== 'red') {
              world.respotPottedColors();
            }
            run.phase = 'pause';
            run.phaseElapsedMs = 0;
          }
        } else if (run.phase === 'pause') {
          // 阶段 4：进球后清晰停顿（球杆已完全收杆，让玩家看清台面与比分），再开始下一杆架杆
          if (run.phaseElapsedMs >= OPP_PAUSE_MS) {
            if (run.shotIndex + 1 < run.plan.shots.length) {
              run.shotIndex += 1;
              const nextShot = run.plan.shots[run.shotIndex];
              const nextTarget = world.balls.find((b) => b.id === nextShot.ballId);
              const nextPocket = getPocketById(nextShot.pocketId);
              const currCue = world.getCueBall();
              const nextCueStart = currCue ? { x: currCue.x, y: currCue.y } : run.cueEnd;
              const nextTargetStart = nextTarget
                ? { x: nextTarget.x, y: nextTarget.y }
                : normToWorld(0.75, 0.5);
              const nextPocketWorld = { x: nextPocket.x, y: nextPocket.y };
              const nextImpact = computeGhostImpact(nextTargetStart, nextPocketWorld);

              run.phase = 'enter';
              run.phaseElapsedMs = 0;
              run.cueStart = nextCueStart;
              run.targetStart = nextTargetStart;
              run.impactPoint = nextImpact;
              run.shotAngle = Math.atan2(nextImpact.y - nextCueStart.y, nextImpact.x - nextCueStart.x);
              run.cueEnd = normToWorld(nextShot.cueEndNorm.x, nextShot.cueEndNorm.y);
              run.pocketWorld = nextPocketWorld;
              run.missBounceWorld = nextShot.missBounceNorm
                ? normToWorld(nextShot.missBounceNorm.x, nextShot.missBounceNorm.y)
                : undefined;
              run.missFinalWorld = nextShot.missFinalNorm
                ? normToWorld(nextShot.missFinalNorm.x, nextShot.missFinalNorm.y)
                : undefined;
              run.impactFired = false;
              run.resolvedFired = false;
            } else {
              // 第 8 颗红球失误停顿结束，球权正式交回玩家！
              const doneId = run.cmd.id;
              opponentRunRef.current = null;
              setIsOpponentRunning(false);
              setOverlayBanner(null);
              showCornerNotice('正常击球，球权转换');
              refreshBankCheck();
              onAnimComplete(doneId);
            }
          }
        }
      }

      // A. 物理推进
      if (world.isSimulating) {
        const finished = world.step(dtMs, {
          onBallHit: (x, y, spd) => {
            soundManager.playSfx('ball.hit.medium', Math.min(1, spd / 14));
            scene3dRef.current?.spawnSparks(x, y, '#E2B857', Math.min(12, Math.ceil(spd * 0.8)));
            if (spd > 12) shakeRef.current = Math.max(shakeRef.current, 0.8);
          },
          onRailHit: (x, y, spd) => {
            soundManager.playSfx('rail.hit.medium', Math.min(1, spd / 14));
            scene3dRef.current?.spawnSparks(x, y, '#38BDF8', 5);
          },
          onPocket: (x, y, color) => {
            soundManager.playSfx('pocket.corner.medium', 0.85);
            scene3dRef.current?.spawnSparks(x, y, color === 'cue' ? '#E11D48' : '#E2B857', 16);
          },
        });

        if (finished && pendingCardAnimRef.current) {
          const { cmd } = pendingCardAnimRef.current;
          pendingCardAnimRef.current = null;
          world.respotPottedColors();
          setOverlayBanner(null);
          if (cmd.popupText) {
            showCornerNotice(
              cmd.subText && cmd.subText !== 'demo_setup'
                ? `${cmd.subText} · ${cmd.popupText}`
                : cmd.popupText,
            );
          }
          refreshBankCheck();
          onAnimComplete(cmd.id);
        } else if (finished && activeRequestRef.current) {
          const req = activeRequestRef.current;
          const outcome = world.buildOutcome('red');
          // 斯诺克规则：仍有红球在台时，落袋的彩球立即复位至官方点位
          world.respotPottedColors();
          refreshBankCheck();
          const finalNorm = worldToNorm(outcome.cueBallFinalX, outcome.cueBallFinalY);

          const playerHpDelta = outcome.foul ? -outcome.foulPoints : 0;
          const enemyHpDelta = !outcome.foul && outcome.pointsScored > 0 ? -outcome.pointsScored : 0;

          if (req.mode === 'break_free') {
            const meta = strikeMetaRef.current;
            const breakResult = resolveBreakBranch(
              meta.dZone,
              meta.powerPercent,
              meta.tipX,
              meta.tipY,
            );
            if (outcome.foul) {
              soundManager.playSfx('foul.miss', 0.8);
              showCornerNotice(
                `犯规（${outcome.foulReason ?? '开球犯规'}），扣除自身 ${outcome.foulPoints} 血量，球权转换`,
              );
            } else if (outcome.pointsScored > 0) {
              soundManager.playSfx('result.win.match', 0.75);
              showCornerNotice(`开球进袋得分 +${outcome.pointsScored}，扣除对手 ${outcome.pointsScored} 血量`);
            } else {
              soundManager.playSfx('result.win.match', 0.5);
              showCornerNotice('正常击球，球权转换');
            }
            onShotComplete({
              requestId: req.requestId,
              mode: req.mode,
              breakResult,
              potted: outcome.targetPotted,
              escaped: false,
              foul: outcome.foul,
              pointsScored: outcome.pointsScored,
              foulPoints: outcome.foulPoints,
              foulReason: outcome.foulReason,
              playerHpDelta,
              enemyHpDelta,
              firstHitBall: outcome.firstHitBall,
              cueBallFinalPos: finalNorm,
              summaryText: outcome.foul
                ? `犯规（${outcome.foulReason}），扣自身 ${outcome.foulPoints} 血`
                : outcome.pointsScored > 0
                  ? `开球得分 +${outcome.pointsScored}，扣对手 ${outcome.pointsScored} 血`
                  : '正常击球，球权转换',
            });
          } else if (req.mode === 'selby_escape') {
            const escaped = !outcome.foul && outcome.firstHitBall === 'red';
            if (escaped) {
              soundManager.playSfx('escape.success', 0.85);
              showCornerNotice(
                outcome.pointsScored > 0
                  ? `解球并进红球，扣除对手 ${outcome.pointsScored} 血量`
                  : '解球成功',
              );
            } else {
              const penalty = Math.max(4, outcome.foulPoints);
              soundManager.playSfx('foul.miss', 0.8);
              showCornerNotice(
                `犯规（${outcome.foulReason ?? '未解到红球'}），扣除自身 ${penalty} 血量，球权转换`,
              );
            }
            const escapeFoulPts = escaped ? 0 : Math.max(4, outcome.foulPoints);
            onShotComplete({
              requestId: req.requestId,
              mode: req.mode,
              presetId: req.presetId,
              potted: outcome.targetPotted,
              escaped,
              foul: !escaped,
              pointsScored: escaped ? outcome.pointsScored : 0,
              foulPoints: escapeFoulPts,
              foulReason: escaped ? undefined : (outcome.foulReason ?? '未解到红球'),
              playerHpDelta: escaped ? 0 : -escapeFoulPts,
              enemyHpDelta: escaped && outcome.pointsScored > 0 ? -outcome.pointsScored : 0,
              firstHitBall: outcome.firstHitBall,
              cueBallFinalPos: finalNorm,
              summaryText: escaped
                ? '解球成功'
                : `犯规（${outcome.foulReason ?? '未解到红球'}），扣自身 ${escapeFoulPts} 血`,
            });
          } else {
            const potted = outcome.targetPotted && !outcome.foul;
            if (potted) {
              soundManager.playSfx('result.win.match', 0.9);
              showCornerNotice(
                `得分 +${outcome.pointsScored}，扣除对手 ${outcome.pointsScored} 血量`,
              );
              onShotComplete({
                requestId: req.requestId,
                mode: req.mode,
                presetId: req.presetId,
                potted: true,
                escaped: false,
                foul: false,
                pointsScored: outcome.pointsScored,
                foulPoints: 0,
                playerHpDelta: 0,
                enemyHpDelta,
                firstHitBall: outcome.firstHitBall,
                cueBallFinalPos: finalNorm,
                summaryText: `合法进袋，得分 +${outcome.pointsScored}，扣对手 ${outcome.pointsScored} 血`,
              });
            } else {
              soundManager.playSfx(outcome.foul ? 'foul.miss' : 'player.miss.soft', 0.85);
              const stopNorm =
                req.fixedCueStopPos ??
                (req.presetId ? FIXED_SHOT_PRESETS[req.presetId]?.fixedCueStopPos : undefined);

              const noticeText = outcome.foul
                ? `犯规（${outcome.foulReason}），扣除自身 ${outcome.foulPoints} 血量，球权转换`
                : '正常击球，球权转换';

              const missResult: PhysicsShotResult = {
                requestId: req.requestId,
                mode: req.mode,
                presetId: req.presetId,
                potted: false,
                escaped: false,
                foul: outcome.foul,
                pointsScored: 0,
                foulPoints: outcome.foulPoints,
                foulReason: outcome.foulReason,
                playerHpDelta,
                enemyHpDelta: 0,
                firstHitBall: outcome.firstHitBall,
                cueBallFinalPos: stopNorm ?? finalNorm,
                summaryText: noticeText,
              };

              if (stopNorm && req.mode === 'finisher_shot') {
                const stopWorld = normToWorld(stopNorm.x, stopNorm.y);
                const cue = world.getCueBall();
                if (cue) {
                  cue.potted = false;
                  cueGlideRef.current = {
                    fromX: cue.x,
                    fromY: cue.y,
                    toX: stopWorld.x,
                    toY: stopWorld.y,
                    elapsedMs: 0,
                    durationMs: 420,
                    pendingResult: missResult,
                  };
                  showCornerNotice(noticeText);
                } else {
                  showCornerNotice(noticeText);
                  onShotComplete(missResult);
                }
              } else {
                showCornerNotice(noticeText);
                onShotComplete(missResult);
              }
            }
          }
        }
      }

      // B. 塞尔比未进白球平滑归位
      if (cueGlideRef.current) {
        const g = cueGlideRef.current;
        g.elapsedMs += dtMs;
        const t = Math.min(1, g.elapsedMs / g.durationMs);
        const ease = 1 - Math.pow(1 - t, 3);
        const cue = world.getCueBall();
        if (cue) {
          cue.x = g.fromX + (g.toX - g.fromX) * ease;
          cue.y = g.fromY + (g.toY - g.fromY) * ease;
        }
        if (t >= 1) {
          const res = g.pendingResult;
          cueGlideRef.current = null;
          onShotComplete(res);
        }
      }

      // C. 塞尔比防守过场演出推进（其余卡牌碰撞均已走真实物理引擎）
      if (activeScriptRef.current) {
        const anim = activeScriptRef.current;
        anim.elapsedMs += dtMs;
        const t = Math.min(1, anim.elapsedMs / anim.durationMs);
        const cue = world.getCueBall();

        if (anim.cmd.animType === 'selby_snooker_defense') {
          const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          if (cue) {
            cue.x = anim.fromCue.x + (anim.cueEnd.x - anim.fromCue.x) * ease;
            cue.y = anim.fromCue.y + (anim.cueEnd.y - anim.fromCue.y) * ease;
          }
          if (t >= 0.85 && !anim.pocketFired) {
            anim.pocketFired = true;
            showCornerNotice('斯诺克封锁完成，轮到你解球');
          }
        }

        if (t >= 1) {
          const doneId = anim.cmd.id;
          activeScriptRef.current = null;
          setOverlayBanner(null);
          refreshBankCheck();
          onAnimComplete(doneId);
        }
      }

      // D. 3D 渲染帧同步
      shakeRef.current *= 0.85;
      const req = activeRequestRef.current;
      const preset = req?.presetId ? FIXED_SHOT_PRESETS[req.presetId] : undefined;
      const playerShowCue = Boolean(
        isPhysicsInteractive &&
          !shotLocked &&
          !world.isSimulating &&
          !cueGlideRef.current &&
          !autoBreakSimRef.current &&
          !opponentRunRef.current &&
          !pendingCardAnimRef.current &&
          !activeScriptRef.current,
      );

      // 计算对手围球演播时的真实 3D 球杆显示状态（再架杆入场 → 2次运杆 → 送杆击球并收杆 → 进球停顿隐藏）
      let renderShowCue = playerShowCue;
      let renderAimAngle = aimAngleRef.current;
      let renderPullback = isBreakMode
        ? 0.25
        : (lockPowerAndSpin ? preset?.lockedPowerPercent ?? 58 : powerPercent) / 100;
      let renderCueRetract = 0;
      let renderCueAnchor: { x: number; y: number } | null = null;

      if (opponentRunRef.current) {
        const run = opponentRunRef.current;
        renderAimAngle = run.shotAngle;
        renderCueAnchor = run.cueStart;
        if (run.phase === 'enter') {
          // 再出杆前：球杆从后方平稳架入就位
          const u = Math.min(1, run.phaseElapsedMs / OPP_ENTER_MS);
          const ease = 1 - Math.pow(1 - u, 3);
          renderShowCue = true;
          renderPullback = 0.14;
          renderCueRetract = (1 - ease) * 1.1;
        } else if (run.phase === 'feather') {
          // 运杆过程：2 次清晰前后试杆 + 顶点微停
          const u = Math.min(1, run.phaseElapsedMs / OPP_FEATHER_MS);
          renderShowCue = true;
          renderPullback = computeFeatherPullback(u);
          renderCueRetract = 0;
        } else if (run.phase === 'strike_roll') {
          // 出杆瞬间留杆送杆，随后 420ms 内顺势向后收杆退场
          const retractMs = run.phaseElapsedMs - 140;
          if (retractMs < 380) {
            renderShowCue = true;
            renderPullback = -0.05;
            renderCueRetract = retractMs <= 0 ? 0 : Math.pow(retractMs / 380, 1.8) * 1.35;
          } else {
            renderShowCue = false;
          }
        } else {
          // pause 阶段：进球后完全收杆停顿
          renderShowCue = false;
        }
      }

      const stopMarkerNorm = req?.fixedCueStopPos ?? preset?.fixedCueStopPos;
      const fixedStopMarker = stopMarkerNorm ? normToWorld(stopMarkerNorm.x, stopMarkerNorm.y) : null;

      scene3dRef.current?.render(
        {
          balls: world.balls,
          aimAngle: renderAimAngle,
          showCueAndAim: renderShowCue,
          cuePullbackNorm: renderPullback,
          cueRetractOffset: renderCueRetract,
          cueAnchorPx: renderCueAnchor,
          aimGuide: null,
          cameraMode: cameraModeRef.current,
          isSimulating:
            world.isSimulating ||
            Boolean(autoBreakSimRef.current) ||
            Boolean(opponentRunRef.current) ||
            Boolean(activeScriptRef.current),
          isBreakMode,
          activeDZone: dZone,
          showDZoneDebug,
          fixedStopMarker,
          showSnookerSightLine: false,
          shakeIntensity: shakeRef.current,
          timeSec: now / 1000,
        },
        dtSec,
      );

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    dZone,
    isBreakMode,
    isPhysicsInteractive,
    lockPowerAndSpin,
    onAnimComplete,
    onOpponentScoreTick,
    onShotComplete,
    powerPercent,
    refreshBankCheck,
    shotLocked,
    showCornerNotice,
    showDZoneDebug,
  ]);

  // 3D 指针交互：
  // - broadcast_3d / top_3d：Three.js 射线投射直接指向台面瞄准/D区拖球，点击直接出杆
  // - cue_3d（3D-POOL 低视角跟杆）：按住左键左右拖动丝滑旋转机位与瞄准方向（Shift 微调）
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPhysicsInteractive || shotLocked) return;
    const table3d = scene3dRef.current;
    const cue = worldRef.current.getCueBall();
    if (!table3d || !cue) return;

    if (cameraMode === 'cue_3d' && !isBreakMode) {
      orbitDraggingRef.current = true;
      lastPointerXRef.current = e.clientX;
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    const pt = table3d.raycastToPhysicsPx(e.clientX, e.clientY);
    if (!pt) return;

    // 开球模式：仅允许在 D上区 / D下区 放置白球，不需要也不响应点击瞄准出杆（统一按空格出杆）
    if (isBreakMode) {
      if (
        Math.hypot(pt.x - cue.x, pt.y - cue.y) <= Math.max(24, BALL_RADIUS * 4) ||
        isPointNearDZone(pt.x, pt.y, 28)
      ) {
        draggingCueRef.current = true;
        const clamped = clampToDZone(pt.x, pt.y);
        cue.x = clamped.x;
        cue.y = clamped.y;
        const zone = getDZoneRegion(clamped.y);
        setDZone(zone);
        const plan = getScriptedBreakPlan(zone);
        const imp = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
        aimAngleRef.current = Math.atan2(imp.y - cue.y, imp.x - cue.x);
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }

    aimAngleRef.current = Math.atan2(pt.y - cue.y, pt.x - cue.x);
    fireShot();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPhysicsInteractive || shotLocked) return;
    const table3d = scene3dRef.current;
    const cue = worldRef.current.getCueBall();
    if (!table3d || !cue) return;

    if (orbitDraggingRef.current && cameraMode === 'cue_3d') {
      const dx = e.clientX - lastPointerXRef.current;
      lastPointerXRef.current = e.clientX;
      const sens = e.shiftKey ? 0.0012 : 0.0042;
      aimAngleRef.current += dx * sens;
      return;
    }

    if (cameraMode === 'cue_3d' && !isBreakMode) return;

    const pt = table3d.raycastToPhysicsPx(e.clientX, e.clientY);
    if (!pt) return;

    if (isBreakMode) {
      if (draggingCueRef.current) {
        const clamped = clampToDZone(pt.x, pt.y);
        cue.x = clamped.x;
        cue.y = clamped.y;
        const zone = getDZoneRegion(clamped.y);
        setDZone(zone);
        const plan = getScriptedBreakPlan(zone);
        const imp = normToWorld(plan.impactNorm.x, plan.impactNorm.y);
        aimAngleRef.current = Math.atan2(imp.y - cue.y, imp.x - cue.x);
      }
      return;
    }

    aimAngleRef.current = Math.atan2(pt.y - cue.y, pt.x - cue.x);
  };

  const handlePointerUp = () => {
    draggingCueRef.current = false;
    orbitDraggingRef.current = false;
  };

  const liveBreakPreview = useMemo(() => {
    if (!isBreakMode) return null;
    return resolveBreakBranch(dZone, powerPercent, 0, 0);
  }, [dZone, isBreakMode, powerPercent]);

  return (
    <div className="flex w-full flex-col gap-3 select-none">
      {/* 顶部模式栏 + 3D 机位切换 */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2B857]/25 bg-[#0F1926]/95 px-4 py-2 text-xs">
        <div className="flex items-center gap-2.5">
          <span className="rounded bg-[#E2B857]/15 px-2 py-0.5 font-bold text-[#E2B857]">
            {pendingShot ? pendingShot.title : '3D 卡牌对局舞台'}
          </span>
          <span className="text-slate-300">
            {pendingShot ? statusBanner : tableTagLabels.join(' · ') || '等待出牌演出'}
          </span>
        </div>

        {/* 3D 机位一键切换器（快捷键 V） */}
        <div className="flex items-center gap-1 rounded-md border border-slate-700/80 bg-[#080F18] p-0.5">
          {(['cue_3d', 'broadcast_3d', 'top_3d'] as CameraMode3D[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setCameraMode(m)}
              className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                cameraMode === m
                  ? 'bg-[#E2B857] text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              {CAMERA_MODE_LABELS[m]}
            </button>
          ))}
        </div>
      </div>

      {/* 仅调试开关开启时显示 D 区与分支核对条 */}
      {isBreakMode && showDZoneDebug && liveBreakPreview && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-950/35 px-3.5 py-1.5 text-xs">
          <span className="text-emerald-300">
            调试 · 当前白球区域：<strong>{D_ZONE_LABELS[dZone]}</strong>
          </span>
          <span className="text-slate-300">
            调试映射：{liveBreakPreview.branchId} · {liveBreakPreview.branchTitle}
          </span>
        </div>
      )}

      {/* 3D WebGL 球桌主视口 */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-[#E2B857]/35 bg-[#070D16] shadow-2xl ${
          isPhysicsInteractive && !shotLocked
            ? cameraMode === 'cue_3d' && !isBreakMode
              ? 'cursor-ew-resize'
              : 'cursor-crosshair'
            : 'cursor-default'
        }`}
      >
        <div ref={mountRef} className="h-full w-full" />

        {/* 左下角裁判/球权状态提示（无框细体纯文字） */}
        {cornerNotice && (
          <div className="pointer-events-none absolute bottom-3 left-4 text-sm font-light tracking-wider text-slate-100 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            {cornerNotice.text}
          </div>
        )}

        {/* 3D 跟杆模式操作轻提示（无框细体纯文字） */}
        {isPhysicsInteractive && !shotLocked && cameraMode === 'cue_3d' && !isBreakMode && (
          <div className="pointer-events-none absolute right-4 bottom-3 text-xs font-light tracking-wide text-[#E2B857]/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            按住左右拖动旋转瞄准（Shift / ← → 精调） · 空格或点「出杆」击球
          </div>
        )}

        {/* 对手演播跳过按钮（无框细体纯文字） */}
        {isOpponentRunning && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              skipOpponentRun();
            }}
            className="absolute right-4 bottom-3 text-xs font-light tracking-wide text-[#E2B857]/90 transition hover:text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
          >
            按空格跳过对手围球演播
          </button>
        )}

        {/* 玩家打进上手机会球后：屏幕中央直接出现三张半透明卡牌（保持背后 3D 球型清晰可见） */}
        {overlayCards && overlayCards.length > 0 && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute inset-0 flex items-center justify-center px-4"
          >
            <div className="grid w-full max-w-2xl grid-cols-3 gap-4">
              {overlayCards.slice(0, 3).map((card) => (
                <button
                  key={card.instanceId}
                  type="button"
                  disabled={!card.playable}
                  onClick={() => onPickOverlayCard?.(card)}
                  className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition duration-200 ${
                    card.playable
                      ? card.highlightGold
                        ? 'border-[#E2B857]/70 bg-[#0B131E]/38 hover:-translate-y-1.5 hover:border-[#E2B857] hover:bg-[#0B131E]/58'
                        : 'border-white/25 bg-[#0B131E]/34 hover:-translate-y-1.5 hover:border-[#E2B857]/80 hover:bg-[#0B131E]/55'
                      : 'cursor-not-allowed border-white/10 bg-[#0B131E]/24 opacity-45'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-normal tracking-wide text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                        {card.name}
                      </span>
                      <span className="font-mono text-xs font-light text-[#E2B857] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                        {card.cost} AP
                      </span>
                    </div>
                    <p className="mt-2 text-xs font-light leading-relaxed text-slate-100/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                      {card.plainDesc}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-white/15 pt-2 text-[11px] font-light">
                    {card.playable ? (
                      <span className="text-[#E2B857] drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                        {card.previewDamage
                          ? `预计 -${card.previewDamage} 血`
                          : card.previewShield
                            ? `护盾 +${card.previewShield}`
                            : '点击打出'}
                      </span>
                    ) : (
                      <span className="text-rose-300/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
                        {card.disabledReason ?? '当前不可打出'}
                      </span>
                    )}
                    <span className="text-slate-300/80 transition group-hover:text-white">选择</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 过场状态提示（无框细体纯文字） */}
        {overlayBanner && (
          <div
            className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 text-sm font-light tracking-wider drop-shadow-[0_1px_5px_rgba(0,0,0,0.9)]"
            style={{ color: overlayBanner.accent }}
          >
            {overlayBanner.text}
          </div>
        )}
      </div>

      {/* 底部控制栏：开球模式只选 D上区/D下区 + 空格自动开球；其余模式保留力度条与出杆 */}
      {isPhysicsInteractive &&
        (isBreakMode ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700/70 bg-[#0D1622] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">选择开球区（也可直接在 D 区拖动白球）：</span>
              <button
                type="button"
                disabled={shotLocked}
                onClick={() => placeCueInZone('D_TOP')}
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                  dZone === 'D_TOP'
                    ? 'border-emerald-400 bg-emerald-400/20 text-emerald-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                } disabled:opacity-40`}
              >
                D上区
              </button>
              <button
                type="button"
                disabled={shotLocked}
                onClick={() => placeCueInZone('D_BOT')}
                className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${
                  dZone !== 'D_TOP'
                    ? 'border-sky-400 bg-sky-400/20 text-sky-200'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                } disabled:opacity-40`}
              >
                D下区
              </button>
            </div>

            <button
              type="button"
              disabled={shotLocked}
              onClick={fireShot}
              className="rounded-lg border border-[#E2B857] bg-[#E2B857]/15 px-6 py-2.5 text-sm font-bold text-[#E2B857] transition hover:bg-[#E2B857] hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {shotLocked ? '开球模拟中...' : '按空格自动开球'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-center gap-3 rounded-xl border border-slate-700/70 bg-[#0D1622] px-4 py-3 md:grid-cols-[1fr_auto]">
            {/* 力度控制 */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300">
                  击球力度{' '}
                  {lockPowerAndSpin && (
                    <span className="ml-1.5 rounded bg-rose-500/20 px-1.5 py-0.5 text-[11px] text-rose-300">
                      后手模式已锁定
                    </span>
                  )}
                </span>
                <span className="font-mono text-sm font-bold text-[#E2B857]">{powerPercent}%</span>
              </div>
              <input
                type="range"
                min={15}
                max={100}
                value={powerPercent}
                disabled={lockPowerAndSpin || shotLocked}
                onChange={(e) => setPowerPercent(Number(e.target.value))}
                className="h-2.5 w-full cursor-pointer accent-[#E2B857] disabled:cursor-not-allowed disabled:opacity-45"
              />
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>轻推控制 (15%)</span>
                <span>中力 (55%)</span>
                <span>大力 (≥65%)</span>
              </div>
            </div>

            {/* 出杆按钮 */}
            <button
              type="button"
              disabled={shotLocked}
              onClick={fireShot}
              className="rounded-lg border border-[#E2B857] bg-[#E2B857]/15 px-6 py-3 text-sm font-bold text-[#E2B857] transition hover:bg-[#E2B857] hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {shotLocked ? '3D 球体滚动中...' : '出杆 (空格)'}
            </button>
          </div>
        ))}
    </div>
  );
}
