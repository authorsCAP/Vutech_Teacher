import type {
  DigitalMaterial,
  Gate3RuleResult,
  Gate3ValidationReport,
  LessonAssessments,
  LessonSection,
  PloCloMappingRow,
  RubricReport,
  TemplateAlignedBlock,
} from "../types/vutech";
import { stripTemplateMarkers } from "./fileReader";
import { findUnfilledPlaceholdersInText } from "./templatePlaceholders";
import {
  enforceTemplateLockOnBlocks,
  estimateTotalLessonMinutes,
  parseSectionMinutes,
  verifyTemplateStructureFidelity,
} from "./lessonVersioning";

const LAZY_SUMMARY_REGEX =
  /trợ lý vutech đã biên soạn|phần này trình bày về|nội dung đã được tổng hợp|xem thêm trong giáo trình/i;

const UNFILLED_PLACEHOLDER_REGEX =
  /\{\{[^}]+\}\}|\[\s*(?:\.{2,}|…+)\s*\]|\[(?:điền|nhập|ghi\s*rõ|gợi\s*ý|liệt\s*kê|mô\s*tả|tài liệu chính|tài liệu tham khảo|tài liệu phụ|nguồn:|ý tưởng gv|lecturer_prompt|primary_docs|reference_docs|bảng biểu trong mẫu|bảng trong mẫu)[^\]]*\]/i;

function normalizeText(value: string): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function classifyBloomRank(raw?: string): number {
  const n = normalizeText(raw || "");
  if (!n) return 0;
  if (/sang tao|create|thiet ke|de xuat|xay dung moi/.test(n)) return 6;
  if (/danh gia|evaluate|phan bien|tham dinh|kiem dinh/.test(n)) return 5;
  if (/phan tich|analyze|so sanh|phan biet|chan doan/.test(n)) return 4;
  if (/van dung|ap dung|apply|thuc hien|tinh toan|trien khai|lap trinh/.test(n)) return 3;
  if (/hieu|understand|giai thich|mo ta|tom tat|phan loai/.test(n)) return 2;
  if (/nho|remember|nhan biet|liet ke|trinh bay|neu/.test(n)) return 1;
  return 2;
}

function isWarmupSection(sec: LessonSection | undefined): boolean {
  if (!sec) return false;
  if (sec.sectionType === "warmup") return true;
  return /khởi động|dẫn nhập|mở đầu|đặt vấn đề|hook|bối cảnh/i.test(sec.heading || "");
}

function isSummarySection(sec: LessonSection | undefined): boolean {
  if (!sec) return false;
  if (sec.sectionType === "summary") return true;
  return /tổng kết|kết luận|củng cố|dặn dò|recap|tóm lược/i.test(sec.heading || "");
}

function getMainSections(sections: LessonSection[]): LessonSection[] {
  const explicitMain = sections.filter((s) => s.sectionType === "main");
  if (explicitMain.length > 0) return explicitMain;
  return sections.filter((s, idx) => {
    if (idx === 0 && isWarmupSection(s)) return false;
    if (idx === sections.length - 1 && isSummarySection(s)) return false;
    return true;
  });
}

function cleanStr(val: string | undefined): string {
  return stripTemplateMarkers(val || "")
    .replace(/\{\{[^}]+\}\}/g, "")
    .replace(/\[(?:điền|nhập|nguồn:[^\]]*|ý tưởng gv)\]/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/**
 * Lớp Tự vá bằng Code (0 lượt Gemini API):
 * Tự dọn sạch dấu giữ chỗ rác, chuẩn hóa sectionType warmup/summary,
 * gắn nhãn CLO/Bloom mặc định cho câu hỏi bị thiếu, khóa ngưỡng 75% và khóa mẫu VUTECH
 * TRƯỚC khi kiểm định Cổng 3 — tránh kích hoạt vòng lặp AI cho lỗi hình thức nhỏ.
 */
