import type {
  DigitalMaterial,
  SlideItem,
  SlideLayoutType,
} from "../types/vutech";

export interface SlideQaCheckItem {
  id: string;
  title: string;
  passed: boolean;
  detail: string;
}

export interface SlideDeckQaReport {
  passed: boolean;
  passedCount: number;
  totalChecks: number;
  diversityCount: number;
  overflowRiskCount: number;
  checks: SlideQaCheckItem[];
}

function cleanLine(text: string): string {
  return (text || "")
    .replace(/^[\s•\-*–—▪◦]+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitLabelAndDetail(bullet: string): { head: string; tail: string } | null {
  // Chỉ tách ở dấu hai chấm có khoảng trắng hoặc dấu gạch ngang có khoảng trắng 2 bên
  // (tuyệt đối KHÔNG tách bên trong khoảng số như "5–20 ms" hay từ ghép "Cortex-M"!)
  const match = bullet.match(/^(.{3,48}?)(?::\s+|\s+[–—-]\s+)(.+)$/);
  if (!match) return null;
  return { head: match[1].trim(), tail: match[2].trim() };
}
function wordCount(text: string): number {
  const clean = cleanLine(text);
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

function shortenBulletForSlide(raw: string, maxWords = 20): {
  short: string;
  wasTrimmed: boolean;
} {
  const clean = cleanLine(raw);
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return { short: clean, wasTrimmed: false };
  // Cắt gọn ở dấu câu gần nhất nếu có
  const firstClause = clean.split(/[.;!?]\s+/)[0] || "";
  if (firstClause && wordCount(firstClause) >= 6 && wordCount(firstClause) <= maxWords + 3) {
    return { short: firstClause.trim(), wasTrimmed: true };
  }
  return {
    short: words.slice(0, maxWords).join(" ") + "…",
    wasTrimmed: true,
  };
}

function extractBulletsFromSlideContent(
  slideContent?: string,
  fallbackText?: string
): string[] {
  const rawLines = (slideContent || "")
    .split(/\r?\n+/)
    .map(cleanLine)
    .filter((l) => l.length >= 4);
  if (rawLines.length >= 2) {
    return rawLines.slice(0, 4).map((l) => shortenBulletForSlide(l, 18).short);
  }
  const sentences = (fallbackText || "")
    .split(/(?<=[.!?])\s+|\r?\n+/)
    .map(cleanLine)
    .filter((l) => l.length >= 12);
  return sentences.slice(0, 4).map((s) => shortenBulletForSlide(s, 18).short);
}

/**
 * Tạo bộ Slide đồ họa 16:9 tức thì từ dữ liệu bài giảng đã có — TỐN 0 LƯỢT GEMINI API!
 * Cứu cánh hoàn hảo cho tài khoản Gemini Free hoặc khi cần Slide đẹp trong < 1 giây.
 */
export function buildInstantSlideDeckNoApi(material: DigitalMaterial): SlideItem[] {
  const slides: SlideItem[] = [];
  const sections = material.lessonSections || [];
  const kbs =
    material.grounding?.knowledgeBlocks && material.grounding.knowledgeBlocks.length > 0
      ? material.grounding.knowledgeBlocks
      : (material.grounding?.keyConcepts || []).map((kc, idx) => ({
          kbId: `KB.${idx + 1}`,
          term: kc.term,
          coreMessage: kc.definition,
          definition: kc.definition,
        }));
  const defaultClo = material.mappings?.[0]?.cloCode || "CLO1";

  // 1. Hero mở bài (Context Hook) — dùng đúng các ý dẫn nhập của mục Khởi động để không trùng Slide 2 Mục tiêu
  const firstSec = sections[0];
  const warmupBullets = extractBulletsFromSlideContent(
    firstSec?.slideContent,
    firstSec?.callToAction || firstSec?.content
  );
  slides.push({
    slideNumber: 1,
    layout: "section_hero",
    title: shortenBulletForSlide(firstSec?.heading || material.lessonTitle, 15).short,
    subtitle:
      firstSec?.contextHook ||
      material.grounding?.sourceHighlights ||
      material.lessonObjectives[0] ||
      `Giới thiệu tổng quan bài học ${material.lessonTitle}`,
    cloTag: defaultClo,
    keyMessage:
      firstSec?.callToAction ||
      material.lessonObjectives[0] ||
      `Nắm vững nền tảng & vận dụng thực tiễn bài ${material.lessonTitle}`,
    bullets:
      warmupBullets.length > 0
        ? warmupBullets.slice(0, 3)
        : (material.lessonObjectives || []).slice(0, 3).map((o) => shortenBulletForSlide(o, 18).short),
    visualSuggestion: "Hình minh họa tình huống dẫn nhập thực tế ngành kỹ thuật.",
    speakerNotes:
      firstSec?.speakerNotes ||
      firstSec?.content ||
      `Dẫn nhập buổi học ${material.lessonTitle} bằng câu hỏi gợi mở thực tế.`,
  });

  // 2. Thẻ chỉ số / Trụ cột Khối tri thức nguyên tử (KB)
  if (kbs.length >= 2) {
    slides.push({
      slideNumber: slides.length + 1,
      layout: "kpi_highlights",
      title: "Khối tri thức cốt lõi (Knowledge Blocks)",
      subtitle: "Các khái niệm nền tảng cần nắm vững trong bài học",
      cloTag: defaultClo,
      keyMessage:
        material.grounding?.sourceHighlights
          ? shortenBulletForSlide(material.grounding.sourceHighlights, 20).short
          : "Nắm chắc từng khối tri thức nguyên tử trước khi vận dụng thực hành.",
      bullets: kbs.slice(0, 4).map((k) => `${k.term}: ${shortenBulletForSlide(k.coreMessage || k.definition, 14).short}`),
      highlightStats: kbs.slice(0, 3).map((k, idx) => ({
        value: k.kbId || `KB.${idx + 1}`,
        label: shortenBulletForSlide(k.term, 6).short,
        caption: shortenBulletForSlide(k.coreMessage || k.definition, 16).short,
      })),
      visualSuggestion: "Sơ đồ 3 trụ cột khái niệm trọng tâm của bài.",
      speakerNotes: kbs
        .slice(0, 4)
        .map((k) => `- ${k.term}: ${k.definition}`)
        .join("\n"),
    });
  }

  // 2b. Slide Bảng biểu chuẩn (Ma trận CLO – PLO – Bloom & Phân bổ hoạt động, 0 API!)
  if (material.mappings && material.mappings.length >= 2) {
    slides.push({
      slideNumber: slides.length + 1,
      layout: "table_matrix",
      title: "Ma trận Chuẩn đầu ra & Yêu cầu cần đạt",
      subtitle: `Liên kết trực tiếp CLO – PLO – Mức độ Bloom bài ${material.lessonTitle}`,
      cloTag: material.mappings.map((m) => m.cloCode).slice(0, 3).join(" · "),
      keyMessage:
        "Mọi nội dung giảng dạy và câu hỏi lượng giá đều bám sát ma trận chuẩn đầu ra.",
      bullets: material.mappings
        .slice(0, 3)
        .map((m) => `${m.cloCode} (${m.bloomLevel}): ${shortenBulletForSlide(m.cloDescription, 14).short}`),
      tableData: {
        headers: ["Mã CLO", "Ánh xạ PLO", "Mức Bloom", "Yêu cầu đầu ra trọng tâm"],
        rows: material.mappings.slice(0, 5).map((m) => [
          m.cloCode,
          m.ploCodes || "PLO",
          m.bloomLevel || "Vận dụng",
          shortenBulletForSlide(m.cloDescription || m.contributionNote, 18).short,
        ]),
        caption: `Bảng chuẩn đầu ra học phần ${material.courseCode} — ${material.courseName}`,
      },
      visualSuggestion: "Bảng ma trận chuẩn đầu ra native PowerPoint có thể chỉnh sửa trực tiếp.",
      speakerNotes: material.mappings
        .map((m) => `- ${m.cloCode} (${m.ploCodes} · ${m.bloomLevel}): ${m.cloDescription}`)
        .join("\n"),
    });
  }

  // 3. Các slide nội dung chính luân phiên bố cục đồ họa (Process Flow -> Split Cards -> Worked Example)
  const mainSections = sections.filter(
    (s, idx) =>
      s.sectionType === "main" ||
      (s.sectionType !== "warmup" &&
        s.sectionType !== "summary" &&
        idx > 0 &&
        idx < sections.length - 1)
  );
  const contentSource = mainSections.length > 0 ? mainSections : sections.slice(1, -1);

  contentSource.slice(0, 5).forEach((sec, idx) => {
    const bullets = extractBulletsFromSlideContent(sec.slideContent, sec.content);
    const hasFormulaOrCode =
      Boolean(sec.examples && sec.examples.trim().length >= 45) &&
      (idx % 2 === 1 || /công thức|code|mã nguồn|ví dụ|bài toán|tính|lập trình|http|sql/i.test(`${sec.heading} ${sec.examples}`));

    const cloTag =
      material.mappings?.[idx % Math.max(1, material.mappings.length)]?.cloCode ||
      defaultClo;

    if (hasFormulaOrCode && sec.examples) {
      slides.push({
        slideNumber: slides.length + 1,
        layout: "worked_example",
        title: shortenBulletForSlide(sec.heading, 15).short,
        subtitle: sec.contextHook ? shortenBulletForSlide(sec.contextHook, 18).short : undefined,
        cloTag,
        keyMessage:
          sec.keyTakeaways?.[0] ||
          bullets[0] ||
          `Vận dụng ${sec.heading} qua ví dụ thực tiễn`,
        bullets: bullets.length > 0 ? bullets : [shortenBulletForSlide(sec.content, 18).short],
        codeOrFormula: sec.examples.trim().slice(0, 520),
        visualSuggestion: "Minh họa trực quan ví dụ/mã nguồn kèm kết quả chạy thực tế.",
        speakerNotes: [sec.speakerNotes, sec.content.slice(0, 400)]
          .filter(Boolean)
          .join("\n\n"),
      });
    } else if (idx === 0 && bullets.length >= 3) {
      slides.push({
        slideNumber: slides.length + 1,
        layout: "process_flow",
        title: shortenBulletForSlide(sec.heading, 15).short,
        subtitle: sec.contextHook ? shortenBulletForSlide(sec.contextHook, 18).short : undefined,
        cloTag,
        keyMessage:
          sec.callToAction
            ? shortenBulletForSlide(sec.callToAction, 20).short
            : sec.keyTakeaways?.[0] || bullets[0],
        bullets,
        diagramNodes: bullets.slice(0, 4).map((b, bi) => {
          const split = splitLabelAndDetail(b);
          return {
            step: `0${bi + 1}`,
            title: split ? shortenBulletForSlide(split.head, 7).short : `Bước ${bi + 1}`,
            detail: shortenBulletForSlide(split ? split.tail : b, 16).short,
          };
        }),
        visualSuggestion: "Sơ đồ quy trình từng bước nối mũi tên ngang.",
        speakerNotes: [sec.speakerNotes, sec.content.slice(0, 450)]
          .filter(Boolean)
          .join("\n\n"),
      });
    } else {
      slides.push({
        slideNumber: slides.length + 1,
        layout: "split_cards",
        title: shortenBulletForSlide(sec.heading, 15).short,
        subtitle: sec.contextHook ? shortenBulletForSlide(sec.contextHook, 18).short : undefined,
        cloTag,
        keyMessage:
          sec.keyTakeaways?.[0] ||
          (sec.callToAction ? shortenBulletForSlide(sec.callToAction, 18).short : undefined) ||
          bullets[0],
        bullets: bullets.length > 0 ? bullets : [shortenBulletForSlide(sec.content, 18).short],
        visualSuggestion: "Thẻ nội dung có đánh số kết hợp khối thông điệp cốt lõi.",
        speakerNotes: [sec.speakerNotes, sec.examples ? `Ví dụ: ${sec.examples}` : ""]
          .filter(Boolean)
          .join("\n\n"),
      });
    }
  });

  // 4. Slide Quiz tương tác 2x2 lấy từ câu trắc nghiệm tốt nhất (ẩn đáp án vào Speaker Notes!)
  const bestMcq = material.assessments?.mcqQuestions?.[0];
  if (bestMcq && bestMcq.options?.length >= 2) {
    const answerLetter = String.fromCharCode(65 + (bestMcq.correctIndex || 0));
    slides.push({
      slideNumber: slides.length + 1,
      layout: "quiz_interactive",
      title: "Kiểm tra nhanh tại lớp (Checkpoint Quiz)",
      subtitle: bestMcq.question,
      cloTag: [bestMcq.cloCode, bestMcq.bloomLevel].filter(Boolean).join(" · ") || defaultClo,
      keyMessage: "Thảo luận nhanh trong 60 giây trước khi giảng viên công bố đáp án.",
      bullets: bestMcq.options.slice(0, 4),
      quizOptions: bestMcq.options.slice(0, 4).map((o) => shortenBulletForSlide(o, 16).short),
      visualSuggestion: "4 ô đáp án A/B/C/D cho sinh viên giơ tay chọn nhanh.",
      speakerNotes: `ĐÁP ÁN ĐÚNG: ${answerLetter}. ${bestMcq.options[bestMcq.correctIndex] || ""}\nGiải thích: ${bestMcq.explanation}`,
    });
  }

  // 5. Slide Tổng kết & Call to Action
  const lastSec = sections[sections.length - 1];
  const summaryBullets = [
    ...(lastSec?.keyTakeaways || []),
    ...(material.lessonObjectives || []),
  ]
    .map((b) => shortenBulletForSlide(b, 18).short)
    .filter(Boolean)
    .slice(0, 3);

  slides.push({
    slideNumber: slides.length + 1,
    layout: "summary_takeaways",
    title: lastSec?.heading || "Tổng kết & Nhiệm vụ vận dụng",
    subtitle: lastSec?.callToAction || "Củng cố 3 trọng tâm & thực hành sau buổi học",
    cloTag: material.mappings.map((m) => m.cloCode).slice(0, 2).join(" · ") || defaultClo,
    keyMessage:
      lastSec?.callToAction ||
      `Hoàn thành bài trắc nghiệm đạt ≥ ${material.assessments?.masteryThresholdPercent ?? 75}% và ôn tập thẻ Flashcards.`,
    bullets:
      summaryBullets.length > 0
        ? summaryBullets
        : ["Hệ thống hóa kiến thức trọng tâm", "Vận dụng vào tình huống thực tế", "Hoàn thành lượng giá cuối bài"],
    visualSuggestion: "3 thẻ tổng kết có đánh số lớn kèm khung dặn dò cuối slide.",
    speakerNotes:
      lastSec?.speakerNotes ||
      lastSec?.content ||
      "Chốt lại 3 ý cốt lõi và giao nhiệm vụ tự học cho buổi kế tiếp.",
  });

  return auditAndPolishSlideDeck(slides, material).slides;
}

/**
 * Bộ Kiểm định & Tự tối ưu Đồ họa Slide bằng Code (0 lượt Gemini API):
 * - Chống lặp 2 layout liền nhau
 * - Đảm bảo dữ liệu khớp đúng layout (diagramNodes / highlightStats / quizOptions)
 * - Cắt gọn bullet quá dài (chuyển phần mở rộng sang Speaker Notes) để chống tràn chữ
 * - Đánh giá 5 tiêu chí đồ họa Slide QA
 */
export function auditAndPolishSlideDeck(
  rawSlides: SlideItem[],
  material: DigitalMaterial,
  options?: { preserveUserEdits?: boolean }
): { slides: SlideItem[]; report: SlideDeckQaReport } {
  const preserveUserEdits = Boolean(options?.preserveUserEdits);
  if (!Array.isArray(rawSlides) || rawSlides.length === 0) {
    return {
      slides: [],
      report: {
        passed: false,
        passedCount: 0,
        totalChecks: 5,
        diversityCount: 0,
        overflowRiskCount: 0,
        checks: [],
      },
    };
  }

  const alternateLayouts: SlideLayoutType[] = [
    "split_cards",
    "kpi_highlights",
    "process_flow",
    "comparison_grid",
  ];

  let prevLayout: SlideLayoutType | null = null;
  let overflowRiskCount = 0;

  const polished: SlideItem[] = rawSlides.map((raw, idx) => {
    let layout: SlideLayoutType = raw.imageDataUrl
      ? "diagram_showcase"
      : raw.layout || "split_cards";

    // Chống 2 slide liên tiếp dùng chung 1 layout khi khởi tạo (nhưng tôn trọng tuyệt đối bố cục GV tự chọn khi chỉnh sửa!)
    if (
      !preserveUserEdits &&
      prevLayout &&
      layout === prevLayout &&
      layout !== "quiz_interactive" &&
      layout !== "summary_takeaways" &&
      layout !== "table_matrix" &&
      layout !== "chart_visual" &&
      layout !== "diagram_showcase"
    ) {
      if (raw.diagramNodes && raw.diagramNodes.length >= 2 && prevLayout !== "process_flow") {
        layout = "process_flow";
      } else if (raw.highlightStats && raw.highlightStats.length >= 2 && prevLayout !== "kpi_highlights") {
        layout = "kpi_highlights";
      } else if (raw.codeOrFormula && prevLayout !== "worked_example") {
        layout = "worked_example";
      } else {
        const nextChoice =
          alternateLayouts.find((al) => al !== prevLayout) || "kpi_highlights";
        layout = nextChoice;
      }
    }
    prevLayout = layout;

    // Gọn hóa bullets tránh tràn khung PowerPoint (chuyển nguyên văn dài vào speakerNotes)
    const trimmedNotes: string[] = [];
    const cleanBullets = (raw.bullets || [])
      .map((b) => {
        const res = shortenBulletForSlide(b, 20);
        if (res.wasTrimmed) trimmedNotes.push(cleanLine(b));
        return res.short;
      })
      .filter(Boolean)
      .slice(0, 4);

    const next: SlideItem = {
      ...raw,
      slideNumber: idx + 1,
      layout,
      title: shortenBulletForSlide(raw.title || `Slide ${idx + 1}`, 15).short,
      bullets: cleanBullets,
      keyMessage: raw.keyMessage
        ? shortenBulletForSlide(raw.keyMessage, 22).short
        : undefined,
      speakerNotes:
        trimmedNotes.length > 0 && !raw.speakerNotes?.includes(trimmedNotes[0].slice(0, 24))
          ? `${raw.speakerNotes || ""}\n\n[Chi tiết mở rộng từ slide]:\n${trimmedNotes.map((t) => `• ${t}`).join("\n")}`.trim()
          : raw.speakerNotes || "",
    };

    // Bổ sung dữ liệu khớp layout nếu AI để trống
    if (layout === "process_flow" && (!next.diagramNodes || next.diagramNodes.length < 2)) {
      next.diagramNodes = (next.bullets.length >= 2 ? next.bullets : [next.title, next.keyMessage || "Thực thi"])
        .slice(0, 4)
        .map((b, bi) => {
          const split = splitLabelAndDetail(b);
          return {
            step: `0${bi + 1}`,
            title: split ? shortenBulletForSlide(split.head, 7).short : `Bước ${bi + 1}`,
            detail: shortenBulletForSlide(split ? split.tail : b, 16).short,
          };
        });
    }
    if (layout === "kpi_highlights" && (!next.highlightStats || next.highlightStats.length < 2)) {
      next.highlightStats = (next.bullets.length >= 2 ? next.bullets : [next.title, next.keyMessage || "Trọng tâm"])
        .slice(0, 3)
        .map((b, bi) => {
          const split = splitLabelAndDetail(b);
          return {
            value: `0${bi + 1}`,
            label: split ? shortenBulletForSlide(split.head, 7).short : `Trọng tâm ${bi + 1}`,
            caption: shortenBulletForSlide(split ? split.tail : b, 16).short,
          };
        });
    }
    if (layout === "quiz_interactive" && (!next.quizOptions || next.quizOptions.length < 2)) {
      const mcq = material.assessments?.mcqQuestions?.[0];
      if (mcq && mcq.options?.length >= 2) {
        next.subtitle = next.subtitle || mcq.question;
        next.quizOptions = mcq.options.slice(0, 4).map((o) => shortenBulletForSlide(o, 16).short);
      } else {
        next.quizOptions = next.bullets.slice(0, 4);
      }
    }

    // Kiểm tra mật độ chữ (tránh slide quá dày > 95 từ)
    const totalWords =
      wordCount(next.title) +
      wordCount(next.subtitle || "") +
      next.bullets.reduce((s, b) => s + wordCount(b), 0);
    if (totalWords > 95) {
      overflowRiskCount++;
    }

    return next;
  });

  // Đảm bảo có ít nhất 1 slide Quiz tương tác khi khởi tạo bộ slide (không tự chèn lại nếu GV đã chủ động xóa/chỉnh sửa)
  const hasQuizSlide = polished.some((s) => s.layout === "quiz_interactive");
  const fallbackMcq = material.assessments?.mcqQuestions?.[0];
  if (
    !preserveUserEdits &&
    !hasQuizSlide &&
    fallbackMcq &&
    fallbackMcq.options?.length >= 2 &&
    polished.length >= 3
  ) {
    const answerLetter = String.fromCharCode(65 + (fallbackMcq.correctIndex || 0));
    const quizSlide: SlideItem = {
      slideNumber: polished.length,
      layout: "quiz_interactive",
      title: "Kiểm tra nhanh tại lớp (Checkpoint Quiz)",
      subtitle: fallbackMcq.question,
      cloTag: [fallbackMcq.cloCode, fallbackMcq.bloomLevel].filter(Boolean).join(" · "),
      keyMessage: "Thảo luận nhanh trước khi giảng viên phân tích đáp án.",
      bullets: fallbackMcq.options.slice(0, 4),
      quizOptions: fallbackMcq.options.slice(0, 4).map((o) => shortenBulletForSlide(o, 16).short),
      visualSuggestion: "4 ô đáp án 2×2 tương tác tại lớp.",
      speakerNotes: `ĐÁP ÁN ĐÚNG: ${answerLetter}. ${fallbackMcq.options[fallbackMcq.correctIndex] || ""}\nGiải thích: ${fallbackMcq.explanation}`,
    };
    polished.splice(polished.length - 1, 0, quizSlide);
    polished.forEach((s, i) => {
      s.slideNumber = i + 1;
    });
  }

  const uniqueLayouts = new Set(polished.map((s) => s.layout || "split_cards"));
  const hasConsecutiveDup = polished.some(
    (s, i) => i > 0 && s.layout === polished[i - 1].layout
  );
  const allHaveNotes = polished.every((s) => (s.speakerNotes || "").trim().length >= 15);
  const hasVisualVariety = uniqueLayouts.size >= Math.min(4, polished.length);
  const hasClosing = polished[polished.length - 1]?.layout === "summary_takeaways" ||
    /tổng kết|kết luận|củng cố|vận dụng/i.test(polished[polished.length - 1]?.title || "");

  const checks: SlideQaCheckItem[] = [
    {
      id: "layout_diversity",
      title: "Đa dạng bố cục đồ họa",
      passed: hasVisualVariety && !hasConsecutiveDup,
      detail: `${uniqueLayouts.size} kiểu bố cục đồ họa khác nhau${hasConsecutiveDup ? " (có trang trùng liền nhau)" : ", không trùng lặp liên tiếp"}.`,
    },
    {
      id: "concise_density",
      title: "Kỷ luật 1 Slide = 1 Thông điệp (chống tràn chữ)",
      passed: overflowRiskCount === 0,
      detail:
        overflowRiskCount === 0
          ? "Mật độ chữ trên toàn bộ slide gọn gàng, không tràn khung PowerPoint."
          : `Có ${overflowRiskCount} slide hơi nhiều chữ (đã tự bật cỡ chữ thích ứng khi xuất .pptx).`,
    },
    {
      id: "interactive_checkpoint",
      title: "Có tương tác / Quiz kiểm tra nhanh",
      passed: polished.some((s) => s.layout === "quiz_interactive"),
      detail: polished.some((s) => s.layout === "quiz_interactive")
        ? "Đã tích hợp slide Checkpoint Quiz 2×2 (đáp án nằm gọn trong Speaker Notes)."
        : "Chưa có slide Quiz tương tác.",
    },
    {
      id: "speaker_notes",
      title: "Tách bạch Lời giảng (Speaker Notes)",
      passed: allHaveNotes,
      detail: allHaveNotes
        ? "100% slide đều có lời giảng chi tiết cho giảng viên trình bày."
        : "Một số slide còn thiếu Speaker Notes chi tiết.",
    },
    {
      id: "closing_cta",
      title: "Có trang Tổng kết & Vận dụng cuối bài",
      passed: hasClosing,
      detail: hasClosing
        ? "Trang cuối chốt trọng tâm bài học và nhiệm vụ Call to Action."
        : "Nên có trang Tổng kết & Dặn dò ở cuối bộ slide.",
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;

  return {
    slides: polished,
    report: {
      passed: passedCount >= 4,
      passedCount,
      totalChecks: checks.length,
      diversityCount: uniqueLayouts.size,
      overflowRiskCount,
      checks,
    },
  };
}
