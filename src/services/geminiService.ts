import { createDefaultReferenceTemplates } from "../obe/storage";
import type {
  CourseClo,
  CourseItem,
  CoursePeriodBreakdown,
  CoursePloCloCell,
  CourseScheduleSession,
  DigitalMaterial,
  GrounderExtract,
  LessonAssessments,
  LessonSection,
  PacingSegment,
  PendingPipelineGate,
  PloCloMappingRow,
  PloItem,
  PloMatrixData,
  RubricReport,
  SlideItem,
  TemplateSectionGuidance,
  VideoSceneItem,
  VutechTemplateData,
} from "../types/vutech";

export const PERSONAL_API_KEY_STORAGE = "vutech_personal_api_key";
export const ACTIVE_MODEL_STORAGE = "vutech_active_model";
export const AVAILABLE_MODELS_STORAGE = "vutech_available_models";

export class MissingPersonalApiKeyError extends Error {
  constructor(
    message = "Thầy/Cô vui lòng kết nối API Key Gemini cá nhân trước khi sử dụng tính năng AI."
  ) {
    super(message);
    this.name = "MissingPersonalApiKeyError";
  }
}

export function getStoredPersonalApiKey(): string {
  try {
    return (localStorage.getItem(PERSONAL_API_KEY_STORAGE) || "").trim();
  } catch {
    return "";
  }
}

export function isValidApiKeyFormat(key: string): boolean {
  return key.trim().length >= 20;
}

export function getStoredActiveModel(): string {
  try {
    return (localStorage.getItem(ACTIVE_MODEL_STORAGE) || "").trim();
  } catch {
    return "";
  }
}

export function setStoredActiveModel(model: string): void {
  try {
    localStorage.setItem(ACTIVE_MODEL_STORAGE, model.trim());
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredAvailableModels(): string[] {
  try {
    const raw = localStorage.getItem(AVAILABLE_MODELS_STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function clearPersonalGeminiSession(): void {
  try {
    localStorage.removeItem(PERSONAL_API_KEY_STORAGE);
    localStorage.removeItem(ACTIVE_MODEL_STORAGE);
    localStorage.removeItem(AVAILABLE_MODELS_STORAGE);
  } catch {
    // Ignore storage errors
  }
}

export function extractGoogleErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message || "";
    try {
      const parsed = JSON.parse(msg) as { error?: { message?: string } };
      if (parsed?.error?.message) {
        return parsed.error.message;
      }
    } catch {
      // Not raw JSON
    }
    return msg || String(err);
  }
  return String(err);
}

function requirePersonalKeyAndModel(): { userKey: string; activeModel: string } {
  const userKey = getStoredPersonalApiKey();
  if (!isValidApiKeyFormat(userKey)) {
    throw new MissingPersonalApiKeyError();
  }
  const activeModel = getStoredActiveModel();
  if (!activeModel) {
    throw new MissingPersonalApiKeyError(
      "Chưa có mô hình AI khả dụng được xác thực. Thầy/Cô vui lòng xác thực lại API Key cá nhân."
    );
  }
  return { userKey, activeModel };
}

export interface DiscoveryResult {
  activeModel: string;
  availableModels: string[];
}

function saveVerifiedSession(
  userKey: string,
  activeModel: string,
  availableModels: string[]
): void {
  try {
    localStorage.setItem(PERSONAL_API_KEY_STORAGE, userKey);
    localStorage.setItem(ACTIVE_MODEL_STORAGE, activeModel);
    localStorage.setItem(AVAILABLE_MODELS_STORAGE, JSON.stringify(availableModels));
  } catch {
    // Ignore storage quota errors
  }
}

const CLIENT_PRIORITY_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
  "gemini-3-flash-preview",
  "gemini-2.5-flash-lite",
];

const CLIENT_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-2.5-flash-lite",
];

const CLIENT_TTS_MODELS = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
];

const CLIENT_EXCLUDED_KEYWORDS = [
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

const CLIENT_RETIRED_PREFIXES = ["gemini-1.", "gemini-2.0"];

function isLikelyNetworkOrCorsError(err: unknown): boolean {
  return err instanceof TypeError;
}

async function fetchDirectWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        `Hết thời gian chờ phản hồi từ Google (${Math.round(timeoutMs / 1000)}s).`
      );
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

