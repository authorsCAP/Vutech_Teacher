import assert from "node:assert/strict";
import test from "node:test";
import type {
  CourseItem,
  DigitalMaterial,
  ScheduleTemplateData,
} from "../src/types/vutech.js";
import {
  buildHolidayMapForRange,
  countPeriodsFromString,
  formatDDMMYYYY,
  lunarToSolar,
  parseDDMMYYYY,
  solarToLunar,
  toDateObj,
} from "../src/utils/vietnameseCalendar.js";
import {
  computeEndDateAfterWeeks,
  generateCourseSchedule,
  inferColumnRole,
  validateScheduleInput,
} from "../src/utils/scheduleEngine.js";
import {
  buildApprovedFileName,
  computeMaterialDiffs,
  createApprovedArtifactSnapshot,
  enforceTemplateLockOnBlocks,
  hydrateMaterialFromApprovedSnapshot,
  verifyTemplateStructureFidelity,
} from "../src/utils/lessonVersioning.js";
import {
  extractTemplateHeadings,
  isInternalTemplateMarker,
  stripTemplateMarkers,
} from "../src/utils/fileReader.js";
import {
  buildLessonInputKey,
  mergeRemoteAndLocalWorkspace,
  normalizeWorkspaceData,
} from "../src/utils/storage.js";
import { prepareWorkspacePayloadForRemoteSync } from "../src/services/dbService.js";
import {
  getDatabaseStatus,
  loadWorkspaceFromDb,
  normalizeUserEmail,
} from "../lib/vutechDb.js";

function makeSampleTemplate(): ScheduleTemplateData {
  return {
    fileName: "mau-lich-giang-day.docx",
    fileType: "docx",
    preambleLines: ["TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH"],
    columns: ["STT", "Tuần", "Thời gian thực hiện", "Thứ", "Tiết dạy", "Số giờ", "Phòng học", "Giảng viên", "Nội dung giảng dạy"],
    columnRoles: ["order", "week", "date", "day", "periods", "duration", "room", "lecturer", "content"],
    uploadedAt: Date.now(),
  };
}

function makeSampleCourse(): CourseItem {
  return {
    id: "course_test_1",
    code: "CNTT101",
    name: "Lập trình Web hiện đại",
    faculty: "Khoa CNTT",
    credits: 3,
    syllabusText: "Chương 1: Tổng quan\nBài 1: Giới thiệu Web\nBài 2: HTML/CSS",
    clos: [
      { code: "CLO1", description: "Trình bày được kiến trúc Web", bloomLevel: "Hiểu" },
      { code: "CLO2", description: "Xây dựng được giao diện chuẩn", bloomLevel: "Vận dụng" },
    ],
    chapters: ["Bài 1: Giới thiệu Web", "Bài 2: HTML/CSS", "Bài 3: JavaScript"],
    syllabusLessons: [
      { id: "h1", title: "Chương 1: Nền tảng Web", isSectionHeader: true },
      { id: "l1", title: "Bài 1: Kiến trúc HTTP và trình duyệt", isSectionHeader: false, totalHours: 3 },
      { id: "l2", title: "Bài 2: HTML5 và CSS3 hiện đại", isSectionHeader: false, totalHours: 3 },
      { id: "h2", title: "Chương 2: Lập trình tương tác", isSectionHeader: true },
      { id: "l3", title: "Bài 3: JavaScript ES6 & DOM", isSectionHeader: false, totalHours: 6 },
    ],
    createdAt: Date.now(),
  };
}

