import React, { useRef, useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { Edit2, Eraser, Highlighter, Square, Circle, Minus, Trash2, Download, Undo, Move, PenTool } from 'lucide-react';

const normalizeStrokes = (rawStrokes) => {
  if (!Array.isArray(rawStrokes)) return [];
  return rawStrokes
    .map((entry, idx) => {
      if (!entry) return null;
      if (Array.isArray(entry)) {
        return {
          id: `legacy-${idx}-${Date.now()}`,
          ownerId: null,
          segments: entry.filter((seg) => seg && seg.type !== 'start-draw'),
        };
      }
      if (entry && Array.isArray(entry.segments)) {
        return {
          id: entry.id || `stroke-${idx}-${Date.now()}`,
          ownerId: entry.ownerId ? String(entry.ownerId) : null,
          segments: entry.segments.filter((seg) => seg && seg.type !== 'start-draw'),
        };
      }
      return null;
    })
    .filter(Boolean);
};

// Distance from point (px, py) to segment (x0, y0)-(x1, y1)
const pointToSegmentDist = (px, py, x0, y0, x1, y1) => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x0, py - y0);
  let t = ((px - x0) * dx + (py - y0) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
};

// Compute bounding box for a stroke (used for selection highlight & hit-testing)
const getStrokeBounds = (stroke) => {
  if (!stroke || !Array.isArray(stroke.segments) || stroke.segments.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  stroke.segments.forEach((seg) => {
    if (!seg) return;
    if (seg.type === 'circle') {
      const r = Math.hypot(seg.x1 - seg.x0, seg.y1 - seg.y0);
      minX = Math.min(minX, seg.x0 - r);
      minY = Math.min(minY, seg.y0 - r);
      maxX = Math.max(maxX, seg.x0 + r);
      maxY = Math.max(maxY, seg.y0 + r);
    } else {
      minX = Math.min(minX, seg.x0, seg.x1);
      minY = Math.min(minY, seg.y0, seg.y1);
      maxX = Math.max(maxX, seg.x0, seg.x1);
      maxY = Math.max(maxY, seg.y0, seg.y1);
    }
  });

  if (!Number.isFinite(minX)) return null;
  return { minX, minY, maxX, maxY };
};

// Check whether pointer (x, y) hits a stroke
const hitTestStroke = (stroke, x, y) => {
  if (!stroke || !Array.isArray(stroke.segments) || stroke.segments.length === 0) return false;

  for (let i = 0; i < stroke.segments.length; i++) {
    const seg = stroke.segments[i];
    if (!seg) continue;
    const pad = Math.max(10, (seg.size || 4) + 6);

    if (seg.type === 'circle') {
      const r = Math.hypot(seg.x1 - seg.x0, seg.y1 - seg.y0);
      const dist = Math.hypot(x - seg.x0, y - seg.y0);
      // Allow clicking anywhere on or inside the circle to grab & move it
      if (dist <= r + pad) return true;
    } else if (seg.type === 'rect') {
      const minX = Math.min(seg.x0, seg.x1) - pad;
      const maxX = Math.max(seg.x0, seg.x1) + pad;
      const minY = Math.min(seg.y0, seg.y1) - pad;
      const maxY = Math.max(seg.y0, seg.y1) + pad;
      if (x >= minX && x <= maxX && y >= minY && y <= maxY) return true;
    } else {
      if (pointToSegmentDist(x, y, seg.x0, seg.y0, seg.x1, seg.y1) <= pad) {
        return true;
      }
    }
  }
  return false;
};

const translateSegments = (segments, dx, dy) =>
  segments.map((seg) => ({
    ...seg,
    x0: seg.x0 + dx,
    y0: seg.y0 + dy,
    x1: seg.x1 + dx,
    y1: seg.y1 + dy,
  }));

const BOARD_BG_OPTIONS = [
  { id: 'midnight', label: 'Midnight', hex: '#020617', isLight: false },
  { id: 'slate', label: 'Slate', hex: '#0f172a', isLight: false },
  { id: 'blueprint', label: 'Blueprint', hex: '#0c2240', isLight: false },
  { id: 'forest', label: 'Forest', hex: '#0b221a', isLight: false },
  { id: 'paper', label: 'Paper', hex: '#f7f5ee', isLight: true },
  { id: 'white', label: 'White', hex: '#ffffff', isLight: true },
];

const HANDLE_PAD = 8;

// Check if pointer (x, y) is on one of the 4 corner resize handles of the selection box
const getResizeHandleAtPoint = (bounds, x, y) => {
  if (!bounds) return null;
  const bx = bounds.minX - HANDLE_PAD;
  const by = bounds.minY - HANDLE_PAD;
  const bw = bounds.maxX - bounds.minX + HANDLE_PAD * 2;
  const bh = bounds.maxY - bounds.minY + HANDLE_PAD * 2;
  const hitR = 12;

  const corners = [
    { key: 'nw', hx: bx, hy: by },
    { key: 'ne', hx: bx + bw, hy: by },
    { key: 'sw', hx: bx, hy: by + bh },
    { key: 'se', hx: bx + bw, hy: by + bh },
  ];

  for (const c of corners) {
    if (Math.hypot(x - c.hx, y - c.hy) <= hitR) {
      return c.key;
    }
  }
  return null;
};

// Scale all segments relative to the opposite corner anchor when dragging a resize handle
const scaleSegmentsFromAnchor = (segments, origBounds, handle, px, py) => {
  const origW = Math.max(12, origBounds.maxX - origBounds.minX);
  const origH = Math.max(12, origBounds.maxY - origBounds.minY);

  const anchorX = handle.includes('e') ? origBounds.minX : origBounds.maxX;
  const anchorY = handle.includes('s') ? origBounds.minY : origBounds.maxY;

  const rawW = handle.includes('e') ? px - anchorX : anchorX - px;
  const rawH = handle.includes('s') ? py - anchorY : anchorY - py;

  const minBox = 16;
  const sx = Math.max(minBox / origW, Math.min(6, rawW / origW));
  const sy = Math.max(minBox / origH, Math.min(6, rawH / origH));

  // Keep circles proportional so they don't distort unexpectedly
  const isCircleOnly = segments.every((s) => s && s.type === 'circle');
  const uniform = Math.max(sx, sy);
  const fx = isCircleOnly ? uniform : sx;
  const fy = isCircleOnly ? uniform : sy;

  return segments.map((seg) => ({
    ...seg,
    x0: anchorX + (seg.x0 - anchorX) * fx,
    y0: anchorY + (seg.y0 - anchorY) * fy,
    x1: anchorX + (seg.x1 - anchorX) * fx,
    y1: anchorY + (seg.y1 - anchorY) * fy,
  }));
};

const cloneSegments = (segments) => segments.map((seg) => ({ ...seg }));

const Whiteboard = ({ active, meetingId: propMeetingId, isHost = false }) => {
  const { id: paramMeetingId } = useParams();
  const meetingId = propMeetingId || paramMeetingId;
  const canvasRef = useRef(null);
  const contextRef = useRef(null);
  const containerRef = useRef(null);
  const { socket } = useSocket();
  const { user } = useAuth();
  const myUserId = user?._id ? String(user._id) : 'anon';

  const [isDrawing, setIsDrawing] = useState(false);
  const [isDraggingShape, setIsDraggingShape] = useState(false);
  const [isResizingShape, setIsResizingShape] = useState(false);
  const [hoveringShape, setHoveringShape] = useState(false);
  const [hoverHandle, setHoverHandle] = useState(null); // 'nw' | 'ne' | 'sw' | 'se' | null
  const [activeDrawers, setActiveDrawers] = useState([]); // [{ id, name }] shown to Host in bottom-right
  const drawerTimersRef = useRef({});
  const myUserName = user?.fullName || 'Someone';
  const [color, setColor] = useState('#8b5cf6'); // Default violet
  const [boardBg, setBoardBg] = useState(() => {
    try {
      return localStorage.getItem('pulse-board-bg') || '#020617';
    } catch {
      return '#020617';
    }
  });
  const [brushSize, setBrushSize] = useState(4);
  const [tool, setTool] = useState('pencil'); // 'select', 'pencil', 'eraser', 'highlighter', 'line', 'rect', 'circle'

  const activeBoardMeta = BOARD_BG_OPTIONS.find((b) => b.hex === boardBg) || BOARD_BG_OPTIONS[0];

  const handleSelectBoardBg = (hex) => {
    setBoardBg(hex);
    try {
      localStorage.setItem('pulse-board-bg', hex);
    } catch {
      // ignore storage errors
    }
  };

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startImageDataRef = useRef(null);
  const currentStrokeIdRef = useRef(null);
  const selectedStrokeIdRef = useRef(null);
  const dragOriginalSegmentsRef = useRef(null);
  const resizeHandleRef = useRef(null);
  const resizeOrigBoundsRef = useRef(null);
  const lastMoveEmitRef = useRef(0);
  const strokesRef = useRef([]);
  const undoStackRef = useRef([]); // [{ kind: 'stroke', strokeId } | { kind: 'move', strokeId, prevSegments } | { kind: 'clear-mine' | 'clear-all', strokes }]
  const storageKey = `pulse-whiteboard-v2-${meetingId || 'default'}`;
  const undoStorageKey = `pulse-whiteboard-undo-v1-${meetingId || 'default'}-${myUserId}`;

  const saveUndoStackLocally = (stack) => {
    try {
      sessionStorage.setItem(undoStorageKey, JSON.stringify(stack));
    } catch {
      // Ignore storage quota errors
    }
  };

  const loadUndoStackLocally = () => {
    try {
      const saved = sessionStorage.getItem(undoStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore malformed storage data
    }
    return [];
  };

  const saveStrokesLocally = (strokes) => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(strokes));
    } catch {
      // Ignore storage quota errors
    }
  };

  const loadStrokesLocally = () => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) {
        return normalizeStrokes(JSON.parse(saved));
      }
    } catch {
      // Ignore malformed storage data
    }
    return [];
  };

  const drawShape = (context, type, x0, y0, x1, y1, strokeColor, size) => {
    context.save();
    context.beginPath();
    const isEraser = type === 'eraser';
    context.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
    context.strokeStyle = isEraser ? 'rgba(0,0,0,1)' : strokeColor;
    context.lineWidth = size;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.globalAlpha = type === 'highlighter' ? 0.45 : 1.0;

    if (type === 'rect') {
      context.rect(x0, y0, x1 - x0, y1 - y0);
      context.stroke();
    } else if (type === 'circle') {
      const radius = Math.sqrt(Math.pow(x1 - x0, 2) + Math.pow(y1 - y0, 2));
      context.arc(x0, y0, radius, 0, 2 * Math.PI);
      context.stroke();
    } else if (type === 'line') {
      context.moveTo(x0, y0);
      context.lineTo(x1, y1);
      context.stroke();
    } else {
      // pencil, eraser, or highlighter
      context.moveTo(x0, y0);
      context.lineTo(x1, y1);
      context.stroke();
    }
    context.closePath();
    context.restore();
  };

  const drawSelectionBox = (context, stroke) => {
    const bounds = getStrokeBounds(stroke);
    if (!bounds) return;

    const pad = HANDLE_PAD;
    const bx = bounds.minX - pad;
    const by = bounds.minY - pad;
    const bw = bounds.maxX - bounds.minX + pad * 2;
    const bh = bounds.maxY - bounds.minY + pad * 2;

    context.save();
    context.strokeStyle = '#38bdf8';
    context.lineWidth = 1.6;
    context.setLineDash([6, 4]);
    context.strokeRect(bx, by, bw, bh);
    context.setLineDash([]);

    // Interactive corner resize handles (white core + sky border for clear visibility on any board color)
    const hs = 9;
    [
      [bx, by],
      [bx + bw, by],
      [bx, by + bh],
      [bx + bw, by + bh],
    ].forEach(([hx, hy]) => {
      context.fillStyle = '#ffffff';
      context.strokeStyle = '#0284c7';
      context.lineWidth = 2;
      context.beginPath();
      context.roundRect(hx - hs / 2, hy - hs / 2, hs, hs, 2);
      context.fill();
      context.stroke();
    });
    context.restore();
  };

  const redrawAll = (strokes = strokesRef.current, showSelection = true) => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return;

    const prevStroke = context.strokeStyle;
    const prevWidth = context.lineWidth;
    const prevAlpha = context.globalAlpha;

    context.clearRect(0, 0, canvas.width, canvas.height);

    strokes.forEach((stroke) => {
      if (!stroke || !Array.isArray(stroke.segments)) return;
      stroke.segments.forEach((seg) => {
        if (!seg || seg.type === 'start-draw') return;
        drawShape(context, seg.type || 'pencil', seg.x0, seg.y0, seg.x1, seg.y1, seg.strokeColor, seg.size);
      });
    });

    if (showSelection && tool === 'select' && selectedStrokeIdRef.current) {
      const sel = strokes.find((s) => s.id === selectedStrokeIdRef.current);
      if (sel) drawSelectionBox(context, sel);
    }

    context.strokeStyle = prevStroke;
    context.lineWidth = prevWidth;
    context.globalAlpha = prevAlpha;
  };

  const canModifyStroke = (stroke) => {
    if (!stroke) return false;
    return isHost || String(stroke.ownerId) === myUserId;
  };

  const findStrokeAtPoint = (x, y) => {
    for (let i = strokesRef.current.length - 1; i >= 0; i--) {
      const stroke = strokesRef.current[i];
      if (!canModifyStroke(stroke)) continue;
      if (hitTestStroke(stroke, x, y)) {
        return stroke;
      }
    }
    return null;
  };

  useEffect(() => {
    if (tool !== 'select') {
      selectedStrokeIdRef.current = null;
      resizeHandleRef.current = null;
      resizeOrigBoundsRef.current = null;
      setHoveringShape(false);
      setHoverHandle(null);
      setIsDraggingShape(false);
      setIsResizingShape(false);
    }
    if (active) {
      redrawAll(strokesRef.current);
    }
  }, [tool]);

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const syncCanvasSizeAndRedraw = () => {
      const parent = canvas.parentElement;
      const nextWidth = (parent ? parent.clientWidth : container.clientWidth - 64) || 600;
      const nextHeight = (parent ? parent.clientHeight : container.clientHeight - 64) || 500;
      if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
        canvas.width = nextWidth;
        canvas.height = nextHeight;
      }

      const context = canvas.getContext('2d');
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.strokeStyle = tool === 'eraser' ? 'rgba(0,0,0,1)' : color;
      context.lineWidth = brushSize;
      contextRef.current = context;

      redrawAll(strokesRef.current);
    };

    const localStrokes = loadStrokesLocally();
    if (localStrokes.length > 0 || strokesRef.current.length === 0) {
      strokesRef.current = localStrokes;
    }
    if (undoStackRef.current.length === 0) {
      undoStackRef.current = loadUndoStackLocally();
    }

    syncCanvasSizeAndRedraw();
    const rafId = requestAnimationFrame(syncCanvasSizeAndRedraw);

    const handleResize = () => {
      syncCanvasSizeAndRedraw();
    };

    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(rafId);
      saveStrokesLocally(strokesRef.current);
      window.removeEventListener('resize', handleResize);
    };
  }, [active, socket, storageKey]);

  useEffect(() => {
    if (contextRef.current) {
      contextRef.current.strokeStyle = tool === 'eraser' ? 'rgba(0,0,0,1)' : color;
      contextRef.current.lineWidth = brushSize;
    }
  }, [color, brushSize, tool, boardBg]);

  useEffect(() => {
    if (!socket) return;

    const onBoardSync = (payload) => {
      const rawStrokes = Array.isArray(payload) ? payload : payload?.strokes;
      const initialized = Array.isArray(payload) ? rawStrokes.length > 0 : !!payload?.initialized;

      if (initialized && Array.isArray(rawStrokes)) {
        strokesRef.current = normalizeStrokes(rawStrokes);
        saveStrokesLocally(strokesRef.current);
        redrawAll(strokesRef.current);
      }
    };

    const onDraw = (payload) => {
      const { type, x0, y0, x1, y1, strokeColor, size, strokeId, ownerId, ownerName } = payload || {};
      const resolvedOwner = ownerId ? String(ownerId) : null;

      // Show live "who is drawing + pen icon" indicator in bottom-right corner for the Host
      if (isHost && resolvedOwner && resolvedOwner !== myUserId) {
        const displayName = ownerName || 'Attendee';
        setActiveDrawers((prev) => {
          const exists = prev.some((d) => d.id === resolvedOwner);
          if (exists) {
            return prev.map((d) => (d.id === resolvedOwner ? { ...d, name: displayName } : d));
          }
          return [...prev, { id: resolvedOwner, name: displayName }];
        });

        if (drawerTimersRef.current[resolvedOwner]) {
          clearTimeout(drawerTimersRef.current[resolvedOwner]);
        }
        drawerTimersRef.current[resolvedOwner] = setTimeout(() => {
          setActiveDrawers((prev) => prev.filter((d) => d.id !== resolvedOwner));
          delete drawerTimersRef.current[resolvedOwner];
        }, 2200);
      }

      if (type === 'start-draw') {
        const id = strokeId || `${resolvedOwner || 'peer'}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        if (!strokesRef.current.some((s) => s.id === id)) {
          strokesRef.current.push({ id, ownerId: resolvedOwner, segments: [] });
          if (strokesRef.current.length > 300) {
            strokesRef.current.shift();
          }
        }
        return;
      }

      const segment = { type: type || 'pencil', x0, y0, x1, y1, strokeColor, size };
      let targetStroke = strokeId ? strokesRef.current.find((s) => s.id === strokeId) : null;
      if (!targetStroke && resolvedOwner) {
        for (let i = strokesRef.current.length - 1; i >= 0; i--) {
          if (strokesRef.current[i].ownerId === resolvedOwner) {
            targetStroke = strokesRef.current[i];
            break;
          }
        }
      }
      if (!targetStroke) {
        const id = strokeId || `${resolvedOwner || 'peer'}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        targetStroke = { id, ownerId: resolvedOwner, segments: [] };
        strokesRef.current.push(targetStroke);
      }

      targetStroke.segments.push(segment);
      saveStrokesLocally(strokesRef.current);

      if (!active) return;

      const context = contextRef.current;
      if (!context) return;

      const currentStroke = context.strokeStyle;
      const currentWidth = context.lineWidth;
      const currentAlpha = context.globalAlpha;

      drawShape(context, segment.type, x0, y0, x1, y1, strokeColor, size);

      context.strokeStyle = currentStroke;
      context.lineWidth = currentWidth;
      context.globalAlpha = currentAlpha;
    };

    const onStrokeMoved = ({ strokeId, segments }) => {
      if (!strokeId || !Array.isArray(segments)) return;
      const target = strokesRef.current.find((s) => s.id === strokeId);
      if (!target) return;
      target.segments = segments;
      saveStrokesLocally(strokesRef.current);
      if (active) {
        redrawAll(strokesRef.current);
      }
    };

    const onClearBoard = (payload) => {
      const clearAll = payload === undefined ? true : Boolean(payload?.clearAll);
      if (clearAll) {
        if (payload?.byUserId && String(payload.byUserId) !== myUserId) {
          const myCleared = strokesRef.current.filter((s) => String(s.ownerId) === myUserId);
          if (myCleared.length > 0) {
            undoStackRef.current.push({ kind: 'clear-mine', strokes: myCleared });
            if (undoStackRef.current.length > 50) {
              undoStackRef.current.shift();
            }
            saveUndoStackLocally(undoStackRef.current);
          }
        }
        strokesRef.current = [];
        selectedStrokeIdRef.current = null;
        saveStrokesLocally([]);
      } else if (payload?.ownerId) {
        const targetOwner = String(payload.ownerId);
        strokesRef.current = strokesRef.current.filter((s) => String(s.ownerId) !== targetOwner);
        if (selectedStrokeIdRef.current && !strokesRef.current.some((s) => s.id === selectedStrokeIdRef.current)) {
          selectedStrokeIdRef.current = null;
        }
        saveStrokesLocally(strokesRef.current);
      }
      redrawAll(strokesRef.current);
    };

    const onUndoBoard = (payload) => {
      const targetId = payload?.strokeId;
      const targetOwner = payload?.ownerId ? String(payload.ownerId) : null;

      let removeIdx = -1;
      if (targetId) {
        // When a specific strokeId is provided, NEVER fall back to removing another stroke
        removeIdx = strokesRef.current.findIndex((s) => s.id === targetId);
      } else if (targetOwner) {
        for (let i = strokesRef.current.length - 1; i >= 0; i--) {
          if (String(strokesRef.current[i].ownerId) === targetOwner) {
            removeIdx = i;
            break;
          }
        }
      }

      if (removeIdx !== -1) {
        const [removed] = strokesRef.current.splice(removeIdx, 1);
        if (selectedStrokeIdRef.current === removed.id) {
          selectedStrokeIdRef.current = null;
        }
        saveStrokesLocally(strokesRef.current);
        redrawAll(strokesRef.current);
      }
    };

    socket.on('board-sync', onBoardSync);
    socket.on('draw', onDraw);
    socket.on('stroke-moved', onStrokeMoved);
    socket.on('clear-board', onClearBoard);
    socket.on('undo-board', onUndoBoard);

    if (active) {
      socket.emit('request-board-sync', { meetingId });
    }

    return () => {
      socket.off('board-sync', onBoardSync);
      socket.off('draw', onDraw);
      socket.off('stroke-moved', onStrokeMoved);
      socket.off('clear-board', onClearBoard);
      socket.off('undo-board', onUndoBoard);
      Object.values(drawerTimersRef.current).forEach((t) => clearTimeout(t));
      drawerTimersRef.current = {};
    };
  }, [socket, storageKey, active, meetingId, myUserId, isHost]);

  const startDrawing = ({ nativeEvent }) => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return;

    const rect = canvas.getBoundingClientRect();
    const x = nativeEvent.clientX - rect.left;
    const y = nativeEvent.clientY - rect.top;

    // Select, Move & Resize tool mode
    if (tool === 'select') {
      // First check if user grabbed a corner resize handle on the currently selected shape
      if (selectedStrokeIdRef.current) {
        const currentSelected = strokesRef.current.find((s) => s.id === selectedStrokeIdRef.current);
        if (currentSelected && canModifyStroke(currentSelected)) {
          const bounds = getStrokeBounds(currentSelected);
          const handle = getResizeHandleAtPoint(bounds, x, y);
          if (handle) {
            resizeHandleRef.current = handle;
            resizeOrigBoundsRef.current = bounds;
            dragOriginalSegmentsRef.current = cloneSegments(currentSelected.segments);
            startXRef.current = x;
            startYRef.current = y;
            setIsResizingShape(true);
            setIsDraggingShape(false);
            return;
          }
        }
      }

      const hit = findStrokeAtPoint(x, y);
      if (hit) {
        selectedStrokeIdRef.current = hit.id;
        dragOriginalSegmentsRef.current = cloneSegments(hit.segments);
        resizeHandleRef.current = null;
        resizeOrigBoundsRef.current = null;
        startXRef.current = x;
        startYRef.current = y;
        setIsDraggingShape(true);
        setIsResizingShape(false);
        redrawAll(strokesRef.current);
      } else {
        selectedStrokeIdRef.current = null;
        dragOriginalSegmentsRef.current = null;
        resizeHandleRef.current = null;
        resizeOrigBoundsRef.current = null;
        setHoverHandle(null);
        redrawAll(strokesRef.current);
      }
      return;
    }

    setIsDrawing(true);
    startXRef.current = x;
    startYRef.current = y;

    const strokeId = `${myUserId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    currentStrokeIdRef.current = strokeId;

    strokesRef.current.push({
      id: strokeId,
      ownerId: myUserId,
      segments: [],
    });
    if (strokesRef.current.length > 300) {
      strokesRef.current.shift();
    }
    undoStackRef.current.push({ kind: 'stroke', strokeId });
    if (undoStackRef.current.length > 50) {
      undoStackRef.current.shift();
    }
    saveUndoStackLocally(undoStackRef.current);

    if (socket) {
      socket.emit('draw', {
        type: 'start-draw',
        strokeId,
        ownerId: myUserId,
        ownerName: myUserName,
        meetingId,
      });
    }

    startImageDataRef.current = context.getImageData(0, 0, canvas.width, canvas.height);

    if (tool === 'pencil' || tool === 'eraser' || tool === 'highlighter') {
      context.beginPath();
      context.moveTo(x, y);
    }

    canvas.lastX = x;
    canvas.lastY = y;
  };

  const draw = ({ nativeEvent }) => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return;

    const rect = canvas.getBoundingClientRect();
    const x = nativeEvent.clientX - rect.left;
    const y = nativeEvent.clientY - rect.top;

    // Select, Move & Resize tool dragging / hover feedback
    if (tool === 'select') {
      if (isResizingShape) {
        const selectedId = selectedStrokeIdRef.current;
        const origSegs = dragOriginalSegmentsRef.current;
        const origBounds = resizeOrigBoundsRef.current;
        const handle = resizeHandleRef.current;
        if (!selectedId || !origSegs || !origBounds || !handle) return;

        const target = strokesRef.current.find((s) => s.id === selectedId);
        if (!target) return;

        const scaledSegments = scaleSegmentsFromAnchor(origSegs, origBounds, handle, x, y);
        target.segments = scaledSegments;
        redrawAll(strokesRef.current);

        const now = Date.now();
        if (socket && now - lastMoveEmitRef.current > 35) {
          lastMoveEmitRef.current = now;
          socket.emit('move-stroke', {
            meetingId,
            userId: myUserId,
            strokeId: target.id,
            segments: scaledSegments,
            commit: false,
          });
        }
        return;
      }

      if (!isDraggingShape) {
        let nextHandle = null;
        if (selectedStrokeIdRef.current) {
          const sel = strokesRef.current.find((s) => s.id === selectedStrokeIdRef.current);
          if (sel && canModifyStroke(sel)) {
            nextHandle = getResizeHandleAtPoint(getStrokeBounds(sel), x, y);
          }
        }
        setHoverHandle(nextHandle);
        setHoveringShape(!nextHandle && Boolean(findStrokeAtPoint(x, y)));
        return;
      }

      const selectedId = selectedStrokeIdRef.current;
      const origSegs = dragOriginalSegmentsRef.current;
      if (!selectedId || !origSegs) return;

      const target = strokesRef.current.find((s) => s.id === selectedId);
      if (!target) return;

      const dx = x - startXRef.current;
      const dy = y - startYRef.current;
      const movedSegments = translateSegments(origSegs, dx, dy);
      target.segments = movedSegments;
      redrawAll(strokesRef.current);

      // Throttle live drag sync over Socket.io
      const now = Date.now();
      if (socket && now - lastMoveEmitRef.current > 35) {
        lastMoveEmitRef.current = now;
        socket.emit('move-stroke', {
          meetingId,
          userId: myUserId,
          strokeId: target.id,
          segments: movedSegments,
          commit: false,
        });
      }
      return;
    }

    if (!isDrawing) return;

    const activeColor = tool === 'eraser' ? 'transparent' : color;

    if (tool === 'pencil' || tool === 'eraser' || tool === 'highlighter') {
      const isEraser = tool === 'eraser';
      context.save();
      context.beginPath();
      context.moveTo(canvas.lastX, canvas.lastY);
      context.lineTo(x, y);

      context.globalCompositeOperation = isEraser ? 'destination-out' : 'source-over';
      context.strokeStyle = isEraser ? 'rgba(0,0,0,1)' : activeColor;
      context.lineWidth = brushSize;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.globalAlpha = tool === 'highlighter' ? 0.45 : 1.0;
      context.stroke();
      context.closePath();
      context.restore();

      const segment = {
        type: tool,
        x0: canvas.lastX,
        y0: canvas.lastY,
        x1: x,
        y1: y,
        strokeColor: activeColor,
        size: brushSize,
      };

      const strokeId = currentStrokeIdRef.current;
      let target = strokeId ? strokesRef.current.find((s) => s.id === strokeId) : null;
      if (!target) {
        target = { id: strokeId || `${myUserId}-${Date.now()}`, ownerId: myUserId, segments: [] };
        currentStrokeIdRef.current = target.id;
        strokesRef.current.push(target);
      }
      target.segments.push(segment);
      saveStrokesLocally(strokesRef.current);

      if (socket) {
        socket.emit('draw', { ...segment, strokeId: target.id, ownerId: myUserId, ownerName: myUserName, meetingId });
      }

      canvas.lastX = x;
      canvas.lastY = y;
    } else {
      if (startImageDataRef.current) {
        context.putImageData(startImageDataRef.current, 0, 0);
      }
      drawShape(context, tool, startXRef.current, startYRef.current, x, y, activeColor, brushSize);
    }
  };

  const stopDrawing = ({ nativeEvent }) => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return;

    // Finalize shape move or resize & push undo entry
    if (tool === 'select') {
      if (isResizingShape) {
        setIsResizingShape(false);
        const selectedId = selectedStrokeIdRef.current;
        const origSegs = dragOriginalSegmentsRef.current;
        const origBounds = resizeOrigBoundsRef.current;
        const handle = resizeHandleRef.current;
        const target = selectedId ? strokesRef.current.find((s) => s.id === selectedId) : null;

        if (target && origSegs && origBounds && handle) {
          const rect = canvas.getBoundingClientRect();
          const x = nativeEvent.clientX - rect.left;
          const y = nativeEvent.clientY - rect.top;
          const finalSegments = scaleSegmentsFromAnchor(origSegs, origBounds, handle, x, y);
          target.segments = finalSegments;
          saveStrokesLocally(strokesRef.current);

          undoStackRef.current.push({
            kind: 'move',
            strokeId: target.id,
            prevSegments: origSegs,
          });
          if (undoStackRef.current.length > 50) {
            undoStackRef.current.shift();
          }
          saveUndoStackLocally(undoStackRef.current);

          if (socket) {
            socket.emit('move-stroke', {
              meetingId,
              userId: myUserId,
              strokeId: target.id,
              segments: finalSegments,
              prevSegments: origSegs,
              commit: true,
            });
          }
          redrawAll(strokesRef.current);
        }

        dragOriginalSegmentsRef.current = null;
        resizeHandleRef.current = null;
        resizeOrigBoundsRef.current = null;
        return;
      }

      if (!isDraggingShape) return;
      setIsDraggingShape(false);

      const selectedId = selectedStrokeIdRef.current;
      const origSegs = dragOriginalSegmentsRef.current;
      const target = selectedId ? strokesRef.current.find((s) => s.id === selectedId) : null;

      if (target && origSegs) {
        const rect = canvas.getBoundingClientRect();
        const x = nativeEvent.clientX - rect.left;
        const y = nativeEvent.clientY - rect.top;
        const dx = x - startXRef.current;
        const dy = y - startYRef.current;

        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          const finalSegments = translateSegments(origSegs, dx, dy);
          target.segments = finalSegments;
          saveStrokesLocally(strokesRef.current);

          undoStackRef.current.push({
            kind: 'move',
            strokeId: target.id,
            prevSegments: origSegs,
          });
          if (undoStackRef.current.length > 50) {
            undoStackRef.current.shift();
          }
          saveUndoStackLocally(undoStackRef.current);

          if (socket) {
            socket.emit('move-stroke', {
              meetingId,
              userId: myUserId,
              strokeId: target.id,
              segments: finalSegments,
              prevSegments: origSegs,
              commit: true,
            });
          }
        }
        redrawAll(strokesRef.current);
      }

      dragOriginalSegmentsRef.current = null;
      return;
    }

    if (!isDrawing) return;
    setIsDrawing(false);

    const strokeId = currentStrokeIdRef.current;

    if (tool !== 'pencil' && tool !== 'eraser' && tool !== 'highlighter') {
      const rect = canvas.getBoundingClientRect();
      const x = nativeEvent.clientX - rect.left;
      const y = nativeEvent.clientY - rect.top;

      const activeColor = color;

      if (startImageDataRef.current) {
        context.putImageData(startImageDataRef.current, 0, 0);
      }
      drawShape(context, tool, startXRef.current, startYRef.current, x, y, activeColor, brushSize);

      const segment = {
        type: tool,
        x0: startXRef.current,
        y0: startYRef.current,
        x1: x,
        y1: y,
        strokeColor: activeColor,
        size: brushSize,
      };

      let target = strokeId ? strokesRef.current.find((s) => s.id === strokeId) : null;
      if (!target) {
        target = { id: strokeId || `${myUserId}-${Date.now()}`, ownerId: myUserId, segments: [] };
        strokesRef.current.push(target);
      }
      target.segments.push(segment);

      if (socket) {
        socket.emit('draw', { ...segment, strokeId: target.id, ownerId: myUserId, ownerName: myUserName, meetingId });
      }
    }

    // Remove empty stroke if click produced no segments
    if (strokeId) {
      const idx = strokesRef.current.findIndex((s) => s.id === strokeId);
      if (idx !== -1 && strokesRef.current[idx].segments.length === 0) {
        strokesRef.current.splice(idx, 1);
        for (let i = undoStackRef.current.length - 1; i >= 0; i--) {
          if (undoStackRef.current[i].kind === 'stroke' && undoStackRef.current[i].strokeId === strokeId) {
            undoStackRef.current.splice(i, 1);
            break;
          }
        }
        saveUndoStackLocally(undoStackRef.current);
      }
    }

    saveStrokesLocally(strokesRef.current);
    currentStrokeIdRef.current = null;
    startImageDataRef.current = null;
  };

  // Undo latest personal action (stroke, move, Clear Mine, or Clear All)
  const handleUndo = () => {
    const latest = undoStackRef.current.length > 0 ? undoStackRef.current[undoStackRef.current.length - 1] : null;

    if (latest && latest.kind === 'move') {
      undoStackRef.current.pop();
      saveUndoStackLocally(undoStackRef.current);

      const target = strokesRef.current.find((s) => s.id === latest.strokeId);
      if (target && Array.isArray(latest.prevSegments)) {
        target.segments = latest.prevSegments;
        saveStrokesLocally(strokesRef.current);
        redrawAll(strokesRef.current);
      }

      if (socket) {
        socket.emit('undo-board', {
          meetingId,
          userId: myUserId,
        });
      }
      return;
    }

    if (latest && (latest.kind === 'clear-mine' || latest.kind === 'clear-all')) {
      undoStackRef.current.pop();
      saveUndoStackLocally(undoStackRef.current);

      const existingIds = new Set(strokesRef.current.map((s) => s.id));
      const restored = normalizeStrokes(latest.strokes).filter((s) => !existingIds.has(s.id));
      strokesRef.current.push(...restored);
      saveStrokesLocally(strokesRef.current);
      redrawAll(strokesRef.current);

      if (socket) {
        socket.emit('undo-board', {
          meetingId,
          userId: myUserId,
        });
      }
      return;
    }

    let removeIdx = -1;
    for (let i = strokesRef.current.length - 1; i >= 0; i--) {
      if (String(strokesRef.current[i].ownerId) === myUserId) {
        removeIdx = i;
        break;
      }
    }
    if (removeIdx === -1) return;

    const [removed] = strokesRef.current.splice(removeIdx, 1);
    if (selectedStrokeIdRef.current === removed.id) {
      selectedStrokeIdRef.current = null;
    }
    for (let i = undoStackRef.current.length - 1; i >= 0; i--) {
      if (undoStackRef.current[i].kind === 'stroke' && undoStackRef.current[i].strokeId === removed.id) {
        undoStackRef.current.splice(i, 1);
        break;
      }
    }
    saveUndoStackLocally(undoStackRef.current);
    saveStrokesLocally(strokesRef.current);
    redrawAll(strokesRef.current);

    if (socket) {
      socket.emit('undo-board', {
        meetingId,
        userId: myUserId,
        strokeId: removed.id,
      });
    }
  };

  // Clear ONLY the current user's drawings (undoable!)
  const handleClearMine = () => {
    const removedMine = strokesRef.current.filter((s) => String(s.ownerId) === myUserId);
    if (removedMine.length === 0) return;
    if (!window.confirm('Clear only your own drawings from the whiteboard?')) return;

    undoStackRef.current.push({ kind: 'clear-mine', strokes: removedMine });
    if (undoStackRef.current.length > 50) {
      undoStackRef.current.shift();
    }
    saveUndoStackLocally(undoStackRef.current);

    strokesRef.current = strokesRef.current.filter((s) => String(s.ownerId) !== myUserId);
    selectedStrokeIdRef.current = null;
    saveStrokesLocally(strokesRef.current);
    redrawAll(strokesRef.current);

    if (socket) {
      socket.emit('clear-board', {
        meetingId,
        userId: myUserId,
        clearAll: false,
      });
    }
  };

  // Clear ALL participants' drawings (Host only, undoable!)
  const handleClearAll = () => {
    if (!isHost) return;
    if (!window.confirm('Are you sure you want to clear everyone\'s drawings from the entire whiteboard?')) return;

    if (strokesRef.current.length > 0) {
      undoStackRef.current.push({ kind: 'clear-all', strokes: [...strokesRef.current] });
      if (undoStackRef.current.length > 50) {
        undoStackRef.current.shift();
      }
      saveUndoStackLocally(undoStackRef.current);
    }

    strokesRef.current = [];
    selectedStrokeIdRef.current = null;
    saveStrokesLocally([]);
    redrawAll([]);

    if (socket) {
      socket.emit('clear-board', {
        meetingId,
        userId: myUserId,
        clearAll: true,
      });
    }
  };

  const handleExport = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Export clean canvas with chosen board background color & no selection overlay
    redrawAll(strokesRef.current, false);
    const out = document.createElement('canvas');
    out.width = canvas.width;
    out.height = canvas.height;
    const octx = out.getContext('2d');
    octx.fillStyle = boardBg;
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, 0, 0);
    const link = document.createElement('a');
    link.download = `whiteboard-${meetingId || 'canvas'}-${Date.now()}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
    redrawAll(strokesRef.current, true);
  };

  const activeHandle = isResizingShape ? resizeHandleRef.current : hoverHandle;
  const cursorClass =
    tool === 'select'
      ? activeHandle === 'nw' || activeHandle === 'se'
        ? 'cursor-nwse-resize'
        : activeHandle === 'ne' || activeHandle === 'sw'
        ? 'cursor-nesw-resize'
        : isDraggingShape
        ? 'cursor-grabbing'
        : hoveringShape
        ? 'cursor-grab'
        : 'cursor-default'
      : 'cursor-crosshair';

  return (
    <div ref={containerRef} className={`${active ? 'flex' : 'hidden'} relative w-full h-full min-h-[500px] bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex-col shadow-2xl`}>
      {/* Clean Single-Row Top Header Bar (Zero overlap, zero scrollbar!) */}
      <div className="h-14 flex items-center justify-between gap-3 px-4 bg-slate-950/90 backdrop-blur border-b border-slate-800 select-none z-10 shrink-0">
        <div className="flex items-center gap-2 shrink-0">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
          <span className="text-xs font-bold tracking-wider text-slate-200 uppercase whitespace-nowrap">
            PULSE Canvas
          </span>
        </div>

        {/* Actions buttons (always crisp single line!) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleUndo}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white rounded-lg transition text-xs font-semibold whitespace-nowrap shrink-0"
            title="Undo your last action"
          >
            <Undo className="w-3.5 h-3.5" />
            Undo
          </button>

          <button
            type="button"
            onClick={handleClearMine}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-950/40 border border-amber-900/60 text-amber-300 hover:bg-amber-900 hover:text-white rounded-lg transition text-xs font-semibold whitespace-nowrap shrink-0"
            title="Clear only your own drawings"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Mine
          </button>

          {isHost && (
            <button
              type="button"
              onClick={handleClearAll}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-red-950/40 border border-red-900/60 text-red-400 hover:bg-red-900 hover:text-white rounded-lg transition text-xs font-semibold whitespace-nowrap shrink-0"
              title="Clear everyone's drawings (Host only)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          )}

          <button
            onClick={handleExport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white rounded-lg transition text-xs font-semibold whitespace-nowrap shrink-0"
            title="Download Whiteboard as PNG"
          >
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
        </div>
      </div>

      {/* Main Board Workarea */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Left Vertical Tools Bar */}
        <div className="w-16 bg-slate-950/40 border-r border-slate-800 flex flex-col items-center py-4 gap-3 select-none z-10 shrink-0">
          {/* Select / Move Tool */}
          <button
            onClick={() => setTool('select')}
            className={`p-2.5 rounded-xl transition-all duration-200 ${
              tool === 'select'
                ? 'bg-sky-600 text-white shadow-lg shadow-sky-950/30'
                : 'hover:bg-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Select & Move Shape"
          >
            <Move className="w-4.5 h-4.5" />
          </button>

          <div className="w-8 h-[1px] bg-slate-800 my-0.5"></div>

          <button
            onClick={() => setTool('pencil')}
            className={`p-2.5 rounded-xl transition-all duration-200 ${
              tool === 'pencil'
                ? 'bg-primary-600 text-white shadow-lg shadow-primary-950/30'
                : 'hover:bg-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Pencil / Draw"
          >
            <Edit2 className="w-4.5 h-4.5" />
          </button>

          <button
            onClick={() => setTool('highlighter')}
            className={`p-2.5 rounded-xl transition-all duration-200 ${
              tool === 'highlighter'
                ? 'bg-primary-600 text-white shadow-lg shadow-primary-950/30'
                : 'hover:bg-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Highlighter"
          >
            <Highlighter className="w-4.5 h-4.5" />
          </button>

          <button
            onClick={() => setTool('eraser')}
            className={`p-2.5 rounded-xl transition-all duration-200 ${
              tool === 'eraser'
                ? 'bg-primary-600 text-white shadow-lg shadow-primary-950/30'
                : 'hover:bg-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Eraser"
          >
            <Eraser className="w-4.5 h-4.5" />
          </button>

          <div className="w-8 h-[1px] bg-slate-800 my-0.5"></div>

          {/* Shape Tools */}
          <button
            onClick={() => setTool('line')}
            className={`p-2.5 rounded-xl transition-all duration-200 ${
              tool === 'line'
                ? 'bg-primary-600 text-white shadow-lg shadow-primary-950/30'
                : 'hover:bg-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Straight Line"
          >
            <Minus className="w-4.5 h-4.5 rotate-45" />
          </button>

          <button
            onClick={() => setTool('rect')}
            className={`p-2.5 rounded-xl transition-all duration-200 ${
              tool === 'rect'
                ? 'bg-primary-600 text-white shadow-lg shadow-primary-950/30'
                : 'hover:bg-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Rectangle"
          >
            <Square className="w-4.5 h-4.5" />
          </button>

          <button
            onClick={() => setTool('circle')}
            className={`p-2.5 rounded-xl transition-all duration-200 ${
              tool === 'circle'
                ? 'bg-primary-600 text-white shadow-lg shadow-primary-950/30'
                : 'hover:bg-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Circle"
          >
            <Circle className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Drawing Workspace */}
        <div
          className={`flex-1 relative overflow-hidden transition-colors duration-300 ${cursorClass}`}
          style={{ backgroundColor: boardBg }}
        >
          {/* Adaptive subtle dot-grid pattern */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              backgroundImage: activeBoardMeta.isLight
                ? 'radial-gradient(rgba(15, 23, 42, 0.16) 1px, transparent 1px)'
                : 'radial-gradient(rgba(129, 140, 248, 0.22) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
            }}
          />

          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.preventDefault();
              try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch {}
              startDrawing(e);
            }}
            onPointerMove={(e) => {
              if (e.pointerType === 'touch') e.preventDefault();
              draw(e);
            }}
            onPointerUp={(e) => {
              try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch {}
              stopDrawing(e);
            }}
            onPointerCancel={(e) => {
              try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch {}
              stopDrawing(e);
            }}
            onPointerLeave={stopDrawing}
            style={{ touchAction: 'none' }}
            className="absolute inset-0 w-full h-full block touch-none select-none"
          />

          {/* Floating Bottom Control Pill (Board Color · Ink Color · Brush Size) */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-3.5 py-2 rounded-2xl bg-slate-950/90 border border-slate-700/80 backdrop-blur-xl shadow-[0_12px_40px_rgba(0,0,0,0.45)] max-w-[96%] overflow-x-auto select-none">
            {/* Board Background Color Switcher */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Board</span>
              <div className="flex items-center gap-1.5">
                {BOARD_BG_OPTIONS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => handleSelectBoardBg(b.hex)}
                    title={`Board: ${b.label}`}
                    className={`w-[18px] h-[18px] rounded-md border transition-all ${
                      boardBg === b.hex
                        ? 'scale-110 border-sky-400 ring-2 ring-sky-400/50'
                        : 'border-slate-500/70 hover:scale-110'
                    }`}
                    style={{ backgroundColor: b.hex }}
                  />
                ))}
              </div>
            </div>

            <span className="w-px h-5 bg-slate-700/80 shrink-0" />

            {tool === 'select' ? (
              <span className="text-[11px] font-semibold text-sky-300 whitespace-nowrap shrink-0 px-1">
                Drag to move · Corners to resize
              </span>
            ) : (
              <>
                {tool !== 'eraser' && (
                  <>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Ink</span>
                      <div className="flex items-center gap-1.5">
                        {['#8b5cf6', '#ef4444', '#10b981', '#3b82f6', '#f59e0b', '#0f172a', '#ffffff'].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setColor(c)}
                            className={`w-[18px] h-[18px] rounded-full border transition-all ${
                              color === c
                                ? 'scale-120 border-white ring-2 ring-primary-500 shadow-lg'
                                : 'border-slate-500/50 hover:scale-110'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                    <span className="w-px h-5 bg-slate-700/80 shrink-0" />
                  </>
                )}

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Size</span>
                  <input
                    type="range"
                    min="2"
                    max="24"
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-20 accent-primary-500 bg-slate-700 rounded-lg cursor-pointer h-1.5"
                  />
                  <span className="text-[11px] text-slate-200 font-mono w-7 text-right font-bold tabular-nums">{brushSize}px</span>
                </div>
              </>
            )}
          </div>

          {/* Live Drawer Indicator (Host only, top-right so bottom-right stays free for minimized video PiP) */}
          {isHost && activeDrawers.length > 0 && (
            <div className="absolute top-4 right-4 z-20 pointer-events-none flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#150D29]/90 border border-[#625DF5]/50 backdrop-blur-md shadow-xl text-xs font-medium text-white">
              <span className="truncate max-w-[200px]">
                {activeDrawers.map((d) => d.name).join(', ')}
              </span>
              <PenTool className="w-3.5 h-3.5 text-primary-400 animate-pulse shrink-0" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default React.memo(Whiteboard);
