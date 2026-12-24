import React, { useRef, useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { Edit2, Eraser, Highlighter, Square, Circle, Minus, Trash2, Download, Undo } from 'lucide-react';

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
  const [color, setColor] = useState('#8b5cf6'); // Default violet
  const [brushSize, setBrushSize] = useState(4);
  const [tool, setTool] = useState('pencil'); // 'pencil', 'eraser', 'highlighter', 'line', 'rect', 'circle'

  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const startImageDataRef = useRef(null);
  const currentStrokeIdRef = useRef(null);
  const strokesRef = useRef([]);
  const undoStackRef = useRef([]); // [{ kind: 'stroke', strokeId } | { kind: 'clear-mine' | 'clear-all', strokes }]
  const storageKey = `inmeet-whiteboard-v2-${meetingId || 'default'}`;
  const undoStorageKey = `inmeet-whiteboard-undo-v1-${meetingId || 'default'}-${myUserId}`;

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
    context.beginPath();
    context.strokeStyle = strokeColor;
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
    context.globalAlpha = 1.0; // restore default
  };

  const redrawAll = (strokes = strokesRef.current) => {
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

    context.strokeStyle = prevStroke;
    context.lineWidth = prevWidth;
    context.globalAlpha = prevAlpha;
  };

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
      context.strokeStyle = tool === 'eraser' ? '#020617' : color;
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
      contextRef.current.strokeStyle = tool === 'eraser' ? '#020617' : color;
      contextRef.current.lineWidth = brushSize;
    }
  }, [color, brushSize, tool]);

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
      const { type, x0, y0, x1, y1, strokeColor, size, strokeId, ownerId } = payload || {};
      const resolvedOwner = ownerId ? String(ownerId) : null;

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

    const onClearBoard = (payload) => {
      const clearAll = payload === undefined ? true : Boolean(payload?.clearAll);
      if (clearAll) {
        // Save attendee's own strokes so they can undo to restore their own work too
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
        saveStrokesLocally([]);
      } else if (payload?.ownerId) {
        const targetOwner = String(payload.ownerId);
        strokesRef.current = strokesRef.current.filter((s) => String(s.ownerId) !== targetOwner);
        saveStrokesLocally(strokesRef.current);
      }
      redrawAll(strokesRef.current);
    };

    const onUndoBoard = (payload) => {
      const targetId = payload?.strokeId;
      const targetOwner = payload?.ownerId ? String(payload.ownerId) : null;

      let removeIdx = -1;
      if (targetId) {
        removeIdx = strokesRef.current.findIndex((s) => s.id === targetId);
      }
      if (removeIdx === -1 && targetOwner) {
        for (let i = strokesRef.current.length - 1; i >= 0; i--) {
          if (String(strokesRef.current[i].ownerId) === targetOwner) {
            removeIdx = i;
            break;
          }
        }
      }

      if (removeIdx !== -1) {
        strokesRef.current.splice(removeIdx, 1);
        saveStrokesLocally(strokesRef.current);
        redrawAll(strokesRef.current);
      }
    };

    socket.on('board-sync', onBoardSync);
    socket.on('draw', onDraw);
    socket.on('clear-board', onClearBoard);
    socket.on('undo-board', onUndoBoard);

    if (active) {
      socket.emit('request-board-sync', { meetingId });
    }

    return () => {
      socket.off('board-sync', onBoardSync);
      socket.off('draw', onDraw);
      socket.off('clear-board', onClearBoard);
      socket.off('undo-board', onUndoBoard);
    };
  }, [socket, storageKey, active, meetingId, myUserId]);

  const startDrawing = ({ nativeEvent }) => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return;

    const rect = canvas.getBoundingClientRect();
    const x = nativeEvent.clientX - rect.left;
    const y = nativeEvent.clientY - rect.top;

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
    if (!isDrawing) return;

    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return;

    const rect = canvas.getBoundingClientRect();
    const x = nativeEvent.clientX - rect.left;
    const y = nativeEvent.clientY - rect.top;

    const activeColor = tool === 'eraser' ? '#020617' : color;

    if (tool === 'pencil' || tool === 'eraser' || tool === 'highlighter') {
      context.beginPath();
      context.moveTo(canvas.lastX, canvas.lastY);
      context.lineTo(x, y);

      context.strokeStyle = activeColor;
      context.lineWidth = brushSize;
      context.globalAlpha = tool === 'highlighter' ? 0.45 : 1.0;
      context.stroke();
      context.closePath();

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
        socket.emit('draw', { ...segment, strokeId: target.id, ownerId: myUserId, meetingId });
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
    if (!isDrawing) return;
    setIsDrawing(false);

    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return;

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
        socket.emit('draw', { ...segment, strokeId: target.id, ownerId: myUserId, meetingId });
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

  // Undo latest personal action (restores cleared drawings if latest action was Clear Mine / Clear All)
  const handleUndo = () => {
    const latest = undoStackRef.current.length > 0 ? undoStackRef.current[undoStackRef.current.length - 1] : null;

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

    const link = document.createElement('a');
    link.download = `whiteboard-${meetingId || 'canvas'}-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div ref={containerRef} className={`${active ? 'flex' : 'hidden'} relative w-full h-full min-h-[500px] bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex-col shadow-2xl`}>
      {/* Top Header Bar */}
      <div className="h-16 flex items-center justify-between px-4 bg-slate-950/80 backdrop-blur border-b border-slate-800 select-none z-10">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
          <span className="text-xs font-bold tracking-wider text-slate-300 uppercase">InMEET Interactive Canvas</span>
        </div>

        {/* Colors & Brush controls */}
        <div className="flex items-center gap-4">
          {tool !== 'eraser' && (
            <div className="flex items-center gap-2">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Colors</span>
              <div className="flex items-center gap-1.5 bg-slate-900 border border-slate-800 p-1.5 rounded-xl">
                {['#8b5cf6', '#ef4444', '#10b981', '#3b82f6', '#f59e0b', '#ffffff'].map((c) => (
                  <button
                    key={c}
                    onClick={() => setColor(c)}
                    className={`w-5 h-5 rounded-full border transition-all ${
                      color === c
                        ? 'scale-125 border-white ring-2 ring-primary-500 shadow-lg'
                        : 'border-transparent hover:scale-110'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Stroke Slider */}
          <div className="flex items-center gap-2.5 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Size</span>
            <input
              type="range"
              min="2"
              max="24"
              value={brushSize}
              onChange={(e) => setBrushSize(Number(e.target.value))}
              className="w-20 accent-primary-500 bg-slate-700 rounded-lg cursor-pointer h-1.5"
            />
            <span className="text-xs text-slate-300 font-mono w-6 text-right font-bold">{brushSize}px</span>
          </div>
        </div>

        {/* Actions buttons */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white rounded-xl transition text-xs font-semibold"
            title="Undo your last drawing"
          >
            <Undo className="w-3.5 h-3.5" />
            Undo
          </button>

          <button
            type="button"
            onClick={handleClearMine}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-950/40 border border-amber-900/60 text-amber-300 hover:bg-amber-900 hover:text-white rounded-xl transition text-xs font-semibold"
            title="Clear only your own drawings"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Mine
          </button>

          {isHost && (
            <button
              type="button"
              onClick={handleClearAll}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-red-950/40 border border-red-900/60 text-red-400 hover:bg-red-900 hover:text-white rounded-xl transition text-xs font-semibold"
              title="Clear everyone's drawings (Host only)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All
            </button>
          )}

          <button
            onClick={handleExport}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 hover:text-white rounded-xl transition text-xs font-semibold"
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

          <div className="w-8 h-[1px] bg-slate-800 my-1"></div>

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
        <div className="flex-1 relative bg-slate-950 overflow-hidden cursor-crosshair">
          {/* Subtle grid pattern background */}
          <div className="absolute inset-0 opacity-15 pointer-events-none" style={{
            backgroundImage: 'radial-gradient(#6366f1 1px, transparent 1px)',
            backgroundSize: '20px 20px'
          }}></div>

          <canvas
            ref={canvasRef}
            onMouseDown={startDrawing}
            onMouseMove={draw}
            onMouseUp={stopDrawing}
            onMouseLeave={stopDrawing}
            className="absolute inset-0 w-full h-full block"
          />
        </div>
      </div>
    </div>
  );
};

export default Whiteboard;
