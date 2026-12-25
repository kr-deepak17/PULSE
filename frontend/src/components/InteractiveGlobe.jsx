import React, { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { WORLD_DOTS } from './worldDots';

// Pre-unpack normalized [x, y, z] unit-sphere land coordinates from Int16Array
const DOT_COUNT = WORLD_DOTS.length / 3;
const DOT_X = new Float32Array(DOT_COUNT);
const DOT_Y = new Float32Array(DOT_COUNT);
const DOT_Z = new Float32Array(DOT_COUNT);
for (let i = 0; i < DOT_COUNT; i++) {
  DOT_X[i] = WORLD_DOTS[i * 3] / 1000;
  DOT_Y[i] = WORLD_DOTS[i * 3 + 1] / 1000;
  DOT_Z[i] = WORLD_DOTS[i * 3 + 2] / 1000;
}

// Global meeting laptop hubs — each shows a different REAL PULSE feature popup cycling on/off!
const HUBS = [
  { name: 'Delhi', lat: 28.6, lon: 77.2, color: 'amber', kind: 'video', phase: 0.04 },
  { name: 'London', lat: 51.5, lon: -0.1, color: 'blue', kind: 'poll', phase: 0.24 },
  { name: 'Dubai', lat: 25.2, lon: 55.3, color: 'amber', kind: 'file', phase: 0.44 },
  { name: 'Singapore', lat: 1.3, lon: 103.8, color: 'blue', kind: 'canvas', phase: 0.64 },
  { name: 'Tokyo', lat: 35.6, lon: 139.6, color: 'amber', kind: 'video', phase: 0.80 },
  { name: 'New York', lat: 40.7, lon: -74.0, color: 'blue', kind: 'file', phase: 0.14 },
  { name: 'Sao Paulo', lat: -23.5, lon: -46.6, color: 'amber', kind: 'poll', phase: 0.56 },
  { name: 'Cape Town', lat: -33.9, lon: 18.4, color: 'blue', kind: 'canvas', phase: 0.36 },
].map((h) => {
  const lat = (h.lat * Math.PI) / 180;
  const lon = (h.lon * Math.PI) / 180;
  return {
    ...h,
    x: Math.cos(lat) * Math.sin(lon),
    y: Math.sin(lat),
    z: Math.cos(lat) * Math.cos(lon),
  };
});

// Active live arcs connecting laptops worldwide
const ARCS = [
  [0, 1], // Delhi - London
  [0, 2], // Delhi - Dubai
  [0, 3], // Delhi - Singapore
  [0, 4], // Delhi - Tokyo
  [1, 5], // London - New York
  [1, 2], // London - Dubai
  [1, 7], // London - Cape Town
  [5, 6], // New York - Sao Paulo
  [3, 4], // Singapore - Tokyo
  [2, 7], // Dubai - Cape Town
  [6, 7], // Sao Paulo - Cape Town
].map(([a, b], i) => ({
  a: HUBS[a],
  b: HUBS[b],
  phase: (i * 0.21) % 1,
  speed: 0.2 + (i % 3) * 0.045,
  color: i % 2 === 0 ? 'amber' : 'blue',
}));

// Draw an unmistakable open laptop icon centered at (x, y)
function drawLaptop(ctx, x, y, scale, isDark, accent, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;

  const isAmber = accent === 'amber';
  const strokeHex = isDark
    ? isAmber ? '#fbbf24' : '#60a5fa'
    : isAmber ? '#d97706' : '#3b5bfd';

  // Soft radial halo under laptop
  const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 28);
  aura.addColorStop(
    0,
    isDark
      ? isAmber ? 'rgba(251,191,36,0.45)' : 'rgba(96,165,250,0.45)'
      : isAmber ? 'rgba(245,158,11,0.28)' : 'rgba(59,91,253,0.28)'
  );
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.fill();

  // Drop shadow for crisp separation from dots
  ctx.shadowColor = isDark ? 'rgba(0,0,0,0.75)' : 'rgba(30,35,68,0.25)';
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 3;

  // Laptop screen lid
  ctx.fillStyle = isDark ? '#0c1324' : '#1e223d';
  ctx.strokeStyle = strokeHex;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-14, -11.5, 28, 17.5, 2.8);
  ctx.fill();
  ctx.stroke();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Green webcam indicator
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.arc(0, -9.8, 0.95, 0, Math.PI * 2);
  ctx.fill();

  // Inner video-call screen (4 mini people visibly on a live video call!)
  ctx.fillStyle = isDark ? '#0f172a' : '#e2e8f0';
  ctx.beginPath();
  ctx.roundRect(-12, -8.8, 24, 13.2, 1.5);
  ctx.fill();

  const vcTiles = [
    { x: -11.0, y: -7.9, bg: isDark ? '#1e3a8a' : '#6366f1', shirt: '#fbbf24', skin: '#f5d0a9', speaking: isAmber },
    { x: 0.4,   y: -7.9, bg: isDark ? '#312e81' : '#8b5cf6', shirt: '#34d399', skin: '#eab689', speaking: !isAmber },
    { x: -11.0, y: -1.8, bg: isDark ? '#3b0764' : '#3b82f6', shirt: '#f472b6', skin: '#d89b72', speaking: false },
    { x: 0.4,   y: -1.8, bg: isDark ? '#064e3b' : '#0ea5e9', shirt: '#e2e8f0', skin: '#f3caa2', speaking: false },
  ];
  const tw = 10.6;
  const th = 5.4;

  for (const tile of vcTiles) {
    ctx.save();
    // Clip each avatar strictly inside its video tile
    ctx.beginPath();
    ctx.roundRect(tile.x, tile.y, tw, th, 0.9);
    ctx.fillStyle = tile.bg;
    ctx.fill();
    ctx.clip();

    const cx = tile.x + tw / 2;
    // Shoulders
    ctx.fillStyle = tile.shirt;
    ctx.beginPath();
    ctx.ellipse(cx, tile.y + th + 0.5, 3.6, 2.5, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // Head
    ctx.fillStyle = tile.skin;
    ctx.beginPath();
    ctx.arc(cx, tile.y + 2.15, 1.45, 0, Math.PI * 2);
    ctx.fill();
    // Subtle hair cap
    ctx.fillStyle = isDark ? 'rgba(15,23,42,0.55)' : 'rgba(30,27,75,0.45)';
    ctx.beginPath();
    ctx.arc(cx, tile.y + 1.8, 1.45, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Active speaker highlight border + tiny green dot
    if (tile.speaking) {
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.roundRect(tile.x, tile.y, tw, th, 0.9);
      ctx.stroke();
    }
  }

  // Trapezoidal keyboard deck
  ctx.fillStyle = isDark ? '#cbd5e1' : '#ffffff';
  ctx.strokeStyle = strokeHex;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-14, 6.3);
  ctx.lineTo(14, 6.3);
  ctx.lineTo(18.6, 11.4);
  ctx.lineTo(-18.6, 11.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Keyboard groove lines
  ctx.strokeStyle = isDark ? 'rgba(15,23,42,0.45)' : 'rgba(30,34,61,0.22)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-12, 8.1);
  ctx.lineTo(12, 8.1);
  ctx.moveTo(-13.5, 9.7);
  ctx.lineTo(13.5, 9.7);
  ctx.stroke();

  // Front lip
  ctx.fillStyle = isDark ? strokeHex : '#2d3156';
  ctx.beginPath();
  ctx.roundRect(-18.6, 11.4, 37.2, 1.8, 0.9);
  ctx.fill();

  ctx.restore();
}

// Draw sleek mini PULSE feature popup cards above laptops: Video Call, Live Poll, File Share, Canvas
function drawFeatureCard(ctx, x, y, laptopScale, isDark, kind, cycleT, alpha, tSec) {
  // Smooth on/off cycle (0..0.72 visible so at least 3-4 cards are visible across the globe at any moment)
  if (cycleT > 0.78) return;

  let pop = 1;
  let fade = 1;
  if (cycleT < 0.12) {
    const p = cycleT / 0.12;
    pop = 0.65 + (1 - Math.pow(1 - p, 3)) * 0.35;
    fade = p;
  } else if (cycleT > 0.62) {
    const p = (cycleT - 0.62) / 0.16;
    pop = 1 - p * 0.16;
    fade = 1 - p;
  }

  const floatY = -36 * laptopScale - Math.sin(tSec * 2.2 + x * 0.02) * 3;
  const s = laptopScale * pop * 0.98;

  ctx.save();
  ctx.translate(x, y + floatY);
  ctx.scale(s, s);
  ctx.globalAlpha = alpha * fade;

  // Card dimensions
  const w = 88;
  const h = 34;

  // Card glass shadow
  ctx.shadowColor = isDark ? 'rgba(0,0,0,0.62)' : 'rgba(30,35,68,0.18)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;

  const borderColor =
    kind === 'video'
      ? isDark ? 'rgba(34,197,94,0.65)' : 'rgba(22,163,74,0.55)'
      : kind === 'poll'
      ? isDark ? 'rgba(251,191,36,0.7)' : 'rgba(217,119,6,0.55)'
      : kind === 'file'
      ? isDark ? 'rgba(96,165,250,0.7)' : 'rgba(59,91,253,0.55)'
      : isDark ? 'rgba(167,139,250,0.7)' : 'rgba(109,40,217,0.5)';

  ctx.fillStyle = isDark ? 'rgba(11, 18, 36, 0.92)' : 'rgba(255, 255, 255, 0.95)';
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.stroke();

  // Tiny pointer notch pointing to laptop
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.beginPath();
  ctx.moveTo(-4, h / 2 - 0.5);
  ctx.lineTo(0, h / 2 + 5);
  ctx.lineTo(4, h / 2 - 0.5);
  ctx.closePath();
  ctx.fill();

  const textMain = isDark ? '#f8fafc' : '#1e223d';
  const textSub = isDark ? '#94a3b8' : '#64748b';
  ctx.textBaseline = 'middle';

  if (kind === 'video') {
    // Camera badge icon
    ctx.fillStyle = 'rgba(34,197,94,0.18)';
    ctx.beginPath();
    ctx.roundRect(-38, -10, 20, 20, 5);
    ctx.fill();

    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-34.5, -4, 9.5, 8, 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-25, -1.5);
    ctx.lineTo(-21.5, -3.8);
    ctx.lineTo(-21.5, 3.8);
    ctx.lineTo(-25, 1.5);
    ctx.closePath();
    ctx.stroke();

    // Label
    ctx.fillStyle = textMain;
    ctx.font = '700 8.5px -apple-system, system-ui, sans-serif';
    ctx.fillText('Live Call', -13, -4.5);

    // Animated sound/speaking indicator bars
    for (let i = 0; i < 4; i++) {
      const bh = 2.5 + Math.abs(Math.sin(tSec * 6.5 + i * 1.1)) * 5;
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.roundRect(-13 + i * 4.8, 7 - bh, 3, bh, 1);
      ctx.fill();
    }
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(33, -5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'poll') {
    // Header + tiny red unread dot
    ctx.fillStyle = textMain;
    ctx.font = '700 8px -apple-system, system-ui, sans-serif';
    ctx.fillText('Live Poll', -31, -8);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(29, -8, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Animated rising poll vote bars
    const anim = Math.min(1, cycleT / 0.28);
    const bars = [
      { w: 46 * anim, col: isDark ? '#fbbf24' : '#f59e0b', y: -1 },
      { w: 28 * anim, col: isDark ? '#60a5fa' : '#4f46e5', y: 6.5 },
    ];
    for (const b of bars) {
      ctx.fillStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(30,34,61,0.1)';
      ctx.beginPath();
      ctx.roundRect(-31, b.y, 62, 4.4, 2);
      ctx.fill();
      ctx.fillStyle = b.col;
      ctx.beginPath();
      ctx.roundRect(-31, b.y, Math.max(4, b.w), 4.4, 2);
      ctx.fill();
    }
  } else if (kind === 'file') {
    // File doc badge
    ctx.fillStyle = isDark ? 'rgba(96,165,250,0.18)' : 'rgba(59,91,253,0.12)';
    ctx.beginPath();
    ctx.roundRect(-33, -10, 19, 20, 4);
    ctx.fill();
    ctx.fillStyle = isDark ? '#93c5fd' : '#3b5bfd';
    ctx.font = '800 6.5px -apple-system, system-ui, sans-serif';
    ctx.fillText('PDF', -30, 0.5);

    ctx.fillStyle = textMain;
    ctx.font = '700 8px -apple-system, system-ui, sans-serif';
    ctx.fillText('deck.pdf', -9, -4.5);

    // Upload progress bar ticking to 100%
    const prog = Math.min(1, cycleT / 0.32);
    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(30,34,61,0.1)';
    ctx.beginPath();
    ctx.roundRect(-9, 3, 36, 4.2, 2);
    ctx.fill();
    ctx.fillStyle = prog >= 0.99 ? '#22c55e' : isDark ? '#60a5fa' : '#3b5bfd';
    ctx.beginPath();
    ctx.roundRect(-9, 3, Math.max(3, 36 * prog), 4.2, 2);
    ctx.fill();
    ctx.fillStyle = textSub;
    ctx.font = '700 7px -apple-system, system-ui, sans-serif';
    ctx.fillText(prog >= 0.99 ? '✓' : '↑', 30, 5);
  } else {
    // Live Whiteboard / Canvas card
    ctx.fillStyle = textMain;
    ctx.font = '700 8px -apple-system, system-ui, sans-serif';
    ctx.fillText('Canvas', -31, -8);

    // Mini box & live animated curved stroke
    ctx.strokeStyle = isDark ? '#a78bfa' : '#6d28d9';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-30, -1, 14, 10, 2);
    ctx.stroke();

    const drawP = Math.min(1, cycleT / 0.38);
    ctx.strokeStyle = isDark ? '#fbbf24' : '#f59e0b';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-10, 8);
    const steps = 14;
    for (let i = 1; i <= steps * drawP; i++) {
      const f = i / steps;
      ctx.lineTo(-10 + f * 38, 4 + Math.sin(f * Math.PI * 2) * 4.5);
    }
    ctx.stroke();
  }

  ctx.restore();
}

