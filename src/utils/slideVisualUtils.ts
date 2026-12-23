import type {
  DigitalMaterial,
  SlideChartData,
  SlideItem,
  SlideLayoutType,
  SlideTableData,
} from "../types/vutech";
import { stripTemplateMarkers } from "./fileReader";

export const ALL_VALID_SLIDE_LAYOUTS: SlideLayoutType[] = [
  "section_hero",
  "kpi_highlights",
  "process_flow",
  "comparison_grid",
  "worked_example",
  "table_matrix",
  "chart_visual",
  "diagram_showcase",
  "split_cards",
  "quiz_interactive",
  "summary_takeaways",
];

/**
 * Làm sạch nghiêm ngặt mã SVG do AI tạo ra để chống XSS & đảm bảo render sắc nét trên cả Web và Canvas->PNG->PPTX.
 */
export function sanitizeSlideSvg(rawSvg?: string | null): string | null {
  if (!rawSvg || typeof rawSvg !== "string") return null;
  const trimmed = rawSvg.trim();
  const svgMatch = trimmed.match(/<svg[\s\S]*?<\/svg>/i);
  if (!svgMatch) return null;
  let svg = svgMatch[0];

  // Loại bỏ hoàn toàn thẻ thực thi, nhúng ngoài và sự kiện JS
  svg = svg
    .replace(/<\s*(script|iframe|object|embed|foreignObject|style|link|meta)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*(script|iframe|object|embed|foreignObject|link|meta)\b[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s(?:xlink:)?href\s*=\s*(?:"(?:javascript:|data:text\/html|https?:\/\/)[^"]*"|'(?:javascript:|data:text\/html|https?:\/\/)[^']*')/gi, "");

  // Đảm bảo có xmlns và viewBox chuẩn
  if (!/xmlns\s*=/i.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox\s*=/i.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg viewBox="0 0 640 360"');
  }

  return svg.length >= 40 ? svg : null;
}

/**
 * Kết xuất mã SVG vector sang ảnh PNG độ phân giải 2x (Data URL) để nhúng trực tiếp vào PowerPoint (.pptx),
 * đảm bảo mở sắc nét 100% trên mọi phiên bản PowerPoint / LibreOffice / Google Slides.
 */
export async function renderSvgToPngDataUrl(
  svgString: string,
  width = 1280,
  height = 720
): Promise<string | null> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }
  const cleanSvg = sanitizeSlideSvg(svgString);
  if (!cleanSvg) return null;

  // Chuẩn hóa width/height rõ ràng trên thẻ svg gốc để trình duyệt render đúng tỉ lệ
  const sizedSvg = cleanSvg.replace(
    /<svg\b([^>]*)>/i,
    (_m, attrs: string) => {
      const stripped = attrs
        .replace(/\swidth\s*=\s*["'][^"']*["']/gi, "")
        .replace(/\sheight\s*=\s*["'][^"']*["']/gi, "");
      return `<svg${stripped} width="${width}" height="${height}">`;
    }
  );

  return new Promise<string | null>((resolve) => {
    try {
      const blob = new Blob([sizedSvg], { type: "image/svg+xml;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            URL.revokeObjectURL(url);
            resolve(null);
            return;
          }
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          const png = canvas.toDataURL("image/png");
          URL.revokeObjectURL(url);
          resolve(png);
        } catch {
          URL.revokeObjectURL(url);
          resolve(null);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    } catch {
      resolve(null);
    }
  });
}

/**
 * Nén ảnh giảng viên tải lên / dán từ clipboard xuống kích thước gọn (<180KB)
 * để vừa sắc nét trong PowerPoint 16:9, vừa nhẹ cho IndexedDB và Neon PostgreSQL.
 */
export async function compressImageFileToDataUrl(
  file: File,
  maxWidth = 1280,
  quality = 0.82
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được tệp hình ảnh."));
    reader.onload = () => {
      const rawUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () => reject(new Error("Tệp không phải định dạng ảnh hợp lệ."));
      img.onload = () => {
        try {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          // Giữ nền trắng cho ảnh PNG trong suốt khi xuất JPEG gọn nhẹ
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const preferPng =
            file.type === "image/png" && targetW * targetH <= 700_000;
          const out = preferPng
            ? canvas.toDataURL("image/png")
            : canvas.toDataURL("image/jpeg", quality);
          resolve(out);
        } catch {
          resolve(rawUrl);
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Nén bài giảng dài (5.000–8.000 từ) thành Compact Slide Brief (~700–1.000 từ)
 * giúp giảm 65–75% input token cho cả Gemini và Claude mà vẫn giữ nguyên mọi kiến thức, công thức, CLO và số liệu.
 */
export function buildCompactSlideBrief(material: DigitalMaterial): string {
  const kbs = (
    material.grounding?.knowledgeBlocks && material.grounding.knowledgeBlocks.length > 0
      ? material.grounding.knowledgeBlocks.map(
          (k) => `${k.kbId} ${k.term}: ${k.coreMessage || k.definition}`
        )
      : (material.grounding?.keyConcepts || []).map(
          (c) => `${c.term}: ${c.definition}`
        )
  ).slice(0, 6);

  const sections = (material.lessonSections || []).slice(0, 8).map((s, i) => ({
    i: i + 1,
    type: s.sectionType || "main",
    heading: s.heading,
    duration: s.durationMinutes || "",
    hook: s.contextHook?.slice(0, 180) || "",
    slidePoints: (s.slideContent || s.content || "").slice(0, 320),
    example: s.examples?.slice(0, 260) || "",
    cta: s.callToAction?.slice(0, 160) || "",
    takeaways: (s.keyTakeaways || []).slice(0, 3),
  }));

  const mcqs = (material.assessments?.mcqQuestions || []).slice(0, 2).map((q) => ({
    q: q.question,
    options: q.options.slice(0, 4),
    ans: q.correctIndex,
    clo: q.cloCode,
    bloom: q.bloomLevel,
    exp: q.explanation?.slice(0, 160) || "",
  }));

  return JSON.stringify({
    course: `${material.courseCode} - ${material.courseName} (${material.faculty})`,
    lesson: material.lessonTitle,
    objectives: (material.lessonObjectives || []).slice(0, 5),
    clos: (material.mappings || []).slice(0, 5).map((m) => ({
      clo: m.cloCode,
      plo: m.ploCodes,
      bloom: m.bloomLevel,
      desc: m.cloDescription.slice(0, 140),
    })),
    pacing: (material.pacing || []).slice(0, 6).map((p) => ({
      phase: p.phase,
      min: p.durationMinutes,
      topic: p.topic.slice(0, 90),
    })),
    knowledgeBlocks: kbs,
    formulas: (material.grounding?.formulasOrRules || []).slice(0, 4),
    sections,
    sampleMcqs: mcqs,
  });
}

export function normalizeTableData(raw: unknown): SlideTableData | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const headers = Array.isArray(obj.headers)
    ? obj.headers
        .map((h) => stripTemplateMarkers(String(h || "")).trim())
        .filter(Boolean)
        .slice(0, 5)
    : [];
  const rows = Array.isArray(obj.rows)
    ? obj.rows
        .filter((r) => Array.isArray(r))
        .slice(0, 6)
        .map((r) =>
          (r as unknown[])
            .slice(0, Math.max(headers.length, 5))
            .map((cell) => stripTemplateMarkers(String(cell ?? "")).trim())
        )
        .filter((r) => r.some(Boolean))
    : [];
  if (headers.length < 2 || rows.length < 1) return undefined;
  // Chuẩn hóa chiều dài mỗi hàng đúng bằng headers.length
  const normalizedRows = rows.map((r) =>
    headers.map((_, idx) => r[idx] || "—")
  );
  return {
    headers,
    rows: normalizedRows,
    caption: obj.caption
      ? stripTemplateMarkers(String(obj.caption)).trim()
      : undefined,
  };
}

export function normalizeChartData(raw: unknown): SlideChartData | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const obj = raw as Record<string, unknown>;
  const rawType = String(obj.chartType || "bar").toLowerCase();
  const chartType: SlideChartData["chartType"] =
    rawType === "line" ? "line" : rawType === "pie" ? "pie" : "bar";
  const rawLabels = Array.isArray(obj.labels)
    ? obj.labels.map((l) => stripTemplateMarkers(String(l || "")).trim())
    : [];
  const rawValues = Array.isArray(obj.values)
    ? obj.values.map((v) => Number(v))
    : [];
  const count = Math.min(rawLabels.length, rawValues.length, 7);
  if (count < 2) return undefined;

  const labels: string[] = [];
  const values: number[] = [];
  for (let i = 0; i < count; i++) {
    const lbl = rawLabels[i] || `Mục ${i + 1}`;
    const num = Number.isFinite(rawValues[i]) ? rawValues[i] : 0;
    labels.push(lbl);
    values.push(num);
  }
  if (values.every((v) => v === 0)) return undefined;

  return {
    chartType,
    title: obj.title ? stripTemplateMarkers(String(obj.title)).trim() : undefined,
    unit: obj.unit ? stripTemplateMarkers(String(obj.unit)).trim() : undefined,
    seriesName: obj.seriesName
      ? stripTemplateMarkers(String(obj.seriesName)).trim()
      : undefined,
    labels,
    values,
  };
}

export function normalizeSlideItemFromAi(
  raw: Record<string, unknown>,
  idx: number,
  preserveExisting?: Partial<SlideItem>
): SlideItem {
  const fallbackOrder: SlideLayoutType[] = [
    "section_hero",
    "kpi_highlights",
    "table_matrix",
    "process_flow",
    "diagram_showcase",
    "comparison_grid",
    "chart_visual",
    "worked_example",
    "quiz_interactive",
    "summary_takeaways",
  ];
  const rawLayout = String(raw.layout || "") as SlideLayoutType;
  let layout: SlideLayoutType = ALL_VALID_SLIDE_LAYOUTS.includes(rawLayout)
    ? rawLayout
    : fallbackOrder[idx % fallbackOrder.length];

  const tableData = normalizeTableData(raw.tableData);
  const chartData = normalizeChartData(raw.chartData);
  const svgDiagram = sanitizeSlideSvg(
    typeof raw.svgDiagram === "string" ? raw.svgDiagram : undefined
  ) || undefined;

  // Nếu layout yêu cầu table/chart/diagram mà thiếu dữ liệu -> rơi về layout phù hợp
  if (layout === "table_matrix" && !tableData) layout = "split_cards";
  if (layout === "chart_visual" && !chartData) layout = "kpi_highlights";
  if (layout === "diagram_showcase" && !svgDiagram && !preserveExisting?.imageDataUrl) {
    layout = Array.isArray(raw.diagramNodes) && raw.diagramNodes.length >= 2
      ? "process_flow"
      : "split_cards";
  }

  return {
    slideNumber: Number(raw.slideNumber) || idx + 1,
    layout,
    title: stripTemplateMarkers(String(raw.title || preserveExisting?.title || `Slide ${idx + 1}`)),
    subtitle: raw.subtitle
      ? stripTemplateMarkers(String(raw.subtitle))
      : undefined,
    cloTag: raw.cloTag ? stripTemplateMarkers(String(raw.cloTag)) : preserveExisting?.cloTag,
    keyMessage: raw.keyMessage
      ? stripTemplateMarkers(String(raw.keyMessage))
      : undefined,
    bullets: Array.isArray(raw.bullets)
      ? raw.bullets
          .map((b) => stripTemplateMarkers(String(b || "")))
          .filter(Boolean)
      : preserveExisting?.bullets || [],
    diagramNodes: Array.isArray(raw.diagramNodes)
      ? (raw.diagramNodes as Array<Record<string, unknown>>)
          .filter((n) => n && (n.title || n.detail))
          .slice(0, 5)
          .map((n, ni) => ({
            step: String(n.step || `0${ni + 1}`),
            title: stripTemplateMarkers(String(n.title || "")),
            detail: stripTemplateMarkers(String(n.detail || "")),
          }))
      : undefined,
    comparison:
      raw.comparison &&
      typeof raw.comparison === "object" &&
      ((raw.comparison as Record<string, unknown>).leftTitle ||
        (raw.comparison as Record<string, unknown>).rightTitle)
        ? {
            leftTitle: stripTemplateMarkers(
              String((raw.comparison as Record<string, unknown>).leftTitle || "Khía cạnh A")
            ),
            leftPoints: Array.isArray(
              (raw.comparison as Record<string, unknown>).leftPoints
            )
              ? ((raw.comparison as Record<string, unknown>).leftPoints as unknown[]).map((p) =>
                  stripTemplateMarkers(String(p || ""))
                )
              : [],
            rightTitle: stripTemplateMarkers(
              String((raw.comparison as Record<string, unknown>).rightTitle || "Khía cạnh B")
            ),
            rightPoints: Array.isArray(
              (raw.comparison as Record<string, unknown>).rightPoints
            )
              ? ((raw.comparison as Record<string, unknown>).rightPoints as unknown[]).map((p) =>
                  stripTemplateMarkers(String(p || ""))
                )
              : [],
          }
        : undefined,
    highlightStats: Array.isArray(raw.highlightStats)
      ? (raw.highlightStats as Array<Record<string, unknown>>)
          .filter((h) => h && (h.value || h.label))
          .slice(0, 4)
          .map((h) => ({
            value: stripTemplateMarkers(String(h.value || "")),
            label: stripTemplateMarkers(String(h.label || "")),
            caption: h.caption ? stripTemplateMarkers(String(h.caption)) : undefined,
          }))
      : undefined,
    tableData,
    chartData,
    svgDiagram,
    imageDataUrl: preserveExisting?.imageDataUrl,
    imageCaption:
      typeof raw.imageCaption === "string" && raw.imageCaption.trim()
        ? stripTemplateMarkers(raw.imageCaption)
        : preserveExisting?.imageCaption,
    codeOrFormula: raw.codeOrFormula
      ? stripTemplateMarkers(String(raw.codeOrFormula))
      : undefined,
    quizOptions: Array.isArray(raw.quizOptions)
      ? raw.quizOptions
          .map((o) => stripTemplateMarkers(String(o || "")))
          .filter(Boolean)
          .slice(0, 4)
      : undefined,
    visualSuggestion: stripTemplateMarkers(
      String(raw.visualSuggestion || preserveExisting?.visualSuggestion || "")
    ),
    speakerNotes: stripTemplateMarkers(
      String(raw.speakerNotes || preserveExisting?.speakerNotes || "")
    ),
  };
}
