import { filterRevisionForAudience } from "./permissions";
import type {
  ArtifactKind,
  ArtifactRevision,
  AssessmentItem,
  CourseOutcome,
  CourseVersion,
  OutcomeMapping,
  ProgramOutcome,
  ProgramVersion,
  TeachingArtifact,
  TeachingPlan,
  TeachingSession,
  TeachingTemplate,
} from "./types";
import { sumClassPeriods } from "./validation";

const ARTIFACT_KIND_SLUG: Record<ArtifactKind, string> = {
  lesson_plan: "GIAOAN",
  lecture: "BAIGIANG",
  slide: "SLIDE",
  script: "KICHBAN",
  lab: "THUCHANH",
  question_bank: "NGANHANGCAUHOI",
  exam_matrix: "DEKIEMTRA",
  self_study: "TUHOC",
};

function cleanToken(str: string): string {
  return (
    str
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "") || "VUTECH"
  );
}

/**
 * Quy tắc đặt tên tệp theo M09:
 * MAHOCPHAN_TENLOAITAILIEU_TUAN-BUOI_vVERSION.ext
 */
export function buildObeExportFileName({
  courseCode,
  docTypeSlug,
  week,
  sessionOrder,
  version,
  audience,
  ext,
}: {
  courseCode: string;
  docTypeSlug: string;
  week?: number;
  sessionOrder?: number;
  version: number | string;
  audience?: "teacher" | "student";
  ext: string;
}): string {
  const code = cleanToken(courseCode);
  const type = cleanToken(docTypeSlug);
  const slot =
    week && sessionOrder
      ? `T${week}-B${sessionOrder}`
      : week
        ? `T${week}`
        : "TOANHP";
  const ver = String(version).replace(/^v/i, "");
  const suffix = audience === "student" ? "_SINHVIEN" : "";
  return `${code}_${type}_${slot}_v${ver}${suffix}.${ext}`;
}

