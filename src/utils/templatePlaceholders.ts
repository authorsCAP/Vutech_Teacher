import type {
  DigitalMaterial,
  TemplateAlignedBlock,
  TemplatePlaceholderSlot,
} from "../types/vutech";

export interface MatchedPlaceholderSpan {
  rawMarker: string;
  hintText: string;
  start: number;
  end: number;
  isEllipsis: boolean;
  isDoubleBrace: boolean;
}

const BARE_ELLIPSIS_REGEX = /^(?:\.{2,}|…+|_+|-+|\s*\.{2,}\s*|\s*…+\s*)$/;
const MATH_OR_CODE_INDEX_REGEX = /^[0-9+\-*/,\sijknxy:;()]+$/i;
const NUMERIC_CITATION_REGEX = /^\d+(?:\s*[-–,]\s*\d+)*$/;
const SPECIFIC_CURRICULUM_CODE_REGEX = /^(?:CLO|PLO|PI|KB|LO|CĐR)[\s\-_.]?\d+[a-z]?$/i;
const VERSION_TAG_REGEX = /^v\.?\d+(?:\.\d+)*$/i;

/**
 * Xác định nội dung bên trong cặp ngoặc vuông `[...]` có phải là chỗ trống / gợi ý cần AI điền hay không.
 * Hỗ trợ cả ký hiệu trơn `[...]`, `[…]` lẫn gợi ý mô tả dài tới 300 ký tự,
 * đồng thời giữ nguyên chỉ số mảng `[0]`, `[i]`, trích dẫn `[1]`, mã `[CLO1]`, `[PLO2]`.
 */
export function isTemplateBracketPlaceholder(rawInner: string): boolean {
  const inner = String(rawInner || "").trim();
  if (!inner || inner.length > 300) return false;
  if (BARE_ELLIPSIS_REGEX.test(inner)) return true;
  if (inner.length < 2) return false;
  if (MATH_OR_CODE_INDEX_REGEX.test(inner)) return false;
  if (NUMERIC_CITATION_REGEX.test(inner)) return false;
  if (SPECIFIC_CURRICULUM_CODE_REGEX.test(inner)) return false;
  if (VERSION_TAG_REGEX.test(inner)) return false;
  // Bỏ qua các thẻ trạng thái ngắn 1 từ thuần in hoa kiểu [OK], [PASS], [YES], [NO]
  if (/^(?:OK|PASS|FAIL|YES|NO|TBD|WIP|DONE)$/i.test(inner)) return false;
  return true;
}

export function normalizePlaceholderLookupKey(raw: string): string {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(
      /^(?:goi\s*y|huong\s*dan|ghi\s*chu|dien|nhap|ghi\s*ro|ghi|neu|liet\s*ke|mo\s*ta|trinh\s*bay|bo\s*sung|viet)\s*[:\-–]?\s*/i,
      ""
    )
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Tìm tất cả vị trí placeholder `{{...}}` và `[...]` trong một dòng / đoạn văn bản.
 */
export function findPlaceholdersInLine(line: string): MatchedPlaceholderSpan[] {
  if (!line || (!line.includes("[") && !line.includes("{{"))) return [];
  const spans: MatchedPlaceholderSpan[] = [];
  const pattern = /\{\{\s*([^}]{1,200}?)\s*\}\}|\[\s*([^\]]{1,300}?)\s*\]/g;
  let m: RegExpExecArray | null;

  while ((m = pattern.exec(line)) !== null) {
    const rawMarker = m[0];
    const isDoubleBrace = m[1] !== undefined;
    // Bỏ qua cú pháp truy cập mảng/từ điển trong mã nguồn (VD: arr[studentName], dict[key])
    if (!isDoubleBrace && m.index > 0 && /[A-Za-z0-9_)\]]/.test(line[m.index - 1])) {
      continue;
    }
    const hintText = String(isDoubleBrace ? m[1] : m[2] || "").trim();
    if (!isDoubleBrace && !isTemplateBracketPlaceholder(hintText)) {
      continue;
    }
    spans.push({
      rawMarker,
      hintText,
      start: m.index,
      end: m.index + rawMarker.length,
      isEllipsis: BARE_ELLIPSIS_REGEX.test(hintText),
      isDoubleBrace,
    });
  }
  return spans;
}

function looksLikeSectionHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 140 || trimmed.startsWith("|")) return false;
  if (/^\[[^\]]+\]$/.test(trimmed)) return false;
  return (
    /^([IVXLC]+\.|[0-9]+\.|[0-9]+\.[0-9]+|PHẦN|CHƯƠNG|MỤC|BÀI)\b/i.test(trimmed) ||
    (trimmed.length >= 5 &&
      trimmed.length <= 90 &&
      trimmed === trimmed.toUpperCase() &&
      /[A-ZÀÁẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÈÉẺẼẸÊẾỀỂỄỆÌÍỈĨỊÒÓỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÙÚỦŨỤƯỨỪỬỮỰỲÝỶỸỴ]/.test(
        trimmed
      ))
  );
}

function extractLocalContextForSpan(
  line: string,
  spans: MatchedPlaceholderSpan[],
  spanIndex: number
): string {
  const sp = spans[spanIndex];
  const prevEnd = spanIndex > 0 ? spans[spanIndex - 1].end : 0;
  let segment = line.slice(prevEnd, sp.end).trim();
  // Nếu đoạn có dấu phân tách mạnh (·, ;, —, |) trước nhãn gần nhất, ưu tiên phần gần nhất
  const sepIdx = Math.max(
    segment.lastIndexOf("·"),
    segment.lastIndexOf(";"),
    segment.lastIndexOf("—"),
    segment.lastIndexOf("|")
  );
  if (sepIdx !== -1 && sepIdx < segment.length - sp.rawMarker.length - 2) {
    segment = segment.slice(sepIdx + 1).trim();
  }
  return segment.slice(0, 180) || line.slice(0, 180);
}

/**
 * Quét toàn bộ văn bản file mẫu (từ bất kỳ mẫu `.docx`/`.txt` nào) để trích xuất
 * danh sách các vị trí `[...]` / `{{...}}` kèm ngữ cảnh tiêu đề mục & cột bảng xung quanh.
 */
export function extractTemplatePlaceholderSlots(
  templateText: string,
  maxSlots = 60
): TemplatePlaceholderSlot[] {
  if (!templateText) return [];
  const lines = templateText.split(/\r?\n/);
  const slots: TemplatePlaceholderSlot[] = [];
  let currentHeading = "";
  let currentTableHeaders: string[] = [];

  for (const rawLine of lines) {
    if (slots.length >= maxSlots) break;
    const line = rawLine.trim();
    if (!line) {
      currentTableHeaders = [];
      continue;
    }

    const isTableLine = line.startsWith("|") && line.endsWith("|");
    if (isTableLine) {
      const cells = line
        .slice(1, -1)
        .split("|")
        .map((c) => c.trim());
      const rowHasPlaceholder = cells.some((c) => findPlaceholdersInLine(c).length > 0);
      if (currentTableHeaders.length === 0 && !rowHasPlaceholder) {
        currentTableHeaders = cells;
        continue;
      }

      for (let ci = 0; ci < cells.length; ci++) {
        const cell = cells[ci];
        const spans = findPlaceholdersInLine(cell);
        if (spans.length === 0) continue;
        const colHeader = currentTableHeaders[ci] || "";
        const prevCell = ci > 0 ? cells[ci - 1] : "";

        for (let si = 0; si < spans.length; si++) {
          if (slots.length >= maxSlots) break;
          const sp = spans[si];
          const contextParts: string[] = [];
          if (colHeader) contextParts.push(`Cột "${colHeader}"`);
          if (prevCell && findPlaceholdersInLine(prevCell).length === 0 && prevCell.length <= 80) {
            contextParts.push(`Nhãn dòng "${prevCell}"`);
          }
          contextParts.push(extractLocalContextForSpan(cell, spans, si));
          const surroundingContext = contextParts.join(" · ");
          slots.push({
            slotId: `SLOT_${slots.length + 1}`,
            rawMarker: sp.rawMarker,
            hintText: sp.hintText,
            sectionHeading: currentHeading || undefined,
            surroundingContext,
            inTable: true,
            occurrenceIndex: slots.length,
          });
        }
      }
      continue;
    }

    currentTableHeaders = [];
    const spans = findPlaceholdersInLine(line);
    if (spans.length > 0) {
      for (let si = 0; si < spans.length; si++) {
        if (slots.length >= maxSlots) break;
        const sp = spans[si];
        slots.push({
          slotId: `SLOT_${slots.length + 1}`,
          rawMarker: sp.rawMarker,
          hintText: sp.hintText,
          sectionHeading: currentHeading || undefined,
          surroundingContext: extractLocalContextForSpan(line, spans, si),
          inTable: false,
          occurrenceIndex: slots.length,
        });
      }
    }

    if (looksLikeSectionHeadingLine(line)) {
      currentHeading = line.replace(/\[\s*[^\]]{1,300}?\s*\]/g, "").trim() || line;
    }
  }

  return slots;
}

