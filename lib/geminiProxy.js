import { Buffer } from "node:buffer";

export const PRIORITY_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
  "gemini-3-flash-preview",
  "gemini-2.5-pro",
];

export const FALLBACK_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
];

const TTS_MODELS = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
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
  "decision",
  "omni",
];

const RETIRED_MODEL_PREFIXES = ["gemini-1.", "gemini-2.0"];
const MAX_VERIFY_PROBES = 5;
const MAX_INPUT_TEXT_CHARS = 120_000;
const MAX_SERVER_TTS_CHARS = 900; // Giữ WAV base64 JSON < 4.5 MB giới hạn Vercel Hobby

function isTransientOrModelError(message) {
  return /503|429|404|overloaded|unavailable|high demand|resource_exhausted|quota|not found|does not exist/i.test(
    String(message || "")
  );
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`Hết thời gian chờ phản hồi từ Google (${Math.round(timeoutMs / 1000)}s).`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function isSameOriginRequest(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase();
  if (!host) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    return originHost === host;
  } catch {
    return false;
  }
}

export async function callGoogleRestGenerateContent({
  userKey,
  model,
  text,
  responseMimeType,
  maxOutputTokens = 8192,
  timeoutMs = 52_000,
}) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const requestWithConfig = async (mimeType) => {
    const generationConfig = {
      maxOutputTokens,
    };
    if (mimeType) {
      generationConfig.responseMimeType = mimeType;
    }

    const response = await fetchWithTimeout(
      endpoint,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": userKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig,
        }),
      },
      timeoutMs
    );

    const data = await response.json().catch(() => ({}));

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