async function callDirectGoogleGenerateContent({
  userKey,
  model,
  text,
  responseMimeType,
  maxOutputTokens = 8192,
  timeoutMs = 90_000,
}: {
  userKey: string;
  model: string;
  text: string;
  responseMimeType?: string;
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(userKey)}`;

  const requestWithConfig = async (mimeType?: string): Promise<string> => {
    const generationConfig: Record<string, unknown> = { maxOutputTokens };
    if (mimeType) {
      generationConfig.responseMimeType = mimeType;
    }

    const response = await fetchDirectWithTimeout(
      endpoint,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text }] }],
          generationConfig,
        }),
      },
      timeoutMs
    );

    const data = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    };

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

async function verifyDirectlyWithGoogle(userKey: string): Promise<DiscoveryResult> {
  const discoveredCandidates: string[] = [];
  let listErrorMessage = "";

  const listResponse = await fetchDirectWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
      userKey
    )}`,
    { method: "GET" },
    15_000
  );

  if (listResponse.ok) {
    const listData = (await listResponse.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const rawModels = Array.isArray(listData.models) ? listData.models : [];
    const filteredIds = rawModels
      .filter((m) => {
        const methods = m.supportedGenerationMethods || [];
        if (!methods.includes("generateContent")) return false;
        const fullName = (m.name || "").trim();
        if (!fullName.startsWith("models/gemini-")) return false;
        const cleanId = fullName.replace(/^models\//, "");
        const lower = cleanId.toLowerCase();
        if (CLIENT_RETIRED_PREFIXES.some((p) => lower.startsWith(p))) return false;
        if (!lower.includes("flash") && !lower.includes("pro")) return false;
        if (CLIENT_EXCLUDED_KEYWORDS.some((kw) => lower.includes(kw))) return false;
        return true;
      })
      .map((m) => (m.name || "").replace(/^models\//, ""));

    const uniqueIds = Array.from(new Set(filteredIds));
    for (const preferred of CLIENT_PRIORITY_MODELS) {
      if (uniqueIds.includes(preferred)) discoveredCandidates.push(preferred);
    }
    for (const id of uniqueIds) {
      if (!discoveredCandidates.includes(id)) discoveredCandidates.push(id);
    }
  } else {
    const errJson = (await listResponse.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    listErrorMessage = errJson?.error?.message || `HTTP ${listResponse.status}`;
  }

  const candidatesToTest =
    discoveredCandidates.length > 0 ? discoveredCandidates : CLIENT_FALLBACK_MODELS;

  let lastGoogleError = "";
  for (const candidate of candidatesToTest.slice(0, 5)) {
    try {
      await callDirectGoogleGenerateContent({
        userKey,
        model: candidate,
        text: "Hi",
        maxOutputTokens: 32,
        timeoutMs: 18_000,
      });
      return {
        activeModel: candidate,
        availableModels: candidatesToTest,
      };
    } catch (err) {
      if (isLikelyNetworkOrCorsError(err)) {
        throw err;
      }
      lastGoogleError = err instanceof Error ? err.message : String(err);
    }
  }

  const reason = lastGoogleError || listErrorMessage || "Không xác định";
  throw new Error(
    `Không có mô hình nào phản hồi thành công (200 OK). Lỗi từ Google: ${reason}`
  );
}

export async function verifyAndDiscoverModels(
  rawApiKey: string
): Promise<DiscoveryResult> {
  const userKey = rawApiKey.trim();
  if (!isValidApiKeyFormat(userKey)) {
    throw new Error(
      "Dán mã API Key cá nhân (bắt đầu bằng AIza... hoặc AQ....) lấy từ Google AI Studio (tối thiểu 20 ký tự)."
    );
  }

  // Ưu tiên gọi trực tiếp trình duyệt -> Google API (0 lượt gọi Serverless Vercel)
  try {
    const directResult = await verifyDirectlyWithGoogle(userKey);
    saveVerifiedSession(
      userKey,
      directResult.activeModel,
      directResult.availableModels
    );
    return directResult;
  } catch (err) {
    if (!isLikelyNetworkOrCorsError(err)) {
      throw err;
    }
  }

  // Fallback qua /api/* chỉ khi mạng nội bộ / CORS chặn gọi trực tiếp
  const response = await fetch("/api/gemini/verify-models", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey: userKey }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    activeModel?: string;
    availableModels?: string[];
    error?: string;
  };

  if (!response.ok || !data.activeModel || !Array.isArray(data.availableModels)) {
    throw new Error(
      data.error ||
        `Không thể xác thực API Key với Google (HTTP ${response.status}).`
    );
  }

  saveVerifiedSession(userKey, data.activeModel, data.availableModels);
  return {
    activeModel: data.activeModel,
    availableModels: data.availableModels,
  };
}

function extractDirectInteractionAudio(result: unknown): {
  data: string;
  mimeType: string;
} | null {
  const obj = result as {
    steps?: Array<{
      type?: string;
      content?: Array<{
        type?: string;
        data?: string;
        mime_type?: string;
        mimeType?: string;
      }>;
    }>;
    outputs?: Array<{
      type?: string;
      data?: string;
      mime_type?: string;
      mimeType?: string;
    }>;
  };

  const steps = Array.isArray(obj?.steps) ? obj.steps : [];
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

  const outputs = Array.isArray(obj?.outputs) ? obj.outputs : [];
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

export async function synthesizeGeminiTtsDirectOrFallback(
  userKey: string,
  text: string
): Promise<{ audioDataUrl: string; mimeType: string } | null> {
  const cleanKey = userKey.trim();
  const cleanText = text.trim();
  if (cleanKey.length < 20 || !cleanText) return null;

  let hitNetworkError = false;
  for (const ttsModel of CLIENT_TTS_MODELS) {
    try {
      const res = await fetchDirectWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(
          cleanKey
        )}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            model: ttsModel,
            input: [
              {
                type: "user_input",
                content: [
                  {
                    type: "text",
                    text: cleanText.slice(0, 2500),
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
        60_000
      );

      if (!res.ok) continue;
      const result = await res.json().catch(() => null);
      const audio = extractDirectInteractionAudio(result);
      if (audio?.data) {
        const mime = audio.mimeType || "audio/wav";
        return {
          audioDataUrl: `data:${mime};base64,${audio.data}`,
          mimeType: mime,
        };
      }
    } catch (err) {
      if (isLikelyNetworkOrCorsError(err)) {
        hitNetworkError = true;
        break;
      }
    }
  }

  if (!hitNetworkError) return null;

  // Fallback qua /api/personal-gemini/tts nếu trình duyệt bị CORS/mạng chặn
  try {
    const res = await fetch("/api/personal-gemini/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apiKey: cleanKey,
        text: cleanText.slice(0, 900),
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        audioDataUrl?: string;
        mimeType?: string;
      };
      if (data.audioDataUrl) {
        return {
          audioDataUrl: data.audioDataUrl,
          mimeType: data.mimeType || "audio/wav",
        };
      }
    }
  } catch {
    // Fallback handled by caller
  }
  return null;
}

async function runGeminiPrompt({
  prompt,
  systemInstruction,
  responseMimeType,
  maxOutputTokens = 8192,
}: {
  prompt: string;
  systemInstruction: string;
  responseMimeType?: "application/json" | "text/plain";
  maxOutputTokens?: number;
}): Promise<string> {
  const { userKey, activeModel } = requirePersonalKeyAndModel();
  const fullText = systemInstruction
    ? `${systemInstruction}\n\n${prompt}`
    : prompt;

  // Ưu tiên gọi trực tiếp trình duyệt -> Google API (0 tốn quota Vercel Serverless)
  try {
    return await callDirectGoogleGenerateContent({
      userKey,
      model: activeModel,
      text: fullText,
      responseMimeType,
      maxOutputTokens,
    });
  } catch (err) {
    if (!isLikelyNetworkOrCorsError(err)) {
      throw new Error(
        `Lỗi gọi Gemini (${activeModel}): ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
  }

  // Fallback dự phòng qua /api/gemini/generate nếu trình duyệt bị chặn gọi trực tiếp
  const response = await fetch("/api/gemini/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      apiKey: userKey,
      model: activeModel,
      text: fullText,
      responseMimeType,
      maxOutputTokens,
    }),
  });

  const data = (await response.json().catch(() => ({}))) as {
    text?: string;
    error?: string;
  };

  if (!response.ok || !data.text) {
    throw new Error(
      data.error || `Lỗi gọi Gemini (${activeModel}): HTTP ${response.status}`
    );
  }

  return data.text;
}

function stripMarkdownFences(rawText: string): string {
  let cleaned = rawText.trim();
  const closedFence = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (closedFence && closedFence[1]) {
    cleaned = closedFence[1].trim();
  } else {
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  }
  const firstBrace = cleaned.indexOf("{");
  const firstBracket = cleaned.indexOf("[");
  let startIdx = -1;
  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    startIdx = firstBrace;
  } else if (firstBracket !== -1) {
    startIdx = firstBracket;
  }
  if (startIdx > 0) {
    cleaned = cleaned.slice(startIdx);
  }
  return cleaned;
}

function repairJsonCandidate(input: string, escapeInnerQuotes: boolean): string {
  let out = "";
  let inString = false;
  let escaped = false;
  const stack: Array<"{" | "["> = [];

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inString) {
      if (escaped) {
        escaped = false;
        if (ch === "u") {
          const hex = input.slice(i + 1, i + 5);
          if (/^[0-9a-fA-F]{4}$/.test(hex)) {
            out += "\\u";
          } else {
            out += "\\\\u";
          }
        } else if ('"\\/bfnrt'.includes(ch)) {
          out += "\\" + ch;
        } else {
          out += "\\\\" + ch;
        }
        continue;
      }

      if (ch === "\\") {
        escaped = true;
        continue;
      }

      if (ch === "\n") {
        out += "\\n";
        continue;
      }
      if (ch === "\r") {
        if (input[i + 1] !== "\n") {
          out += "\\r";
        }
        continue;
      }
      if (ch === "\t") {
        out += "\\t";
        continue;
      }
      if (ch.charCodeAt(0) < 0x20) {
        out += " ";
        continue;
      }

      if (ch === '"') {
        if (escapeInnerQuotes) {
          let j = i + 1;
          while (j < input.length && /\s/.test(input[j])) j++;
          const nextNonWs = input[j] || "";
          if (nextNonWs && !',}]:'.includes(nextNonWs)) {
            out += '\\"';
            continue;
          }
        }
        inString = false;
        out += '"';
        continue;
      }

      out += ch;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += '"';
      continue;
    }

    if (ch === "{" || ch === "[") {
      stack.push(ch);
      out += ch;
      continue;
    }

    if (ch === "}" || ch === "]") {
      out = out.replace(/,\s*$/, "");
      if (stack.length > 0) {
        stack.pop();
      }
      out += ch;
      if (stack.length === 0) {
        break;
      }
      continue;
    }

    out += ch;
  }

  if (inString) {
    out += '"';
  }
  out = out.replace(/,\s*$/, "");
  while (stack.length > 0) {
    const opener = stack.pop();
    out += opener === "{" ? "}" : "]";
  }
  return out;
}

function parseJsonSafe<T>(rawText: string): T {
  const stripped = stripMarkdownFences(rawText);
  const attempts = [
    stripped,
    repairJsonCandidate(stripped, false),
    repairJsonCandidate(stripped, true),
  ];

  let lastError: unknown;
  for (const candidate of attempts) {
    try {
      return JSON.parse(candidate) as T;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Dữ liệu JSON AI trả về không đúng định dạng.");
}

async function runGeminiJsonPrompt<T>({
  prompt,
  systemInstruction,
}: {
  prompt: string;
  systemInstruction: string;
}): Promise<T> {
  const raw = await runGeminiPrompt({
    systemInstruction,
    prompt,
    responseMimeType: "application/json",
    maxOutputTokens: 8192,
  });

  try {
    return parseJsonSafe<T>(raw);
  } catch {
    const retryRaw = await runGeminiPrompt({
      systemInstruction,
      prompt: `${prompt}\n\nLƯU Ý BẮT BUỘC: Chỉ trả về DUY NHẤT một khối JSON hợp lệ chuẩn RFC-8259. Mọi dấu ngoặc kép (") hoặc xuống dòng bên trong chuỗi giá trị đều phải thoát ký tự (\\" và \\n), không dùng markdown \`\`\`.`,
      responseMimeType: "application/json",
      maxOutputTokens: 8192,
    });
    return parseJsonSafe<T>(retryRaw);
  }
}

export async function runPersonalGeminiRaw({
  prompt,
  systemInstruction,
  responseMimeType,
  maxOutputTokens = 8192,
}: {
  prompt: string;
  systemInstruction: string;
  responseMimeType?: "application/json" | "text/plain";
  maxOutputTokens?: number;
}): Promise<string> {
  return runGeminiPrompt({
    prompt,
    systemInstruction,
    responseMimeType,
    maxOutputTokens,
  });
}

export function parseGeminiJsonSafe<T>(rawText: string): T {
  return parseJsonSafe<T>(rawText);
}

export async function runPersonalGeminiJson<T>({
  prompt,
  systemInstruction,
}: {
  prompt: string;
  systemInstruction: string;
}): Promise<T> {
  return runGeminiJsonPrompt<T>({ prompt, systemInstruction });
}

const VUTECH_SYSTEM_PROMPT =
  "Bạn là Hệ thống Trợ lý Sư phạm AI của Trường Đại học Công nghệ Kỹ thuật Vinh (VUTECH - vutech.edu.vn). Giao tiếp 100% bằng Tiếng Việt chuẩn mực học thuật đại học, xưng hô 'Trợ lý VUTECH' và 'Thầy/Cô'. Không sử dụng thuật ngữ lập trình phức tạp.";

export function formatClassicTemplateGuidanceForAi(
  templateData?: VutechTemplateData | null,
  customKind?: string
): string {
  const targetKind = customKind || "lesson_plan";
  const builtInDefault = createDefaultReferenceTemplates("vutech").find(
    (t) => t.kind === targetKind
  );
  const override = customKind
    ? templateData?.customTemplates?.[customKind]
    : undefined;
  const content = (
    override?.content ||
    (!customKind || customKind === "lesson_plan" ? templateData?.content : "") ||
    builtInDefault?.content ||
    ""
  ).trim();
  const aiInstructions = (
    override?.aiInstructions?.trim() ||
    (!customKind || customKind === "lesson_plan"
      ? templateData?.aiInstructions?.trim()
      : "") ||
    builtInDefault?.aiInstructions ||
    ""
  ).trim();
  const sectionRules: TemplateSectionGuidance[] =
    (override?.sectionRules?.length ? override.sectionRules : undefined) ??
    (!customKind || customKind === "lesson_plan"
      ? templateData?.sectionRules?.length
        ? templateData.sectionRules
        : undefined
      : undefined) ??
    builtInDefault?.sectionRules ??
    [];

  if (!content && !aiInstructions && sectionRules.length === 0) return "";

  const lines: string[] = [
    `=== BIỂU MẪU & MÔ TẢ CHI TIẾT BẮT BUỘC ĐỂ AI LÀM THEO${
      customKind ? ` (${customKind.toUpperCase()})` : ""
    } ===`,
  ];
  if (aiInstructions) {
    lines.push(`- QUY TẮC TỔNG QUÁT TỪ GIẢNG VIÊN:\n${aiInstructions}`);
  }
  if (sectionRules.length > 0) {
    lines.push("- ĐẶC TẢ CHI TIẾT TỪNG MỤC TRONG FORM:");
    sectionRules.forEach((rule, idx) => {
      lines.push(
        `  ${idx + 1}. ${rule.title}: ${rule.requirement}${
          rule.example ? ` (Ví dụ tham khảo: ${rule.example})` : ""
        }`
      );
    });
  }
  if (content) {
    lines.push(`- KHUÔN MẪU CẤU TRÚC THAM CHIẾU:\n${content.slice(0, 3200)}`);
  }
  return lines.join("\n");
}

export async function parsePloItemsWithAI(rawText: string): Promise<PloItem[]> {
  const parsed = await runGeminiJsonPrompt<PloItem[]>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Hãy trích xuất danh sách Chuẩn đầu ra Chương trình đào tạo (PLO) từ văn bản sau. Trả về JSON thuần (không markdown) dạng mảng:
[{"code":"PLO1","description":"..."}]

VĂN BẢN CHƯƠNG TRÌNH ĐÀO TẠO:
${rawText.slice(0, 18000)}`,
  });

  return Array.isArray(parsed) ? parsed : [];
}

export async function designVutechTemplateWithAI(): Promise<string> {
  return runGeminiPrompt({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Hãy thiết kế một Mẫu Bài Giảng Truyền Thống Chuẩn Đại Học cho Trường Đại học Công nghệ Kỹ thuật Vinh (VUTECH - Số 117 Nguyễn Viết Xuân, P. Trường Vinh, TP. Vinh, Nghệ An) bằng Tiếng Việt chuẩn sư phạm.
Bắt buộc bao gồm đầy đủ 8 cấu phần rõ ràng:
1. Quốc hiệu & Tiêu ngữ + Tên cơ sở đào tạo: TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH (VUTECH) / Khoa - Bộ môn chuyên ngành
2. Thông tin chung học phần (Tên học phần, Mã học phần, Số tín chỉ, Đối tượng, Tên bài/chương, Thời lượng)
3. Bảng ánh xạ Chuẩn đầu ra học phần (CLO) với Chuẩn đầu ra Chương trình đào tạo (PLO)
4. Mục tiêu bài học theo các bậc thang nhận thức Bloom (Nhớ, Hiểu, Vận dụng, Phân tích, Đánh giá, Sáng tạo)
5. Bảng Tiến trình lên lớp phân nhịp nhận thức 15–20 phút (Giai đoạn | Thời lượng | Nội dung trọng tâm | Hoạt động của Giảng viên & Sinh viên | Học liệu/Phương tiện)
6. Nội dung chi tiết bài giảng (Trình bày logic, công thức/khái niệm, ví dụ kỹ thuật thực tiễn)
7. Hệ thống câu hỏi lượng giá (Khởi động đầu giờ, Kiểm tra nhanh giữa giờ, Trắc nghiệm & Tự luận cuối bài)
8. Tài liệu tham khảo chuẩn học thuật.

Trình bày sạch sẽ, rõ đề mục để giảng viên xem trước và dùng làm khuôn mẫu chung cho toàn trường.`,
  });
}

export async function extractCourseSyllabusWithAI({
  courseName,
  courseCode,
  syllabusText,
}: {
  courseName: string;
  courseCode: string;
  syllabusText: string;
}): Promise<{
  clos: CourseClo[];
  chapters: string[];
  periodBreakdown?: CoursePeriodBreakdown;
}> {
  const parsed = await runGeminiJsonPrompt<{
    clos?: CourseClo[];
    chapters?: string[];
    periodBreakdown?: Partial<CoursePeriodBreakdown>;
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Hãy phân tích Đề cương chi tiết học phần (Mẫu 4) "${courseCode} - ${courseName}" và trích xuất:
1. Danh sách Chuẩn đầu ra học phần (CLO) kèm mức độ nhận thức Bloom (giữ nguyên văn mô tả CLO).
2. Danh mục các Chương / Bài học chính trong đề cương.
3. Phân bổ số tiết (Lý thuyết, Thực hành, Thảo luận, Tự học) nếu có ghi trong đề cương (không có thì để 0).

Trả về duy nhất JSON hợp lệ (không bọc markdown):
{
  "clos": [{"code": "CLO1", "description": "...", "bloomLevel": "Vận dụng"}],
  "chapters": ["Chương 1: ...", "Bài 2: ..."],
  "periodBreakdown": {"theory": 30, "practice": 15, "discussion": 0, "selfStudy": 90}
}

NỘI DUNG ĐỀ CƯƠNG (MẪU 4):
${syllabusText.slice(0, 22000)}`,
  });

  const pb = parsed.periodBreakdown;
  const periodBreakdown: CoursePeriodBreakdown | undefined = pb
    ? {
        theory: Math.max(0, Number(pb.theory) || 0),
        practice: Math.max(0, Number(pb.practice) || 0),
        discussion: Math.max(0, Number(pb.discussion) || 0),
        selfStudy: Math.max(0, Number(pb.selfStudy) || 0),
      }
    : undefined;

  return {
    clos: Array.isArray(parsed.clos) ? parsed.clos : [],
    chapters: Array.isArray(parsed.chapters) ? parsed.chapters : [],
    periodBreakdown,
  };
}

export async function suggestCoursePloCloMatrixWithAI({
  ploItems,
  course,
  mappingScale = "IRM",
}: {
  ploItems: PloItem[];
  course: CourseItem;
  mappingScale?: "IRM" | "0-3";
}): Promise<CoursePloCloCell[]> {
  const allowed = mappingScale === "IRM" ? ["I", "R", "M"] : ["1", "2", "3"];
  const validClos = new Set(course.clos.map((c) => c.code.toUpperCase()));
  const validPlos = new Set(ploItems.map((p) => p.code.toUpperCase()));

  const parsed = await runGeminiJsonPrompt<{
    cells?: Array<{
      cloCode?: string;
      ploCode?: string;
      level?: string;
      note?: string;
      evidence?: string;
    }>;
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Hãy đề xuất Ma trận liên kết PLO – CLO cho học phần "${course.code} - ${course.name}" theo thang mức "${mappingScale}" (chỉ dùng: ${allowed.join(", ")}).
- Danh sách PLO (Mẫu 3): ${JSON.stringify(ploItems)}
- Danh sách CLO (Mẫu 4): ${JSON.stringify(course.clos)}

Trả về JSON thuần:
{
  "cells": [
    {"cloCode": "CLO1", "ploCode": "PLO1", "level": "${allowed[0]}", "note": "Lý do đóng góp", "evidence": "Minh chứng dự kiến"}
  ]
}`,
  });

  return (Array.isArray(parsed.cells) ? parsed.cells : [])
    .map((c) => ({
      cloCode: String(c.cloCode || "").trim().toUpperCase(),
      ploCode: String(c.ploCode || "").trim().toUpperCase(),
      level: String(c.level || "").trim().toUpperCase(),
      note: String(c.note || "").trim(),
      evidence: String(c.evidence || "").trim(),
      origin: "ai_suggested" as const,
      approved: false,
    }))
    .filter(
      (c) =>
        validClos.has(c.cloCode) &&
        validPlos.has(c.ploCode) &&
        allowed.includes(c.level)
    );
}

export async function suggestCourseScheduleWithAI({
  course,
  totalWeeks = 10,
  minutesPerPeriod = 50,
  templateData,
}: {
  course: CourseItem;
  totalWeeks?: number;
  minutesPerPeriod?: number;
  templateData?: VutechTemplateData | null;
}): Promise<CourseScheduleSession[]> {
  const pb = course.periodBreakdown || {
    theory: course.credits * 10,
    practice: course.credits * 5,
    discussion: 0,
    selfStudy: 0,
  };
  const validCloCodes = new Set(course.clos.map((c) => c.code.toUpperCase()));
  const guidance = formatClassicTemplateGuidanceForAi(templateData, "schedule");

  const parsed = await runGeminiJsonPrompt<{
    sessions?: Array<Record<string, unknown>>;
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Hãy lập Lịch trình giảng dạy cho học phần "${course.code} - ${course.name}" (${course.credits} TC).
RÀNG BUỘC BẮT BUỘC:
- Tổng tiết của tất cả các buổi PHẢI KHỚP phân bổ Mẫu 4: Lý thuyết=${pb.theory}, Thực hành=${pb.practice}, Thảo luận=${pb.discussion} (${minutesPerPeriod} phút/tiết, tối đa ${totalWeeks} tuần).
- Các chương/bài từ Mẫu 4: ${JSON.stringify(course.chapters)}
- Danh sách CLO: ${JSON.stringify(course.clos)}
${guidance}

Trả về JSON thuần:
{
  "sessions": [
    {
      "week": 1,
      "order": 1,
      "title": "Buổi 1: ...",
      "chapterRef": "Chương 1",
      "theory": 3,
      "practice": 0,
      "discussion": 0,
      "cloCodes": ["CLO1"],
      "teachingMethods": "Thuyết giảng + thảo luận",
      "assessmentNotes": "Câu hỏi ngắn đầu/cuối buổi"
    }
  ]
}`,
  });

  const now = Date.now();
  return (Array.isArray(parsed.sessions) ? parsed.sessions : []).map((s, idx) => ({
    id: `sch_${now}_${idx + 1}`,
    week: Math.max(1, Number(s.week) || idx + 1),
    order: Math.max(1, Number(s.order) || idx + 1),
    title: String(s.title || `Buổi ${idx + 1}`).trim(),
    chapterRef: String(s.chapterRef || "").trim(),
    theory: Math.max(0, Number(s.theory) || 0),
    practice: Math.max(0, Number(s.practice) || 0),
    discussion: Math.max(0, Number(s.discussion) || 0),
    cloCodes: (Array.isArray(s.cloCodes) ? s.cloCodes : [])
      .map((c) => String(c).trim().toUpperCase())
      .filter((c) => validCloCodes.size === 0 || validCloCodes.has(c)),
    teachingMethods: String(s.teachingMethods || "Thuyết giảng tương tác").trim(),
    assessmentNotes: String(s.assessmentNotes || "").trim(),
  }));
}

export async function runAgent1Orchestrator({
  ploData,
  templateData,
  course,
  lessonTitle,
  sourceText,
  sessionRef,
}: {
  ploData: PloMatrixData;
  templateData: VutechTemplateData;
  course: CourseItem;
  lessonTitle: string;
  sourceText: string;
  sessionRef?: PendingPipelineGate["sessionRef"];
}): Promise<string> {
  const matrixCount = course.ploCloMatrix?.length || 0;
  const rulesCount = templateData.sectionRules?.length || 0;
  return runGeminiPrompt({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Vai trò: Agent 1 - Orchestrator (Kiểm tra và đồng bộ dữ liệu theo kiến trúc OBE VUTECH trước khi soạn bài giảng).
Hãy kiểm tra nhanh sự đầy đủ và tính nhất quán giữa:
- Mẫu 3 (CTĐT/PLO): ${ploData.ploItems.length} PLO đã nạp (thang ${ploData.mappingScale || "IRM"}).
- Mẫu 4 (Đề cương học phần): ${course.code} - ${course.name} (${course.credits} TC, ${course.faculty}), ${course.clos.length} CLO.
- Ma trận PLO–CLO học phần: ${matrixCount > 0 ? `đã lập ${matrixCount} ô liên kết` : "chưa lập riêng (Agent 2 sẽ đề xuất)"}.
- Mẫu bài giảng & Quy tắc AI: ${templateData.source === "ai" ? "AI thiết kế" : "Mẫu chuẩn hóa"}${templateData.aiInstructions?.trim() ? `, có mô tả quy tắc chi tiết cho AI (${rulesCount} đặc tả mục)` : ""}.
- Buổi học / Bài giảng: "${lessonTitle}"${sessionRef ? ` (Tuần ${sessionRef.week} · Buổi ${sessionRef.order} · ${sessionRef.durationMinutes} phút)` : ""}, độ dài giáo trình nguồn ${sourceText.length} ký tự.

Viết 2-3 câu tóm tắt kiểm định sẵn sàng bằng Tiếng Việt (xưng hô "Trợ lý VUTECH – Thầy/Cô").`,
  });
}

export async function runAgent2ObeMapper({
  ploData,
  course,
  lessonTitle,
  sourceText,
  sessionRef,
  targetCloCodes,
}: {
  ploData: PloMatrixData;
  course: CourseItem;
  lessonTitle: string;
  sourceText: string;
  sessionRef?: PendingPipelineGate["sessionRef"];
  targetCloCodes?: string[];
}): Promise<{ mappings: PloCloMappingRow[]; pacing: PacingSegment[] }> {
  const confirmedMatrix =
    course.ploCloMatrix && course.ploCloMatrix.length > 0
      ? `\nMa trận liên kết PLO–CLO ĐÃ LẬP của học phần (ƯU TIÊN TUÂN THỦ CHÍNH XÁC các mức ${ploData.mappingScale || "IRM"} này):\n${JSON.stringify(
          course.ploCloMatrix
        )}`
      : "";
  const sessionContext = sessionRef
    ? `\nBuổi học từ Lịch giảng dạy: Tuần ${sessionRef.week} · Buổi ${sessionRef.order} · Tổng thời lượng bắt buộc = ${sessionRef.durationMinutes} phút${
        targetCloCodes && targetCloCodes.length > 0
          ? ` · CLO mục tiêu buổi này: ${targetCloCodes.join(", ")}`
          : ""
      }. Tổng thời lượng các nhịp pacing PHẢI cộng đúng ${sessionRef.durationMinutes} phút.`
    : "";

  const parsed = await runGeminiJsonPrompt<{
    mappings?: PloCloMappingRow[];
    pacing?: PacingSegment[];
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Vai trò: Agent 2 - OBE Mapper (Ánh xạ PLO – CLO – Bloom & Chia nhịp nhận thức 15–20 phút trên lớp / 3–7 phút video vi mô).
Dữ liệu PLO (Mẫu 3): ${JSON.stringify(ploData.ploItems)}
Dữ liệu CLO học phần ${course.code} (Mẫu 4): ${JSON.stringify(course.clos)}${confirmedMatrix}${sessionContext}
Tên bài giảng: ${lessonTitle}
Trích đoạn nguồn: ${sourceText.slice(0, 7000)}

Trả về JSON hợp lệ (không bọc markdown):
{
  "mappings": [
    {
      "cloCode": "CLO1",
      "cloDescription": "...",
      "ploCodes": "PLO1 (I), PLO3 (R)",
      "bloomLevel": "Hiểu / Vận dụng",
      "contributionNote": "Giải thích ngắn gọn mức đóng góp"
    }
  ],
  "pacing": [
    {
      "phase": "Khởi động & Đặt vấn đề",
      "durationMinutes": "15 phút",
      "topic": "...",
      "pedagogicalActivity": "...",
      "microVideoBeat": "Video 1 (4 phút) - Context"
    }
  ]
}
Tạo tối thiểu 2–3 dòng mappings (ưu tiên bám sát Ma trận PLO–CLO và CLO của buổi học) và 3–5 nhịp pacing phân bổ hợp lý.`,
  });

  return {
    mappings: Array.isArray(parsed.mappings) ? parsed.mappings : [],
    pacing: Array.isArray(parsed.pacing) ? parsed.pacing : [],
  };
}

export async function runAgent3KnowledgeGrounder({
  lessonTitle,
  sourceText,
}: {
  lessonTitle: string;
  sourceText: string;
}): Promise<GrounderExtract> {
  const parsed = await runGeminiJsonPrompt<Partial<GrounderExtract>>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Vai trò: Agent 3 - Knowledge Grounder (Trích xuất chính xác khái niệm, công thức, ví dụ thực tiễn từ giáo trình nguồn của giảng viên, tuyệt đối bám sát tài liệu nguồn).
Tên bài giảng: ${lessonTitle}
Tài liệu nguồn:
${sourceText.slice(0, 20000)}

Trả về JSON hợp lệ (không bọc markdown):
{
  "keyConcepts": [{"term": "...", "definition": "..."}],
  "formulasOrRules": ["Công thức hoặc nguyên lý 1", "..."],
  "practicalExamples": ["Ví dụ thực tiễn gắn với kỹ thuật/công nghệ 1", "..."],
  "sourceHighlights": "Tóm tắt mạch kiến thức cốt lõi trích từ tài liệu nguồn"
}`,
  });

  return {
    keyConcepts: Array.isArray(parsed.keyConcepts) ? parsed.keyConcepts : [],
    formulasOrRules: Array.isArray(parsed.formulasOrRules) ? parsed.formulasOrRules : [],
    practicalExamples: Array.isArray(parsed.practicalExamples)
      ? parsed.practicalExamples
      : [],
    sourceHighlights: parsed.sourceHighlights || "",
  };
}