function triggerBrowserDownload(bytes: Uint8Array, mime: string, filename: string): void {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Tạo mảng byte tệp DOCX cho hồ sơ giảng dạy (Times New Roman, cỡ chữ cấu hình,
 * tách bản GV/SV ẩn đáp án, gắn nhãn BẢN NHÁP nếu chưa phê duyệt) (M09, TC12, TC13).
 */
export async function buildObeArtifactDocxBytes({
  artifact,
  revision,
  courseVersion,
  clos,
  session,
  template,
  audience = "teacher",
  fontSizePt,
}: {
  artifact: TeachingArtifact;
  revision: ArtifactRevision;
  courseVersion: CourseVersion;
  clos: CourseOutcome[];
  session?: TeachingSession;
  template?: TeachingTemplate;
  audience?: "teacher" | "student";
  fontSizePt?: number;
}): Promise<{ bytes: Uint8Array; fileName: string }> {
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

  const filteredRev = filterRevisionForAudience(revision, audience);
  const content = filteredRev.structuredContent;
  const font = template?.fontFamily || "Times New Roman";
  const pt = fontSizePt || template?.fontSizePt || 13;
  const halfPt = Math.round(pt * 2);

  const cloMap = new Map(clos.map((c) => [c.id, c]));
  const cloLabels = content.cloIds
    .map((id) => cloMap.get(id))
    .filter(Boolean)
    .map((c) => `${c!.code}: ${c!.description}`);

  const borderLight = {
    top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  };

  const cell = (text: string, bold = false, fill?: string) =>
    new TableCell({
      borders: borderLight,
      shading: fill ? { fill } : undefined,
      margins: { top: 80, bottom: 80, left: 120, right: 120 },
      children: [
        new Paragraph({
          children: [
            new TextRun({
              text,
              bold,
              font,
              size: Math.max(18, halfPt - 2),
              color: bold ? "1E3A8A" : "0F172A",
            }),
          ],
        }),
      ],
    });

  const heading = (text: string) =>
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 220, after: 100 },
      children: [
        new TextRun({ text, bold: true, font, size: halfPt + 2, color: "1E3A8A" }),
      ],
    });

  const body = (text: string, boldPrefix?: string) => {
    const runs: InstanceType<typeof TextRun>[] = [];
    if (boldPrefix) {
      runs.push(new TextRun({ text: `${boldPrefix} `, bold: true, font, size: halfPt }));
    }
    runs.push(new TextRun({ text, font, size: halfPt }));
    return new Paragraph({ spacing: { after: 90, line: 276 }, children: runs });
  };

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [];

  if (revision.status !== "approved") {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: "[BẢN NHÁP — CHƯA PHÊ DUYỆT CHÍNH THỨC]",
            bold: true,
            color: "B45309",
            font,
            size: halfPt,
          }),
        ],
      })
    );
  }

  if (content.isDemoData) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: "TÀI LIỆU MINH HỌA KIỂM THỬ — KHÔNG PHẢI BIỂU MẪU CHÍNH THỨC CỦA TRƯỜNG",
            italics: true,
            color: "64748B",
            font,
            size: Math.max(18, halfPt - 4),
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH (VUTECH)",
          bold: true,
          color: "1E3A8A",
          font,
          size: halfPt,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 140 },
      children: [
        new TextRun({
          text: content.title.toUpperCase(),
          bold: true,
          color: "0F172A",
          font,
          size: halfPt + 4,
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            cell("Học phần", true, "EFF6FF"),
            cell(`${courseVersion.courseCode} — ${courseVersion.courseName} (${courseVersion.credits} TC)`),
            cell("Phiên bản / Đối tượng", true, "EFF6FF"),
            cell(
              `v${revision.version} (${revision.status === "approved" ? "Đã duyệt" : "Nháp"}) · ${
                audience === "student" ? "Bản Sinh viên" : "Bản Giảng viên"
              }`
            ),
          ],
        }),
        new TableRow({
          children: [
            cell("Tuần / Buổi", true, "EFF6FF"),
            cell(
              session
                ? `Tuần ${session.week} · Buổi ${session.order} (${session.durationMinutes} phút)`
                : `Toàn học phần (${content.durationMinutes} phút)`
            ),
            cell("Biểu mẫu áp dụng", true, "EFF6FF"),
            cell(
              template
                ? `${template.name} v${template.version} (${template.noticeLabel})`
                : "Mặc định OBE (Times New Roman)"
            ),
          ],
        }),
      ],
    })
  );

  children.push(heading("I. CHUẨN ĐẦU RA HỌC PHẦN (CLO) & MỤC TIÊU BUỔI HỌC"));
  for (const label of cloLabels) {
    children.push(body(`• ${label}`));
  }
  content.objectives.forEach((obj, idx) => {
    const cloCode = cloMap.get(obj.cloId)?.code || obj.cloId;
    children.push(body(`${idx + 1}. ${obj.text} [${cloCode}]`));
  });

  children.push(heading("II. NỘI DUNG & TIẾN TRÌNH HOẠT ĐỘNG DẠY HỌC"));
  if (content.sections.length > 0) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              cell("Hoạt động / Mục", true, "EFF6FF"),
              cell("Thời lượng", true, "EFF6FF"),
              ...(audience === "teacher" ? [cell("Hoạt động Giảng viên", true, "EFF6FF")] : []),
              cell("Hoạt động Sinh viên", true, "EFF6FF"),
              cell("Nội dung chi tiết", true, "EFF6FF"),
            ],
          }),
          ...content.sections.map(
            (sec) =>
              new TableRow({
                children: [
                  cell(sec.heading, true),
                  cell(sec.minutes ? `${sec.minutes} phút` : "-"),
                  ...(audience === "teacher" ? [cell(sec.teacherAction || "-")] : []),
                  cell(sec.studentAction || "-"),
                  cell(sec.content),
                ],
              })
          ),
        ],
      })
    );
  }

  if (content.assessments.length > 0) {
    children.push(
      heading(
        audience === "student"
          ? "III. CÂU HỎI ÔN TẬP & BÀI TẬP THỰC HÀNH"
          : "III. LƯỢNG GIÁ, ĐÁP ÁN & RUBRIC (BẢN GIẢNG VIÊN)"
      )
    );
    content.assessments.forEach((item, idx) => {
      const cloCode = cloMap.get(item.cloId)?.code || item.cloId;
      children.push(
        body(
          `${item.prompt} [${cloCode} · ${item.points} điểm]`,
          `Câu ${idx + 1} (${item.type.toUpperCase()}):`
        )
      );
      if (item.options && item.options.length > 0) {
        item.options.forEach((opt, oi) => {
          children.push(body(`   ${String.fromCharCode(65 + oi)}. ${opt}`));
        });
      }
      if (audience === "teacher") {
        if (item.answer) children.push(body(item.answer, "Đáp án:"));
        if (item.explanation) children.push(body(item.explanation, "Giải thích:"));
        if (item.rubric) children.push(body(item.rubric, "Rubric chấm điểm:"));
      }
    });
  }

  children.push(heading("IV. NGUỒN HỌC LIỆU & TRÍCH DẪN"));
  const allRefs = [
    ...content.sourceRefs,
    ...content.sections.flatMap((s) => s.sourceRefs),
  ];
  const uniqueRefs = Array.from(
    new Map(
      allRefs.map((r) => [`${r.sourceId}|${r.pageOrSection || ""}`, r])
    ).values()
  );
  if (uniqueRefs.length > 0) {
    uniqueRefs.forEach((r, i) => {
      children.push(
        body(
          `${i + 1}. ${r.fileName || r.sourceId}${r.pageOrSection ? ` (${r.pageOrSection})` : ""}${
            r.locator ? ` — ${r.locator}` : ""
          }`
        )
      );
    });
  } else {
    children.push(
      body(
        content.lecturerAuthoredNote ||
          "Chưa gắn tài liệu nguồn trích dẫn (nội dung cần giảng viên xác nhận nguồn)."
      )
    );
  }

  const doc = new Document({ sections: [{ children }] });
  const rawBuffer = await Packer.toBuffer(doc);
  const bytes = new Uint8Array(rawBuffer);
  const fileName = buildObeExportFileName({
    courseCode: courseVersion.courseCode,
    docTypeSlug: ARTIFACT_KIND_SLUG[artifact.kind] || "TAILIEU",
    week: session?.week,
    sessionOrder: session?.order,
    version: revision.version,
    audience,
    ext: "docx",
  });

  return { bytes, fileName };
}

