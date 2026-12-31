import type {
  GameSnapshot,
  PhysicsShotRequest,
  TableAnimCommand,
} from './types';

/**
 * 午夜 147 (v0.7) — 并行开发 Mock 数据
 * 供成员 A（/?dev=ui）和成员 B（/?dev=table）独立调试使用
 */

export const MOCK_BREAK_SHOT_REQUEST: PhysicsShotRequest = {
  requestId: 'req_break_stage1',
  mode: 'break_free',
  stageIndex: 1,
  title: '第 1 关 · 先手开球（D 区自由摆球）',
  hintText: '在 D 区内拖动白球定位，调整下方力度与九宫格打点后出杆（归类至 6 个开球分支）',
  lockPowerAndSpin: false,
};

export const MOCK_SECOND_SHOT_REQUEST: PhysicsShotRequest = {
  requestId: 'req_second_stage2',
  mode: 'second_aim_only',
  presetId: 'stage2_second_open',
  stageIndex: 2,
  title: '第 2 关 · 后手第一杆（仅瞄准）',
  hintText: '后手接球：力度与打点已锁定，仅可移动鼠标瞄准方向并点击出杆！',
  lockPowerAndSpin: true,
};

export const MOCK_FINISHER_SHOT_REQUEST: PhysicsShotRequest = {
  requestId: 'req_fin_random_1',
  mode: 'finisher_shot',
  finisherLayoutId: 'random',
  stageIndex: 1,
  attemptIndex: 1,
  title: '一杆致胜 · 随机球型挑战',
  hintText: '系统已从一杆致胜球型库（10 种球型）中随机为你抽取决胜球型，打进目标球直接获胜！',
  lockPowerAndSpin: false,
};

export const MOCK_SELBY_FINISHER_REQUEST: PhysicsShotRequest = {
  requestId: 'req_fin_selby_1',
  mode: 'finisher_shot',
  presetId: 'selby_fin_1',
  stageIndex: 3,
  attemptIndex: 1,
  title: '马克·塞尔比 · 超分第 1 杆',
  hintText: '塞尔比进入超分状态！打进即胜；若失手，白球将停在固定位并遭遇塞尔比斯诺克防守！',
  lockPowerAndSpin: false,
  fixedCueStopPos: { x: 0.34, y: 0.56 },
};

export const MOCK_SELBY_ESCAPE_REQUEST: PhysicsShotRequest = {
  requestId: 'req_escape_selby_1',
  mode: 'selby_escape',
  presetId: 'selby_escape_1',
  stageIndex: 3,
  attemptIndex: 1,
  title: '斯诺克解球 · 一库解红球',
  hintText: '塞尔比把白球藏在了黑球后！利用上库反弹首次碰到红球即解球成功，获得卡牌直杀机会！',
  lockPowerAndSpin: false,
};

export const MOCK_CARD_ANIM: TableAnimCommand = {
  id: 'anim_mock_01',
  animType: 'pot_direct',
  ballColor: 'red',
  popupText: '-32',
  subText: '连击 ×1.50',
  durationMs: 650,
};

export const MOCK_GAME_SNAPSHOT: GameSnapshot = {
  phase: 'BATTLE_CARD',
  runStage: {
    stageIndex: 1,
    totalStages: 3,
    stageOrder: 'player_break',
    activeOpeningBranch: 'BRK_02 · 暴力炸堆强攻',
    venueName: '雨夜球厅',
    clockText: '23:47',
    coins: 30,
  },
  player: {
    id: 'wuyize',
    name: '吴宜泽',
    nickname: '破晓',
    hp: 94,
    maxHp: 100,
    shield: 8,
    maxShield: 40,
    focus: 45,
    maxFocus: 100,
    ap: 3,
    maxAp: 3,
    isDownPose: false,
  },
  enemy: {
    id: 'selby',
    name: '马克·塞尔比',
    title: '守夜人',
    hp: 30,
    maxHp: 180,
    shield: 0,
    lethalThreshold: 30,
    form: 'dejected',
    intentText: '超分受压中',
    isSnookered: false,
    snookerStacks: 0,
    traitName: '超分斯诺克防守',
  },
  finisher: {
    attemptCount: 1,
    maxAttempts: 3,
    isSelbyBoss: true,
    selbyCardKillOpportunity: false,
    forcedDefeatMode: false,
  },
  tableState: {
    redsLeft: 6,
    needColor: false,
    comboCount: 1,
    comboMult: 1.25,
    tableTags: ['basic', 'long'],
    tableTagLabels: ['近袋直球', '长台机会'],
    colorOptions: [],
  },
  hand: [
    {
      instanceId: 'c1',
      cardId: 'push_red',
      name: '稳健推红',
      cost: 1,
      ballType: 'red',
      tags: ['basic'],
      plainDesc: '进红球造成基础伤，开启选彩，+8 专注。',
      previewDamage: 16,
      previewFocus: 8,
      playable: true,
    },
    {
      instanceId: 'c2',
      cardId: 'safety_baulk',
      name: '薄擦回顶库',
      cost: 1,
      ballType: 'defense',
      tags: ['defense'],
      plainDesc: '获得 10 点护盾，安全送回白球。',
      previewShield: 10,
      playable: true,
    },
  ],
  drawPileCount: 6,
  discardPileCount: 2,
  skills: {
    Q: {
      key: 'Q',
      name: '晨线',
      focusCost: 25,
      plainDesc: '下 2 张进攻牌自动走位成功，每次返 5 专注。',
      usable: true,
    },
    E: {
      key: 'E',
      name: '天亮之前',
      focusCost: 80,
      plainDesc: '高倍率终结爆发一击。',
      usable: false,
    },
  },
  relics: [
    {
      id: 'old_counter',
      name: '老旧计分器',
      slot: 'charm',
      rarity: 'epic',
      plainDesc: '每打出 3 张红球牌，连击倍率起点 +0.10。',
      detailDesc: '最多叠加至 +0.30。',
    },
  ],
  battleLog: ['开球触发【暴力炸堆强攻】：精力 +1，专注 +15'],
};
