import { Router } from "express";
import { chat, health, saveMemory, getMemories, editMemory, removeMemory, resetLimit, limitStatus } from "../controllers/aiController.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { userRateLimit } from "../middleware/userLimit.js";
import { validateChat } from "../middleware/validate.js";
import { adminGuard } from "../middleware/adminGuard.js";

const router = Router();
router.get("/health", health);
router.post("/chat", rateLimit, userRateLimit, validateChat, chat);

// AI Memory (admin)
router.get("/memory", adminGuard, getMemories);
router.post("/memory", adminGuard, saveMemory);
router.put("/memory/:id", adminGuard, editMemory);
router.delete("/memory/:id", adminGuard, removeMemory);

// Per-user limit (admin can reset; status is open for the student's own widget)
router.get("/limit/:userId", limitStatus);
router.post("/limit/reset", adminGuard, resetLimit);

export default router;
