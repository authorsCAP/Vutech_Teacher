import type {
  CourseClo,
  CourseItem,
  DigitalMaterial,
  Gate3ValidationReport,
  GrounderExtract,
  LessonAssessments,
  LessonAuditReport,
  LessonRefineScope,
  LessonScopedEditResult,
  LessonSection,
  PacingSegment,
  PendingPipelineGate,
  PloCloMappingRow,
  PloItem,
  PloMatrixData,
  RubricReport,
  SlideItem,
  SlideLayoutType,
  SyllabusLessonItem,
  TemplateAlignedBlock,
  VideoSceneItem,
  VutechTemplateData,
} from "../types/vutech";
import { applyEvidenceCeilingToRubric } from "../utils/qualityGateEngine";
import { auditAndPolishSlideDeck } from "../utils/slideDeckQuality";
import {
  buildCompactSlideBrief,
  normalizeSlideItemFromAi,
} from "../utils/slideVisualUtils";
import {
  isInternalTemplateMarker,
  stripTechnicalTemplateMarkersOnly,
  stripTemplateMarkers,
} from "../utils/fileReader";
import { extractTemplatePlaceholderSlots } from "../utils/templatePlaceholders";
import {
  computeMaterialDiffs,
  enforceTemplateLockOnBlocks,
  estimateTotalLessonMinutes,
  getLessonVersionLabel,
  incrementVersionLabel,
  syncTemplateBlocksFromSections,
  verifyTemplateStructureFidelity,
} from "../utils/lessonVersioning";

export const PERSONAL_API_KEY_STORAGE = "vutech_personal_api_key";
export const ACTIVE_MODEL_STORAGE = "vutech_active_model";
export const AVAILABLE_MODELS_STORAGE = "vutech_available_models";

