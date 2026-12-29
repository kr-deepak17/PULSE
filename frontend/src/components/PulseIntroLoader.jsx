import React, { useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';

// Module-level flag: plays on every fresh page load/refresh of "/",
// but skips when returning to "/" via in-app React Router navigation.
let introPlayedThisLoad = false;

const FEATURES = [
  ['MEETING', 'ROOM'],
  ['COLLABORATIVE', 'CANVAS'],
  ['LIVE', 'POLLS'],
  ['FILE', 'SHARING'],
];

const PulseIntroLoader = ({ onComplete }) => {
  const { isDark } = useTheme();
  const canvasRef = useRef(null);
  const bgRef = useRef(null);
  const [visible, setVisible] = useState(() => {
    if (introPlayedThisLoad) return false;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return false;
    }
    return true;
  });
  const [progress, setProgress] = useState(0);
  const [morphing, setMorphing] = useState(false);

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

    // 3D particle swarm forming a converging orbital sphere that morphs directly into InteractiveGlobe
    const PARTICLE_COUNT = 380;
    const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / PARTICLE_COUNT);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const spread = 1.55 + (i % 7) * 0.26;
      return {
        sx: Math.sin(phi) * Math.cos(theta),
        sy: Math.sin(phi) * Math.sin(theta),
        sz: Math.cos(phi),
        spread,
        hue: i % 4 === 0 ? 'amber' : 'cyan',
        size: 1.0 + (i % 3) * 0.55,
      };
    });

    // 3 tilted 3D gyroscope rings that align & dissolve as the sphere lands on the globe
    const rings = [
      { tiltX: 1.05, tiltZ: 0.25, speed: 1.6, color: 'amber', scale: 1.0 },
      { tiltX: 0.55, tiltZ: -0.75, speed: -2.0, color: 'cyan', scale: 1.18 },
      { tiltX: -0.85, tiltZ: 0.9, speed: 1.35, color: 'indigo', scale: 1.34 },
    ];

    const DURATION_LOAD = 1550; // ms
    const DURATION_MORPH = 950; // ms
    const TOTAL = DURATION_LOAD + DURATION_MORPH;
    const startTime = performance.now();
    let triggeredMorph = false;
    let targetRect = null;

    const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
    const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

    const measureGlobe = () => {
      const el = document.querySelector('[data-pulse-globe]');
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.height < 40) return null;
      return {
        cx: r.left + r.width * 0.5,
        cy: r.top + r.height * 0.5,
        // Match InteractiveGlobe's exact dot-matrix sphere radius (R = min(w, h) * 0.355)
        radius: Math.min(r.width, r.height) * 0.355,
      };
    };

    const render = (now) => {
      const elapsed = now - startTime;
      const pLoad = Math.min(1, elapsed / DURATION_LOAD);
      const pMorph = elapsed > DURATION_LOAD ? Math.min(1, (elapsed - DURATION_LOAD) / DURATION_MORPH) : 0;

      const pct = Math.min(100, Math.round(easeOutExpo(pLoad) * 100));
      setProgress(pct);

      if (elapsed >= DURATION_LOAD && !triggeredMorph) {
        triggeredMorph = true;
        targetRect = measureGlobe();
        setMorphing(true);
        // Reveal homepage slightly after morph starts so the flying sphere glides cleanly over the rising hero
        setTimeout(() => onComplete?.(), 260);
      }

      ctx.clearRect(0, 0, width, height);

      const morphEase = easeInOutCubic(pMorph);
      const startCX = width * 0.5;
      const startCY = height * 0.5;
      const baseR = Math.min(width, height) * 0.2;

      const cx = targetRect ? startCX + (targetRect.cx - startCX) * morphEase : startCX;
      const cy = targetRect ? startCY + (targetRect.cy - startCY) * morphEase : startCY;
      const radiusNow = targetRect
        ? baseR + (targetRect.radius - baseR) * morphEase
        : baseR * (1 + morphEase * 0.35);

      // Fade the dark/twilight backdrop away so the real homepage appears behind the morphing sphere
      if (bgRef.current) {
        const bgAlpha = Math.max(0, 1 - Math.pow(pMorph, 0.85));
        bgRef.current.style.opacity = String(bgAlpha);
      }

      // Cross-fade particles out only at the very end as they crystallize into the real InteractiveGlobe
      const particleFade =
        pMorph < 0.55 ? 1 : Math.max(0, 1 - (pMorph - 0.55) / 0.45);
      // Rings pull tighter into the globe equator & fade smoothly during the second half
      const ringFade = Math.max(0, 1 - pMorph * 1.15);

      const rotY = elapsed * 0.0018 + morphEase * 1.1;
      const rotX = 0.28 + Math.sin(elapsed * 0.001) * 0.12 * (1 - morphEase);

      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      // Subtle central ambient pulse glow travelling with the morphing sphere
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, radiusNow * 1.65);
      const glowFade = Math.max(0, 1 - pMorph * 0.9);
      if (isDark) {
        glow.addColorStop(0, `rgba(98, 93, 245, ${0.28 * glowFade})`);
        glow.addColorStop(0.45, `rgba(215, 212, 251, ${0.14 * glowFade})`);
        glow.addColorStop(1, 'rgba(21, 13, 41, 0)');
      } else {
        glow.addColorStop(0, `rgba(98, 93, 245, ${0.20 * glowFade})`);
        glow.addColorStop(0.5, `rgba(215, 212, 251, ${0.24 * glowFade})`);
        glow.addColorStop(1, 'rgba(239, 240, 255, 0)');
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, radiusNow * 1.65, 0, Math.PI * 2);
      ctx.fill();

      // Subtle spherical rim halo that mimics InteractiveGlobe as morph lands
      if (pMorph > 0.1) {
        const rimAlpha = Math.sin(pMorph * Math.PI) * 0.4;
        ctx.beginPath();
        ctx.arc(cx, cy, radiusNow, 0, Math.PI * 2);
        ctx.strokeStyle = isDark
          ? `rgba(165, 161, 255, ${rimAlpha})`
          : `rgba(98, 93, 245, ${rimAlpha})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // 3D Converging Particle Sphere -> exact globe position & size
      const assemble = easeOutExpo(pLoad);
      for (const pt of particles) {
        const distFactor = 1 + (1 - assemble) * pt.spread;
        const px = pt.sx * radiusNow * distFactor;
        const py = pt.sy * radiusNow * distFactor;
        const pz = pt.sz * radiusNow * distFactor;

        const x1 = px * cosY + pz * sinY;
        const z1 = -px * sinY + pz * cosY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;

        const fov = 720;
        const persp = fov / (fov + z2 + 120);
        const sx = cx + x1 * persp;
        const sy = cy + y2 * persp;
        const depthAlpha = Math.max(0.14, Math.min(0.95, (persp - 0.52) * 1.45));
        const alpha = depthAlpha * particleFade;
        if (alpha <= 0.01) continue;

        ctx.fillStyle = isDark
          ? pt.hue === 'amber'
            ? `rgba(165, 161, 255, ${alpha})`
            : `rgba(255, 255, 255, ${alpha * 0.85})`
          : pt.hue === 'amber'
          ? `rgba(98, 93, 245, ${alpha})`
          : `rgba(43, 28, 80, ${alpha * 0.65})`;

        const s = pt.size * persp * (1 + morphEase * 0.15);
        ctx.fillRect(sx - s * 0.5, sy - s * 0.5, s * 1.3, s * 1.3);
      }

      // 3 Tilt-Gyroscope Orbital 3D Rings (pull smoothly into the globe)
      if (ringFade > 0.01) {
        for (const ring of rings) {
          const shrink = 1 - morphEase * 0.18;
          const r = radiusNow * ring.scale * (0.45 + assemble * 0.55) * shrink;
          const angle = elapsed * 0.0012 * ring.speed;
          const steps = 64;

          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const a = (i / steps) * Math.PI * 2;
            let x = Math.cos(a) * r;
            let y = 0;
            let z = Math.sin(a) * r;

            const xr = x * Math.cos(angle) - z * Math.sin(angle);
            const zr = x * Math.sin(angle) + z * Math.cos(angle);
            x = xr; z = zr;

            const yt = y * Math.cos(ring.tiltX) - z * Math.sin(ring.tiltX);
            const zt = y * Math.sin(ring.tiltX) + z * Math.cos(ring.tiltX);
            y = yt; z = zt;

            const xz = x * Math.cos(ring.tiltZ) - y * Math.sin(ring.tiltZ);
            const yz = x * Math.sin(ring.tiltZ) + y * Math.cos(ring.tiltZ);
            x = xz; y = yz;

            const persp = 720 / (720 + z + 120);
            const sx = cx + x * persp;
            const sy = cy + y * persp;
            if (i === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }

          const ringAlpha = (0.55 * assemble + 0.15) * ringFade;
          ctx.strokeStyle = isDark
            ? ring.color === 'amber'
              ? `rgba(98, 93, 245, ${ringAlpha})`
              : ring.color === 'cyan'
              ? `rgba(215, 212, 251, ${ringAlpha * 0.75})`
              : `rgba(165, 161, 255, ${ringAlpha * 0.6})`
            : ring.color === 'amber'
            ? `rgba(98, 93, 245, ${ringAlpha * 0.85})`
            : `rgba(43, 28, 80, ${ringAlpha * 0.35})`;
          ctx.lineWidth = ring.color === 'amber' ? 1.8 : 1.1;
          ctx.stroke();
        }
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
    progress < 42
      ? 'PREPARING WORKSPACE'
      : progress < 80
      ? 'CONNECTING MEETING ROOMS'
      : 'MEETING ROOM READY';

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center pointer-events-none overflow-hidden">
      {/* Backdrop layer fades independently so the flying particle sphere glides cleanly over the homepage */}
      <div
        ref={bgRef}
        className={`absolute inset-0 ${isDark ? 'bg-[#150D29]' : 'bg-[#EFF0FF]'}`}
      />

      {/* Full-screen 3D Canvas Vortex -> Morphs into InteractiveGlobe */}
      <canvas ref={canvasRef} className="relative z-10 w-full h-full" />

      {/* Center crisp PULSE wordmark */}
      <div
        className={`absolute z-20 flex flex-col items-center gap-3 transition-all duration-400 ease-out ${
          morphing ? 'opacity-0 scale-90 -translate-y-2' : 'opacity-100 scale-100 translate-y-0'
        }`}
      >
        <div className="flex items-center gap-2 font-mono text-[10px] font-bold tracking-[0.32em] uppercase text-[#5A5472] dark:text-[#D7D4FB]">
          <span className="w-2 h-2 rounded-full bg-[#625DF5] animate-pulse shadow-[0_0_0_4px_rgba(98,93,245,0.2)]" />
          {statusText}
        </div>
        <div className="text-5xl sm:text-7xl font-bold tracking-[-0.06em] text-[#2B1C50] dark:text-white drop-shadow-[0_0_40px_rgba(98,93,245,0.24)]">
          PULSE<span className="text-[#625DF5]">.</span>
        </div>
      </div>

      {/* Bottom razor-sharp progress hairline & 2-line feature labels */}
      <div
        className={`absolute bottom-8 sm:bottom-10 inset-x-0 max-w-xl mx-auto px-4 sm:px-6 z-20 flex flex-col gap-3 transition-all duration-350 ease-out ${
          morphing ? 'opacity-0 translate-y-3' : 'opacity-100 translate-y-0'
        }`}
      >
        <div className="grid grid-cols-4 gap-1.5 sm:gap-4 items-end text-center">
          {FEATURES.map(([top, bottom]) => (
            <div
              key={top}
              className="flex flex-col font-mono text-[8px] sm:text-[10px] font-bold leading-[1.25] tracking-[0.04em] sm:tracking-[0.16em] uppercase text-[#2B1C50]/80 dark:text-white/80 min-w-0"
            >
              <span className="truncate">{top}</span>
              <span className="text-[#5A5472] dark:text-white/50 truncate">{bottom}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex-1 h-[3px] rounded-full bg-[#D7D4FB] dark:bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#625DF5] via-[#8F8BFF] to-[#625DF5] transition-all duration-100"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="font-mono text-[10px] font-bold tracking-[0.2em] tabular-nums text-[#625DF5] dark:text-[#A5A1FF] shrink-0">
            {String(progress).padStart(2, '0')}%
          </span>
        </div>
      </div>
    </div>
  );
};

export default PulseIntroLoader;
