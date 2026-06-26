// Tiny in-memory rate limiter (no external dependency). Per-IP fixed window.
const hits = new Map();
export function rateLimit(req, res, next) {
  const max = Number(process.env.RATE_MAX || 20);
  const windowMs = Number(process.env.RATE_WINDOW_MS || 60000);
  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown").toString().split(",")[0].trim();
  const now = Date.now();
  const rec = hits.get(ip);
  if (!rec || now - rec.start > windowMs) { hits.set(ip, { start: now, count: 1 }); return next(); }
  rec.count += 1;
  if (rec.count > max) {
    res.set("Retry-After", String(Math.ceil((rec.start + windowMs - now) / 1000)));
    return res.status(429).json({ error: "Too many requests. Please wait a moment and try again." });
  }
  next();
}