export function autoPatchLessonDeterministic({
  lessonObjectives,
  lessonSections,
  templateAlignedBlocks,
  references,
  assessments,
  mappings,
  usedUploadedTemplate,
  expectedTemplateHeadings,
}: {
  lessonObjectives: string[];
  lessonSections: LessonSection[];
  templateAlignedBlocks: TemplateAlignedBlock[];
  references: string[];
  assessments: LessonAssessments;
  mappings: PloCloMappingRow[];
  usedUploadedTemplate?: boolean;
  expectedTemplateHeadings?: string[];
}): {
  lessonObjectives: string[];
  lessonSections: LessonSection[];
  templateAlignedBlocks: TemplateAlignedBlock[];
  references: string[];
  assessments: LessonAssessments;
} {
  const defaultClo = mappings[0]?.cloCode?.trim() || "CLO1";
  const defaultBloom = mappings[0]?.bloomLevel?.trim() || "Hiểu";
  const bloomByClo = new Map<string, string>();
  mappings.forEach((m) => {
    if (m.cloCode?.trim() && m.bloomLevel?.trim()) {
      bloomByClo.set(m.cloCode.trim().toUpperCase(), m.bloomLevel.trim());
    }
  });

  const cleanObjectives = (lessonObjectives || []).map(cleanStr).filter(Boolean);

  const cleanSections: LessonSection[] = (lessonSections || []).map((s, idx, arr) => {
    let sectionType = s.sectionType;
    if (!sectionType) {
      if (idx === 0) sectionType = "warmup";
      else if (idx === arr.length - 1) sectionType = "summary";
      else if (/hoạt động|tương tác|thảo luận|thực hành|bài tập/i.test(s.heading || "")) {
        sectionType = "activity";
      } else {
        sectionType = "main";
      }
    }
    return {
      ...s,
      sectionType,
      heading: cleanStr(s.heading) || `Mục ${idx + 1}`,
      durationMinutes: s.durationMinutes ? cleanStr(s.durationMinutes) : undefined,
      contextHook: s.contextHook ? cleanStr(s.contextHook) : undefined,
      content: stripTemplateMarkers(s.content || "").replace(/\{\{[^}]+\}\}/g, "").trim(),
      examples: s.examples
        ? stripTemplateMarkers(s.examples).replace(/\{\{[^}]+\}\}/g, "").trim()
        : undefined,
      callToAction: s.callToAction ? cleanStr(s.callToAction) : undefined,
      keyTakeaways: Array.isArray(s.keyTakeaways)
        ? s.keyTakeaways.map(cleanStr).filter(Boolean)
        : undefined,
      slideContent: s.slideContent
        ? stripTemplateMarkers(s.slideContent).replace(/\{\{[^}]+\}\}/g, "").trim()
        : undefined,
      speakerNotes: s.speakerNotes
        ? stripTemplateMarkers(s.speakerNotes).replace(/\{\{[^}]+\}\}/g, "").trim()
        : undefined,
      sourceReference: s.sourceReference ? cleanStr(s.sourceReference) : undefined,
    };
  });

  const cleanRefs = (references || []).map(cleanStr).filter(Boolean);
  const patchedAssessments: LessonAssessments = {
    masteryThresholdPercent: Math.max(
      75,
      Number(assessments.masteryThresholdPercent) || 75
    ),
    warmupQuestions: (assessments.warmupQuestions || []).map(cleanStr).filter(Boolean),
    midLessonQuestions: (assessments.midLessonQuestions || []).map(cleanStr).filter(Boolean),
    mcqQuestions: (assessments.mcqQuestions || []).map((q) => {
      const clo = cleanStr(q.cloCode) || defaultClo;
      const bloom =
        cleanStr(q.bloomLevel) ||
        bloomByClo.get(clo.toUpperCase()) ||
        defaultBloom;
      return {
        ...q,
        question: cleanStr(q.question),
        options: (q.options || []).map(cleanStr),
        explanation: cleanStr(q.explanation),
        optionFeedback: Array.isArray(q.optionFeedback)
          ? q.optionFeedback.map(cleanStr)
          : undefined,
        cloCode: clo,
        bloomLevel: bloom,
      };
    }),
    essayQuestions: (assessments.essayQuestions || []).map((eq) => {
      const clo = cleanStr(eq.cloCode) || defaultClo;
      const bloom =
        cleanStr(eq.bloomLevel) ||
        bloomByClo.get(clo.toUpperCase()) ||
        "Vận dụng";
      return {
        ...eq,
        prompt: cleanStr(eq.prompt),
        gradingGuide: cleanStr(eq.gradingGuide),
        cloCode: clo,
        bloomLevel: bloom,
      };
    }),
    flashcards: (assessments.flashcards || [])
      .map((fc, idx) => ({
        id: fc.id || `fc_${idx + 1}`,
        front: cleanStr(fc.front),
        back: cleanStr(fc.back),
        cloCode: fc.cloCode ? cleanStr(fc.cloCode) : defaultClo,
        hint: fc.hint ? cleanStr(fc.hint) : undefined,
      }))
      .filter((fc) => fc.front && fc.back),
  };

  let cleanBlocks: TemplateAlignedBlock[] = (templateAlignedBlocks || []).map((b) => ({
    ...b,
    heading: cleanStr(b.heading),
    paragraphs: (b.paragraphs || [])
      .map((p) => stripTemplateMarkers(String(p || "")).replace(/\{\{[^}]+\}\}/g, "").trim())
      .filter(Boolean),
    tableHeaders: b.tableHeaders?.map(cleanStr),
    tableRows: b.tableRows?.map((row) =>
      Array.isArray(row) ? row.map(cleanStr) : []
    ),
  }));

  if (
    usedUploadedTemplate &&
    expectedTemplateHeadings &&
    expectedTemplateHeadings.length > 0
  ) {
    const check = verifyTemplateStructureFidelity(cleanBlocks, expectedTemplateHeadings);
    if (!check.passed) {
      cleanBlocks = enforceTemplateLockOnBlocks(
        cleanBlocks,
        expectedTemplateHeadings,
        cleanSections
      );
    }
  }

  return {
    lessonObjectives: cleanObjectives,
    lessonSections: cleanSections,
    templateAlignedBlocks: cleanBlocks,
    references: cleanRefs,
    assessments: patchedAssessments,
  };
}

/**
 * Cổng Kiểm soát 3 (12 Quy tắc cứng kiểm định tự động bằng Code — 0% ảo giác, 0 tốn API)
 */
