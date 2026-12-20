import type { DigitalMaterial, SlideItem, VideoSceneItem } from "../types/vutech";

function slugifyVietnamese(input: string): string {
  return (
    input
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "hoc-lieu-vutech"
  );
}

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

export async function exportLessonToDocx(material: DigitalMaterial): Promise<void> {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    Packer,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import("docx");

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

  const makeCell = (text: string, bold = false, shaded = false) =>
    new TableCell({
      borders: BORDER_LIGHT,
      shading: shaded ? { fill: "EFF6FF" } : undefined,
      margins: { top: 100, bottom: 100, left: 140, right: 140 },
      children: [
        new Paragraph({
          children: [
            new TextRun({
              text,
              bold,
              size: 21,
              color: bold ? "1E3A8A" : "0F172A",
              font: "Times New Roman",
            }),
          ],
        }),
      ],
    });

  const makeSectionTitle = (text: string) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 260, after: 120 },
      children: [
        new TextRun({
          text,
          bold: true,
          size: 26,
          color: "1E3A8A",
          font: "Times New Roman",
        }),
      ],
    });

  const makeBodyParagraph = (text: string, boldPrefix?: string) => {
    const runs: InstanceType<typeof TextRun>[] = [];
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
      spacing: { after: 100, line: 276 },
      children: runs,
    });
  };

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            borders: BORDER_NONE,
            width: { size: 52, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH",
                    bold: true,
                    size: 20,
                    color: "1E3A8A",
                    font: "Times New Roman",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: material.faculty.toUpperCase(),
                    bold: true,
                    size: 20,
                    color: "0F172A",
                    font: "Times New Roman",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "VUTECH — vutech.edu.vn",
                    italics: true,
                    size: 18,
                    color: "475569",
                    font: "Times New Roman",
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            borders: BORDER_NONE,
            width: { size: 48, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
                    bold: true,
                    size: 20,
                    color: "0F172A",
                    font: "Times New Roman",
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: "Độc lập - Tự do - Hạnh phúc",
                    bold: true,
                    size: 20,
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

  const infoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell("Học phần", true, true),
          makeCell(`${material.courseCode} — ${material.courseName}`),
          makeCell("Số tín chỉ", true, true),
          makeCell(`${material.credits} TC`),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Tên bài / Chương", true, true),
          makeCell(material.lessonTitle),
          makeCell("Phiên bản & Rubric", true, true),
          makeCell(
            `v${material.version} · ${material.rubric.totalScore}/${material.rubric.maxScore} (${
              material.rubric.passed ? "Đạt chuẩn" : "Cần bổ sung"
            })`
          ),
        ],
      }),
    ],
  });

  const mappingTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell("Mã CLO", true, true),
          makeCell("Mô tả CLO", true, true),
          makeCell("Ánh xạ PLO", true, true),
          makeCell("Mức Bloom", true, true),
          makeCell("Mức độ đóng góp", true, true),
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
              makeCell(m.contributionNote),
            ],
          })
      ),
    ],
  });

  const pacingTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell("Giai đoạn", true, true),
          makeCell("Thời lượng", true, true),
          makeCell("Nội dung trọng tâm", true, true),
          makeCell("Hoạt động sư phạm", true, true),
          makeCell("Nhịp Video 3–7'", true, true),
        ],
      }),
      ...material.pacing.map(
        (p) =>
          new TableRow({
            children: [
              makeCell(p.phase, true),
              makeCell(p.durationMinutes),
              makeCell(p.topic),
              makeCell(p.pedagogicalActivity),
              makeCell(p.microVideoBeat),
            ],
          })
      ),
    ],
  });

  const contentParagraphs: InstanceType<typeof Paragraph>[] = [];
  material.lessonSections.forEach((sec, idx) => {
    contentParagraphs.push(
      new Paragraph({
        spacing: { before: 180, after: 80 },
        children: [
          new TextRun({
            text: `${idx + 1}. ${sec.heading}${
              sec.durationMinutes ? ` (${sec.durationMinutes})` : ""
            }`,
            bold: true,
            size: 24,
            color: "1E3A8A",
            font: "Times New Roman",
          }),
        ],
      })
    );
    sec.content.split(/\n+/).forEach((line) => {
      if (line.trim()) contentParagraphs.push(makeBodyParagraph(line.trim()));
    });
    if (sec.examples?.trim()) {
      contentParagraphs.push(makeBodyParagraph(sec.examples.trim(), "Ví dụ minh họa:"));
    }
    if (sec.keyTakeaways && sec.keyTakeaways.length > 0) {
      sec.keyTakeaways.forEach((tk) => {
        contentParagraphs.push(makeBodyParagraph(`• ${tk}`));
      });
    }
  });

  const assessmentParagraphs = [
    makeBodyParagraph(
      material.assessments.warmupQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n"),
      "A. Câu hỏi khởi động đầu giờ:"
    ),
    makeBodyParagraph(
      material.assessments.midLessonQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n"),
      "B. Câu hỏi kiểm tra nhanh giữa giờ:"
    ),
  ];

  material.assessments.mcqQuestions.forEach((mcq, idx) => {
    assessmentParagraphs.push(
      makeBodyParagraph(
        `${mcq.question} (${mcq.cloCode})\n` +
          mcq.options.map((opt, oi) => `   ${String.fromCharCode(65 + oi)}. ${opt}`).join("\n") +
          `\n   Đáp án đúng: ${String.fromCharCode(65 + mcq.correctIndex)} — ${mcq.explanation}`,
        `Câu trắc nghiệm ${idx + 1}:`
      )
    );
  });

  material.assessments.essayQuestions.forEach((eq, idx) => {
    assessmentParagraphs.push(
      makeBodyParagraph(
        `${eq.prompt} (${eq.cloCode})\n   Hướng dẫn chấm: ${eq.gradingGuide}`,
        `Câu tự luận / vận dụng ${idx + 1}:`
      )
    );
  });

  const rubricTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          makeCell("Tiêu chí Rubric VUTECH", true, true),
          makeCell("Điểm", true, true),
          makeCell("Nhận xét thẩm định", true, true),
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
  });

  const doc = new Document({
    sections: [
      {
        children: [
          headerTable,
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 240, after: 180 },
            children: [
              new TextRun({
                text: `BÀI GIẢNG CHUẨN ĐẦU RA: ${material.lessonTitle.toUpperCase()}`,
                bold: true,
                size: 28,
                color: "1E3A8A",
                font: "Times New Roman",
              }),
            ],
          }),
          infoTable,
          makeSectionTitle("I. MỤC TIÊU BÀI HỌC THEO THANG BLOOM"),
          ...material.lessonObjectives.map((obj, idx) =>
            makeBodyParagraph(`${idx + 1}. ${obj}`)
          ),
          makeSectionTitle("II. BẢNG ÁNH XẠ CLO – PLO"),
          mappingTable,
          makeSectionTitle("III. TIẾN TRÌNH LÊN LỚP PHÂN NHỊP (15–20 PHÚT / NHỊP)"),
          pacingTable,
          makeSectionTitle("IV. NỘI DUNG CHI TIẾT BÀI GIẢNG"),
          ...contentParagraphs,
          makeSectionTitle("V. HỆ THỐNG CÂU HỎI LƯỢNG GIÁ"),
          ...assessmentParagraphs,
          makeSectionTitle(
            `VI. KẾT QUẢ THẨM ĐỊNH CHẤT LƯỢNG (${material.rubric.totalScore}/${material.rubric.maxScore})`
          ),
          rubricTable,
          makeSectionTitle("VII. TÀI LIỆU THAM KHẢO"),
          ...material.references.map((ref, idx) => makeBodyParagraph(`${idx + 1}. ${ref}`)),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerDownload(
    blob,
    `${slugifyVietnamese(material.courseCode)}-${slugifyVietnamese(material.lessonTitle)}-v${material.version}.docx`
  );
}

export async function exportSlidesToPptx(
  material: DigitalMaterial,
  slides: SlideItem[]
): Promise<void> {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "VUTECH AI Agent Chuyển đổi số Học liệu";
  pptx.subject = `${material.courseCode} - ${material.lessonTitle}`;
  pptx.title = material.lessonTitle;

  const NAVY = "1E3A8A";
  const GOLD = "D97706";
  const SLATE_DARK = "0F172A";
  const SLATE_MUTED = "475569";
  const BG_LIGHT = "F8FAFC";

  // Cover slide
  const cover = pptx.addSlide();
  cover.background = { color: NAVY };
  cover.addText("TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH — VUTECH", {
    x: 0.7,
    y: 0.7,
    w: 11.8,
    h: 0.45,
    fontSize: 14,
    bold: true,
    color: "FCD34D",
  });
  cover.addText(`${material.courseCode} · ${material.courseName} · ${material.faculty}`, {
    x: 0.7,
    y: 1.25,
    w: 11.8,
    h: 0.4,
    fontSize: 14,
    color: "DBEAFE",
  });
  cover.addText(material.lessonTitle, {
    x: 0.7,
    y: 2.3,
    w: 11.8,
    h: 1.6,
    fontSize: 34,
    bold: true,
    color: "FFFFFF",
  });
  cover.addText(
    `Bài giảng chuẩn PLO/CLO · Phiên bản v${material.version} · vutech.edu.vn`,
    {
      x: 0.7,
      y: 6.3,
      w: 11.8,
      h: 0.4,
      fontSize: 12,
      color: "BFDBFE",
    }
  );

  for (const s of slides) {
    const slide = pptx.addSlide();
    slide.background = { color: "FFFFFF" };

    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.33,
      h: 0.9,
      fill: { color: NAVY },
    });

    slide.addText(`${s.slideNumber}. ${s.title}`, {
      x: 0.6,
      y: 0.16,
      w: 10.2,
      h: 0.58,
      fontSize: 22,
      bold: true,
      color: "FFFFFF",
    });

    slide.addText(`VUTECH · ${material.courseCode}`, {
      x: 10.9,
      y: 0.25,
      w: 1.9,
      h: 0.4,
      fontSize: 11,
      align: "right",
      color: "DBEAFE",
    });

    const bulletTextObjects = s.bullets.map((b) => ({
      text: b,
      options: { bullet: true, breakLine: true, paraSpaceAfter: 12 },
    }));

    slide.addText(bulletTextObjects, {
      x: 0.65,
      y: 1.25,
      w: 7.4,
      h: 4.9,
      fontSize: 17,
      color: SLATE_DARK,
      valign: "top",
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 8.35,
      y: 1.25,
      w: 4.35,
      h: 4.85,
      fill: { color: BG_LIGHT },
      line: { color: "CBD5E1", width: 1 },
    });

    slide.addText("GỢI Ý SƠ ĐỒ / HÌNH ẢNH MINH HỌA", {
      x: 8.6,
      y: 1.45,
      w: 3.85,
      h: 0.35,
      fontSize: 11,
      bold: true,
      color: GOLD,
    });

    slide.addText(s.visualSuggestion, {
      x: 8.6,
      y: 1.9,
      w: 3.85,
      h: 3.9,
      fontSize: 13,
      color: SLATE_MUTED,
      valign: "top",
    });

    slide.addText(`Trang ${s.slideNumber} / ${slides.length} · ${material.lessonTitle}`, {
      x: 0.65,
      y: 6.9,
      w: 12,
      h: 0.35,
      fontSize: 10,
      color: "64748B",
    });

    if (s.speakerNotes) {
      slide.addNotes(s.speakerNotes);
    }
  }

  await pptx.writeFile({
    fileName: `${slugifyVietnamese(material.courseCode)}-${slugifyVietnamese(material.lessonTitle)}-slides-v${material.version}.pptx`,
  });
}

