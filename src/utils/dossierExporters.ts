import type { Paragraph, Table, TableCell, TextRun } from "docx";
import type { DigitalMaterial, VutechTemplateData } from "../types/vutech";
import type { GeneratedCustomDossier } from "../services/geminiService";
import { sanitizeLessonDocxName } from "./exporters";
import {
  buildContentJsonV3,
  buildGoogleFormsQuizScript,
  evaluateGate3Rules,
} from "./qualityGateEngine";
import {
  auditAndPolishSlideDeck,
  buildInstantSlideDeckNoApi,
} from "./slideDeckQuality";

type DocxLib = typeof import("docx");

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function makeDocxBuilders(docx: DocxLib) {
  const { AlignmentType, BorderStyle, HeadingLevel, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } = docx;

  const BORDER_LIGHT = {
    top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  };
  const BORDER_NONE = {
    top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
    right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  };

  const makeHeaderBanner = (faculty: string): Table =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              borders: BORDER_NONE,
              width: { size: 50, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH",
                      bold: true,
                      size: 21,
                      color: "1E3A8A",
                      font: "Times New Roman",
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: (faculty || "KHOA CHUYÊN MÔN").toUpperCase(),
                      bold: true,
                      size: 20,
                      color: "334155",
                      font: "Times New Roman",
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              borders: BORDER_NONE,
              width: { size: 50, type: WidthType.PERCENTAGE },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
                      bold: true,
                      size: 21,
                      color: "0F172A",
                      font: "Times New Roman",
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: "Độc lập – Tự do – Hạnh phúc",
                      bold: true,
                      italics: true,
                      size: 21,
                      color: "0F172A",
                      font: "Times New Roman",
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    });

  const makeTitle = (title: string, subtitle: string): Paragraph[] => [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 80 },
      children: [
        new TextRun({
          text: title,
          bold: true,
          size: 28,
          color: "1E3A8A",
          font: "Times New Roman",
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: subtitle,
          italics: true,
          size: 22,
          color: "475569",
          font: "Times New Roman",
        }),
      ],
    }),
  ];

  const makeHeading = (text: string): Paragraph =>
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 240, after: 100 },
      children: [
        new TextRun({
          text,
          bold: true,
          size: 24,
          color: "1E3A8A",
          font: "Times New Roman",
        }),
      ],
    });

  const makePara = (text: string, boldPrefix?: string): Paragraph => {
    const runs: TextRun[] = [];
    if (boldPrefix) {
      runs.push(
        new TextRun({
          text: `${boldPrefix} `,
          bold: true,
          size: 22,
          color: "0F172A",
          font: "Times New Roman",
        })
      );
    }
    runs.push(
      new TextRun({
        text,
        size: 22,
        color: "0F172A",
        font: "Times New Roman",
      })
    );
    return new Paragraph({
      spacing: { after: 90, line: 276 },
      children: runs,
    });
  };

  const makeCell = (text: string, bold = false, shaded = false): TableCell =>
    new TableCell({
      borders: BORDER_LIGHT,
      shading: shaded ? { fill: "EFF6FF" } : undefined,
      margins: { top: 85, bottom: 85, left: 115, right: 115 },
      children: text.split(/\r?\n/).map(
        (line) =>
          new Paragraph({
            spacing: { after: 35, line: 245 },
            children: [
              new TextRun({
                text: line,
                bold,
                size: 21,
                color: bold ? "1E3A8A" : "0F172A",
                font: "Times New Roman",
              }),
            ],
          })
      ),
    });

  return { makeHeaderBanner, makeTitle, makeHeading, makePara, makeCell };
}

/**
 * 1. Hồ sơ Ngân hàng Câu hỏi, Đáp án & Flashcards chuẩn CLO/Bloom (.docx)
 */
