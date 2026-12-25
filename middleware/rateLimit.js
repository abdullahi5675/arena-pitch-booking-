// Lightweight in-memory rate limiter (no extra dependencies needed)
const buckets = new Map();

function createRateLimiter({ windowMs = 10 * 60 * 1000, max = 10, message = 'Too many requests. Please wait a few minutes and try again.' } = {}) {
  return (req, res, next) => {
    const key = `${req.path}:${req.ip || req.headers['x-forwarded-for'] || 'unknown'}`;
    const now = Date.now();
    const record = buckets.get(key);

    if (!record || now - record.start > windowMs) {
      buckets.set(key, { start: now, count: 1 });
      return next();
    }

    if (record.count >= max) {
      return res.status(429).json({
        success: false,
        message
      });
    }

    record.count += 1;
    next();
  };
}

// Periodic cleanup to avoid unbounded memory growth
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of buckets.entries()) {
    if (now - record.start > 30 * 60 * 1000) {
      buckets.delete(key);
    }
  }
}, 15 * 60 * 1000).unref();

module.exports = { createRateLimiter };
