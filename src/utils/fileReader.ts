import type { TemplatePlaceholderSlot } from "../types/vutech";
import { extractTemplatePlaceholderSlots } from "./templatePlaceholders";

let workerConfigured = false;

async function loadPdfJs() {
  const pdfjsLib = await import("pdfjs-dist");
  if (!workerConfigured) {
    try {
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url
      ).toString();
      workerConfigured = true;
    } catch {
      // Fallback if worker URL cannot be resolved in current bundler
    }
  }
  return pdfjsLib;
}

export async function extractTextFromUploadedFile(file: File): Promise<string> {
  const nameLower = file.name.toLowerCase();

  if (
    nameLower.endsWith(".txt") ||
    nameLower.endsWith(".md") ||
    nameLower.endsWith(".csv") ||
    file.type.startsWith("text/")
  ) {
    const content = (await file.text()).trim();
    if (!content) {
      throw new Error(`Tệp "${file.name}" không có nội dung văn bản.`);
    }
    return content;
  }

  if (nameLower.endsWith(".docx")) {
    const arrayBuffer = await file.arrayBuffer();
    let structured = "";
    try {
      structured = await extractDocxStructuredOutline(arrayBuffer);
    } catch {
      structured = "";
    }
    if (structured) {
      return structured;
    }
    const { default: mammoth } = await import("mammoth");
    const result = await mammoth.extractRawText({ arrayBuffer });
    const text = (result.value || "").trim();
    if (!text) {
      throw new Error(
        `Không trích xuất được văn bản từ tệp Word "${file.name}". Vui lòng kiểm tra tệp có phải định dạng .docx hợp lệ không.`
      );
    }
    return text;
  }

  if (nameLower.endsWith(".pdf")) {
    const pdfjsLib = await loadPdfJs();
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
    const pdf = await loadingTask.promise;
    const pages: string[] = [];

    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const textContent = await page.getTextContent();
      const pageLines = textContent.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (pageLines) {
        pages.push(`--- Trang ${pageNum} ---\n${pageLines}`);
      }
    }

    const fullText = pages.join("\n\n").trim();
    if (!fullText) {
      throw new Error(
        `Tệp PDF "${file.name}" không chứa lớp văn bản (có thể là PDF dạng ảnh scan). Thầy/Cô vui lòng dùng tệp PDF có chữ hoặc dán nội dung trực tiếp.`
      );
    }
    return fullText;
  }

  throw new Error(
    `Định dạng tệp "${file.name}" chưa được hỗ trợ. Hệ thống hỗ trợ .pdf, .docx và .txt.`
  );
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function isInternalTemplateMarker(line: string): boolean {
  const trimmed = line.trim();
  return (
    /^\[(?:BẢNG BIỂU TRONG MẪU|BẢNG TRONG MẪU|BẢNG BIỂU|TABLE IN TEMPLATE)[^\]]*\]$/i.test(
      trimmed
    ) || /^\[[^\]]{3,80}\]$/.test(trimmed)
  );
}