export async function downloadObeArtifactDocx(
  params: Parameters<typeof buildObeArtifactDocxBytes>[0]
): Promise<string> {
  const { bytes, fileName } = await buildObeArtifactDocxBytes(params);
  triggerBrowserDownload(
    bytes,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    fileName
  );
  return fileName;
}

/**
 * Xuất Slide PPTX có thể chỉnh sửa trực tiếp (M09, TC12, TC13).
 */
export async function buildObeSlidesPptxBytes({
  artifact,
  revision,
  courseVersion,
  session,
  audience = "teacher",
}: {
  artifact: TeachingArtifact;
  revision: ArtifactRevision;
  courseVersion: CourseVersion;
  session?: TeachingSession;
  audience?: "teacher" | "student";
}): Promise<{ bytes: Uint8Array; fileName: string }> {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const filteredRev = filterRevisionForAudience(revision, audience);
  const content = filteredRev.structuredContent;

  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "VUTECH OBE Teaching Studio";
  pptx.title = content.title;

  const NAVY = "1E3A8A";
  const cover = pptx.addSlide();
  cover.background = { color: NAVY };
  cover.addText("TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH — VUTECH", {
    x: 0.7,
    y: 0.6,
    w: 11.8,
    h: 0.45,
    fontSize: 14,
    bold: true,
    color: "FCD34D",
  });
  cover.addText(
    `${courseVersion.courseCode} · ${courseVersion.courseName}${
      revision.status !== "approved" ? " [BẢN NHÁP]" : ""
    }`,
    {
      x: 0.7,
      y: 1.2,
      w: 11.8,
      h: 0.4,
      fontSize: 14,
      color: "DBEAFE",
    }
  );
  cover.addText(content.title, {
    x: 0.7,
    y: 2.2,
    w: 11.8,
    h: 1.8,
    fontSize: 32,
    bold: true,
    color: "FFFFFF",
  });

  const slidesToRender =
    content.slides && content.slides.length > 0
      ? content.slides
      : content.sections.map((sec, idx) => ({
          slideNumber: idx + 1,
          title: sec.heading,
          objectives: "",
          bullets: sec.content
            .split(/\n+/)
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(0, 5),
          example: "",
          visualSuggestion: "Sơ đồ tóm tắt nội dung mục học",
          speakerNotes: audience === "teacher" ? sec.teacherAction || "" : "",
          sourceRefs: sec.sourceRefs,
        }));

  for (const sl of slidesToRender) {
    const slide = pptx.addSlide();
    slide.background = { color: "FFFFFF" };
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.33,
      h: 0.9,
      fill: { color: NAVY },
    });
    slide.addText(`${sl.slideNumber}. ${sl.title}`, {
      x: 0.6,
      y: 0.16,
      w: 11.5,
      h: 0.58,
      fontSize: 21,
      bold: true,
      color: "FFFFFF",
    });

    const bulletObjs = (sl.bullets.length > 0 ? sl.bullets : [sl.title]).map((b) => ({
      text: b,
      options: { bullet: true, breakLine: true, paraSpaceAfter: 10 },
    }));
    slide.addText(bulletObjs, {
      x: 0.65,
      y: 1.2,
      w: 7.6,
      h: 5.0,
      fontSize: 16,
      color: "0F172A",
      valign: "top",
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 8.5,
      y: 1.2,
      w: 4.2,
      h: 4.9,
      fill: { color: "F8FAFC" },
      line: { color: "CBD5E1", width: 1 },
    });
    slide.addText("GỢI Ý MINH HỌA / VÍ DỤ", {
      x: 8.7,
      y: 1.4,
      w: 3.8,
      h: 0.35,
      fontSize: 11,
      bold: true,
      color: "D97706",
    });
    slide.addText(
      [sl.example ? `Ví dụ: ${sl.example}` : "", sl.visualSuggestion]
        .filter(Boolean)
        .join("\n\n") || "Minh họa chuyên môn",
      {
        x: 8.7,
        y: 1.85,
        w: 3.8,
        h: 4.0,
        fontSize: 13,
        color: "475569",
        valign: "top",
      }
    );

    const srcLine = sl.sourceRefs
      .map((r) => `${r.fileName || r.sourceId}${r.pageOrSection ? ` (${r.pageOrSection})` : ""}`)
      .join("; ");
    slide.addText(
      `VUTECH · ${courseVersion.courseCode}${srcLine ? ` · Nguồn: ${srcLine}` : ""}`,
      {
        x: 0.65,
        y: 6.9,
        w: 12.0,
        h: 0.35,
        fontSize: 10,
        color: "64748B",
      }
    );

    if (audience === "teacher" && sl.speakerNotes) {
      slide.addNotes(sl.speakerNotes);
    }
  }

  const out = (await pptx.write({ outputType: "uint8array" })) as Uint8Array;
  const fileName = buildObeExportFileName({
    courseCode: courseVersion.courseCode,
    docTypeSlug: "SLIDE",
    week: session?.week,
    sessionOrder: session?.order,
    version: revision.version,
    audience,
    ext: "pptx",
  });
  return { bytes: out, fileName };
}

