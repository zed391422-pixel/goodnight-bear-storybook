import { STORY_META } from '../data/storyData.js';

/**
 * 温和童书风声音管理器：
 * - 手势解锁 Web Audio API 与 HTML5 Audio
 * - 背景晚安摇篮曲（支持淡入淡出、播片自动静音暂停、退片自动恢复）
 * - 魔法星光音效 + 低延迟 Web Audio 轻脆手绘风交互音效
 */
export class SoundManager {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.bgmEnabled = true;
    this.bgmTemporarilyDuck = false;
    this.targetBgmVolume = 0.24;
    this.fadeTimer = null;

    this.bgmAudio = new Audio(STORY_META.bgmUrl);
    this.bgmAudio.loop = true;
    this.bgmAudio.preload = 'none';
    this.bgmAudio.volume = 0;

    this.magicSfx = new Audio(STORY_META.magicBloomSfxUrl);
    this.magicSfx.preload = 'metadata';
    this.magicSfx.volume = 0.55;
  }

  async unlockAndStartBgm() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore resume failure in headless environments
      }
    }
    this.unlocked = true;

    this.playMagicBloom(0.42);
    if (this.bgmEnabled) {
      await this.startBgm();
    }
  }

  async startBgm() {
    if (!this.unlocked) return;
    try {
      await this.bgmAudio.play();
      this._fadeBgmTo(this.targetBgmVolume, 900);
    } catch {
      // Browser autoplay restriction fallback
    }
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = enabled;
    if (!this.unlocked) return;
    if (enabled && !this.bgmTemporarilyDuck) {
      this.startBgm();
    } else {
      this._fadeBgmTo(0, 350, () => {
        this.bgmAudio.pause();
      });
    }
  }

  duckBgmForVideo() {
    this.bgmTemporarilyDuck = true;
    if (!this.bgmAudio.paused) {
      this._fadeBgmTo(0, 450, () => {
        this.bgmAudio.pause();
      });
    }
  }

  restoreBgmAfterVideo() {
    this.bgmTemporarilyDuck = false;
    if (this.bgmEnabled && this.unlocked) {
      this.startBgm();
    }
  }

  pauseForHidden() {
    if (!this.bgmAudio.paused) {
      this.bgmAudio.pause();
    }
  }

  resumeFromHidden() {
    if (this.unlocked && this.bgmEnabled && !this.bgmTemporarilyDuck) {
      this.startBgm();
    }
  }

  _fadeBgmTo(target, durationMs = 450, onDone) {
    if (this.fadeTimer) {
      cancelAnimationFrame(this.fadeTimer);
      this.fadeTimer = null;
    }
    const startVol = this.bgmAudio.volume;
    const startTime = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - startTime) / Math.max(1, durationMs));
      const eased = t * (2 - t);
      this.bgmAudio.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * eased));
      if (t < 1) {
        this.fadeTimer = requestAnimationFrame(step);
      } else {
        this.fadeTimer = null;
        if (onDone) onDone();
      }
    };
    this.fadeTimer = requestAnimationFrame(step);
  }

  playMagicBloom(volume = 0.55) {
    if (!this.bgmEnabled) return;
    try {
      const clone = this.magicSfx.cloneNode();
      clone.volume = volume;
      clone.play().catch(() => {});
    } catch {
      this._playToneSequence([523.25, 659.25, 783.99, 1046.5], 0.075, 'triangle', 0.08);
    }
  }

  playLampToggle(isMoonlightMode) {
    if (isMoonlightMode) {
      this._playToneSequence([587.33, 698.46, 880.0], 0.09, 'sine', 0.09);
    } else {
      this._playToneSequence([440.0, 554.37, 659.25], 0.08, 'triangle', 0.09);
    }
  }

  playClockChime() {
    // Playful wooden tick-tock followed by warm celesta sparkle
    this._playWoodTick(0);
    this._playWoodTick(0.14);
    setTimeout(() => {
      this._playToneSequence([783.99, 987.77, 1174.66], 0.085, 'sine', 0.085);
    }, 240);
  }

  playPageFlip() {
    if (!this.ctx || !this.bgmEnabled) return;
    const now = this.ctx.currentTime;
    // Soft cotton-paper brush noise
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.12);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.22;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(2600, now + 0.11);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);

    this._playToneSequence([659.25, 783.99], 0.055, 'sine', 0.045);
  }

  playStarUnlock() {
    this._playToneSequence([523.25, 659.25, 783.99, 1046.5, 1318.5], 0.085, 'triangle', 0.09);
  }

  playBubblePop() {
    this._playToneSequence([587.33, 783.99, 987.77, 1318.5], 0.06, 'sine', 0.085);
  }

  playJumpHop() {
    if (!this.ctx || !this.bgmEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.13);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playCapeFanfare() {
    this._playToneSequence([523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98], 0.08, 'triangle', 0.1);
  }

  playBookUnfold() {
    this.playPageFlip();
    setTimeout(() => {
      this._playToneSequence([392.0, 523.25, 659.25, 783.99, 1046.5], 0.07, 'sine', 0.075);
    }, 110);
  }

  playFoamSquirt() {
    if (!this.ctx || !this.bgmEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.14);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
    this._playToneSequence([783.99, 1046.5, 1318.5], 0.045, 'triangle', 0.065);
  }

  playBrushScrub() {
    if (!this.ctx || !this.bgmEnabled) return;
    const now = this.ctx.currentTime;
    if (this._lastScrubAt && now - this._lastScrubAt < 0.095) return;
    this._lastScrubAt = now;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.08);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const env = Math.sin((i / bufferSize) * Math.PI);
      data[i] = (Math.random() * 2 - 1) * env * 0.2;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900 + Math.random() * 750, now);
    filter.Q.value = 1.9;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }

  playMonsterAway() {
    this._playToneSequence([587.33, 783.99, 1046.5, 1396.91], 0.065, 'sine', 0.095);
  }

  playVictoryFanfare() {
    this._playToneSequence([523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0], 0.075, 'triangle', 0.105);
  }

  _playWoodTick(delaySec) {
    if (!this.ctx || !this.bgmEnabled) return;
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(delaySec > 0 ? 740 : 920, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);

    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  _playToneSequence(freqs, stepSec, waveType = 'sine', peakGain = 0.08) {
    if (!this.ctx || !this.bgmEnabled) return;
    const base = this.ctx.currentTime;
    freqs.forEach((freq, idx) => {
      const start = base + idx * stepSec;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = waveType;
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peakGain, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.45);
    });
  }
}
