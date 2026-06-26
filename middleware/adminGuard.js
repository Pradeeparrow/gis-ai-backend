// Optional admin protection for memory-management routes.
// If ADMIN_TOKEN is set in .env, requests must send header  x-admin-token: <token>.
// If ADMIN_TOKEN is empty/unset, the guard allows all (open) - set it for production.
export function adminGuard(req, res, next) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) return next();
  const sent = req.headers["x-admin-token"];
  if (sent && sent === token) return next();
  return res.status(401).json({ error: "Unauthorized. Admin token required." });
}