export async function buildQuestionBankDocxBlob(
  material: DigitalMaterial
): Promise<Blob> {
  const docx = await import("docx");
  const { Document, Packer, Table, TableRow, WidthType } = docx;
  const { makeHeaderBanner, makeTitle, makeHeading, makePara, makeCell } =
    makeDocxBuilders(docx);

  const children: Array<Paragraph | Table> = [
    makeHeaderBanner(material.faculty),
    ...makeTitle(
      "NGÂN HÀNG CÂU HỎI LƯỢNG GIÁ & ĐÁP ÁN CHUẨN CLO/BLOOM",
      `Học phần: ${material.courseCode} — ${material.courseName} · Bài: ${material.lessonTitle} (Ngưỡng thành thạo ≥ ${material.assessments.masteryThresholdPercent ?? 75}%)`
    ),
  ];

  // Ma trận ánh xạ CLO
  if (material.mappings.length > 0) {
    children.push(makeHeading("I. MA TRẬN CHUẨN ĐẦU RA (CLO – PLO – BLOOM)"));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("Mã CLO", true, true),
              makeCell("Mô tả CLO", true, true),
              makeCell("Ánh xạ PLO", true, true),
              makeCell("Bậc Bloom", true, true),
            ],
          }),
          ...material.mappings.map(
            (m) =>
              new TableRow({
                children: [
                  makeCell(m.cloCode, true),
                  makeCell(m.cloDescription),
                  makeCell(m.ploCodes),
                  makeCell(m.bloomLevel),
                ],
              })
          ),
        ],
      })
    );
  }

  // Trắc nghiệm + giải thích phương án nhiễu
  children.push(makeHeading("II. BỘ CÂU HỎI TRẮC NGHIỆM KHÁCH QUAN & PHẢN HỒI ĐÁP ÁN"));
  material.assessments.mcqQuestions.forEach((mcq, idx) => {
    const tag = [mcq.cloCode, mcq.bloomLevel].filter(Boolean).join(" · ");
    children.push(makePara(`${mcq.question}${tag ? ` [${tag}]` : ""}`, `Câu ${idx + 1}:`));
    mcq.options.forEach((opt, oi) => {
      const letter = String.fromCharCode(65 + oi);
      const isRight = oi === mcq.correctIndex;
      const fb = mcq.optionFeedback?.[oi];
      children.push(
        makePara(
          `   ${letter}. ${opt}${isRight ? "  [ĐÁP ÁN ĐÚNG]" : ""}${fb ? ` — ${fb}` : ""}`
        )
      );
    });
    children.push(makePara(mcq.explanation, "   Giải thích:"));
  });

  // Tự luận
  children.push(makeHeading("III. CÂU HỎI TỰ LUẬN / TÌNH HUỐNG VẬN DỤNG & HƯỚNG DẪN CHẤM"));
  material.assessments.essayQuestions.forEach((eq, idx) => {
    const tag = [eq.cloCode, eq.bloomLevel].filter(Boolean).join(" · ");
    children.push(makePara(`${eq.prompt}${tag ? ` [${tag}]` : ""}`, `Câu tự luận ${idx + 1}:`));
    children.push(makePara(eq.gradingGuide, "   Tiêu chí chấm điểm:"));
  });

  // Flashcards
  if (material.assessments.flashcards && material.assessments.flashcards.length > 0) {
    children.push(makeHeading("IV. BỘ THẺ GHI NHỚ ÔN TẬP (FLASHCARDS)"));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("STT", true, true),
              makeCell("Mặt trước (Thuật ngữ / Câu hỏi)", true, true),
              makeCell("Mặt sau (Bản chất cốt lõi)", true, true),
              makeCell("CLO / Mẹo nhớ", true, true),
            ],
          }),
          ...material.assessments.flashcards.map(
            (fc, idx) =>
              new TableRow({
                children: [
                  makeCell(`${idx + 1}`, true),
                  makeCell(fc.front),
                  makeCell(fc.back),
                  makeCell([fc.cloCode, fc.hint].filter(Boolean).join(" · ") || "—"),
                ],
              })
          ),
        ],
      })
    );
  }

  const doc = new Document({ sections: [{ children }] });
  return Packer.toBlob(doc);
}

export async function exportQuestionBankDocx(material: DigitalMaterial): Promise<void> {
  const blob = await buildQuestionBankDocxBlob(material);
  triggerDownload(
    blob,
    `${sanitizeLessonDocxName(material.lessonTitle)} - Ngan hang cau hoi.docx`
  );
}

/**
 * 2. Phiếu Bài tập Thực hành / Thảo luận phát cho Sinh viên (.docx — không lộ đáp án)
 */
