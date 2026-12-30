import type { SoundManagerAPI } from '../shared/types';

interface ManifestVariant {
  path: string;
}

interface ManifestEvent {
  variants?: ManifestVariant[];
  gain_db?: number;
  loop?: boolean;
}

interface AudioManifest {
  events?: Record<string, ManifestEvent>;
}

/**
 * 午夜 147 — 音频管理器（成员 B 负责）
 *
 * 1. 自动尝试加载 public/assets/audio/manifest.json（对接现成 697 个真实音效包）；
 * 2. 若资源尚未拷入 public/assets/audio/，自动优雅降级为 Web Audio API 合成清脆台球声效，
 *    保证开发与试玩阶段始终有真实手感反馈且零报错。
 */
class SnookerSoundManager implements SoundManagerAPI {
  private ctx: AudioContext | null = null;
  private muted = false;
  private manifest: AudioManifest | null = null;
  private initialized = false;
  private bgmAudio: HTMLAudioElement | null = null;
  private ambAudio: HTMLAudioElement | null = null;
  private basePath = '/assets/audio/';

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    try {
      const res = await fetch(`${this.basePath}manifest.json`);
      if (res.ok) {
        this.manifest = (await res.json()) as AudioManifest;
      }
    } catch {
      // 音频包未拷入时静默回退到 Web Audio 合成音
      this.manifest = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.bgmAudio) this.bgmAudio.muted = muted;
    if (this.ambAudio) this.ambAudio.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  playBgm(id: 'music.late' | 'music.rain'): void {
    if (!this.manifest?.events?.[id]?.variants?.length) return;
    const path = this.manifest.events[id].variants![0].path;
    if (this.bgmAudio) {
      this.bgmAudio.pause();
    }
    const audio = new Audio(`${this.basePath}${path}`);
    audio.loop = true;
    audio.volume = 0.25;
    audio.muted = this.muted;
    this.bgmAudio = audio;
    void audio.play().catch(() => {});
  }

  playAmbience(id: 'amb.basement' | 'amb.rain'): void {
    if (!this.manifest?.events?.[id]?.variants?.length) return;
    const path = this.manifest.events[id].variants![0].path;
    if (this.ambAudio) {
      this.ambAudio.pause();
    }
    const audio = new Audio(`${this.basePath}${path}`);
    audio.loop = true;
    audio.volume = 0.22;
    audio.muted = this.muted;
    this.ambAudio = audio;
    void audio.play().catch(() => {});
  }

  playSfx(eventId: string, intensity = 0.7): void {
    if (this.muted) return;

    // 优先播放真实音频包里的对应事件
    const ev = this.manifest?.events?.[eventId];
    if (ev?.variants && ev.variants.length > 0) {
      const pick = ev.variants[Math.floor(Math.random() * ev.variants.length)];
      const audio = new Audio(`${this.basePath}${pick.path}`);
      const gainLinear = ev.gain_db ? Math.pow(10, ev.gain_db / 20) : 1;
      audio.volume = Math.max(0.05, Math.min(1, gainLinear * Math.max(0.35, intensity)));
      void audio.play().catch(() => {
        this.playSynthFallback(eventId, intensity);
      });
      return;
    }

    this.playSynthFallback(eventId, intensity);
  }

  private playSynthFallback(eventId: string, intensity: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = Math.max(0.06, Math.min(0.45, intensity * 0.35));

    if (eventId.startsWith('cue.strike')) {
      // 清脆皮头击打声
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

    if (eventId.startsWith('ball.hit') || eventId.startsWith('ball.cut')) {
      // 酚醛树脂台球高频清脆撞击声
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(1650 + Math.random() * 250, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.045);
      osc2.frequency.setValueAtTime(3200, now);
      osc2.frequency.exponentialRampToValueAtTime(1100, now + 0.03);
      gain.gain.setValueAtTime(vol * 0.9, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.06);
      osc2.stop(now + 0.06);
      return;
    }

    if (eventId.startsWith('rail.hit')) {
      // 库边沉闷低频反弹声
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
      gain.gain.setValueAtTime(vol * 0.8, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
      return;
    }

    if (eventId.startsWith('pocket.')) {
      // 进袋滚动 + 落网声
      [0, 0.075, 0.14].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220 - idx * 35, now + offset);
        osc.frequency.exponentialRampToValueAtTime(85, now + offset + 0.07);
        gain.gain.setValueAtTime(vol * (0.8 - idx * 0.2), now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.08);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.09);
      });
      return;
    }

    if (eventId.startsWith('result.win') || eventId.startsWith('escape.success')) {
      // 胜利/解球成功柔和金色双音
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.18, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.28);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.3);
      });
      return;
    }

    if (eventId.startsWith('foul') || eventId.startsWith('player.miss')) {
      // 犯规/失手低沉提示音
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(115, now + 0.22);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    }
  }
}

export const soundManager = new SnookerSoundManager();