export function evaluateGate3Rules(
  material: Pick<
    DigitalMaterial,
    | "lessonTitle"
    | "mappings"
    | "pacing"
    | "grounding"
    | "lessonObjectives"
    | "lessonSections"
    | "templateAlignedBlocks"
    | "usedUploadedTemplate"
    | "references"
    | "assessments"
    | "expectedDurationMinutes"
    | "videoScenes"
  >,
  expectedTemplateHeadings?: string[]
): Gate3ValidationReport {
  const sections = material.lessonSections || [];
  const mainSections = getMainSections(sections);
  const mappings = material.mappings || [];
  const assessments = material.assessments || {
    warmupQuestions: [],
    midLessonQuestions: [],
    mcqQuestions: [],
    essayQuestions: [],
    flashcards: [],
  };
  const mcqs = assessments.mcqQuestions || [];
  const essays = assessments.essayQuestions || [];
  const flashcards = assessments.flashcards || [];

  const rules: Gate3RuleResult[] = [];

  // 1. Hook / Khởi động đứng đầu
  const firstSec = sections[0];
  const hasWarmupFirst =
    sections.length > 0 &&
    (isWarmupSection(firstSec) || Boolean(firstSec?.contextHook?.trim()));
  const hasWarmupQ = (assessments.warmupQuestions || []).length >= 1;
  const r1 = hasWarmupFirst && hasWarmupQ;
  rules.push({
    id: "hook_first",
    order: 1,
    title: "Mở đầu (Hook / Khởi động) đứng đầu",
    passed: r1,
    severity: "blocking",
    ownerAgent: !hasWarmupFirst && !hasWarmupQ ? "both" : !hasWarmupFirst ? "agent4" : "agent5",
    detail: r1
      ? `Mục 1 "${firstSec?.heading}" đặt vấn đề rõ ràng, kèm ${assessments.warmupQuestions.length} câu hỏi khởi động.`
      : !hasWarmupFirst
        ? "Mục đầu tiên chưa phải Khởi động / Dẫn nhập (Hook) mở tình huống."
        : "Thiếu câu hỏi khởi động đầu giờ trong gói lượng giá.",
    recommendation: r1
      ? undefined
      : "Đặt mục Khởi động/Dẫn nhập (sectionType='warmup') làm mục số 1 với bối cảnh thực tế và tối thiểu 2 câu hỏi gợi mở.",
  });

  // 2. Recap / Tổng kết đứng cuối
  const lastSec = sections[sections.length - 1];
  const r2 =
    sections.length >= 2 &&
    (isSummarySection(lastSec) || Boolean(lastSec?.callToAction?.trim()));
  rules.push({
    id: "recap_last",
    order: 2,
    title: "Tổng kết (Recap & Dặn dò) đứng cuối",
    passed: r2,
    severity: "blocking",
    ownerAgent: "agent4",
    detail: r2
      ? `Mục cuối "${lastSec?.heading}" củng cố trọng tâm & giao nhiệm vụ vận dụng.`
      : "Mục cuối cùng chưa phải Tổng kết / Củng cố & Dặn dò (Recap).",
    recommendation: r2
      ? undefined
      : "Đặt mục Tổng kết & Dặn dò (sectionType='summary') ở vị trí cuối cùng kèm nhiệm vụ tự học.",
  });

  // 3. Phân đoạn chuẩn tải nhận thức (4–7 mục, Cowan 4±1)
  const r3 = sections.length >= 4 && sections.length <= 7;
  rules.push({
    id: "segment_limit",
    order: 3,
    title: "Phân đoạn tối ưu nhận thức (4–7 mục)",
    passed: r3,
    severity: "blocking",
    ownerAgent: "agent4",
    detail: r3
      ? `Bài giảng có ${sections.length} phân đoạn (đạt chuẩn 4–7 phân đoạn, cân bằng tải nhận thức).`
      : `Hiện có ${sections.length} phân đoạn (yêu cầu từ 4 đến 7 phân đoạn).`,
    recommendation: r3
      ? undefined
      : sections.length < 4
        ? "Bổ sung đủ 4 nhóm: Khởi động, 2–3 mục Nội dung chính nguyên tử, Hoạt động tương tác, Tổng kết."
        : "Gộp các mục vụn để tổng số phân đoạn ≤ 7 theo giới hạn bộ nhớ làm việc Cowan 4±1.",
  });

  // 4. Cấu trúc 3C đầy đủ (Context – Content – Call to Action)
  const explicit3C =
    mainSections.length > 0 &&
    mainSections.every(
      (s) =>
        Boolean(s.contextHook?.trim()) &&
        (s.content || "").trim().length >= 200 &&
        Boolean(s.callToAction?.trim())
    );
  const video3CValid =
    !material.videoScenes ||
    material.videoScenes.length === 0 ||
    (["Context", "Content", "Call to Action"] as const).every((stage) =>
      material.videoScenes!.some((sc) => sc.stage3C === stage)
    );
  const r4 = explicit3C && video3CValid;
  rules.push({
    id: "three_c_complete",
    order: 4,
    title: "Cấu trúc 3C (Bối cảnh – Nội dung – Vận dụng)",
    passed: r4,
    severity: "blocking",
    ownerAgent: "agent4",
    detail: r4
      ? `${mainSections.length}/${mainSections.length} mục nội dung chính đủ 3 pha Context → Content → Call to Action.`
      : "Còn mục nội dung chính thiếu Bối cảnh (contextHook) hoặc Yêu cầu vận dụng ngay (callToAction).",
    recommendation: r4
      ? undefined
      : "Bổ sung đầy đủ contextHook (tình huống thực tế dẫn nhập) và callToAction (bài tập/câu hỏi áp dụng ngay) cho mọi mục nội dung chính.",
  });

  // 5. Bao phủ 100% CLO đã duyệt
  const mappedClos = Array.from(
    new Set(mappings.map((m) => (m.cloCode || "").trim().toUpperCase()).filter(Boolean))
  );
  const coveredClos = new Set<string>();
  const textPool = [
    ...(material.lessonObjectives || []),
    ...sections.flatMap((s) => s.keyTakeaways || []),
  ]
    .join(" ")
    .toUpperCase();
  mcqs.forEach((q) => q.cloCode?.trim() && coveredClos.add(q.cloCode.trim().toUpperCase()));
  essays.forEach((q) => q.cloCode?.trim() && coveredClos.add(q.cloCode.trim().toUpperCase()));
  mappedClos.forEach((c) => textPool.includes(c) && coveredClos.add(c));
  const missingClos = mappedClos.filter((c) => !coveredClos.has(c));
  const r5 = mappedClos.length > 0 && missingClos.length === 0;
  rules.push({
    id: "clo_full_coverage",
    order: 5,
    title: "Bao phủ 100% CLO đã duyệt",
    passed: r5,
    severity: "blocking",
    ownerAgent: "agent5",
    detail: r5
      ? `Phủ trọn ${mappedClos.length}/${mappedClos.length} chuẩn đầu ra CLO (${mappedClos.join(", ")}).`
      : mappedClos.length === 0
        ? "Chưa có dòng ánh xạ CLO nào được duyệt."
        : `Thiếu độ phủ cho mã ${missingClos.join(", ")} trong mục tiêu và câu hỏi lượng giá.`,
    recommendation: r5
      ? undefined
      : `Bổ sung câu hỏi trắc nghiệm/tự luận và mục tiêu gắn trực tiếp mã ${missingClos.join(", ")}.`,
  });

  // 6. Khớp mức độ nhận thức Bloom
  const targetMaxBloom = Math.max(1, ...mappings.map((m) => classifyBloomRank(m.bloomLevel)));
  const taggedMcqs = mcqs.filter((q) => Boolean(q.bloomLevel?.trim()));
  const taggedEssays = essays.filter((q) => Boolean(q.bloomLevel?.trim()));
  const qMaxBloom = Math.max(
    0,
    ...mcqs.map((q) => classifyBloomRank(q.bloomLevel)),
    ...essays.map((q) => classifyBloomRank(q.bloomLevel))
  );
  const r6 =
    mcqs.length > 0 &&
    taggedMcqs.length === mcqs.length &&
    (essays.length === 0 || taggedEssays.length === essays.length) &&
    qMaxBloom >= Math.min(targetMaxBloom, 3);
  rules.push({
    id: "bloom_alignment",
    order: 6,
    title: "Khớp bậc nhận thức Bloom",
    passed: r6,
    severity: "blocking",
    ownerAgent: "agent5",
    detail: r6
      ? `100% câu hỏi (${mcqs.length} TN, ${essays.length} TL) gắn nhãn Bloom chuẩn và đạt bậc nhận thức CLO yêu cầu.`
      : taggedMcqs.length < mcqs.length || taggedEssays.length < essays.length
        ? `Còn câu hỏi chưa gắn nhãn bloomLevel (${taggedMcqs.length}/${mcqs.length} TN, ${taggedEssays.length}/${essays.length} TL).`
        : "Câu hỏi mới dừng ở mức Nhớ/Hiểu, chưa đạt bậc Vận dụng/Phân tích như bảng ánh xạ CLO.",
    recommendation: r6
      ? undefined
      : "Gắn nhãn bloomLevel chuẩn cho 100% câu hỏi và có tối thiểu 2 câu mức Vận dụng/Phân tích khớp CLO.",
  });

  // 7. Trung thực nguồn & văn bản sạch
  const allText = [
    ...(material.lessonObjectives || []),
    ...sections.flatMap((s) => [
      s.heading,
      s.contextHook || "",
      s.content,
      s.examples || "",
      s.callToAction || "",
    ]),
    ...(material.templateAlignedBlocks || []).flatMap((b) => [
      b.heading,
      ...(b.paragraphs || []),
    ]),
  ].join("\n");
  const templateBlockText = (material.templateAlignedBlocks || [])
    .flatMap((b) => [
      b.heading,
      ...(b.paragraphs || []),
      ...(b.tableRows || []).flatMap((r) => (Array.isArray(r) ? r : [])),
    ])
    .join("\n");
  const leakedTemplatePlaceholders = findUnfilledPlaceholdersInText(templateBlockText);
  const hasPlaceholderLeak =
    UNFILLED_PLACEHOLDER_REGEX.test(allText) || leakedTemplatePlaceholders.length > 0;
  const hasRefs = (material.references || []).filter((r) => r.trim().length >= 5).length >= 1;
  const hasGrounding =
    (material.grounding?.keyConcepts?.length || 0) >= 2 ||
    (material.grounding?.knowledgeBlocks?.length || 0) >= 2;
  const r7 = !hasPlaceholderLeak && hasRefs && hasGrounding;
  rules.push({
    id: "source_traceability_clean",
    order: 7,
    title: "Trung thực nguồn & Văn bản sạch chuẩn",
    passed: r7,
    severity: "blocking",
    ownerAgent: "agent4",
    detail: r7
      ? `Bám sát ${material.grounding?.knowledgeBlocks?.length || material.grounding?.keyConcepts?.length || 0} khối tri thức nguồn, có ${material.references.length} tài liệu tham khảo và sạch dấu giữ chỗ.`
      : hasPlaceholderLeak
        ? "Phát hiện còn sót ký tự giữ chỗ [...] / {{...}} hoặc nhãn thẻ nguồn rác trong văn bản."
        : !hasRefs
          ? "Thiếu danh mục tài liệu tham khảo chuẩn."
          : "Dữ liệu trích xuất tri thức nguồn còn mỏng.",
    recommendation: r7
      ? undefined
      : "Xóa toàn bộ ký tự giữ chỗ/thẻ nguồn rác, bổ sung danh mục tài liệu tham khảo học thuật đầy đủ.",
  });

  // 8. Toàn văn chuyên sâu & Ví dụ thực tiễn
  const shallowMain = mainSections.filter((s) => {
    const len = (s.content || "").trim().length;
    const isLazy = LAZY_SUMMARY_REGEX.test(s.content || "");
    const hasEx = (s.examples || "").trim().length >= 50;
    return len < 380 || isLazy || !hasEx;
  });
  const r8 = mainSections.length >= 2 && shallowMain.length === 0;
  rules.push({
    id: "deep_fulltext_examples",
    order: 8,
    title: "Toàn văn chuyên sâu & Ví dụ thực tiễn",
    passed: r8,
    severity: "blocking",
    ownerAgent: "agent4",
    detail: r8
      ? `Toàn bộ ${mainSections.length} mục chính viết toàn văn sâu sắc kèm ví dụ/bài toán minh họa trọn vẹn.`
      : mainSections.length < 2
        ? "Cần tối thiểu 2 mục nội dung chính chuyên sâu."
        : `Còn ${shallowMain.length} mục nội dung chính quá ngắn (<380 ký tự), mang tính tóm tắt hoặc thiếu ví dụ minh họa hoàn chỉnh.`,
    recommendation: r8
      ? undefined
      : "Mở rộng các mục yếu thành toàn văn giảng dạy 350–650 chữ kèm ví dụ/bài toán/mã nguồn trọn vẹn có phân tích.",
  });

  // 9. Tối thiểu 3 Flashcards (chống quên Ebbinghaus)
  const validCards = flashcards.filter(
    (fc) => fc.front?.trim().length >= 5 && fc.back?.trim().length >= 10
  );
  const r9 = validCards.length >= 3;
  rules.push({
    id: "flashcards_minimum",
    order: 9,
    title: "Thẻ ghi nhớ Flashcards (≥ 3 thẻ)",
    passed: r9,
    severity: "blocking",
    ownerAgent: "agent5",
    detail: r9
      ? `Đã tạo ${validCards.length} thẻ ghi nhớ chống đường cong quên Ebbinghaus.`
      : `Hiện mới có ${validCards.length}/3 thẻ ghi nhớ đạt chuẩn.`,
    recommendation: r9
      ? undefined
      : "Bổ sung tối thiểu 4 thẻ ghi nhớ (Flashcards) gắn mã CLO cho các khái niệm/công thức cốt lõi.",
  });

  // 10. Gói lượng giá chuẩn (≥ 5 TN + phản hồi nhiễu + ≥ 2 TL + ngưỡng ≥ 75%)
  const goodMcqs = mcqs.filter(
    (q) =>
      q.question?.trim().length >= 10 &&
      Array.isArray(q.options) &&
      q.options.length >= 4 &&
      q.correctIndex >= 0 &&
      q.correctIndex < q.options.length &&
      (q.explanation || "").trim().length >= 15
  );
  const hasMidQ = (assessments.midLessonQuestions || []).length >= 2;
  const hasEssays = essays.length >= 2;
  const threshold = assessments.masteryThresholdPercent ?? 75;
  const r10 = goodMcqs.length >= 5 && hasMidQ && hasEssays && threshold >= 75;
  rules.push({
    id: "assessment_pack_ready",
    order: 10,
    title: "Gói lượng giá chuẩn (≥5 TN · ≥2 TL · ≥75%)",
    passed: r10,
    severity: "blocking",
    ownerAgent: "agent5",
    detail: r10
      ? `Đủ ${goodMcqs.length} TN 4 lựa chọn có giải thích chi tiết, ${assessments.midLessonQuestions.length} câu giữa giờ, ${essays.length} tự luận (ngưỡng ${threshold}%).`
      : `Chưa đủ gói lượng giá: ${goodMcqs.length}/5 TN, ${assessments.midLessonQuestions.length}/2 giữa giờ, ${essays.length}/2 tự luận.`,
    recommendation: r10
      ? undefined
      : "Bổ sung đủ 5–6 câu TN 4 phương án kèm optionFeedback giải thích từng lựa chọn, 2 câu giữa giờ và 2 câu tự luận có hướng dẫn chấm.",
  });

  // 11. Phân nhịp 15–20 phút & Khớp thời lượng lịch trình
  const totalMin = estimateTotalLessonMinutes(material as DigitalMaterial);
  const expected = material.expectedDurationMinutes || 0;
  const durationOk =
    expected <= 0 ||
    (totalMin > 0 && Math.abs(totalMin - expected) <= Math.max(15, expected * 0.2));
  const pacingOk = (material.pacing || []).length >= 4;
  const oversized = mainSections.filter((s) => parseSectionMinutes(s.durationMinutes) > 35);
  const r11 = durationOk && pacingOk && oversized.length === 0;
  rules.push({
    id: "pacing_duration_sync",
    order: 11,
    title: "Phân nhịp 15–20' & Khớp thời lượng lịch dạy",
    passed: r11,
    severity: expected > 0 ? "blocking" : "warning",
    ownerAgent: "agent4",
    detail: r11
      ? `Tổng thời lượng ${totalMin} phút${expected > 0 ? ` (khớp lịch ${expected} phút)` : ""}, chia ${material.pacing.length} nhịp khoa học.`
      : !durationOk
        ? `Tổng thời lượng ${totalMin} phút lệch quá 20% so với lịch dạy ${expected} phút.`
        : oversized.length > 0
          ? `Có ${oversized.length} mục dài quá 35 phút liên tục — cần chia nhịp 15–20 phút.`
          : "Cần tối thiểu 4 nhịp trong bảng tiến trình.",
    recommendation: r11
      ? undefined
      : "Cân đối lại thời lượng các mục (15–20 phút/nhịp lý thuyết) để tổng khớp lịch giảng dạy.",
  });

  // 12. Khóa 100% Mẫu VUTECH & Kỷ luật 1 Slide = 1 Thông điệp
  const fidelity =
    material.usedUploadedTemplate &&
    expectedTemplateHeadings &&
    expectedTemplateHeadings.length > 0
      ? verifyTemplateStructureFidelity(
          material.templateAlignedBlocks,
          expectedTemplateHeadings
        )
      : { passed: true, summary: "Đạt chuẩn cấu trúc mẫu VUTECH." };
  const withSlideAndNotes = mainSections.filter(
    (s) => Boolean(s.slideContent?.trim()) && Boolean(s.speakerNotes?.trim())
  );
  const r12 =
    fidelity.passed &&
    (mainSections.length === 0 || withSlideAndNotes.length === mainSections.length);
  rules.push({
    id: "template_and_slide_discipline",
    order: 12,
    title: "Khóa 100% Mẫu VUTECH & Tách Slide / Speaker Notes",
    passed: r12,
    severity: "blocking",
    ownerAgent: "agent4",
    detail: r12
      ? `${fidelity.summary} ${withSlideAndNotes.length}/${mainSections.length} mục chính tách rõ ý Slide & Speaker Notes.`
      : !fidelity.passed
        ? fidelity.summary
        : `Còn ${mainSections.length - withSlideAndNotes.length} mục chính thiếu slideContent hoặc speakerNotes.`,
    recommendation: r12
      ? undefined
      : "Giữ đúng 100% đề mục file mẫu tải lên và bổ sung đầy đủ slideContent (3–4 ý gọn) + speakerNotes cho từng mục chính.",
  });

  const passedCount = rules.filter((r) => r.passed).length;
  const blockingFailCount = rules.filter(
    (r) => !r.passed && r.severity === "blocking"
  ).length;

  return {
    passed: passedCount === rules.length,
    passedCount,
    totalRules: rules.length,
    blockingFailCount,
    rules,
    checkedAt: Date.now(),
  };
}

