import type {
  ClaudeSlideModel,
  DigitalMaterial,
  SlideItem,
} from "../types/vutech";
import { auditAndPolishSlideDeck } from "../utils/slideDeckQuality";
import {
  buildCompactSlideBrief,
  normalizeSlideItemFromAi,
} from "../utils/slideVisualUtils";

const CLAUDE_API_KEY_STORAGE = "vutech_personal_claude_api_key_v1";
const CLAUDE_MODEL_STORAGE = "vutech_personal_claude_model_v1";

export const CLAUDE_SLIDE_MODELS: Array<{
  id: ClaudeSlideModel;
  label: string;
  badge: string;
  hint: string;
}> = [
  {
    id: "claude-haiku-4-5-20251001",
    label: "Claude Haiku 4.5",
    badge: "Tiết kiệm nhất",
    hint: "Rất nhanh & siêu tiết kiệm token (~0.005$/bộ slide), đủ bảng biểu, biểu đồ & sơ đồ SVG.",
  },
  {
    id: "claude-sonnet-4-6",
    label: "Claude Sonnet 4.6",
    badge: "Đẹp nhất",
    hint: "Mạnh nhất về mỹ thuật Slide, bảng biểu học thuật và vẽ sơ đồ SVG kỹ thuật tinh xảo.",
  },
  {
    id: "claude-sonnet-4-5-20250929",
    label: "Claude Sonnet 4.5",
    badge: "Cân bằng",
    hint: "Cân bằng giữa độ đẹp sơ đồ SVG kỹ thuật và tốc độ phản hồi.",
  },
];

export function isValidClaudeKeyFormat(rawKey: string): boolean {
  const clean = (rawKey || "").trim();
  return clean.startsWith("sk-ant-") && clean.length >= 24;
}

export function getStoredClaudeApiKey(): string {
  try {
    return (localStorage.getItem(CLAUDE_API_KEY_STORAGE) || "").trim();
  } catch {
    return "";
  }
}

export function getStoredClaudeModel(): ClaudeSlideModel {
  try {
    const saved = (localStorage.getItem(CLAUDE_MODEL_STORAGE) || "").trim();
    if (
      saved === "claude-haiku-4-5-20251001" ||
      saved === "claude-sonnet-4-6" ||
      saved === "claude-sonnet-4-5-20250929"
    ) {
      return saved;
    }
  } catch {
    // ignore
  }
  return "claude-haiku-4-5-20251001";
}

export function saveClaudeApiKeyConfig(
  apiKey: string,
  model: ClaudeSlideModel
): void {
  try {
    localStorage.setItem(CLAUDE_API_KEY_STORAGE, apiKey.trim());
    localStorage.setItem(CLAUDE_MODEL_STORAGE, model);
  } catch {
    // ignore
  }
}

export function clearClaudeApiKeyConfig(): void {
  try {
    localStorage.removeItem(CLAUDE_API_KEY_STORAGE);
  } catch {
    // ignore
  }
}

export function isClaudeConnected(): boolean {
  return isValidClaudeKeyFormat(getStoredClaudeApiKey());
}

export async function verifyClaudeApiKey(
  apiKey: string,
  model: ClaudeSlideModel
): Promise<{ ok: boolean; usedModel?: string; error?: string }> {
  if (!isValidClaudeKeyFormat(apiKey)) {
    return {
      ok: false,
      error: "Claude API Key hợp lệ phải bắt đầu bằng sk-ant-...",
    };
  }
  try {
    const res = await fetch("/api/claude/slides", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        action: "verify",
        apiKey: apiKey.trim(),
        model,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      usedModel?: string;
      error?: string;
    };
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        error: json.error || `Xác thực Claude API thất bại (HTTP ${res.status}).`,
      };
    }
    return { ok: true, usedModel: json.usedModel || model };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Lỗi kết nối Claude API.",
    };
  }
}

function extractJsonBlock<T>(rawText: string): T {
  let cleaned = (rawText || "").trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced && fenced[1]) {
    cleaned = fenced[1].trim();
  }
  const firstArr = cleaned.indexOf("[");
  const firstObj = cleaned.indexOf("{");
  let start = -1;
  if (firstArr !== -1 && (firstObj === -1 || firstArr < firstObj)) {
    start = firstArr;
  } else if (firstObj !== -1) {
    start = firstObj;
  }
  if (start > 0) cleaned = cleaned.slice(start);
  const lastClose = Math.max(cleaned.lastIndexOf("]"), cleaned.lastIndexOf("}"));
  if (lastClose > 0) cleaned = cleaned.slice(0, lastClose + 1);
  return JSON.parse(cleaned) as T;
}