export async function runAgent4ContentBuilder({
  templateData,
  gateData,
}: {
  templateData: VutechTemplateData;
  gateData: PendingPipelineGate;
}): Promise<{
  lessonObjectives: string[];
  lessonSections: LessonSection[];
  references: string[];
}> {
  const templateGuidance = formatClassicTemplateGuidanceForAi(
    templateData,
    "lesson_plan"
  );
  const parsed = await runGeminiJsonPrompt<{
    lessonObjectives?: string[];
    lessonSections?: LessonSection[];
    references?: string[];
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Vai trò: Agent 4 - Content Builder (Chuyên gia chuyên môn & Sư phạm biên soạn bài giảng chuẩn Mẫu VUTECH).
Giảng viên đã duyệt Khung ánh xạ & Tiến trình:
- Học phần: ${gateData.course.code} - ${gateData.course.name} (${gateData.course.credits} TC, ${gateData.course.faculty})
- Bài học: ${gateData.lessonTitle}${gateData.sessionRef ? ` (Tuần ${gateData.sessionRef.week} · Buổi ${gateData.sessionRef.order} · ${gateData.sessionRef.durationMinutes} phút)` : ""}
- Ánh xạ PLO-CLO đã duyệt: ${JSON.stringify(gateData.mappings)}
- Tiến trình phân nhịp đã duyệt: ${JSON.stringify(gateData.pacing)}
- Tri thức nguồn đã trích xuất: ${JSON.stringify(gateData.grounding)}${
      gateData.lecturerNote?.trim()
        ? `\n- Yêu cầu bổ sung của Giảng viên cho buổi này: ${gateData.lecturerNote.trim()}`
        : ""
    }
${templateGuidance}
- Trích tài liệu nguồn gốc: ${gateData.sourceText.slice(0, 12000)}

Hãy biên soạn nội dung bài giảng chi tiết, sâu sắc về chuyên môn, TUÂN THỦ NGHIÊM NGẶT phần "BIỂU MẪU & MÔ TẢ CHI TIẾT BẮT BUỘC ĐỂ AI LÀM THEO" ở trên và chỉ bám sát tài liệu nguồn (không bịa số liệu/tác giả).
Trả về JSON hợp lệ (không bọc markdown):
{
  "lessonObjectives": ["Mục tiêu 1 theo Bloom...", "Mục tiêu 2..."],
  "lessonSections": [
    {
      "heading": "Tên mục kiến thức 1",
      "durationMinutes": "20 phút",
      "content": "Nội dung giảng dạy chi tiết nhiều đoạn văn rõ ràng, giải thích bản chất, công thức, quy trình...",
      "examples": "Ví dụ minh họa thực tế kỹ thuật/ứng dụng cụ thể",
      "keyTakeaways": ["Điểm cốt lõi 1", "Điểm cốt lõi 2"]
    }
  ],
  "references": ["Giáo trình / Tài liệu tham khảo 1", "..."]
}`,
  });

  return {
    lessonObjectives: Array.isArray(parsed.lessonObjectives)
      ? parsed.lessonObjectives
      : [],
    lessonSections: Array.isArray(parsed.lessonSections) ? parsed.lessonSections : [],
    references: Array.isArray(parsed.references) ? parsed.references : [],
  };
}

export async function runAgent5AssessmentBuilder({
  gateData,
  lessonSections,
  templateData,
}: {
  gateData: PendingPipelineGate;
  lessonSections: LessonSection[];
  templateData?: VutechTemplateData | null;
}): Promise<LessonAssessments> {
  const labGuidance = formatClassicTemplateGuidanceForAi(templateData, "lab");
  const rubricGuidance = formatClassicTemplateGuidanceForAi(templateData, "rubric");
  const parsed = await runGeminiJsonPrompt<Partial<LessonAssessments>>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Vai trò: Agent 5 - Assessment Builder (Thiết kế trọn bộ Câu hỏi lượng giá, Bài tập thực hành/Lab và Ma trận đánh giá/Rubric gắn chặt CLO).
Học phần: ${gateData.course.code} - ${gateData.course.name}
Bài học: ${gateData.lessonTitle}
Ánh xạ CLO: ${JSON.stringify(gateData.mappings)}
Tóm tắt các phần bài giảng: ${JSON.stringify(
      lessonSections.map((s) => ({ heading: s.heading, keyTakeaways: s.keyTakeaways }))
    )}
${labGuidance ? `\n${labGuidance}` : ""}
${rubricGuidance ? `\n${rubricGuidance}` : ""}

Trả về JSON hợp lệ (không bọc markdown):
{
  "warmupQuestions": ["Câu hỏi gợi mở đầu giờ 1", "Câu hỏi 2"],
  "midLessonQuestions": ["Câu hỏi kiểm tra nhanh giữa giờ 1", "Câu hỏi 2"],
  "mcqQuestions": [
    {
      "question": "Nội dung câu hỏi trắc nghiệm?",
      "options": ["Phương án A", "Phương án B", "Phương án C", "Phương án D"],
      "correctIndex": 0,
      "explanation": "Giải thích ngắn gọn vì sao đúng",
      "cloCode": "CLO1"
    }
  ],
  "essayQuestions": [
    {
      "prompt": "Câu hỏi tự luận / tình huống kỹ thuật cuối bài",
      "gradingGuide": "Gợi ý đáp án & tiêu chí chấm điểm",
      "cloCode": "CLO2"
    }
  ],
  "labExercises": [
    {
      "title": "Bài thực hành 1: ...",
      "cloCode": "CLO2",
      "objective": "Mục tiêu thực hành đo lường được",
      "steps": ["Bước 1: ...", "Bước 2: ...", "Bước 3: ..."],
      "expectedOutput": "Sản phẩm / kết quả sinh viên cần nộp",
      "rubric": "Tiêu chí chấm điểm bài thực hành (tổng 10 điểm)"
    }
  ],
  "assessmentMatrix": [
    {
      "criterion": "Tiêu chí đánh giá cụ thể",
      "cloCode": "CLO1",
      "weightPct": 50,
      "excellent": "Giỏi (85-100%): ...",
      "good": "Khá (70-84%): ...",
      "pass": "Đạt (50-69%): ...",
      "fail": "Chưa đạt (<50%): ..."
    }
  ]
}
Tạo 2 câu đầu giờ, 2 câu giữa giờ, 4 câu trắc nghiệm, 2 câu tự luận, 1-2 bài tập thực hành/Lab và 2-3 dòng Ma trận đánh giá (tổng weightPct = 100).`,
  });

  return {
    warmupQuestions: Array.isArray(parsed.warmupQuestions)
      ? parsed.warmupQuestions
      : [],
    midLessonQuestions: Array.isArray(parsed.midLessonQuestions)
      ? parsed.midLessonQuestions
      : [],
    mcqQuestions: Array.isArray(parsed.mcqQuestions) ? parsed.mcqQuestions : [],
    essayQuestions: Array.isArray(parsed.essayQuestions) ? parsed.essayQuestions : [],
    labExercises: Array.isArray(parsed.labExercises) ? parsed.labExercises : [],
    assessmentMatrix: Array.isArray(parsed.assessmentMatrix)
      ? parsed.assessmentMatrix
      : [],
  };
}

