/**
 * AI Memory (RAG) service.
 * Stores admin-provided educational context as overlapping chunks in a local JSON
 * file, and retrieves the most relevant chunks for a question using Fuse.js.
 * Also extracts text from a public Google Drive PDF link (axios + pdf-parse).
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import axios from "axios";
import Fuse from "fuse.js";
import { v4 as uuidv4 } from "uuid";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = process.env.MEMORY_FILE
  ? path.resolve(process.cwd(), process.env.MEMORY_FILE)
  : path.resolve(__dirname, "..", "storage", "memory.json");

const CHUNK_SIZE = 900;
const CHUNK_OVERLAP = 150;

function ensureFile() {
  const dir = path.dirname(FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(FILE)) fs.writeFileSync(FILE, JSON.stringify({ memories: [], chunks: [] }, null, 2));
}
function read() {
  ensureFile();
  try {
    const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
    return { memories: data.memories || [], chunks: data.chunks || [] };
  } catch {
    return { memories: [], chunks: [] };
  }
}
function write(db) { ensureFile(); fs.writeFileSync(FILE, JSON.stringify(db, null, 2)); }

export function chunkText(text, size = CHUNK_SIZE, overlap = CHUNK_OVERLAP) {
  const clean = String(text || "").replace(/\r/g, "").replace(/[ \t]+/g, " ").trim();
  if (!clean) return [];
  const chunks = [];
  let i = 0;
  while (i < clean.length) {
    chunks.push(clean.slice(i, i + size));
    if (i + size >= clean.length) break;
    i += size - overlap;
  }
  return chunks;
}

/** Add a memory (title + text). Returns the created memory record. */
export function addMemory({ title, text }) {
  const t = String(text || "").trim();
  if (!t) throw new Error("Memory text is empty.");
  const db = read();
  const now = new Date().toISOString().slice(0, 10);
  const id = uuidv4();
  const memory = { id, title: String(title || "Untitled").trim().slice(0, 80), chars: t.length, createdAt: now, updatedAt: now };
  db.memories.push(memory);
  chunkText(t).forEach((c) => db.chunks.push({ id: uuidv4(), memoryId: id, title: memory.title, text: c }));
  write(db);
  return memory;
}

/** Update an existing memory: replace text and re-chunk. */
export function updateMemory(id, { title, text }) {
  const db = read();
  const mem = db.memories.find((m) => m.id === id);
  if (!mem) throw new Error("Memory not found.");
  const t = String(text || "").trim();
  if (title != null) mem.title = String(title).trim().slice(0, 80);
  if (t) {
    mem.chars = t.length;
    db.chunks = db.chunks.filter((c) => c.memoryId !== id);
    chunkText(t).forEach((c) => db.chunks.push({ id: uuidv4(), memoryId: id, title: mem.title, text: c }));
  }
  mem.updatedAt = new Date().toISOString().slice(0, 10);
  write(db);
  return mem;
}

export function deleteMemory(id) {
  const db = read();
  db.memories = db.memories.filter((m) => m.id !== id);
  db.chunks = db.chunks.filter((c) => c.memoryId !== id);
  write(db);
  return { ok: true };
}

export function listMemories() {
  const db = read();
  return db.memories.map((m) => ({ ...m, chunkCount: db.chunks.filter((c) => c.memoryId === m.id).length }));
}

export function memoryCount() { return read().chunks.length; }

/** Retrieve the most relevant chunks for a query. Returns array of chunk texts. */
export function searchMemory(query, topK = 5) {
  const db = read();
  if (db.chunks.length === 0) return [];
  const q = String(query || "").trim();
  if (!q) return [];
  const fuse = new Fuse(db.chunks, { keys: ["text", "title"], threshold: 0.5, ignoreLocation: true, minMatchCharLength: 3 });
  const hits = fuse.search(q).slice(0, topK).map((h) => h.item.text);
  // Fallback: if Fuse finds nothing, return the first few chunks so the model still has context.
  if (hits.length === 0) return db.chunks.slice(0, Math.min(topK, db.chunks.length)).map((c) => c.text);
  return hits;
}

/** Convert a Google Drive share link to a direct-download URL. */
export function driveDirectUrl(link) {
  const s = String(link || "").trim();
  let id = "";
  let m = s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m) id = m[1];
  if (!id) { m = s.match(/[?&]id=([a-zA-Z0-9_-]+)/); if (m) id = m[1]; }
  if (!id && /^[a-zA-Z0-9_-]{20,}$/.test(s)) id = s;
  if (!id) throw new Error("Invalid Google Drive link. Use a public 'file/d/<id>/view' link.");
  return `https://drive.google.com/uc?export=download&id=${id}`;
}

/** Download a public Drive PDF and extract its text. */
export async function extractDrivePdf(link) {
  const url = driveDirectUrl(link);
  let resp;
  try {
    resp = await axios.get(url, { responseType: "arraybuffer", maxContentLength: 25 * 1024 * 1024, timeout: 30000 });
  } catch (e) {
    throw new Error("Could not download the PDF. Make sure the link is public (Anyone with the link).");
  }
  const buf = Buffer.from(resp.data);
  const head = buf.slice(0, 5).toString("utf8");
  if (head !== "%PDF-") {
    // Google sometimes returns an HTML interstitial for large files.
    throw new Error("The link did not return a PDF. For large files, download and paste the text instead, or use a smaller PDF.");
  }
  // pdf-parse is CommonJS; import lazily for ESM interop.
  const { default: pdfParse } = await import("pdf-parse");
  const data = await pdfParse(buf);
  const text = String(data.text || "").trim();
  if (!text) throw new Error("No selectable text found in the PDF (it may be scanned images).");
  return text;
}