export function stripTemplateMarkers(text: string): string {
  if (!text) return "";
  return text
    .replace(
      /\[(?:BẢNG BIỂU TRONG MẪU|BẢNG TRONG MẪU|TABLE IN TEMPLATE|ĐIỀN NỘI DUNG|NỘI DUNG MẪU|CHỖ TRỐNG)\]/gi,
      ""
    )
    .replace(
      /\s*\[(?:Tài liệu chính|Tài liệu tham khảo|Tài liệu phụ|Tài liệu gốc|Giáo trình chính|Giáo trình|Đề cương|Ý tưởng GV|Ý tưởng giảng viên|Kịch bản GV|lecturer_prompt|primary_docs|reference_docs|Nguồn\s*:[^\]]*)\]/gi,
      ""
    )
    .replace(/[ \t]+([.,;:!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function stripTechnicalTemplateMarkersOnly(text: string): string {
  if (!text) return "";
  return text
    .replace(
      /\[(?:BẢNG BIỂU TRONG MẪU|BẢNG TRONG MẪU|TABLE IN TEMPLATE)\]/gi,
      ""
    )
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractTemplateHeadings(templateText: string): string[] {
  const lines = templateText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const headings: string[] = [];
  for (const line of lines) {
    if (line.length > 140) continue;
    if (line.startsWith("|") || isInternalTemplateMarker(line)) continue;
    const looksLikeHeading =
      /^([IVXLC]+\.|[0-9]+\.|[0-9]+\.[0-9]+|PHẦN|CHƯƠNG|MỤC|BÀI)\b/i.test(line) ||
      (line.length >= 5 &&
        line.length <= 90 &&
        line === line.toUpperCase() &&
        /[A-ZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÈÉẺẼẸÊẾỀỂỄỆÌÍỈĨỊÒÓỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÙÚỦŨỤƯỨỪỬỮỰỲÝỶỸỴ]/.test(
          line
        ));
    if (looksLikeHeading && !headings.includes(line)) {
      headings.push(line);
    }
  }
  return headings.slice(0, 24);
}

async function extractDocxStructuredOutline(arrayBuffer: ArrayBuffer): Promise<string> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(arrayBuffer);
  const docXmlFile = zip.file("word/document.xml");
  if (!docXmlFile) {
    throw new Error("Thiếu word/document.xml trong tệp .docx.");
  }
  const xmlText = await docXmlFile.async("string");
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, "application/xml");
  const body = xmlDoc.getElementsByTagName("w:body")[0];
  if (!body) {
    return "";
  }

  const lines: string[] = [];
  const children = Array.from(body.childNodes);

  const readParagraphText = (pEl: Element): string => {
    const texts = Array.from(pEl.getElementsByTagName("w:t")).map(
      (t) => t.textContent || ""
    );
    return texts.join("").replace(/\s+/g, " ").trim();
  };

  // Đọc thêm header/footer nếu chứa ký hiệu [...] / {{...}} để AI nắm đủ ngữ cảnh điền
  const hfNames = Object.keys(zip.files)
    .filter((name) => /^word\/(header|footer)\d*\.xml$/i.test(name))
    .sort();
  for (const hfName of hfNames) {
    const hfFile = zip.file(hfName);
    if (!hfFile) continue;
    try {
      const hfDoc = parser.parseFromString(await hfFile.async("string"), "application/xml");
      const hfParas = Array.from(hfDoc.getElementsByTagName("w:p"));
      for (const p of hfParas) {
        const txt = readParagraphText(p);
        if (txt && (/\[[^\]]{1,300}\]|\{\{[^}]+\}\}/.test(txt))) {
          lines.push(txt);
        }
      }
    } catch {
      // ignore malformed header/footer
    }
  }

  for (const node of children) {
    if (node.nodeType !== 1) continue;
    const el = node as Element;
    if (el.tagName === "w:p") {
      const pText = readParagraphText(el);
      if (pText) lines.push(pText);
    } else if (el.tagName === "w:tbl") {
      const rows = Array.from(el.getElementsByTagName("w:tr"));
      if (rows.length > 0) {
        if (lines.length > 0 && lines[lines.length - 1] !== "") {
          lines.push("");
        }
        for (const tr of rows) {
          const cells = Array.from(tr.getElementsByTagName("w:tc")).map((tc) => {
            const ps = Array.from(tc.getElementsByTagName("w:p"))
              .map(readParagraphText)
              .filter(Boolean);
            return ps.join(" / ");
          });
          if (cells.some(Boolean)) {
            lines.push(`| ${cells.join(" | ")} |`);
          }
        }
        lines.push("");
      }
    }
  }

  return lines.join("\n").trim();
}

export async function readUploadedTemplateFile(file: File): Promise<{
  content: string;
  originalDocxBase64?: string;
  detectedHeadings: string[];
  detectedPlaceholders: TemplatePlaceholderSlot[];
}> {
  const nameLower = file.name.toLowerCase();

  if (nameLower.endsWith(".docx")) {
    const arrayBuffer = await file.arrayBuffer();
    const originalDocxBase64 = arrayBufferToBase64(arrayBuffer);

    let structuredText = "";
    try {
      structuredText = await extractDocxStructuredOutline(arrayBuffer);
    } catch {
      structuredText = "";
    }

    if (!structuredText) {
      const { default: mammoth } = await import("mammoth");
      const result = await mammoth.extractRawText({ arrayBuffer });
      structuredText = (result.value || "").trim();
    }

    if (!structuredText) {
      throw new Error(
        `Không đọc được cấu trúc từ tệp mẫu "${file.name}". Vui lòng kiểm tra tệp .docx có hợp lệ không.`
      );
    }

    return {
      content: structuredText,
      originalDocxBase64,
      detectedHeadings: extractTemplateHeadings(structuredText),
      detectedPlaceholders: extractTemplatePlaceholderSlots(structuredText),
    };
  }

  const content = await extractTextFromUploadedFile(file);
  return {
    content,
    detectedHeadings: extractTemplateHeadings(content),
    detectedPlaceholders: extractTemplatePlaceholderSlots(content),
  };
}