export async function runAgent6QualityGateReviewer({
  lessonTitle,
  mappings,
  pacing,
  lessonObjectives,
  lessonSections,
  assessments,
}: {
  lessonTitle: string;
  mappings: PloCloMappingRow[];
  pacing: PacingSegment[];
  lessonObjectives: string[];
  lessonSections: LessonSection[];
  assessments: LessonAssessments;
}): Promise<RubricReport> {
  const parsed = await runGeminiJsonPrompt<{
    criteria?: Array<{
      name: string;
      score: number;
      maxScore?: number;
      comment: string;
    }>;
    overallVerdict?: string;
    actionableRecommendations?: string[];
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Vai trò: Agent 6 - Quality Gate Reviewer (Thẩm định học liệu chuẩn VUTECH theo Rubric 7 tiêu chí, mỗi tiêu chí tối đa 4 điểm -> Tổng thang 28 điểm, ngưỡng đạt >= 21/28).

7 tiêu chí bắt buộc đánh giá:
1. Sự liên kết PLO – CLO – Bloom
2. Tính chuẩn xác và độ sâu chuyên môn
3. Bám sát giáo trình & ví dụ thực tiễn
4. Phân nhịp nhận thức sư phạm (15–20' / 3–7')
5. Cấu trúc chuẩn Mẫu bài giảng VUTECH
6. Chất lượng câu hỏi lượng giá gắn CLO
7. Tính rõ ràng, chuẩn mực ngôn ngữ sư phạm

DỮ LIỆU BÀI GIẢNG "${lessonTitle}":
- Mục tiêu: ${JSON.stringify(lessonObjectives)}
- Ánh xạ: ${JSON.stringify(mappings)}
- Phân nhịp: ${JSON.stringify(pacing)}
- Số mục nội dung: ${lessonSections.length}, độ dài nội dung: ${JSON.stringify(
      lessonSections.map((s) => ({ heading: s.heading, len: s.content.length, hasEx: Boolean(s.examples) }))
    )}
- Lượng giá: ${assessments.warmupQuestions.length} đầu giờ, ${assessments.midLessonQuestions.length} giữa giờ, ${assessments.mcqQuestions.length} trắc nghiệm, ${assessments.essayQuestions.length} tự luận.

Hãy chấm điểm khách quan, công tâm. Trả về JSON hợp lệ (không bọc markdown):
{
  "criteria": [
    {"name": "1. Sự liên kết PLO – CLO – Bloom", "score": 4, "maxScore": 4, "comment": "..."}
  ],
  "overallVerdict": "Nhận xét tổng quan ngắn gọn cho giảng viên",
  "actionableRecommendations": ["Gợi ý cải thiện cụ thể 1 nếu cần", "..."]
}`,
  });

  const criteria = (Array.isArray(parsed.criteria) ? parsed.criteria : []).map((c) => ({
    name: c.name,
    score: Math.max(0, Math.min(4, Math.round(Number(c.score) || 0))),
    maxScore: 4,
    comment: c.comment || "",
  }));

  const totalScore = criteria.reduce((sum, c) => sum + c.score, 0);
  const maxScore = criteria.length > 0 ? criteria.length * 4 : 28;

  return {
    totalScore,
    maxScore,
    passed: totalScore >= 21,
    overallVerdict: parsed.overallVerdict || "",
    criteria,
    actionableRecommendations: Array.isArray(parsed.actionableRecommendations)
      ? parsed.actionableRecommendations
      : [],
  };
}

export async function refineMaterialAndRegradeWithAI({
  material,
  refinementPrompt,
  templateData,
}: {
  material: DigitalMaterial;
  refinementPrompt: string;
  templateData?: VutechTemplateData | null;
}): Promise<{
  lessonObjectives: string[];
  lessonSections: LessonSection[];
  assessments: LessonAssessments;
  references: string[];
  rubric: RubricReport;
}> {
  const guidance = formatClassicTemplateGuidanceForAi(templateData, "lesson_plan");
  const updated = await runGeminiJsonPrompt<{
    lessonObjectives?: string[];
    lessonSections?: LessonSection[];
    assessments?: LessonAssessments;
    references?: string[];
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Hãy tinh chỉnh và nâng cấp học liệu "${material.lessonTitle}" (${material.courseCode} - ${material.courseName}) theo yêu cầu cụ thể của giảng viên dưới đây, đồng thời khắc phục các tiêu chí còn yếu trong báo cáo Rubric trước đó.

YÊU CẦU CỦA GIẢNG VIÊN:
${refinementPrompt}
${guidance ? `\n${guidance}\n` : ""}
ĐÁNH GIÁ RUBRIC HIỆN TẠI (${material.rubric.totalScore}/${material.rubric.maxScore}):
${JSON.stringify(material.rubric)}

NỘI DUNG HIỆN TẠI:
- Mục tiêu: ${JSON.stringify(material.lessonObjectives)}
- Các phần nội dung: ${JSON.stringify(material.lessonSections)}
- Lượng giá: ${JSON.stringify(material.assessments)}
- Tài liệu tham khảo: ${JSON.stringify(material.references)}

Trả về JSON hợp lệ (không bọc markdown) chứa bản học liệu đã cập nhật hoàn chỉnh (giữ đầy đủ labExercises và assessmentMatrix nếu có):
{
  "lessonObjectives": ["..."],
  "lessonSections": [
    {
      "heading": "...",
      "durationMinutes": "...",
      "content": "...",
      "examples": "...",
      "keyTakeaways": ["..."]
    }
  ],
  "assessments": {
    "warmupQuestions": ["..."],
    "midLessonQuestions": ["..."],
    "mcqQuestions": [
      {"question":"...","options":["...","...","...","..."],"correctIndex":0,"explanation":"...","cloCode":"CLO1"}
    ],
    "essayQuestions": [
      {"prompt":"...","gradingGuide":"...","cloCode":"CLO2"}
    ],
    "labExercises": [],
    "assessmentMatrix": []
  },
  "references": ["..."]
}`,
  });

  const nextObjectives = Array.isArray(updated.lessonObjectives)
    ? updated.lessonObjectives
    : material.lessonObjectives;
  const nextSections = Array.isArray(updated.lessonSections)
    ? updated.lessonSections
    : material.lessonSections;
  const nextAssessments: LessonAssessments = updated.assessments
    ? {
        ...updated.assessments,
        labExercises:
          updated.assessments.labExercises?.length
            ? updated.assessments.labExercises
            : material.assessments.labExercises,
        assessmentMatrix:
          updated.assessments.assessmentMatrix?.length
            ? updated.assessments.assessmentMatrix
            : material.assessments.assessmentMatrix,
      }
    : material.assessments;
  const nextReferences = Array.isArray(updated.references)
    ? updated.references
    : material.references;

  const rubric = await runAgent6QualityGateReviewer({
    lessonTitle: material.lessonTitle,
    mappings: material.mappings,
    pacing: material.pacing,
    lessonObjectives: nextObjectives,
    lessonSections: nextSections,
    assessments: nextAssessments,
  });

  return {
    lessonObjectives: nextObjectives,
    lessonSections: nextSections,
    assessments: nextAssessments,
    references: nextReferences,
    rubric,
  };
}

