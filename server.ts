import express, { type Request, type Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import {
  generateGeminiContent,
  synthesizeGeminiTts,
  verifyGeminiModels,
} from "./lib/geminiProxy.js";
import { handleClaudeSlideRequest } from "./lib/claudeProxy.js";
import {
  getDatabaseStatus,
  loadWorkspaceFromDb,
  saveWorkspaceToDb,
} from "./lib/vutechDb.js";
import {
  changeLecturerPassword,
  extractClientIp,
  getAuthenticatedLecturer,
  isHttpsRequest,
  loginLecturerAccount,
  logoutLecturerSession,
  registerLecturerAccount,
  requireWorkspaceSession,
} from "./lib/authEngine.js";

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

  app.get("/api/auth", async (req: Request, res: Response) => {
    const result = await getAuthenticatedLecturer(req.headers.cookie || "");
    res.status(result.status).json(result.body);
  });

  app.post("/api/auth", async (req: Request, res: Response) => {
    const isSecure = isHttpsRequest(req);
    const cookieHeader = req.headers.cookie || "";
    const action = String(req.body?.action || "").trim().toLowerCase();
    let result: { status: number; body: Record<string, unknown>; cookie?: string };

    if (action === "register") {
      result = await registerLecturerAccount(req.body, isSecure);
    } else if (action === "login") {
      result = await loginLecturerAccount(req.body, isSecure, extractClientIp(req));
    } else if (action === "logout") {
      result = logoutLecturerSession(isSecure);
    } else if (action === "change_password") {
      result = await changeLecturerPassword(cookieHeader, req.body, isSecure);
    } else {
      res.status(400).json({ error: "Tác vụ xác thực không hợp lệ." });
      return;
    }

    if (result.cookie) {
      res.setHeader("Set-Cookie", result.cookie);
    }
    res.status(result.status).json(result.body);
  });

  app.get("/api/db/workspace", async (req: Request, res: Response) => {
    const auth = await requireWorkspaceSession(req.headers.cookie || "");
    if (!auth.ok) {
      res.status(auth.status ?? 401).json(auth.body);
      return;
    }
    if (!auth.configured || !auth.user) {
      res.json({ configured: false, connected: false, exists: false, data: null });
      return;
    }
    const result = await loadWorkspaceFromDb(auth.user.email);
    res.status(result.status).json(result.body);
  });

  app.post("/api/db/workspace", async (req: Request, res: Response) => {
    const auth = await requireWorkspaceSession(req.headers.cookie || "");
    if (!auth.ok) {
      res.status(auth.status ?? 401).json(auth.body);
      return;
    }
    if (!auth.configured || !auth.user) {
      res.json({ configured: false, connected: false, saved: false });
      return;
    }
    const result = await saveWorkspaceToDb({
      user: auth.user,
      data: req.body?.data,
    });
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

  app.post("/api/claude/slides", async (req: Request, res: Response) => {
    const result = await handleClaudeSlideRequest(req.body);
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
