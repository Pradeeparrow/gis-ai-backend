import { generateAnswer } from "../services/geminiService.js";
import { addMemory, updateMemory, deleteMemory, listMemories, searchMemory, memoryCount, extractDrivePdf } from "../services/memoryService.js";
import { resetUserLimit, getUserLimit } from "../middleware/userLimit.js";

function topK() {
  const n = Number(process.env.MAX_MEMORY_CHUNKS);
  if (!Number.isFinite(n) || n < 1) return 5;
  return Math.min(12, Math.max(1, n));
}

export async function chat(req, res) {
  try {
    const { messages, config } = req.body || {};
    const cfg = config || {};
    const strict = cfg.strict !== false; // strict RAG by default
    const notFound = cfg.notFoundReply || "माफ़ करें, मेरे पास इस विषय की जानकारी सेव नहीं है।";

    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    const query = lastUser ? lastUser.content : "";

    if (strict && memoryCount() === 0 && !(cfg.knowledge && cfg.knowledge.trim())) {
      return res.json({ answer: notFound, usage: null, context: 0 });
    }

    const chunks = strict ? searchMemory(query, topK()) : [];
    const contextParts = [...chunks];
    if (cfg.knowledge && cfg.knowledge.trim()) contextParts.push(cfg.knowledge.trim());
    const context = contextParts.join("\n\n---\n\n");

    const result = await generateAnswer(messages, { ...cfg, strict, notFoundReply: notFound, context });
    res.json({ answer: result.text, usage: result.usage, context: chunks.length });
  } catch (err) {
    const msg = String(err && err.message ? err.message : err);
    res.status(502).json({ error: msg.replace(/key=[^&"\s]+/gi, "key=***") });
  }
}

export function health(_req, res) {
  res.json({
    ok: true,
    model: process.env.GEMINI_MODEL || "gemini-1.5-flash",
    keyConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "PUT_YOUR_NEW_KEY_HERE"),
    memoryChunks: memoryCount(),
  });
}

// ---- AI Memory management ----
export async function saveMemory(req, res) {
  try {
    const { title, text, driveUrl } = req.body || {};
    let content = text || "";
    if (driveUrl && driveUrl.trim()) content = await extractDrivePdf(driveUrl.trim());
    if (!content || !content.trim()) return res.status(400).json({ error: "Provide some text or a valid Google Drive PDF link." });
    const mem = addMemory({ title: title || "Untitled", text: content });
    res.json({ ok: true, memory: mem });
  } catch (err) {
    res.status(400).json({ error: String(err && err.message ? err.message : err) });
  }
}

export function getMemories(_req, res) {
  try { res.json({ memories: listMemories() }); }
  catch (err) { res.status(500).json({ error: String(err.message || err) }); }
}

export function editMemory(req, res) {
  try {
    const { id } = req.params;
    const { title, text } = req.body || {};
    const mem = updateMemory(id, { title, text });
    res.json({ ok: true, memory: mem });
  } catch (err) { res.status(400).json({ error: String(err.message || err) }); }
}

export function removeMemory(req, res) {
  try { deleteMemory(req.params.id); res.json({ ok: true }); }
  catch (err) { res.status(400).json({ error: String(err.message || err) }); }
}

// ---- Per-user rate limit (admin) ----
export function resetLimit(req, res) {
  const userId = (req.body && req.body.userId) || req.params.userId;
  if (!userId) return res.status(400).json({ error: "userId (roll number) is required." });
  resetUserLimit(userId);
  res.json({ ok: true, userId: String(userId) });
}
export function limitStatus(req, res) {
  res.json(getUserLimit(req.params.userId));
}