export async function generateSlidesWithAI(
  material: DigitalMaterial,
  templateData?: VutechTemplateData | null
): Promise<SlideItem[]> {
  const slideGuidance = formatClassicTemplateGuidanceForAi(templateData, "slide");
  const parsed = await runGeminiJsonPrompt<SlideItem[]>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Hãy chuyển hóa bài giảng "${material.lessonTitle}" (${material.courseCode} - ${material.courseName}) thành bộ Slide thuyết trình sư phạm (6–10 slide) bằng Tiếng Việt.
Mỗi slide gồm:
- Tiêu đề rõ ràng
- 3–4 gạch đầu dòng súc tích (không viết thành đoạn văn dài trên slide)
- Gợi ý sơ đồ / hình ảnh minh họa (chỉ mô tả bằng văn bản, tuyệt đối không tạo URL ảnh)
- Ghi chú lời giảng (Speaker Notes) chi tiết để giảng viên trình bày trên lớp.
${slideGuidance ? `\n${slideGuidance}\n` : ""}
DỮ LIỆU BÀI GIẢNG:
- Mục tiêu: ${JSON.stringify(material.lessonObjectives)}
- Ánh xạ: ${JSON.stringify(material.mappings)}
- Nội dung: ${JSON.stringify(material.lessonSections)}

Trả về JSON hợp lệ dạng mảng (không bọc markdown):
[
  {
    "slideNumber": 1,
    "title": "...",
    "bullets": ["Ý chính 1", "Ý chính 2", "Ý chính 3"],
    "visualSuggestion": "Mô tả sơ đồ khối / biểu đồ / hình minh họa đề xuất",
    "speakerNotes": "Lời giảng chi tiết của giảng viên cho slide này..."
  }
]`,
  });

  return Array.isArray(parsed)
    ? parsed.map((s, idx) => ({
        slideNumber: Number(s.slideNumber) || idx + 1,
        title: s.title || `Slide ${idx + 1}`,
        bullets: Array.isArray(s.bullets) ? s.bullets : [],
        visualSuggestion: s.visualSuggestion || "",
        speakerNotes: s.speakerNotes || "",
      }))
    : [];
}

export async function generateVideoScenesWithAI(
  material: DigitalMaterial
): Promise<VideoSceneItem[]> {
  const parsed = await runGeminiJsonPrompt<VideoSceneItem[]>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Hãy chia bài giảng "${material.lessonTitle}" (${material.courseCode} - ${material.courseName}) thành chuỗi Video vi mô 3–7 phút theo cấu trúc 3C (Context – Content – Call to Action), xuất bảng phân cảnh chi tiết bằng Tiếng Việt.
Lưu ý: Cột "Prompt tạo hình ảnh minh họa" chỉ là văn bản mô tả gợi ý để giảng viên dùng khi cần, tuyệt đối không gắn URL ảnh.

DỮ LIỆU BÀI GIẢNG:
- Phân nhịp đã duyệt: ${JSON.stringify(material.pacing)}
- Nội dung chi tiết: ${JSON.stringify(material.lessonSections)}
- Câu hỏi lượng giá: ${JSON.stringify(material.assessments.midLessonQuestions)}

Trả về JSON hợp lệ dạng mảng (6–9 cảnh, không bọc markdown):
[
  {
    "sceneNumber": 1,
    "videoModuleTitle": "Video 1: Tên bài giảng ngắn",
    "duration": "00:45",
    "stage3C": "Context",
    "onScreenText": "Chữ hiển thị / công thức / gạch đầu dòng trên màn hình",
    "voiceover": "Lời bình đọc tự nhiên, truyền cảm của giảng viên...",
    "imagePrompt": "Mô tả cảnh quay / sơ đồ kỹ thuật / hình minh họa dạng văn bản"
  }
]`,
  });

  return Array.isArray(parsed)
    ? parsed.map((sc, idx) => ({
        sceneNumber: Number(sc.sceneNumber) || idx + 1,
        videoModuleTitle: sc.videoModuleTitle || "Video vi mô",
        duration: sc.duration || "01:00",
        stage3C:
          sc.stage3C === "Context" ||
          sc.stage3C === "Content" ||
          sc.stage3C === "Call to Action"
            ? sc.stage3C
            : "Content",
        onScreenText: sc.onScreenText || "",
        voiceover: sc.voiceover || "",
        imagePrompt: sc.imagePrompt || "",
      }))
    : [];
}