const CLAUDE_SLIDE_SYSTEM = `Bạn là Chuyên gia Thiết kế Slide Đồ họa Kỹ thuật & Sư phạm Đại học (VUTECH).
QUY TẮC TUYỆT ĐỐI:
1. Chỉ trả về JSON thuần hợp lệ (không thêm lời bình, không bọc giải thích ngoài JSON).
2. Toàn bộ nội dung bằng Tiếng Việt học thuật chuẩn xác, mỗi bullet <= 15 từ, 1 Slide = 1 Thông điệp rõ ràng.
3. Khi tạo "svgDiagram", chỉ dùng SVG sạch viewBox="0 0 640 360", dùng các khối <rect rx="10">, <line>, <path>, <polygon>, <text font-family="Segoe UI, Arial, sans-serif"> rõ nét, màu hài hòa (#1E3A8A, #0284C7, #D97706, #0F766E, #F8FAFC, #0F172A), chữ không chồng chéo, không dùng <script> hay thẻ ảnh ngoài.`;

export interface ClaudeTokenUsage {
  input_tokens?: number;
  output_tokens?: number;
}

export async function generateSlideDeckWithClaude(
  material: DigitalMaterial
): Promise<{ slides: SlideItem[]; usedModel: string; usage?: ClaudeTokenUsage }> {
  const apiKey = getStoredClaudeApiKey();
  const model = getStoredClaudeModel();
  if (!isValidClaudeKeyFormat(apiKey)) {
    throw new Error("Chưa kết nối Claude API Key cá nhân.");
  }

  const compactBrief = buildCompactSlideBrief(material);
  const prompt = `Hãy thiết kế bộ Slide thuyết trình đồ họa 16:9 cao cấp (8–10 slide) từ bản tóm tắt bài giảng sau.

YÊU CẦU ĐA DẠNG TRỰC QUAN (bắt buộc sử dụng phong phú các layout, KHÔNG lặp 2 layout liền kề):
- Có ít nhất 1 slide "table_matrix" (bảng so sánh / bảng thông số / ma trận CLO: tableData: {headers: [...], rows: [[...]], caption}).
- Có ít nhất 1 slide "diagram_showcase" có "svgDiagram" (mã SVG sơ đồ khối / sơ đồ nguyên lý / kiến trúc viewBox="0 0 640 360" vẽ sắc nét, dễ đọc) kèm "imageCaption".
- Có 1 slide "chart_visual" nếu bài có tỷ lệ/thời lượng/so sánh định lượng (chartData: {chartType: "bar"|"line"|"pie", title, unit, labels: [...], values: [số]}) HOẶC "comparison_grid".
- Có 1 slide "process_flow" (diagramNodes), 1 slide "worked_example" (codeOrFormula nếu môn kỹ thuật), 1 slide "quiz_interactive" (4 đáp án A-D, ẩn đáp án vào speakerNotes), và trang cuối "summary_takeaways".

DỮ LIỆU NÉN BÀI GIẢNG (tiết kiệm token):
${compactBrief}

Trả về JSON MẢNG các đối tượng SlideItem:
[
  {
    "slideNumber": 1,
    "layout": "section_hero | kpi_highlights | table_matrix | chart_visual | diagram_showcase | process_flow | comparison_grid | worked_example | split_cards | quiz_interactive | summary_takeaways",
    "title": "Tiêu đề ngắn <= 11 từ",
    "subtitle": "Câu dẫn ngắn",
    "cloTag": "CLO1",
    "keyMessage": "1 câu thông điệp cốt lõi <= 18 từ",
    "bullets": ["Ý 1 <= 15 từ", "Ý 2", "Ý 3"],
    "tableData": {"headers": ["Cột 1", "Cột 2", "Cột 3"], "rows": [["...", "...", "..."]], "caption": "Chú thích bảng"},
    "chartData": {"chartType": "bar", "title": "Tên biểu đồ", "unit": "% hoặc phút", "labels": ["A","B","C"], "values": [20, 45, 35]},
    "svgDiagram": "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 360'>...</svg>",
    "imageCaption": "Chú thích sơ đồ",
    "diagramNodes": [{"step": "01", "title": "...", "detail": "..."}],
    "comparison": {"leftTitle": "...", "leftPoints": ["..."], "rightTitle": "...", "rightPoints": ["..."]},
    "highlightStats": [{"value": "...", "label": "...", "caption": "..."}],
    "codeOrFormula": "...",
    "quizOptions": ["A", "B", "C", "D"],
    "visualSuggestion": "Ghi chú thêm cho GV",
    "speakerNotes": "Lời giảng chi tiết"
  }
]`;

  const res = await fetch("/api/claude/slides", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      action: "generate",
      apiKey,
      model,
      system: CLAUDE_SLIDE_SYSTEM,
      prompt,
      maxTokens: 7200,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    text?: string;
    usedModel?: string;
    usage?: ClaudeTokenUsage;
    error?: string;
  };
  if (!res.ok || !json.text) {
    throw new Error(json.error || `Claude API báo lỗi (HTTP ${res.status}).`);
  }

  const parsed = extractJsonBlock<Array<Record<string, unknown>>>(json.text);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error("Claude trả về cấu trúc Slide không hợp lệ.");
  }

  const normalized = parsed.map((item, idx) =>
    normalizeSlideItemFromAi(item, idx)
  );
  const { slides } = auditAndPolishSlideDeck(normalized, material);
  return {
    slides,
    usedModel: json.usedModel || model,
    usage: json.usage,
  };
}