function makeSampleMaterial(): DigitalMaterial {
  return {
    id: "mat_1001",
    courseId: "course_test_1",
    courseCode: "CNTT101",
    courseName: "Lập trình Web hiện đại",
    faculty: "Khoa CNTT",
    credits: 3,
    lessonTitle: "Bài 1: Kiến trúc HTTP và trình duyệt",
    sourceText: "Nội dung giáo trình gốc",
    version: 1,
    versionLabel: "v1.0",
    status: "Draft",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    orchestratorSummary: "Đã khóa cấu trúc mẫu",
    mappings: [
      {
        cloCode: "CLO1",
        cloDescription: "Trình bày kiến trúc Web",
        ploCodes: "PLO1",
        bloomLevel: "Hiểu",
        contributionNote: "Đóng góp trực tiếp",
      },
    ],
    pacing: [
      {
        phase: "Khởi động",
        durationMinutes: "15 phút",
        topic: "Đặt vấn đề",
        pedagogicalActivity: "Thảo luận",
        microVideoBeat: "3 phút",
      },
    ],
    grounding: {
      keyConcepts: [
        { term: "HTTP", definition: "Giao thức truyền tải siêu văn bản" },
        { term: "DOM", definition: "Mô hình đối tượng tài liệu" },
      ],
      formulasOrRules: ["Request -> Response"],
      practicalExamples: ["Trình duyệt tải trang"],
      sourceHighlights: "Trích từ giáo trình Lập trình Web hiện đại",
    },
    lessonObjectives: ["Trình bày được mô hình Client-Server"],
    lessonSections: [
      {
        heading: "1. Mô hình Client-Server",
        durationMinutes: "30 phút",
        content: "Giải thích chi tiết cách trình duyệt gửi yêu cầu HTTP đến máy chủ và nhận phản hồi HTML.",
        examples: "Truy cập vutech.edu.vn",
        keyTakeaways: ["Hiểu rõ Request và Response"],
        speakerNotes: "Nhấn mạnh mã trạng thái 200, 404, 500.",
      },
    ],
    usedUploadedTemplate: true,
    templateFileName: "Mau_Giao_An_VUTECH.docx",
    templateAlignedBlocks: [
      {
        heading: "I. MỤC TIÊU BÀI HỌC",
        blockType: "section",
        paragraphs: ["Trình bày được mô hình Client-Server"],
      },
      {
        heading: "II. NỘI DUNG CHI TIẾT",
        blockType: "section",
        paragraphs: ["Nội dung tóm tắt"],
      },
    ],
    references: ["MDN Web Docs"],
    assessments: {
      warmupQuestions: ["Khi gõ URL vào trình duyệt điều gì xảy ra?"],
      midLessonQuestions: ["HTTP là giao thức có trạng thái hay không trạng thái?"],
      mcqQuestions: [
        {
          question: "Mã trạng thái HTTP 200 có nghĩa là gì?",
          options: ["Thành công", "Không tìm thấy", "Lỗi máy chủ", "Cấm truy cập"],
          correctIndex: 0,
          cloCode: "CLO1",
          explanation: "200 OK biểu thị yêu cầu thành công.",
        },
      ],
      essayQuestions: [
        {
          prompt: "Phân tích vòng đời một HTTP Request.",
          cloCode: "CLO1",
          gradingGuide: "Nêu đủ DNS, TCP, Request, Response.",
        },
      ],
    },
    rubric: {
      totalScore: 92,
      maxScore: 100,
      passed: true,
      overallVerdict: "Đạt chuẩn VUTECH",
      actionableRecommendations: ["Bổ sung thêm sơ đồ Request/Response"],
      criteria: [
        { name: "Chuẩn CLO/PLO", score: 25, maxScore: 25, comment: "Đầy đủ" },
      ],
    },
    generatedFormats: ["docx"],
  };
}

test("Vietnamese Lunar/Solar calendar converts Tết & Hùng Kings accurately", () => {
  const tet2026 = lunarToSolar(1, 1, 2026);
  assert.equal(formatDDMMYYYY(tet2026), "17/02/2026");

  const roundTrip = solarToLunar(tet2026.day, tet2026.month, tet2026.year);
  assert.equal(roundTrip.day, 1);
  assert.equal(roundTrip.month, 1);
  assert.equal(roundTrip.year, 2026);

  const hungKings2026 = lunarToSolar(10, 3, 2026);
  assert.equal(formatDDMMYYYY(hungKings2026), "26/04/2026");
});

