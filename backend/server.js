const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const http = require('http');
const socketio = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const jwt = require('jsonwebtoken');
const fs = require('fs');
const connectDB = require('./config/db');
const socketHandler = require('./sockets/socketHandler');
const MongoRateLimitStore = require('./utils/mongoRateLimitStore');

// Fail fast in production if JWT_SECRET is missing or too weak
if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16)) {
  console.error('FATAL: JWT_SECRET must be set and at least 16 characters long in production.');
  process.exit(1);
}

// Express App setup
const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

// Build CORS origin allowlist (localhost dev + optional CLIENT_URL env var, trailing slashes stripped)
const stripSlash = (u) => u.trim().replace(/\/+$/, '');
const allowedOrigins = [
  'http://localhost:5001',
  'http://localhost:5173',
  'http://127.0.0.1:5001',
  'http://127.0.0.1:5173',
  ...(process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',').map(stripSlash).filter(Boolean) : []),
];

const corsOriginCheck = (origin, callback) => {
  // Allow same-origin / server-to-server / curl requests with no Origin header
  if (!origin || allowedOrigins.includes(origin)) {
    return callback(null, true);
  }
  return callback(new Error('Not allowed by CORS policy'));
};

// Initialize Socket.io with restricted CORS and packet size limit
const io = socketio(server, {
  maxHttpBufferSize: 256 * 1024, // 256 KB max single Socket.io packet
  cors: {
    origin: corsOriginCheck,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  },
});

// Connect to MongoDB
connectDB();

// Security Headers
app.use(helmet({
  // Full CSP disabled so Google GSI, Cloudinary, fonts & WebRTC run smoothly; anti-clickjacking & object/base guards enforced below
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  frameguard: { action: 'deny' },
}));
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self), geolocation=()');
  next();
});

// Middleware
app.use(cors({
  origin: corsOriginCheck,
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Rate Limiting (authenticated routes keyed per verified user ID to prevent IP-rotation bypass)
const perUserKey = (req) => {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && process.env.JWT_SECRET) {
      try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
        if (decoded && decoded.id) {
          return `user:${String(decoded.id)}`;
        }
      } catch {
        // Fall through to IP key if token is missing/expired/invalid
      }
    }
  }
  return ipKeyGenerator(req.ip || '');
};

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  store: new MongoRateLimitStore('api'),
  message: { success: false, message: 'Too many requests, please try again later.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  store: new MongoRateLimitStore('auth'),
  message: { success: false, message: 'Too many authentication attempts, please try again later.' },
});

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  store: new MongoRateLimitStore('upload'),
  keyGenerator: perUserKey,
  message: { success: false, message: 'Too many file uploads, please try again later.' },
});

const aiNotesLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  store: new MongoRateLimitStore('ai'),
  keyGenerator: perUserKey,
  message: { success: false, message: 'Too many AI Notes requests, please try again later.' },
});

const meetingCreateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  store: new MongoRateLimitStore('meet-create'),
  keyGenerator: perUserKey,
  message: { success: false, message: 'Too many meetings created, please try again later.' },
});

const iceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  store: new MongoRateLimitStore('ice'),
  keyGenerator: perUserKey,
  message: { success: false, message: 'Too many ICE credential requests, please try again later.' },
});

app.use('/api', apiLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/google', authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api/auth/reset-password', authLimiter);
app.use('/api/files/upload', uploadLimiter);
app.use('/api/meetings/create', meetingCreateLimiter);
app.use('/api/meetings/:id/ice-servers', iceLimiter);
app.use('/api/meetings/:id/ai-notes', aiNotesLimiter);
app.use('/api/meetings/:id/transcribe-summarize', aiNotesLimiter);
app.use('/api/meetings/:id/ask-recap', aiNotesLimiter);

// Serve ONLY safe public avatar images from /uploads; private meeting files require authenticated /api/files/download/:id
const SAFE_INLINE_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);
app.use('/uploads', (req, res, next) => {
  const ext = path.extname(req.path || '').toLowerCase();
  if (!SAFE_INLINE_IMAGE_EXTS.has(ext)) {
    return res.status(403).json({ success: false, message: 'Use authenticated download endpoint for meeting files.' });
  }
  return next();
}, express.static(path.join(__dirname, 'uploads'), {
  dotfiles: 'deny',
  index: false,
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
  },
}));

// Routes mapping
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/meetings', require('./routes/meetingRoutes'));
app.use('/api/messages', require('./routes/messageRoutes'));
app.use('/api/files', require('./routes/fileRoutes'));
app.use('/api/notifications', require('./routes/notificationRoutes'));

// Basic Healthcheck API
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'PULSE Backend API is running smoothly.' });
});

// Serve built frontend when available so the full app runs on port 5001
const frontendDistPath = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(path.join(frontendDistPath, 'index.html'))) {
  app.use(express.static(frontendDistPath, {
    dotfiles: 'deny',
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
    },
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
} else {
  app.get('/', (req, res) => {
    res.json({ success: true, message: 'PULSE Backend API is running smoothly.' });
  });
}

// Clean error handler (returns JSON for upload/CORS/payload errors, hides stack traces)
app.use((err, req, res, next) => {
  if (err && err.message === 'Not allowed by CORS policy') {
    return res.status(403).json({ success: false, message: 'Origin not allowed.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request payload too large.' });
  }
  if (err && (err.message?.includes('not allowed') || err.code === 'LIMIT_FILE_SIZE' || err.name === 'MulterError')) {
    return res.status(400).json({ success: false, message: err.message });
  }
  console.error(err);
  return res.status(500).json({ success: false, message: 'Server error' });
});

// Socket events initialization
socketHandler(io);

// Log unexpected async rejections cleanly instead of silently dying
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
});

// Start server
const PORT = process.env.PORT || 5001;
server.listen(PORT, () => {
  console.log(`Server running in production-ready mode on port ${PORT}`);
});
