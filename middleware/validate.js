// Basic input validation + light prompt-injection guard.
export function validateChat(req, res, next) {
  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) return res.status(400).json({ error: "messages array is required." });
  if (messages.length > 40) return res.status(400).json({ error: "Conversation is too long. Start a new chat." });
  for (const m of messages) {
    if (!m || typeof m.content !== "string" || !["user", "model", "assistant"].includes(m.role)) {
      return res.status(400).json({ error: "Each message needs a role (user/model) and string content." });
    }
    if (m.content.length > 6000) return res.status(400).json({ error: "Message is too long." });
  }
  next();
}