export async function downloadObeSlidesPptx(
  params: Parameters<typeof buildObeSlidesPptxBytes>[0]
): Promise<string> {
  const { bytes, fileName } = await buildObeSlidesPptxBytes(params);
  triggerBrowserDownload(
    bytes,
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    fileName
  );
  return fileName;
}

/**
 * Xuất Ma trận chuẩn đầu ra (PLO–CLO, CLO–Buổi học, CLO–Đánh giá) ra XLSX (M03, M09, TC12).
 */
export async function buildObeMatrixXlsxBytes({
  courseVersion,
  plos,
  clos,
  mappings,
  sessions,
  assessmentBank,
}: {
  courseVersion: CourseVersion;
  plos: ProgramOutcome[];
  clos: CourseOutcome[];
  mappings: OutcomeMapping[];
  sessions: TeachingSession[];
  assessmentBank: AssessmentItem[];
}): Promise<{ bytes: Uint8Array; fileName: string }> {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();

  // Sheet 1: CLO x PLO
  const header1 = ["Mã CLO", "Mô tả CLO", "Bloom", ...plos.map((p) => p.code)];
  const rows1 = clos.map((clo) => [
    clo.code,
    clo.description,
    clo.bloomLevel,
    ...plos.map((plo) => {
      const m = mappings.find(
        (x) =>
          x.courseVersionId === courseVersion.id &&
          x.cloId === clo.id &&
          x.ploId === plo.id
      );
      return m ? `${m.level}${m.approvalStatus === "approved" ? "" : " (nháp)"}` : "";
    }),
  ]);
  const ws1 = XLSX.utils.aoa_to_sheet([header1, ...rows1]);
  XLSX.utils.book_append_sheet(wb, ws1, "MaTran_PLO_CLO");

  // Sheet 2: CLO x Buổi học
  const header2 = [
    "Mã CLO",
    "Mô tả CLO",
    ...sessions.map((s) => `T${s.week}-B${s.order}`),
    "Tổng số buổi dạy",
  ];
  const rows2 = clos.map((clo) => {
    const marks = sessions.map((s) => (s.cloIds.includes(clo.id) ? "X" : ""));
    const count = marks.filter(Boolean).length;
    return [clo.code, clo.description, ...marks, count];
  });
  const ws2 = XLSX.utils.aoa_to_sheet([header2, ...rows2]);
  XLSX.utils.book_append_sheet(wb, ws2, "CLO_BuoiHoc");

  // Sheet 3: CLO x Đánh giá
  const header3 = ["Mã CLO", "Số câu hỏi/bài đánh giá", "Các hình thức đánh giá"];
  const rows3 = clos.map((clo) => {
    const items = assessmentBank.filter(
      (q) => q.courseVersionId === courseVersion.id && q.cloId === clo.id
    );
    return [
      clo.code,
      items.length,
      Array.from(new Set(items.map((i) => i.type.toUpperCase()))).join(", "),
    ];
  });
  const ws3 = XLSX.utils.aoa_to_sheet([header3, ...rows3]);
  XLSX.utils.book_append_sheet(wb, ws3, "CLO_DanhGia");

  const arrayOut = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const fileName = buildObeExportFileName({
    courseCode: courseVersion.courseCode,
    docTypeSlug: "MATRANCDR",
    version: courseVersion.version,
    ext: "xlsx",
  });
  return { bytes: new Uint8Array(arrayOut), fileName };
}

export async function downloadObeMatrixXlsx(
  params: Parameters<typeof buildObeMatrixXlsxBytes>[0]
): Promise<string> {
  const { bytes, fileName } = await buildObeMatrixXlsxBytes(params);
  triggerBrowserDownload(
    bytes,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    fileName
  );
  return fileName;
}

/**
 * Xuất Lịch trình giảng dạy XLSX & DOCX (M06, M09).
 */
