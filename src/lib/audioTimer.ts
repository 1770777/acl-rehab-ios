type CueType = 'start' | 'hold' | 'rest' | 'tick' | 'complete';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
}

let audioCtx: AudioContext | null = null;
let wakeLock: WakeLockSentinelLike | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  return audioCtx;
}

/**
 * 必须在用户点击手势事件内调用，用于解锁 iOS Safari 的音频播放限制。
 */
export async function unlockAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.01);
    return true;
  } catch {
    return false;
  }
}

export function playCue(type: CueType, muted: boolean): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const playTone = (freq: number, offset: number, duration: number, peak = 0.14) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + duration + 0.02);
    };

    if (type === 'start' || type === 'hold') {
      playTone(660, 0, 0.14, 0.15);
    } else if (type === 'rest') {
      playTone(440, 0, 0.16, 0.12);
    } else if (type === 'tick') {
      playTone(540, 0, 0.06, 0.07);
    } else if (type === 'complete') {
      playTone(587.33, 0, 0.14, 0.15);
      playTone(880, 0.15, 0.24, 0.16);
    }
  } catch {
    // 静音或浏览器限制下静默跳过
  }

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    if (type === 'complete') {
      navigator.vibrate([60, 40, 90]);
    } else if (type === 'hold' || type === 'rest') {
      navigator.vibrate(35);
    }
  }
}

export async function acquireWakeLock(): Promise<boolean> {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
  };
  if (!nav.wakeLock) return false;
  try {
    wakeLock = await nav.wakeLock.request('screen');
    return true;
  } catch {
    return false;
  }
}

export async function releaseWakeLock(): Promise<void> {
  if (!wakeLock) return;
  try {
    if (!wakeLock.released) {
      await wakeLock.release();
    }
  } catch {
    // ignore release failures
  } finally {
    wakeLock = null;
  }
}