export async function buildPracticeWorksheetDocxBlob(
  material: DigitalMaterial
): Promise<Blob> {
  const docx = await import("docx");
  const { Document, Packer, Table, TableRow, WidthType } = docx;
  const { makeHeaderBanner, makeTitle, makeHeading, makePara, makeCell } =
    makeDocxBuilders(docx);

  const children: Array<Paragraph | Table> = [
    makeHeaderBanner(material.faculty),
    ...makeTitle(
      "PHIẾU HỌC TẬP & BÀI TẬP VẬN DỤNG SINH VIÊN",
      `Học phần: ${material.courseCode} — ${material.courseName} · Bài: ${material.lessonTitle}`
    ),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            makeCell("Họ và tên sinh viên: ............................................"),
            makeCell("MSSV / Lớp: ........................................"),
          ],
        }),
      ],
    }),
  ];

  children.push(makeHeading("I. MỤC TIÊU CẦN ĐẠT SAU BUỔI HỌC"));
  material.lessonObjectives.forEach((o, i) => children.push(makePara(`${i + 1}. ${o}`)));

  const tasks = material.lessonSections.filter(
    (s) => s.contextHook || s.callToAction || s.sectionType === "activity"
  );
  if (tasks.length > 0) {
    children.push(makeHeading("II. TÌNH HUỐNG KHỞI ĐỘNG & NHIỆM VỤ VẬN DỤNG TẠI LỚP"));
    tasks.forEach((sec, idx) => {
      children.push(makePara(sec.heading, `Nhiệm vụ ${idx + 1}:`));
      if (sec.contextHook) children.push(makePara(sec.contextHook, "   Tình huống:"));
      if (sec.callToAction) children.push(makePara(sec.callToAction, "   Yêu cầu thực hiện:"));
      children.push(makePara("   Bài làm / Ghi chú: ......................................................................................"));
    });
  }

  children.push(makeHeading("III. CÂU HỎI TỰ KIỂM TRA NHANH (TRẮC NGHIỆM)"));
  material.assessments.mcqQuestions.forEach((mcq, idx) => {
    children.push(makePara(mcq.question, `Câu ${idx + 1}:`));
    mcq.options.forEach((opt, oi) => {
      children.push(makePara(`   ${String.fromCharCode(65 + oi)}. ${opt}`));
    });
  });

  if (material.assessments.essayQuestions.length > 0) {
    children.push(makeHeading("IV. BÀI TẬP TỰ LUẬN / VẬN DỤNG NÂNG CAO"));
    material.assessments.essayQuestions.forEach((eq, idx) => {
      children.push(makePara(eq.prompt, `Bài ${idx + 1}:`));
      children.push(makePara("......................................................................................................................"));
      children.push(makePara("......................................................................................................................"));
    });
  }

  const doc = new Document({ sections: [{ children }] });
  return Packer.toBlob(doc);
}

export async function exportPracticeWorksheetDocx(
  material: DigitalMaterial
): Promise<void> {
  const blob = await buildPracticeWorksheetDocxBlob(material);
  triggerDownload(
    blob,
    `${sanitizeLessonDocxName(material.lessonTitle)} - Phieu bai tap SV.docx`
  );
}

/**
 * 3. Hồ sơ Thẩm định Chất lượng Học liệu (Cổng 3 — 12 Luật + Rubric 28đ + Nhật ký vòng lặp) (.docx)
 */