const InteractiveGlobe = ({ className = '' }) => {
  const canvasRef = useRef(null);
  const { isDark } = useTheme();
  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;

  const stateRef = useRef({
    rotY: -1.12, // Start showing Europe, Africa, Middle East & India nicely
    rotX: 0.25,
    velY: 0.0024,
    velX: 0,
    isDragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let rafId = null;
    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const slerpArcPoint = (a, b, t, lift) => {
      const dot = Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z));
      const theta = Math.acos(dot);
      let x, y, z;
      if (theta < 0.001) {
        x = a.x; y = a.y; z = a.z;
      } else {
        const sinT = Math.sin(theta);
        const w1 = Math.sin((1 - t) * theta) / sinT;
        const w2 = Math.sin(t * theta) / sinT;
        x = w1 * a.x + w2 * b.x;
        y = w1 * a.y + w2 * b.y;
        z = w1 * a.z + w2 * b.z;
      }
      const rScale = 1 + Math.sin(t * Math.PI) * lift;
      return { x: x * rScale, y: y * rScale, z: z * rScale };
    };

    const draw = (now) => {
      const st = stateRef.current;
      const dark = isDarkRef.current;
      const tSec = now * 0.001;

      if (!st.isDragging) {
        st.rotY += st.velY;
        st.rotX += st.velX;
        st.velY += (0.0024 - st.velY) * 0.04;
        st.velX *= 0.92;
        st.rotX += (0.25 - st.rotX) * 0.008;
      }
      st.rotX = Math.max(-0.85, Math.min(0.85, st.rotX));

      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.52;
      const cy = height * 0.49;
      // Slightly tighter radius so full globe + all outer arcs NEVER clip on any edge
      const R = Math.min(width, height) * 0.355;

      const cosY = Math.cos(st.rotY);
      const sinY = Math.sin(st.rotY);
      const cosX = Math.cos(st.rotX);
      const sinX = Math.sin(st.rotX);

      const project = (px, py, pz) => {
        const x1 = px * cosY + pz * sinY;
        const z1 = -px * sinY + pz * cosY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;
        return { sx: cx + x1 * R, sy: cy - y2 * R, z: z2 };
      };

      // High-contrast atmospheric depth disc behind dot-cloud so Earth pops sharply off the background
      const backGlow = ctx.createRadialGradient(cx, cy, R * 0.1, cx, cy, R * 1.24);
      if (dark) {
        backGlow.addColorStop(0, 'rgba(2, 6, 23, 0.58)');
        backGlow.addColorStop(0.55, 'rgba(30, 64, 175, 0.24)');
        backGlow.addColorStop(0.84, 'rgba(56, 189, 248, 0.14)');
        backGlow.addColorStop(1, 'rgba(6, 11, 24, 0)');
      } else {
        backGlow.addColorStop(0, 'rgba(49, 46, 129, 0.36)');
        backGlow.addColorStop(0.68, 'rgba(67, 56, 202, 0.22)');
        backGlow.addColorStop(0.84, 'rgba(255, 255, 255, 0.18)');
        backGlow.addColorStop(1, 'rgba(223, 229, 245, 0)');
      }
      ctx.fillStyle = backGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.24, 0, Math.PI * 2);
      ctx.fill();

      // Subtle inner sphere tint so continents have crisp figure-ground separation
      const innerTint = ctx.createRadialGradient(cx - R * 0.2, cy - R * 0.2, R * 0.05, cx, cy, R);
      if (dark) {
        innerTint.addColorStop(0, 'rgba(15, 23, 52, 0.45)');
        innerTint.addColorStop(0.75, 'rgba(7, 13, 30, 0.62)');
        innerTint.addColorStop(1, 'rgba(56, 189, 248, 0.22)');
      } else {
        innerTint.addColorStop(0, 'rgba(79, 70, 229, 0.16)');
        innerTint.addColorStop(0.78, 'rgba(55, 48, 163, 0.28)');
        innerTint.addColorStop(1, 'rgba(255, 255, 255, 0.35)');
      }
      ctx.fillStyle = innerTint;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();

      // Delicate razor-thin atmospheric edge highlight (prevents blending into bg while staying sleek)
      ctx.strokeStyle = dark ? 'rgba(125, 211, 252, 0.24)' : 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.stroke();

      // PURE ULTRA-DENSE HOLOGRAPHIC DOT-MATRIX EARTH (3,698 real-world dots, high contrast!)
      for (let i = 0; i < DOT_COUNT; i++) {
        const px = DOT_X[i];
        const py = DOT_Y[i];
        const pz = DOT_Z[i];
        const x1 = px * cosY + pz * sinY;
        const z1 = -px * sinY + pz * cosY;
        const y2 = py * cosX - z1 * sinX;
        const z2 = py * sinX + z1 * cosX;

        const sx = cx + x1 * R;
        const sy = cy - y2 * R;

        if (z2 > 0) {
          // Bright luminous dots (crisp sky-cyan in night, pure bright white in day)
          const rimBoost = Math.pow(1 - Math.abs(z2), 2.1) * 0.28;
          const alpha = Math.min(1, 0.42 + z2 * 0.52 + rimBoost);
          const r = 1.1 + z2 * 0.65;
          ctx.fillStyle = dark
            ? `rgba(125, 211, 252, ${alpha})`
            : `rgba(255, 255, 255, ${Math.min(1, alpha * 1.1)})`;
          ctx.fillRect(sx - r * 0.5, sy - r * 0.5, r * 1.4, r * 1.4);
        } else if (z2 > -0.65) {
          // Subtle back-hemisphere dots for hollow 3D globe depth
          const alpha = Math.max(0.05, (z2 + 0.65) * 0.18);
          ctx.fillStyle = dark
            ? `rgba(56, 189, 248, ${alpha})`
            : `rgba(49, 46, 129, ${alpha * 1.15})`;
          ctx.fillRect(sx - 0.5, sy - 0.5, 1.2, 1.2);
        }
      }

      // Live glowing arcs & traveling packets connecting laptops
      for (const arc of ARCS) {
        const dist = Math.hypot(arc.a.x - arc.b.x, arc.a.y - arc.b.y, arc.a.z - arc.b.z);
        const lift = 0.14 + dist * 0.11;
        const steps = 28;
        const strokeColor =
          arc.color === 'amber'
            ? dark ? 'rgba(251, 191, 36,' : 'rgba(245, 158, 11,'
            : dark ? 'rgba(96, 165, 250,' : 'rgba(59, 91, 253,';

        let prevPt = null;
        for (let i = 0; i <= steps; i++) {
          const sp = slerpArcPoint(arc.a, arc.b, i / steps, lift);
          const pt = project(sp.x, sp.y, sp.z);
          if (prevPt) {
            const avgZ = (prevPt.z + pt.z) / 2;
            const alpha = avgZ > -0.25 ? Math.max(0.06, Math.min(0.82, (avgZ + 0.35) * 0.78)) : 0.04;
            ctx.strokeStyle = `${strokeColor} ${alpha})`;
            ctx.lineWidth = avgZ > 0 ? 1.5 : 0.8;
            ctx.beginPath();
            ctx.moveTo(prevPt.sx, prevPt.sy);
            ctx.lineTo(pt.sx, pt.sy);
            ctx.stroke();
          }
          prevPt = pt;
        }

        // Animated glowing packet flying along the arc
        const pulseT = (tSec * arc.speed + arc.phase) % 1;
        const pSp = slerpArcPoint(arc.a, arc.b, pulseT, lift);
        const pPt = project(pSp.x, pSp.y, pSp.z);
        if (pPt.z > -0.15) {
          const glow = ctx.createRadialGradient(pPt.sx, pPt.sy, 0.5, pPt.sx, pPt.sy, 8);
          glow.addColorStop(0, arc.color === 'amber' ? '#fef08a' : '#bfdbfe');
          glow.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(pPt.sx, pPt.sy, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Depth-sorted open Laptops + cycling REAL PULSE Feature Cards (Video Call, Poll, File, Canvas)
      const projectedHubs = HUBS.map((h) => ({
        ...h,
        ...project(h.x, h.y, h.z),
      })).sort((a, b) => a.z - b.z);

      for (const h of projectedHubs) {
        if (h.z < -0.12) continue;
        const alpha = Math.max(0.24, Math.min(1, (h.z + 0.2) * 1.15));
        const scale = 0.7 + Math.max(0, h.z) * 0.36;
        drawLaptop(ctx, h.sx, h.sy, scale, dark, h.color, alpha);

        // Feature card popping on & off above laptop
        const cycleT = (tSec * 0.2 + h.phase) % 1;
        if (h.z > 0.08) {
          drawFeatureCard(ctx, h.sx, h.sy, scale, dark, h.kind, cycleT, Math.min(1, alpha * 1.15), tSec);
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  const handlePointerDown = (e) => {
    const st = stateRef.current;
    st.isDragging = true;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.velY = 0;
    st.velX = 0;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    const st = stateRef.current;
    if (!st.isDragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    const sensitivity = 0.0068;
    st.rotY += dx * sensitivity;
    st.rotX += dy * sensitivity;
    st.velY = dx * sensitivity * 0.65;
    st.velX = dy * sensitivity * 0.65;
  };

  const handlePointerUp = (e) => {
    stateRef.current.isDragging = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`touch-none select-none cursor-grab active:cursor-grabbing ${className}`}
    />
  );
};

export default InteractiveGlobe;
