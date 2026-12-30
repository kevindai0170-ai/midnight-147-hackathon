import * as THREE from 'three';
import type { BallColor, DZoneRegion } from '../../shared/types';
import {
  BALL_PALETTE,
  BALL_RADIUS,
  BAULK_X,
  BAULK_X_NORM,
  D_CENTER_Y,
  D_RADIUS,
  D_RADIUS_NORM,
  OFFICIAL_COLOR_SPOTS,
  PLAY_AREA,
  POCKETS,
} from '../physics/constants';
import type { AimGuideResult, SimBall } from '../physics/engine';

export type CameraMode3D = 'cue_3d' | 'broadcast_3d' | 'top_3d';

export interface Scene3DFrameState {
  balls: SimBall[];
  aimAngle: number;
  showCueAndAim: boolean;
  cuePullbackNorm: number; // 0~1（支持负值做送杆前冲，支持运杆来回推拉）
  /** 球杆收杆/再架杆额外后退偏移（0=正常架杆，>0=向后收杆退出） */
  cueRetractOffset?: number;
  /** 球杆附着锚点覆盖（运杆/击球后收杆时固定在出杆点，不跟随已飞走的白球移动！） */
  cueAnchorPx?: { x: number; y: number } | null;
  aimGuide: AimGuideResult | null;
  cameraMode: CameraMode3D;
  isSimulating: boolean;
  isBreakMode: boolean;
  activeDZone?: DZoneRegion;
  showDZoneDebug: boolean;
  fixedStopMarker?: { x: number; y: number } | null;
  showSnookerSightLine?: boolean;
  shakeIntensity: number;
  timeSec: number;
}

const WORLD_SCALE = 0.01;
const CENTER_PX_X = PLAY_AREA.left + PLAY_AREA.width / 2;
const CENTER_PX_Y = PLAY_AREA.top + PLAY_AREA.height / 2;
const FELT_W = PLAY_AREA.width * WORLD_SCALE; // 8.64
const FELT_D = PLAY_AREA.height * WORLD_SCALE; // 4.32
const BALL_R_3D = BALL_RADIUS * WORLD_SCALE; // 0.12

export function pxTo3DX(px: number): number {
  return (px - CENTER_PX_X) * WORLD_SCALE;
}

export function pxTo3DZ(py: number): number {
  return (py - CENTER_PX_Y) * WORLD_SCALE;
}

export function world3DToPx(wx: number, wz: number): { x: number; y: number } {
  return {
    x: wx / WORLD_SCALE + CENTER_PX_X,
    y: wz / WORLD_SCALE + CENTER_PX_Y,
  };
}

interface Ball3DNode {
  mesh: THREE.Mesh;
  lastX: number;
  lastZ: number;
  wasPotted: boolean;
  dropProgress: number; // 0..1 when falling into pocket
  pocketTargetX: number;
  pocketTargetZ: number;
}

interface Spark3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

/**
 * 午夜 147 — 真实 3D-POOL 风格 WebGL 斯诺克球桌引擎（基于开源 Three.js）
 *
 * 核心亮点：
 * - 真实 PBR 材质（植绒祖母绿台呢、红木纹理库框、金属黄铜包角与袋口、三盏悬垂绿罩台球吊灯 + 实时软阴影）
 * - 职业赛场 6 点花纹白球 + 四元数真实滚动旋转（可直观看到高低杆与加塞旋转）
 * - 进球后球体真实沿 Y 轴坠入深邃袋口
 * - 三种 3D 电影级机位无缝平滑插值（3D-POOL 跟杆低视角 / 3D 经典斜俯视 / 3D 顶视）
 * - 100% 映射 2D 刚体物理引擎坐标，保证物理确定性与 3D 震撼观感兼得
 */
