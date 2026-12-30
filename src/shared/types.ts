/**
 * 午夜 147 (Midnight 147) — 两人模块间唯一通信契约（Single Source of Truth, v0.7）
 *
 * 维护规则：
 * - 成员 A（核心引擎/卡牌/UI）与成员 B（2D物理/球桌舞台/音效）严格按本契约对接。
 * - 禁止私自破坏或删除已有字段；如需新增字段，先同步并在 main 合并。
 */

// ============================================================================
// 1. 基础枚举与阶段状态
// ============================================================================

export type CharacterId = 'wuyize' | 'trump' | 'higgins' | 'selby';

export type BallColor =
  | 'red'
  | 'yellow'
  | 'green'
  | 'brown'
  | 'blue'
  | 'pink'
  | 'black';

export type CardBallType = 'red' | 'color' | 'any' | 'defense' | 'chalk';

export type ActionTag =
  | 'basic'
  | 'light'
  | 'long'
  | 'bank'
  | 'thin'
  | 'stun'
  | 'power'
  | 'burst'
  | 'snooker'
  | 'defense'
  | 'same_pocket'
  | 'switch_pocket'
  | 'called_pocket'
  | 'low_spin'
  | 'position'
  | 'combo'
  | 'focus'
  | 'shield'
  | 'convert';

export type RelicSlot = 'tip' | 'shaft' | 'butt' | 'chalk' | 'glove' | 'charm';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'forbidden';

/** 每关固定的先后手配置 */
export type StageOrder = 'player_break' | 'player_second';

/** 对手角色立绘形态：第一形态站立持杆 / 第二形态垂头丧气坐姿 */
export type OpponentForm = 'standing' | 'dejected';

/** 游戏全局大阶段（v0.7 完整状态机） */
export type GamePhase =
  | 'TITLE'
  | 'CHAR_SELECT'
  | 'OPENING_BREAK'          // 先手开球方：D上/下区按空格自动开球（无进球，保持两种固定球型）
  | 'OPPONENT_BREAK_RUN'     // 玩家开球后：对手上手连打约7组红彩演播（实时扣血，第8红失误留机会）
  | 'OPENING_SECOND_SHOT'    // 后手方第一杆 / 对手开球后直接给玩家上手机会
  | 'PLAYER_OPPORTUNITY_SHOT'// 对手失误或对手开球后：玩家在当前台面打机会球（打进弹3张半透明牌）
  | 'BATTLE_CARD'            // 斯诺克卡牌对战环节（台面正中半透明3选1卡牌）
  | 'FINISHER_SHOT'          // 对手第二形态：第 1~3 次固定球型真实物理斩杀杆
  | 'SELBY_DEFENSE_ANIM'     // 塞尔比未打进：白球固定停位 + 塞尔比做斯诺克演出
  | 'SELBY_ESCAPE_SHOT'      // 塞尔比斯诺克后：玩家真实物理解球（解到/没解到）
  | 'REWARD'                 // 战后三选一选牌/遗物
  | 'BRANCH_SELECT'          // 角色 A/B 分支抉择
  | 'VICTORY'
  | 'DEFEAT';

export type ShowcasePresetId =
  | 'stage1_break'
  | 'stage2_second'
  | 'stage1_finisher'
  | 'selby_overscore'
  | 'selby_forced_defeat';

// ============================================================================
// 2. 开球方（先手）D区划分与 6 分支契约
// ============================================================================

/** D区底层离散划分（玩家视觉自由拖动，同区域等效） */
export type DZoneRegion = 'D_TOP' | 'D_MID' | 'D_BOT';

/** 力度离散档位 */
export type BreakPowerTier = 'SOFT_MED' | 'POWER';

/** 九宫格打点离散归类 */
export type CueTipCategory = 'CENTER_TOP' | 'LOW_SPIN' | 'SIDE_SPIN';

/** 严格不超过 6 个开球分支 */
export type BreakBranchId =
  | 'BRK_01' // 教科书顶库防守
  | 'BRK_02' // 暴力炸堆强攻
  | 'BRK_03' // 左翼加塞控局
  | 'BRK_04' // 右翼薄切偷袭
  | 'BRK_05' // 贴球堆斯诺克开局
  | 'BRK_06'; // 常规沉稳开球

export interface BreakShotResult {
  dZone: DZoneRegion;
  powerPercent: number;      // 0~100
  powerTier: BreakPowerTier;
  tipX: number;              // -1 | 0 | 1（九宫格横坐标：左/中/右）
  tipY: number;              // -1 | 0 | 1（九宫格纵坐标：高/中/低）
  tipCategory: CueTipCategory;
  branchId: BreakBranchId;
  branchTitle: string;
  summaryText: string;
}

// ============================================================================
// 3. 真实物理击打请求与回调（成员 A <-> 成员 B）
// ============================================================================

export type PhysicsShotMode =
  | 'break_free'         // 先手开球：D上/下区按空格自动开球
  | 'second_aim_only'    // 后手第一杆：仅瞄准，锁死力度
  | 'player_opportunity' // 承接当前真实台面（不重置球型）：对手失误/开球后玩家打机会红球
  | 'finisher_shot'      // 常规/塞尔比 1~3 次递增固定球型斩杀杆
  | 'selby_escape';      // 塞尔比斯诺克防守后：玩家真实物理解球