/**
 * Evidence-Anchored Ceiling (Khóa trần điểm chống AI tự chấm điểm cao ảo):
 * Nếu Luật cứng Cổng 3 gắn với tiêu chí Rubric nào bị trượt -> khống chế trần tiêu chí đó tối đa 2/4.
 */
export function applyEvidenceCeilingToRubric(
  rubric: RubricReport,
  gate3: Gate3ValidationReport,
  targetScore: number = 21
): RubricReport {
  const ruleFailed = (id: Gate3RuleResult["id"]) =>
    gate3.rules.some((r) => r.id === id && !r.passed);

  const ceilingMap: Array<{ match: RegExp; failed: boolean; reason: string }> = [
    {
      match: /plo|clo|bloom|liên kết/i,
      failed: ruleFailed("clo_full_coverage") || ruleFailed("bloom_alignment"),
      reason: "Khóa trần 2/4 do Cổng 3 phát hiện thiếu độ phủ CLO hoặc lệch bậc Bloom.",
    },
    {
      match: /chuyên môn|độ sâu|chuẩn xác/i,
      failed: ruleFailed("deep_fulltext_examples"),
      reason: "Khóa trần 2/4 do Cổng 3 phát hiện mục nội dung còn mỏng hoặc thiếu ví dụ đầy đủ.",
    },
    {
      match: /giáo trình|nguồn|ví dụ|thực tiễn/i,
      failed: ruleFailed("source_traceability_clean") || ruleFailed("deep_fulltext_examples"),
      reason: "Khóa trần 2/4 do Cổng 3 phát hiện vấn đề truy vết nguồn, rác giữ chỗ hoặc thiếu ví dụ.",
    },
    {
      match: /phân nhịp|nhận thức|3c|15–20/i,
      failed:
        ruleFailed("hook_first") ||
        ruleFailed("recap_last") ||
        ruleFailed("segment_limit") ||
        ruleFailed("three_c_complete") ||
        ruleFailed("pacing_duration_sync"),
      reason: "Khóa trần 2/4 do Cổng 3 phát hiện thiếu Hook/Recap, cấu trúc 3C hoặc lệch nhịp.",
    },
    {
      match: /mẫu|cấu trúc|slide/i,
      failed: ruleFailed("template_and_slide_discipline"),
      reason: "Khóa trần 2/4 do Cổng 3 phát hiện lệch đề mục mẫu hoặc thiếu tách bạch Slide/Notes.",
    },
    {
      match: /lượng giá|câu hỏi|flashcard/i,
      failed:
        ruleFailed("bloom_alignment") ||
        ruleFailed("flashcards_minimum") ||
        ruleFailed("assessment_pack_ready"),
      reason: "Khóa trần 2/4 do Cổng 3 phát hiện thiếu câu hỏi TN/TL, Bloom hoặc Flashcards (<3 thẻ).",
    },
    {
      match: /ngôn ngữ|rõ ràng|chuẩn mực/i,
      failed: ruleFailed("source_traceability_clean"),
      reason: "Khóa trần 2/4 do còn sót ký tự giữ chỗ [...] hoặc thẻ nguồn rác.",
    },
  ];

  const adjustedCriteria = (rubric.criteria || []).map((c) => {
    const cap = ceilingMap.find((m) => m.match.test(c.name) && m.failed);
    if (cap && c.score > 2) {
      return {
        ...c,
        score: 2,
        comment: `${c.comment} [${cap.reason}]`.trim(),
      };
    }
    return c;
  });

  const totalScore = adjustedCriteria.reduce((sum, c) => sum + c.score, 0);
  const maxScore =
    adjustedCriteria.length > 0 ? adjustedCriteria.length * 4 : rubric.maxScore || 28;
  const minScore =
    adjustedCriteria.length > 0
      ? Math.min(...adjustedCriteria.map((c) => c.score))
      : 0;
  const passed =
    gate3.blockingFailCount === 0 && totalScore >= targetScore && minScore >= 3;

  return {
    ...rubric,
    criteria: adjustedCriteria,
    totalScore,
    maxScore,
    passed,
    overallVerdict: passed
      ? rubric.overallVerdict ||
        `Đạt chuẩn xuất bản VUTECH (${totalScore}/${maxScore} điểm · ${gate3.passedCount}/${gate3.totalRules} luật Cổng 3).`
      : `${rubric.overallVerdict ? `${rubric.overallVerdict} ` : ""}[Cần nâng cấp: Cổng 3 đạt ${gate3.passedCount}/${gate3.totalRules}, Rubric ${totalScore}/${maxScore}, tiêu chí thấp nhất ${minScore}/4].`,
  };
}