/**
 * Tìm các placeholder `[...]` / `{{...}}` còn sót lại trong văn bản đầu ra (phục vụ Cổng 3).
 */
export function findUnfilledPlaceholdersInText(text: string): string[] {
  if (!text) return [];
  const found: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    for (const sp of findPlaceholdersInLine(line)) {
      if (!found.includes(sp.rawMarker)) {
        found.push(sp.rawMarker);
      }
    }
  }
  return found;
}

function normalizeForMatch(val: string): string {
  return String(val || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function cleanFilledOutput(val: string): string {
  return String(val || "")
    .replace(
      /\[(?:BẢNG BIỂU TRONG MẪU|BẢNG TRONG MẪU|TABLE IN TEMPLATE|ĐIỀN NỘI DUNG|NỘI DUNG MẪU|CHỖ TRỐNG)\]/gi,
      ""
    )
    .replace(
      /\s*\[(?:Tài liệu chính|Tài liệu tham khảo|Tài liệu phụ|Tài liệu gốc|Giáo trình chính|Giáo trình|Đề cương|Ý tưởng GV|Ý tưởng giảng viên|Kịch bản GV|lecturer_prompt|primary_docs|reference_docs|Nguồn\s*:[^\]]*)\]/gi,
      ""
    )
    .replace(/\s*\[\s*(?:\.{2,}|…+)\s*\]/g, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildLessonFullContentText(material: DigitalMaterial): string {
  return (material.lessonSections || [])
    .map((s, idx) => {
      const parts: string[] = [
        `${idx + 1}. ${s.heading}${s.durationMinutes ? ` (${s.durationMinutes})` : ""}`,
      ];
      if (s.contextHook?.trim()) parts.push(`Bối cảnh dẫn nhập: ${s.contextHook.trim()}`);
      if (s.content?.trim()) parts.push(s.content.trim());
      if (s.examples?.trim()) parts.push(`Ví dụ minh họa:\n${s.examples.trim()}`);
      if (s.callToAction?.trim()) parts.push(`Vận dụng: ${s.callToAction.trim()}`);
      if (s.keyTakeaways?.length) {
        parts.push(`Trọng tâm cần đạt:\n${s.keyTakeaways.map((k) => `• ${k}`).join("\n")}`);
      }
      return parts.join("\n");
    })
    .join("\n\n");
}

function buildAssessmentText(material: DigitalMaterial): string {
  const parts: string[] = [];
  if (material.assessments?.warmupQuestions?.length) {
    parts.push(
      ...material.assessments.warmupQuestions.map((q, i) => `Câu hỏi khởi động ${i + 1}: ${q}`)
    );
  }
  if (material.assessments?.midLessonQuestions?.length) {
    parts.push(
      ...material.assessments.midLessonQuestions.map((q, i) => `Câu hỏi giữa giờ ${i + 1}: ${q}`)
    );
  }
  if (material.assessments?.mcqQuestions?.length) {
    parts.push(
      ...material.assessments.mcqQuestions.map(
        (q, i) =>
          `Câu ${i + 1} (${q.cloCode || "CLO"} - ${q.bloomLevel || "Hiểu"}): ${q.question}\n` +
          (q.options || [])
            .map((o, oi) => `${String.fromCharCode(65 + oi)}. ${o}`)
            .join("  |  ")
      )
    );
  }
  if (material.assessments?.essayQuestions?.length) {
    parts.push(
      ...material.assessments.essayQuestions.map(
        (q, i) => `Tự luận ${i + 1}: ${q.prompt}${q.gradingGuide ? ` (Gợi ý: ${q.gradingGuide})` : ""}`
      )
    );
  }
  return parts.join("\n");
}

/**
 * Bộ chắt lọc thông minh 0 API: dựa vào cả gợi ý bên trong `[...]` LẪN ngữ cảnh xung quanh
 * (nhãn dòng, tên cột bảng, tiêu đề mục) để rút đúng nội dung từ bài giảng hiện tại.
 * Đảm bảo hoạt động cho BẤT KỲ mẫu mới nào mà giảng viên tải lên, kể cả khi chưa chạy lại AI.
 */
export function resolvePlaceholderDeterministically(
  slot: {
    rawMarker: string;
    hintText: string;
    surroundingContext?: string;
    sectionHeading?: string;
  },
  material: DigitalMaterial
): string {
  const isEllipsis = BARE_ELLIPSIS_REGEX.test((slot.hintText || "").trim());
  const hintNorm = isEllipsis ? "" : normalizeForMatch(slot.hintText);
  // Ngữ cảnh cục bộ (bỏ chính marker ra để tránh nhiễu)
  const localCtx = normalizeForMatch(
    (slot.surroundingContext || "").replace(slot.rawMarker, " ")
  );
  const headingNorm = normalizeForMatch(slot.sectionHeading || "");
  // Nếu bên trong [...] đã có gợi ý rõ ràng (VD: [Tên bài giảng]), ưu tiên chính gợi ý đó trước để không bị nhãn trước làm nhiễu
  const primarySignal = hintNorm || localCtx;
  const combinedLocalSignal = `${hintNorm} ${localCtx}`.trim();
  const fullSignal = `${hintNorm} ${localCtx} ${headingNorm}`.trim();

  // 1. Metadata & thông tin hành chính
  if (/\b(ma hoc phan|ma mon|ma hp)\b/.test(primarySignal)) {
    return cleanFilledOutput(material.courseCode);
  }
  if (/\b(so tin chi|tin chi|so tc)\b/.test(primarySignal)) {
    return `${material.credits} tín chỉ`;
  }
  if (/\b(ten bai|ten bai giang|ten bai hoc|chu de bai|bai giang|chuong bai)\b/.test(primarySignal) &&
      !/noi dung|chi tiet|muc tieu|tom tat/.test(primarySignal)) {
    return cleanFilledOutput(material.lessonTitle);
  }
  if (/\b(ten hoc phan|ten mon|mon hoc)\b/.test(primarySignal)) {
    return cleanFilledOutput(material.courseName);
  }
  if (/\b(hoc phan)\b/.test(primarySignal) && !/de cuong|muc tieu|noi dung/.test(primarySignal)) {
    return cleanFilledOutput(`${material.courseCode} — ${material.courseName}`);
  }
  if (/\b(khoa|bo mon|don vi)\b/.test(primarySignal)) {
    return cleanFilledOutput(material.faculty);
  }
  if (/\b(giang vien|nguoi soan|tac gia|gv)\b/.test(primarySignal) && !/hoat dong|chuan bi|ghi chu/.test(fullSignal)) {
    return cleanFilledOutput(material.lecturer || `Giảng viên ${material.faculty}`);
  }
  if (/\b(phong hoc|phong|dia diem)\b/.test(primarySignal)) {
    return cleanFilledOutput(material.room || "Phòng học / Thực hành theo lịch phân công");
  }
  if (/\b(so tiet|thoi luong|thoi gian giang|tong so gio|so gio)\b/.test(primarySignal)) {
    if (material.periods && material.expectedDurationMinutes) {
      return cleanFilledOutput(`${material.periods} (${material.expectedDurationMinutes} phút)`);
    }
    if (material.periods) return cleanFilledOutput(material.periods);
    if (material.expectedDurationMinutes) return `${material.expectedDurationMinutes} phút`;
    return `${material.credits} TC (theo phân bổ đề cương)`;
  }
  if (/\b(ngay day|ngay giang|thoi gian thuc hien|ngay thang|ngay soan)\b/.test(primarySignal)) {
    return cleanFilledOutput(
      material.scheduleDate ||
        new Date(material.updatedAt || Date.now()).toLocaleDateString("vi-VN")
    );
  }
  if (/\b(buoi hoc|buoi thu|tuan)\b/.test(primarySignal)) {
    return material.sessionNumber
      ? `Buổi ${material.sessionNumber}${material.scheduleDate ? ` (${material.scheduleDate})` : ""}`
      : cleanFilledOutput(material.lessonTitle);
  }
  if (/\b(doi tuong|nguoi hoc|chan dung|sinh vien nam|lop)\b/.test(primarySignal) &&
      !/hoat dong|chuan bi|nhiem vu|tu hoc/.test(combinedLocalSignal)) {
    return cleanFilledOutput(
      material.grounding?.learnerProfile ||
        `Sinh viên đại học chuyên ngành thuộc ${material.faculty}`
    );
  }

  // 2. Mục tiêu bài học (tách riêng Kiến thức / Kỹ năng / Thái độ hoặc gộp)
  const objectives = (material.lessonObjectives || []).map(cleanFilledOutput).filter(Boolean);
  if (/\b(kien thuc)\b/.test(combinedLocalSignal) && /muc tieu|dat duoc|ve kien thuc|nam duoc/.test(fullSignal)) {
    const matched = objectives.filter((o) =>
      /kiến thức|trình bày|giải thích|phân tích|hiểu|nhận biết|nắm được|mô tả/i.test(o)
    );
    const chosen = matched.length > 0 ? matched : objectives.slice(0, 2);
    if (chosen.length > 0) return chosen.map((o) => `• ${o}`).join("\n");
  }
  if (/\b(ky nang)\b/.test(combinedLocalSignal) && /muc tieu|dat duoc|ve ky nang|thuc hien/.test(fullSignal)) {
    const matched = objectives.filter((o) =>
      /kỹ năng|vận dụng|áp dụng|thực hành|thiết kế|xây dựng|tính toán|lập trình|triển khai|giải quyết/i.test(o)
    );
    const chosen = matched.length > 0 ? matched : objectives.slice(1, 3);
    if (chosen.length > 0) return chosen.map((o) => `• ${o}`).join("\n");
  }
  if (/\b(thai do|nang luc tu chu|trach nhiem|pham chat)\b/.test(combinedLocalSignal)) {
    const matched = objectives.filter((o) =>
      /thái độ|tự chủ|trách nhiệm|chủ động|hợp tác|tuân thủ|an toàn|nghiêm túc|đạo đức/i.test(o)
    );
    if (matched.length > 0) return matched.map((o) => `• ${o}`).join("\n");
    return `• Chủ động, nghiêm túc trong học tập và thực hành nội dung "${material.lessonTitle}"; tuân thủ quy trình kỹ thuật và hợp tác hiệu quả khi làm việc nhóm.`;
  }
  if (/\b(muc tieu|yeu cau can dat)\b/.test(primarySignal) && !/hoat dong|noi dung|danh gia/.test(primarySignal)) {
    if (objectives.length > 0) {
      return objectives.map((o, i) => `${i + 1}. ${o}`).join("\n");
    }
  }

  // 3. Ánh xạ PLO - CLO - Bloom
  if (/\b(clo|plo|chuan dau ra|anh xa|bloom)\b/.test(primarySignal)) {
    const rows = (material.mappings || []).map(
      (m) => `${m.cloCode} → ${m.ploCodes} (${m.bloomLevel}): ${m.cloDescription}`
    );
    if (rows.length > 0) return cleanFilledOutput(rows.join("\n"));
  }

  // 4. Chuẩn bị, Phương pháp, Phương tiện dạy học
  if (/\b(phuong phap|hinh thuc to chuc)\b/.test(combinedLocalSignal)) {
    const methods = Array.from(
      new Set(
        (material.pacing || [])
          .map((p) => cleanFilledOutput(p.pedagogicalActivity))
          .filter(Boolean)
      )
    );
    return methods.length > 0
      ? methods.map((m) => `• ${m}`).join("\n")
      : "• Thuyết trình tích cực kết hợp nêu vấn đề, phân tích ví dụ thực tiễn và thảo luận nhóm.";
  }
  if (/\b(phuong tien|thiet bi|hoc cu|phan mem|dung cu|co so vat chat)\b/.test(combinedLocalSignal)) {
    const extras = [
      `Slide bài giảng "${material.lessonTitle}"`,
      "Máy tính, máy chiếu, bảng viết",
      material.sourceFileName ? `Giáo trình / tài liệu chính: ${material.sourceFileName}` : "Giáo trình và đề cương chi tiết học phần",
      "Phiếu bài tập vận dụng & bộ câu hỏi lượng giá tương tác",
    ];
    return extras.map((e) => `• ${e}`).join("\n");
  }
  if (/\b(chuan bi)\b/.test(fullSignal) && /\b(giang vien|gv)\b/.test(combinedLocalSignal)) {
    return [
      `• Giáo án chi tiết bài "${material.lessonTitle}", Slide trình chiếu và ví dụ minh họa chuẩn CLO.`,
      `• Bộ câu hỏi khởi động, câu hỏi giữa giờ và phiếu bài tập vận dụng (${material.assessments?.mcqQuestions?.length || 0} câu trắc nghiệm, ${material.assessments?.essayQuestions?.length || 0} câu tự luận).`,
    ].join("\n");
  }
  if (/\b(chuan bi|yeu cau truoc)\b/.test(fullSignal) && /\b(sinh vien|sv|nguoi hoc)\b/.test(combinedLocalSignal)) {
    const concepts = (material.grounding?.keyConcepts || [])
      .slice(0, 3)
      .map((k) => k.term)
      .filter(Boolean);
    return [
      `• Đọc trước nội dung bài "${material.lessonTitle}" trong giáo trình${material.sourceFileName ? ` (${material.sourceFileName})` : ""}.`,
      concepts.length > 0
        ? `• Ôn tập các khái niệm nền tảng liên quan: ${concepts.join(", ")}.`
        : "• Chuẩn bị tài liệu học tập, vở ghi và sẵn sàng tham gia thảo luận, trả lời câu hỏi tại lớp.",
    ].join("\n");
  }

  // 5. Hoạt động của GV / SV, Khởi động, Ví dụ, Tổng kết, Tự học
  if (/\b(khoi dong|dan nhap|mo bai|dat van de|tinh huong mo dau|boi canh|context)\b/.test(primarySignal)) {
    const warmup = material.lessonSections?.find((s) => s.sectionType === "warmup") || material.lessonSections?.[0];
    const parts: string[] = [];
    if (warmup?.contextHook) parts.push(warmup.contextHook);
    else if (warmup?.content) parts.push(warmup.content);
    if (material.assessments?.warmupQuestions?.length) {
      parts.push(`Câu hỏi gợi mở: ${material.assessments.warmupQuestions.join(" | ")}`);
    }
    if (parts.length > 0) return cleanFilledOutput(parts.join("\n"));
  }
  if (/\b(hoat dong)\b/.test(primarySignal) && /\b(giang vien|gv)\b/.test(primarySignal)) {
    const notes = (material.lessonSections || [])
      .map((s) => s.speakerNotes || s.contextHook)
      .filter(Boolean)
      .slice(0, 4);
    if (notes.length > 0) return cleanFilledOutput(notes.map((n) => `• ${n}`).join("\n"));
    const pacingActs = (material.pacing || []).map(
      (p) => `• ${p.phase} (${p.durationMinutes}): Hướng dẫn ${p.topic} — ${p.pedagogicalActivity}`
    );
    if (pacingActs.length > 0) return cleanFilledOutput(pacingActs.join("\n"));
  }
  if (/\b(hoat dong)\b/.test(primarySignal) && /\b(sinh vien|sv|nguoi hoc)\b/.test(primarySignal)) {
    const ctas = (material.lessonSections || [])
      .map((s) => s.callToAction)
      .filter(Boolean)
      .slice(0, 4);
    if (ctas.length > 0) return cleanFilledOutput(ctas.map((c) => `• ${c}`).join("\n"));
    return "• Lắng nghe, ghi chép trọng tâm, phân tích ví dụ minh họa, thảo luận nhóm và thực hiện bài tập vận dụng tại lớp.";
  }
  if (/\b(vi du|minh hoa|case study|bai toan mau|tinh huong thuc te)\b/.test(primarySignal)) {
    const examples = (material.lessonSections || [])
      .map((s) => (s.examples ? `${s.heading}:\n${s.examples}` : ""))
      .filter(Boolean);
    if (examples.length > 0) return cleanFilledOutput(examples.join("\n\n"));
  }
  if (/\b(tong ket|ket luan|cung co|tom tat|cot loi|ghi nho|trong tam)\b/.test(primarySignal)) {
    const summarySec =
      material.lessonSections?.find((s) => s.sectionType === "summary") ||
      material.lessonSections?.[material.lessonSections.length - 1];
    const takeaways = (material.lessonSections || [])
      .flatMap((s) => s.keyTakeaways || [])
      .slice(0, 5);
    const parts: string[] = [];
    if (summarySec?.content) parts.push(summarySec.content);
    if (takeaways.length > 0) {
      parts.push(takeaways.map((t) => `• ${t}`).join("\n"));
    }
    if (parts.length > 0) return cleanFilledOutput(parts.join("\n"));
  }
  if (/\b(tu hoc|dan do|ve nha|nhiem vu sau buoi|bai tap ve nha)\b/.test(primarySignal)) {
    const summarySec = material.lessonSections?.find((s) => s.sectionType === "summary");
    const tasks: string[] = [];
    if (summarySec?.callToAction) tasks.push(`• ${summarySec.callToAction}`);
    if (material.assessments?.essayQuestions?.[0]?.prompt) {
      tasks.push(`• Bài tập vận dụng: ${material.assessments.essayQuestions[0].prompt}`);
    }
    if (material.references?.[0]) {
      tasks.push(`• Đọc tài liệu: ${material.references[0]}`);
    }
    if (tasks.length > 0) return cleanFilledOutput(tasks.join("\n"));
  }
  if (/\b(rao can|hieu lam|luu y|rut kinh nghiem|ghi chu)\b/.test(primarySignal)) {
    const barriers = material.grounding?.cognitiveBarriers || [];
    if (barriers.length > 0) {
      return cleanFilledOutput(barriers.map((b) => `• Lưu ý tránh nhầm lẫn: ${b}`).join("\n"));
    }
    const notes = (material.lessonSections || [])
      .map((s) => s.speakerNotes)
      .filter(Boolean)
      .slice(0, 3);
    if (notes.length > 0) return cleanFilledOutput(notes.map((n) => `• ${n}`).join("\n"));
  }

  // 6. Tiến trình / Lượng giá / Tài liệu tham khảo / Nội dung bài giảng
  if (/\b(tien trinh|ke hoach giang|phan bo thoi gian|hoat dong day hoc)\b/.test(fullSignal) &&
      !/noi dung chi tiet/.test(primarySignal)) {
    const rows = (material.pacing || []).map(
      (p) => `• ${p.phase} (${p.durationMinutes}): ${p.topic} — ${p.pedagogicalActivity}`
    );
    if (rows.length > 0) return cleanFilledOutput(rows.join("\n"));
  }
  if (/\b(luong gia|danh gia|cau hoi|trac nghiem|tu luan|kiem tra|bai tap)\b/.test(fullSignal)) {
    const assess = buildAssessmentText(material);
    if (assess) return cleanFilledOutput(assess);
  }
  if (/\b(tai lieu tham khao|tai lieu|giao trinh|hoc lieu|nguon tham khao)\b/.test(fullSignal)) {
    const refs = (material.references || []).map(cleanFilledOutput).filter(Boolean);
    if (refs.length > 0) return refs.map((r, i) => `${i + 1}. ${r}`).join("\n");
  }
  if (/\b(noi dung|ly thuyet|chi tiet bai|kien thuc chinh|phan tich)\b/.test(fullSignal)) {
    const fullContent = buildLessonFullContentText(material);
    if (fullContent) return cleanFilledOutput(fullContent);
  }

  // 7. Thử khớp theo chính mục tương ứng trong templateAlignedBlocks của bài giảng
  if (headingNorm && material.templateAlignedBlocks?.length) {
    const matchedBlock = material.templateAlignedBlocks.find((b) => {
      const bNorm = normalizeForMatch(b.heading || "");
      return bNorm.length >= 4 && (bNorm.includes(headingNorm) || headingNorm.includes(bNorm));
    });
    if (matchedBlock && matchedBlock.paragraphs?.length) {
      const cleanParas = matchedBlock.paragraphs
        .map(cleanFilledOutput)
        .filter((p) => p && findUnfilledPlaceholdersInText(p).length === 0);
      if (cleanParas.length > 0) {
        return cleanParas.join("\n");
      }
    }
  }

  // 8. Chắt lọc an toàn cuối cùng từ bài giảng (tuyệt đối không để lại "[...]")
  const fallbackTakeaways = (material.lessonSections || [])
    .flatMap((s) => s.keyTakeaways || [])
    .slice(0, 3);
  if (fallbackTakeaways.length > 0) {
    return cleanFilledOutput(
      `${material.lessonTitle}: ${fallbackTakeaways.join("; ")}.`
    );
  }
  if (objectives.length > 0) {
    return cleanFilledOutput(objectives.slice(0, 2).join(" "));
  }
  return cleanFilledOutput(`${material.lessonTitle} (${material.courseCode} — ${material.courseName})`);
}

/**
 * Tra cứu giá trị điền cho một slot cụ thể:
 * Ưu tiên 1: Giá trị do AI (Agent 4) chắt lọc riêng cho đúng slot đó (`templatePlaceholderFills`).
 * Ưu tiên 2: Bộ giải mã ngữ cảnh thông minh 0 API từ chính nội dung bài giảng.
 */
export function resolveTemplatePlaceholderValue(
  slot: {
    slotId?: string;
    rawMarker: string;
    hintText: string;
    surroundingContext?: string;
    sectionHeading?: string;
  },
  material: DigitalMaterial,
  aiFills?: Record<string, string> | null
): string {
  const fills = aiFills || material.templatePlaceholderFills || {};
  const isEllipsis = BARE_ELLIPSIS_REGEX.test((slot.hintText || "").trim());

  const tryPickAiFill = (key?: string): string | null => {
    if (!key) return null;
    const raw = fills[key];
    if (typeof raw !== "string") return null;
    const cleaned = cleanFilledOutput(raw);
    if (!cleaned) return null;
    // Bỏ qua nếu AI vẫn trả lại đúng ký hiệu placeholder chưa điền
    if (cleaned === slot.rawMarker.trim() || findUnfilledPlaceholdersInText(cleaned).length > 0) {
      return null;
    }
    return cleaned;
  };

  // 1A. Khớp chính xác theo slotId (phân biệt được nhiều vị trí [...] giống nhau!)
  const bySlotId = tryPickAiFill(slot.slotId);
  if (bySlotId) return bySlotId;

  // 1B. Khớp theo rawMarker hoặc normalized hint (khi không phải dấu ba chấm trơn)
  if (!isEllipsis) {
    const byRaw = tryPickAiFill(slot.rawMarker);
    if (byRaw) return byRaw;
    const normHint = normalizePlaceholderLookupKey(slot.hintText);
    if (normHint) {
      const byNorm = tryPickAiFill(normHint);
      if (byNorm) return byNorm;
      for (const [k, v] of Object.entries(fills)) {
        if (k.startsWith("SLOT_")) continue;
        if (normalizePlaceholderLookupKey(k) === normHint) {
          const picked = tryPickAiFill(k);
          if (picked) return picked;
        }
      }
    }
  }

  // 2. Fallback thông minh 0 API theo ngữ cảnh
  return resolvePlaceholderDeterministically(slot, material);
}

/**
 * Thay thế toàn bộ `[...]` / `{{...}}` còn sót trong một chuỗi văn bản dựa trên AI fills + bài giảng.
 */
export function fillPlaceholdersInLine(
  line: string,
  material: DigitalMaterial,
  context?: {
    sectionHeading?: string;
    surroundingContext?: string;
    slotIdResolver?: (span: MatchedPlaceholderSpan) => string | undefined;
    aiFills?: Record<string, string> | null;
  }
): { text: string; replacedCount: number } {
  const spans = findPlaceholdersInLine(line);
  if (spans.length === 0) {
    return { text: line, replacedCount: 0 };
  }

  let out = "";
  let cursor = 0;
  let replacedCount = 0;

  for (let si = 0; si < spans.length; si++) {
    const sp = spans[si];
    out += line.slice(cursor, sp.start);
    const slotId = context?.slotIdResolver?.(sp);
    const localSpanCtx = extractLocalContextForSpan(line, spans, si);
    const value = resolveTemplatePlaceholderValue(
      {
        slotId,
        rawMarker: sp.rawMarker,
        hintText: sp.hintText,
        sectionHeading: context?.sectionHeading,
        surroundingContext: context?.surroundingContext
          ? `${context.surroundingContext} · ${localSpanCtx}`
          : localSpanCtx,
      },
      material,
      context?.aiFills
    );
    out += value;
    replacedCount++;
    cursor = sp.end;
  }
  out += line.slice(cursor);

  return { text: out, replacedCount };
}

/**
 * Quét & điền sạch mọi `[...]` / `{{...}}` trong `templateAlignedBlocks`
 * để cả phần Xem trước DOCX trong ứng dụng lẫn file `.docx` xuất ra đều hoàn chỉnh 100%.
 */
export function fillPlaceholdersInBlocks(
  blocks: TemplateAlignedBlock[],
  material: DigitalMaterial,
  aiFills?: Record<string, string> | null
): TemplateAlignedBlock[] {
  if (!Array.isArray(blocks) || blocks.length === 0) return blocks;
  return blocks.map((block) => {
    const filledHeading = fillPlaceholdersInLine(block.heading || "", material, {
      sectionHeading: block.heading,
      aiFills,
    }).text;
    const filledParagraphs = (block.paragraphs || [])
      .map(
        (p) =>
          fillPlaceholdersInLine(String(p || ""), material, {
            sectionHeading: filledHeading,
            aiFills,
          }).text
      )
      .filter(Boolean);
    const filledHeaders = block.tableHeaders?.map(
      (h) =>
        fillPlaceholdersInLine(String(h || ""), material, {
          sectionHeading: filledHeading,
          aiFills,
        }).text
    );
    const filledRows = block.tableRows?.map((row) =>
      Array.isArray(row)
        ? row.map((cell, ci) => {
            const colLabel = filledHeaders?.[ci] ? `Cột "${filledHeaders[ci]}" · ` : "";
            return fillPlaceholdersInLine(String(cell || ""), material, {
              sectionHeading: filledHeading,
              surroundingContext: `${colLabel}${cell}`,
              aiFills,
            }).text;
          })
        : []
    );

    return {
      ...block,
      heading: filledHeading,
      paragraphs: filledParagraphs,
      tableHeaders: filledHeaders,
      tableRows: filledRows,
    };
  });
}
