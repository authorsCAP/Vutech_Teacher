import express, { type Request, type Response } from "express";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const PRIORITY_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-3.5-flash-lite",
  "gemini-3-flash-preview",
];

const FALLBACK_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-3.5-flash-lite",
];

const EXCLUDED_MODEL_KEYWORDS = [
  "nano-banana",
  "neon",
  "image",
  "imagen",
  "veo",
  "tts",
  "audio",
  "robotics",
  "embedding",
  "gemma",
  "live",
  "transcribe",
];

interface RawGoogleModel {
  name?: string;
  supportedGenerationMethods?: string[];
}

interface RestGenerateContentResponse {
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: Array<{
        thought?: boolean;
        text?: string;
      }>;
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

interface RestTtsResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        inlineData?: {
          data?: string;
          mimeType?: string;
        };
      }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

async function callGoogleRestGenerateContent({
  userKey,
  model,
  text,
  responseMimeType,
  maxOutputTokens = 8192,
}: {
  userKey: string;
  model: string;
  text: string;
  responseMimeType?: string;
  maxOutputTokens?: number;
}): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(userKey)}`;

  const requestWithConfig = async (mimeType?: string): Promise<string> => {
    const generationConfig: Record<string, unknown> = {
      maxOutputTokens,
    };
    if (mimeType) {
      generationConfig.responseMimeType = mimeType;
    }

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text }] }],
        generationConfig,
      }),
    });

    const data = (await response
      .json()
      .catch(() => ({}))) as RestGenerateContentResponse;

    if (!response.ok) {
      const errMsg = data?.error?.message || `HTTP ${response.status}`;
      if (
        mimeType &&
        response.status === 400 &&
        /response_mime_type|responseMimeType|json/i.test(errMsg)
      ) {
        return requestWithConfig(undefined);
      }
      throw new Error(errMsg);
    }

    const parts = data.candidates?.[0]?.content?.parts || [];
    const nonThoughtText = parts
      .filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text || "")
      .join("")
      .trim();
    const allText = parts
      .map((p) => (typeof p.text === "string" ? p.text : ""))
      .join("")
      .trim();

    const outputText = nonThoughtText || allText;
    if (!outputText) {
      throw new Error("Google Gemini không trả về nội dung văn bản.");
    }
    return outputText;
  };

  return requestWithConfig(responseMimeType);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "8mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post("/api/gemini/verify-models", async (req: Request, res: Response) => {
    const userKey = typeof req.body?.apiKey === "string" ? req.body.apiKey.trim() : "";
    if (userKey.length < 20) {
      res.status(400).json({
        error:
          "Dán mã API Key cá nhân (bắt đầu bằng AIza... hoặc AQ....) lấy từ Google AI Studio (tối thiểu 20 ký tự).",
      });
      return;
    }

    const discoveredCandidates: string[] = [];
    let listErrorMessage = "";

    try {
      const listResponse = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
          userKey
        )}`
      );

      if (listResponse.ok) {
        const listData = (await listResponse.json()) as { models?: RawGoogleModel[] };
        const rawModels = Array.isArray(listData.models) ? listData.models : [];

        const filteredIds = rawModels
          .filter((m) => {
            const methods = m.supportedGenerationMethods || [];
            if (!methods.includes("generateContent")) return false;
            const fullName = (m.name || "").trim();
            if (!fullName.startsWith("models/gemini-")) return false;
            const cleanId = fullName.replace(/^models\//, "");
            const lower = cleanId.toLowerCase();
            if (!lower.includes("flash") && !lower.includes("pro")) return false;
            if (EXCLUDED_MODEL_KEYWORDS.some((kw) => lower.includes(kw))) return false;
            return true;
          })
          .map((m) => (m.name || "").replace(/^models\//, ""));

        const uniqueIds = Array.from(new Set(filteredIds));

        for (const preferred of PRIORITY_MODELS) {
          if (uniqueIds.includes(preferred)) discoveredCandidates.push(preferred);
        }
        for (const id of uniqueIds) {
          if (!discoveredCandidates.includes(id)) discoveredCandidates.push(id);
        }
      } else {
        listErrorMessage = `HTTP ${listResponse.status}`;
        try {
          const errJson = (await listResponse.json()) as {
            error?: { message?: string };
          };
          if (errJson?.error?.message) {
            listErrorMessage = errJson.error.message;
          }
        } catch {
          // ignore
        }
      }
    } catch (err) {
      listErrorMessage = err instanceof Error ? err.message : String(err);
    }

    const candidatesToTest =
      discoveredCandidates.length > 0 ? discoveredCandidates : FALLBACK_MODELS;

    let lastGoogleError = "";
    for (const candidate of candidatesToTest) {
      try {
        await callGoogleRestGenerateContent({
          userKey,
          model: candidate,
          text: "Hi",
          maxOutputTokens: 32,
        });
        res.json({
          activeModel: candidate,
          availableModels: candidatesToTest,
        });
        return;
      } catch (err) {
        lastGoogleError = err instanceof Error ? err.message : String(err);
      }
    }

    const reason = lastGoogleError || listErrorMessage || "Không xác định";
    res.status(400).json({
      error: `Không có mô hình nào phản hồi thành công (200 OK). Lỗi từ Google: ${reason}`,
    });
  });

  app.post("/api/gemini/generate", async (req: Request, res: Response) => {
    const userKey = typeof req.body?.apiKey === "string" ? req.body.apiKey.trim() : "";
    const model = typeof req.body?.model === "string" ? req.body.model.trim() : "";
    const text = typeof req.body?.text === "string" ? req.body.text : "";
    const responseMimeType =
      typeof req.body?.responseMimeType === "string"
        ? req.body.responseMimeType.trim()
        : undefined;
    const maxOutputTokens =
      typeof req.body?.maxOutputTokens === "number" && req.body.maxOutputTokens > 0
        ? req.body.maxOutputTokens
        : 8192;

    if (userKey.length < 20 || !model || !text.trim()) {
      res.status(400).json({
        error: "Thiếu API Key cá nhân, tên mô hình hoặc nội dung yêu cầu.",
      });
      return;
    }

    try {
      const output = await callGoogleRestGenerateContent({
        userKey,
        model,
        text,
        responseMimeType,
        maxOutputTokens,
      });
      res.json({ text: output });
    } catch (err) {
      res.status(500).json({
        error: `Lỗi gọi Gemini (${model}): ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }
  });

  app.post("/api/personal-gemini/tts", async (req: Request, res: Response) => {
    const userKey = typeof req.body?.apiKey === "string" ? req.body.apiKey.trim() : "";
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";

    if (userKey.length < 20 || !text) {
      res.status(400).json({ error: "Thiếu API Key cá nhân hoặc văn bản đọc." });
      return;
    }

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${encodeURIComponent(
        userKey
      )}`;

      const ttsRes = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Hãy đọc diễn cảm bằng giọng Tiếng Việt học thuật rõ ràng nội dung sau:\n\n${text.slice(
                    0,
                    3000
                  )}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: "Aoede" },
              },
            },
          },
        }),
      });

      const result = (await ttsRes.json().catch(() => ({}))) as RestTtsResponse;
      if (!ttsRes.ok) {
        res.status(404).json({
          error: result?.error?.message || `HTTP ${ttsRes.status}`,
        });
        return;
      }

      const inlineData = result.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) {
        res.status(404).json({ error: "Không nhận được dữ liệu âm thanh TTS." });
        return;
      }

      const rawMime = inlineData.mimeType || "audio/L16;rate=24000";
      if (rawMime.includes("L16") || rawMime.includes("pcm")) {
        const pcmBuf = Buffer.from(inlineData.data, "base64");
        const wavHeader = Buffer.alloc(44);
        const sampleRate = 24000;
        const byteRate = sampleRate * 2;
        wavHeader.write("RIFF", 0);
        wavHeader.writeUInt32LE(36 + pcmBuf.length, 4);
        wavHeader.write("WAVE", 8);
        wavHeader.write("fmt ", 12);
        wavHeader.writeUInt32LE(16, 16);
        wavHeader.writeUInt16LE(1, 20);
        wavHeader.writeUInt16LE(1, 22);
        wavHeader.writeUInt32LE(sampleRate, 24);
        wavHeader.writeUInt32LE(byteRate, 28);
        wavHeader.writeUInt16LE(2, 32);
        wavHeader.writeUInt16LE(16, 34);
        wavHeader.write("data", 36);
        wavHeader.writeUInt32LE(pcmBuf.length, 40);
        const fullWav = Buffer.concat([wavHeader, pcmBuf]);
        res.json({
          audioDataUrl: `data:audio/wav;base64,${fullWav.toString("base64")}`,
          mimeType: "audio/wav",
        });
        return;
      }

      res.json({
        audioDataUrl: `data:${rawMime};base64,${inlineData.data}`,
        mimeType: rawMime,
      });
    } catch (err) {
      res.status(404).json({
        error: `TTS không khả dụng với khóa hiện tại: ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }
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