export type FixedShotPresetId =
  | 'stage2_second_open'
  | 'stage1_fin_1' | 'stage1_fin_2' | 'stage1_fin_3'
  | 'stage2_fin_1' | 'stage2_fin_2' | 'stage2_fin_3'
  | 'selby_fin_1'  | 'selby_fin_2'  | 'selby_fin_3'
  | 'selby_escape_1' | 'selby_escape_2';

export interface PhysicsShotRequest {
  requestId: string;
  mode: PhysicsShotMode;
  /** break_free 时可为空，其余模式必填 */
  presetId?: FixedShotPresetId;
  stageIndex: 1 | 2 | 3;
  /** 第几次斩杀/超分（1=简单, 2=中等, 3=较难） */
  attemptIndex?: 1 | 2 | 3;
  title: string;
  hintText: string;
  /** 后手模式必须为 true：禁用力度条与打点器，仅允许瞄准 */
  lockPowerAndSpin: boolean;
  /** 塞尔比超分斩杀杆未打进后，白球需要归位的固定归一化坐标 (0~1) */
  fixedCueStopPos?: { x: number; y: number };
}

export interface PhysicsShotResult {
  requestId: string;
  mode: PhysicsShotMode;
  presetId?: FixedShotPresetId;
  /** 先手开球模式专用结果 */
  breakResult?: BreakShotResult;
  /** 后手首杆 / 斩杀杆：是否打进合法目标球 */
  potted: boolean;
  /** 塞尔比解球专用：白球是否首次合法撞击到目标红球 */
  escaped: boolean;
  /** 是否发生斯诺克犯规（白球落袋 / 空杆 / 先碰非目标球 / 误进非目标球） */
  foul: boolean;
  /** 真实斯诺克得分（红1/黄2/绿3/棕4/蓝5/粉6/黑7），用于扣减对手血量 */
  pointsScored: number;
  /** 真实斯诺克犯规罚分（最低4分，最高7分），用于扣减玩家自身血量 */
  foulPoints: number;
  /** 斯诺克犯规具体原因（无犯规时为空） */
  foulReason?: string;
  /** 玩家血量变化（犯规时扣自身血量，为负数，如 -4 ~ -7） */
  playerHpDelta: number;
  /** 对手血量变化（得分时扣对手血量，为负数，如 -1 ~ -7） */
  enemyHpDelta: number;
  /** 实际碰到的第一颗球（便于调试与战报复盘） */
  firstHitBall?: BallColor | null;
  /** 白球最终停驻归一化坐标 */
  cueBallFinalPos?: { x: number; y: number };
  summaryText: string;
}

// ============================================================================
// 4. 球桌脚本演出指令（成员 A -> 成员 B）
// ============================================================================

export type TableAnimType =
  | 'opponent_break'        // 对手先手开球：开球后直接留给玩家上手机会
  | 'opponent_break_run'    // 玩家开球无进球后：对手连打7组红彩+第8红失误演播
  | 'pot_direct'
  | 'pot_light'
  | 'pot_long'
  | 'pot_bank'
  | 'pot_thin'
  | 'pot_power'
  | 'pot_double'
  | 'defense_safety'
  | 'defense_snooker'
  | 'chalk_buff'
  | 'enemy_attack'
  | 'enemy_foul'
  | 'selby_snooker_defense' // 塞尔比未进后：白球定格 + 塞尔比做一杆斯诺克防守
  | 'forced_defeat_combo';  // 第 3 次失手后：对手不可阻挡清台必杀动画

export interface TableAnimCommand {
  id: string;
  animType: TableAnimType;
  ballColor?: BallColor;
  popupText?: string;
  subText?: string;
  isCrit?: boolean;
  /** 塞尔比防守演出对应的下一套解球球型 ID */
  targetEscapePresetId?: 'selby_escape_1' | 'selby_escape_2';
  /** 对手连续7组红彩演播所对应的开球区（保证严格承接 D_TOP / D_BOT 固定球型） */
  breakZone?: DZoneRegion;
  /** 建议时长（ms），默认 650ms，成员 B 需在结束后触发 onAnimComplete */
  durationMs?: number;
}

// ============================================================================
// 5. 斩杀 / 塞尔比超分状态快照 & 卡牌 UI 快照（成员 A 内部/UI 共享）
// ============================================================================

export interface FinisherStatus {
  /** 本关已触发「可一次攻击击败」的次数（0~3） */
  attemptCount: 0 | 1 | 2 | 3;
  maxAttempts: 3;
  /** 是否为马克·塞尔比专属「超分」机制 */
  isSelbyBoss: boolean;
  /** 塞尔比解球成功后，本回合是否拥有「利用卡牌直接击败塞尔比的机会」 */
  selbyCardKillOpportunity: boolean;
  /** 是否已进入第 3 次失手后的必败代码状态 */
  forcedDefeatMode: boolean;
}