export async function buildQualityAuditReportDocxBlob(
  material: DigitalMaterial
): Promise<Blob> {
  const docx = await import("docx");
  const { Document, Packer, Table, TableRow, WidthType } = docx;
  const { makeHeaderBanner, makeTitle, makeHeading, makePara, makeCell } =
    makeDocxBuilders(docx);

  const gate3 = material.gate3Report || evaluateGate3Rules(material);
  const slideQa =
    material.slides && material.slides.length > 0
      ? auditAndPolishSlideDeck(material.slides, material, {
          preserveUserEdits: true,
        }).report
      : null;
  const isOverallPass = material.rubric.passed && gate3.blockingFailCount === 0;
  const children: Array<Paragraph | Table> = [
    makeHeaderBanner(material.faculty),
    ...makeTitle(
      "BIÊN BẢN KIỂM ĐỊNH CHẤT LƯỢNG HỌC LIỆU SỐ",
      `Bài giảng: ${material.lessonTitle} (${material.courseCode} — ${material.courseName})`
    ),
    makePara(
      `Cổng 3 đạt ${gate3.passedCount}/${gate3.totalRules} quy tắc (${gate3.blockingFailCount} lỗi chặn) · AI Rubric (Agent 6) đạt ${material.rubric.totalScore}/${material.rubric.maxScore} điểm${slideQa ? ` · Slide QA đạt ${slideQa.passedCount}/${slideQa.totalChecks} tiêu chí` : ""} — Trạng thái: ${isOverallPass ? "ĐẠT CHUẨN XUẤT BẢN" : "CHƯA ĐẠT — CẦN HOÀN THIỆN THÊM"}.`,
      "KẾT LUẬN TỔNG HỢP:"
    ),
    ...(material.rubric.overallVerdict
      ? [makePara(material.rubric.overallVerdict, "NHẬN XÉT TỔNG QUAN TỪ AI REVIEWER:")]
      : []),
    makeHeading("I. BẢNG ĐỐI SOÁT 12 QUY TẮC CỔNG KIỂM SOÁT 3"),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            makeCell("STT", true, true),
            makeCell("Quy tắc kiểm định", true, true),
            makeCell("Trạng thái", true, true),
            makeCell("Chi tiết đối soát", true, true),
          ],
        }),
        ...gate3.rules.map(
          (r) =>
            new TableRow({
              children: [
                makeCell(`${r.order}`, true),
                makeCell(r.title, true),
                makeCell(r.passed ? "ĐẠT" : "CHƯA ĐẠT"),
                makeCell(r.detail),
              ],
            })
        ),
      ],
    }),
    makeHeading("II. THẨM ĐỊNH RUBRIC 7 TIÊU CHÍ (THANG 28 ĐIỂM)"),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            makeCell("Tiêu chí thẩm định", true, true),
            makeCell("Điểm", true, true),
            makeCell("Nhận xét chuyên môn", true, true),
          ],
        }),
        ...material.rubric.criteria.map(
          (c) =>
            new TableRow({
              children: [
                makeCell(c.name, true),
                makeCell(`${c.score}/${c.maxScore}`),
                makeCell(c.comment),
              ],
            })
        ),
      ],
    }),
  ];

  if (
    material.rubric.actionableRecommendations &&
    material.rubric.actionableRecommendations.length > 0
  ) {
    children.push(makeHeading("II.b. ĐỀ XUẤT CẢI THIỆN CỤ THỂ TỪ AI REVIEWER"));
    material.rubric.actionableRecommendations.forEach((rec, idx) => {
      children.push(makePara(rec, `${idx + 1}.`));
    });
  }

  if (slideQa) {
    children.push(
      makeHeading(
        `II.c. KIỂM ĐỊNH CHẤT LƯỢNG SLIDE ĐỒ HỌA (${slideQa.passedCount}/${slideQa.totalChecks} TIÊU CHÍ)`
      )
    );
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("Tiêu chí Slide QA", true, true),
              makeCell("Kết quả", true, true),
              makeCell("Chi tiết", true, true),
            ],
          }),
          ...slideQa.checks.map(
            (chk) =>
              new TableRow({
                children: [
                  makeCell(chk.title, true),
                  makeCell(chk.passed ? "ĐẠT" : "CẦN SỬA"),
                  makeCell(chk.detail),
                ],
              })
          ),
        ],
      })
    );
  }

  if (material.qualityAuditRuns && material.qualityAuditRuns.length > 0) {
    children.push(makeHeading("III. NHẬT KÝ VÒNG LẶP NÂNG CẤP CHẤT LƯỢNG TỰ ĐỘNG"));
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              makeCell("Vòng", true, true),
              makeCell("Cổng 3", true, true),
              makeCell("Rubric", true, true),
              makeCell("Kết quả & Hành động khắc phục", true, true),
            ],
          }),
          ...material.qualityAuditRuns.map(
            (run) =>
              new TableRow({
                children: [
                  makeCell(`Vòng ${run.runIndex}`, true),
                  makeCell(`${run.gate3PassedCount}/${run.gate3TotalRules}`),
                  makeCell(`${run.rubricScore}/${run.rubricMax}`),
                  makeCell(run.summary),
                ],
              })
          ),
        ],
      })
    );
  }

  const doc = new Document({ sections: [{ children }] });
  return Packer.toBlob(doc);
}

export async function exportQualityAuditReportDocx(
  material: DigitalMaterial
): Promise<void> {
  const blob = await buildQualityAuditReportDocxBlob(material);
  triggerDownload(
    blob,
    `${sanitizeLessonDocxName(material.lessonTitle)} - Bien ban kiem dinh chat luong.docx`
  );
}

/**
 * 5. Xuất Trọn Bộ Hồ Sơ Buổi Dạy (.zip — 0 lượt API!)
 * Gói gọn 7 tệp chuẩn nộp khoa/bộ môn: Giáo án khóa mẫu .docx, Slide đồ họa .pptx,
 * Ngân hàng câu hỏi .docx, Phiếu bài tập SV .docx, Biên bản AI Check .docx,
 * Google Forms Quiz .js và Content JSON v3.0.
 */