export function exportVideoScriptToText(
  material: DigitalMaterial,
  scenes: VideoSceneItem[]
): void {
  const header = [
    "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH (VUTECH)",
    `KỊCH BẢN VIDEO VI MÔ (3–7 PHÚT · CẤU TRÚC 3C)`,
    `Học phần: ${material.courseCode} — ${material.courseName}`,
    `Bài giảng: ${material.lessonTitle} (Phiên bản v${material.version})`,
    "=".repeat(80),
    "",
  ].join("\n");

  const body = scenes
    .map(
      (sc) =>
        `CẢNH ${sc.sceneNumber} | Module: ${sc.videoModuleTitle} | Giai đoạn 3C: ${sc.stage3C} | Thời lượng: ${sc.duration}\n` +
        `- Nội dung hiển thị trên màn hình: ${sc.onScreenText}\n` +
        `- Lời bình (Voiceover): ${sc.voiceover}\n` +
        `- Prompt tạo hình ảnh minh họa (Text): ${sc.imagePrompt}\n` +
        "-".repeat(72)
    )
    .join("\n");

  const blob = new Blob([`${header}${body}`], {
    type: "text/plain;charset=utf-8",
  });
  triggerDownload(
    blob,
    `${slugifyVietnamese(material.courseCode)}-${slugifyVietnamese(material.lessonTitle)}-video-3c-v${material.version}.txt`
  );
}