export class SnookerTable3D {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private raycaster = new THREE.Raycaster();
  private feltPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BALL_R_3D);

  private ballNodes = new Map<string, Ball3DNode>();
  // 低面数球体 + 像素化渲染缓冲，呈现独特 16-bit 复古像素 3D 美术风格
  private ballGeo = new THREE.SphereGeometry(BALL_R_3D, 14, 10);
  private ballMaterials = new Map<BallColor | 'cue', THREE.MeshStandardMaterial>();

  private cueGroup = new THREE.Group();
  private lampFixturesGroup = new THREE.Group();
  private strikeAnimMs = 0;

  // 3D 瞄准辅助线组
  private aimLine: THREE.Line;
  private objectLine: THREE.Line;
  private bounceLine: THREE.Line;
  private snookerLine: THREE.Line;
  private ghostBallMesh: THREE.Mesh;
  private bounceDiamondMesh: THREE.Mesh;
  private targetRingMesh: THREE.Mesh;
  private stopMarkerMesh: THREE.Mesh;
  private dZoneOverlayGroup = new THREE.Group();
  private dZoneBandMeshes: { D_TOP: THREE.Mesh; D_BOT: THREE.Mesh };

  // 3D 火花粒子
  private sparks: Spark3D[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.032, 0.032, 0.032);

  // 相机平滑插值状态
  private camPos = new THREE.Vector3(0, 4.9, 4.2);
  private camLookAt = new THREE.Vector3(0, 0, 0.15);
  private disposed = false;

  constructor(container: HTMLElement) {
    this.container = container;

    // 1. 像素风 WebGL 渲染器（关闭抗锯齿 + 复古低分辨率内部缓冲 + 最近邻像素放大）
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    const w = container.clientWidth || 960;
    const h = container.clientHeight || 540;
    const aspect = w / h;
    // 适配 12ft×6ft 真比例小直径斯诺克球，采用 360px 像素高度：既有明显像素锯齿颗粒，又保证 22 颗球清晰锐利
    const pixelH = 360;
    const pixelW = Math.max(480, Math.round(pixelH * aspect));
    this.renderer.setSize(pixelW, pixelH, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.imageRendering = 'pixelated';
    container.appendChild(this.renderer.domElement);

    // 2. 场景与雨夜球厅深邃氛围雾
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#070D16');
    this.scene.fog = new THREE.FogExp2('#070D16', 0.042);

    // 3. 透视相机
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 60);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLookAt);

    // 4. 构建灯光、3D 球桌、吊灯、球具材质、球杆、辅助线
    this.buildLighting();
    this.buildTableGeometry();
    this.buildBallMaterials();
    this.buildCueStick();

    // 5. 构建 D 区 3 分区 3D 调试/高亮层
    this.dZoneBandMeshes = this.buildDZoneOverlay();
    this.scene.add(this.dZoneOverlayGroup);

    // 6. 构建 3D 瞄准辅助线与幽灵球
    this.aimLine = this.createLine('#F8FAFC', 0.9);
    this.objectLine = this.createLine('#E2B857', 0.95);
    this.bounceLine = this.createLine('#E2B857', 0.95);
    this.snookerLine = this.createLine('#E11D48', 0.7);
    this.scene.add(this.aimLine, this.objectLine, this.bounceLine, this.snookerLine);

    this.ghostBallMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R_3D * 0.98, 20, 14),
      new THREE.MeshBasicMaterial({
        color: '#E2B857',
        transparent: true,
        opacity: 0.34,
        wireframe: true,
      }),
    );
    this.ghostBallMesh.visible = false;
    this.scene.add(this.ghostBallMesh);

    this.bounceDiamondMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshStandardMaterial({
        color: '#E2B857',
        emissive: '#E2B857',
        emissiveIntensity: 0.8,
        metalness: 0.7,
        roughness: 0.2,
      }),
    );
    this.bounceDiamondMesh.visible = false;
    this.scene.add(this.bounceDiamondMesh);

    this.targetRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(BALL_R_3D * 1.25, BALL_R_3D * 1.65, 32),
      new THREE.MeshBasicMaterial({
        color: '#E2B857',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      }),
    );
    this.targetRingMesh.rotation.x = -Math.PI / 2;
    this.targetRingMesh.position.y = 0.008;
    this.targetRingMesh.visible = false;
    this.scene.add(this.targetRingMesh);

    this.stopMarkerMesh = new THREE.Mesh(
      new THREE.RingGeometry(BALL_R_3D * 1.1, BALL_R_3D * 1.45, 24),
      new THREE.MeshBasicMaterial({
        color: '#38BDF8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      }),
    );
    this.stopMarkerMesh.rotation.x = -Math.PI / 2;
    this.stopMarkerMesh.position.y = 0.007;
    this.stopMarkerMesh.visible = false;
    this.scene.add(this.stopMarkerMesh);
  }

  get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  resize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || 960;
    const h = this.container.clientHeight || 540;
    const aspect = w / h;
    const pixelH = 360;
    const pixelW = Math.max(480, Math.round(pixelH * aspect));
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(pixelW, pixelH, false);
  }

  /** 将屏幕指针射线投射到球桌平面，返回 2D 物理像素坐标 */
  raycastToPhysicsPx(clientX: number, clientY: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.feltPlane, hit)) {
      return world3DToPx(hit.x, hit.z);
    }
    return null;
  }

  /** 触发球杆前冲撞击动效 */
  triggerStrikeImpulse(): void {
    this.strikeAnimMs = 150;
  }

  /** 将 3D 相机先贴近台面再平滑拉回全景（用于塞尔比防守特写切回球桌时的拉远镜头） */
  triggerCameraPullBack(focusPx?: { x: number; y: number }): void {
    const fx = focusPx ? THREE.MathUtils.clamp(pxTo3DX(focusPx.x) * 0.45, -1.8, 1.8) : -0.9;
    const fz = focusPx ? THREE.MathUtils.clamp(pxTo3DZ(focusPx.y) * 0.45, -0.9, 0.9) : 0.1;
    this.camPos.set(fx, 2.35, fz + 2.05);
    this.camLookAt.set(fx * 0.8, 0, fz);
  }

  /** 在 3D 台面发射碰撞火花粒子 */
  spawnSparks(px: number, py: number, hexColor: string, count = 10): void {
    const wx = pxTo3DX(px);
    const wz = pxTo3DZ(py);
    const mat = new THREE.MeshBasicMaterial({
      color: hexColor,
      transparent: true,
      opacity: 1,
    });

    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sparkGeo, mat.clone());
      m.position.set(wx, BALL_R_3D * 1.1, wz);
      const a = Math.random() * Math.PI * 2;
      const spd = 0.025 + Math.random() * 0.07;
      this.scene.add(m);
      this.sparks.push({
        mesh: m,
        vx: Math.cos(a) * spd,
        vy: 0.03 + Math.random() * 0.06,
        vz: Math.sin(a) * spd,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
      });
    }
  }

  /** 每帧同步 2D 物理球体与动画状态并渲染 3D 画面 */
  render(state: Scene3DFrameState, dtSec: number): void {
    if (this.disposed) return;

    // 1. 同步全部台球（含真实四元数滚动 + 落袋下坠动画）
    const activeIds = new Set<string>();
    let targetBallForRing: SimBall | null = null;

    for (const b of state.balls) {
      activeIds.add(b.id);
      let node = this.ballNodes.get(b.id);
      const wx = pxTo3DX(b.x);
      const wz = pxTo3DZ(b.y);

      if (!node) {
        const mat = this.ballMaterials.get(b.color) ?? this.ballMaterials.get('red')!;
        const mesh = new THREE.Mesh(this.ballGeo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.position.set(wx, BALL_R_3D, wz);
        this.scene.add(mesh);
        node = {
          mesh,
          lastX: wx,
          lastZ: wz,
          wasPotted: b.potted,
          dropProgress: b.potted ? 1 : 0,
          pocketTargetX: wx,
          pocketTargetZ: wz,
        };
        this.ballNodes.set(b.id, node);
      }

      if (b.potted) {
        if (!node.wasPotted) {
          node.wasPotted = true;
          node.dropProgress = 0;
          // 找最近的袋口中心作为落袋下坠目标
          let bestDist = Infinity;
          for (const p of POCKETS) {
            const px = pxTo3DX(p.x);
            const pz = pxTo3DZ(p.y);
            const d = Math.hypot(wx - px, wz - pz);
            if (d < bestDist) {
              bestDist = d;
              node.pocketTargetX = px;
              node.pocketTargetZ = pz;
            }
          }
        }
        node.dropProgress = Math.min(1, node.dropProgress + dtSec * 3.8);
        const dp = node.dropProgress;
        node.mesh.position.x = THREE.MathUtils.lerp(node.mesh.position.x, node.pocketTargetX, 0.25);
        node.mesh.position.z = THREE.MathUtils.lerp(node.mesh.position.z, node.pocketTargetZ, 0.25);
        node.mesh.position.y = BALL_R_3D - dp * dp * 0.55;
        node.mesh.visible = dp < 0.96;
      } else {
        if (node.wasPotted) {
          node.wasPotted = false;
          node.dropProgress = 0;
          node.lastX = wx;
          node.lastZ = wz;
        }
        node.mesh.visible = true;
        const dx = wx - node.lastX;
        const dz = wz - node.lastZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.0005 && dist < 1.2) {
          // 球体真实无滑动滚动四元数：旋转轴 = Up(0,1,0) × velocity(dx,0,dz) = (dz, 0, -dx)
          const axis = new THREE.Vector3(dz / dist, 0, -dx / dist);
          const q = new THREE.Quaternion().setFromAxisAngle(axis, dist / BALL_R_3D);
          node.mesh.quaternion.premultiply(q);
        }
        node.mesh.position.set(wx, BALL_R_3D, wz);
        node.lastX = wx;
        node.lastZ = wz;

        if (b.isTarget && !state.isBreakMode) {
          targetBallForRing = b;
        }
      }
    }

    // 清理已不存在的球节点
    for (const [id, node] of this.ballNodes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(node.mesh);
        this.ballNodes.delete(id);
      }
    }

    // 目标球脉动金环（仅在单颗收官/特定残局球型时提示，满桌多红球对局不画多余光环）
    const activeTargetCount = state.balls.filter((b) => b.isTarget && !b.potted).length;
    if (targetBallForRing && activeTargetCount === 1) {
      this.targetRingMesh.visible = true;
      this.targetRingMesh.position.set(
        pxTo3DX(targetBallForRing.x),
        0.008,
        pxTo3DZ(targetBallForRing.y),
      );
      const pulse = 1 + Math.sin(state.timeSec * 5) * 0.14;
      this.targetRingMesh.scale.set(pulse, pulse, 1);
    } else {
      this.targetRingMesh.visible = false;
    }

    // 塞尔比固定落位提示环
    if (state.fixedStopMarker) {
      this.stopMarkerMesh.visible = true;
      this.stopMarkerMesh.position.set(
        pxTo3DX(state.fixedStopMarker.x),
        0.007,
        pxTo3DZ(state.fixedStopMarker.y),
      );
    } else {
      this.stopMarkerMesh.visible = false;
    }

    // 2. D 区 2 分区（D上区 / D下区）覆盖层
    this.dZoneOverlayGroup.visible = state.isBreakMode;
    if (state.isBreakMode) {
      const topMat = this.dZoneBandMeshes.D_TOP.material as THREE.MeshBasicMaterial;
      const botMat = this.dZoneBandMeshes.D_BOT.material as THREE.MeshBasicMaterial;
      const isTop = state.activeDZone === 'D_TOP';
      topMat.opacity = isTop ? 0.36 : 0.12;
      botMat.opacity = isTop ? 0.12 : 0.36;
    }

    // 3. 3D 球杆位置、运杆推拉、出杆前冲与收杆后撤动效
    const cueBall = state.balls.find((b) => b.color === 'cue' && !b.potted);
    if (this.strikeAnimMs > 0) {
      this.strikeAnimMs = Math.max(0, this.strikeAnimMs - dtSec * 1000);
    }

    const anchor = state.cueAnchorPx ?? (cueBall ? { x: cueBall.x, y: cueBall.y } : null);
    if (anchor && (state.showCueAndAim || this.strikeAnimMs > 0)) {
      this.cueGroup.visible = true;
      const cx = pxTo3DX(anchor.x);
      const cz = pxTo3DZ(anchor.y);
      this.cueGroup.position.set(cx, BALL_R_3D, cz);
      // 球杆局部轴沿 -X 向后延伸，旋转使其指向瞄准反方向
      this.cueGroup.rotation.y = -state.aimAngle;

      const retract = state.cueRetractOffset ?? 0;
      const pullback =
        this.strikeAnimMs > 0
          ? -0.04 + (this.strikeAnimMs / 150) * 0.34 + retract
          : 0.03 + state.cuePullbackNorm * 0.58 + retract;
      const innerStick = this.cueGroup.children[0];
      if (innerStick) {
        innerStick.position.x = -pullback;
      }
    } else {
      this.cueGroup.visible = false;
    }

    // 4. 3D 瞄准线、幽灵球与塞尔比一库反射金线
    this.updateAimVisuals(state);

    // 5. 3D 火花粒子更新
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dtSec;
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      s.mesh.position.x += s.vx;
      s.mesh.position.y = Math.max(0.02, s.mesh.position.y + s.vy);
      s.mesh.position.z += s.vz;
      s.vy -= 0.004; // 重力
      s.vx *= 0.96;
      s.vz *= 0.96;
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = s.life / s.maxLife;
    }

    // 6. 3D-POOL 电影级相机平滑跟随与切换
    this.updateCamera(state, cueBall, dtSec);

    // 7. 渲染
    this.renderer.render(this.scene, this.camera);
  }

  private updateAimVisuals(state: Scene3DFrameState): void {
    const g = state.aimGuide;
    const show = state.showCueAndAim && Boolean(g);

    this.aimLine.visible = show;
    this.ghostBallMesh.visible = show;
    this.objectLine.visible = Boolean(show && g?.objectPathEnd);
    this.bounceLine.visible = Boolean(show && g?.cushionBounceEnd);
    this.bounceDiamondMesh.visible = Boolean(show && g?.cushionBounceEnd);

    // 塞尔比被遮挡红色直连提示线
    if (state.showSnookerSightLine && state.showCueAndAim) {
      const cue = state.balls.find((b) => b.color === 'cue' && !b.potted);
      const target = state.balls.find((b) => b.isTarget && !b.potted);
      if (cue && target) {
        this.snookerLine.visible = true;
        this.setLinePoints(
          this.snookerLine,
          pxTo3DX(cue.x),
          BALL_R_3D * 0.9,
          pxTo3DZ(cue.y),
          pxTo3DX(target.x),
          BALL_R_3D * 0.9,
          pxTo3DZ(target.y),
        );
      } else {
        this.snookerLine.visible = false;
      }
    } else {
      this.snookerLine.visible = false;
    }

    if (!show || !g) return;

    const sx = pxTo3DX(g.cueStart.x);
    const sz = pxTo3DZ(g.cueStart.y);
    const ix = pxTo3DX(g.firstImpact.x);
    const iz = pxTo3DZ(g.firstImpact.y);

    (this.aimLine.material as THREE.LineBasicMaterial).color.set(
      g.isBlockedByNonTarget ? '#E11D48' : '#F8FAFC',
    );
    this.setLinePoints(this.aimLine, sx, BALL_R_3D, sz, ix, BALL_R_3D, iz);

    this.ghostBallMesh.position.set(ix, BALL_R_3D, iz);
    (this.ghostBallMesh.material as THREE.MeshBasicMaterial).color.set(
      g.isBlockedByNonTarget ? '#E11D48' : '#E2B857',
    );

    if (g.objectPathEnd && g.hitBallId) {
      const hitBall = state.balls.find((b) => b.id === g.hitBallId);
      if (hitBall) {
        this.setLinePoints(
          this.objectLine,
          pxTo3DX(hitBall.x),
          BALL_R_3D,
          pxTo3DZ(hitBall.y),
          pxTo3DX(g.objectPathEnd.x),
          BALL_R_3D,
          pxTo3DZ(g.objectPathEnd.y),
        );
      }
    }

    if (g.cushionBounceEnd) {
      const bounceColor = g.bounceHitBallId
        ? g.bounceHitIsTarget
          ? '#34D399'
          : '#E11D48'
        : '#E2B857';
      (this.bounceLine.material as THREE.LineBasicMaterial).color.set(bounceColor);
      this.setLinePoints(
        this.bounceLine,
        ix,
        BALL_R_3D,
        iz,
        pxTo3DX(g.cushionBounceEnd.x),
        BALL_R_3D,
        pxTo3DZ(g.cushionBounceEnd.y),
      );
      this.bounceDiamondMesh.position.set(ix, BALL_R_3D * 1.4, iz);
      this.bounceDiamondMesh.rotation.y = state.timeSec * 2.5;
      // 若反弹命中球，将幽灵球移到反弹撞击点，让解球落点一目了然
      if (g.bounceHitBallId) {
        this.ghostBallMesh.position.set(
          pxTo3DX(g.cushionBounceEnd.x),
          BALL_R_3D,
          pxTo3DZ(g.cushionBounceEnd.y),
        );
        (this.ghostBallMesh.material as THREE.MeshBasicMaterial).color.set(bounceColor);
      }
    }
  }

  private updateCamera(
    state: Scene3DFrameState,
    cueBall: SimBall | undefined,
    dtSec: number,
  ): void {
    const targetPos = new THREE.Vector3();
    const targetLook = new THREE.Vector3();

    // 若球在滚动中，无论哪种模式都自动拉升至 3D 广播斜俯视，完整观赏进球与落袋！
    const effectiveMode: CameraMode3D =
      state.cameraMode === 'cue_3d' && (state.isSimulating || !state.showCueAndAim || state.isBreakMode)
        ? 'broadcast_3d'
        : state.cameraMode;

    if (effectiveMode === 'cue_3d' && cueBall) {
      // 经典 3D-POOL 低视角跟杆机位（按 12ft 真实小球比例贴近白球后方）
      const cx = pxTo3DX(cueBall.x);
      const cz = pxTo3DZ(cueBall.y);
      const dirX = Math.cos(state.aimAngle);
      const dirZ = Math.sin(state.aimAngle);

      const backDist = 2.15;
      targetPos.set(
        THREE.MathUtils.clamp(cx - dirX * backDist, -6.2, 6.2),
        1.08,
        THREE.MathUtils.clamp(cz - dirZ * backDist, -4.4, 4.4),
      );
      targetLook.set(cx + dirX * 2.2, 0.05, cz + dirZ * 2.2);
    } else if (effectiveMode === 'top_3d') {
      // 3D 垂直战术俯视（带轻微 3D 景深，看角度最准）
      targetPos.set(0, 7.35, 0.32);
      targetLook.set(0, 0, 0);
    } else {
      // broadcast_3d：经典 3D 斜俯视全场（完美呈现木框、吊灯与全桌球型）
      targetPos.set(0, 5.15, 4.55);
      targetLook.set(0, -0.1, 0.12);
    }

    const lerpAlpha = 1 - Math.exp(-6.5 * dtSec);
    this.camPos.lerp(targetPos, lerpAlpha);
    this.camLookAt.lerp(targetLook, lerpAlpha);

    // 微震屏效果
    const sx = state.shakeIntensity > 0.01 ? (Math.random() - 0.5) * state.shakeIntensity * 0.045 : 0;
    const sy = state.shakeIntensity > 0.01 ? (Math.random() - 0.5) * state.shakeIntensity * 0.045 : 0;

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLookAt);

    // 高空顶视/斜俯视时自动隐藏顶部吊灯实体模型（保留聚光灯照明），彻底避免遮挡球台
    this.lampFixturesGroup.visible = this.camPos.y < 3.2;
  }

  private buildLighting(): void {
    // 午夜球厅环境光
    const hemi = new THREE.HemisphereLight('#47658A', '#0A121C', 0.75);
    this.scene.add(hemi);

    // 三盏经典绿色灯罩台球吊灯 + 暖金聚光灯
    const lampXs = [-2.55, 0, 2.55];
    const shadeMat = new THREE.MeshStandardMaterial({
      color: '#0D5C43',
      roughness: 0.35,
      metalness: 0.25,
      side: THREE.DoubleSide,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#D4A548',
      roughness: 0.25,
      metalness: 0.85,
    });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#FFF4D2' });

    for (const lx of lampXs) {
      const spot = new THREE.SpotLight('#FFE7BA', 24, 16, Math.PI * 0.36, 0.55, 1.35);
      spot.position.set(lx, 3.65, 0);
      spot.target.position.set(lx, 0, 0);
      spot.castShadow = true;
      spot.shadow.mapSize.width = 1024;
      spot.shadow.mapSize.height = 1024;
      spot.shadow.bias = -0.0005;
      this.scene.add(spot, spot.target);

      // 吊灯实体建模（在 3D 低视角里抬头/远处能隐约看到高级球厅感）
      const lampGroup = new THREE.Group();
      lampGroup.position.set(lx, 3.8, 0);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 20, 1, true), shadeMat);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 12), brassMat);
      cap.position.y = 0.16;
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.6, 8), brassMat);
      rod.position.y = 0.95;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), bulbMat);
      bulb.position.y = -0.04;
      lampGroup.add(shade, cap, rod, bulb);
      this.lampFixturesGroup.add(lampGroup);
    }
    this.scene.add(this.lampFixturesGroup);

    // 侧面冷青色霓虹窗补光（契合雨夜窗外红青霓虹视觉）
    const rimCyan = new THREE.DirectionalLight('#38BDF8', 0.35);
    rimCyan.position.set(-5, 3, -4);
    this.scene.add(rimCyan);
  }

  private buildTableGeometry(): void {
    // 1. 球厅深色木地板
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 28),
      new THREE.MeshStandardMaterial({ color: '#0B111A', roughness: 0.85, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.15;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // 2. 高清程序化祖母绿台呢（含纤维质感 + 开球线 + D 区 + 置球点）
    const feltTex = this.createFeltTexture();
    const feltMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(FELT_W, FELT_D),
      new THREE.MeshStandardMaterial({
        map: feltTex,
        roughness: 0.86,
        metalness: 0.02,
      }),
    );
    feltMesh.rotation.x = -Math.PI / 2;
    feltMesh.receiveShadow = true;
    this.scene.add(feltMesh);

    // 3. 老旧英式斯诺克绿呢库边（带轻微粉笔灰磨损纹理 + 斯诺克特有的圆弧进袋口）
    const cushionTex = this.createAgedCushionTexture();
    const cushionMat = new THREE.MeshStandardMaterial({
      map: cushionTex,
      roughness: 0.92,
      metalness: 0.01,
    });
    const cushionH = 0.105;
    const cushionThick = 0.125;
    const cornerGap = 0.20;
    const midGap = 0.23;
    const halfLongLen = FELT_W / 2 - cornerGap - midGap / 2;

    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
    };

    // 斯诺克圆弧袋口端头（取代美式球台的直切尖角）
    const jawNoseGeo = new THREE.CylinderGeometry(cushionThick * 0.5, cushionThick * 0.5, cushionH, 10);
    const addJawNose = (x: number, z: number) => {
      const nose = new THREE.Mesh(jawNoseGeo, cushionMat);
      nose.position.set(x, cushionH / 2, z);
      nose.castShadow = true;
      nose.receiveShadow = true;
      this.scene.add(nose);
    };

    // 上下四段绿库边 + 圆弧袋口端头
    const topZ = -FELT_D / 2 - cushionThick / 2 + 0.015;
    const botZ = FELT_D / 2 + cushionThick / 2 - 0.015;
    const leftSegX = -FELT_W / 2 + cornerGap + halfLongLen / 2;
    const rightSegX = FELT_W / 2 - cornerGap - halfLongLen / 2;
    const segLenInner = halfLongLen - cushionThick * 0.6;

    for (const zPos of [topZ, botZ]) {
      addBox(segLenInner, cushionH, cushionThick, leftSegX, cushionH / 2, zPos, cushionMat);
      addBox(segLenInner, cushionH, cushionThick, rightSegX, cushionH / 2, zPos, cushionMat);
      addJawNose(leftSegX - segLenInner / 2, zPos);
      addJawNose(leftSegX + segLenInner / 2, zPos);
      addJawNose(rightSegX - segLenInner / 2, zPos);
      addJawNose(rightSegX + segLenInner / 2, zPos);
    }

    // 左右两段绿库边 + 圆弧袋口端头
    const shortLen = FELT_D - cornerGap * 2;
    const shortInner = shortLen - cushionThick * 0.6;
    const leftX = -FELT_W / 2 - cushionThick / 2 + 0.015;
    const rightX = FELT_W / 2 + cushionThick / 2 - 0.015;
    for (const xPos of [leftX, rightX]) {
      addBox(cushionThick, cushionH, shortInner, xPos, cushionH / 2, 0, cushionMat);
      addJawNose(xPos, -shortInner / 2);
      addJawNose(xPos, shortInner / 2);
    }

    // 4. 老旧英式斯诺克木框（窄弧顶胡桃/深红木做旧库边，绝无美式宽平边与菱形瞄点！）
    const woodMat = new THREE.MeshStandardMaterial({
      map: this.createWoodTexture(),
      roughness: 0.68,
      metalness: 0.04,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: '#22130B',
      roughness: 0.78,
      metalness: 0.03,
    });
    const railW = 0.24; // 英式 12ft 斯诺克修长实木边
    const railH = 0.155;
    const outerW = FELT_W + cushionThick * 2 + railW * 2;
    const outerD = FELT_D + cushionThick * 2 + railW * 2;

    const topRailZ = -(FELT_D / 2 + cushionThick + railW / 2 - 0.015);
    const botRailZ = FELT_D / 2 + cushionThick + railW / 2 - 0.015;
    const leftRailX = -(FELT_W / 2 + cushionThick + railW / 2 - 0.015);
    const rightRailX = FELT_W / 2 + cushionThick + railW / 2 - 0.015;

    // 弧顶修长木框（底层方梁 + 顶面圆弧收边，还原老式斯诺克扶手手感）
    const addSnookerRailX = (len: number, x: number, z: number) => {
      addBox(len, railH * 0.78, railW, x, railH * 0.36, z, woodMat);
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(railW * 0.48, railW * 0.5, len, 8),
        woodMat,
      );
      crown.rotation.z = Math.PI / 2;
      crown.scale.set(0.32, 1, 1); // 扁圆拱顶（沿局部 X 即世界 Y 压扁）
      crown.position.set(x, railH * 0.74, z);
      crown.castShadow = true;
      crown.receiveShadow = true;
      this.scene.add(crown);
    };

    const addSnookerRailZ = (len: number, x: number, z: number) => {
      addBox(railW, railH * 0.78, len, x, railH * 0.36, z, woodMat);
      const crown = new THREE.Mesh(
        new THREE.CylinderGeometry(railW * 0.48, railW * 0.5, len, 8),
        woodMat,
      );
      crown.rotation.x = Math.PI / 2;
      crown.scale.set(1, 1, 0.32);
      crown.position.set(x, railH * 0.74, z);
      crown.castShadow = true;
      crown.receiveShadow = true;
      this.scene.add(crown);
    };

    // 上下四段修长实木边（在中袋处自然断开，装上老式暗古铜弯角护板）
    const railLongHalf = FELT_W / 2 - 0.18;
    addSnookerRailX(railLongHalf, -(FELT_W / 4 + 0.06), topRailZ);
    addSnookerRailX(railLongHalf, FELT_W / 4 + 0.06, topRailZ);
    addSnookerRailX(railLongHalf, -(FELT_W / 4 + 0.06), botRailZ);
    addSnookerRailX(railLongHalf, FELT_W / 4 + 0.06, botRailZ);

    // 左右两段实木短边
    const railShortLen = FELT_D - 0.12;
    addSnookerRailZ(railShortLen, leftRailX, 0);
    addSnookerRailZ(railShortLen, rightRailX, 0);

    // 老旧深色暗槽压条（贴在木边与绿库交界处，增加年代层次感）
    addBox(outerW - 0.5, 0.03, 0.04, 0, railH * 0.72, topZ - cushionThick * 0.48, darkTrimMat);
    addBox(outerW - 0.5, 0.03, 0.04, 0, railH * 0.72, botZ + cushionThick * 0.48, darkTrimMat);
    addBox(0.04, 0.03, outerD - 0.5, leftX - cushionThick * 0.48, railH * 0.72, 0, darkTrimMat);
    addBox(0.04, 0.03, outerD - 0.5, rightX + cushionThick * 0.48, railH * 0.72, 0, darkTrimMat);

    // 桌底深沉做旧暗红木围板与六条经典斯诺克粗木车花桌腿
    const apronMat = new THREE.MeshStandardMaterial({ color: '#1E110A', roughness: 0.82 });
    addBox(outerW - 0.28, 0.54, outerD - 0.28, 0, -0.29, 0, apronMat);
    for (const lx of [-FELT_W * 0.42, 0, FELT_W * 0.42]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.13, 0.9, 10), apronMat);
        leg.position.set(lx, -0.75, sz * (FELT_D * 0.42));
        this.scene.add(leg);
      }
    }

    // 5. 六个深邃袋洞 + 复古氧化暗古铜外包护角（仅包在外侧木角，台面袋口绝无金色环）
    const holeMat = new THREE.MeshBasicMaterial({ color: '#030508' });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: '#191310',
      roughness: 0.9,
      metalness: 0.04,
    });
    const agedBronzeMat = new THREE.MeshStandardMaterial({
      color: '#4E3D28',
      roughness: 0.62,
      metalness: 0.42,
    });

    for (const p of POCKETS) {
      const px = pxTo3DX(p.x);
      const pz = pxTo3DZ(p.y);
      const pr = p.radius * WORLD_SCALE * 1.02;

      // 深邃黑色袋洞（与台呢齐平向下凹陷）
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr * 0.86, 0.38, 20), holeMat);
      hole.position.set(px, -0.185, pz);
      this.scene.add(hole);

      // 袋洞内侧极细磨损暗皮口（无金色环）
      const liner = new THREE.Mesh(new THREE.RingGeometry(pr * 0.95, pr * 1.06, 20), leatherMat);
      liner.rotation.x = -Math.PI / 2;
      liner.position.set(px, 0.004, pz);
      this.scene.add(liner);

      // 外侧木框处的复古暗古铜弧形护板（中空环形外包角，绝不遮挡袋洞，也绝无金色环）
      const rInner = pr + 0.02;
      const rOuter = pr + 0.19;
      let angStart = 0;
      let angEnd = Math.PI;
      if (p.id === 'TL') {
        angStart = Math.PI * 0.85;
        angEnd = Math.PI * 1.65;
      } else if (p.id === 'TR') {
        angStart = Math.PI * 1.35;
        angEnd = Math.PI * 2.15;
      } else if (p.id === 'BR') {
        angStart = -Math.PI * 0.15;
        angEnd = Math.PI * 0.65;
      } else if (p.id === 'BL') {
        angStart = Math.PI * 0.35;
        angEnd = Math.PI * 1.15;
      } else if (p.id === 'TM') {
        angStart = Math.PI * 1.1;
        angEnd = Math.PI * 1.9;
      } else {
        angStart = Math.PI * 0.1;
        angEnd = Math.PI * 0.9;
      }

      const arcShape = new THREE.Shape();
      arcShape.absarc(0, 0, rOuter, angStart, angEnd, false);
      arcShape.absarc(0, 0, rInner, angEnd, angStart, true);
      arcShape.closePath();

      const plateGeo = new THREE.ExtrudeGeometry(arcShape, {
        depth: railH * 0.82,
        bevelEnabled: false,
        curveSegments: 10,
      });
      // ExtrudeGeometry 沿 +Z 挤出；绕 X 旋转 +PI/2 后，原 2D (x, y) 映射到世界 (x, z)，挤出深度向下
      plateGeo.rotateX(Math.PI / 2);

      const plate = new THREE.Mesh(plateGeo, agedBronzeMat);
      plate.position.set(px, railH * 0.84, pz);
      plate.castShadow = true;
      plate.receiveShadow = true;
      this.scene.add(plate);
    }
  }

  private buildBallMaterials(): void {
    const colors: Array<BallColor | 'cue'> = [
      'cue',
      'red',
      'yellow',
      'green',
      'brown',
      'blue',
      'pink',
      'black',
    ];

    for (const c of colors) {
      if (c === 'cue') {
        const tex = this.createSpottedCueTexture();
        this.ballMaterials.set(
          c,
          new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.32,
            metalness: 0.04,
            flatShading: false,
          }),
        );
      } else {
        this.ballMaterials.set(
          c,
          new THREE.MeshStandardMaterial({
            color: BALL_PALETTE[c].main,
            roughness: 0.34,
            metalness: 0.05,
            flatShading: false,
          }),
        );
      }
    }
  }

  private buildCueStick(): void {
    const stick = new THREE.Group();
    // 球杆整体朝 -X 延伸（皮头在 -BALL_R_3D 附近），略微抬起 6.5° 跨过木框
    const pivot = new THREE.Group();
    pivot.rotation.z = -0.11; // 尾端抬高

    const addSeg = (rFront: number, rBack: number, len: number, xCenter: number, color: string, metal = 0.05) => {
      const geo = new THREE.CylinderGeometry(rFront, rBack, len, 14);
      geo.rotateZ(Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: metal });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.x = xCenter;
      mesh.castShadow = true;
      pivot.add(mesh);
    };

    // 更修长纤细的职业英式斯诺克 58 英寸球杆（总长 ≈ 4.2 单位，极细 9mm 杆头）
    const tipStart = -BALL_R_3D - 0.015;
    addSeg(0.0085, 0.0085, 0.020, tipStart - 0.010, '#38BDF8', 0.05); // 9mm 蓝巧粉皮头
    addSeg(0.009, 0.0095, 0.048, tipStart - 0.044, '#B88D44', 0.78); // 细长黄铜先角
    addSeg(0.0095, 0.0185, 2.35, tipStart - 0.068 - 1.175, '#D9B680', 0.04); // 修长梣木前节
    addSeg(0.0185, 0.027, 1.75, tipStart - 2.418 - 0.875, '#1D120C', 0.08); // 修长黑檀后把
    addSeg(0.027, 0.0275, 0.036, tipStart - 4.168 - 0.018, '#A67D3B', 0.75); // 暗铜尾环

    stick.add(pivot);
    this.cueGroup.add(stick);
    this.cueGroup.visible = false;
    this.scene.add(this.cueGroup);
  }

  private buildDZoneOverlay(): { D_TOP: THREE.Mesh; D_BOT: THREE.Mesh } {
    const dRadius3D = D_RADIUS * WORLD_SCALE;
    const baulkX3D = pxTo3DX(BAULK_X);
    const dCenterZ3D = pxTo3DZ(D_CENTER_Y);

    const makeBand = (zMinFrac: number, zMaxFrac: number, color: string) => {
      const shape = new THREE.Shape();
      const steps = 20;
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= steps; i++) {
        const yFrac = zMinFrac + (zMaxFrac - zMinFrac) * (i / steps);
        const clamped = Math.max(-1, Math.min(1, yFrac));
        const xOff = -Math.sqrt(Math.max(0, 1 - clamped * clamped)) * dRadius3D;
        pts.push(new THREE.Vector2(xOff, clamped * dRadius3D));
      }
      shape.moveTo(0, zMinFrac * dRadius3D);
      for (const p of pts) shape.lineTo(p.x, p.y);
      shape.lineTo(0, zMaxFrac * dRadius3D);
      shape.closePath();

      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.25,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      mesh.position.set(baulkX3D, 0.006, dCenterZ3D);
      this.dZoneOverlayGroup.add(mesh);
      return mesh;
    };

    return {
      D_TOP: makeBand(-1, 0, '#34D399'),
      D_BOT: makeBand(0, 1, '#38BDF8'),
    };
  }

  private createFeltTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    // 16-bit 像素棋盘格色阶台呢（匹配雨夜球厅像素画风）
    const colors = ['#15634B', '#11543F', '#0E4937', '#0B3C2D'];
    for (let y = 0; y < 128; y += 2) {
      for (let x = 0; x < 256; x += 2) {
        const dx = (x - 128) / 128;
        const dy = (y - 64) / 64;
        const dist = Math.hypot(dx * 0.85, dy);
        const checker = ((x >> 1) + (y >> 1)) & 1;
        const idx = Math.min(3, Math.max(0, Math.floor(dist * 2.4 + checker * 0.45)));
        ctx.fillStyle = colors[idx];
        ctx.fillRect(x, y, 2, 2);
      }
    }

    // 严格按 12ft × 6ft 官方比例绘制开球线（20.64%）、D 区（半径 16.43%）与置球点（0.50 / 0.75 / 0.909）
    const bx = Math.round(BAULK_X_NORM * 256);
    const dy = 64;
    const dr = Math.round(D_RADIUS_NORM * 128);

    ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
    ctx.fillRect(bx, 0, 1, 128);

    ctx.strokeStyle = 'rgba(241, 245, 249, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(bx, dy, dr, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();

    // 官方置球点（绿/棕/黄 + 蓝 0.50 / 粉 0.75 / 黑 0.909）
    for (const nx of [OFFICIAL_COLOR_SPOTS.blue.x, OFFICIAL_COLOR_SPOTS.pink.x, OFFICIAL_COLOR_SPOTS.black.x]) {
      ctx.fillRect(Math.round(nx * 256) - 1, dy - 1, 2, 2);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createAgedCushionTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    const palette = ['#0B3D2E', '#093427', '#0E4836', '#082E22'];
    for (let y = 0; y < 32; y += 2) {
      for (let x = 0; x < 128; x += 2) {
        const hash = (x * 13 + y * 29) % 17;
        ctx.fillStyle = palette[hash % palette.length];
        ctx.fillRect(x, y, 2, 2);
      }
    }
    // 淡淡的老球厅巧克粉擦痕与磨损灰点
    ctx.fillStyle = 'rgba(186, 230, 253, 0.07)';
    for (let i = 0; i < 45; i++) {
      const x = (i * 37) % 124;
      const y = (i * 19) % 28;
      ctx.fillRect(x, y, 4, 2);
    }
    // 底部与顶部的做旧暗压边
    ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    ctx.fillRect(0, 0, 128, 3);
    ctx.fillRect(0, 29, 128, 3);

    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createWoodTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    // 做旧深胡桃/陈年红木像素色板（沉稳、带岁月包浆与细微划痕，绝非崭新美式亮棕）
    const palette = ['#2F1B12', '#26150E', '#3A2217', '#1E100A'];
    for (let y = 0; y < 32; y += 2) {
      for (let x = 0; x < 128; x += 4) {
        const wave = Math.floor(Math.sin((x + y * 2) * 0.12) * 1.5);
        const idx = Math.abs(Math.floor(y / 4) + wave + ((x * 7 + y * 5) % 3 === 0 ? 1 : 0)) % palette.length;
        ctx.fillStyle = palette[idx];
        ctx.fillRect(x, y, 4, 2);
      }
    }
    // 老球台边缘细微磨损与深色包浆斑驳
    for (let i = 0; i < 36; i++) {
      const x = (i * 23) % 122;
      const y = (i * 11) % 28;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(98, 66, 44, 0.28)' : 'rgba(10, 5, 3, 0.38)';
      ctx.fillRect(x, y, i % 2 === 0 ? 6 : 3, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createSpottedCueTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 32;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#F6F4EE';
    ctx.fillRect(0, 0, 64, 32);

    ctx.fillStyle = '#DC2626';
    const dots = [
      [16, 16],
      [32, 16],
      [48, 16],
      [0, 16],
      [32, 4],
      [32, 28],
    ];
    for (const [x, y] of dots) {
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createLine(color: string, opacity: number): THREE.Line {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    line.visible = false;
    return line;
  }

  private setLinePoints(
    line: THREE.Line,
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
  ): void {
    const pos = line.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, x1, y1, z1);
    pos.setXYZ(1, x2, y2, z2);
    pos.needsUpdate = true;
  }

  dispose(): void {
    this.disposed = true;
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