function serializeMaterialsContext(materials: DigitalMaterial[]): string {
  return materials
    .map(
      (m, idx) =>
        `=== HỌC LIỆU ${idx + 1}: ${m.lessonTitle} (${m.courseCode} - ${m.courseName}, v${m.version}, Rubric ${m.rubric.totalScore}/${m.rubric.maxScore}) ===\n` +
        `Mục tiêu: ${m.lessonObjectives.join(" | ")}\n` +
        `Ánh xạ PLO-CLO: ${m.mappings
          .map((mp) => `${mp.cloCode}->${mp.ploCodes} (${mp.bloomLevel})`)
          .join("; ")}\n` +
        `Nội dung:\n` +
        m.lessonSections
          .map(
            (s, si) =>
              `  ${si + 1}. ${s.heading}: ${s.content.slice(0, 1200)}${
                s.examples ? `\n     Ví dụ: ${s.examples}` : ""
              }`
          )
          .join("\n") +
        `\nCâu hỏi lượng giá: ${m.assessments.mcqQuestions.length} trắc nghiệm, ${m.assessments.essayQuestions.length} tự luận.`
    )
    .join("\n\n")
    .slice(0, 26000);
}

/**
 * Chức năng HỎI (Q&A) trên 1 hoặc nhiều học liệu đã tích chọn ở Panel 3.
 */
