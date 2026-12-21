// BINGO celebration: a confetti burst from just below the middle of the screen that flies up
// past the top, then flutters down and out through the bottom. Plus a synthesized "pop".
// No dependencies, no audio files.

const COLORS = ["#ff4fa3", "#c6f432", "#8b5cf6", "#ffffff", "#ffd23f", "#3ee0d0"];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  spin: number;
  tilt: number;
  tiltSpeed: number;
  sway: number;
  maxFall: number;
  color: string;
}

/** One burst. `at` is the horizontal origin as a fraction of the screen width (default: middle). */
export function confetti({ at = 0.5 }: { at?: number } = {}): void {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    pointerEvents: "none",
    zIndex: "9999",
  });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = window.innerWidth;
  const H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.scale(dpr, dpr);

  const k = H / 800; // scale speeds to the screen height
  const originX = W * at;
  const originY = H * 0.62;
  const pieces: Piece[] = Array.from({ length: 170 }, () => {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.5; // mostly upwards, fanned out
    const speed = (17 + Math.random() * 15) * k;
    return {
      x: originX + (Math.random() - 0.5) * 30,
      y: originY + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed * (W < 600 ? 0.75 : 1.1),
      vy: Math.sin(angle) * speed,
      w: 6 + Math.random() * 6,
      h: 9 + Math.random() * 9,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.35,
      tilt: Math.random() * Math.PI * 2,
      tiltSpeed: 0.08 + Math.random() * 0.12,
      sway: Math.random() * Math.PI * 2,
      maxFall: (2.2 + Math.random() * 2.6) * k,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
    };
  });

  const gravity = 0.42 * k;
  let last = performance.now();
  const started = last;

  function frame(now: number) {
    const dt = Math.min(2.5, (now - last) / (1000 / 60)); // in 60fps frames
    last = now;
    ctx!.clearRect(0, 0, W, H);
    let alive = 0;
    for (const p of pieces) {
      p.vy += gravity * dt;
      p.vx *= Math.pow(0.97, dt);
      if (p.vy > p.maxFall) p.vy = p.maxFall; // flutter: falling confetti is slow
      p.sway += 0.06 * dt;
      p.x += (p.vx + (p.vy > 0 ? Math.sin(p.sway) * 1.2 * k : 0)) * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      p.tilt += p.tiltSpeed * dt;
      if (p.y < H + 30) alive++;
      if (p.y < -40 || p.y > H + 30) continue; // off screen (above it: still on its way up)
      ctx!.save();
      ctx!.translate(p.x, p.y);
      ctx!.rotate(p.rot);
      ctx!.scale(1, Math.cos(p.tilt)); // paper flipping in 3D
      ctx!.fillStyle = p.color;
      ctx!.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx!.restore();
    }
    if (alive > 0 && now - started < 9000) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}

/**
 * One pop and confetti burst per line called, a beat apart, as if BINGO were hit that many times.
 * Each burst starts a little left or right of the middle. Returns when the last burst starts (ms).
 */
export function celebrate(times: number): number {
  const n = Math.max(1, Math.min(times, 6)); // up to 6 bursts keeps phones smooth
  const GAP = 380;
  for (let i = 0; i < n; i++) {
    const at = i === 0 ? 0.5 : 0.5 + (Math.random() - 0.5) * 0.3;
    window.setTimeout(() => {
      popSound();
      confetti({ at });
    }, i * GAP);
  }
  return (n - 1) * GAP;
}

let audio: AudioContext | null = null;

/** A confetti-cannon pop: low thump, a bright burst of noise, then a few paper crackles. */
export function popSound(): void {
  if (typeof window === "undefined") return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  audio ??= new AC();
  const ac = audio;
  if (ac.state === "suspended") void ac.resume();
  const t = ac.currentTime;
  const out = ac.createGain();
  out.gain.value = 0.55;
  out.connect(ac.destination);

  const noise = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.5), ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  // Thump
  const osc = ac.createOscillator();
  const og = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(170, t);
  osc.frequency.exponentialRampToValueAtTime(45, t + 0.13);
  og.gain.setValueAtTime(0.9, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  osc.connect(og).connect(out);
  osc.start(t);
  osc.stop(t + 0.18);

  // Pop
  burst(ac, noise, out, t, 0.2, 1800, "bandpass", 1);

  // Crackles as the confetti spreads
  for (let i = 0; i < 7; i++) {
    burst(ac, noise, out, t + 0.06 + Math.random() * 0.35, 0.025, 3500 + Math.random() * 3000, "highpass", 0.18);
  }
}

function burst(
  ac: AudioContext,
  buffer: AudioBuffer,
  out: AudioNode,
  at: number,
  length: number,
  freq: number,
  type: BiquadFilterType,
  level: number,
) {
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = 0.8;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(level, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  src.connect(filter).connect(g).connect(out);
  src.start(at, Math.random() * 0.2);
  src.stop(at + length + 0.02);
}