/**
 * CHẾ ĐỘ SIÊU TIẾT KIỆM TOKEN: Chỉ gửi ĐÚNG 1 SLIDE đang chọn sang Claude (~350 input token)
 * để nâng cấp thành Bảng biểu, Biểu đồ hoặc Sơ đồ kỹ thuật SVG siêu sắc nét!
 */
export async function enhanceSingleSlideWithClaude(
  material: DigitalMaterial,
  slide: SlideItem,
  preferredMode: "auto" | "diagram_showcase" | "table_matrix" | "chart_visual" = "auto"
): Promise<{ slide: SlideItem; usedModel: string; usage?: ClaudeTokenUsage }> {
  const apiKey = getStoredClaudeApiKey();
  const model = getStoredClaudeModel();
  if (!isValidClaudeKeyFormat(apiKey)) {
    throw new Error("Chưa kết nối Claude API Key cá nhân.");
  }

  const modeHint =
    preferredMode === "diagram_showcase"
      ? `BẮT BUỘC dùng layout "diagram_showcase" và vẽ 1 "svgDiagram" (viewBox="0 0 640 360") minh họa sơ đồ khối / quy trình / kiến trúc sắc nét, có chữ tiếng Việt rõ ràng không chồng lấn.`
      : preferredMode === "table_matrix"
        ? `BẮT BUỘC dùng layout "table_matrix" với "tableData" gồm 3–4 cột và 3–5 hàng so sánh/hệ thống hóa súc tích.`
        : preferredMode === "chart_visual"
          ? `BẮT BUỘC dùng layout "chart_visual" với "chartData" (bar/line/pie) thể hiện số liệu/tỷ lệ trực quan kèm 3 nhận xét ngắn.`
          : `Hãy tự chọn layout trực quan đẹp nhất giữa "diagram_showcase" (kèm svgDiagram viewBox="0 0 640 360"), "table_matrix" (kèm tableData), hoặc "chart_visual" (kèm chartData) phù hợp nhất với nội dung slide này.`;

  const prompt = `Nâng cấp làm đẹp ĐÚNG 1 SLIDE sau cho bài giảng "${material.lessonTitle}" (${material.courseCode} - ${material.courseName}).
${modeHint}

SLIDE HIỆN TẠI:
${JSON.stringify({
  slideNumber: slide.slideNumber,
  layout: slide.layout,
  title: slide.title,
  subtitle: slide.subtitle,
  cloTag: slide.cloTag,
  keyMessage: slide.keyMessage,
  bullets: slide.bullets,
  codeOrFormula: slide.codeOrFormula,
  speakerNotes: (slide.speakerNotes || "").slice(0, 400),
})}

Trả về 1 đối tượng JSON SlideItem duy nhất (không bọc mảng, không lời giải thích).`;

  const res = await fetch("/api/claude/slides", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      action: "generate",
      apiKey,
      model,
      system: CLAUDE_SLIDE_SYSTEM,
      prompt,
      maxTokens: 2800,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    text?: string;
    usedModel?: string;
    usage?: ClaudeTokenUsage;
    error?: string;
  };
  if (!res.ok || !json.text) {
    throw new Error(json.error || `Claude API báo lỗi (HTTP ${res.status}).`);
  }

  const parsed = extractJsonBlock<Record<string, unknown>>(json.text);
  const upgraded = normalizeSlideItemFromAi(parsed, slide.slideNumber - 1, slide);
  return {
    slide: upgraded,
    usedModel: json.usedModel || model,
    usage: json.usage,
  };
}