export async function verifyGeminiModels(rawApiKey) {
  const userKey = typeof rawApiKey === "string" ? rawApiKey.trim() : "";
  if (userKey.length < 20) {
    return {
      status: 400,
      body: {
        error:
          "Dán mã API Key cá nhân (bắt đầu bằng AIza... hoặc AQ....) lấy từ Google AI Studio (tối thiểu 20 ký tự).",
      },
    };
  }

  const discoveredCandidates = [];
  let listErrorMessage = "";

  try {
    const listResponse = await fetchWithTimeout(
      "https://generativelanguage.googleapis.com/v1beta/models",
      {
        method: "GET",
        headers: { "x-goog-api-key": userKey },
      },
      15_000
    );

    if (listResponse.ok) {
      const listData = await listResponse.json();
      const rawModels = Array.isArray(listData.models) ? listData.models : [];

      const filteredIds = rawModels
        .filter((m) => {
          const methods = m.supportedGenerationMethods || [];
          if (!methods.includes("generateContent")) return false;
          const fullName = (m.name || "").trim();
          if (!fullName.startsWith("models/gemini-")) return false;
          const cleanId = fullName.replace(/^models\//, "");
          const lower = cleanId.toLowerCase();
          if (RETIRED_MODEL_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
            return false;
          }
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
        const errJson = await listResponse.json();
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
  for (const candidate of candidatesToTest.slice(0, MAX_VERIFY_PROBES)) {
    try {
      await callGoogleRestGenerateContent({
        userKey,
        model: candidate,
        text: "Hi",
        maxOutputTokens: 32,
        timeoutMs: 18_000,
      });
      return {
        status: 200,
        body: {
          activeModel: candidate,
          availableModels: candidatesToTest,
        },
      };
    } catch (err) {
      lastGoogleError = err instanceof Error ? err.message : String(err);
    }
  }

  const reason = lastGoogleError || listErrorMessage || "Không xác định";
  return {
    status: 400,
    body: {
      error: `Không có mô hình nào phản hồi thành công (200 OK). Lỗi từ Google: ${reason}`,
    },
  };
}

export async function generateGeminiContent(payload) {
  const userKey = typeof payload?.apiKey === "string" ? payload.apiKey.trim() : "";
  const model = typeof payload?.model === "string" ? payload.model.trim() : "";
  const text = typeof payload?.text === "string" ? payload.text : "";
  const responseMimeType =
    typeof payload?.responseMimeType === "string"
      ? payload.responseMimeType.trim()
      : undefined;
  const maxOutputTokens =
    typeof payload?.maxOutputTokens === "number" && payload.maxOutputTokens > 0
      ? Math.min(payload.maxOutputTokens, 16384)
      : 8192;
  const rawFallbacks = Array.isArray(payload?.fallbackModels)
    ? payload.fallbackModels.filter((m) => typeof m === "string" && m.trim())
    : [];

  if (userKey.length < 20 || !model || !text.trim()) {
    return {
      status: 400,
      body: {
        error: "Thiếu API Key cá nhân, tên mô hình hoặc nội dung yêu cầu.",
      },
    };
  }

  if (text.length > MAX_INPUT_TEXT_CHARS) {
    return {
      status: 413,
      body: {
        error: "Nội dung gửi lên quá lớn. Vui lòng rút gọn tài liệu nguồn.",
      },
    };
  }

  const candidateModels = Array.from(
    new Set([model, ...rawFallbacks, ...FALLBACK_MODELS])
  ).slice(0, 4);

  let lastError = "";
  for (const candidate of candidateModels) {
    try {
      const output = await callGoogleRestGenerateContent({
        userKey,
        model: candidate,
        text,
        responseMimeType,
        maxOutputTokens,
      });
      return {
        status: 200,
        body: { text: output, usedModel: candidate },
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (!isTransientOrModelError(lastError)) {
        break;
      }
    }
  }

  return {
    status: 500,
    body: {
      error: `Lỗi gọi Gemini (${model}): ${lastError || "Không xác định"}`,
    },
  };
}

function extractInteractionAudio(result) {
  const steps = Array.isArray(result?.steps) ? result.steps : [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step?.type && step.type !== "model_output") continue;
    const contents = Array.isArray(step?.content) ? step.content : [];
    for (let j = contents.length - 1; j >= 0; j--) {
      const part = contents[j];
      if (part?.type === "audio" && typeof part?.data === "string" && part.data) {
        return {
          data: part.data,
          mimeType: part.mime_type || part.mimeType || "audio/wav",
        };
      }
    }
  }

  const outputs = Array.isArray(result?.outputs) ? result.outputs : [];
  for (let i = outputs.length - 1; i >= 0; i--) {
    const item = outputs[i];
    if (item?.type === "audio" && typeof item?.data === "string" && item.data) {
      return {
        data: item.data,
        mimeType: item.mime_type || item.mimeType || "audio/wav",
      };
    }
  }
  return null;
}

function wrapPcmBase64ToWavDataUrl(base64Pcm, sampleRate = 24000) {
  const pcmBuf = Buffer.from(base64Pcm, "base64");
  const wavHeader = Buffer.alloc(44);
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
  return `data:audio/wav;base64,${fullWav.toString("base64")}`;
}

export async function synthesizeGeminiTts(payload) {
  const userKey = typeof payload?.apiKey === "string" ? payload.apiKey.trim() : "";
  const text = typeof payload?.text === "string" ? payload.text.trim() : "";

  if (userKey.length < 20 || !text) {
    return {
      status: 400,
      body: { error: "Thiếu API Key cá nhân hoặc văn bản đọc." },
    };
  }

  // Giới hạn độ dài khi đi qua Serverless Function để không vượt trần response 4.5 MB của Vercel Hobby
  const safeText = text.slice(0, MAX_SERVER_TTS_CHARS);
  let lastError = "TTS không khả dụng với khóa hiện tại.";

  for (const ttsModel of TTS_MODELS) {
    try {
      const ttsRes = await fetchWithTimeout(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": userKey,
          },
          body: JSON.stringify({
            model: ttsModel,
            input: [
              {
                type: "user_input",
                content: [
                  {
                    type: "text",
                    text: safeText,
                    annotations: [
                      {
                        type: "speech_metadata",
                        style:
                          "clear, natural, academic Vietnamese university lecture narration",
                      },
                    ],
                  },
                ],
              },
            ],
            response_format: { type: "audio" },
            generation_config: {
              speech_config: [{ voice: "Kore" }],
            },
          }),
        },
        45_000
      );

      const result = await ttsRes.json().catch(() => ({}));
      if (!ttsRes.ok) {
        lastError = result?.error?.message || `HTTP ${ttsRes.status}`;
        continue;
      }

      const audio = extractInteractionAudio(result);
      if (!audio) {
        lastError = "Không nhận được dữ liệu âm thanh TTS.";
        continue;
      }

      const rawMime = audio.mimeType || "audio/wav";
      if (rawMime.includes("L16") || rawMime.includes("pcm")) {
        return {
          status: 200,
          body: {
            audioDataUrl: wrapPcmBase64ToWavDataUrl(audio.data),
            mimeType: "audio/wav",
          },
        };
      }

      return {
        status: 200,
        body: {
          audioDataUrl: `data:${rawMime};base64,${audio.data}`,
          mimeType: rawMime,
        },
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  // Fallback sang Gemini 2.5 Flash Preview TTS (generateContent audio modality)
  try {
    const ttsRes = await fetchWithTimeout(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": userKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Đọc rõ ràng, tự nhiên theo giọng giảng viên đại học Việt Nam:\n${safeText}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: "Kore" },
              },
            },
          },
        }),
      },
      45_000
    );

    const data = await ttsRes.json().catch(() => ({}));
    if (ttsRes.ok) {
      const part = data?.candidates?.[0]?.content?.parts?.find(
        (p) => p?.inlineData?.data
      );
      if (part?.inlineData?.data) {
        const rawMime = part.inlineData.mimeType || "audio/L16;codec=pcm;rate=24000";
        if (rawMime.includes("L16") || rawMime.includes("pcm")) {
          return {
            status: 200,
            body: {
              audioDataUrl: wrapPcmBase64ToWavDataUrl(part.inlineData.data),
              mimeType: "audio/wav",
            },
          };
        }
        return {
          status: 200,
          body: {
            audioDataUrl: `data:${rawMime};base64,${part.inlineData.data}`,
            mimeType: rawMime,
          },
        };
      }
    } else if (data?.error?.message) {
      lastError = data.error.message;
    }
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err);
  }

  return {
    status: 404,
    body: {
      error: `TTS không khả dụng với khóa hiện tại: ${lastError}`,
    },
  };
}
