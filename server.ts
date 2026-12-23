import express, { type Request, type Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import {
  generateGeminiContent,
  synthesizeGeminiTts,
  verifyGeminiModels,
} from "./lib/geminiProxy.js";
import {
  getDatabaseStatus,
  loadWorkspaceFromDb,
  saveWorkspaceToDb,
} from "./lib/vutechDb.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "8mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get("/api/db/status", async (_req: Request, res: Response) => {
    const result = await getDatabaseStatus();
    res.status(result.status).json(result.body);
  });

  app.get("/api/db/workspace", async (req: Request, res: Response) => {
    const email = typeof req.query.email === "string" ? req.query.email : "";
    const result = await loadWorkspaceFromDb(email);
    res.status(result.status).json(result.body);
  });

  app.post("/api/db/workspace", async (req: Request, res: Response) => {
    const result = await saveWorkspaceToDb(req.body);
    res.status(result.status).json(result.body);
  });

  app.post("/api/gemini/verify-models", async (req: Request, res: Response) => {
    const result = await verifyGeminiModels(req.body?.apiKey);
    res.status(result.status).json(result.body);
  });

  app.post("/api/gemini/generate", async (req: Request, res: Response) => {
    const result = await generateGeminiContent(req.body);
    res.status(result.status).json(result.body);
  });

  app.post("/api/personal-gemini/tts", async (req: Request, res: Response) => {
    const result = await synthesizeGeminiTts(req.body);
    res.status(result.status).json(result.body);
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