export async function exportFullLessonBundleZip(
  material: DigitalMaterial,
  templateData?: VutechTemplateData | null
): Promise<string[]> {
  const [
    { default: JSZip },
    { buildLessonDocxBlob },
    { buildGraphicSlidesPptxBlob },
  ] = await Promise.all([
    import("jszip"),
    import("./exporters"),
    import("./slideDeckExporter"),
  ]);

  const deckSlides =
    material.slides && material.slides.length > 0
      ? material.slides
      : buildInstantSlideDeckNoApi(material);

  const [
    lessonDocxBlob,
    slidesPptxBlob,
    questionBankBlob,
    worksheetBlob,
    auditReportBlob,
  ] = await Promise.all([
    buildLessonDocxBlob(material, templateData),
    buildGraphicSlidesPptxBlob(
      material,
      deckSlides,
      material.slideTheme || "vutech_navy"
    ),
    buildQuestionBankDocxBlob(material),
    buildPracticeWorksheetDocxBlob(material),
    buildQualityAuditReportDocxBlob(material),
  ]);

  const formsScript = buildGoogleFormsQuizScript(material);
  const contentJson = JSON.stringify(buildContentJsonV3(material), null, 2);

  const baseName = sanitizeLessonDocxName(material.lessonTitle);
  const zip = new JSZip();
  const folder = zip.folder(baseName) || zip;

  const files: Array<{ name: string; content: Blob | string }> = [
    { name: `01_GiaoAn_${baseName}.docx`, content: lessonDocxBlob },
    { name: `02_Slide_${baseName}.pptx`, content: slidesPptxBlob },
    { name: `03_NganHangCauHoi_${baseName}.docx`, content: questionBankBlob },
    { name: `04_PhieuBaiTapSV_${baseName}.docx`, content: worksheetBlob },
    { name: `05_BienBanAICheck_${baseName}.docx`, content: auditReportBlob },
    { name: `06_GoogleFormsQuiz_${baseName}.js`, content: formsScript },
    { name: `07_ContentChuanV3_${baseName}.json`, content: contentJson },
  ];

  for (const f of files) {
    folder.file(f.name, f.content);
  }

  const zipBlob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
  triggerDownload(zipBlob, `${baseName} - Tron bo ho so buoi day.zip`);
  return files.map((f) => f.name);
}

/**
 * 4. Xuất Hồ sơ Giảng dạy Tùy chỉnh theo yêu cầu riêng của Giảng viên (.docx)
 */
export async function exportCustomDossierDocx(
  material: DigitalMaterial,
  dossier: GeneratedCustomDossier
): Promise<void> {
  const docx = await import("docx");
  const { Document, Packer, Table, TableRow, WidthType } = docx;
  const { makeHeaderBanner, makeTitle, makeHeading, makePara, makeCell } =
    makeDocxBuilders(docx);

  const children: Array<Paragraph | Table> = [
    makeHeaderBanner(material.faculty),
    ...makeTitle(dossier.documentTitle, dossier.subtitle),
  ];

  for (const sec of dossier.sections) {
    if (sec.heading) children.push(makeHeading(sec.heading));
    for (const para of sec.paragraphs || []) {
      children.push(makePara(para));
    }
    if (
      (sec.tableHeaders && sec.tableHeaders.some(Boolean)) ||
      (sec.tableRows && sec.tableRows.length > 0)
    ) {
      const rows: InstanceType<typeof TableRow>[] = [];
      if (sec.tableHeaders && sec.tableHeaders.some(Boolean)) {
        rows.push(
          new TableRow({
            children: sec.tableHeaders.map((h) => makeCell(h, true, true)),
          })
        );
      }
      for (const r of sec.tableRows || []) {
        if (!Array.isArray(r) || r.length === 0) continue;
        rows.push(new TableRow({ children: r.map((c) => makeCell(c)) }));
      }
      if (rows.length > 0) {
        children.push(
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows })
        );
      }
    }
  }

  const doc = new Document({ sections: [{ children }] });
  const blob = await Packer.toBlob(doc);
  triggerDownload(
    blob,
    `${sanitizeLessonDocxName(dossier.documentTitle)}.docx`
  );
}

/**
 * 5. Tải Google Forms Quiz Apps Script 1 chạm (`quiz-form-script.js`)
 */
export function downloadGoogleFormsQuizScript(material: DigitalMaterial): void {
  const script = buildGoogleFormsQuizScript(material);
  const blob = new Blob([script + "\n"], {
    type: "application/javascript;charset=utf-8",
  });
  triggerDownload(
    blob,
    `${sanitizeLessonDocxName(material.lessonTitle)}-quiz-form-script.js`
  );
}

/**
 * 6. Tải gói chuẩn hóa Content JSON v3.0 (LMS / OER)
 */
export function downloadContentJsonV3(material: DigitalMaterial): void {
  const payload = buildContentJsonV3(material);
  const blob = new Blob([JSON.stringify(payload, null, 2) + "\n"], {
    type: "application/json;charset=utf-8",
  });
  triggerDownload(
    blob,
    `${sanitizeLessonDocxName(material.lessonTitle)}-LU-content-v3.json`
  );
}
