import type { BallColor, SoundManagerAPI } from '../shared/types';

interface ManifestVariant {
  path: string;
}

interface ManifestEvent {
  id: string;
  kind?: string;
  variants: ManifestVariant[];
  gain_db?: number;
  pitch_cents?: number;
  cooldown_ms?: number;
  max_instances?: number;
  loop?: boolean;
}

interface AudioManifest {
  events?: Record<string, ManifestEvent>;
}

const PRELOAD_CORE_EVENTS = [
  'cue.strike.soft',
  'cue.strike.medium',
  'cue.strike.hard',
  'cue.strike.power',
  'cue.backswing',
  'ball.hit.soft',
  'ball.hit.medium',
  'ball.hit.hard',
  'ball.hit.smash',
  'rail.hit.soft',
  'rail.hit.medium',
  'rail.hit.hard',
  'pocket.corner.medium',
  'pocket.middle.medium',
];

function clamp01(x: number): number {
  return Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0.5;
}

function triTier(x: number): 'soft' | 'medium' | 'hard' {
  return x < 0.28 ? 'soft' : x < 0.67 ? 'medium' : 'hard';
}

/**
 * 午夜 147 — 48kHz 真音效与《负一层》配乐管理器（成员 B 维护）
 *
 * - 完整遵循 assets/audio/午夜147_音效与配乐/AI使用指南.md 与 runtime/router.mjs 规范；
 * - 短碰撞 WAV 使用 Web Audio AudioBuffer 零延迟预解码播放，支持：
 *   1. shuffle-no-repeat 变体轮换（连撞不机械重复）
 *   2. pitch_cents 随机微调音高 + gain_db 官方建议增益
 *   3. cooldown_ms 限流防爆音
 *   4. 按击球/碰撞速度自动切档（feather/soft/medium/hard/power/smash）
 * - 长循环配乐（music.late / music.rain）与环境音（amb.basement / amb.rain）采用 HTMLAudio 流式循环播放。
 */
class SnookerSoundManager implements SoundManagerAPI {
  private ctx: AudioContext | null = null;
  private muted = false;
  private bgmEnabled = true;
  private manifest: AudioManifest | null = null;
  private initPromise: Promise<void> | null = null;
  private bufferCache = new Map<string, Promise<AudioBuffer | null>>();
  private shuffleBags = new Map<string, { bag: number[]; last: number }>();
  private lastPlayedAt = new Map<string, number>();

  private bgmAudio: HTMLAudioElement | null = null;
  private ambAudio: HTMLAudioElement | null = null;
  private currentBgmId: 'music.late' | 'music.rain' | null = null;
  private currentAmbId: 'amb.basement' | 'amb.rain' | null = null;
  private pendingAutoplayStart = false;
  private basePath = '/assets/audio/';

