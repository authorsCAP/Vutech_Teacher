import { extractTextFromUploadedFile } from "../utils/fileReader";
import { validateUploadedFileSecurity } from "./permissions";
import type { CourseOutcome, PloCategory, ProgramOutcome } from "./types";

export interface ParsedDocumentPreview {
  fileName: string;
  mimeType: string;
  fileSize: number;
  rawText: string;
  warnings: string[];
}

/**
 * Parser mở rộng (tải động) hỗ trợ PDF, DOCX, PPTX, XLSX, TXT, MD, CSV
 * kèm kiểm tra bảo mật MIME/kích thước/chặn macro (M01, M02, M05, Section 7).
 */
export async function parseObeDocumentFile(file: File): Promise<ParsedDocumentPreview> {
  validateUploadedFileSecurity(file);
  const lower = file.name.toLowerCase();
  const warnings: string[] = [];

  if (lower.endsWith(".xlsx")) {
    const XLSX = await import("xlsx");
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: "array" });
    const sheetsText: string[] = [];

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
      const nonEmptyRows = rows
        .map((row) =>
          (Array.isArray(row) ? row : [])
            .map((cell) => String(cell ?? "").trim())
            .filter(Boolean)
            .join(" | ")
        )
        .filter(Boolean);
      if (nonEmptyRows.length > 0) {
        sheetsText.push(`--- Sheet ${sheetName} ---\n${nonEmptyRows.join("\n")}`);
      }
    }

    const rawText = sheetsText.join("\n\n").trim();
    if (!rawText) {
      throw new Error(`Tệp Excel "${file.name}" không có dữ liệu văn bản.`);
    }
    return {
      fileName: file.name,
      mimeType: file.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileSize: file.size,
      rawText,
      warnings,
    };
  }

  if (lower.endsWith(".pptx")) {
    const { default: JSZip } = await import("jszip");
    const buffer = await file.arrayBuffer();
    const zip = await JSZip.loadAsync(buffer);
    const slideFiles = Object.keys(zip.files)
      .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] || 0);
        const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] || 0);
        return na - nb;
      });

    const slidesText: string[] = [];
    for (let i = 0; i < slideFiles.length; i++) {
      const xml = await zip.files[slideFiles[i]].async("string");
      const textParts = Array.from(xml.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g))
        .map((m) =>
          m[1]
            .replace(/&amp;/g, "&")
            .replace(/&lt;/g, "<")
            .replace(/&gt;/g, ">")
            .replace(/&quot;/g, '"')
            .trim()
        )
        .filter(Boolean);
      if (textParts.length > 0) {
        slidesText.push(`--- Slide ${i + 1} ---\n${textParts.join(" ")}`);
      }
    }

    const rawText = slidesText.join("\n\n").trim();
    if (!rawText) {
      throw new Error(`Không trích xuất được nội dung chữ từ tệp PPTX "${file.name}".`);
    }
    return {
      fileName: file.name,
      mimeType:
        file.type ||
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      fileSize: file.size,
      rawText,
      warnings,
    };
  }

  const rawText = await extractTextFromUploadedFile(file);
  return {
    fileName: file.name,
    mimeType: file.type || "application/octet-stream",
    fileSize: file.size,
    rawText,
    warnings,
  };
}

/**
 * Trích xuất PLO thủ công/regex khi chưa cấu hình AI (hoặc chạy preview tức thì trước khi nhờ AI).
 * Không bịa nội dung — chỉ lấy các dòng khớp mẫu PLO nguyên văn.
 */
export function heuristicExtractPlosFromText(
  rawText: string,
  fileName?: string
): Array<Pick<ProgramOutcome, "code" | "description" | "category" | "sourceRef" | "origin">> {
  const results: Array<
    Pick<ProgramOutcome, "code" | "description" | "category" | "sourceRef" | "origin">
  > = [];
  const seen = new Set<string>();
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  let currentPage = "Mục 1";

  for (const line of lines) {
    const trimmed = line.trim();
    const pageMatch = trimmed.match(/^---\s*(Trang\s+\d+|Sheet\s+[^-]+)\s*---$/i);
    if (pageMatch) {
      currentPage = pageMatch[1];
      continue;
    }

    const match = trimmed.match(/^(PLO\s*[\d.]+)\s*[:|\-–]\s*(.+)$/i);
    if (match) {
      const code = match[1].replace(/\s+/g, "").toUpperCase();
      const desc = match[2].trim();
      if (!seen.has(code) && desc.length >= 6) {
        seen.add(code);
        const lower = desc.toLowerCase();
        let category: PloCategory = "";
        if (lower.includes("kiến thức") || lower.includes("nguyên lý")) {
          category = "knowledge";
        } else if (lower.includes("kỹ năng") || lower.includes("thiết kế") || lower.includes("thực hiện")) {
          category = "skill";
        } else if (lower.includes("đạo đức") || lower.includes("thái độ") || lower.includes("trách nhiệm")) {
          category = "attitude";
        }
        results.push({
          code,
          description: desc,
          category,
          sourceRef: {
            sourceId: "import_preview",
            fileName: fileName || "Văn bản nhập",
            pageOrSection: currentPage,
          },
          origin: "extracted",
        });
      }
    }
  }
  return results;
}

/**
 * Trích xuất CLO và chương mục bằng regex không cần AI (giữ nguyên văn, đánh dấu trường thiếu).
 */
export function heuristicExtractCourseFromText(
  rawText: string,
  fileName?: string
): {
  clos: Array<Pick<CourseOutcome, "code" | "description" | "bloomLevel" | "expectedEvidence" | "sourceRef" | "origin">>;
  chapters: string[];
  missingWarnings: string[];
} {
  const clos: Array<
    Pick<
      CourseOutcome,
      "code" | "description" | "bloomLevel" | "expectedEvidence" | "sourceRef" | "origin"
    >
  > = [];
  const chapters: string[] = [];
  const seenClo = new Set<string>();
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  let currentPage = "Mục 1";

  for (const line of lines) {
    const trimmed = line.trim();
    const pageMatch = trimmed.match(/^---\s*(Trang\s+\d+|Sheet\s+[^-]+)\s*---$/i);
    if (pageMatch) {
      currentPage = pageMatch[1];
      continue;
    }

    const cloMatch = trimmed.match(/^(CLO\s*[\d.]+)\s*[:|\-–]\s*(.+)$/i);
    if (cloMatch) {
      const code = cloMatch[1].replace(/\s+/g, "").toUpperCase();
      const desc = cloMatch[2].trim();
      if (!seenClo.has(code) && desc.length >= 5) {
        seenClo.add(code);
        clos.push({
          code,
          description: desc,
          bloomLevel: "",
          expectedEvidence: "",
          sourceRef: {
            sourceId: "syllabus_preview",
            fileName: fileName || "Đề cương nhập",
            pageOrSection: currentPage,
          },
          origin: "extracted",
        });
      }
    }

    if (/^(Chương|Bài)\s+\d+\s*[:.\-–]/i.test(trimmed) && trimmed.length <= 130) {
      chapters.push(trimmed);
    }
  }

  const missingWarnings: string[] = [];
  if (clos.length === 0) {
    missingWarnings.push("Chưa tự động nhận diện được dòng CLO theo định dạng 'CLO1: ...' — cần nhập tay hoặc dùng AI trích xuất.");
  }
  if (chapters.length === 0) {
    missingWarnings.push("Chưa tự động nhận diện danh mục Chương/Bài — vui lòng kiểm tra và bổ sung thủ công.");
  }
  return { clos, chapters, missingWarnings };
}