export async function buildObeScheduleXlsxBytes({
  plan,
  sessions,
  courseVersion,
  clos,
}: {
  plan: TeachingPlan;
  sessions: TeachingSession[];
  courseVersion: CourseVersion;
  clos: CourseOutcome[];
}): Promise<{ bytes: Uint8Array; fileName: string }> {
  const XLSX = await import("xlsx");
  const cloMap = new Map(clos.map((c) => [c.id, c.code]));
  const header = [
    "Tuần",
    "Buổi",
    "Ngày",
    "Chương/Mục",
    "Tên buổi học",
    "LT",
    "TH",
    "TL",
    "Tự học",
    "Thời lượng (phút)",
    "CLO",
    "Mục tiêu",
    "Nội dung chính",
    "Phương pháp",
    "Nhiệm vụ trước buổi",
    "Nhiệm vụ trong buổi",
    "Nhiệm vụ sau buổi",
    "Đánh giá",
  ];
  const rows = sessions
    .filter((s) => s.planId === plan.id)
    .sort((a, b) => a.week - b.week || a.order - b.order)
    .map((s) => [
      s.week,
      s.order,
      s.date,
      s.chapterRef,
      s.title,
      s.periodBreakdown.theory,
      s.periodBreakdown.practice,
      s.periodBreakdown.discussion,
      s.periodBreakdown.selfStudy,
      s.durationMinutes,
      s.cloIds.map((id) => cloMap.get(id) || id).join(", "),
      s.objectives,
      s.mainContent,
      s.teachingMethods,
      s.preClassTasks,
      s.inClassTasks,
      s.postClassTasks,
      s.assessmentNotes,
    ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
  XLSX.utils.book_append_sheet(wb, ws, "LichTrinhGiangDay");
  const arrayOut = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const fileName = buildObeExportFileName({
    courseCode: courseVersion.courseCode,
    docTypeSlug: "LICHTRINH",
    version: plan.version,
    ext: "xlsx",
  });
  return { bytes: new Uint8Array(arrayOut), fileName };
}

export async function downloadObeScheduleXlsx(
  params: Parameters<typeof buildObeScheduleXlsxBytes>[0]
): Promise<string> {
  const { bytes, fileName } = await buildObeScheduleXlsxBytes(params);
  triggerBrowserDownload(
    bytes,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    fileName
  );
  return fileName;
}

export async function buildObeScheduleDocxBytes({
  plan,
  sessions,
  courseVersion,
  clos,
}: {
  plan: TeachingPlan;
  sessions: TeachingSession[];
  courseVersion: CourseVersion;
  clos: CourseOutcome[];
}): Promise<{ bytes: Uint8Array; fileName: string }> {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    Packer,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import("docx");
  const cloMap = new Map(clos.map((c) => [c.id, c.code]));
  const font = "Times New Roman";
  const borderLight = {
    top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  };
  const cell = (text: string, bold = false, fill?: string) =>
    new TableCell({
      borders: borderLight,
      shading: fill ? { fill } : undefined,
      margins: { top: 70, bottom: 70, left: 100, right: 100 },
      children: [
        new Paragraph({
          children: [new TextRun({ text, bold, font, size: 20 })],
        }),
      ],
    });

  const sorted = sessions
    .filter((s) => s.planId === plan.id)
    .sort((a, b) => a.week - b.week || a.order - b.order);

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 140 },
            children: [
              new TextRun({
                text: `LỊCH TRÌNH GIẢNG DẠY: ${courseVersion.courseCode} — ${courseVersion.courseName}`,
                bold: true,
                font,
                size: 26,
                color: "1E3A8A",
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 180 },
            children: [
              new TextRun({
                text: `Học kỳ: ${plan.term} · Phiên bản v${plan.version} (${
                  plan.status === "approved" ? "Đã duyệt" : "Bản nháp"
                }) · ${plan.minutesPerPeriod} phút/tiết`,
                font,
                size: 22,
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  cell("Tuần/Buổi", true, "EFF6FF"),
                  cell("Chủ đề & Nội dung", true, "EFF6FF"),
                  cell("Tiết (LT/TH/TL)", true, "EFF6FF"),
                  cell("CLO", true, "EFF6FF"),
                  cell("Phương pháp & Đánh giá", true, "EFF6FF"),
                ],
              }),
              ...sorted.map(
                (s) =>
                  new TableRow({
                    children: [
                      cell(`T${s.week}-B${s.order}${s.date ? `\n${s.date}` : ""}`),
                      cell(`${s.title}\n${s.mainContent}`),
                      cell(
                        `${s.periodBreakdown.theory}/${s.periodBreakdown.practice}/${s.periodBreakdown.discussion} (${sumClassPeriods(
                          s.periodBreakdown
                        )} tiết)`
                      ),
                      cell(s.cloIds.map((id) => cloMap.get(id) || id).join(", ")),
                      cell(`${s.teachingMethods}\nĐánh giá: ${s.assessmentNotes}`),
                    ],
                  })
              ),
            ],
          }),
        ],
      },
    ],
  });

  const rawBuffer = await Packer.toBuffer(doc);
  const fileName = buildObeExportFileName({
    courseCode: courseVersion.courseCode,
    docTypeSlug: "LICHTRINH",
    version: plan.version,
    ext: "docx",
  });
  return { bytes: new Uint8Array(rawBuffer), fileName };
}

export async function downloadObeScheduleDocx(
  params: Parameters<typeof buildObeScheduleDocxBytes>[0]
): Promise<string> {
  const { bytes, fileName } = await buildObeScheduleDocxBytes(params);
  triggerBrowserDownload(
    bytes,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    fileName
  );
  return fileName;
}

/**
 * Xuất Ngân hàng câu hỏi XLSX (tách bản Giảng viên vs bản Sinh viên không có đáp án!) (M09, TC13).
 */