export async function askMaterialsWithAI(
  materials: DigitalMaterial[],
  question: string
): Promise<string> {
  const context = serializeMaterialsContext(materials);
  return runGeminiPrompt({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Thầy/Cô đang sử dụng chức năng **HỎI (Phản biện & Tra cứu chuyên sâu)** đối với ${materials.length} học liệu đã tích chọn dưới đây.
Hãy trả lời câu hỏi của Thầy/Cô một cách chính xác, trích dẫn rõ tên bài và mục kiến thức trong học liệu đã chọn, trình bày bằng Tiếng Việt học thuật rõ ràng.

CÂU HỎI CỦA THẦY/CÔ:
${question}

DỮ LIỆU HỌC LIỆU ĐÃ CHỌN:
${context}`,
  });
}

/**
 * Chức năng ĐỌC (Tóm tắt có cấu trúc & kịch bản thuyết giảng) trên các học liệu đã tích chọn.
 */
export async function readSummarizeMaterialsWithAI(
  materials: DigitalMaterial[]
): Promise<string> {
  const context = serializeMaterialsContext(materials);
  return runGeminiPrompt({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Thầy/Cô đang yêu cầu chức năng **ĐỌC (Tóm lược cốt lõi & Kịch bản đọc giảng)** cho ${materials.length} học liệu đã tích chọn.
Hãy trình bày rõ ràng theo 3 phần bằng Tiếng Việt chuẩn mực:
1. Tóm tắt mạch kiến thức cốt lõi của từng học liệu đã chọn.
2. Các công thức / nguyên lý / ví dụ thực tiễn trọng tâm sinh viên cần nhớ.
3. Kịch bản lời giảng súc tích (khoảng 150–250 chữ) để Thầy/Cô có thể nghe đọc hoặc trình bày ngay trên lớp.

DỮ LIỆU HỌC LIỆU ĐÃ CHỌN:
${context}`,
  });
}