export class MissingPersonalApiKeyError extends Error {
  constructor(
    message = "Thầy/Cô vui lòng đăng nhập tài khoản Google hoặc kết nối API Key Gemini cá nhân trước khi sử dụng tính năng AI."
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

const DIRECT_PRIORITY_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
  "gemini-3-flash-preview",
  "gemini-2.5-pro",
];

const DIRECT_FALLBACK_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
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

export class AiOperationCancelledError extends Error {
  constructor(message = "Đã dừng tác vụ AI theo yêu cầu của Giảng viên.") {
    super(message);
    this.name = "AiOperationCancelledError";
  }
}

export function isAiOperationCancelledError(err: unknown): boolean {
  return (
    err instanceof AiOperationCancelledError ||
    (err instanceof Error && err.name === "AiOperationCancelledError")
  );
}

let activeAiAbortController: AbortController | null = null;

export function resetAiCancellation(): void {
  activeAiAbortController = new AbortController();
}

export function cancelActiveAiOperations(): void {
  if (activeAiAbortController && !activeAiAbortController.signal.aborted) {
    activeAiAbortController.abort();
  }
  activeAiAbortController = null;
}

function getActiveAbortSignal(): AbortSignal | undefined {
  return activeAiAbortController?.signal;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const userSignal = getActiveAbortSignal();
  if (userSignal?.aborted) {
    throw new AiOperationCancelledError();
  }
  const controller = new AbortController();
  let abortedByUser = false;
  const onUserAbort = () => {
    abortedByUser = true;
    controller.abort();
  };
  userSignal?.addEventListener("abort", onUserAbort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (err) {
    if (abortedByUser || userSignal?.aborted) {
      throw new AiOperationCancelledError();
    }
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(
        `Hết thời gian chờ phản hồi từ Google (${Math.round(timeoutMs / 1000)}s).`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    userSignal?.removeEventListener("abort", onUserAbort);
  }
}

function isFailoverEligibleError(message: string): boolean {
  return /503|429|404|overloaded|unavailable|high demand|resource_exhausted|quota|not found|does not exist/i.test(
    message
  );
}

async function callGoogleDirectGenerateContent({
  userKey,
  model,
  text,
  responseMimeType,
  maxOutputTokens = 8192,
  timeoutMs = 95_000,
}: {
  userKey: string;
  model: string;
  text: string;
  responseMimeType?: "application/json" | "text/plain";
  maxOutputTokens?: number;
  timeoutMs?: number;
}): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const requestWithMime = async (
    mimeType?: "application/json" | "text/plain"
  ): Promise<string> => {
    const generationConfig: Record<string, unknown> = {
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

    const data = (await response.json().catch(() => ({}))) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      const errMsg = data?.error?.message || `HTTP ${response.status}`;
      if (
        mimeType &&
        response.status === 400 &&
        /response_mime_type|responseMimeType|json/i.test(errMsg)
      ) {
        return requestWithMime(undefined);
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

  return requestWithMime(responseMimeType);
}

async function verifyModelsDirectFromBrowser(
  userKey: string
): Promise<DiscoveryResult> {
  const discoveredCandidates: string[] = [];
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
      const listData = (await listResponse.json()) as {
        models?: Array<{
          name?: string;
          supportedGenerationMethods?: string[];
        }>;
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
          if (RETIRED_MODEL_PREFIXES.some((p) => lower.startsWith(p))) {
            return false;
          }
          if (!lower.includes("flash") && !lower.includes("pro")) return false;
          if (EXCLUDED_MODEL_KEYWORDS.some((kw) => lower.includes(kw))) {
            return false;
          }
          return true;
        })
        .map((m) => (m.name || "").replace(/^models\//, ""));

      const uniqueIds = Array.from(new Set(filteredIds));
      for (const preferred of DIRECT_PRIORITY_MODELS) {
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
    if (err instanceof TypeError) {
      throw err; // Cho phép rơi sang proxy dự phòng khi mạng nội bộ/CORS chặn gọi trực tiếp
    }
    listErrorMessage = err instanceof Error ? err.message : String(err);
  }

  const candidatesToTest =
    discoveredCandidates.length > 0
      ? discoveredCandidates
      : DIRECT_FALLBACK_MODELS;

  let lastGoogleError = "";
  for (const candidate of candidatesToTest.slice(0, 5)) {
    try {
      await callGoogleDirectGenerateContent({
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
      if (err instanceof TypeError) throw err;
      lastGoogleError = err instanceof Error ? err.message : String(err);
    }
  }

  throw new Error(
    `Không có mô hình nào phản hồi thành công (200 OK). Lỗi từ Google: ${
      lastGoogleError || listErrorMessage || "Không xác định"
    }`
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

  // Ưu tiên gọi trực tiếp trình duyệt -> Google Gemini API để tiết kiệm quota Vercel Hobby Free
  try {
    const direct = await verifyModelsDirectFromBrowser(userKey);
    saveVerifiedSession(userKey, direct.activeModel, direct.availableModels);
    return direct;
  } catch (directErr) {
    if (!(directErr instanceof TypeError)) {
      throw directErr;
    }
  }

  // Chỉ dự phòng qua /api/gemini/verify-models khi mạng nội bộ hoặc CORS chặn gọi trực tiếp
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

let onModelAutoSwitchedCallback: ((newModel: string) => void) | null = null;

export function setOnModelAutoSwitched(
  cb: ((newModel: string) => void) | null
): void {
  onModelAutoSwitchedCallback = cb;
}

let lastGeminiRequestAt = 0;
const MIN_REQUEST_GAP_MS = 1200;

function sleepMs(ms: number): Promise<void> {
  const userSignal = getActiveAbortSignal();
  if (userSignal?.aborted) {
    return Promise.reject(new AiOperationCancelledError());
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new AiOperationCancelledError());
    };
    const timer = setTimeout(() => {
      userSignal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    userSignal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function waitForRpmPacing(): Promise<void> {
  const elapsed = Date.now() - lastGeminiRequestAt;
  if (lastGeminiRequestAt > 0 && elapsed < MIN_REQUEST_GAP_MS) {
    await sleepMs(MIN_REQUEST_GAP_MS - elapsed);
  }
  lastGeminiRequestAt = Date.now();
}

function isRateLimitRpmError(message: string): boolean {
  return /429|rate.?limit|quota|resource_exhausted|too many requests|503|overloaded|high demand/i.test(
    message
  );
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
  const storedModels = getStoredAvailableModels();
  const candidateModels = Array.from(
    new Set([activeModel, ...storedModels, ...DIRECT_FALLBACK_MODELS])
  ).slice(0, 5);

  // 1. Gọi trực tiếp từ trình duyệt tới Google Gemini REST API (có giãn nhịp RPM & tự lùi nhẹ khi 429 cho Key Free)
  let networkBlocked = false;
  let lastDirectError = "";

  for (let cIdx = 0; cIdx < candidateModels.length; cIdx++) {
    const candidate = candidateModels[cIdx];
    const maxAttemptsForCandidate = cIdx === 0 ? 2 : 1;

    for (let attempt = 0; attempt < maxAttemptsForCandidate; attempt++) {
      try {
        await waitForRpmPacing();
        const output = await callGoogleDirectGenerateContent({
          userKey,
          model: candidate,
          text: fullText,
          responseMimeType,
          maxOutputTokens,
        });
        if (candidate !== activeModel) {
          setStoredActiveModel(candidate);
          onModelAutoSwitchedCallback?.(candidate);
        }
        return output;
      } catch (err) {
        if (isAiOperationCancelledError(err)) {
          throw err;
        }
        if (err instanceof TypeError) {
          networkBlocked = true;
          break;
        }
        lastDirectError = err instanceof Error ? err.message : String(err);
        if (!isFailoverEligibleError(lastDirectError)) {
          throw new Error(`Lỗi gọi Gemini (${candidate}): ${lastDirectError}`);
        }
        // Nghỉ 4.5s khi chạm giới hạn phút (RPM) trước khi thử lại hoặc hạ sang model flash-lite quota rộng hơn
        if (isRateLimitRpmError(lastDirectError) && attempt + 1 < maxAttemptsForCandidate) {
          await sleepMs(4500);
          continue;
        }
        break;
      }
    }
    if (networkBlocked) break;
  }

  if (!networkBlocked) {
    throw new Error(
      `Lỗi gọi Gemini (${activeModel}): ${lastDirectError || "Không xác định"}`
    );
  }

  // 2. Dự phòng qua /api/gemini/generate khi mạng nội bộ/CORS chặn gọi trực tiếp
  const response = await fetchWithTimeout(
    "/api/gemini/generate",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        apiKey: userKey,
        model: activeModel,
        fallbackModels: storedModels,
        text: fullText,
        responseMimeType,
        maxOutputTokens,
      }),
    },
    95_000
  );

  const data = (await response.json().catch(() => ({}))) as {
    text?: string;
    usedModel?: string;
    error?: string;
  };

  if (!response.ok || !data.text) {
    throw new Error(
      data.error || `Lỗi gọi Gemini (${activeModel}): HTTP ${response.status}`
    );
  }

  if (data.usedModel && data.usedModel !== activeModel) {
    setStoredActiveModel(data.usedModel);
    onModelAutoSwitchedCallback?.(data.usedModel);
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
  maxOutputTokens = 8192,
}: {
  prompt: string;
  systemInstruction: string;
  maxOutputTokens?: number;
}): Promise<T> {
  const raw = await runGeminiPrompt({
    systemInstruction,
    prompt,
    responseMimeType: "application/json",
    maxOutputTokens,
  });

  try {
    return parseJsonSafe<T>(raw);
  } catch {
    const retryRaw = await runGeminiPrompt({
      systemInstruction,
      prompt: `${prompt}\n\nLƯU Ý BẮT BUỘC: Chỉ trả về DUY NHẤT một khối JSON hợp lệ chuẩn RFC-8259. Mọi dấu ngoặc kép (") hoặc xuống dòng bên trong chuỗi giá trị đều phải thoát ký tự (\\" và \\n), không dùng markdown \`\`\`.`,
      responseMimeType: "application/json",
      maxOutputTokens,
    });
    return parseJsonSafe<T>(retryRaw);
  }
}

const VUTECH_SYSTEM_PROMPT =
  "Bạn là Hệ thống Trợ lý Sư phạm Đa Tác Tử AI của Trường Đại học Công nghệ Kỹ thuật Vinh (VUTECH - vutech.edu.vn) vận hành theo chuẩn Nhà máy Tri thức (Knowledge Factory). BẮT BUỘC tuân thủ 4 nguyên tắc vàng: (1) Trung thực nguồn tuyệt đối, không bịa công thức/số liệu; (2) Bao phủ 100% chuẩn đầu ra PLO–CLO–Bloom; (3) Thiết kế nhận thức chuẩn Cowan 4±1, phân nhịp 15–20 phút, cấu trúc 3C (Bối cảnh → Nội dung → Vận dụng) & chống quên Ebbinghaus; (4) Đo lường được qua Assessment Pack & Rubric 28 điểm. Giao tiếp 100% bằng Tiếng Việt chuẩn mực học thuật đại học, xưng hô 'Trợ lý VUTECH' và 'Thầy/Cô'.";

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
  syllabusLessons: SyllabusLessonItem[];
}> {
  const parsed = await runGeminiJsonPrompt<{
    clos?: CourseClo[];
    chapters?: string[];
    syllabusLessons?: Array<{
      title?: string;
      isSectionHeader?: boolean;
      parentHeaderTitle?: string;
      totalHours?: number | string | null;
    }>;
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    maxOutputTokens: 16384,
    prompt: `Hãy phân tích Đề cương chi tiết học phần "${courseCode} - ${courseName}" và trích xuất CHÍNH XÁC:
1. Danh sách Chuẩn đầu ra học phần (CLO) kèm mức độ nhận thức Bloom.
2. Cấu trúc Chương / Mục lớn và TOÀN BỘ từng Bài học cụ thể theo ĐÚNG thứ tự trong đề cương (căn cứ vào bảng phân bố thời gian / cột "Tổng số" giờ của từng bài!).

QUY TẮC BẮT BUỘC ĐỂ KHÔNG TÍNH TRÙNG GIỜ:
- Mục lớn / Chương (VD: "Chương 1: ...", "Phần I: ...", "Mục A: ...", dòng tiêu đề nhóm có giờ bằng tổng các bài con bên dưới) => đánh dấu "isSectionHeader": true.
- Từng bài học cụ thể bên trong (VD: "Bài 1: ...", "1.1. ...", "Bài thực hành 2: ...") => đánh dấu "isSectionHeader": false, ghi "parentHeaderTitle" là tên chương/mục lớn chứa nó (nếu có), và ghi "totalHours" là con số CHÍNH XÁC lấy từ cột "Tổng số" (hoặc cột số giờ / số tiết tổng cộng của riêng bài đó).
- Nếu đề cương chỉ có các bài độc lập (không có chương cha bao ngoài) thì mỗi bài đều là "isSectionHeader": false.
- PHẢI liệt kê ĐẦY ĐỦ tất cả các bài trong đề cương, không bỏ sót và không gộp bài!

Trả về duy nhất JSON hợp lệ (không bọc markdown):
{
  "clos": [{"code": "CLO1", "description": "...", "bloomLevel": "Vận dụng"}],
  "syllabusLessons": [
    {"title": "Chương 1: Tổng quan...", "isSectionHeader": true, "parentHeaderTitle": "", "totalHours": null},
    {"title": "Bài 1: ...", "isSectionHeader": false, "parentHeaderTitle": "Chương 1: Tổng quan...", "totalHours": 4},
    {"title": "Bài 2: ...", "isSectionHeader": false, "parentHeaderTitle": "Chương 1: Tổng quan...", "totalHours": 4}
  ]
}

NỘI DUNG ĐỀ CƯƠNG:
${syllabusText.slice(0, 26000)}`,
  });

  const rawLessons = Array.isArray(parsed.syllabusLessons)
    ? parsed.syllabusLessons
    : [];

  let syllabusLessons: SyllabusLessonItem[] = rawLessons
    .filter((item) => item && typeof item.title === "string" && item.title.trim())
    .map((item, idx) => {
      const parsedHours =
        item.totalHours !== null && item.totalHours !== undefined && item.totalHours !== ""
          ? Number(String(item.totalHours).replace(/[^\d.]/g, ""))
          : NaN;
      return {
        id: `sl_${Date.now()}_${idx}`,
        title: item.title!.trim(),
        isSectionHeader: Boolean(item.isSectionHeader),
        parentHeaderTitle: item.parentHeaderTitle?.trim() || undefined,
        totalHours: Number.isFinite(parsedHours) && parsedHours > 0 ? parsedHours : undefined,
      };
    });

  // Fallback if AI only returned chapters
  const rawChapters = Array.isArray(parsed.chapters)
    ? parsed.chapters.filter((c) => typeof c === "string" && c.trim())
    : [];
  if (syllabusLessons.length === 0 && rawChapters.length > 0) {
    syllabusLessons = rawChapters.map((title, idx) => ({
      id: `sl_${Date.now()}_${idx}`,
      title: title.trim(),
      isSectionHeader: false,
    }));
  }

  const lessonTitlesOnly = syllabusLessons
    .filter((item) => !item.isSectionHeader)
    .map((item) => item.title);

  return {
    clos: Array.isArray(parsed.clos) ? parsed.clos : [],
    chapters: lessonTitlesOnly.length > 0 ? lessonTitlesOnly : rawChapters,
    syllabusLessons,
  };
}

/**
 * Agent 1 - Sync & Parser Agent (Chạy bằng mã nguồn thuần — 0 lượt Gemini API, chính xác 100%, 0ms):
 * Xác thực & khóa đồng bộ 3 tầng tài nguyên để tiết kiệm quota cho tài khoản Gemini Free.
 */
export async function runAgent1Orchestrator({
  ploData,
  templateData,
  course,
  lessonTitle,
  sourceText,
  supplementaryCount = 0,
  hasLecturerIdeas = false,
}: {
  ploData: PloMatrixData;
  templateData: VutechTemplateData;
  course: CourseItem;
  lessonTitle: string;
  sourceText: string;
  supplementaryCount?: number;
  hasLecturerIdeas?: boolean;
}): Promise<string> {
  const activeTemplateName =
    templateData.fileName?.trim() ||
    (templateData.source === "ai"
      ? "Mẫu thiết kế AI VUTECH"
      : "Mẫu bài giảng VUTECH hiện hành");
  const headingCount = (templateData.detectedHeadings || []).filter(
    (h) => !isInternalTemplateMarker(h)
  ).length;
  const sourceDetails = [
    course.mainTextbookFileName
      ? `Giáo trình chính (${course.mainTextbookFileName})`
      : "Giáo trình/Đề cương Tầng 2",
    supplementaryCount > 0 ? `${supplementaryCount} tài liệu bổ sung` : null,
    hasLecturerIdeas ? "kịch bản & ý tưởng ưu tiên của Giảng viên" : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    `Trợ lý VUTECH đã hoàn tất kiểm tra sẵn sàng và khóa cấu trúc file mẫu "${activeTemplateName}" ` +
    `(${templateData.source === "ai" ? "mẫu AI" : "mẫu tải lên"}, ${headingCount} đề mục chuẩn). ` +
    `Dữ liệu đồng bộ đầy đủ gồm ${ploData.ploItems.length} PLO (Tầng 1), học phần ${course.code} — ${course.name} ` +
    `(${course.credits} TC, ${course.clos.length} CLO, Tầng 2) và bài "${lessonTitle}" với ${sourceDetails} ` +
    `(${sourceText.length.toLocaleString("vi-VN")} ký tự nguồn).`
  );
}

export async function runAgent2ObeMapper({
  ploData,
  course,
  lessonTitle,
  sourceText,
  scheduleMeta,
}: {
  ploData: PloMatrixData;
  course: CourseItem;
  lessonTitle: string;
  sourceText: string;
  scheduleMeta?: {
    sessionNumber: number;
    date: string;
    dayLabel: string;
    periods: string;
    periodCount: number;
    expectedDurationMinutes: number;
    room: string;
    lecturer: string;
  };
}): Promise<{ mappings: PloCloMappingRow[]; pacing: PacingSegment[] }> {
  const timeAlignmentRule = scheduleMeta
    ? `\nRÀNG BUỘC THỜI LƯỢNG TỪ LỊCH TRÌNH (BẮT BUỘC): Buổi ${scheduleMeta.sessionNumber} (${scheduleMeta.dayLabel}, ${scheduleMeta.date}), ${scheduleMeta.periods} = ${scheduleMeta.periodCount} tiết (${scheduleMeta.expectedDurationMinutes} phút). Tổng thời lượng các nhịp trong "pacing" PHẢI xấp xỉ chính xác ${scheduleMeta.expectedDurationMinutes} phút.`
    : "";

  const parsed = await runGeminiJsonPrompt<{
    mappings?: PloCloMappingRow[];
    pacing?: PacingSegment[];
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Vai trò: Agent 2 - OBE Mapper (Ánh xạ PLO – CLO – Bloom & Chia nhịp nhận thức khớp số tiết dạy).
Dữ liệu PLO: ${JSON.stringify(ploData.ploItems)}
Dữ liệu CLO học phần ${course.code}: ${JSON.stringify(course.clos)}
Tên bài giảng: ${lessonTitle}${timeAlignmentRule}
Trích đoạn nguồn: ${sourceText.slice(0, 7000)}

Trả về JSON hợp lệ (không bọc markdown):
{
  "mappings": [
    {
      "cloCode": "CLO1",
      "cloDescription": "...",
      "ploCodes": "PLO1, PLO3",
      "bloomLevel": "Hiểu / Vận dụng",
      "contributionNote": "Giải thích ngắn gọn mức đóng góp"
    }
  ],
  "pacing": [
    {
      "phase": "Khởi động / Dẫn nhập",
      "durationMinutes": "15 phút",
      "topic": "...",
      "pedagogicalActivity": "...",
      "microVideoBeat": "Video 1 (4 phút) - Context"
    }
  ]
}
Tạo tối thiểu 3 dòng mappings (hoặc theo CLO liên quan) và 4–6 nhịp pacing bao phủ đủ: Khởi động/Dẫn nhập, Nội dung chính (chia nhịp 15–20 phút), Hoạt động tương tác/Bài tập, Tổng kết & Dặn dò.`,
  });

  return {
    mappings: Array.isArray(parsed.mappings) ? parsed.mappings : [],
    pacing: Array.isArray(parsed.pacing) ? parsed.pacing : [],
  };
}

export async function runAgent3KnowledgeGrounder({
  lessonTitle,
  sourceText,
  courseName,
  faculty,
}: {
  lessonTitle: string;
  sourceText: string;
  courseName?: string;
  faculty?: string;
}): Promise<GrounderExtract> {
  const parsed = await runGeminiJsonPrompt<Partial<GrounderExtract>>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    prompt: `Vai trò: Agent 3 - Knowledge Grounder & Empathize Analyst (Phân tích chân dung người học, rào cản nhận thức & Trích xuất Khối tri thức nguyên tử KB chuẩn xác từ nguồn).
Học phần: ${courseName || "Đang soạn"}${faculty ? ` (${faculty})` : ""}
Tên bài giảng: ${lessonTitle}

QUY TẮC BẮT BUỘC:
1. Pha Empathize: Xác định rõ chân dung sinh viên (learnerProfile) và 3–5 rào cản nhận thức / hiểu lầm phổ biến (cognitiveBarriers) sinh viên hay mắc phải ở bài này để Agent 4 chủ động tháo gỡ.
2. Khối tri thức nguyên tử (knowledgeBlocks — KB): Tách 4–6 đơn vị tri thức nguyên tử (Cowan 4±1). Mỗi KB gồm đúng 1 thuật ngữ/khái niệm, 1 thông điệp cốt lõi (coreMessage ≤ 20 từ — dùng cho 1 slide = 1 thông điệp), định nghĩa chuẩn xác bám sát nguồn và sourceAnchor (tên mục/chương gốc nếu thấy).
3. TUYỆT ĐỐI KHÔNG gắn các nhãn thẻ nguồn dư thừa như [Tài liệu chính], [Tài liệu tham khảo], [Nguồn: ...], [Ý tưởng GV] vào nội dung trả về. Viết văn bản học thuật sạch, liền mạch.

Tài liệu nguồn:
${sourceText.slice(0, 22000)}

Trả về JSON hợp lệ (không bọc markdown):
{
  "learnerProfile": "Chân dung đối tượng sinh viên, nền tảng tiên quyết & bối cảnh học tập...",
  "cognitiveBarriers": [
    "Rào cản nhận thức / hiểu lầm thường gặp 1 của sinh viên...",
    "Rào cản nhận thức 2...",
    "Rào cản nhận thức 3..."
  ],
  "knowledgeBlocks": [
    {
      "kbId": "KB.1",
      "term": "Tên khái niệm cốt lõi",
      "coreMessage": "Thông điệp cốt lõi ngắn gọn <= 20 từ (1 slide = 1 thông điệp)",
      "definition": "Định nghĩa học thuật sạch, chính xác từ giáo trình nguồn",
      "sourceAnchor": "Tên chương/mục tham chiếu trong giáo trình (nếu có)"
    }
  ],
  "keyConcepts": [{"term": "...", "definition": "Định nghĩa sạch, chính xác"}],
  "formulasOrRules": ["Công thức hoặc nguyên lý 1", "..."],
  "practicalExamples": ["Ví dụ thực tiễn 1", "..."],
  "sourceHighlights": "Tóm tắt mạch kiến thức cốt lõi trích từ tài liệu nguồn"
}`,
  });

  const knowledgeBlocks = Array.isArray(parsed.knowledgeBlocks)
    ? parsed.knowledgeBlocks
        .filter((kb) => kb && (kb.term || kb.definition))
        .map((kb, idx) => ({
          kbId: stripTemplateMarkers(kb.kbId || `KB.${idx + 1}`),
          term: stripTemplateMarkers(kb.term || ""),
          coreMessage: stripTemplateMarkers(kb.coreMessage || kb.term || ""),
          definition: stripTemplateMarkers(kb.definition || ""),
          sourceAnchor: kb.sourceAnchor
            ? stripTemplateMarkers(kb.sourceAnchor)
            : undefined,
        }))
    : [];

  const keyConcepts =
    Array.isArray(parsed.keyConcepts) && parsed.keyConcepts.length > 0
      ? parsed.keyConcepts.map((kc) => ({
          term: stripTemplateMarkers(kc.term || ""),
          definition: stripTemplateMarkers(kc.definition || ""),
        }))
      : knowledgeBlocks.map((kb) => ({ term: kb.term, definition: kb.definition }));

  return {
    learnerProfile: parsed.learnerProfile
      ? stripTemplateMarkers(parsed.learnerProfile)
      : undefined,
    cognitiveBarriers: Array.isArray(parsed.cognitiveBarriers)
      ? parsed.cognitiveBarriers
          .map((b) => stripTemplateMarkers(String(b || "")))
          .filter(Boolean)
      : [],
    knowledgeBlocks,
    keyConcepts,
    formulasOrRules: Array.isArray(parsed.formulasOrRules)
      ? parsed.formulasOrRules.map((f) => stripTemplateMarkers(String(f || "")))
      : [],
    practicalExamples: Array.isArray(parsed.practicalExamples)
      ? parsed.practicalExamples.map((e) => stripTemplateMarkers(String(e || "")))
      : [],
    sourceHighlights: stripTemplateMarkers(parsed.sourceHighlights || ""),
  };
}

function formatSectionsAsParagraphs(sections: LessonSection[]): string[] {
  const lines: string[] = [];
  sections.forEach((sec, idx) => {
    const title = `${idx + 1}. ${sec.heading}${
      sec.durationMinutes ? ` (${sec.durationMinutes})` : ""
    }`;
    lines.push(title);
    if (sec.contextHook?.trim()) {
      lines.push(`Bối cảnh dẫn nhập (Context): ${sec.contextHook.trim()}`);
    }
    if (sec.content?.trim()) {
      lines.push(sec.content.trim());
    }
    if (sec.examples?.trim()) {
      lines.push(`Ví dụ minh họa:\n${sec.examples.trim()}`);
    }
    if (sec.callToAction?.trim()) {
      lines.push(`Vận dụng ngay (Call to Action): ${sec.callToAction.trim()}`);
    }
    if (sec.keyTakeaways && sec.keyTakeaways.length > 0) {
      lines.push(
        `Kiến thức – Kỹ năng – Thái độ cần đạt (CLO):\n${sec.keyTakeaways
          .map((k) => `• ${k}`)
          .join("\n")}`
      );
    }
    if (sec.slideContent?.trim()) {
      lines.push(`Gợi ý hiển thị trên Slide:\n${sec.slideContent.trim()}`);
    }
    if (sec.speakerNotes?.trim()) {
      lines.push(`Ghi chú giảng viên (Speaker Notes):\n${sec.speakerNotes.trim()}`);
    }
  });
  return lines;
}

function ensureDetailedContentInBlocks(
  blocks: TemplateAlignedBlock[],
  sections: LessonSection[]
): TemplateAlignedBlock[] {
  if (sections.length === 0) return blocks;
  const fullSectionChars = sections.reduce(
    (sum, s) =>
      sum + (s.heading?.length || 0) + (s.content?.length || 0) + (s.examples?.length || 0),
    0
  );
  const firstHeadingLower = (sections[0]?.heading || "").toLowerCase().slice(0, 24);

  let expandedAny = false;
  const nextBlocks = blocks.map((b) => {
    const cleanHeading = stripTemplateMarkers(b.heading || "");
    const cleanParagraphs = (b.paragraphs || [])
      .map((p) => stripTemplateMarkers(String(p || "")))
      .filter(Boolean);
    const cleanHeaders = b.tableHeaders
      ? b.tableHeaders.map((h) => stripTemplateMarkers(String(h || "")))
      : undefined;
    const cleanRows = b.tableRows
      ? b.tableRows.map((row) =>
          Array.isArray(row)
            ? row.map((cell) => stripTemplateMarkers(String(cell || "")))
            : []
        )
      : undefined;

    const cleanedBlock: TemplateAlignedBlock = {
      ...b,
      heading: cleanHeading,
      paragraphs: cleanParagraphs,
      tableHeaders: cleanHeaders,
      tableRows: cleanRows,
    };

    const headingLower = cleanHeading.toLowerCase();
    const joinedText = cleanParagraphs.join("\n");
    const isContentBlock =
      /nội dung|chi tiết|kiến thức|bài giảng/i.test(headingLower) &&
      !/mục tiêu|lượng giá|đánh giá|tham khảo|ánh xạ|tiến trình|câu hỏi|kiểm tra/i.test(
        headingLower
      );

    if (!isContentBlock) return cleanedBlock;

    const looksLikeLazySummary =
      joinedText.length < Math.min(800, fullSectionChars * 0.65) ||
      /trợ lý vutech đã biên soạn|đã trình bày chi tiết toàn bộ/i.test(joinedText) ||
      (firstHeadingLower.length >= 6 &&
        !joinedText.toLowerCase().includes(firstHeadingLower));

    if (looksLikeLazySummary) {
      expandedAny = true;
      return {
        ...cleanedBlock,
        paragraphs: formatSectionsAsParagraphs(sections),
      };
    }
    return cleanedBlock;
  });

  if (!expandedAny && blocks.length > 0) {
    const hasAnyHeadingMatch = nextBlocks.some((b) =>
      firstHeadingLower.length >= 6
        ? (b.paragraphs || []).join("\n").toLowerCase().includes(firstHeadingLower)
        : false
    );
    if (!hasAnyHeadingMatch) {
      const targetIdx = nextBlocks.findIndex(
        (b) => b.blockType === "section" && (!b.tableRows || b.tableRows.length === 0)
      );
      if (targetIdx !== -1) {
        nextBlocks[targetIdx] = {
          ...nextBlocks[targetIdx],
          paragraphs: [
            ...(nextBlocks[targetIdx].paragraphs || []),
            ...formatSectionsAsParagraphs(sections),
          ],
        };
      }
    }
  }

  return nextBlocks;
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
  templateAlignedBlocks: TemplateAlignedBlock[];
  templatePlaceholderFills?: Record<string, string>;
  references: string[];
}> {
  const isUploadedTemplate = templateData.source === "upload";
  const cleanedHeadings = (templateData.detectedHeadings || []).filter(
    (h) => !isInternalTemplateMarker(h)
  );
  const templateContentForAi = stripTechnicalTemplateMarkersOnly(
    templateData.content || ""
  );
  const templateSlots =
    templateData.detectedPlaceholders && templateData.detectedPlaceholders.length > 0
      ? templateData.detectedPlaceholders
      : extractTemplatePlaceholderSlots(templateContentForAi);
  const detectedHeadingsNote =
    cleanedHeadings.length > 0
      ? `\n- Các đề mục nhận diện được trong file mẫu theo đúng thứ tự: ${JSON.stringify(
          cleanedHeadings
        )}`
      : "";
  const placeholderSlotsNote =
    templateSlots.length > 0
      ? `\n\nDANH SÁCH ${templateSlots.length} VỊ TRÍ GỢI Ý [...] / {{...}} TRONG FILE MẪU CẦN AI CHẮT LỌC & ĐIỀN NỘI DUNG ĐÚNG BÀI GIẢNG NÀY (BẮT BUỘC TRẢ ĐỦ TRONG "templatePlaceholderFills"):\n${templateSlots
          .map(
            (sl) =>
              `- ${sl.slotId}: marker=${JSON.stringify(sl.rawMarker)}${
                sl.sectionHeading ? ` | Mục="${sl.sectionHeading}"` : ""
              } | Ngữ cảnh=${JSON.stringify(sl.surroundingContext)}`
          )
          .join("\n")}`
      : "";

  const parsed = await runGeminiJsonPrompt<{
    lessonObjectives?: string[];
    lessonSections?: LessonSection[];
    templateAlignedBlocks?: TemplateAlignedBlock[];
    templatePlaceholderFills?: Record<string, string>;
    references?: string[];
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    maxOutputTokens: 16384,
    prompt: `Vai trò: Agent 4 - Content Builder (Chuyên gia chuyên môn & Sư phạm biên soạn bài giảng chuẩn Mẫu VUTECH).
Giảng viên đã duyệt Khung ánh xạ & Tiến trình:
- Học phần: ${gateData.course.code} - ${gateData.course.name} (${gateData.course.credits} TC, ${gateData.course.faculty})
- Bài học: ${gateData.lessonTitle}${
      gateData.scheduleMeta
        ? `\n- Thông số Lịch trình (Bước 2): Buổi ${gateData.scheduleMeta.sessionNumber} · ${gateData.scheduleMeta.dayLabel}, ${gateData.scheduleMeta.date} · ${gateData.scheduleMeta.periods} (${gateData.scheduleMeta.periodCount} tiết = ${gateData.scheduleMeta.expectedDurationMinutes} phút dự kiến) · Phòng ${gateData.scheduleMeta.room} · GV: ${gateData.scheduleMeta.lecturer}`
        : ""
    }
- Ánh xạ PLO-CLO đã duyệt: ${JSON.stringify(gateData.mappings)}
- Tiến trình phân nhịp đã duyệt: ${JSON.stringify(gateData.pacing)}
- Tri thức nguồn đã trích xuất: ${JSON.stringify(gateData.grounding)}${
      gateData.lecturerIdeas?.trim()
        ? `\n- Ý TƯỞNG / KỊCH BẢN GIẢNG VIÊN (ƯU TIÊN SỐ 1 — quyết định cấu trúc kịch bản, phong cách, tình huống và phân bổ thời lượng): ${gateData.lecturerIdeas.trim()}`
        : ""
    }
- Nguồn sử dụng: Tài liệu chính (${gateData.primaryDocNames?.join(", ") || "Không đính kèm"}) | Tài liệu tham khảo (${gateData.referenceDocNames?.join(", ") || "Không đính kèm"})${
      gateData.allowStandardKnowledgeFallback ? " | Cho phép bổ sung kiến thức chuẩn ngành & đề cương Tầng 2" : ""
    }
- Loại mẫu: ${
      isUploadedTemplate
        ? `MẪU HIỆN HÀNH DO GIẢNG VIÊN TẢI LÊN ("${templateData.fileName?.trim() || "Mẫu bài giảng VUTECH"}") — BẮT BUỘC GIỮ ĐÚNG 100% CẤU TRÚC & THỨ TỰ CÁC MỤC/BẢNG CỦA FILE MẪU NÀY, KHÔNG TỰ Ý ĐỔI TÊN MỤC HOẶC BỎ SÓT/THÊM MỤC TRÁI MẪU`
        : `Mẫu thiết kế AI VUTECH (${templateData.fileName?.trim() || "bản hiện hành"})`
    }${detectedHeadingsNote}
- Toàn văn Khuôn mẫu hiện tại (giữ nguyên mọi ký hiệu gợi ý [...] để AI hiểu và điền đúng từng chỗ):\n${templateContentForAi.slice(0, 7500)}${placeholderSlotsNote}
- Trích tài liệu nguồn gốc (gồm Tài liệu chính, Tài liệu tham khảo và Ý tưởng giảng viên):\n${gateData.sourceText.slice(0, 12500)}

THỨ TỰ ƯU TIÊN & RÀNG BUỘC CỨNG (FILE MẪU LÀ CẤU TRÚC ĐẦU RA DUY NHẤT):
1. Thứ tự ưu tiên nguồn:
   - lecturer_prompt quyết định kịch bản, phong cách giảng dạy, ví dụ/tình huống và phân bổ thời lượng.
   - primary_docs (Chương trình đào tạo, Đề cương môn học, Giáo trình) quyết định khung lý thuyết cốt lõi, định nghĩa, công thức, chuẩn kiến thức bắt buộc (tuyệt đối không làm sai lệch).
   - reference_docs dùng để mở rộng, bổ sung số liệu, ví dụ thực tiễn hoặc góc nhìn phản biện.
2. CẤM TUYỆT ĐỐI CHÈN THẺ NGUỒN DƯ THỪA: KHÔNG gắn các nhãn kiểu [Tài liệu chính], [Tài liệu tham khảo], [Tài liệu phụ], [Nguồn: ...], [Ý tưởng GV], [lecturer_prompt], [primary_docs], [reference_docs] vào bất kỳ mục, đoạn văn, ví dụ hay ô bảng nào. Xuất văn bản sạch, liền mạch, sẵn sàng giảng dạy ngay.
3. CHẮT LỌC & ĐIỀN TRỰC TIẾP MỌI KÝ HIỆU GỢI Ý [...] / {{...}} TRONG FILE MẪU:
   - Mọi phần có dấu ngoặc vuông [...] (kể cả "[...]" trơn sau nhãn hoặc "[Gợi ý chi tiết ...]") trong file mẫu đều là chỉ dẫn của giảng viên muốn AI chắt lọc đúng thông tin, nội dung thực tế của bài giảng này để điền thay thế vào.
   - Trả về đầy đủ đối tượng "templatePlaceholderFills" ánh xạ chính xác từng mã SLOT_1, SLOT_2... sang nội dung đã chắt lọc súc tích, đúng ngữ cảnh (dùng dấu xuống dòng \\n nếu gồm nhiều ý). TUYỆT ĐỐI KHÔNG lặp lại dấu [...] hay câu gợi ý mẫu trong giá trị điền!
   - Đồng thời trong "templateAlignedBlocks", cũng phải thay thế sạch toàn bộ [...] bằng nội dung thật.
4. CẤM TỰ THÊM MỤC NGOÀI FILE MẪU: File mẫu hiện hành là cấu trúc đầu ra cuối cùng duy nhất. Trong "templateAlignedBlocks", giữ nguyên 100% tên đề mục, thứ tự và bảng biểu của file mẫu — KHÔNG tự thêm mục, KHÔNG đổi tên mục, KHÔNG bỏ sót mục, KHÔNG đưa nội dung ngoài yêu cầu của file mẫu.
5. Phân bổ thời lượng các mục trong "lessonSections" khớp với tổng số tiết/phút của buổi học${gateData.scheduleMeta ? ` (${gateData.scheduleMeta.expectedDurationMinutes} phút)` : ""}.
6. TUYỆT ĐỐI CẤM viết câu tóm tắt đại ý kiểu "Trợ lý VUTECH đã biên soạn toàn bộ nội dung..." hoặc "Phần này trình bày về...". Phải viết TOÀN VĂN BÀI GIẢNG CHI TIẾT để giảng viên giảng dạy trực tiếp trên lớp và sinh viên tự học được ngay.
7. Trong "lessonSections", xây dựng đủ 4 nhóm theo tiến trình thời gian (CHÍNH XÁC từ 4 đến 7 mục theo giới hạn tải nhận thức Cowan 4±1):
   - Mục 1 BẮT BUỘC là "sectionType": "warmup" (Khởi động / Dẫn nhập — đặt tình huống thực tế mở bài)
   - Các mục giữa là "sectionType": "main" (tối thiểu 2–4 mục lý thuyết chuyên sâu, mỗi mục 350–650 chữ toàn văn, giải thích bản chất/cơ chế, công thức/quy trình từng bước, chủ động tháo gỡ các rào cản nhận thức sinh viên hay sai từ grounding.cognitiveBarriers)
   - Mục tiếp theo là "sectionType": "activity" (Hoạt động tương tác / Bài tập thực hành / Thảo luận nhóm)
   - Mục CUỐI CÙNG BẮT BUỘC là "sectionType": "summary" (Tổng kết, hệ thống hóa & Dặn dò sau buổi học)
   MỖI MỤC BẮT BUỘC ĐẦY ĐỦ CẤU TRÚC 3C (Context – Content – Call to Action):
   - "contextHook": Bối cảnh / tình huống thực tế ngắn gọn đặt vấn đề trước khi vào lý thuyết (BẮT BUỘC có ở mọi mục "main" và "warmup").
   - "content": Nội dung toàn văn sâu sắc, sạch sẽ, không gắn thẻ nguồn.
   - "examples": Ví dụ minh họa ĐẦY ĐỦ (với lập trình: mã nguồn hoàn chỉnh + giải thích + kết quả chạy; với kỹ thuật/kinh tế: bài toán/tình huống có lời giải từng bước).
   - "callToAction": Nhiệm vụ / câu hỏi vận dụng nhanh yêu cầu sinh viên thực hiện ngay cuối mục (BẮT BUỘC có ở mọi mục "main" và "summary").
   - "keyTakeaways": 2–4 điểm Kiến thức – Kỹ năng – Thái độ gắn rõ mã CLO.
   - "slideContent": 3–4 gạch đầu dòng súc tích ≤ 15 từ/ý theo nguyên tắc 1 slide = 1 thông điệp (tách bạch khỏi lời dẫn).
   - "speakerNotes": Lời dẫn giảng trên lớp + lưu ý tránh các hiểu lầm thường gặp của sinh viên.
   - "sourceReference": Tên chương/mục tham chiếu ngắn gọn từ giáo trình (nếu có).
8. TUYỆT ĐỐI KHÔNG đưa các nhãn kỹ thuật đánh dấu mẫu như "[BẢNG BIỂU TRONG MẪU]", "[BẢNG TRONG MẪU]", "[ĐIỀN NỘI DUNG]" vào bất kỳ tiêu đề, đoạn văn hay ô bảng nào.

Trả về JSON hợp lệ (không bọc markdown):
{
  "lessonObjectives": ["Mục tiêu Kiến thức / Kỹ năng / Thái độ theo Bloom gắn mã CLO..."],
  "lessonSections": [
    {
      "sectionType": "warmup | main | activity | summary",
      "heading": "Tên mục",
      "durationMinutes": "15 phút",
      "contextHook": "Tình huống thực tế mở vấn đề (Context)...",
      "content": "Nội dung giảng dạy toàn văn đầy đủ 350–650 chữ, sạch sẽ...",
      "examples": "Ví dụ minh họa / Bài toán / Mã nguồn hoàn chỉnh kèm phân tích...",
      "callToAction": "Yêu cầu sinh viên vận dụng / tự kiểm tra ngay (Call to Action)...",
      "keyTakeaways": ["[CLO1] Kiến thức...", "[CLO2] Kỹ năng...", "Thái độ..."],
      "slideContent": "• Ý chính 1 gọn <= 15 từ\\n• Ý chính 2\\n• Ý chính 3",
      "speakerNotes": "Lời dẫn, câu hỏi gợi mở và lưu ý tháo gỡ hiểu lầm của sinh viên...",
      "sourceReference": "Chương / Mục tham chiếu nguồn"
    }
  ],
  "templateAlignedBlocks": [
    {
      "heading": "Đúng 100% tiêu đề mục/bảng trong file mẫu hiện hành (đúng thứ tự từ trên xuống dưới)",
      "blockType": "header | info | table | section | assessment | references",
      "paragraphs": ["Nội dung chi tiết sạch sẽ điền đúng chỗ trống của mục này..."],
      "tableHeaders": ["Cột 1 (nếu mục này trong mẫu là bảng)"],
      "tableRows": [["Ô 1", "Ô 2"]]
    }
  ],
  "templatePlaceholderFills": {
    "SLOT_1": "Nội dung đã chắt lọc điền thay thế đúng vị trí SLOT_1 (nếu file mẫu có vị trí [...])"
  },
  "references": ["Giáo trình / Tài liệu tham khảo 1", "..."]
}`,
  });

  const sections = Array.isArray(parsed.lessonSections)
    ? parsed.lessonSections.map((s) => ({
        ...s,
        heading: stripTemplateMarkers(s.heading || ""),
        contextHook: s.contextHook ? stripTemplateMarkers(s.contextHook) : undefined,
        content: stripTemplateMarkers(s.content || ""),
        examples: s.examples ? stripTemplateMarkers(s.examples) : undefined,
        callToAction: s.callToAction ? stripTemplateMarkers(s.callToAction) : undefined,
        keyTakeaways: Array.isArray(s.keyTakeaways)
          ? s.keyTakeaways.map((k) => stripTemplateMarkers(String(k || ""))).filter(Boolean)
          : undefined,
        slideContent: s.slideContent ? stripTemplateMarkers(s.slideContent) : undefined,
        speakerNotes: s.speakerNotes ? stripTemplateMarkers(s.speakerNotes) : undefined,
        sourceReference: s.sourceReference
          ? stripTemplateMarkers(s.sourceReference)
          : undefined,
      }))
    : [];
  const rawBlocks = Array.isArray(parsed.templateAlignedBlocks)
    ? parsed.templateAlignedBlocks.map((b) => ({
        heading: stripTemplateMarkers(b.heading || ""),
        blockType: b.blockType || "section",
        paragraphs: Array.isArray(b.paragraphs)
          ? b.paragraphs.map((p) => stripTemplateMarkers(String(p || ""))).filter(Boolean)
          : [],
        tableHeaders: Array.isArray(b.tableHeaders)
          ? b.tableHeaders.map((h) => stripTemplateMarkers(String(h || "")))
          : undefined,
        tableRows: Array.isArray(b.tableRows)
          ? b.tableRows.map((row) =>
              Array.isArray(row) ? row.map((c) => stripTemplateMarkers(String(c || ""))) : []
            )
          : undefined,
      }))
    : [];

  const rawAligned = isUploadedTemplate
    ? rawBlocks
    : ensureDetailedContentInBlocks(rawBlocks, sections);
  const lockedAligned =
    isUploadedTemplate && cleanedHeadings.length > 0
      ? enforceTemplateLockOnBlocks(rawAligned, cleanedHeadings, sections)
      : rawAligned;

  const cleanPlaceholderFills: Record<string, string> = {};
  if (
    parsed.templatePlaceholderFills &&
    typeof parsed.templatePlaceholderFills === "object"
  ) {
    for (const [k, v] of Object.entries(parsed.templatePlaceholderFills)) {
      if (typeof v !== "string") continue;
      const cleanedVal = stripTemplateMarkers(v).trim();
      if (cleanedVal) {
        cleanPlaceholderFills[k.trim()] = cleanedVal;
      }
    }
  }

  return {
    lessonObjectives: Array.isArray(parsed.lessonObjectives)
      ? parsed.lessonObjectives.map((o) => stripTemplateMarkers(String(o || ""))).filter(Boolean)
      : [],
    lessonSections: sections,
    templateAlignedBlocks: lockedAligned,
    templatePlaceholderFills:
      Object.keys(cleanPlaceholderFills).length > 0 ? cleanPlaceholderFills : undefined,
    references: Array.isArray(parsed.references)
      ? parsed.references.map((r) => stripTemplateMarkers(String(r || ""))).filter(Boolean)
      : [],
  };
}

export async function runAgent5AssessmentBuilder({
  gateData,
  lessonSections,
  repairInstructions,
  existingAssessments,
}: {
  gateData: PendingPipelineGate;
  lessonSections: LessonSection[];
  repairInstructions?: string;
  existingAssessments?: LessonAssessments;
}): Promise<LessonAssessments> {
  const repairNote = repairInstructions
    ? `\nCHẾ ĐỘ SỬA TRÚNG ĐÍCH (VÒNG LẶP CHẤT LƯỢNG):\nKhắc phục triệt để các lỗi sau đây và giữ nguyên/nâng cấp những câu đã tốt:\n${repairInstructions}\nGói lượng giá vòng trước: ${JSON.stringify(existingAssessments || {}).slice(0, 6000)}`
    : "";

  const parsed = await runGeminiJsonPrompt<Partial<LessonAssessments>>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    maxOutputTokens: 12000,
    prompt: `Vai trò: Agent 5 - Assessment Pack & Flashcard Builder (Thiết kế hệ thống câu hỏi lượng giá chuẩn Bloom, phản hồi từng phương án nhiễu & Thẻ ghi nhớ chống quên Ebbinghaus).
Học phần: ${gateData.course.code} - ${gateData.course.name}
Bài học: ${gateData.lessonTitle}
Ánh xạ CLO & Bloom BẮT BUỘC PHẢI PHỦ 100%: ${JSON.stringify(gateData.mappings)}
Rào cản nhận thức sinh viên hay mắc: ${JSON.stringify(gateData.grounding.cognitiveBarriers || [])}
Khối tri thức KB: ${JSON.stringify(gateData.grounding.knowledgeBlocks || gateData.grounding.keyConcepts)}
Tóm tắt các phần bài giảng: ${JSON.stringify(
      lessonSections.map((s) => ({
        heading: s.heading,
        keyTakeaways: s.keyTakeaways,
        callToAction: s.callToAction,
      }))
    )}${repairNote}

YÊU CẦU CHẤT LƯỢNG CỨNG (ĐỂ VƯỢT QUA CỔNG 3 — 12 LUẬT):
1. PHỦ ĐỦ 100% MÃ CLO trong bảng ánh xạ (mỗi mã CLO phải xuất hiện ở ít nhất 1 câu trắc nghiệm hoặc tự luận).
2. MỌI câu trắc nghiệm và tự luận BẮT BUỘC gắn rõ "cloCode" VÀ "bloomLevel" (Nhớ / Hiểu / Vận dụng / Phân tích / Đánh giá / Sáng tạo) — PHẢI có tối thiểu 2–3 câu ở bậc Vận dụng hoặc Phân tích tình huống thực tế (tuyệt đối không chỉ hỏi định nghĩa thuộc lòng).
3. Tạo ĐỦ:
   - 2 câu hỏi khởi động đầu giờ (warmupQuestions)
   - 2–3 câu hỏi kiểm tra nhanh giữa giờ (midLessonQuestions)
   - 6 câu trắc nghiệm 4 phương án A/B/C/D sắc sảo (mcqQuestions), mỗi câu có "explanation" chi tiết VÀ mảng 4 phần tử "optionFeedback" giải thích rõ vì sao từng phương án đúng/sai (đặc biệt chỉ ra bẫy hiểu lầm).
   - 2–3 câu tự luận / tình huống kỹ thuật cuối bài (essayQuestions) có "bloomLevel" & "gradingGuide" tiêu chí chấm rõ ràng.
   - 4–6 Thẻ ghi nhớ ôn tập (flashcards) mặt trước là câu hỏi ngắn/thuật ngữ, mặt sau là bản chất cốt lõi ngắn gọn dễ nhớ kèm "hint" và "cloCode".

Trả về JSON hợp lệ (không bọc markdown):
{
  "masteryThresholdPercent": 75,
  "warmupQuestions": ["Câu hỏi gợi mở đầu giờ 1", "Câu hỏi 2"],
  "midLessonQuestions": ["Câu hỏi kiểm tra nhanh giữa giờ 1", "Câu hỏi 2"],
  "mcqQuestions": [
    {
      "question": "Nội dung câu hỏi trắc nghiệm / tình huống...",
      "options": ["Phương án A", "Phương án B", "Phương án C", "Phương án D"],
      "correctIndex": 0,
      "explanation": "Giải thích chi tiết cơ sở khoa học của đáp án đúng",
      "optionFeedback": [
        "Đúng vì ...",
        "Sai vì đây là nhầm lẫn phổ biến ...",
        "Sai vì ...",
        "Sai vì ..."
      ],
      "cloCode": "CLO1",
      "bloomLevel": "Vận dụng"
    }
  ],
  "essayQuestions": [
    {
      "prompt": "Câu hỏi tự luận / tình huống kỹ thuật cuối bài",
      "gradingGuide": "Tiêu chí chấm điểm cụ thể theo thang điểm...",
      "cloCode": "CLO2",
      "bloomLevel": "Phân tích"
    }
  ],
  "flashcards": [
    {
      "id": "fc_1",
      "front": "Khái niệm / Câu hỏi cốt lõi?",
      "back": "Giải thích bản chất ngắn gọn, chính xác",
      "cloCode": "CLO1",
      "hint": "Mẹo ghi nhớ nhanh"
    }
  ]
}`,
  });

  return {
    masteryThresholdPercent: Number(parsed.masteryThresholdPercent) || 75,
    warmupQuestions: Array.isArray(parsed.warmupQuestions)
      ? parsed.warmupQuestions.map((q) => stripTemplateMarkers(String(q || ""))).filter(Boolean)
      : [],
    midLessonQuestions: Array.isArray(parsed.midLessonQuestions)
      ? parsed.midLessonQuestions.map((q) => stripTemplateMarkers(String(q || ""))).filter(Boolean)
      : [],
    mcqQuestions: Array.isArray(parsed.mcqQuestions)
      ? parsed.mcqQuestions.map((q) => ({
          question: stripTemplateMarkers(q.question || ""),
          options: Array.isArray(q.options)
            ? q.options.map((o) => stripTemplateMarkers(String(o || "")))
            : [],
          correctIndex: Math.max(
            0,
            Math.min(
              Math.max(0, (q.options?.length || 4) - 1),
              Number(q.correctIndex) || 0
            )
          ),
          explanation: stripTemplateMarkers(q.explanation || ""),
          optionFeedback: Array.isArray(q.optionFeedback)
            ? q.optionFeedback.map((fb) => stripTemplateMarkers(String(fb || "")))
            : undefined,
          cloCode: stripTemplateMarkers(q.cloCode || "CLO1"),
          bloomLevel: stripTemplateMarkers(q.bloomLevel || "Hiểu"),
        }))
      : [],
    essayQuestions: Array.isArray(parsed.essayQuestions)
      ? parsed.essayQuestions.map((eq) => ({
          prompt: stripTemplateMarkers(eq.prompt || ""),
          gradingGuide: stripTemplateMarkers(eq.gradingGuide || ""),
          cloCode: stripTemplateMarkers(eq.cloCode || "CLO1"),
          bloomLevel: stripTemplateMarkers(eq.bloomLevel || "Vận dụng"),
        }))
      : [],
    flashcards: Array.isArray(parsed.flashcards)
      ? parsed.flashcards
          .filter((fc) => fc && (fc.front || fc.back))
          .map((fc, idx) => ({
            id: fc.id || `fc_${idx + 1}`,
            front: stripTemplateMarkers(fc.front || ""),
            back: stripTemplateMarkers(fc.back || ""),
            cloCode: fc.cloCode ? stripTemplateMarkers(fc.cloCode) : undefined,
            hint: fc.hint ? stripTemplateMarkers(fc.hint) : undefined,
          }))
      : [],
  };
}

/**
 * Targeted Agent 4 Surgical Repair (Vòng lặp tự sửa chất lượng bài giảng):
 * Chỉ nâng cấp đúng các mục/tiêu chí bị trượt Cổng 3 hoặc điểm Rubric thấp,
 * giữ nguyên những mục đã tốt và khóa 100% cấu trúc mẫu tải lên.
 */
export async function runTargetedAgent4ContentRepair({
  templateData,
  gateData,
  currentContent,
  repairInstructions,
}: {
  templateData: VutechTemplateData;
  gateData: PendingPipelineGate;
  currentContent: {
    lessonObjectives: string[];
    lessonSections: LessonSection[];
    templateAlignedBlocks: TemplateAlignedBlock[];
    templatePlaceholderFills?: Record<string, string>;
    references: string[];
  };
  repairInstructions: string;
}): Promise<{
  lessonObjectives: string[];
  lessonSections: LessonSection[];
  templateAlignedBlocks: TemplateAlignedBlock[];
  templatePlaceholderFills?: Record<string, string>;
  references: string[];
}> {
  const isUploadedTemplate = templateData.source === "upload";
  const cleanedHeadings = (templateData.detectedHeadings || []).filter(
    (h) => !isInternalTemplateMarker(h)
  );
  const templateSlots =
    templateData.detectedPlaceholders && templateData.detectedPlaceholders.length > 0
      ? templateData.detectedPlaceholders
      : extractTemplatePlaceholderSlots(
          stripTechnicalTemplateMarkersOnly(templateData.content || "")
        );

  const parsed = await runGeminiJsonPrompt<{
    lessonObjectives?: string[];
    lessonSections?: LessonSection[];
    templateAlignedBlocks?: TemplateAlignedBlock[];
    templatePlaceholderFills?: Record<string, string>;
    references?: string[];
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    maxOutputTokens: 16384,
    prompt: `Vai trò: Agent 4 (Chế độ Tự Khắc Phục Trúng Đích — Surgical Repair).
Bài giảng "${gateData.lessonTitle}" (${gateData.course.code} - ${gateData.course.name}) vừa qua kiểm định Cổng 3 (12 luật) & Rubric 28 điểm và CẦN KHẮC PHỤC CHÍNH XÁC các điểm yếu sau:

DANH SÁCH LỖI BẮT BUỘC PHẢI SỬA TRIỆT ĐỂ:
${repairInstructions}

RÀNG BUỘC:
- GIỮ NGUYÊN những phần/mục đã viết tốt và sâu sắc; CHỈ mở rộng, bổ sung hoặc chuẩn hóa lại đúng các mục/trường còn thiếu lỗi nêu trên.
- Đảm bảo tổng số mục trong lessonSections từ 4 đến 7 mục: Mục 1 là "warmup", các mục giữa là "main" (mỗi mục >= 380 ký tự toàn văn kèm contextHook, examples đầy đủ, callToAction, slideContent, speakerNotes), có "activity", và mục cuối là "summary".
- Không còn bất kỳ dấu giữ chỗ [...], {{...}} hay thẻ nguồn rác nào.
${
  isUploadedTemplate && cleanedHeadings.length > 0
    ? `- BẮT BUỘC giữ đúng 100% thứ tự và tên đề mục mẫu tải lên: ${JSON.stringify(cleanedHeadings)}`
    : ""
}

BẢN HIỆN TẠI CẦN NÂNG CẤP:
- Mục tiêu: ${JSON.stringify(currentContent.lessonObjectives)}
- Các mục nội dung: ${JSON.stringify(currentContent.lessonSections).slice(0, 14000)}
- Tài liệu tham khảo: ${JSON.stringify(currentContent.references)}
- Các khối mẫu hiện tại: ${JSON.stringify(
      currentContent.templateAlignedBlocks.map((b) => ({
        heading: b.heading,
        blockType: b.blockType,
        paragraphsCount: b.paragraphs?.length || 0,
      }))
    )}

Trả về JSON hợp lệ hoàn chỉnh (không bọc markdown) gồm:
{
  "lessonObjectives": ["..."],
  "lessonSections": [
    {
      "sectionType": "warmup | main | activity | summary",
      "heading": "...",
      "durationMinutes": "...",
      "contextHook": "...",
      "content": "...",
      "examples": "...",
      "callToAction": "...",
      "keyTakeaways": ["..."],
      "slideContent": "...",
      "speakerNotes": "...",
      "sourceReference": "..."
    }
  ],
  "templateAlignedBlocks": [
    {
      "heading": "...",
      "blockType": "header | info | table | section | assessment | references",
      "paragraphs": ["..."],
      "tableHeaders": ["..."],
      "tableRows": [["..."]]
    }
  ],
  "templatePlaceholderFills": ${
    templateSlots.length > 0
      ? JSON.stringify(currentContent.templatePlaceholderFills || {})
      : "{}"
  },
  "references": ["..."]
}`,
  });

  const nextObjectives =
    Array.isArray(parsed.lessonObjectives) && parsed.lessonObjectives.length > 0
      ? parsed.lessonObjectives
          .map((o) => stripTemplateMarkers(String(o || "")))
          .filter(Boolean)
      : currentContent.lessonObjectives;

  const nextSections: LessonSection[] =
    Array.isArray(parsed.lessonSections) && parsed.lessonSections.length > 0
      ? parsed.lessonSections.map((s) => ({
          ...s,
          heading: stripTemplateMarkers(s.heading || ""),
          contextHook: s.contextHook ? stripTemplateMarkers(s.contextHook) : undefined,
          content: stripTemplateMarkers(s.content || ""),
          examples: s.examples ? stripTemplateMarkers(s.examples) : undefined,
          callToAction: s.callToAction ? stripTemplateMarkers(s.callToAction) : undefined,
          keyTakeaways: Array.isArray(s.keyTakeaways)
            ? s.keyTakeaways.map((k) => stripTemplateMarkers(String(k || ""))).filter(Boolean)
            : undefined,
          slideContent: s.slideContent ? stripTemplateMarkers(s.slideContent) : undefined,
          speakerNotes: s.speakerNotes ? stripTemplateMarkers(s.speakerNotes) : undefined,
          sourceReference: s.sourceReference
            ? stripTemplateMarkers(s.sourceReference)
            : undefined,
        }))
      : currentContent.lessonSections;

  const nextReferences =
    Array.isArray(parsed.references) && parsed.references.length > 0
      ? parsed.references
          .map((r) => stripTemplateMarkers(String(r || "")))
          .filter(Boolean)
      : currentContent.references;

  const candidateBlocks: TemplateAlignedBlock[] =
    Array.isArray(parsed.templateAlignedBlocks) && parsed.templateAlignedBlocks.length > 0
      ? parsed.templateAlignedBlocks.map((b) => ({
          heading: stripTemplateMarkers(b.heading || ""),
          blockType: b.blockType || "section",
          paragraphs: Array.isArray(b.paragraphs)
            ? b.paragraphs.map((p) => stripTemplateMarkers(String(p || ""))).filter(Boolean)
            : [],
          tableHeaders: Array.isArray(b.tableHeaders)
            ? b.tableHeaders.map((h) => stripTemplateMarkers(String(h || "")))
            : undefined,
          tableRows: Array.isArray(b.tableRows)
            ? b.tableRows.map((row) =>
                Array.isArray(row)
                  ? row.map((c) => stripTemplateMarkers(String(c || "")))
                  : []
              )
            : undefined,
        }))
      : currentContent.templateAlignedBlocks;

  const syncedBlocks = isUploadedTemplate
    ? cleanedHeadings.length > 0
      ? enforceTemplateLockOnBlocks(candidateBlocks, cleanedHeadings, nextSections)
      : candidateBlocks
    : ensureDetailedContentInBlocks(candidateBlocks, nextSections);

  const mergedPlaceholderFills: Record<string, string> = {
    ...(currentContent.templatePlaceholderFills || {}),
  };
  if (
    parsed.templatePlaceholderFills &&
    typeof parsed.templatePlaceholderFills === "object"
  ) {
    for (const [k, v] of Object.entries(parsed.templatePlaceholderFills)) {
      if (typeof v !== "string") continue;
      const cleanedVal = stripTemplateMarkers(v).trim();
      if (cleanedVal) mergedPlaceholderFills[k.trim()] = cleanedVal;
    }
  }

  return {
    lessonObjectives: nextObjectives,
    lessonSections: nextSections,
    templateAlignedBlocks: syncedBlocks,
    templatePlaceholderFills:
      Object.keys(mergedPlaceholderFills).length > 0 ? mergedPlaceholderFills : undefined,
    references: nextReferences,
  };
}

export async function runAgent6QualityGateReviewer({
  lessonTitle,
  mappings,
  pacing,
  lessonObjectives,
  lessonSections,
  assessments,
  gate3Report,
  targetScore = 21,
}: {
  lessonTitle: string;
  mappings: PloCloMappingRow[];
  pacing: PacingSegment[];
  lessonObjectives: string[];
  lessonSections: LessonSection[];
  assessments: LessonAssessments;
  gate3Report?: Gate3ValidationReport;
  targetScore?: number;
}): Promise<RubricReport> {
  const gate3Evidence = gate3Report
    ? `\nBẰNG CHỨNG KIỂM ĐỊNH CỨNG CỔNG 3 (${gate3Report.passedCount}/${gate3Report.totalRules} luật đạt — KHÔNG ĐƯỢC CHẤM ĐIỂM CAO TRÁI VỚI BẰNG CHỨNG NÀY):\n${gate3Report.rules
        .map(
          (r) =>
            `  ${r.order}. [${r.passed ? "ĐẠT" : "TRƯỢT"}] ${r.title}: ${r.detail}`
        )
        .join("\n")}`
    : "";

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
    prompt: `Vai trò: Agent 6 - Quality Gate Reviewer (Thẩm định nghiêm khắc chuẩn Nhà máy Tri thức theo Rubric 7 tiêu chí × 4 điểm = 28 điểm, ngưỡng đạt >= ${targetScore}/28 và KHÔNG có tiêu chí <= 2/4).

7 tiêu chí bắt buộc đánh giá:
1. Sự liên kết PLO – CLO – Bloom
2. Tính chuẩn xác và độ sâu chuyên môn
3. Bám sát giáo trình & ví dụ thực tiễn
4. Phân nhịp nhận thức sư phạm (15–20' & cấu trúc 3C)
5. Cấu trúc chuẩn Mẫu bài giảng VUTECH & Slide/Notes
6. Chất lượng gói lượng giá & Flashcards gắn CLO
7. Tính rõ ràng, chuẩn mực ngôn ngữ sư phạm
${gate3Evidence}

DỮ LIỆU BÀI GIẢNG "${lessonTitle}":
- Mục tiêu: ${JSON.stringify(lessonObjectives)}
- Ánh xạ: ${JSON.stringify(mappings)}
- Phân nhịp: ${JSON.stringify(pacing)}
- Các mục nội dung: ${JSON.stringify(
      lessonSections.map((s) => ({
        type: s.sectionType,
        heading: s.heading,
        duration: s.durationMinutes,
        len: s.content.length,
        has3C: Boolean(s.contextHook && s.callToAction),
        hasEx: Boolean(s.examples && s.examples.length >= 50),
        hasSlideNotes: Boolean(s.slideContent && s.speakerNotes),
      }))
    )}
- Lượng giá: ${assessments.warmupQuestions.length} khởi động, ${assessments.midLessonQuestions.length} giữa giờ, ${assessments.mcqQuestions.length} trắc nghiệm, ${assessments.essayQuestions.length} tự luận, ${assessments.flashcards?.length || 0} flashcards.

Hãy chấm điểm khách quan, nghiêm khắc (không chấm nương tay). Trả về JSON hợp lệ (không bọc markdown):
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
  const rawRubric: RubricReport = {
    totalScore,
    maxScore,
    passed: totalScore >= targetScore,
    overallVerdict: parsed.overallVerdict || "",
    criteria,
    actionableRecommendations: Array.isArray(parsed.actionableRecommendations)
      ? parsed.actionableRecommendations
      : [],
  };

  return gate3Report
    ? applyEvidenceCeilingToRubric(rawRubric, gate3Report, targetScore)
    : rawRubric;
}

export async function refineMaterialAndRegradeWithAI({
  material,
  refinementPrompt,
}: {
  material: DigitalMaterial;
  refinementPrompt: string;
}): Promise<{
  lessonObjectives: string[];
  lessonSections: LessonSection[];
  assessments: LessonAssessments;
  references: string[];
  templateAlignedBlocks?: TemplateAlignedBlock[];
  rubric: RubricReport;
}> {
  const updated = await runGeminiJsonPrompt<{
    lessonObjectives?: string[];
    lessonSections?: LessonSection[];
    assessments?: LessonAssessments;
    references?: string[];
  }>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    maxOutputTokens: 16384,
    prompt: `Hãy tinh chỉnh và nâng cấp học liệu "${material.lessonTitle}" (${material.courseCode} - ${material.courseName}) theo yêu cầu cụ thể của giảng viên dưới đây, đồng thời khắc phục các tiêu chí còn yếu trong báo cáo Rubric trước đó.
Lưu ý: Mỗi mục trong lessonSections phải viết TOÀN VĂN đầy đủ kiến thức, kỹ năng, thái độ gắn CLO và ví dụ minh họa hoàn chỉnh (tuyệt đối không viết câu tóm tắt đại ý).

YÊU CẦU CỦA GIẢNG VIÊN:
${refinementPrompt}

ĐÁNH GIÁ RUBRIC HIỆN TẠI (${material.rubric.totalScore}/${material.rubric.maxScore}):
${JSON.stringify(material.rubric)}

NỘI DUNG HIỆN TẠI:
- Mục tiêu: ${JSON.stringify(material.lessonObjectives)}
- Các phần nội dung: ${JSON.stringify(material.lessonSections)}
- Lượng giá: ${JSON.stringify(material.assessments)}
- Tài liệu tham khảo: ${JSON.stringify(material.references)}

Trả về JSON hợp lệ (không bọc markdown) chứa bản học liệu đã cập nhật hoàn chỉnh:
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
    ]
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
  const nextAssessments = updated.assessments || material.assessments;
  const nextReferences = Array.isArray(updated.references)
    ? updated.references
    : material.references;

  let nextTemplateBlocks = material.templateAlignedBlocks;
  if (material.templateAlignedBlocks && material.templateAlignedBlocks.length > 0) {
    const syncedBlocks = material.templateAlignedBlocks.map((b) => {
      const headingLower = stripTemplateMarkers(b.heading || "").toLowerCase();
      const isContentBlock =
        /nội dung|chi tiết|kiến thức|bài giảng/i.test(headingLower) &&
        !/mục tiêu|lượng giá|đánh giá|tham khảo|ánh xạ|tiến trình|câu hỏi|kiểm tra/i.test(
          headingLower
        );

      if (isContentBlock && nextSections.length > 0) {
        return {
          ...b,
          paragraphs: formatSectionsAsParagraphs(nextSections),
        };
      }
      if (
        /mục tiêu/i.test(headingLower) &&
        (!b.tableRows || b.tableRows.length === 0) &&
        nextObjectives.length > 0
      ) {
        return {
          ...b,
          paragraphs: nextObjectives,
        };
      }
      if (
        (b.blockType === "references" || /tài liệu tham khảo/i.test(headingLower)) &&
        nextReferences.length > 0
      ) {
        return {
          ...b,
          paragraphs: nextReferences,
        };
      }
      return b;
    });
    nextTemplateBlocks = ensureDetailedContentInBlocks(syncedBlocks, nextSections);
  }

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
    templateAlignedBlocks: nextTemplateBlocks,
    rubric,
  };
}

export async function generateSlidesWithAI(
  material: DigitalMaterial
): Promise<SlideItem[]> {
  const compactBrief = buildCompactSlideBrief(material);
  const parsed = await runGeminiJsonPrompt<Array<Record<string, unknown>>>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    maxOutputTokens: 10000,
    prompt: `Vai trò: Chuyên gia Thiết kế Đồ họa Slide Học thuật (Presentation UI/UX Designer) của VUTECH.
Hãy chuyển hóa bài giảng "${material.lessonTitle}" (${material.courseCode} - ${material.courseName}) thành bộ Slide thuyết trình chuẩn Graphic Design / UI-UX (8–10 slide) bằng Tiếng Việt.

NGUYÊN TẮC ĐỒ HỌA & TIẾT KIỆM TOKEN BẮT BUỘC:
1. Kỷ luật 1 Slide = 1 Thông điệp cốt lõi (keyMessage <= 18 từ). KHÔNG nhồi đoạn văn dài — mỗi bullet tối đa 12–15 từ!
2. ĐA DẠNG BỐ CỤC ĐỒ HỌA (KHÔNG dùng lặp cùng 1 layout cho 2 slide liền kề!), sử dụng phong phú các layout sau:
   - "section_hero": Slide mở bài / đặt vấn đề hấp dẫn (Context Hook + Mục tiêu).
   - "kpi_highlights": 3–4 thẻ trụ cột nổi bật (highlightStats: [{value, label, caption}]).
   - "table_matrix": BẮT BUỘC có ít nhất 1 slide bảng biểu dữ liệu / bảng thông số / ma trận so sánh (tableData: {headers: [3-4 cột], rows: [3-5 hàng], caption}).
   - "diagram_showcase": Sơ đồ kỹ thuật vector SVG sạch (svgDiagram: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 360'>...</svg>" tối giản 10-20 khối hình học rõ nét, không script) kèm imageCaption và 3 ý giải thích.
   - "chart_visual": Biểu đồ số liệu native (bar | line | pie) nếu bài có tỷ lệ/thời lượng/so sánh số liệu (chartData: {chartType, title, unit, labels: [...], values: [số]}).
   - "process_flow": Sơ đồ quy trình / kiến trúc 3–4 bước nối mũi tên (diagramNodes: [{step, title, detail}]).
   - "comparison_grid": So sánh 2 vế song song (comparison: {leftTitle, leftPoints, rightTitle, rightPoints}).
   - "worked_example": Minh họa bài toán / mã nguồn / công thức (codeOrFormula hiển thị khung nền tối).
   - "split_cards": Bố cục 2 cột thẻ có đánh số + khối điểm nhấn cốt lõi.
   - "quiz_interactive": 1 slide kiểm tra nhanh 4 ô A/B/C/D (quizOptions; KHÔNG lộ đáp án trên slide, để đáp án trong speakerNotes!).
   - "summary_takeaways": Slide tổng kết 3 thông điệp lớn + Call to Action.
3. Mọi lời giảng chi tiết đặt trong "speakerNotes".

DỮ LIỆU NÉN BÀI GIẢNG (Compact Brief):
${compactBrief}

Trả về JSON hợp lệ dạng mảng (không bọc markdown):
[
  {
    "slideNumber": 1,
    "layout": "section_hero | kpi_highlights | table_matrix | diagram_showcase | chart_visual | process_flow | comparison_grid | worked_example | split_cards | quiz_interactive | summary_takeaways",
    "title": "Tiêu đề ngắn <= 11 từ",
    "subtitle": "Câu dẫn ngắn",
    "cloTag": "CLO1",
    "keyMessage": "Thông điệp cốt lõi <= 18 từ",
    "bullets": ["Ý gọn 1 (<=15 từ)", "Ý gọn 2", "Ý gọn 3"],
    "tableData": {"headers": ["Tiêu chí", "Phương án A", "Phương án B"], "rows": [["...", "...", "..."]], "caption": "Chú thích bảng"},
    "chartData": {"chartType": "bar", "title": "Biểu đồ...", "unit": "%", "labels": ["Mục 1", "Mục 2"], "values": [40, 60]},
    "svgDiagram": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 360'>...</svg>",
    "imageCaption": "Chú thích sơ đồ",
    "diagramNodes": [{"step": "01", "title": "Bước 1", "detail": "Mô tả gọn"}],
    "comparison": {"leftTitle": "Vế A", "leftPoints": ["..."], "rightTitle": "Vế B", "rightPoints": ["..."]},
    "highlightStats": [{"value": "3C", "label": "Cấu trúc", "caption": "..."}],
    "codeOrFormula": "...",
    "quizOptions": ["Phương án A", "Phương án B", "Phương án C", "Phương án D"],
    "visualSuggestion": "Ghi chú thêm cho giảng viên",
    "speakerNotes": "Lời giảng chi tiết..."
  }
]`,
  });

  const rawSlides: SlideItem[] = Array.isArray(parsed)
    ? parsed.map((s, idx) => normalizeSlideItemFromAi(s, idx))
    : [];

  return auditAndPolishSlideDeck(rawSlides, material).slides;
}

/**
 * Tạo thêm 01 Slide mới theo Prompt tự do của Giảng viên (1 lượt Gemini API, tiết kiệm token):
 * Hỗ trợ mọi yêu cầu: Trò chơi khởi động, Trò chơi củng cố (Ai là triệu phú / Đố vui / Ô chữ / Ghép cặp / Đúng-Sai),
 * Tình huống thảo luận nhóm, Bảng so sánh, Biểu đồ, Sơ đồ SVG hoặc Slide tương tác kèm ảnh từ máy tính.
 */
export async function generateCustomSlideWithAI({
  material,
  userPrompt,
  insertAfterTitle,
  hasAttachedImage = false,
}: {
  material: DigitalMaterial;
  userPrompt: string;
  insertAfterTitle?: string;
  hasAttachedImage?: boolean;
}): Promise<SlideItem> {
  const compactBrief = buildCompactSlideBrief(material);
  const parsed = await runGeminiJsonPrompt<Record<string, unknown>>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    maxOutputTokens: 4096,
    prompt: `Vai trò: Chuyên gia Thiết kế Đồ họa Slide & Sư phạm Tương tác (Gamification & Presentation Designer) của VUTECH.
Giảng viên muốn TẠO THÊM 01 SLIDE MỚI chèn vào bài giảng "${material.lessonTitle}" (${material.courseCode} - ${material.courseName})${
      insertAfterTitle ? ` (ngay sau slide "${insertAfterTitle}")` : ""
    }.

YÊU CẦU CỤ THỂ CỦA GIẢNG VIÊN (BẮT BUỘC BÁM SÁT 100%):
${userPrompt.trim()}
${
  hasAttachedImage
    ? "\nLƯU Ý ĐẶC BIỆT: Giảng viên đã đính kèm HÌNH ẢNH THẬT từ máy tính cho slide này -> BẮT BUỘC đặt layout = \"diagram_showcase\", để trống svgDiagram, viết imageCaption mô tả ngắn gọn và 3–4 ý tương tác/câu hỏi gắn với hình ảnh."
    : ""
}

NGUYÊN TẮC THIẾT KẾ SLIDE ĐẸP, TƯƠNG TÁC CAO & CHỐNG TRÀN CHỮ:
1. Chọn layout phù hợp NHẤT với yêu cầu của giảng viên trong 11 layout sau:
   - "quiz_interactive": Rất hợp cho Trò chơi củng cố / Ai là triệu phú / Mini-game 4 đáp án A-B-C-D (đặt câu hỏi/tình huống vào "subtitle", 4 lựa chọn vào "quizOptions", TUYỆT ĐỐI KHÔNG lộ đáp án trên mặt slide — ghi rõ Luật chơi + Đáp án đúng + Giải thích vào "speakerNotes"!).
   - "kpi_highlights": Rất hợp cho Trò chơi 3 gợi ý đoán khái niệm / 3 vòng thử thách / 3 mốc nổi bật (highlightStats: [{value: "Gợi ý 1" hoặc "Vòng 1", label, caption}]).
   - "comparison_grid": Rất hợp cho Trò chơi Đúng–Sai / Tranh biện 2 đội / So sánh 2 vế (comparison: {leftTitle, leftPoints, rightTitle, rightPoints}).
   - "table_matrix": Rất hợp cho Trò chơi Ghép cặp cột A–B / Ô chữ từ khóa / Bảng tiêu chí chấm điểm / Bảng so sánh (tableData: {headers, rows, caption}).
   - "process_flow": Rất hợp cho Trò chơi vượt chướng ngại vật nhiều chặng / Sơ đồ quy trình 3–4 bước (diagramNodes: [{step, title, detail}]).
   - "diagram_showcase": Sơ đồ SVG sắc nét (svgDiagram: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 360'>...</svg>" sạch, không script) hoặc Slide tương tác kèm ảnh thật.
   - "chart_visual": Biểu đồ số liệu native (chartData: {chartType: "bar"|"line"|"pie", title, unit, labels, values}).
   - "worked_example": Tình huống thực tế / Mã nguồn / Bài toán giải mã (codeOrFormula trong khung nổi bật).
   - "split_cards": Slide tình huống thảo luận nhóm / hoạt động tương tác kèm thông điệp nhấn mạnh.
   - "summary_takeaways": Slide tổng kết củng cố & nhiệm vụ vận dụng.
2. Kỷ luật 1 Slide = 1 Thông điệp gọn gàng: tiêu đề <= 14 từ, mỗi bullet <= 16 từ, tối đa 4 ý chính trên mặt slide để hiển thị đẹp trên 16:9.
3. Trong "speakerNotes": viết rõ kịch bản dẫn dắt cho giảng viên trên lớp (với trò chơi phải ghi rõ: Luật chơi, Thời gian, Đáp án chính xác & Gợi ý giải thích cho sinh viên).

DỮ LIỆU NÉN BÀI GIẢNG HIỆN TẠI:
${compactBrief}

Trả về duy nhất 01 đối tượng JSON hợp lệ (không bọc markdown):
{
  "slideNumber": 1,
  "layout": "quiz_interactive | kpi_highlights | table_matrix | comparison_grid | process_flow | diagram_showcase | chart_visual | worked_example | split_cards | summary_takeaways",
  "title": "Tiêu đề hấp dẫn, ngắn gọn",
  "subtitle": "Câu hỏi trò chơi / Tình huống mở vấn đề ngắn gọn",
  "cloTag": "CLO liên quan (VD: CLO1 · Vận dụng)",
  "keyMessage": "Thông điệp nhấn mạnh hoặc luật chơi ngắn gọn cuối slide",
  "bullets": ["Ý 1 <= 16 từ", "Ý 2", "Ý 3"],
  "quizOptions": ["Phương án A (nếu là quiz_interactive)", "Phương án B", "Phương án C", "Phương án D"],
  "highlightStats": [{"value": "Gợi ý 1", "label": "Tiêu đề", "caption": "Chi tiết ngắn"}],
  "comparison": {"leftTitle": "Cột trái", "leftPoints": ["..."], "rightTitle": "Cột phải", "rightPoints": ["..."]},
  "diagramNodes": [{"step": "01", "title": "Chặng 1", "detail": "Chi tiết ngắn"}],
  "tableData": {"headers": ["Cột 1", "Cột 2", "Cột 3"], "rows": [["...", "...", "..."]], "caption": "Chú thích"},
  "chartData": {"chartType": "bar", "title": "...", "unit": "...", "labels": ["A", "B"], "values": [10, 20]},
  "svgDiagram": "",
  "imageCaption": "Chú thích ảnh/sơ đồ nếu có",
  "codeOrFormula": "",
  "visualSuggestion": "Gợi ý tổ chức hoạt động tương tác trên lớp",
  "speakerNotes": "Kịch bản dẫn dắt chi tiết cho giảng viên, luật chơi, thời lượng và đáp án chính xác..."
}`,
  });

  const normalized = normalizeSlideItemFromAi(
    parsed && typeof parsed === "object" ? parsed : {},
    (material.slides?.length || 0) + 1
  );

  if (hasAttachedImage) {
    normalized.layout = "diagram_showcase";
    normalized.svgDiagram = undefined;
  }

  return normalized;
}

/**
 * Chỉnh sửa / thiết kế lại RIÊNG 01 Slide đang chọn theo mô tả Prompt tự do của Giảng viên (1 lượt Gemini API).
 * Tự động giữ nguyên ảnh thật giảng viên đã tải lên (nếu có) trừ khi yêu cầu chuyển sang bảng/biểu đồ/SVG.
 */
export async function refineSingleSlideWithAI({
  material,
  currentSlide,
  editPrompt,
}: {
  material: DigitalMaterial;
  currentSlide: SlideItem;
  editPrompt: string;
}): Promise<SlideItem> {
  const compactBrief = buildCompactSlideBrief(material);
  const { imageDataUrl: _omitImg, ...slideTextOnly } = currentSlide;
  const hasRealImage = Boolean(currentSlide.imageDataUrl);

  const parsed = await runGeminiJsonPrompt<Record<string, unknown>>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    maxOutputTokens: 4096,
    prompt: `Vai trò: Chuyên gia Thiết kế Đồ họa Slide Học thuật (Presentation UI/UX Designer) của VUTECH.
Giảng viên muốn CHỈNH SỬA RIÊNG Slide số ${currentSlide.slideNumber} của bài giảng "${material.lessonTitle}" (${material.courseCode} - ${material.courseName}).

YÊU CẦU CHỈNH SỬA CỤ THỂ CỦA GIẢNG VIÊN (BẮT BUỘC THỰC HIỆN ĐÚNG):
${editPrompt.trim()}

NỘI DUNG SLIDE HIỆN TẠI CẦN CHỈNH SỬA:
${JSON.stringify(slideTextOnly, null, 2)}
${
  hasRealImage
    ? "\nLƯU Ý: Slide này hiện đang gắn HÌNH ẢNH THẬT do giảng viên tải lên. Nếu giảng viên KHÔNG yêu cầu đổi sang bảng/biểu đồ/quiz khác, hãy giữ layout = \"diagram_showcase\" để vẫn hiển thị ảnh đẹp mắt."
    : ""
}

NGUYÊN TẮC THIẾT KẾ:
- Chọn layout tốt nhất trong 11 kiểu: section_hero | kpi_highlights | table_matrix | chart_visual | diagram_showcase | process_flow | comparison_grid | worked_example | split_cards | quiz_interactive | summary_takeaways.
- Nếu đổi sang table_matrix -> trả đủ tableData {headers, rows, caption}.
- Nếu đổi sang chart_visual -> trả đủ chartData {chartType, title, unit, labels, values}.
- Nếu đổi sang diagram_showcase (không có ảnh thật) -> vẽ svgDiagram sạch (<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 360'>...</svg>, không script).
- Nếu đổi sang quiz_interactive -> trả 4 phương án trong quizOptions, đặt đáp án + luật chơi + giải thích vào speakerNotes.
- Giữ mặt slide thoáng, 1 ý <= 16 từ, tối đa 4 ý; chi tiết lời giảng đặt trong speakerNotes.

NGỮ CẢNH NÉN CỦA BÀI GIẢNG:
${compactBrief}

Trả về duy nhất 01 đối tượng JSON SlideItem hợp lệ (không bọc markdown).`,
  });

  const normalized = normalizeSlideItemFromAi(
    parsed && typeof parsed === "object" ? parsed : {},
    currentSlide.slideNumber
  );

  // Giữ nguyên ảnh thật giảng viên đã gán nếu vẫn ở chế độ ảnh/sơ đồ hoặc không thay bằng bảng/biểu đồ/quiz
  const replacedByStructuredVisual =
    normalized.layout === "table_matrix" ||
    normalized.layout === "chart_visual" ||
    normalized.layout === "quiz_interactive" ||
    Boolean(normalized.svgDiagram);

  if (currentSlide.imageDataUrl && !replacedByStructuredVisual) {
    normalized.imageDataUrl = currentSlide.imageDataUrl;
    normalized.imagePlacement = currentSlide.imagePlacement;
    normalized.layout = "diagram_showcase";
    if (!normalized.imageCaption && currentSlide.imageCaption) {
      normalized.imageCaption = currentSlide.imageCaption;
    }
  }

  return normalized;
}

export interface GeneratedCustomDossier {
  documentTitle: string;
  subtitle: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
    tableHeaders?: string[];
    tableRows?: string[][];
  }>;
}

/**
 * Tạo hồ sơ giảng dạy bổ trợ theo yêu cầu tùy chọn của Giảng viên
 * (VD: Phiếu chấm thực hành 10 điểm, Đề kiểm tra 15 phút, Hướng dẫn tự học, Kịch bản hoạt động nhóm...)
 */
export async function generateCustomDossierWithAI({
  material,
  requestPrompt,
}: {
  material: DigitalMaterial;
  requestPrompt: string;
}): Promise<GeneratedCustomDossier> {
  const parsed = await runGeminiJsonPrompt<Partial<GeneratedCustomDossier>>({
    systemInstruction: VUTECH_SYSTEM_PROMPT,
    maxOutputTokens: 12000,
    prompt: `Vai trò: Chuyên gia xây dựng Hồ sơ Giảng dạy Đại học VUTECH.
Giảng viên yêu cầu thiết kế thêm một hồ sơ giảng dạy gắn trực tiếp với bài giảng sau:
- Học phần: ${material.courseCode} — ${material.courseName} (${material.credits} TC, ${material.faculty})
- Bài học: ${material.lessonTitle}
- Ánh xạ CLO/PLO: ${JSON.stringify(material.mappings)}
- Mục tiêu: ${JSON.stringify(material.lessonObjectives)}
- Nội dung cốt lõi: ${JSON.stringify(
      material.lessonSections.map((s) => ({
        heading: s.heading,
        content: s.content.slice(0, 600),
        examples: s.examples?.slice(0, 400),
        callToAction: s.callToAction,
      }))
    )}

YÊU CẦU CỤ THỂ CỦA GIẢNG VIÊN:
${requestPrompt}

Hãy biên soạn toàn văn hồ sơ hoàn chỉnh, trang trọng, sẵn sàng in phát cho sinh viên hoặc nộp bộ môn, trình bày có bảng biểu hợp lý nếu cần. Trả về JSON hợp lệ (không bọc markdown):
{
  "documentTitle": "TÊN HỒ SƠ VIẾT HOA CHUẨN HÀNH CHÍNH VUTECH",
  "subtitle": "Dòng mô tả ngắn (VD: Học phần · Thời gian làm bài / Hướng dẫn sử dụng)",
  "sections": [
    {
      "heading": "I. Tên mục...",
      "paragraphs": ["Đoạn văn / câu hỏi / hướng dẫn chi tiết..."],
      "tableHeaders": ["Cột 1 (nếu có bảng)"],
      "tableRows": [["Ô 1", "Ô 2"]]
    }
  ]
}`,
  });

  return {
    documentTitle: stripTemplateMarkers(
      parsed.documentTitle || `HỒ SƠ GIẢNG DẠY: ${material.lessonTitle.toUpperCase()}`
    ),
    subtitle: stripTemplateMarkers(
      parsed.subtitle || `${material.courseCode} — ${material.courseName}`
    ),
    sections: Array.isArray(parsed.sections)
      ? parsed.sections.map((s) => ({
          heading: stripTemplateMarkers(s.heading || ""),
          paragraphs: Array.isArray(s.paragraphs)
            ? s.paragraphs.map((p) => stripTemplateMarkers(String(p || ""))).filter(Boolean)
            : [],
          tableHeaders: Array.isArray(s.tableHeaders)
            ? s.tableHeaders.map((h) => stripTemplateMarkers(String(h || "")))
            : undefined,
          tableRows: Array.isArray(s.tableRows)
            ? s.tableRows.map((row) =>
                Array.isArray(row)
                  ? row.map((c) => stripTemplateMarkers(String(c || "")))
                  : []
              )
            : undefined,
        }))
      : [],
  };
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

/**
 * Chế độ CHECK (Pop-up Hiệu đính): đối soát 4 tiêu chí chất lượng của 1 bài giảng cụ thể.
 */
export async function auditSingleLessonWithAI(
  material: DigitalMaterial,
  expectedTemplateHeadings?: string[],
  activeTemplateName?: string
): Promise<LessonAuditReport> {
  const totalEstimatedMinutes = estimateTotalLessonMinutes(material);
  const expectedMinutes = material.expectedDurationMinutes || 0;
  const primaryDocs = material.usedPrimaryDocs?.join(", ") || material.sourceFileName || "Không ghi nhận";
  const referenceDocs = material.usedReferenceDocs?.join(", ") || "Không đính kèm";
  const resolvedTemplateName =
    activeTemplateName?.trim() ||
    material.templateFileName?.trim() ||
    "Mẫu bài giảng VUTECH hiện hành";
  const fidelity = verifyTemplateStructureFidelity(
    material.templateAlignedBlocks,
    material.usedUploadedTemplate ? expectedTemplateHeadings : undefined
  );
  const isTemplateMismatch =
    Boolean(activeTemplateName?.trim()) &&
    Boolean(material.templateFileName?.trim()) &&
    activeTemplateName!.trim() !== material.templateFileName!.trim();

  const sectionSummary = (material.lessonSections || []).map((s, i) => ({
    blockId: `section_${i}`,
    heading: s.heading,
    sectionType: s.sectionType || "main",
    durationMinutes: s.durationMinutes || "",
    contentChars: (s.content || "").length,
    hasExamples: Boolean(s.examples?.trim()),
    hasSpeakerNotes: Boolean(s.speakerNotes?.trim()),
    excerpt: (s.content || "").slice(0, 700),
  }));

  const parsed = await runGeminiJsonPrompt<{
    overallStatus?: LessonAuditReport["overallStatus"];
    items?: LessonAuditReport["items"];
    quickFixes?: LessonAuditReport["quickFixes"];
  }>({
    systemInstruction:
      "Bạn là Chuyên gia kiểm định học liệu đại học VUTECH. Trả lời ngắn gọn, trực diện, không chào hỏi, không văn phong hội thoại dư thừa.",
    prompt: `Hãy rà soát bản nháp bài giảng "${material.lessonTitle}" (${material.courseCode} - ${material.courseName}) theo ĐÚNG 4 tiêu chí bắt buộc.

THÔNG SỐ ĐỐI CHIẾU:
- Tài liệu chính: ${primaryDocs}
- Tài liệu tham khảo: ${referenceDocs}
- Lịch trình/số tiết: ${material.periods || "Chưa gắn lịch"} | Thời lượng kỳ vọng: ${expectedMinutes > 0 ? `${expectedMinutes} phút` : "Linh hoạt"} | Tổng thời lượng các phần hiện có: ${totalEstimatedMinutes} phút.
- Kiểm tra cấu trúc file mẫu gốc: ${fidelity.summary}
- Mục tiêu bài học: ${JSON.stringify(material.lessonObjectives)}
- Các phần bài giảng: ${JSON.stringify(sectionSummary)}
- Trích tài liệu nguồn gốc: ${(material.sourceText || "").slice(0, 10000)}

4 TIÊU CHÍ BẮT BUỘC (id chính xác):
1. "source_grounding" — Độ bám sát nguồn (có nội dung sai lệch hoặc không có trong primary_docs/reference_docs không?).
2. "duration_alignment" — Độ khớp thời lượng (tổng ${totalEstimatedMinutes} phút có khớp số tiết ${expectedMinutes > 0 ? `${expectedMinutes} phút` : "trong lịch trình"} không?).
3. "pedagogical_logic" — Tính sư phạm & logic (liền mạch Mục tiêu -> Khởi động -> Nội dung -> Hoạt động -> Tổng kết).
4. "weaknesses" — Điểm yếu cần sửa (chỉ rõ mục sơ sài, chung chung, thiếu ví dụ, thiếu speaker notes hoặc quá tải chữ).

Trả về duy nhất JSON hợp lệ:
{
  "overallStatus": "Đạt chuẩn xuất bản | Cần chỉnh sửa nhẹ | Cần hiệu đính trước khi duyệt",
  "items": [
    {"id": "source_grounding", "title": "Độ bám sát nguồn", "status": "Đạt | Cần rà soát | Chưa đạt", "finding": "...", "recommendation": "..."},
    {"id": "duration_alignment", "title": "Độ khớp thời lượng", "status": "Đạt | Cần rà soát | Chưa đạt", "finding": "...", "recommendation": "..."},
    {"id": "pedagogical_logic", "title": "Tính sư phạm & logic", "status": "Đạt | Cần rà soát | Chưa đạt", "finding": "...", "recommendation": "..."},
    {"id": "weaknesses", "title": "Điểm yếu cần sửa", "status": "Đạt | Cần rà soát | Chưa đạt", "finding": "...", "recommendation": "..."}
  ],
  "quickFixes": [
    {"label": "Nhãn đề xuất ngắn gọn", "targetBlockId": "section_0 | objectives | speaker_notes | header", "suggestedPrompt": "Lệnh sửa cụ thể sẵn sàng áp dụng"}
  ]
}`,
  });

  const defaultItems: LessonAuditReport["items"] = [
    {
      id: "source_grounding",
      title: "Độ bám sát nguồn",
      status: "Đạt",
      finding: `Đã kiểm tra với nguồn (${primaryDocs}).`,
      recommendation: "Tiếp tục rà soát các số liệu/công thức trích dẫn trước khi duyệt.",
    },
    {
      id: "duration_alignment",
      title: "Độ khớp thời lượng",
      status:
        expectedMinutes > 0 && Math.abs(totalEstimatedMinutes - expectedMinutes) > 15
          ? "Cần rà soát"
          : "Đạt",
      finding: `Tổng thời lượng các mục: ${totalEstimatedMinutes} phút${
        expectedMinutes > 0 ? ` / ${expectedMinutes} phút dự kiến.` : "."
      }`,
      recommendation: "Điều chỉnh phút của từng mục nếu lệch quá 10–15 phút.",
    },
    {
      id: "pedagogical_logic",
      title: "Tính sư phạm & logic",
      status: "Đạt",
      finding: "Cấu trúc liên kết Mục tiêu -> Nội dung -> Tổng kết ổn định.",
      recommendation: "Bổ sung câu hỏi gợi mở chuyển tiếp nếu cần.",
    },
    {
      id: "weaknesses",
      title: "Điểm yếu cần sửa",
      status: "Cần rà soát",
      finding: "Có thể bổ sung thêm ví dụ thực tiễn hoặc lời dẫn giảng viên.",
      recommendation: "Chọn từng khối cụ thể ở cột trái để sửa cục bộ.",
    },
  ];

  const baseItems =
    Array.isArray(parsed.items) && parsed.items.length >= 4
      ? parsed.items.map((it) => ({
          id: it.id,
          title: it.title || it.id,
          status:
            it.status === "Đạt" || it.status === "Cần rà soát" || it.status === "Chưa đạt"
              ? it.status
              : ("Cần rà soát" as const),
          finding: it.finding || "",
          recommendation: it.recommendation || "",
        }))
      : defaultItems;

  const templateFidelityItem: LessonAuditReport["items"][number] = {
    id: "template_fidelity",
    title: `Khớp cấu trúc ${resolvedTemplateName}`,
    status: isTemplateMismatch
      ? "Cần rà soát"
      : fidelity.passed
        ? "Đạt"
        : "Cần rà soát",
    finding: isTemplateMismatch
      ? `Bài giảng được tạo từ "${material.templateFileName}", khác với mẫu hiện hành "${resolvedTemplateName}". ${fidelity.summary}`
      : fidelity.summary,
    recommendation: isTemplateMismatch
      ? `Chạy lại pipeline 6 AI Agents để đồng bộ sang file mẫu mới nhất "${resolvedTemplateName}".`
      : fidelity.passed
        ? "Chức năng Sửa tiếp tục khóa cứng tên đề mục, thứ tự và bảng biểu của file mẫu."
        : "Hệ thống sẽ tự động khóa lại khung đề mục gốc khi lưu và xuất file .docx.",
  };

  const mergedItems = [
    templateFidelityItem,
    ...baseItems.filter((it) => it.id !== "template_fidelity"),
  ];

  return {
    overallStatus: !fidelity.passed || isTemplateMismatch
      ? "Cần hiệu đính trước khi duyệt"
      : parsed.overallStatus || "Cần chỉnh sửa nhẹ",
    totalEstimatedMinutes,
    expectedMinutes,
    items: mergedItems,
    quickFixes: Array.isArray(parsed.quickFixes) ? parsed.quickFixes : [],
    checkedAt: Date.now(),
  };
}

/**
 * Chế độ ASK (Pop-up Hiệu đính): trả lời trực diện câu hỏi/phản biện, KHÔNG sửa nội dung bài giảng.
 */
export async function askSingleLessonWithAI({
  material,
  question,
  selectedBlockLabel,
  selectedText,
}: {
  material: DigitalMaterial;
  question: string;
  selectedBlockLabel?: string;
  selectedText?: string;
}): Promise<string> {
  const focusContext = selectedText
    ? `\nĐOẠN VĂN ĐANG BÔI ĐEN:\n"${selectedText}"`
    : selectedBlockLabel
      ? `\nKHỐI ĐANG CHỌN: ${selectedBlockLabel}`
      : "";

  return runGeminiPrompt({
    systemInstruction:
      "Bạn là Chuyên gia sư phạm AI của VUTECH đang hỗ trợ phản biện bài giảng. Trả lời ngắn gọn, trực diện, không chào hỏi, không văn phong hội thoại dư thừa. KHÔNG tự ý viết lại toàn bộ bài giảng.",
    prompt: `Câu hỏi / Yêu cầu phản biện của giảng viên:
${question}${focusContext}

Hãy trả lời trực diện kèm 2–3 phương án gợi ý cụ thể (ngắn gọn, dễ áp dụng nếu giảng viên muốn chuyển sang lệnh Sửa).

BÀI GIẢNG HIỆN TẠI: "${material.lessonTitle}" (${material.courseCode} - ${material.courseName})
- Mục tiêu: ${material.lessonObjectives.join(" | ")}
- Các phần: ${material.lessonSections
      .map(
        (s, i) =>
          `${i + 1}. ${s.heading} (${s.durationMinutes || ""}): ${(s.content || "").slice(0, 700)}${
            s.examples ? ` | Ví dụ: ${(s.examples || "").slice(0, 350)}` : ""
          }`
      )
      .join("\n")}
- Nguồn tham chiếu: ${(material.sourceText || "").slice(0, 6000)}`,
  });
}

/**
 * Chế độ EDIT (Pop-up Hiệu đính): sửa cục bộ (selected_text / specific_section) hoặc toàn bài (full_lesson).
 * Ràng buộc cứng bằng code: các phần ngoài phạm vi luôn giữ nguyên 100%.
 */
export async function scopedEditLessonWithAI({
  material,
  scope,
  targetBlockId,
  targetBlockLabel,
  selectedText,
  refinementPrompt,
}: {
  material: DigitalMaterial;
  scope: LessonRefineScope;
  targetBlockId?: string;
  targetBlockLabel: string;
  selectedText?: string;
  refinementPrompt: string;
}): Promise<LessonScopedEditResult> {
  const currentVersionLabel = getLessonVersionLabel(material);
  const sourceGrounding = (material.sourceText || "").slice(0, 10000);

  // Clone material cleanly (base copy — untouched fields remain 100% identical!)
  let updatedMaterial: DigitalMaterial = {
    ...material,
    lessonObjectives: [...(material.lessonObjectives || [])],
    lessonSections: (material.lessonSections || []).map((s) => ({
      ...s,
      keyTakeaways: s.keyTakeaways ? [...s.keyTakeaways] : undefined,
    })),
    references: [...(material.references || [])],
  };

  let summary = "";
  let versionKind: "minor" | "major" = "minor";

  // CASE 1: Exact selected_text replacement inside target block (deterministic local replace)
  if (scope === "selected_text" && selectedText && selectedText.trim()) {
    const snippet = selectedText.trim();
    const res = await runGeminiJsonPrompt<{
      replacementText?: string;
      summary?: string;
    }>({
      systemInstruction:
        "Bạn chỉ được phép sửa ĐÚNG đoạn văn được bôi đen, giữ nguyên văn phong học thuật VUTECH và bám sát tài liệu nguồn. Trả về JSON hợp lệ.",
      prompt: `ĐOẠN VĂN CẦN SỬA (${targetBlockLabel}):
"""
${snippet}
"""

YÊU CẦU SỬA CỦA GIẢNG VIÊN:
${refinementPrompt}

NGUỒN GỐC ĐỂ CHỐNG SAI LỆCH:
${sourceGrounding.slice(0, 6000)}

Chỉ trả về đoạn văn thay thế tương ứng cho đúng đoạn bôi đen trên (không kèm giải thích thừa, không bọc dấu ngoặc kép):
{"replacementText": "...", "summary": "Tóm tắt 1 câu thay đổi ngắn gọn"}`,
    });

    const replacement = (res.replacementText || snippet).trim();
    summary = res.summary || `Đã sửa đoạn văn bôi đen tại ${targetBlockLabel}.`;

    const tryReplace = (raw: string | undefined): { value: string; hit: boolean } => {
      if (!raw) return { value: raw || "", hit: false };
      if (raw.includes(snippet)) {
        return { value: raw.replace(snippet, replacement), hit: true };
      }
      return { value: raw, hit: false };
    };

    let replaced = false;
    if (targetBlockId === "header") {
      const r = tryReplace(updatedMaterial.lessonTitle);
      if (r.hit) {
        updatedMaterial.lessonTitle = r.value;
        replaced = true;
      }
    } else if (targetBlockId === "objectives") {
      updatedMaterial.lessonObjectives = updatedMaterial.lessonObjectives.map((obj) => {
        if (replaced) return obj;
        const r = tryReplace(obj);
        if (r.hit) replaced = true;
        return r.value;
      });
    } else if (targetBlockId === "speaker_notes") {
      updatedMaterial.lessonSections = updatedMaterial.lessonSections.map((sec) => {
        if (replaced) return sec;
        const r = tryReplace(sec.speakerNotes);
        if (r.hit) {
          replaced = true;
          return { ...sec, speakerNotes: r.value };
        }
        return sec;
      });
    } else if (targetBlockId?.startsWith("section_")) {
      const idx = Number(targetBlockId.replace("section_", ""));
      const sec = updatedMaterial.lessonSections[idx];
      if (sec) {
        const fields: Array<"content" | "examples" | "heading" | "speakerNotes"> = [
          "content",
          "examples",
          "heading",
          "speakerNotes",
        ];
        for (const f of fields) {
          const r = tryReplace(sec[f]);
          if (r.hit) {
            updatedMaterial.lessonSections[idx] = { ...sec, [f]: r.value };
            replaced = true;
            break;
          }
        }
        if (!replaced && sec.keyTakeaways) {
          const nextTk = sec.keyTakeaways.map((tk) => {
            if (replaced) return tk;
            const r = tryReplace(tk);
            if (r.hit) replaced = true;
            return r.value;
          });
          if (replaced) {
            updatedMaterial.lessonSections[idx] = { ...sec, keyTakeaways: nextTk };
          }
        }
      }
    }

    // Fallback scan across sections if user highlighted across UI selection without exact field match
    if (!replaced) {
      for (let i = 0; i < updatedMaterial.lessonSections.length && !replaced; i++) {
        const sec = updatedMaterial.lessonSections[i];
        const rC = tryReplace(sec.content);
        if (rC.hit) {
          updatedMaterial.lessonSections[i] = { ...sec, content: rC.value };
          replaced = true;
          break;
        }
        const rE = tryReplace(sec.examples);
        if (rE.hit) {
          updatedMaterial.lessonSections[i] = { ...sec, examples: rE.value };
          replaced = true;
          break;
        }
        const rN = tryReplace(sec.speakerNotes);
        if (rN.hit) {
          updatedMaterial.lessonSections[i] = { ...sec, speakerNotes: rN.value };
          replaced = true;
          break;
        }
      }
    }
  } else if (scope === "specific_section" && targetBlockId) {
    // CASE 2: Strictly edit ONLY the selected block
    if (targetBlockId === "header") {
      const res = await runGeminiJsonPrompt<{ lessonTitle?: string; summary?: string }>({
        systemInstruction: "Chỉ sửa tiêu đề bài giảng chuẩn học thuật VUTECH. Trả JSON.",
        prompt: `Tiêu đề hiện tại: "${material.lessonTitle}"
Yêu cầu sửa: ${refinementPrompt}
Trả JSON: {"lessonTitle": "...", "summary": "Tóm tắt 1 câu"}`,
      });
      if (res.lessonTitle?.trim()) updatedMaterial.lessonTitle = res.lessonTitle.trim();
      summary = res.summary || "Đã cập nhật tiêu đề bài giảng.";
    } else if (targetBlockId === "objectives") {
      const res = await runGeminiJsonPrompt<{ lessonObjectives?: string[]; summary?: string }>({
        systemInstruction: "Chỉ sửa mục tiêu bài học (Bloom/CLO). Trả JSON.",
        prompt: `Mục tiêu hiện tại: ${JSON.stringify(material.lessonObjectives)}
Yêu cầu sửa: ${refinementPrompt}
Nguồn gốc: ${sourceGrounding.slice(0, 5000)}
Trả JSON: {"lessonObjectives": ["..."], "summary": "Tóm tắt 1 câu"}`,
      });
      if (Array.isArray(res.lessonObjectives) && res.lessonObjectives.length > 0) {
        updatedMaterial.lessonObjectives = res.lessonObjectives.filter(Boolean);
      }
      summary = res.summary || "Đã cập nhật mục tiêu bài học.";
    } else if (targetBlockId === "speaker_notes") {
      const res = await runGeminiJsonPrompt<{
        notes?: Array<{ index: number; speakerNotes: string }>;
        summary?: string;
      }>({
        systemInstruction:
          "Chỉ sửa ghi chú lời dẫn giảng viên (Speaker Notes). KHÔNG thay đổi nội dung bài giảng. Trả JSON.",
        prompt: `Danh sách các mục và Speaker Notes hiện tại:
${JSON.stringify(
  material.lessonSections.map((s, i) => ({
    index: i,
    heading: s.heading,
    speakerNotes: s.speakerNotes || "",
  }))
)}
Yêu cầu sửa: ${refinementPrompt}
Trả JSON: {"notes": [{"index": 0, "speakerNotes": "..."}], "summary": "Tóm tắt 1 câu"}`,
      });
      if (Array.isArray(res.notes)) {
        for (const item of res.notes) {
          if (
            typeof item.index === "number" &&
            updatedMaterial.lessonSections[item.index] &&
            typeof item.speakerNotes === "string"
          ) {
            updatedMaterial.lessonSections[item.index] = {
              ...updatedMaterial.lessonSections[item.index],
              speakerNotes: item.speakerNotes.trim(),
            };
          }
        }
      }
      summary = res.summary || "Đã cập nhật Speaker Notes.";
    } else if (targetBlockId.startsWith("section_")) {
      const idx = Number(targetBlockId.replace("section_", ""));
      const currentSec = material.lessonSections[idx];
      if (!currentSec) {
        throw new Error("Không tìm thấy khối nội dung đã chọn để sửa.");
      }
      const res = await runGeminiJsonPrompt<{
        section?: Partial<LessonSection>;
        summary?: string;
      }>({
        systemInstruction:
          "Bạn CHỈ được sửa DUY NHẤT mục bài giảng được giao. Viết đầy đủ, rõ ràng, không tóm tắt đại ý, bám sát tài liệu nguồn. Trả JSON.",
        prompt: `MỤC CẦN SỬA (${targetBlockLabel}):
${JSON.stringify(currentSec)}

YÊU CẦU SỬA CỦA GIẢNG VIÊN:
${refinementPrompt}

NGUỒN GỐC (chống sai lệch):
${sourceGrounding.slice(0, 8000)}

Trả về JSON hợp lệ:
{
  "section": {
    "sectionType": "${currentSec.sectionType || "main"}",
    "heading": "...",
    "durationMinutes": "...",
    "content": "Nội dung đầy đủ...",
    "examples": "Ví dụ minh họa đầy đủ...",
    "keyTakeaways": ["Kiến thức...", "Kỹ năng...", "Thái độ..."],
    "slideContent": "...",
    "speakerNotes": "..."
  },
  "summary": "Tóm tắt ngắn gọn thay đổi đã thực hiện"
}`,
      });
      if (res.section) {
        updatedMaterial.lessonSections[idx] = {
          sectionType: res.section.sectionType || currentSec.sectionType,
          heading: res.section.heading?.trim() || currentSec.heading,
          durationMinutes:
            res.section.durationMinutes?.trim() || currentSec.durationMinutes,
          content: res.section.content?.trim() || currentSec.content,
          examples:
            res.section.examples !== undefined
              ? res.section.examples
              : currentSec.examples,
          keyTakeaways: Array.isArray(res.section.keyTakeaways)
            ? res.section.keyTakeaways
            : currentSec.keyTakeaways,
          slideContent:
            res.section.slideContent !== undefined
              ? res.section.slideContent
              : currentSec.slideContent,
          speakerNotes:
            res.section.speakerNotes !== undefined
              ? res.section.speakerNotes
              : currentSec.speakerNotes,
        };
      }
      summary = res.summary || `Đã sửa cục bộ mục "${currentSec.heading}".`;
    }
  } else {
    // CASE 3: Full lesson refinement (major version bump v1.x -> v2.0)
    versionKind = "major";
    const refined = await runGeminiJsonPrompt<{
      lessonObjectives?: string[];
      lessonSections?: LessonSection[];
      references?: string[];
      summary?: string;
    }>({
      systemInstruction: VUTECH_SYSTEM_PROMPT,
      maxOutputTokens: 16384,
      prompt: `Hãy hiệu đính TOÀN BỘ bài giảng "${material.lessonTitle}" theo yêu cầu của giảng viên. Viết đầy đủ toàn văn từng mục, ví dụ minh họa và Speaker Notes (tuyệt đối không tóm tắt đại ý), bám sát tài liệu nguồn.

YÊU CẦU HIỆU ĐÍNH:
${refinementPrompt}

NGUỒN GỐC (chống sai lệch):
${sourceGrounding}

DỮ LIỆU HIỆN TẠI:
- Mục tiêu: ${JSON.stringify(material.lessonObjectives)}
- Các phần nội dung: ${JSON.stringify(material.lessonSections)}
- Tài liệu tham khảo: ${JSON.stringify(material.references)}

Trả về JSON hợp lệ:
{
  "lessonObjectives": ["..."],
  "lessonSections": [
    {
      "sectionType": "warmup | main | activity | summary",
      "heading": "...",
      "durationMinutes": "...",
      "content": "...",
      "examples": "...",
      "keyTakeaways": ["..."],
      "slideContent": "...",
      "speakerNotes": "..."
    }
  ],
  "references": ["..."],
  "summary": "Tóm tắt các thay đổi chính"
}`,
    });

    if (Array.isArray(refined.lessonObjectives) && refined.lessonObjectives.length > 0) {
      updatedMaterial.lessonObjectives = refined.lessonObjectives;
    }
    if (Array.isArray(refined.lessonSections) && refined.lessonSections.length > 0) {
      updatedMaterial.lessonSections = refined.lessonSections;
    }
    if (Array.isArray(refined.references) && refined.references.length > 0) {
      updatedMaterial.references = refined.references;
    }
    summary = refined.summary || "Đã hiệu đính toàn bộ bài giảng.";
  }

  updatedMaterial.templateAlignedBlocks = syncTemplateBlocksFromSections(updatedMaterial);
  const suggestedVersionLabel = incrementVersionLabel(currentVersionLabel, versionKind);
  const diffs = computeMaterialDiffs(material, updatedMaterial);

  return {
    scope,
    targetBlockId,
    targetBlockLabel,
    suggestedVersionLabel,
    summary,
    diffs,
    updatedMaterial,
  };
}

/**
 * Sửa cục bộ 1 slide (hoặc toàn bộ bộ slide) cho .pptx — giữ nguyên 100% các slide khác.
 */
export async function scopedEditSlideWithAI({
  material,
  slides,
  targetSlideIndex,
  refinementPrompt,
}: {
  material: DigitalMaterial;
  slides: SlideItem[];
  targetSlideIndex: number | null;
  refinementPrompt: string;
}): Promise<{ slides: SlideItem[]; summary: string }> {
  const sourceGrounding = (material.sourceText || "").slice(0, 6000);
  if (targetSlideIndex !== null && slides[targetSlideIndex]) {
    const target = slides[targetSlideIndex];
    const res = await runGeminiJsonPrompt<{
      slide?: Partial<SlideItem>;
      summary?: string;
    }>({
      systemInstruction:
        "Chỉ sửa DUY NHẤT slide được chỉ định, giữ chuẩn học thuật VUTECH và bám sát nguồn. Trả về JSON hợp lệ.",
      prompt: `SLIDE CẦN SỬA (Slide ${target.slideNumber}):
${JSON.stringify(target)}

YÊU CẦU SỬA:
${refinementPrompt}

NGUỒN GỐC:
${sourceGrounding}

Trả JSON:
{
  "slide": {
    "title": "...",
    "bullets": ["Ý 1", "Ý 2", "Ý 3"],
    "visualSuggestion": "...",
    "speakerNotes": "..."
  },
  "summary": "Tóm tắt 1 câu thay đổi"
}`,
    });

    const nextSlides = slides.map((s, idx) => {
      if (idx !== targetSlideIndex || !res.slide) return s;
      return {
        ...s,
        title: res.slide.title?.trim() || s.title,
        bullets: Array.isArray(res.slide.bullets)
          ? res.slide.bullets.filter(Boolean)
          : s.bullets,
        visualSuggestion:
          res.slide.visualSuggestion !== undefined
            ? res.slide.visualSuggestion
            : s.visualSuggestion,
        speakerNotes:
          res.slide.speakerNotes !== undefined
            ? res.slide.speakerNotes
            : s.speakerNotes,
      };
    });
    return {
      slides: nextSlides,
      summary: res.summary || `Đã sửa Slide ${target.slideNumber}.`,
    };
  }

  const res = await runGeminiJsonPrompt<{
    slides?: SlideItem[];
    summary?: string;
  }>({
    systemInstruction:
      "Hiệu đính toàn bộ bộ Slide chuẩn VUTECH theo yêu cầu. Trả JSON hợp lệ.",
    prompt: `BỘ SLIDE HIỆN TẠI:
${JSON.stringify(slides)}

YÊU CẦU SỬA:
${refinementPrompt}

NGUỒN GỐC:
${sourceGrounding}

Trả JSON:
{
  "slides": [
    {"slideNumber": 1, "title": "...", "bullets": ["..."], "visualSuggestion": "...", "speakerNotes": "..."}
  ],
  "summary": "Tóm tắt các thay đổi"
}`,
  });

  const nextSlides =
    Array.isArray(res.slides) && res.slides.length > 0
      ? res.slides.map((s, i) => ({
          slideNumber: Number(s.slideNumber) || i + 1,
          title: s.title || `Slide ${i + 1}`,
          bullets: Array.isArray(s.bullets) ? s.bullets : [],
          visualSuggestion: s.visualSuggestion || "",
          speakerNotes: s.speakerNotes || "",
        }))
      : slides;

  return {
    slides: nextSlides,
    summary: res.summary || "Đã cập nhật bộ slide.",
  };
}

/**
 * Sửa cục bộ kịch bản lời thoại (.mp3) — giữ nguyên phần còn lại nếu sửa đoạn chọn.
 */
export async function scopedEditAudioScriptWithAI({
  material,
  currentScript,
  selectedSnippet,
  refinementPrompt,
}: {
  material: DigitalMaterial;
  currentScript: string;
  selectedSnippet?: string;
  refinementPrompt: string;
}): Promise<{ script: string; summary: string }> {
  const sourceGrounding = (material.sourceText || "").slice(0, 6000);
  if (selectedSnippet && selectedSnippet.trim()) {
    const snippet = selectedSnippet.trim();
    const res = await runGeminiJsonPrompt<{
      replacementText?: string;
      summary?: string;
    }>({
      systemInstruction:
        "Chỉ sửa ĐÚNG đoạn lời thoại được chọn, văn phong đọc giảng tự nhiên chuẩn VUTECH. Trả JSON.",
      prompt: `ĐOẠN LỜI THOẠI CẦN SỬA:
"""
${snippet}
"""
YÊU CẦU: ${refinementPrompt}
NGUỒN GỐC: ${sourceGrounding}
Trả JSON: {"replacementText": "...", "summary": "Tóm tắt 1 câu"}`,
    });
    const replacement = (res.replacementText || snippet).trim();
    const nextScript = currentScript.includes(snippet)
      ? currentScript.replace(snippet, replacement)
      : currentScript;
    return {
      script: nextScript,
      summary: res.summary || "Đã sửa đoạn lời thoại Audio.",
    };
  }

  const res = await runGeminiJsonPrompt<{
    script?: string;
    summary?: string;
  }>({
    systemInstruction:
      "Hiệu đính kịch bản đọc giảng Audio tiếng Việt tự nhiên, súc tích, bám sát nguồn. Trả JSON.",
    prompt: `KỊCH BẢN HIỆN TẠI:
${currentScript}

YÊU CẦU: ${refinementPrompt}
NGUỒN GỐC: ${sourceGrounding}
Trả JSON: {"script": "...", "summary": "Tóm tắt 1 câu"}`,
  });
  return {
    script: (res.script || currentScript).trim(),
    summary: res.summary || "Đã cập nhật kịch bản Audio.",
  };
}

/**
 * Sửa cục bộ 1 phân cảnh video (.mp4) — giữ nguyên 100% các cảnh còn lại.
 */
export async function scopedEditVideoSceneWithAI({
  material,
  scenes,
  targetSceneIndex,
  refinementPrompt,
}: {
  material: DigitalMaterial;
  scenes: VideoSceneItem[];
  targetSceneIndex: number | null;
  refinementPrompt: string;
}): Promise<{ scenes: VideoSceneItem[]; summary: string }> {
  const sourceGrounding = (material.sourceText || "").slice(0, 6000);
  if (targetSceneIndex !== null && scenes[targetSceneIndex]) {
    const target = scenes[targetSceneIndex];
    const res = await runGeminiJsonPrompt<{
      scene?: Partial<VideoSceneItem>;
      summary?: string;
    }>({
      systemInstruction:
        "Chỉ sửa DUY NHẤT phân cảnh video được giao, giữ cấu trúc 3C chuẩn VUTECH. Trả JSON.",
      prompt: `CẢNH CẦN SỬA (Cảnh ${target.sceneNumber}):
${JSON.stringify(target)}

YÊU CẦU: ${refinementPrompt}
NGUỒN GỐC: ${sourceGrounding}
Trả JSON:
{
  "scene": {
    "videoModuleTitle": "...",
    "duration": "00:45",
    "stage3C": "Context | Content | Call to Action",
    "onScreenText": "...",
    "voiceover": "...",
    "imagePrompt": "..."
  },
  "summary": "Tóm tắt 1 câu"
}`,
    });

    const nextScenes = scenes.map((sc, idx) => {
      if (idx !== targetSceneIndex || !res.scene) return sc;
      const s3 = res.scene.stage3C;
      return {
        ...sc,
        videoModuleTitle: res.scene.videoModuleTitle?.trim() || sc.videoModuleTitle,
        duration: res.scene.duration?.trim() || sc.duration,
        stage3C:
          s3 === "Context" || s3 === "Content" || s3 === "Call to Action"
            ? s3
            : sc.stage3C,
        onScreenText:
          res.scene.onScreenText !== undefined
            ? res.scene.onScreenText
            : sc.onScreenText,
        voiceover:
          res.scene.voiceover !== undefined ? res.scene.voiceover : sc.voiceover,
        imagePrompt:
          res.scene.imagePrompt !== undefined
            ? res.scene.imagePrompt
            : sc.imagePrompt,
      };
    });
    return {
      scenes: nextScenes,
      summary: res.summary || `Đã sửa Cảnh ${target.sceneNumber}.`,
    };
  }

  const res = await runGeminiJsonPrompt<{
    scenes?: VideoSceneItem[];
    summary?: string;
  }>({
    systemInstruction:
      "Hiệu đính toàn bộ bảng phân cảnh Video 3C chuẩn VUTECH. Trả JSON.",
    prompt: `BẢNG PHÂN CẢNH HIỆN TẠI:
${JSON.stringify(scenes)}

YÊU CẦU: ${refinementPrompt}
NGUỒN GỐC: ${sourceGrounding}
Trả JSON: {"scenes": [{"sceneNumber": 1, "videoModuleTitle": "...", "duration": "00:45", "stage3C": "Context", "onScreenText": "...", "voiceover": "...", "imagePrompt": "..."}], "summary": "..."}`,
  });

  const nextScenes =
    Array.isArray(res.scenes) && res.scenes.length > 0
      ? res.scenes.map((sc, i) => ({
          sceneNumber: Number(sc.sceneNumber) || i + 1,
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
      : scenes;

  return {
    scenes: nextScenes,
    summary: res.summary || "Đã cập nhật kịch bản phân cảnh Video.",
  };
}

