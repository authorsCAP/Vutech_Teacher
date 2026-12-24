import type {
  ApprovedArtifactItem,
  ArtifactFormatKey,
  DigitalMaterial,
  LessonDiffEntry,
  LessonRefineScope,
  LessonReviewStatus,
  LessonSection,
} from "../types/vutech";
import { stripTemplateMarkers } from "./fileReader";

export function buildTemplateId(source: "upload" | "ai" = "upload"): string {
  return `tpl_${source}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getActiveTemplateDisplayName(
  templateData?: { source?: "upload" | "ai"; fileName?: string } | null
): string {
  if (!templateData) return "";
  const cleanName = (templateData.fileName || "").trim();
  if (cleanName) return cleanName;
  return templateData.source === "ai"
    ? "Mẫu thiết kế AI VUTECH"
    : "Mẫu bài giảng VUTECH hiện hành";
}

export function getLessonVersionLabel(mat: DigitalMaterial): string {
  if (mat.versionLabel && /^v?\d+\.\d+$/i.test(mat.versionLabel.trim())) {
    return mat.versionLabel.startsWith("v")
      ? mat.versionLabel.trim()
      : `v${mat.versionLabel.trim()}`;
  }
  const major = Math.max(1, Math.floor(Number(mat.version) || 1));
  return `v${major}.0`;
}

export function getLessonStatus(mat: DigitalMaterial): LessonReviewStatus {
  if (mat.status === "Draft" || mat.status === "In Review" || mat.status === "Approved") {
    return mat.status;
  }
  return "Draft";
}

export function getLessonStatusVi(status: LessonReviewStatus): string {
  switch (status) {
    case "Approved":
      return "Đã duyệt";
    case "In Review":
      return "Đang duyệt";
    default:
      return "Bản nháp";
  }
}

export function getLessonShortId(mat: DigitalMaterial): string {
  const cleanCode = (mat.courseCode || "BG").replace(/\s+/g, "").toUpperCase();
  const tail = (mat.id || "").slice(-4).toUpperCase();
  return `${cleanCode}-${tail || "0001"}`;
}

export function incrementVersionLabel(
  currentLabel: string,
  kind: "minor" | "major"
): string {
  const match = currentLabel.replace(/^v/i, "").match(/^(\d+)(?:\.(\d+))?$/);
  const major = match ? Number(match[1]) : 1;
  const minor = match && match[2] !== undefined ? Number(match[2]) : 0;
  if (kind === "major") {
    return `v${major + 1}.0`;
  }
  return `v${major}.${minor + 1}`;
}

export function parseSectionMinutes(raw?: string): number {
  if (!raw) return 0;
  const m = String(raw).match(/(\d+(?:[.,]\d+)?)/);
  if (!m) return 0;
  const num = Number(m[1].replace(",", "."));
  return Number.isFinite(num) && num > 0 ? num : 0;
}

export function estimateTotalLessonMinutes(mat: DigitalMaterial): number {
  const secTotal = (mat.lessonSections || []).reduce(
    (sum, s) => sum + parseSectionMinutes(s.durationMinutes),
    0
  );
  if (secTotal > 0) return Math.round(secTotal);
  const paceTotal = (mat.pacing || []).reduce(
    (sum, p) => sum + parseSectionMinutes(p.durationMinutes),
    0
  );
  if (paceTotal > 0) return Math.round(paceTotal);
  return mat.expectedDurationMinutes || 0;
}

export interface EditableLessonBlock {
  id: string;
  group: "Header" | "Mục tiêu" | "Khởi động" | "Nội dung chính" | "Hoạt động tương tác" | "Tổng kết" | "Speaker Notes";
  label: string;
  sectionIndex?: number;
  durationMinutes?: string;
  text: string;
}

function classifySectionGroup(
  sec: LessonSection,
  idx: number,
  total: number
): "Khởi động" | "Nội dung chính" | "Hoạt động tương tác" | "Tổng kết" {
  if (sec.sectionType === "warmup") return "Khởi động";
  if (sec.sectionType === "activity") return "Hoạt động tương tác";
  if (sec.sectionType === "summary") return "Tổng kết";
  if (sec.sectionType === "main") return "Nội dung chính";
  const h = (sec.heading || "").toLowerCase();
  if (/khởi động|dẫn nhập|mở đầu/i.test(h) || idx === 0) return "Khởi động";
  if (/tổng kết|kết luận|dặn dò/i.test(h) || idx === total - 1) return "Tổng kết";
  if (/hoạt động|tương tác|bài tập|thảo luận|thực hành/i.test(h)) {
    return "Hoạt động tương tác";
  }
  return "Nội dung chính";
}

export function formatSectionEditableText(sec: LessonSection): string {
  const parts: string[] = [];
  if (sec.heading?.trim()) parts.push(`Tiêu đề: ${sec.heading.trim()}`);
  if (sec.durationMinutes?.trim()) {
    parts.push(`Thời lượng: ${sec.durationMinutes.trim()}`);
  }
  if (sec.content?.trim()) parts.push(sec.content.trim());
  if (sec.examples?.trim()) {
    parts.push(`Ví dụ minh họa:\n${sec.examples.trim()}`);
  }
  if (sec.keyTakeaways && sec.keyTakeaways.length > 0) {
    parts.push(
      `Kiến thức – Kỹ năng – Thái độ (CLO):\n${sec.keyTakeaways
        .map((k) => `• ${k}`)
        .join("\n")}`
    );
  }
  return parts.join("\n\n");
}

export function buildEditableLessonBlocks(
  mat: DigitalMaterial
): EditableLessonBlock[] {
  const blocks: EditableLessonBlock[] = [
    {
      id: "header",
      group: "Header",
      label: "Header (Tiêu đề & Thông tin bài giảng)",
      text: `${mat.lessonTitle}\nHọc phần: ${mat.courseCode} — ${mat.courseName} (${mat.credits} TC · ${mat.faculty})${
        mat.periods ? `\nThời lượng lịch trình: ${mat.periods}` : ""
      }${mat.scheduleDate ? ` · Ngày dạy: ${mat.scheduleDate}` : ""}`,
    },
    {
      id: "objectives",
      group: "Mục tiêu",
      label: "Mục tiêu bài học (CLO / Bloom)",
      text: (mat.lessonObjectives || []).join("\n"),
    },
  ];

  const total = (mat.lessonSections || []).length;
  (mat.lessonSections || []).forEach((sec, idx) => {
    const group = classifySectionGroup(sec, idx, total);
    blocks.push({
      id: `section_${idx}`,
      group,
      label: `${group} — ${idx + 1}. ${sec.heading}${
        sec.durationMinutes ? ` (${sec.durationMinutes})` : ""
      }`,
      sectionIndex: idx,
      durationMinutes: sec.durationMinutes,
      text: formatSectionEditableText(sec),
    });
  });

  const speakerNotesLines = (mat.lessonSections || []).map(
    (sec, idx) =>
      `[${idx + 1}. ${sec.heading}]\n${(sec.speakerNotes || "").trim() || "(Chưa có ghi chú lời giảng)"}`
  );
  blocks.push({
    id: "speaker_notes",
    group: "Speaker Notes",
    label: "Speaker Notes (Lời dẫn giảng viên)",
    text: speakerNotesLines.join("\n\n"),
  });

  return blocks;
}

export function normalizeTemplateHeading(raw: string): string {
  return stripTemplateMarkers(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export interface TemplateFidelityReport {
  passed: boolean;
  expectedCount: number;
  actualCount: number;
  missingHeadings: string[];
  extraHeadings: string[];
  orderMatched: boolean;
  summary: string;
}

export function verifyTemplateStructureFidelity(
  blocks: DigitalMaterial["templateAlignedBlocks"] | undefined,
  expectedHeadings: string[] | undefined
): TemplateFidelityReport {
  const cleanExpected = (expectedHeadings || [])
    .map((h) => stripTemplateMarkers(h || "").trim())
    .filter(Boolean);
  const actualBlocks = blocks || [];
  if (cleanExpected.length === 0) {
    return {
      passed: true,
      expectedCount: 0,
      actualCount: actualBlocks.length,
      missingHeadings: [],
      extraHeadings: [],
      orderMatched: true,
      summary: "Mẫu không có danh sách đề mục cố định.",
    };
  }

  const actualNorms = actualBlocks.map((b) =>
    normalizeTemplateHeading(b.heading || "")
  );
  const expectedNorms = cleanExpected.map(normalizeTemplateHeading);

  const missingHeadings: string[] = [];
  const matchedIndices: number[] = [];
  cleanExpected.forEach((expH, i) => {
    const expN = expectedNorms[i];
    const idx = actualNorms.findIndex(
      (actN) =>
        actN === expN ||
        (expN.length >= 6 && (actN.includes(expN) || expN.includes(actN)))
    );
    if (idx === -1) {
      missingHeadings.push(expH);
    } else {
      matchedIndices.push(idx);
    }
  });

  const extraHeadings = actualBlocks
    .filter((_, idx) => !matchedIndices.includes(idx))
    .map((b) => stripTemplateMarkers(b.heading || "").trim())
    .filter(Boolean);

  let orderMatched = true;
  for (let i = 1; i < matchedIndices.length; i++) {
    if (matchedIndices[i] < matchedIndices[i - 1]) {
      orderMatched = false;
      break;
    }
  }

  const passed =
    missingHeadings.length === 0 && extraHeadings.length === 0 && orderMatched;

  const summary = passed
    ? `Khớp 100% cấu trúc mẫu (${cleanExpected.length}/${cleanExpected.length} đề mục đúng tên và thứ tự).`
    : `Phát hiện lệch cấu trúc: thiếu ${missingHeadings.length} mục, thừa ${extraHeadings.length} mục${
        !orderMatched ? ", sai thứ tự" : ""
      }.`;

  return {
    passed,
    expectedCount: cleanExpected.length,
    actualCount: actualBlocks.length,
    missingHeadings,
    extraHeadings,
    orderMatched,
    summary,
  };
}

export function enforceTemplateLockOnBlocks(
  blocks: DigitalMaterial["templateAlignedBlocks"] | undefined,
  expectedHeadings: string[] | undefined,
  sections: LessonSection[]
): NonNullable<DigitalMaterial["templateAlignedBlocks"]> {
  const cleanExpected = (expectedHeadings || [])
    .map((h) => stripTemplateMarkers(h || "").trim())
    .filter(Boolean);
  const safeBlocks = (blocks || []).map((b) => ({
    ...b,
    heading: stripTemplateMarkers(b.heading || ""),
    paragraphs: (b.paragraphs || [])
      .map((p) => stripTemplateMarkers(String(p || "")))
      .filter(Boolean),
    tableHeaders: b.tableHeaders
      ? b.tableHeaders.map((h) => stripTemplateMarkers(String(h || "")))
      : undefined,
    tableRows: b.tableRows
      ? b.tableRows.map((r) =>
          Array.isArray(r) ? r.map((c) => stripTemplateMarkers(String(c || ""))) : []
        )
      : undefined,
  }));

  if (cleanExpected.length === 0) {
    return safeBlocks;
  }

  const usedBlockIndices = new Set<number>();
  const lockedBlocks: NonNullable<DigitalMaterial["templateAlignedBlocks"]> =
    cleanExpected.map((expHeading) => {
      const expNorm = normalizeTemplateHeading(expHeading);
      const matchIdx = safeBlocks.findIndex((b, idx) => {
        if (usedBlockIndices.has(idx)) return false;
        const bNorm = normalizeTemplateHeading(b.heading);
        return (
          bNorm === expNorm ||
          (expNorm.length >= 6 && (bNorm.includes(expNorm) || expNorm.includes(bNorm)))
        );
      });

      if (matchIdx !== -1) {
        usedBlockIndices.add(matchIdx);
        return {
          ...safeBlocks[matchIdx],
          heading: expHeading, // Lock exact original template heading text
        };
      }

      const lower = expHeading.toLowerCase();
      const guessedType: NonNullable<
        DigitalMaterial["templateAlignedBlocks"]
      >[number]["blockType"] = /lượng giá|đánh giá|câu hỏi|kiểm tra/i.test(lower)
        ? "assessment"
        : /tài liệu tham khảo|tham khảo/i.test(lower)
          ? "references"
          : /thông tin chung|học phần|giảng viên/i.test(lower)
            ? "info"
            : "section";

      return {
        heading: expHeading,
        blockType: guessedType,
        paragraphs: [],
      };
    });

  // Preserve any extra generated content strictly INSIDE the best-matching locked content slot (never create new headings)
  const leftoverParagraphs: string[] = [];
  safeBlocks.forEach((b, idx) => {
    if (!usedBlockIndices.has(idx) && b.paragraphs.length > 0) {
      leftoverParagraphs.push(...b.paragraphs);
    }
  });

  if (leftoverParagraphs.length > 0) {
    const contentSlotIdx = lockedBlocks.findIndex(
      (b) =>
        /nội dung|chi tiết|kiến thức|bài giảng/i.test(b.heading.toLowerCase()) &&
        !/mục tiêu|lượng giá|tham khảo|ánh xạ|tiến trình/i.test(
          b.heading.toLowerCase()
        )
    );
    const targetIdx = contentSlotIdx !== -1 ? contentSlotIdx : lockedBlocks.length - 1;
    if (targetIdx >= 0) {
      lockedBlocks[targetIdx] = {
        ...lockedBlocks[targetIdx],
        paragraphs: [...lockedBlocks[targetIdx].paragraphs, ...leftoverParagraphs],
      };
    }
  }

  // Ensure main content slot holds full sections if currently empty/short
  const mainSlotIdx = lockedBlocks.findIndex(
    (b) =>
      /nội dung|chi tiết|kiến thức|bài giảng/i.test(b.heading.toLowerCase()) &&
      !/mục tiêu|lượng giá|tham khảo|ánh xạ|tiến trình/i.test(
        b.heading.toLowerCase()
      )
  );
  if (mainSlotIdx !== -1 && sections.length > 0) {
    const existingLen = lockedBlocks[mainSlotIdx].paragraphs.join("\n").length;
    if (existingLen < 350) {
      const secParagraphs: string[] = [];
      sections.forEach((sec, idx) => {
        secParagraphs.push(
          `${idx + 1}. ${sec.heading}${sec.durationMinutes ? ` (${sec.durationMinutes})` : ""}`
        );
        if (sec.content?.trim()) secParagraphs.push(sec.content.trim());
        if (sec.examples?.trim()) {
          secParagraphs.push(`Ví dụ minh họa:\n${sec.examples.trim()}`);
        }
        if (sec.keyTakeaways && sec.keyTakeaways.length > 0) {
          secParagraphs.push(
            `Kiến thức – Kỹ năng – Thái độ cần đạt (CLO):\n${sec.keyTakeaways
              .map((k) => `• ${k}`)
              .join("\n")}`
          );
        }
      });
      lockedBlocks[mainSlotIdx] = {
        ...lockedBlocks[mainSlotIdx],
        paragraphs: secParagraphs,
      };
    }
  }

  return lockedBlocks;
}

export function syncTemplateBlocksFromSections(
  material: DigitalMaterial
): DigitalMaterial["templateAlignedBlocks"] {
  if (!material.templateAlignedBlocks || material.templateAlignedBlocks.length === 0) {
    return material.templateAlignedBlocks;
  }
  const sectionParagraphs: string[] = [];
  material.lessonSections.forEach((sec, idx) => {
    sectionParagraphs.push(
      `${idx + 1}. ${sec.heading}${sec.durationMinutes ? ` (${sec.durationMinutes})` : ""}`
    );
    if (sec.content?.trim()) sectionParagraphs.push(sec.content.trim());
    if (sec.examples?.trim()) {
      sectionParagraphs.push(`Ví dụ minh họa:\n${sec.examples.trim()}`);
    }
    if (sec.keyTakeaways && sec.keyTakeaways.length > 0) {
      sectionParagraphs.push(
        `Kiến thức – Kỹ năng – Thái độ cần đạt (CLO):\n${sec.keyTakeaways
          .map((k) => `• ${k}`)
          .join("\n")}`
      );
    }
    if (sec.slideContent?.trim()) {
      sectionParagraphs.push(`Gợi ý hiển thị trên Slide:\n${sec.slideContent.trim()}`);
    }
    if (sec.speakerNotes?.trim()) {
      sectionParagraphs.push(
        `Ghi chú giảng viên (Speaker Notes):\n${sec.speakerNotes.trim()}`
      );
    }
  });

  return material.templateAlignedBlocks.map((b) => {
    // Keep heading, blockType, tableHeaders, and order 100% locked
    const lockedHeading = b.heading;
    const h = stripTemplateMarkers(lockedHeading || "").toLowerCase();
    const isContent =
      /nội dung|chi tiết|kiến thức|bài giảng/i.test(h) &&
      !/mục tiêu|lượng giá|đánh giá|tham khảo|ánh xạ|tiến trình|câu hỏi|kiểm tra/i.test(
        h
      );
    if (isContent && material.lessonSections.length > 0 && !material.usedUploadedTemplate) {
      return {
        ...b,
        heading: lockedHeading,
        paragraphs: sectionParagraphs,
      };
    }
    if (
      /mục tiêu/i.test(h) &&
      (!b.tableRows || b.tableRows.length === 0) &&
      !material.usedUploadedTemplate
    ) {
      return {
        ...b,
        heading: lockedHeading,
        paragraphs: [...material.lessonObjectives],
      };
    }
    return {
      ...b,
      heading: lockedHeading,
      paragraphs: (b.paragraphs || [])
        .map((p) => stripTemplateMarkers(String(p || "")))
        .filter(Boolean),
    };
  });
}

export function computeMaterialDiffs(
  before: DigitalMaterial,
  after: DigitalMaterial
): LessonDiffEntry[] {
  const diffs: LessonDiffEntry[] = [];

  if (before.lessonTitle !== after.lessonTitle) {
    diffs.push({
      blockId: "header",
      blockLabel: "Header (Tiêu đề bài giảng)",
      before: before.lessonTitle,
      after: after.lessonTitle,
    });
  }

  const objBefore = (before.lessonObjectives || []).join("\n");
  const objAfter = (after.lessonObjectives || []).join("\n");
  if (objBefore !== objAfter) {
    diffs.push({
      blockId: "objectives",
      blockLabel: "Mục tiêu bài học",
      before: objBefore,
      after: objAfter,
    });
  }

  const maxLen = Math.max(
    before.lessonSections?.length || 0,
    after.lessonSections?.length || 0
  );
  const notesChangedBefore: string[] = [];
  const notesChangedAfter: string[] = [];

  for (let i = 0; i < maxLen; i++) {
    const sb = before.lessonSections?.[i];
    const sa = after.lessonSections?.[i];
    if (!sb && sa) {
      diffs.push({
        blockId: `section_${i}`,
        blockLabel: `${i + 1}. ${sa.heading} (Mục mới)`,
        before: "(Chưa có)",
        after: formatSectionEditableText(sa),
      });
      continue;
    }
    if (sb && !sa) {
      diffs.push({
        blockId: `section_${i}`,
        blockLabel: `${i + 1}. ${sb.heading} (Đã xóa)`,
        before: formatSectionEditableText(sb),
        after: "(Đã xóa)",
      });
      continue;
    }
    if (sb && sa) {
      const tb = formatSectionEditableText(sb);
      const ta = formatSectionEditableText(sa);
      if (tb !== ta) {
        diffs.push({
          blockId: `section_${i}`,
          blockLabel: `${i + 1}. ${sa.heading}`,
          before: tb,
          after: ta,
        });
      }
      if ((sb.speakerNotes || "") !== (sa.speakerNotes || "")) {
        notesChangedBefore.push(`[${i + 1}. ${sb.heading}] ${sb.speakerNotes || "(trống)"}`);
        notesChangedAfter.push(`[${i + 1}. ${sa.heading}] ${sa.speakerNotes || "(trống)"}`);
      }
    }
  }

  if (notesChangedBefore.length > 0) {
    diffs.push({
      blockId: "speaker_notes",
      blockLabel: "Speaker Notes (Lời dẫn giảng viên)",
      before: notesChangedBefore.join("\n"),
      after: notesChangedAfter.join("\n"),
    });
  }

  return diffs;
}

export function getScopeLabelVi(
  scope: LessonRefineScope,
  blockLabel?: string
): string {
  if (scope === "selected_text") return "Văn bản bôi đen";
  if (scope === "specific_section") {
    return blockLabel ? `Khối: ${blockLabel}` : "Khối cụ thể";
  }
  return "Toàn bài giảng";
}

function toSafeArtifactBaseName(lessonTitle: string): string {
  const noAccent = lessonTitle
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
  const words = noAccent
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  return (words.join("") || "BaiGiangVUTECH").slice(0, 64);
}

export function buildApprovedFileName(
  lessonTitle: string,
  format: ArtifactFormatKey,
  versionNumber: number
): string {
  return `${toSafeArtifactBaseName(lessonTitle)}_V.${versionNumber}.${format}`;
}

export function getFormatDraftVersion(
  mat: DigitalMaterial,
  format: ArtifactFormatKey
): number {
  const v = mat.formatVersions?.[format];
  if (typeof v === "number" && Number.isFinite(v) && v >= 1) {
    return Math.floor(v);
  }
  return Math.max(1, getNextApprovedVersionNumber(mat, format) - 1 || 1);
}

export function getFormatDraftStatus(
  mat: DigitalMaterial,
  format: ArtifactFormatKey
): "Bản nháp" | "Đang sửa" {
  return mat.formatStatuses?.[format] || "Bản nháp";
}

export function getNextApprovedVersionNumber(
  mat: DigitalMaterial,
  format: ArtifactFormatKey
): number {
  const existing = (mat.approvedArtifacts || []).filter(
    (a) => a.format === format
  );
  if (existing.length === 0) return 1;
  const maxV = existing.reduce((m, item) => Math.max(m, item.versionNumber || 0), 0);
  return maxV + 1;
}

export function getAvailableArtifactFormats(
  mat: DigitalMaterial
): ArtifactFormatKey[] {
  const set = new Set<ArtifactFormatKey>();
  set.add("docx");
  (mat.generatedFormats || []).forEach((f) => {
    if (f === "docx" || f === "pptx" || f === "mp3" || f === "mp4") {
      set.add(f);
    }
  });
  if (mat.slides && mat.slides.length > 0) set.add("pptx");
  if (mat.audioDataUrl || mat.audioScript?.trim()) set.add("mp3");
  if (mat.videoDataUrl || (mat.videoScenes && mat.videoScenes.length > 0)) {
    set.add("mp4");
  }
  return (["docx", "pptx", "mp3", "mp4"] as ArtifactFormatKey[]).filter((f) =>
    set.has(f)
  );
}

export function createApprovedArtifactSnapshot(
  mat: DigitalMaterial,
  format: ArtifactFormatKey,
  summary?: string
): ApprovedArtifactItem {
  const versionNumber = getNextApprovedVersionNumber(mat, format);
  const base: ApprovedArtifactItem = {
    id: `apr_${format}_v${versionNumber}_${Date.now()}`,
    format,
    versionNumber,
    fileName: buildApprovedFileName(mat.lessonTitle, format, versionNumber),
    approvedAt: Date.now(),
    summary: summary || `Đã duyệt xuất bản V.${versionNumber}`,
    appliedTemplateName:
      mat.templateFileName?.trim() ||
      (mat.usedUploadedTemplate ? "Mẫu bài giảng đã tải lên" : "Mẫu thiết kế AI VUTECH"),
    lessonTitle: mat.lessonTitle,
  };

  if (format === "docx") {
    base.lessonObjectives = [...(mat.lessonObjectives || [])];
    base.lessonSections = (mat.lessonSections || []).map((s) => ({
      ...s,
      keyTakeaways: s.keyTakeaways ? [...s.keyTakeaways] : undefined,
    }));
    base.templateAlignedBlocks = mat.templateAlignedBlocks
      ? mat.templateAlignedBlocks.map((b) => ({
          ...b,
          paragraphs: [...(b.paragraphs || [])],
          tableHeaders: b.tableHeaders ? [...b.tableHeaders] : undefined,
          tableRows: b.tableRows ? b.tableRows.map((r) => [...r]) : undefined,
        }))
      : undefined;
    base.templatePlaceholderFills = mat.templatePlaceholderFills
      ? { ...mat.templatePlaceholderFills }
      : undefined;
    base.references = [...(mat.references || [])];
    base.assessments = mat.assessments;
    base.mappings = mat.mappings;
    base.pacing = mat.pacing;
  } else if (format === "pptx") {
    base.slides = (mat.slides || []).map((sl) => ({
      ...sl,
      bullets: [...(sl.bullets || [])],
    }));
  } else if (format === "mp3") {
    base.audioScript = mat.audioScript;
    base.audioDataUrl = mat.audioDataUrl;
    base.audioMimeType = mat.audioMimeType;
  } else if (format === "mp4") {
    base.videoScenes = (mat.videoScenes || []).map((sc) => ({ ...sc }));
    base.videoDataUrl = mat.videoDataUrl;
    base.videoMimeType = mat.videoMimeType;
  }

  return base;
}

export function hydrateMaterialFromApprovedSnapshot(
  mat: DigitalMaterial,
  snapshot: ApprovedArtifactItem
): DigitalMaterial {
  return {
    ...mat,
    lessonTitle: snapshot.lessonTitle || mat.lessonTitle,
    lessonObjectives: snapshot.lessonObjectives ?? mat.lessonObjectives,
    lessonSections: snapshot.lessonSections ?? mat.lessonSections,
    templateAlignedBlocks:
      snapshot.templateAlignedBlocks ?? mat.templateAlignedBlocks,
    templatePlaceholderFills:
      snapshot.templatePlaceholderFills ?? mat.templatePlaceholderFills,
    references: snapshot.references ?? mat.references,
    assessments: snapshot.assessments ?? mat.assessments,
    mappings: snapshot.mappings ?? mat.mappings,
    pacing: snapshot.pacing ?? mat.pacing,
    slides: snapshot.slides ?? mat.slides,
    audioScript: snapshot.audioScript ?? mat.audioScript,
    audioDataUrl: snapshot.audioDataUrl ?? mat.audioDataUrl,
    audioMimeType: snapshot.audioMimeType ?? mat.audioMimeType,
    videoScenes: snapshot.videoScenes ?? mat.videoScenes,
    videoDataUrl: snapshot.videoDataUrl ?? mat.videoDataUrl,
    videoMimeType: snapshot.videoMimeType ?? mat.videoMimeType,
  };
}