export interface DamageBreakdown {
  baseValue: number;
  comboMult: number;
  techMult: number;
  relicMult: number;
  bonusDamage: number;
  pierceDamage: number;
  finalDamage: number;
  shieldGain: number;
  healGain: number;
  focusGain: number;
  summaryLine: string;
}

export interface CardView {
  instanceId: string;
  cardId: string;
  name: string;
  cost: number;
  ballType: CardBallType;
  tags: ActionTag[];
  plainDesc: string;
  detailDesc?: string;
  previewDamage?: number;
  previewShield?: number;
  previewFocus?: number;
  playable: boolean;
  disabledReason?: string;
  highlightGold?: boolean;
  exhaust?: boolean;
}

export interface RelicView {
  id: string;
  name: string;
  slot: RelicSlot;
  rarity: Rarity;
  plainDesc: string;
  detailDesc: string;
  upgraded?: boolean;
  triggeredThisTurn?: boolean;
}

export interface SkillView {
  key: 'Q' | 'E';
  name: string;
  focusCost: number;
  plainDesc: string;
  usable: boolean;
  usedThisBattle?: boolean;
}

export interface ColorBallOptionView {
  color: Exclude<BallColor, 'red'>;
  label: string;
  points: number;
  plainEffect: string;
  previewDamage: number;
  previewShield?: number;
  previewHeal?: number;
  recommended?: boolean;
}

export interface GameSnapshot {
  phase: GamePhase;
  runStage: {
    stageIndex: 1 | 2 | 3;
    totalStages: 3;
    stageOrder: StageOrder;
    activeOpeningBranch?: string;
    venueName: string;
    clockText: string;
    coins: number;
  };
  player: {
    id: CharacterId;
    name: string;
    nickname: string;
    hp: number;
    maxHp: number;
    shield: number;
    maxShield: number;
    focus: number;
    maxFocus: number;
    ap: number;
    maxAp: number;
    branch?: 'A' | 'B';
    isDownPose: boolean;
  };
  enemy: {
    id: string;
    name: string;
    title: string;
    hp: number;
    maxHp: number;
    shield: number;
    lethalThreshold: number;
    form: OpponentForm;
    intentText: string;
    intentDamage?: number;
    intentShield?: number;
    isSnookered: boolean;
    snookerStacks: number;
    traitName?: string;
  };
  finisher: FinisherStatus;
  tableState: {
    redsLeft: number;
    needColor: boolean;
    comboCount: number;
    comboMult: number;
    tableTags: ActionTag[];
    tableTagLabels: string[];
    colorOptions: ColorBallOptionView[];
  };
  hand: CardView[];
  drawPileCount: number;
  discardPileCount: number;
  skills: {
    Q: SkillView;
    E: SkillView;
  };
  relics: RelicView[];
  lastBreakdown?: DamageBreakdown;
  lastAnim?: TableAnimCommand;
  pendingShot?: PhysicsShotRequest;
  battleLog: string[];
}

export type UIAction =
  | { type: 'START_GAME' }
  | { type: 'SELECT_CHAR'; charId: CharacterId }
  | { type: 'PLAY_CARD'; instanceId: string }
  | { type: 'CHOOSE_COLOR_BALL'; color: Exclude<BallColor, 'red'> }
  | { type: 'USE_SKILL_Q' }
  | { type: 'USE_SKILL_E' }
  | { type: 'END_TURN' }
  | { type: 'PICK_REWARD'; rewardId: string; kind: 'card' | 'relic' }
  | { type: 'SKIP_REWARD' }
  | { type: 'PICK_BRANCH'; branch: 'A' | 'B' }
  | { type: 'COMPLETE_ANIM'; animId: string }
  | { type: 'COMPLETE_PHYSICS_SHOT'; result: PhysicsShotResult }
  | { type: 'RESTART_RUN' }
  | { type: 'JUMP_SHOWCASE'; preset: ShowcasePresetId };

// ============================================================================
// 6. 成员 B 对外暴露的组件与音频契约（供 App.tsx 装配）
// ============================================================================

export interface TableStageProps {
  phase: GamePhase;
  redsLeft: number;
  tableTagLabels?: string[];
  lastAnim?: TableAnimCommand;
  pendingShot?: PhysicsShotRequest;
  /** 玩家打进上手机会球后，在 3D 球桌正中半透明浮现的 3 张可选卡牌（能看清背后球型） */
  overlayCards?: CardView[];
  onPickOverlayCard?: (card: CardView) => void;
  /** 对手连续围球演播中，每进一颗球实时回调得分与球色（用于实时扣玩家血量） */
  onOpponentScoreTick?: (points: number, ballColor: BallColor, breakTotal: number) => void;
  onAnimComplete: (animId: string) => void;
  onShotComplete: (result: PhysicsShotResult) => void;
}

export interface SoundManagerAPI {
  init(): Promise<void>;
  playBgm(id: 'music.late' | 'music.rain'): void;
  playAmbience(id: 'amb.basement' | 'amb.rain'): void;
  playSfx(eventId: string): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
}