test("Holiday map includes all VUTECH holidays including 3-week Tết Âm lịch, 20/11, 24/11", () => {
  const start = toDateObj(parseDDMMYYYY("01/01/2026")!);
  const end = toDateObj(parseDDMMYYYY("31/12/2026")!);
  const holidays = buildHolidayMapForRange(start, end);

  assert.ok(holidays.has("01/01/2026"), "Tết Dương lịch");
  assert.ok(holidays.has("17/02/2026"), "Mùng 1 Tết Âm lịch 2026");
  assert.ok(holidays.has("10/02/2026"), "Trước Tết 7 ngày nằm trong 3 tuần nghỉ");
  assert.ok(holidays.has("02/03/2026"), "Sau Mùng 1 13 ngày nằm trong 3 tuần nghỉ");
  assert.ok(holidays.has("26/04/2026"), "Giỗ Tổ Hùng Vương 10/03 ÂL");
  assert.ok(holidays.has("30/04/2026"), "30/04");
  assert.ok(holidays.has("01/05/2026"), "01/05");
  assert.ok(holidays.has("02/09/2026"), "02/09");
  assert.ok(holidays.has("20/11/2026"), "20/11");
  assert.ok(holidays.has("24/11/2026"), "24/11");
});

test("countPeriodsFromString & computeEndDateAfterWeeks work cleanly", () => {
  assert.equal(countPeriodsFromString("Tiết 1-3"), 3);
  assert.equal(countPeriodsFromString("Tiết 1, 2, 3, 4"), 4);
  assert.equal(computeEndDateAfterWeeks("01/09/2026", 15), "14/12/2026");
});

test("Schedule engine skips holidays (02/09) and does NOT double-count chapter header hours", () => {
  const template = makeSampleTemplate();
  const course = makeSampleCourse();

  // 02/09/2026 là Thứ 4 (dayOfWeek = 4)
  const errors = validateScheduleInput({
    scheduleType: "theory",
    template,
    startDate: "01/09/2026",
    endDate: "30/10/2026",
    daysOfWeek: [4],
    practiceSessionSlots: [],
    periods: "Tiết 1-3",
    room: "A2.101",
    lecturer: "TS. Nguyễn Văn A",
  });
  assert.deepEqual(errors, []);

  const schedule = generateCourseSchedule({
    course,
    scheduleType: "theory",
    template,
    startDate: "01/09/2026",
    endDate: "30/10/2026",
    daysOfWeek: [4],
    practiceSessionSlots: [],
    plannedWeeks: 8,
    periods: "Tiết 1-3",
    room: "A2.101",
    lecturer: "TS. Nguyễn Văn A",
  });

  const lessonRows = schedule.rows.filter((r) => !r.isSectionHeader);
  const headerRows = schedule.rows.filter((r) => r.isSectionHeader);

  assert.equal(lessonRows.length, 3);
  assert.equal(headerRows.length, 2);
  // 3 + 3 + 6 = 12 giờ, tuyệt đối không bị cộng đúp dòng tiêu đề Chương!
  assert.equal(schedule.totalHoursScheduled, 12);
  assert.equal(headerRows[0].durationHours, 6);
  assert.equal(headerRows[1].durationHours, 6);
  // Phải loại trừ ngày 02/09/2026
  assert.ok(
    lessonRows.every((r) => !r.date.includes("02/09/2026")),
    "Không được xếp buổi dạy vào ngày Quốc khánh 02/09/2026"
  );
  assert.ok(
    schedule.excludedHolidays.some(
      (h) => h.solarDate === "02/09/2026" && h.matchedClassDay
    )
  );
});

test("Schedule engine supports Practice mode (4h/slot) & column role inference", () => {
  assert.equal(inferColumnRole("Thời gian thực hiện"), "date");
  assert.equal(inferColumnRole("Nội dung giảng dạy"), "content");
  assert.equal(inferColumnRole("Tổng số giờ"), "duration");

  const template = makeSampleTemplate();
  const course = makeSampleCourse();
  const practiceSchedule = generateCourseSchedule({
    course,
    scheduleType: "practice",
    template,
    startDate: "05/10/2026",
    endDate: "30/10/2026",
    daysOfWeek: [2, 3, 4, 5, 6],
    practiceSessionSlots: ["morning", "afternoon"],
    periods: "",
    room: "Xưởng PM01",
    lecturer: "ThS. Trần B",
  });

  assert.equal(practiceSchedule.scheduleType, "practice");
  assert.equal(practiceSchedule.shortageCount, 0);
  assert.equal(practiceSchedule.totalHoursScheduled, 12);
});