/**
 * Failure Router: Quyết định cần chạy lại Agent 4, Agent 5 hay cả hai dựa trên Cổng 3 + Rubric.
 */
export function routeQualityRepairTargets(
  gate3: Gate3ValidationReport,
  rubric: RubricReport,
  targetScore: number = 21
): {
  needsRepair: boolean;
  repairAgent4: boolean;
  repairAgent5: boolean;
  failedRulesSummary: string[];
  weakCriteriaSummary: string[];
} {
  const failedRules = gate3.rules.filter((r) => !r.passed);
  const weakCriteria = (rubric.criteria || []).filter((c) => c.score <= 2);
  const minScore =
    rubric.criteria && rubric.criteria.length > 0
      ? Math.min(...rubric.criteria.map((c) => c.score))
      : 0;

  const needsRepair =
    gate3.blockingFailCount > 0 ||
    rubric.totalScore < targetScore ||
    minScore <= 2;

  if (!needsRepair) {
    return {
      needsRepair: false,
      repairAgent4: false,
      repairAgent5: false,
      failedRulesSummary: [],
      weakCriteriaSummary: [],
    };
  }

  let repairAgent4 = failedRules.some(
    (r) => r.ownerAgent === "agent4" || r.ownerAgent === "both"
  );
  let repairAgent5 = failedRules.some(
    (r) => r.ownerAgent === "agent5" || r.ownerAgent === "both"
  );

  for (const c of weakCriteria) {
    if (/lượng giá|câu hỏi|flashcard|bloom/i.test(c.name)) {
      repairAgent5 = true;
    } else {
      repairAgent4 = true;
    }
  }

  if (!repairAgent4 && !repairAgent5) {
    repairAgent4 = true;
    repairAgent5 = true;
  }

  return {
    needsRepair: true,
    repairAgent4,
    repairAgent5,
    failedRulesSummary: failedRules.map(
      (r) => `- [Luật ${r.order}: ${r.title}] ${r.detail}${r.recommendation ? ` -> Khắc phục: ${r.recommendation}` : ""}`
    ),
    weakCriteriaSummary: weakCriteria.map(
      (c) => `- [Rubric ${c.name}: ${c.score}/${c.maxScore}] ${c.comment}`
    ),
  };
}

