import "dotenv/config";
import express from "express";
import cors from "cors";
import aiRoutes from "./routes/ai.js";

const app = express();
app.use(express.json({ limit: "12mb" })); // larger for base64 image (OCR) payloads

const allowed = (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
app.use(cors({
  origin(origin, cb) {
    if (!origin || allowed.length === 0 || allowed.includes(origin)) return cb(null, true);
    cb(new Error("Origin not allowed by CORS"));
  },
}));

app.use("/api/ai", aiRoutes);
app.get("/", (_req, res) => res.send("GIS AI server is running."));

const port = Number(process.env.PORT || 8787);
app.listen(port, () => console.log(`GIS AI server listening on :${port}`));
