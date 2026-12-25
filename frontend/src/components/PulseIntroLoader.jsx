import React, { useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';

// Module-level flag: plays on every fresh page load/refresh of "/",
// but skips when returning to "/" via in-app React Router navigation.
let introPlayedThisLoad = false;

const PulseIntroLoader = ({ onComplete }) => {
  const { isDark } = useTheme();
  const canvasRef = useRef(null);
  const [visible, setVisible] = useState(() => {
    if (introPlayedThisLoad) return false;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return true;
  });
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!visible) {
      introPlayedThisLoad = true;
      onComplete?.();
      return;
    }

    introPlayedThisLoad = true;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) {
      setVisible(false);
      document.body.style.overflow = prevOverflow;
      onComplete?.();
      return;
    }

    let rafId = null;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // 3D particle swarm forming a converging orbital hyperspace tunnel -> sphere
    const PARTICLE_COUNT = 320;
    const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / PARTICLE_COUNT);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const spread = 1.6 + (i % 7) * 0.28;
      return {
        sx: Math.sin(phi) * Math.cos(theta),
        sy: Math.sin(phi) * Math.sin(theta),
        sz: Math.cos(phi),
        spread,
        hue: i % 3 === 0 ? 'amber' : 'cyan',
        size: 1.0 + (i % 3) * 0.6,
      };
    });

    // 3 tilted 3D gyroscope rings
    const rings = [
      { tiltX: 1.05, tiltZ: 0.25, speed: 1.6, color: 'amber', scale: 1.0 },
      { tiltX: 0.55, tiltZ: -0.75, speed: -2.0, color: 'cyan', scale: 1.18 },
      { tiltX: -0.85, tiltZ: 0.9, speed: 1.35, color: 'indigo', scale: 1.36 },
    ];

    const DURATION_LOAD = 1500; // ms
    const DURATION_EXIT = 650;  // ms
    const TOTAL = DURATION_LOAD + DURATION_EXIT;
    const startTime = performance.now();
    let triggeredExit = false;

    const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
    const easeInCubic = (x) => x * x * x;

    const render = (now) => {
      const elapsed = now - startTime;
      const pLoad = Math.min(1, elapsed / DURATION_LOAD);
      const pExit = elapsed > DURATION_LOAD ? Math.min(1, (elapsed - DURATION_LOAD) / DURATION_EXIT) : 0;

      const pct = Math.min(100, Math.round(easeOutExpo(pLoad) * 100));
      setProgress(pct);

      if (elapsed >= DURATION_LOAD && !triggeredExit) {
        triggeredExit = true;
        setExiting(true);
        onComplete?.();
      }

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const baseR = Math.min(width, height) * 0.21;
      const warpOut = easeInCubic(pExit);
      const radiusNow = baseR * (1 + warpOut * 4.2);
      const rotY = elapsed * 0.0018 + warpOut * 1.4;
      const rotX = 0.28 + Math.sin(elapsed * 0.001) * 0.14;

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      // Subtle central ambient pulse glow
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, baseR * (1.8 + warpOut * 2.5));
      if (isDark) {
        glow.addColorStop(0, `rgba(251, 191, 36, ${0.22 * (1 - warpOut)})`);
        glow.addColorStop(0.45, `rgba(56, 189, 248, ${0.14 * (1 - warpOut)})`);
        glow.addColorStop(1, 'rgba(6, 11, 24, 0)');
      } else {
        glow.addColorStop(0, `rgba(99, 102, 241, ${0.28 * (1 - warpOut)})`);
        glow.addColorStop(0.5, `rgba(255, 255, 255, ${0.25 * (1 - warpOut)})`);
        glow.addColorStop(1, 'rgba(223, 229, 245, 0)');
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * (1.8 + warpOut * 2.5), 0, Math.PI * 2);
      ctx.fill();

      // 3D Converging Particle Sphere (hyperspace -> crisp globe -> blast past camera!)
      const assemble = easeOutExpo(pLoad);
      for (const pt of particles) {
        const distFactor = 1 + (1 - assemble) * pt.spread + warpOut * 3.8;
        const px = pt.sx * radiusNow * distFactor;
        const py = pt.sy * radiusNow * distFactor;
        const pz = pt.sz * radiusNow * distFactor;

        const x1 = px * cosY + pz * sinY;
        const z1 = -px * sinY + pz * cosY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;

        const fov = 620;
        const persp = fov / (fov + z2 + 120);
        const sx = cx + x1 * persp;
        const sy = cy + y2 * persp;
        const alpha = Math.max(0.08, Math.min(0.95, persp * 0.85)) * (1 - warpOut);

        ctx.fillStyle = isDark
          ? pt.hue === 'amber'
            ? `rgba(251, 191, 36, ${alpha})`
            : `rgba(125, 211, 252, ${alpha})`
          : pt.hue === 'amber'
          ? `rgba(61, 57, 105, ${alpha})`
          : `rgba(255, 255, 255, ${alpha})`;

        const s = pt.size * persp * (1 + warpOut * 1.8);
        ctx.fillRect(sx - s * 0.5, sy - s * 0.5, s * 1.3, s * 1.3);
      }

      // 3 Tilt-Gyroscope Orbital 3D Rings
      for (const ring of rings) {
        const r = radiusNow * ring.scale * (0.45 + assemble * 0.55);
        const angle = elapsed * 0.0012 * ring.speed;
        const steps = 64;

        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          let x = Math.cos(a) * r;
          let y = 0;
          let z = Math.sin(a) * r;

          // Spin ring locally
          const xr = x * Math.cos(angle) - z * Math.sin(angle);
          const zr = x * Math.sin(angle) + z * Math.cos(angle);
          x = xr; z = zr;

          // Tilt X
          const yt = y * Math.cos(ring.tiltX) - z * Math.sin(ring.tiltX);
          const zt = y * Math.sin(ring.tiltX) + z * Math.cos(ring.tiltX);
          y = yt; z = zt;

          // Tilt Z
          const xz = x * Math.cos(ring.tiltZ) - y * Math.sin(ring.tiltZ);
          const yz = x * Math.sin(ring.tiltZ) + y * Math.cos(ring.tiltZ);
          x = xz; y = yz;

          const persp = 620 / (620 + z + 120);
          const sx = cx + x * persp;
          const sy = cy + y * persp;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }

        const ringAlpha = (0.55 * assemble + 0.15) * (1 - warpOut);
        ctx.strokeStyle = isDark
          ? ring.color === 'amber'
            ? `rgba(251, 191, 36, ${ringAlpha})`
            : ring.color === 'cyan'
            ? `rgba(125, 211, 252, ${ringAlpha * 0.85})`
            : `rgba(139, 92, 246, ${ringAlpha * 0.7})`
          : ring.color === 'amber'
          ? `rgba(61, 57, 105, ${ringAlpha * 0.75})`
          : `rgba(255, 255, 255, ${ringAlpha * 0.9})`;
        ctx.lineWidth = ring.color === 'amber' ? 1.8 : 1.1;
        ctx.stroke();
      }

      if (elapsed < TOTAL) {
        rafId = requestAnimationFrame(render);
      } else {
        document.body.style.overflow = prevOverflow;
        setVisible(false);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  if (!visible) return null;

  const statusText =
    progress < 38
      ? 'INITIALIZING 3D STAGE'
      : progress < 78
      ? 'SYNCING GLOBAL NODES'
      : 'ROOM READY';

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center transition-all duration-700 ease-out pointer-events-none ${
        isDark ? 'bg-[#060b18]' : 'bg-[#7181bf]'
      } ${exiting ? 'opacity-0 scale-110' : 'opacity-100 scale-100'}`}
    >
      {/* Full-screen 3D Canvas Vortex & Orbital Gyroscope Rings */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Center crisp PULSE wordmark & 3D entrance badge */}
      <div
        className={`relative z-10 flex flex-col items-center gap-3 transition-all duration-500 ${
          exiting ? 'scale-125 opacity-0' : 'scale-100 opacity-100'
        }`}
      >
        <div className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.34em] uppercase text-white/70 dark:text-amber-300/90">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
          {statusText}
        </div>
        <div className="text-5xl sm:text-7xl font-bold tracking-[-0.06em] text-white drop-shadow-[0_0_40px_rgba(251,191,36,0.28)]">
          PULSE<span className="text-amber-400">.</span>
        </div>
      </div>

      {/* Bottom razor-sharp progress hairline & percentage */}
      <div className="absolute bottom-10 inset-x-0 max-w-md mx-auto px-8 z-10 flex flex-col gap-2">
        <div className="flex items-center justify-between font-mono text-[10px] font-bold tracking-[0.22em] text-white/75">
          <span>WEBRTC · CANVAS · POLLS</span>
          <span className="tabular-nums text-amber-300">{String(progress).padStart(2, '0')}%</span>
        </div>
        <div className="w-full h-[2px] bg-white/15 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-sky-300 via-white to-amber-400 transition-all duration-100"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
};

export default PulseIntroLoader;