test("Template marker stripping & heading extraction work cleanly", () => {
  assert.equal(isInternalTemplateMarker("[BẢNG BIỂU TRONG MẪU]"), true);
  assert.equal(isInternalTemplateMarker("I. MỤC TIÊU BÀI HỌC"), false);

  const cleaned = stripTemplateMarkers(
    "Giới thiệu HTTP [Tài liệu chính] [BẢNG BIỂU TRONG MẪU] .  Chi tiết [Nguồn: SGK]"
  );
  assert.equal(cleaned, "Giới thiệu HTTP. Chi tiết");

  const headings = extractTemplateHeadings(
    "[BẢNG BIỂU TRONG MẪU]\nI. MỤC TIÊU BÀI HỌC\n| Cột 1 | Cột 2 |\nII. NỘI DUNG CHI TIẾT\nIII. CÂU HỎI LƯỢNG GIÁ"
  );
  assert.deepEqual(headings, [
    "I. MỤC TIÊU BÀI HỌC",
    "II. NỘI DUNG CHI TIẾT",
    "III. CÂU HỎI LƯỢNG GIÁ",
  ]);
});

test("Template-Lock fidelity verification & enforcement preserves 100% original headings", () => {
  const expected = [
    "I. MỤC TIÊU BÀI HỌC",
    "II. NỘI DUNG CHI TIẾT",
    "III. CÂU HỎI LƯỢNG GIÁ",
  ];
  const mat = makeSampleMaterial();
  const checkBefore = verifyTemplateStructureFidelity(
    mat.templateAlignedBlocks,
    expected
  );
  assert.equal(checkBefore.passed, false);
  assert.deepEqual(checkBefore.missingHeadings, ["III. CÂU HỎI LƯỢNG GIÁ"]);

  const locked = enforceTemplateLockOnBlocks(
    mat.templateAlignedBlocks,
    expected,
    mat.lessonSections
  );
  const checkAfter = verifyTemplateStructureFidelity(locked, expected);
  assert.equal(checkAfter.passed, true);
  assert.deepEqual(
    locked.map((b) => b.heading),
    expected
  );
});

test("Approved artifact immutable snapshots (V.1 -> V.2) & diff tracking", () => {
  const mat = makeSampleMaterial();
  const snap1 = createApprovedArtifactSnapshot(mat, "docx", "Duyệt lần đầu");
  assert.equal(snap1.versionNumber, 1);
  assert.equal(
    snap1.fileName,
    buildApprovedFileName(mat.lessonTitle, "docx", 1)
  );
  assert.ok(snap1.fileName.endsWith("_V.1.docx"));

  const updatedMat: DigitalMaterial = {
    ...mat,
    lessonTitle: "Bài 1: Kiến trúc HTTP và trình duyệt (Cập nhật)",
    approvedArtifacts: [snap1],
  };
  const snap2 = createApprovedArtifactSnapshot(updatedMat, "docx", "Cập nhật lần 2");
  assert.equal(snap2.versionNumber, 2);
  assert.ok(snap2.fileName.endsWith("_V.2.docx"));

  const diffs = computeMaterialDiffs(mat, updatedMat);
  assert.ok(diffs.some((d) => d.blockId === "header"));

  const hydrated = hydrateMaterialFromApprovedSnapshot(updatedMat, snap1);
  assert.equal(hydrated.lessonTitle, mat.lessonTitle);
});

test("Multi-library workspace normalization migrates legacy PLO & Template safely", () => {
  const legacyNormalized = normalizeWorkspaceData({
    ploData: {
      rawText: "PLO1: Kiến thức nền tảng",
      ploItems: [{ code: "PLO1", description: "Kiến thức nền tảng" }],
      fileName: "CTDT_CNTT.docx",
      savedAt: 1000,
    },
    templateData: {
      templateId: "tpl_legacy_1",
      content: "I. Mục tiêu\nII. Nội dung",
      source: "upload",
      fileName: "Mau_Ly_Thuyet.docx",
      updatedAt: 2000,
    },
    courses: [makeSampleCourse()],
    materials: [makeSampleMaterial()],
  });

  assert.equal(legacyNormalized.ploSets?.length, 1);
  assert.equal(legacyNormalized.activePloSetId, legacyNormalized.ploData?.id);
  assert.equal(legacyNormalized.templateLibrary?.length, 1);
  assert.equal(legacyNormalized.activeTemplateId, "tpl_legacy_1");
  assert.equal(
    buildLessonInputKey("course_1", "  Bài 1:   Kiến trúc HTTP  "),
    buildLessonInputKey("course_1", "bai 1: kien truc http")
  );
});

