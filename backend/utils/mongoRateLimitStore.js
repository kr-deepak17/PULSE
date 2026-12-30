const mongoose = require('mongoose');

const RateLimitSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    totalHits: { type: Number, default: 0 },
    resetTime: { type: Date, required: true, index: { expires: 0 } },
  },
  { versionKey: false }
);

const RateLimitBucket =
  mongoose.models.RateLimitBucket || mongoose.model('RateLimitBucket', RateLimitSchema);

/**
 * MongoDB-backed Store for express-rate-limit v8 (zero extra dependencies).
 * - Counters persist across server restarts and multiple instances via TTL collection.
 * - Falls back to an internal Map only when MongoDB is disconnected (local dev).
 */
class MongoRateLimitStore {
  constructor(prefix = 'rl') {
    this.prefix = prefix;
    this.windowMs = 15 * 60 * 1000;
    this.localKeys = false;
    this.fallback = new Map();
  }

  init(options) {
    if (options && typeof options.windowMs === 'number') {
      this.windowMs = options.windowMs;
    }
  }

  _scopedKey(key) {
    return `${this.prefix}:${key}`;
  }

  _fallbackIncrement(scopedKey) {
    const now = Date.now();
    const existing = this.fallback.get(scopedKey);
    if (!existing || existing.resetTimeMs <= now) {
      const next = { totalHits: 1, resetTimeMs: now + this.windowMs };
      this.fallback.set(scopedKey, next);
      return { totalHits: 1, resetTime: new Date(next.resetTimeMs) };
    }
    existing.totalHits += 1;
    return { totalHits: existing.totalHits, resetTime: new Date(existing.resetTimeMs) };
  }

  async increment(key) {
    const scopedKey = this._scopedKey(key);
    if (mongoose.connection.readyState !== 1) {
      return this._fallbackIncrement(scopedKey);
    }

    const now = new Date();
    const nextReset = new Date(now.getTime() + this.windowMs);

    try {
      // If an unexpired bucket exists, atomically increment; otherwise atomically reset window
      const active = await RateLimitBucket.findOneAndUpdate(
        { _id: scopedKey, resetTime: { $gt: now } },
        { $inc: { totalHits: 1 } },
        { returnDocument: 'after' }
      ).lean();

      if (active) {
        return { totalHits: active.totalHits, resetTime: new Date(active.resetTime) };
      }

      const fresh = await RateLimitBucket.findOneAndUpdate(
        { _id: scopedKey },
        { $set: { totalHits: 1, resetTime: nextReset } },
        { upsert: true, returnDocument: 'after' }
      ).lean();

      return { totalHits: fresh.totalHits, resetTime: new Date(fresh.resetTime) };
    } catch (err) {
      // On rare duplicate-key race during simultaneous first hit, retry increment once
      if (err && err.code === 11000) {
        const retry = await RateLimitBucket.findOneAndUpdate(
          { _id: scopedKey },
          { $inc: { totalHits: 1 } },
          { returnDocument: 'after' }
        ).lean();
        if (retry) {
          return { totalHits: retry.totalHits, resetTime: new Date(retry.resetTime) };
        }
      }
      return this._fallbackIncrement(scopedKey);
    }
  }

  async decrement(key) {
    const scopedKey = this._scopedKey(key);
    if (mongoose.connection.readyState !== 1) {
      const existing = this.fallback.get(scopedKey);
      if (existing && existing.totalHits > 0) existing.totalHits -= 1;
      return;
    }
    try {
      await RateLimitBucket.updateOne(
        { _id: scopedKey, totalHits: { $gt: 0 } },
        { $inc: { totalHits: -1 } }
      );
    } catch {
      // Non-fatal
    }
  }

  async resetKey(key) {
    const scopedKey = this._scopedKey(key);
    this.fallback.delete(scopedKey);
    if (mongoose.connection.readyState === 1) {
      try {
        await RateLimitBucket.deleteOne({ _id: scopedKey });
      } catch {
        // Non-fatal
      }
    }
  }
}

module.exports = MongoRateLimitStore;