/**
 * Monotonic Best-Guard: So sánh 2 ứng viên bài giảng xem bản mới có thực sự tốt hơn không.
 */
export function isCandidateQualityBetter(
  nextGate3: Gate3ValidationReport,
  nextRubric: RubricReport,
  prevGate3: Gate3ValidationReport,
  prevRubric: RubricReport
): boolean {
  if (nextGate3.blockingFailCount !== prevGate3.blockingFailCount) {
    return nextGate3.blockingFailCount < prevGate3.blockingFailCount;
  }
  if (nextGate3.passedCount !== prevGate3.passedCount) {
    return nextGate3.passedCount > prevGate3.passedCount;
  }
  const nextMin = Math.min(...(nextRubric.criteria || []).map((c) => c.score), 4);
  const prevMin = Math.min(...(prevRubric.criteria || []).map((c) => c.score), 4);
  if (nextRubric.totalScore !== prevRubric.totalScore) {
    return nextRubric.totalScore > prevRubric.totalScore;
  }
  return nextMin >= prevMin;
}

/**
 * Chuẩn hóa đầu ra Content JSON v3.0 theo mô hình "Nhà máy Tri thức" cho LMS / OER.
 */
export function buildContentJsonV3(material: DigitalMaterial): Record<string, unknown> {
  const gate3 = material.gate3Report || evaluateGate3Rules(material);
  const tags = Array.from(
    new Set([
      ...(material.grounding?.knowledgeBlocks || []).map((k) => k.term),
      ...(material.grounding?.keyConcepts || []).map((k) => k.term),
    ])
  )
    .filter(Boolean)
    .slice(0, 12);

  return {
    schema_version: "3.0",
    standard: "VUTECH-Knowledge-Factory-Microlearning",
    exported_at: new Date().toISOString(),
    meta: {
      institution: "Trường Đại học Công nghệ Kỹ thuật Vinh (VUTECH)",
      faculty: material.faculty,
      course: material.courseName,
      course_code: material.courseCode,
      credits: material.credits,
      lesson: material.lessonTitle,
      version: material.versionLabel || `v${material.version}.0`,
      status: material.status || "Draft",
      target_audience:
        material.grounding?.learnerProfile ||
        `Sinh viên ${material.faculty} học học phần ${material.courseName}`,
      duration_target_minutes:
        material.expectedDurationMinutes || estimateTotalLessonMinutes(material),
      tags,
      clos: material.mappings.map((m) => ({
        clo: m.cloCode,
        plo: m.ploCodes,
        bloom_level: m.bloomLevel,
        description: m.cloDescription,
      })),
    },
    empathize: {
      learner_profile: material.grounding?.learnerProfile || "",
      cognitive_barriers: material.grounding?.cognitiveBarriers || [],
    },
    knowledge_blocks:
      material.grounding?.knowledgeBlocks && material.grounding.knowledgeBlocks.length > 0
        ? material.grounding.knowledgeBlocks
        : (material.grounding?.keyConcepts || []).map((kc, idx) => ({
            kbId: `KB.${idx + 1}`,
            term: kc.term,
            coreMessage: kc.term,
            definition: kc.definition,
          })),
    learning_units_3c: (material.lessonSections || []).map((sec, idx) => ({
      unit_index: idx + 1,
      section_type: sec.sectionType || "main",
      heading: sec.heading,
      duration: sec.durationMinutes || "",
      context: sec.contextHook || "",
      content: sec.content,
      examples: sec.examples || "",
      call_to_action: sec.callToAction || "",
      key_takeaways: sec.keyTakeaways || [],
      slide_bullets: sec.slideContent || "",
      speaker_notes: sec.speakerNotes || "",
      source_reference: sec.sourceReference || "",
    })),
    pacing_plan: material.pacing,
    assessment_pack: {
      mastery_threshold_percent: material.assessments.masteryThresholdPercent ?? 75,
      warmup_questions: material.assessments.warmupQuestions,
      mid_lesson_questions: material.assessments.midLessonQuestions,
      mcq_questions: material.assessments.mcqQuestions,
      essay_questions: material.assessments.essayQuestions,
      flashcards: material.assessments.flashcards || [],
    },
    slides: material.slides || [],
    video_3c_scenes: material.videoScenes || [],
    references: material.references,
    quality_assurance: {
      gate3_rules: gate3,
      rubric_28: material.rubric,
      audit_runs: material.qualityAuditRuns || [],
    },
  };
}