test("Multi-device DB merge keeps newest records and preserves local heavy media blobs", () => {
  const matOld = makeSampleMaterial();
  const matLocalWithMedia: DigitalMaterial = {
    ...matOld,
    updatedAt: 5000,
    audioDataUrl: "data:audio/wav;base64,LOCAL_AUDIO_BLOB",
  };
  const matRemoteNewer: DigitalMaterial = {
    ...matOld,
    lessonTitle: "Bài 1: Kiến trúc HTTP (Bản mới trên Server)",
    updatedAt: 9000,
    audioDataUrl: undefined,
  };

  const merged = mergeRemoteAndLocalWorkspace(
    {
      ploData: null,
      ploSets: [
        {
          id: "plo_cntt",
          label: "CNTT",
          rawText: "PLO1",
          ploItems: [{ code: "PLO1", description: "CNTT" }],
          savedAt: 1000,
        },
      ],
      templateData: null,
      templateLibrary: [],
      courses: [makeSampleCourse()],
      lessonInputs: {
        "course_test_1::bai 1": {
          inputKey: "course_test_1::bai 1",
          courseId: "course_test_1",
          lessonTitle: "Bài 1",
          supplementaryDocs: [],
          lecturerIdeas: "Ý tưởng cục bộ",
          allowStandardKnowledgeFallback: false,
          updatedAt: 3000,
        },
      },
      materials: [matLocalWithMedia],
    },
    {
      ploData: null,
      ploSets: [
        {
          id: "plo_cokhi",
          label: "Cơ khí",
          rawText: "PLO2",
          ploItems: [{ code: "PLO2", description: "Cơ khí" }],
          savedAt: 2000,
        },
      ],
      templateData: null,
      templateLibrary: [],
      courses: [],
      lessonInputs: {},
      materials: [matRemoteNewer],
    }
  );

  assert.equal(merged.ploSets?.length, 2, "Phải giữ cả 2 bộ PLO không ghi đè");
  assert.equal(merged.materials.length, 1);
  assert.equal(
    merged.materials[0].lessonTitle,
    "Bài 1: Kiến trúc HTTP (Bản mới trên Server)"
  );
  assert.equal(
    merged.materials[0].audioDataUrl,
    "data:audio/wav;base64,LOCAL_AUDIO_BLOB",
    "Phải giữ lại bản media cục bộ khi Server rút gọn payload"
  );
  assert.equal(
    merged.lessonInputs?.["course_test_1::bai 1"]?.lecturerIdeas,
    "Ý tưởng cục bộ"
  );

  const hugeAudio = "A".repeat(400_000);
  const payload = prepareWorkspacePayloadForRemoteSync({
    ...merged,
    materials: [{ ...matLocalWithMedia, audioDataUrl: hugeAudio }],
  });
  assert.equal(
    payload.materials[0].audioDataUrl,
    undefined,
    "Payload gửi lên API phải tự cắt blob >350KB để không vượt giới hạn Vercel"
  );
});

test("PostgreSQL DB engine falls back gracefully when DATABASE_URL is unset", async () => {
  const prevDb = process.env.DATABASE_URL;
  const prevPg = process.env.POSTGRES_URL;
  const prevSkip = process.env.VUTECH_SKIP_ENV_FILE;
  delete process.env.DATABASE_URL;
  delete process.env.POSTGRES_URL;
  process.env.VUTECH_SKIP_ENV_FILE = "1";
  try {
    assert.equal(normalizeUserEmail("  GV@VUTECH.EDU.VN "), "gv@vutech.edu.vn");
    const status = await getDatabaseStatus();
    assert.equal(status.status, 200);
    assert.equal(status.body.configured, false);
    assert.equal(status.body.provider, "local_only");

    const loaded = await loadWorkspaceFromDb("gv@vutech.edu.vn");
    assert.equal(loaded.status, 200);
    assert.equal(loaded.body.configured, false);
    assert.equal(loaded.body.data, null);
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevPg !== undefined) process.env.POSTGRES_URL = prevPg;
    if (prevSkip !== undefined) process.env.VUTECH_SKIP_ENV_FILE = prevSkip;
    else delete process.env.VUTECH_SKIP_ENV_FILE;
  }
});