export async function buildQuestionBankXlsxBytes({
  items,
  clos,
  courseVersion,
  audience = "teacher",
}: {
  items: AssessmentItem[];
  clos: CourseOutcome[];
  courseVersion: CourseVersion;
  audience?: "teacher" | "student";
}): Promise<{ bytes: Uint8Array; fileName: string }> {
  const XLSX = await import("xlsx");
  const cloMap = new Map(clos.map((c) => [c.id, c.code]));
  const visibleItems =
    audience === "student" ? items.filter((i) => i.studentVisible) : items;

  const header =
    audience === "student"
      ? ["STT", "Mã CLO", "Loại", "Mức Bloom", "Độ khó", "Điểm", "Đề bài / Câu hỏi", "Phương án"]
      : [
          "STT",
          "Mã CLO",
          "Loại",
          "Mức Bloom",
          "Độ khó",
          "Điểm",
          "Đề bài / Câu hỏi",
          "Phương án",
          "Đáp án chuẩn",
          "Giải thích",
          "Rubric",
          "Nguồn",
        ];

  const rows = visibleItems.map((q, idx) => {
    const opts = q.options
      ? q.options.map((o, oi) => `${String.fromCharCode(65 + oi)}. ${o}`).join(" | ")
      : "";
    const base = [
      idx + 1,
      cloMap.get(q.cloId) || q.cloId,
      q.type.toUpperCase(),
      q.bloomLevel,
      q.difficulty,
      q.points,
      q.prompt,
      opts,
    ];
    if (audience === "student") return base;
    return [
      ...base,
      q.answer,
      q.explanation,
      q.rubric,
      q.sourceRef?.fileName || "",
    ];
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
  XLSX.utils.book_append_sheet(wb, ws, "NganHangCauHoi");
  const arrayOut = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  const fileName = buildObeExportFileName({
    courseCode: courseVersion.courseCode,
    docTypeSlug: "NGANHANGCAUHOI",
    version: courseVersion.version,
    audience,
    ext: "xlsx",
  });
  return { bytes: new Uint8Array(arrayOut), fileName };
}

export async function downloadQuestionBankXlsx(
  params: Parameters<typeof buildQuestionBankXlsxBytes>[0]
): Promise<string> {
  const { bytes, fileName } = await buildQuestionBankXlsxBytes(params);
  triggerBrowserDownload(
    bytes,
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    fileName
  );
  return fileName;
}

/**
 * Đóng gói ZIP toàn bộ hồ sơ học phần kèm manifest.json ghi phiên bản CTĐT/Đề cương/Mẫu,
 * thời điểm xuất và trạng thái duyệt (M09).
 */
export async function buildObeCourseBundleZipBytes({
  programVersion,
  courseVersion,
  plos,
  clos,
  mappings,
  plan,
  sessions,
  artifacts,
  revisions,
  templates,
  assessmentBank,
  audience = "teacher",
  includeMatrix = true,
  includeSchedule = true,
  includeQuestionBank = true,
  fontSizePt = 13,
}: {
  programVersion?: ProgramVersion;
  courseVersion: CourseVersion;
  plos: ProgramOutcome[];
  clos: CourseOutcome[];
  mappings: OutcomeMapping[];
  plan?: TeachingPlan;
  sessions: TeachingSession[];
  artifacts: TeachingArtifact[];
  revisions: ArtifactRevision[];
  templates: TeachingTemplate[];
  assessmentBank: AssessmentItem[];
  audience?: "teacher" | "student";
  includeMatrix?: boolean;
  includeSchedule?: boolean;
  includeQuestionBank?: boolean;
  fontSizePt?: number;
}): Promise<{ bytes: Uint8Array; fileName: string; manifest: Record<string, unknown> }> {
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const exportedFiles: Array<{
    fileName: string;
    kind: string;
    approvalStatus: string;
  }> = [];

  if (includeMatrix) {
    const matrix = await buildObeMatrixXlsxBytes({
      courseVersion,
      plos,
      clos,
      mappings,
      sessions,
      assessmentBank,
    });
    zip.file(matrix.fileName, matrix.bytes);
    exportedFiles.push({
      fileName: matrix.fileName,
      kind: "matrix_xlsx",
      approvalStatus: courseVersion.status,
    });
  }

  if (includeSchedule && plan) {
    const schXlsx = await buildObeScheduleXlsxBytes({
      plan,
      sessions,
      courseVersion,
      clos,
    });
    zip.file(schXlsx.fileName, schXlsx.bytes);
    exportedFiles.push({
      fileName: schXlsx.fileName,
      kind: "schedule_xlsx",
      approvalStatus: plan.status,
    });

    const schDocx = await buildObeScheduleDocxBytes({
      plan,
      sessions,
      courseVersion,
      clos,
    });
    zip.file(schDocx.fileName, schDocx.bytes);
    exportedFiles.push({
      fileName: schDocx.fileName,
      kind: "schedule_docx",
      approvalStatus: plan.status,
    });
  }

  if (includeQuestionBank && assessmentBank.length > 0) {
    const qb = await buildQuestionBankXlsxBytes({
      items: assessmentBank,
      clos,
      courseVersion,
      audience,
    });
    zip.file(qb.fileName, qb.bytes);
    exportedFiles.push({
      fileName: qb.fileName,
      kind: "question_bank_xlsx",
      approvalStatus: courseVersion.status,
    });
  }

  for (const art of artifacts) {
    const rev = revisions.find((r) => r.id === art.currentRevisionId);
    if (!rev) continue;
    if (audience === "student" && (!art.publishedToStudents || rev.status !== "approved")) {
      continue;
    }
    const sess = art.sessionId
      ? sessions.find((s) => s.id === art.sessionId)
      : undefined;
    const tpl = art.templateId
      ? templates.find((t) => t.id === art.templateId)
      : undefined;

    const docxRes = await buildObeArtifactDocxBytes({
      artifact: art,
      revision: rev,
      courseVersion,
      clos,
      session: sess,
      template: tpl,
      audience,
      fontSizePt,
    });
    zip.file(docxRes.fileName, docxRes.bytes);
    exportedFiles.push({
      fileName: docxRes.fileName,
      kind: `${art.kind}_docx`,
      approvalStatus: rev.status,
    });

    if (art.kind === "slide" || (rev.structuredContent.slides?.length || 0) > 0) {
      const pptxRes = await buildObeSlidesPptxBytes({
        artifact: art,
        revision: rev,
        courseVersion,
        session: sess,
        audience,
      });
      zip.file(pptxRes.fileName, pptxRes.bytes);
      exportedFiles.push({
        fileName: pptxRes.fileName,
        kind: "slide_pptx",
        approvalStatus: rev.status,
      });
    }
  }

  const manifest = {
    schemaVersion: 1,
    institution: "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH (VUTECH)",
    exportedAt: new Date().toISOString(),
    audience,
    programVersion: programVersion
      ? { id: programVersion.id, version: programVersion.version, status: programVersion.status }
      : null,
    courseVersion: {
      id: courseVersion.id,
      courseCode: courseVersion.courseCode,
      courseName: courseVersion.courseName,
      version: courseVersion.version,
      status: courseVersion.status,
      isDemoData: Boolean(courseVersion.isDemoData),
    },
    planVersion: plan
      ? { id: plan.id, term: plan.term, version: plan.version, status: plan.status }
      : null,
    files: exportedFiles,
  };

  zip.file("manifest.json", JSON.stringify(manifest, null, 2));
  const bytes = await zip.generateAsync({ type: "uint8array" });
  const fileName = buildObeExportFileName({
    courseCode: courseVersion.courseCode,
    docTypeSlug: "BOHOSO_OBE",
    version: courseVersion.version,
    audience,
    ext: "zip",
  });
  return { bytes, fileName, manifest };
}

export async function downloadObeCourseBundleZip(
  params: Parameters<typeof buildObeCourseBundleZipBytes>[0]
): Promise<string> {
  const { bytes, fileName } = await buildObeCourseBundleZipBytes(params);
  triggerBrowserDownload(bytes, "application/zip", fileName);
  return fileName;
}

/**
 * Tạo và tải file biểu mẫu trắng (.docx) kèm bảng đặc tả từng mục để giảng viên điền theo đúng form
 * hoặc làm tài liệu chuẩn hướng dẫn cho AI (M01, M02, M04).
 */
export async function buildBlankTemplateFormDocxBytes(
  template: TeachingTemplate
): Promise<{ bytes: Uint8Array; fileName: string }> {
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

  const font = template.fontFamily || "Times New Roman";
  const halfPt = Math.round((template.fontSizePt || 13) * 2);
  const borderLight = {
    top: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    left: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
    right: { style: BorderStyle.SINGLE, size: 4, color: "CBD5E1" },
  };
  const cell = (text: string, bold = false, fill?: string) =>
    new TableCell({
      borders: borderLight,
      shading: fill ? { fill } : undefined,
      margins: { top: 80, bottom: 80, left: 120, right: 120 },
      children: [
        new Paragraph({
          children: [
            new TextRun({
              text,
              bold,
              font,
              size: Math.max(18, halfPt - 2),
              color: bold ? "1E3A8A" : "0F172A",
            }),
          ],
        }),
      ],
    });

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH (VUTECH)",
          bold: true,
          color: "1E3A8A",
          font,
          size: halfPt,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 100, after: 80 },
      children: [
        new TextRun({
          text: template.name.toUpperCase(),
          bold: true,
          font,
          size: halfPt + 4,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: `Phiên bản v${template.version} · ${template.noticeLabel}`,
          italics: true,
          color: "64748B",
          font,
          size: Math.max(18, halfPt - 4),
        }),
      ],
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 140, after: 80 },
      children: [
        new TextRun({
          text: "I. KHUNG BIỂU MẪU ĐỂ ĐIỀN NỘI DUNG",
          bold: true,
          color: "1E3A8A",
          font,
          size: halfPt + 2,
        }),
      ],
    }),
    ...template.content.split(/\n/).map(
      (line) =>
        new Paragraph({
          spacing: { after: 80, line: 276 },
          children: [new TextRun({ text: line, font, size: halfPt })],
        })
    ),
  ];

  if (template.aiInstructions?.trim() || template.sectionRules.length > 0) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 240, after: 100 },
        children: [
          new TextRun({
            text: "II. MÔ TẢ CHI TIẾT & QUY TẮC CHO GIẢNG VIÊN / AI LÀM THEO",
            bold: true,
            color: "1E3A8A",
            font,
            size: halfPt + 2,
          }),
        ],
      })
    );

    if (template.aiInstructions?.trim()) {
      children.push(
        new Paragraph({
          spacing: { after: 120, line: 276 },
          children: [
            new TextRun({ text: "Quy tắc chung: ", bold: true, font, size: halfPt }),
            new TextRun({ text: template.aiInstructions.trim(), font, size: halfPt }),
          ],
        })
      );
    }

    if (template.sectionRules.length > 0) {
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: [
                cell("Phần / Mục trong Form", true, "EFF6FF"),
                cell("Yêu cầu chi tiết (để AI hiểu & làm theo)", true, "EFF6FF"),
                cell("Ví dụ minh họa", true, "EFF6FF"),
              ],
            }),
            ...template.sectionRules.map(
              (r) =>
                new TableRow({
                  children: [
                    cell(r.title, true),
                    cell(r.requirement),
                    cell(r.example || "-"),
                  ],
                })
            ),
          ],
        })
      );
    }
  }

  const doc = new Document({ sections: [{ children }] });
  const rawBuffer = await Packer.toBuffer(doc);
  const fileName = `MAU_${cleanToken(template.kind)}_v${template.version}.docx`;
  return { bytes: new Uint8Array(rawBuffer), fileName };
}