function jsLiteral(value: string): string {
  return JSON.stringify(value ?? "");
}

/**
 * Sinh mã Google Apps Script 1 chạm (`quiz-form-script.js`) tạo Google Forms Quiz tự chấm điểm.
 */
export function buildGoogleFormsQuizScript(material: DigitalMaterial): string {
  const threshold = material.assessments.masteryThresholdPercent ?? 75;
  const mcqs = material.assessments.mcqQuestions || [];
  const essays = material.assessments.essayQuestions || [];
  const formTitle = `[${material.courseCode}] Kiểm tra kiến thức: ${material.lessonTitle}`;
  const formDesc =
    `Học phần: ${material.courseCode} - ${material.courseName} (${material.faculty})\n` +
    `Ngưỡng thành thạo yêu cầu: >= ${threshold}% số điểm.\n` +
    `Bộ câu hỏi chuẩn hóa CLO & Bloom tạo bởi VUTECH Teacher AI.`;

  const lines: string[] = [
    "/**",
    ` * Google Apps Script — Tạo Google Forms Quiz 1 chạm: ${material.lessonTitle}`,
    " * Hướng dẫn sử dụng (30 giây):",
    " *   1. Mở https://script.google.com -> bấm 'Dự án mới' (New project).",
    " *   2. Xóa mã mặc định, dán toàn bộ nội dung tệp này và bấm Lưu (Ctrl+S).",
    " *   3. Chọn hàm createVutechQuizForm -> bấm 'Chạy' (Run) và cấp quyền Google Forms.",
    " *   4. Lấy link cho sinh viên & link chỉnh sửa trong Nhật ký thực thi (Execution log).",
    " */",
    "function createVutechQuizForm() {",
    `  var form = FormApp.create(${jsLiteral(formTitle)});`,
    `  form.setDescription(${jsLiteral(formDesc)});`,
    "  form.setIsQuiz(true);",
    "  form.setCollectEmail(true);",
    "  form.setProgressBar(true);",
    "",
    "  form.addTextItem().setTitle('Họ và tên sinh viên').setRequired(true);",
    "  form.addTextItem().setTitle('Mã số sinh viên (MSSV) / Lớp').setRequired(true);",
    "",
  ];

  mcqs.forEach((mcq, idx) => {
    const tag = [mcq.cloCode, mcq.bloomLevel].filter(Boolean).join(" · ");
    const qTitle = `Câu ${idx + 1}${tag ? ` [${tag}]` : ""}: ${mcq.question}`;
    const okFb = mcq.explanation?.trim() || "Chính xác!";
    const wrongFb =
      mcq.optionFeedback && mcq.optionFeedback.length > 0
        ? `${okFb}\nPhân tích phương án: ${mcq.optionFeedback
            .map((fb, fi) => `${String.fromCharCode(65 + fi)}) ${fb}`)
            .join(" | ")}`
        : `Chưa chính xác. ${okFb}`;

    lines.push(`  var q${idx + 1} = form.addMultipleChoiceItem();`);
    lines.push(`  q${idx + 1}.setTitle(${jsLiteral(qTitle)});`);
    lines.push(`  q${idx + 1}.setPoints(2);`);
    lines.push(`  q${idx + 1}.setRequired(true);`);
    lines.push(`  q${idx + 1}.setChoices([`);
    (mcq.options || []).forEach((opt, oi) => {
      const comma = oi < mcq.options.length - 1 ? "," : "";
      lines.push(
        `    q${idx + 1}.createChoice(${jsLiteral(opt)}, ${oi === mcq.correctIndex ? "true" : "false"})${comma}`
      );
    });
    lines.push("  ]);");
    lines.push(
      `  q${idx + 1}.setFeedbackForCorrect(FormApp.createFeedback().setText(${jsLiteral(okFb)}).build());`
    );
    lines.push(
      `  q${idx + 1}.setFeedbackForIncorrect(FormApp.createFeedback().setText(${jsLiteral(wrongFb)}).build());`
    );
    lines.push("");
  });

  if (essays.length > 0) {
    lines.push("  form.addSectionHeaderItem().setTitle('PHẦN TỰ LUẬN & TÌNH HUỐNG VẬN DỤNG');");
    essays.forEach((eq, idx) => {
      const tag = [eq.cloCode, eq.bloomLevel].filter(Boolean).join(" · ");
      lines.push(`  var e${idx + 1} = form.addParagraphTextItem();`);
      lines.push(
        `  e${idx + 1}.setTitle(${jsLiteral(`Tự luận ${idx + 1}${tag ? ` [${tag}]` : ""}: ${eq.prompt}`)});`
      );
      lines.push(
        `  e${idx + 1}.setHelpText(${jsLiteral(`Gợi ý tiêu chí chấm: ${eq.gradingGuide}`)});`
      );
      lines.push(`  e${idx + 1}.setPoints(5);`);
      lines.push("");
    });
  }

  lines.push("  Logger.log('=== TẠO GOOGLE FORMS QUIZ VUTECH THÀNH CÔNG ===');");
  lines.push("  Logger.log('Link cho sinh viên: ' + form.getPublishedUrl());");
  lines.push("  Logger.log('Link giảng viên chỉnh sửa: ' + form.getEditUrl());");
  lines.push("}");
  return lines.join("\n");
}
