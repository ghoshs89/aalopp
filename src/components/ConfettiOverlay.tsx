"use client";

import { useEffect, useRef } from "react";

export type ConfettiIntensity = "puzzle" | "sessionDone";

const PALETTE = [
  "#d6b97e",
  "#7fa87e",
  "#b4cfb1",
  "#e6e1d5",
  "#dfb874",
  "#d98a7c",
  "#7fb3c8",
  "#a997c9",
  "#82ba9d",
];

type Particle = {
  originX: number;
  originY: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  swayAmp: number;
  swayFreq: number;
  swayPhase: number;
  rot0: number;
  spinSpeed: number;
  flipPhase: number;
  flipSpeed: number;
  delay: number;
  life: number;
  size: number;
  aspect: number;
  color: string;
  shape: number;
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeParticles(seed: number, intensity: ConfettiIntensity): Particle[] {
  const rng = mulberry32(seed);
  const count = intensity === "sessionDone" ? 110 : 68;
  return Array.from({ length: count }, (_, idx) => {
    const wave = intensity === "sessionDone" && idx >= count / 2 ? 1 : 0;
    const emitter = idx % 3;
    const originX = emitter === 0 ? 0.16 + rng() * 0.12 : emitter === 1 ? 0.72 + rng() * 0.12 : 0.4 + rng() * 0.2;
    const originY = wave === 1 ? 0.12 + rng() * 0.14 : emitter === 2 ? 0.26 + rng() * 0.08 : 0.34 + rng() * 0.1;
    const vx = emitter === 0 ? 0.14 + rng() * 0.46 : emitter === 1 ? -(0.14 + rng() * 0.46) : (rng() - 0.5) * 0.78;
    const vy = wave === 1 ? -(0.32 + rng() * 0.42) : -(0.52 + rng() * 0.54);
    const delay = wave === 1 ? 0.34 + rng() * 0.26 : rng() * 0.16;
    const life = intensity === "sessionDone" ? 2.1 + rng() * 0.9 : 1.8 + rng() * 0.7;
    const roll = rng();
    const shape = roll < 0.52 ? 0 : roll < 0.72 ? 1 : roll < 0.88 ? 2 : 3;
    return {
      originX,
      originY,
      vx,
      vy,
      gravity: 0.88 + rng() * 0.42,
      drag: 1.15 + rng() * 0.75,
      swayAmp: 0.015 + rng() * 0.032,
      swayFreq: 4.2 + rng() * 4.5,
      swayPhase: rng() * Math.PI * 2,
      rot0: rng() * 360,
      spinSpeed: (rng() > 0.5 ? 1 : -1) * (120 + rng() * 240),
      flipPhase: rng() * Math.PI * 2,
      flipSpeed: 5.5 + rng() * 6.5,
      delay,
      life,
      size: 7.5 + rng() * 6.5,
      aspect: 1.25 + rng() * 0.85,
      color: PALETTE[Math.floor(rng() * PALETTE.length)],
      shape,
    };
  });
}

export function ConfettiOverlay({
  burstId,
  intensity,
  visible,
}: {
  burstId: number;
  intensity: ConfettiIntensity;
  visible: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!visible || burstId <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const particles = makeParticles(burstId * 7919 + (intensity === "sessionDone" ? 31 : 0), intensity);
    const totalDuration = Math.max(...particles.map((p) => p.delay + p.life));
    let raf = 0;
    let start = 0;

    const draw = (ts: number) => {
      if (start === 0) start = ts;
      const elapsed = (ts - start) / 1000;
      const dpr = window.devicePixelRatio || 1;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (elapsed >= totalDuration) {
        ctx.clearRect(0, 0, w, h);
        return;
      }

      for (const p of particles) {
        const t = elapsed - p.delay;
        if (t <= 0 || t >= p.life) continue;
        const progress = t / p.life;
        const dragIntegral = p.drag > 0.001 ? (1 - Math.exp(-p.drag * t)) / p.drag : t;
        const sway = p.swayAmp * Math.sin(p.swayFreq * t + p.swayPhase) * (Math.min(progress, 0.35) / 0.35);
        const nx = p.originX + p.vx * dragIntegral + sway;
        const ny = p.originY + p.vy * dragIntegral + 0.5 * p.gravity * t * t;
        if (ny > 1.15 || nx < -0.15 || nx > 1.15) continue;

        const alpha = Math.min(1, progress / 0.05) * Math.min(1, (1 - progress) / 0.28);
        if (alpha <= 0.01) continue;

        const flipY = p.shape === 1 ? 1 : Math.max(0.22, Math.abs(Math.cos(p.flipPhase + p.flipSpeed * t)));
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(nx * w, ny * h);
        ctx.rotate(((p.rot0 + p.spinSpeed * t) * Math.PI) / 180);
        ctx.scale(1, flipY);
        ctx.fillStyle = p.color;

        if (p.shape === 0) {
          const rw = p.size * p.aspect;
          const rh = p.size * 0.55;
          ctx.beginPath();
          ctx.roundRect(-rw / 2, -rh / 2, rw, rh, rh * 0.35);
          ctx.fill();
        } else if (p.shape === 1) {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 2) {
          const outer = p.size * 0.65;
          const inner = outer * 0.44;
          ctx.beginPath();
          for (let pt = 0; pt < 10; pt++) {
            const r = pt % 2 === 0 ? outer : inner;
            const ang = -Math.PI / 2 + (pt * Math.PI) / 5;
            const px = Math.cos(ang) * r;
            const py = Math.sin(ang) * r;
            if (pt === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          const rx = p.size * 0.48;
          const ry = p.size * 0.66;
          ctx.beginPath();
          ctx.moveTo(0, -ry);
          ctx.lineTo(rx, 0);
          ctx.lineTo(0, ry);
          ctx.lineTo(-rx, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      raf = window.requestAnimationFrame(draw);
    };

    raf = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(raf);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [burstId, intensity, visible]);

  if (!visible || burstId <= 0) return null;
  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-50 size-full" />;
}