export async function downloadBlankTemplateFormDocx(
  template: TeachingTemplate
): Promise<string> {
  const { bytes, fileName } = await buildBlankTemplateFormDocxBytes(template);
  triggerBrowserDownload(
    bytes,
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    fileName
  );
  return fileName;
}

export async function downloadBlankTemplateFormXlsx(
  kind: "plo_clo_matrix" | "schedule" | "question_bank" | "rubric"
): Promise<string> {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  let fileName = "MAU_OBE.xlsx";

  if (kind === "plo_clo_matrix") {
    const rows = [
      ["Mã CLO", "Mô tả nguyên văn CLO", "Mức Bloom", "PLO1", "PLO2", "PLO3", "PLO4", "Minh chứng"],
      ["CLO1", "Giải thích nguyên lý...", "Hiểu", "I", "", "", "", "Bài kiểm tra ngắn tuần 1"],
      ["CLO2", "Thiết kế...", "Vận dụng", "", "R", "", "", "Bài thực hành tuần 2"],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Mau_MaTran_PLO_CLO");
    fileName = "MAU_MATRAN_PLO_CLO.xlsx";
  } else if (kind === "schedule") {
    const rows = [
      ["Tuần", "Buổi", "Ngày", "Chương/Mục", "Tên buổi học", "LT", "TH", "TL", "Tự học", "CLO", "Nội dung chính", "Phương pháp", "Đánh giá"],
      [1, 1, "2026-09-07", "Chương 1", "Tên buổi 1", 3, 0, 0, 0, "CLO1", "Nội dung trọng tâm...", "Thuyết giảng", "Câu hỏi đầu giờ"],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Mau_LichTrinh");
    fileName = "MAU_LICHTRINH_GIANGDAY.xlsx";
  } else if (kind === "question_bank") {
    const rows = [
      ["STT", "Mã CLO", "Loại (MCQ/ESSAY/LAB)", "Mức Bloom", "Độ khó", "Điểm", "Đề bài / Câu hỏi", "Phương án A|B|C|D", "Đáp án đúng", "Giải thích", "Rubric chấm điểm", "Nguồn (Trang/Mục)"],
      [1, "CLO1", "MCQ", "Hiểu", "easy", 2, "Nội dung câu hỏi...", "A. ... | B. ... | C. ... | D. ...", "A", "Giải thích ngắn...", "Đúng đáp án A đạt 2đ", "Trang 1"],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Mau_NganHangCauHoi");
    fileName = "MAU_NGANHANG_CAUHOI.xlsx";
  } else {
    const rows = [
      ["Tiêu chí đánh giá", "CLO", "Trọng số (%)", "Giỏi (85-100%)", "Khá (70-84%)", "Đạt (50-69%)", "Chưa đạt (<50%)"],
      ["Thiết kế phương án / bài tập", "CLO2", 50, "Đầy đủ, tối ưu, đúng chuẩn", "Đúng cơ bản, thiếu 1-2 biên", "Đạt yêu cầu tối thiểu", "Sai phương pháp hoặc thiếu"],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Mau_Rubric_DanhGia");
    fileName = "MAU_MATRAN_DANHGIA_RUBRIC.xlsx";
  }

  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  triggerBrowserDownload(
    new Uint8Array(out),
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    fileName
  );
  return fileName;
}
