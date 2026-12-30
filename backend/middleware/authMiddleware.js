const jwt = require('jsonwebtoken');
const User = require('../models/User');
const mongoose = require('mongoose');

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    try {
      token = req.headers.authorization.slice(7).trim();
      if (!token) {
        return res.status(401).json({ success: false, message: 'Not authorized, no token' });
      }

      // Pin HS256 to prevent algorithm-confusion attacks
      const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
      if (!decoded || typeof decoded.id !== 'string' || !mongoose.Types.ObjectId.isValid(decoded.id)) {
        return res.status(401).json({ success: false, message: 'Not authorized, invalid token payload' });
      }

      if (mongoose.connection.readyState !== 1) {
        if (process.env.NODE_ENV === 'production') {
          return res.status(503).json({ success: false, message: 'Service temporarily unavailable' });
        }
        req.user = {
          _id: decoded.id,
          fullName: 'Demo User',
          email: 'demo@example.com',
          role: 'user',
        };
        return next();
      }

      req.user = await User.findById(decoded.id);
      if (!req.user) {
        return res.status(401).json({ success: false, message: 'Not authorized, user not found' });
      }

      // Enforce server-side token revocation (logout / password change / reset bumps tokenVersion)
      const tokenVersion = typeof decoded.tv === 'number' ? decoded.tv : 0;
      const currentVersion = typeof req.user.tokenVersion === 'number' ? req.user.tokenVersion : 0;
      if (tokenVersion !== currentVersion) {
        return res.status(401).json({ success: false, message: 'Session expired. Please sign in again.' });
      }

      return next();
    } catch (error) {
      return res.status(401).json({ success: false, message: 'Not authorized, token failed' });
    }
  }

  return res.status(401).json({ success: false, message: 'Not authorized, no token' });
};

module.exports = { protect };