/**
 * Chức năng KIỂM (Kiểm tra lỗi chuyên môn, chính tả, công thức và độ phủ PLO/CLO).
 */
export async function auditMaterialsWithAI(
  materials: DigitalMaterial[]
): Promise<string> {
  const context = serializeMaterialsContext(materials);
  return runGeminiPrompt({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Thầy/Cô đang yêu cầu chức năng **KIỂM (Kiểm định & Soát lỗi học liệu)** đối với ${materials.length} học liệu đã tích chọn.
Hãy rà soát nghiêm ngặt và báo cáo theo 4 mục rõ ràng:
1. Kiểm tra độ phủ chuẩn đầu ra PLO – CLO – Bloom (có mục tiêu nào bị bỏ sót trong nội dung hoặc câu hỏi lượng giá không?).
2. Soát lỗi chuyên môn, công thức kỹ thuật, thuật ngữ và chính tả Tiếng Việt.
3. Đánh giá tính logic của phân nhịp sư phạm (15–20 phút) và chất lượng câu hỏi trắc nghiệm/tự luận.
4. Đề xuất cụ thể những điểm cần bấm nút "Sửa" để hoàn thiện lên phiên bản mới.

DỮ LIỆU HỌC LIỆU ĐÃ CHỌN:
${context}`,
  });
}

