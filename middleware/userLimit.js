// Per-student rate limit: exactly N questions per window, keyed by roll number.
// Admin can reset a specific user's counter at any time.
const WINDOW_MS = 60 * 60 * 1000; // 1 hour
const MAX = 10;                    // 10 questions per hour
const buckets = new Map();         // userId -> { start, count }

export function userRateLimit(req, res, next) {
  const cfg = (req.body && req.body.config) || {};
  const userId = String(cfg.userId || req.body.userId || "").trim();
  // If no userId is provided we still allow (the per-IP limiter guards abuse).
  if (!userId) return next();
  const now = Date.now();
  const b = buckets.get(userId);
  if (!b || now - b.start > WINDOW_MS) { buckets.set(userId, { start: now, count: 1 }); return next(); }
  if (b.count >= MAX) {
    const mins = Math.ceil((b.start + WINDOW_MS - now) / 60000);
    res.set("Retry-After", String(mins * 60));
    return res.status(429).json({ error: `You have reached the limit of ${MAX} questions per hour. Please try again in about ${mins} minute(s).`, limited: true, retryMinutes: mins });
  }
  b.count += 1;
  next();
}

export function resetUserLimit(userId) { buckets.delete(String(userId || "").trim()); return { ok: true }; }
export function getUserLimit(userId) {
  const b = buckets.get(String(userId || "").trim());
  if (!b) return { used: 0, max: MAX, remaining: MAX };
  const expired = Date.now() - b.start > WINDOW_MS;
  const used = expired ? 0 : b.count;
  return { used, max: MAX, remaining: Math.max(0, MAX - used) };
}
export const LIMIT_MAX = MAX;