  async init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = (async () => {
      try {
        const res = await fetch(`${this.basePath}manifest.json`);
        if (res.ok) {
          this.manifest = (await res.json()) as AudioManifest;
        }
      } catch {
        this.manifest = null;
      }
    })();
    return this.initPromise;
  }

  /** 必须在首次用户点击/按键后调用，解锁浏览器音频并预解码高频台球撞击声 */
  unlockAndStartAmbience(): void {
    const ctx = this.ensureContext();
    if (ctx && this.manifest?.events) {
      for (const id of PRELOAD_CORE_EVENTS) {
        const ev = this.manifest.events[id];
        if (!ev?.variants) continue;
        for (const v of ev.variants) {
          void this.loadBuffer(v.path);
        }
      }
    }
    if (this.bgmEnabled && !this.muted) {
      if (!this.bgmAudio) {
        this.playBgm(this.currentBgmId ?? 'music.late');
      } else if (this.bgmAudio.paused) {
        void this.bgmAudio.play().catch(() => {});
      }
      if (!this.ambAudio) {
        this.playAmbience(this.currentAmbId ?? 'amb.basement');
      } else if (this.ambAudio.paused) {
        void this.ambAudio.play().catch(() => {});
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private encodeAssetUrl(relPath: string): string {
    const encoded = relPath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    return `${this.basePath}${encoded}`;
  }

  private loadBuffer(relPath: string): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(relPath);
    if (cached) return cached;

    const ctx = this.ensureContext();
    if (!ctx) return Promise.resolve(null);

    const task = fetch(this.encodeAssetUrl(relPath))
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
      .catch(() => null);

    this.bufferCache.set(relPath, task);
    return task;
  }

  private pickVariantIndex(id: string, count: number): number {
    if (count <= 1) return 0;
    const state = this.shuffleBags.get(id) ?? { bag: [], last: -1 };
    if (state.bag.length === 0) {
      const bag = Array.from({ length: count }, (_, i) => i);
      for (let i = count - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (bag[count - 1] === state.last) {
        [bag[0], bag[count - 1]] = [bag[count - 1], bag[0]];
      }
      state.bag = bag;
    }
    const idx = state.bag.pop()!;
    state.last = idx;
    this.shuffleBags.set(id, state);
    return idx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.bgmAudio) this.bgmAudio.muted = muted || !this.bgmEnabled;
    if (this.ambAudio) this.ambAudio.muted = muted || !this.bgmEnabled;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setBgmEnabled(enabled: boolean): void {
    this.bgmEnabled = enabled;
    if (this.bgmAudio) {
      this.bgmAudio.muted = this.muted || !enabled;
      if (enabled && !this.muted && this.bgmAudio.paused) {
        void this.bgmAudio.play().catch(() => {});
      }
    } else if (enabled && !this.muted) {
      this.playBgm(this.currentBgmId ?? 'music.late');
    }
    if (this.ambAudio) {
      this.ambAudio.muted = this.muted || !enabled;
      if (enabled && !this.muted && this.ambAudio.paused) {
        void this.ambAudio.play().catch(() => {});
      }
    } else if (enabled && !this.muted) {
      this.playAmbience(this.currentAmbId ?? 'amb.basement');
    }
  }

  isBgmEnabled(): boolean {
    return this.bgmEnabled;
  }

  playBgm(id: 'music.late' | 'music.rain'): void {
    this.currentBgmId = id;
    const ev = this.manifest?.events?.[id];
    if (!ev?.variants?.length) {
      this.pendingAutoplayStart = true;
      void this.init().then(() => {
        if (this.pendingAutoplayStart && this.bgmEnabled && !this.muted) {
          this.pendingAutoplayStart = false;
          this.playBgm(id);
        }
      });
      return;
    }
    const url = this.encodeAssetUrl(ev.variants[0].path);
    if (this.bgmAudio) {
      this.bgmAudio.pause();
    }
    const audio = new Audio(url);
    audio.loop = true;
    const dbGain = ev.gain_db ? Math.pow(10, ev.gain_db / 20) : 1;
    audio.volume = Math.max(0.05, Math.min(0.42, 0.24 * dbGain));
    audio.muted = this.muted || !this.bgmEnabled;
    this.bgmAudio = audio;
    void audio.play().catch(() => {});
  }

  playAmbience(id: 'amb.basement' | 'amb.rain'): void {
    this.currentAmbId = id;
    const ev = this.manifest?.events?.[id];
    if (!ev?.variants?.length) return;
    const url = this.encodeAssetUrl(ev.variants[0].path);
    if (this.ambAudio) {
      this.ambAudio.pause();
    }
    const audio = new Audio(url);
    audio.loop = true;
    const dbGain = ev.gain_db ? Math.pow(10, ev.gain_db / 20) : 1;
    audio.volume = Math.max(0.04, Math.min(0.35, 0.22 * dbGain));
    audio.muted = this.muted || !this.bgmEnabled;
    this.ambAudio = audio;
    void audio.play().catch(() => {});
  }

  /** 按真实击球力度 (0~1) 自动选档播放皮头击白球实录音 */
  playStrike(power01: number): void {
    const x = clamp01(power01);
    const id =
      x < 0.15
        ? 'cue.strike.feather'
        : x <= 0.4
          ? 'cue.strike.soft'
          : x < 0.7
            ? 'cue.strike.medium'
            : x < 0.9
              ? 'cue.strike.hard'
              : 'cue.strike.power';
    this.playSfx(id, Math.max(0.45, x));
  }

  /** 按真实撞击法向速度 (0~1) 自动选档播放球碰球实录音 */
  playBallHit(speed01: number): void {
    const x = clamp01(speed01);
    if (x < 0.02) return;
    const id =
      x < 0.1
        ? 'ball.hit.kiss'
        : x < 0.3
          ? 'ball.hit.soft'
          : x < 0.62
            ? 'ball.hit.medium'
            : x < 0.85
              ? 'ball.hit.hard'
              : 'ball.hit.smash';
    this.playSfx(id, Math.max(0.3, x));
  }

  /** 按碰库速度 (0~1) 自动选档播放库边反弹实录音 */
  playRailHit(speed01: number, isJaw = false): void {
    const x = clamp01(speed01);
    if (x < 0.02) return;
    const id = isJaw ? 'rail.jaw' : `rail.hit.${triTier(x)}`;
    this.playSfx(id, Math.max(0.32, x));
  }

  /** 区分角袋/中袋与入袋速度播放真实落袋声 */
  playPocket(isCorner: boolean, speed01 = 0.55): void {
    const x = clamp01(speed01);
    const id = `pocket.${isCorner ? 'corner' : 'middle'}.${triTier(x)}`;
    this.playSfx(id, Math.max(0.55, x));
  }

  /** 播放官方 7 球种得分提示音 */
  playScore(color: BallColor): void {
    this.playSfx(`score.${color}`, 0.72);
  }

  /** 播放精确斯诺克犯规与 4~7 分罚分提示音 */
  playFoul(foulReason?: string, foulPoints = 4): void {
    if (foulReason?.includes('白球落袋')) {
      this.playSfx('foul.scratch', 0.85);
    } else if (foulReason?.includes('未碰到')) {
      this.playSfx('foul.no_contact', 0.85);
    } else if (foulReason?.includes('先碰')) {
      this.playSfx('foul.wrong_first', 0.85);
    } else if (foulReason?.includes('误进')) {
      this.playSfx('foul.wrong_pot', 0.85);
    } else {
      this.playSfx('foul.generic', 0.85);
    }

    const clampedPts = Math.max(4, Math.min(7, Math.round(foulPoints)));
    window.setTimeout(() => {
      this.playSfx(`decider.penalty${clampedPts}`, 0.65);
    }, 180);
  }

  playSfx(eventId: string, intensity = 0.75): void {
    if (this.muted) return;

    const ev = this.manifest?.events?.[eventId];
    if (!ev?.variants?.length) {
      this.playSynthFallback(eventId, intensity);
      return;
    }

    // 冷却限流（按 manifest.json 的 cooldown_ms 防止 15 红炸堆同时爆音）
    const nowMs = performance.now();
    const cd = ev.cooldown_ms ?? 35;
    const prev = this.lastPlayedAt.get(eventId) ?? -Infinity;
    if (nowMs - prev < cd) return;
    this.lastPlayedAt.set(eventId, nowMs);

    const idx = this.pickVariantIndex(eventId, ev.variants.length);
    const variant = ev.variants[idx];
    const ctx = this.ensureContext();
    if (!ctx) return;

    void this.loadBuffer(variant.path).then((buf) => {
      if (!buf || this.muted) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;

      // 应用 manifest.json 规定的微幅随机音高偏移（pitch_cents）
      if (ev.pitch_cents) {
        const cents = (Math.random() * 2 - 1) * ev.pitch_cents;
        src.playbackRate.value = Math.pow(2, cents / 1200);
      }

      const gainNode = ctx.createGain();
      const dbGain = ev.gain_db ? Math.pow(10, ev.gain_db / 20) : 1;
      const vol = Math.max(0.06, Math.min(1.15, dbGain * (0.45 + 0.55 * clamp01(intensity))));
      gainNode.gain.value = vol;

      src.connect(gainNode).connect(ctx.destination);
      src.start();
    });
  }

  private playSynthFallback(eventId: string, intensity: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = Math.max(0.05, Math.min(0.35, intensity * 0.28));

    if (eventId.startsWith('cue.strike')) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240 + intensity * 120, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.065);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
      return;
    }

    if (eventId.startsWith('ball.hit')) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1650 + Math.random() * 220, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.045);
      gain.gain.setValueAtTime(vol * 0.85, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
      return;
    }

    if (eventId.startsWith('rail.')) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
      gain.gain.setValueAtTime(vol * 0.75, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    }
  }
}

export const soundManager = new SnookerSoundManager();
