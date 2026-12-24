import assert from "node:assert/strict";
import test from "node:test";
import type {
  AgentStepState,
  CourseItem,
  DigitalMaterial,
  ScheduleTemplateData,
} from "../src/types/vutech.js";
import {
  computeMacroWorkflowStages,
  computeWorkflowProgressPercent,
} from "../src/utils/workflowProgress.js";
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
  extractTemplatePlaceholderSlots,
  fillPlaceholdersInBlocks,
  findPlaceholdersInLine,
  findUnfilledPlaceholdersInText,
  resolveTemplatePlaceholderValue,
} from "../src/utils/templatePlaceholders.js";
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
import {
  buildClearSessionCookie,
  buildSessionCookie,
  checkLoginRateLimit,
  clearLoginRateLimit,
  createSessionToken,
  getAuthenticatedLecturer,
  hashPassword,
  isValidEmail,
  parseCookieHeader,
  recordFailedLogin,
  requireWorkspaceSession,
  SESSION_COOKIE_NAME,
  verifyPassword,
  verifySessionToken,
} from "../lib/authEngine.js";
import {
  AiOperationCancelledError,
  cancelActiveAiOperations,
  isAiOperationCancelledError,
  resetAiCancellation,
} from "../src/services/geminiService.js";
import {
  applyEvidenceCeilingToRubric,
  autoPatchLessonDeterministic,
  buildContentJsonV3,
  buildGoogleFormsQuizScript,
  evaluateGate3Rules,
  isCandidateQualityBetter,
  routeQualityRepairTargets,
} from "../src/utils/qualityGateEngine.js";
import {
  auditAndPolishSlideDeck,
  buildInstantSlideDeckNoApi,
} from "../src/utils/slideDeckQuality.js";
import {
  buildCompactSlideBrief,
  normalizeChartData,
  normalizeTableData,
  sanitizeSlideSvg,
} from "../src/utils/slideVisualUtils.js";
import {
  handleClaudeSlideRequest,
  isValidClaudeApiKeyFormat,
} from "../lib/claudeProxy.js";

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

test("Gate 3 (12 rules), Evidence Ceiling, Failure Router & Monotonic Guard work deterministically", () => {
  const weakMat = makeSampleMaterial();
  const weakGate3 = evaluateGate3Rules(weakMat);
  assert.equal(weakGate3.passed, false);
  assert.ok(weakGate3.passedCount < 12, "Bài mẫu sơ sài phải trượt nhiều luật Cổng 3");

  // AI tự chấm ảo 4/4 mọi tiêu chí -> khóa trần phải hạ tiêu chí có luật trượt xuống <= 2/4
  const inflatedRubric = {
    totalScore: 28,
    maxScore: 28,
    passed: true,
    overallVerdict: "Xuất sắc",
    actionableRecommendations: [],
    criteria: [
      { name: "1. Sự liên kết PLO – CLO – Bloom", score: 4, maxScore: 4, comment: "Tốt" },
      { name: "2. Tính chuẩn xác và độ sâu chuyên môn", score: 4, maxScore: 4, comment: "Tốt" },
      { name: "6. Chất lượng gói lượng giá & Flashcards gắn CLO", score: 4, maxScore: 4, comment: "Tốt" },
    ],
  };
  const capped = applyEvidenceCeilingToRubric(inflatedRubric, weakGate3, 21);
  assert.equal(capped.passed, false, "Không cho phép lọt qua khi còn lỗi cứng Cổng 3");
  assert.ok(
    capped.criteria.every((c) => c.score <= 2),
    "Mọi tiêu chí gắn luật trượt đều phải bị khóa trần tối đa 2/4"
  );

  const route = routeQualityRepairTargets(weakGate3, capped, 21);
  assert.equal(route.needsRepair, true);
  assert.equal(route.repairAgent4, true);
  assert.equal(route.repairAgent5, true);

  // Bài giảng đạt chuẩn 12/12
  const richContent =
    "Giao thức HTTP hoạt động theo mô hình yêu cầu và phản hồi giữa trình duyệt khách (Client) và máy chủ Web (Server) trên nền TCP/IP. Mỗi thông điệp HTTP bao gồm dòng bắt đầu (Request Line hoặc Status Line), tập hợp các trường tiêu đề (Headers) mang siêu dữ liệu như Content-Type, Authorization, Cache-Control và phần thân thông điệp (Body). Hiểu rõ bản chất phi trạng thái (stateless) giúp kỹ sư thiết kế cơ chế Cookie, Session và JWT chính xác, tránh rò rỉ bảo mật trong ứng dụng web hiện đại.";
  const strongMat: DigitalMaterial = {
    ...weakMat,
    usedUploadedTemplate: false,
    expectedDurationMinutes: 90,
    mappings: [
      {
        cloCode: "CLO1",
        cloDescription: "Giải thích kiến trúc HTTP",
        ploCodes: "PLO1",
        bloomLevel: "Hiểu",
        contributionNote: "Đóng góp trực tiếp",
      },
      {
        cloCode: "CLO2",
        cloDescription: "Vận dụng phân tích gói tin HTTP",
        ploCodes: "PLO3",
        bloomLevel: "Vận dụng",
        contributionNote: "Đóng góp thực hành",
      },
    ],
    pacing: [
      { phase: "Khởi động", durationMinutes: "10 phút", topic: "Mở bài", pedagogicalActivity: "Hỏi đáp", microVideoBeat: "3' Context" },
      { phase: "Nội dung 1", durationMinutes: "20 phút", topic: "HTTP", pedagogicalActivity: "Giảng giải", microVideoBeat: "5' Content" },
      { phase: "Nội dung 2", durationMinutes: "20 phút", topic: "REST & Status", pedagogicalActivity: "Demo", microVideoBeat: "5' Content" },
      { phase: "Thực hành", durationMinutes: "25 phút", topic: "Phân tích DevTools", pedagogicalActivity: "Nhóm", microVideoBeat: "4' CTA" },
      { phase: "Tổng kết", durationMinutes: "15 phút", topic: "Củng cố", pedagogicalActivity: "Quiz", microVideoBeat: "3' Recap" },
    ],
    lessonObjectives: [
      "[CLO1] Trình bày chính xác vòng đời yêu cầu HTTP.",
      "[CLO2] Vận dụng DevTools phân tích mã trạng thái và header HTTP.",
    ],
    lessonSections: [
      {
        sectionType: "warmup",
        heading: "Khởi động: Điều gì xảy ra khi gõ URL?",
        durationMinutes: "10 phút",
        contextHook: "Sinh viên mở cổng đào tạo trường và gặp lỗi 502 Bad Gateway.",
        content: "Đặt tình huống thực tế giúp sinh viên hình dung hành trình từ trình duyệt đến máy chủ.",
        callToAction: "Thảo luận nhanh trong 2 phút liệt kê 3 thành phần tham gia tải trang web.",
        slideContent: "• Gõ URL\n• DNS & TCP\n• Phản hồi HTML",
        speakerNotes: "Gợi mở bằng tình huống đăng ký tín chỉ nghẽn mạng.",
      },
      {
        sectionType: "main",
        heading: "Kiến trúc Request – Response và cấu trúc thông điệp HTTP",
        durationMinutes: "20 phút",
        contextHook: "Tại sao cùng một địa chỉ URL nhưng API trả JSON còn trình duyệt hiển thị HTML?",
        content: richContent,
        examples: "Ví dụ: GET /api/courses HTTP/1.1 kèm Header Accept: application/json trả về mã 200 OK cùng danh sách môn học định dạng JSON.",
        callToAction: "Mở tab Network của trình duyệt, chọn 1 yêu cầu GET và ghi lại 3 trường Header quan trọng.",
        keyTakeaways: ["[CLO1] Hiểu cấu trúc Request/Response", "[CLO1] Nắm bản chất stateless"],
        slideContent: "• Mô hình Client-Server\n• Request Line & Headers\n• Bản chất phi trạng thái",
        speakerNotes: "Nhấn mạnh lỗi sinh viên hay nhầm giữa Header và Body.",
      },
      {
        sectionType: "main",
        heading: "Phân loại nhóm mã trạng thái HTTP & Thiết kế phản hồi chuẩn",
        durationMinutes: "20 phút",
        contextHook: "Một sinh viên trả mã 200 OK ngay cả khi truy vấn sai mật khẩu — hậu quả là gì?",
        content: richContent + " Năm nhóm mã trạng thái chuẩn từ 1xx đến 5xx giúp hệ thống phân biệt chính xác lỗi phía người dùng (4xx như 400, 401, 403, 404) với lỗi hệ thống máy chủ (5xx như 500, 502, 503), từ đó hỗ trợ giám sát log và xử lý thử lại an toàn.",
        examples: "Ví dụ: Khi token hết hạn trả 401 Unauthorized; khi thiếu quyền quản trị trả 403 Forbidden; khi không tìm thấy học phần trả 404 Not Found.",
        callToAction: "Phân loại 5 tình huống lỗi API thực tế vào đúng mã trạng thái 201, 400, 401, 404, 503.",
        keyTakeaways: ["[CLO2] Phân biệt 401 và 403", "[CLO2] Chọn đúng mã trạng thái cho API"],
        slideContent: "• 2xx Thành công\n• 4xx Lỗi phía Client\n• 5xx Lỗi phía Server",
        speakerNotes: "Cho sinh viên so sánh 401 vs 403 bằng ví dụ thẻ sinh viên.",
      },
      {
        sectionType: "activity",
        heading: "Thực hành phân tích gói tin bằng Chrome DevTools",
        durationMinutes: "25 phút",
        contextHook: "Kiểm tra trực tiếp một trang web đang chạy thật.",
        content: "Chia nhóm 2 sinh viên bắt gói tin tải trang, đo thời gian TTFB và đối chiếu mã trạng thái.",
        examples: "Nhóm chụp ảnh tab Network và chỉ rõ Request Method, Status Code, Content-Type.",
        callToAction: "Nộp bảng phân tích 3 yêu cầu HTTP lên hệ thống lớp học.",
        slideContent: "• Mở DevTools -> Network\n• Lọc XHR/Fetch\n• Đọc Status & Timing",
        speakerNotes: "Đi quanh lớp kiểm tra các nhóm xem đã bật Disable Cache chưa.",
      },
      {
        sectionType: "summary",
        heading: "Tổng kết & Nhiệm vụ tự học",
        durationMinutes: "15 phút",
        contextHook: "Hệ thống hóa sơ đồ tổng thể HTTP.",
        content: "Củng cố 3 trụ cột: cấu trúc thông điệp, bản chất phi trạng thái và 5 nhóm mã trạng thái.",
        callToAction: "Hoàn thành 6 câu trắc nghiệm đạt >= 75% và ôn 4 thẻ Flashcards trước buổi sau.",
        slideContent: "• 3 trụ cột HTTP\n• Checkpoint Quiz >= 75%\n• Đọc trước bài REST API",
        speakerNotes: "Nhắc sinh viên chuẩn bị môi trường Postman cho buổi kế tiếp.",
      },
    ],
    assessments: {
      masteryThresholdPercent: 75,
      warmupQuestions: ["Khi gõ URL điều gì xảy ra đầu tiên?", "Vì sao trang web đôi lúc báo 404?"],
      midLessonQuestions: ["So sánh GET và POST?", "Phân biệt 401 và 403?"],
      mcqQuestions: [
        { question: "Mã 200 OK biểu thị điều gì trong giao thức HTTP?", options: ["Thành công", "Không tìm thấy", "Lỗi server", "Chuyển hướng"], correctIndex: 0, explanation: "200 OK báo yêu cầu xử lý thành công.", cloCode: "CLO1", bloomLevel: "Hiểu" },
        { question: "Khi người dùng đã đăng nhập nhưng không có quyền xóa học phần, API nên trả mã nào?", options: ["401", "403", "404", "500"], correctIndex: 1, explanation: "403 Forbidden biểu thị đã xác thực nhưng không đủ quyền.", cloCode: "CLO2", bloomLevel: "Vận dụng" },
        { question: "Trường Header nào cho biết định dạng dữ liệu trả về là JSON?", options: ["Host", "Content-Type", "User-Agent", "Origin"], correctIndex: 1, explanation: "Content-Type: application/json xác định kiểu nội dung.", cloCode: "CLO1", bloomLevel: "Hiểu" },
        { question: "Nếu máy chủ phụ thuộc bị quá tải tạm thời, mã lỗi nào phản ánh đúng bản chất nhất?", options: ["201", "400", "503", "301"], correctIndex: 2, explanation: "503 Service Unavailable biểu thị quá tải tạm thời.", cloCode: "CLO2", bloomLevel: "Phân tích" },
        { question: "Vì sao HTTP được gọi là giao thức phi trạng thái (stateless)?", options: ["Không dùng TCP", "Mỗi request độc lập không tự nhớ request trước", "Không mã hóa được", "Chỉ gửi văn bản"], correctIndex: 1, explanation: "Máy chủ không tự giữ ngữ cảnh phiên giữa các request trừ khi dùng Cookie/Token.", cloCode: "CLO1", bloomLevel: "Hiểu" },
      ],
      essayQuestions: [
        { prompt: "Phân tích sự khác biệt giữa 401 Unauthorized và 403 Forbidden trong hệ thống trường học.", gradingGuide: "Nêu rõ khái niệm xác thực vs phân quyền và ví dụ đúng.", cloCode: "CLO2", bloomLevel: "Phân tích" },
        { prompt: "Thiết kế luồng Request/Response cho chức năng tra cứu điểm sinh viên.", gradingGuide: "Đủ endpoint, method, header Authorization và mã trạng thái 200/401/404.", cloCode: "CLO2", bloomLevel: "Vận dụng" },
      ],
      flashcards: [
        { id: "f1", front: "HTTP Stateless là gì?", back: "Mỗi request độc lập, server không tự lưu phiên giữa 2 request.", cloCode: "CLO1" },
        { id: "f2", front: "401 vs 403 khác nhau thế nào?", back: "401 là chưa xác thực danh tính; 403 là đã xác thực nhưng không đủ quyền.", cloCode: "CLO2" },
        { id: "f3", front: "5 nhóm mã trạng thái HTTP?", back: "1xx Thông tin, 2xx Thành công, 3xx Chuyển hướng, 4xx Lỗi Client, 5xx Lỗi Server.", cloCode: "CLO1" },
      ],
    },
    references: ["MDN Web Docs — HTTP Overview (2026)", "Giáo trình Lập trình Web — VUTECH"],
  };

  const strongGate3 = evaluateGate3Rules(strongMat);
  assert.equal(strongGate3.passedCount, 12, `Phải đạt 12/12 luật, chi tiết trượt: ${strongGate3.rules.filter(r => !r.passed).map(r => r.id).join(", ")}`);
  assert.equal(strongGate3.passed, true);

  const strongRubric = applyEvidenceCeilingToRubric(
    {
      ...inflatedRubric,
      criteria: [
        { name: "1. Sự liên kết PLO – CLO – Bloom", score: 4, maxScore: 4, comment: "Đạt" },
        { name: "2. Tính chuẩn xác và độ sâu chuyên môn", score: 4, maxScore: 4, comment: "Đạt" },
        { name: "3. Bám sát giáo trình & ví dụ thực tiễn", score: 3, maxScore: 4, comment: "Đạt" },
        { name: "4. Phân nhịp nhận thức sư phạm", score: 4, maxScore: 4, comment: "Đạt" },
        { name: "5. Cấu trúc chuẩn Mẫu bài giảng VUTECH", score: 4, maxScore: 4, comment: "Đạt" },
        { name: "6. Chất lượng gói lượng giá & Flashcards", score: 4, maxScore: 4, comment: "Đạt" },
        { name: "7. Ngôn ngữ sư phạm", score: 3, maxScore: 4, comment: "Đạt" },
      ],
    },
    strongGate3,
    24
  );
  assert.equal(strongRubric.totalScore, 26);
  assert.equal(strongRubric.passed, true);
  assert.equal(
    isCandidateQualityBetter(strongGate3, strongRubric, weakGate3, capped),
    true
  );

  // Content JSON v3.0 & Google Forms Apps Script
  const jsonV3 = buildContentJsonV3({ ...strongMat, gate3Report: strongGate3, rubric: strongRubric });
  assert.equal(jsonV3.schema_version, "3.0");
  const script = buildGoogleFormsQuizScript(strongMat);
  assert.ok(script.includes("FormApp.create("));
  assert.ok(script.includes("form.setIsQuiz(true);"));
  assert.ok(script.includes("setFeedbackForCorrect"));
});

test("Zero-API Auto-Patcher, Instant Slide Deck Builder & Slide Graphic QA work cleanly", () => {
  const mat = makeSampleMaterial();
  const patched = autoPatchLessonDeterministic({
    lessonObjectives: ["Trình bày HTTP {{placeholder}}"],
    lessonSections: [
      {
        heading: "Mở bài",
        content: "Nội dung mở bài [Tài liệu chính]",
      },
      {
        heading: "Tổng kết",
        content: "Củng cố cuối bài",
      },
    ],
    templateAlignedBlocks: mat.templateAlignedBlocks || [],
    references: ["MDN {{ref}}"],
    assessments: {
      warmupQuestions: ["Q1"],
      midLessonQuestions: ["Q2"],
      mcqQuestions: [
        {
          question: "HTTP 200 là gì?",
          options: ["A", "B", "C", "D"],
          correctIndex: 0,
          explanation: "Thành công",
          cloCode: "",
        },
      ],
      essayQuestions: [],
    },
    mappings: mat.mappings,
  });

  assert.equal(patched.lessonSections[0].sectionType, "warmup");
  assert.equal(patched.lessonSections[1].sectionType, "summary");
  assert.equal(patched.assessments.masteryThresholdPercent, 75);
  assert.equal(patched.assessments.mcqQuestions[0].cloCode, "CLO1");
  assert.equal(patched.assessments.mcqQuestions[0].bloomLevel, "Hiểu");
  assert.ok(!patched.lessonObjectives[0].includes("{{"));

  // Instant 0-API graphic slide deck
  const instantSlides = buildInstantSlideDeckNoApi(mat);
  assert.ok(instantSlides.length >= 3);
  assert.ok(instantSlides.some((s) => s.layout === "quiz_interactive"));
  assert.equal(instantSlides[instantSlides.length - 1].layout, "summary_takeaways");

  // Slide QA eliminates consecutive duplicate layouts & trims verbose bullets
  const noisy = [
    {
      slideNumber: 1,
      layout: "split_cards" as const,
      title: "Slide 1",
      bullets: ["Một câu quá dài có rất nhiều chữ để kiểm tra cơ chế tự động rút gọn nội dung và đưa phần mở rộng xuống ghi chú lời giảng của giảng viên trên lớp học đại học kỹ thuật"],
      visualSuggestion: "",
      speakerNotes: "Lời giảng slide 1 đầy đủ chi tiết cho giảng viên.",
    },
    {
      slideNumber: 2,
      layout: "split_cards" as const,
      title: "Slide 2",
      bullets: ["Ý 1", "Ý 2", "Ý 3"],
      visualSuggestion: "",
      speakerNotes: "Lời giảng slide 2 đầy đủ chi tiết cho giảng viên.",
    },
  ];
  const { slides: polished, report } = auditAndPolishSlideDeck(noisy, mat);
  assert.notEqual(
    polished[0].layout,
    polished[1].layout,
    "Không được để 2 slide liên tiếp dùng chung 1 layout"
  );
  assert.ok(polished[0].speakerNotes.includes("[Chi tiết mở rộng từ slide]"));
  assert.ok(report.diversityCount >= 2);
});

test("Workflow progress macro tracker accurately identifies every active stage", () => {
  const makeSteps = (
    overrides: Partial<Record<AgentStepState["key"], AgentStepState["status"]>> = {}
  ): AgentStepState[] => {
    const keys: Array<{ key: AgentStepState["key"]; stepNumber: number }> = [
      { key: "orchestrator", stepNumber: 1 },
      { key: "obe_mapper", stepNumber: 2 },
      { key: "knowledge_grounder", stepNumber: 3 },
      { key: "content_builder", stepNumber: 4 },
      { key: "assessment_builder", stepNumber: 5 },
      { key: "quality_gate", stepNumber: 6 },
    ];
    return keys.map(({ key, stepNumber }) => ({
      key,
      stepNumber,
      title: key,
      subtitle: key,
      status: overrides[key] || "idle",
    }));
  };

  const samplePassed: DigitalMaterial = {
    ...makeSampleMaterial(),
    rubric: {
      ...makeSampleMaterial().rubric,
      totalScore: 26,
      passed: true,
    },
    gate3Report: {
      passed: true,
      passedCount: 12,
      totalRules: 12,
      blockingFailCount: 0,
      rules: [],
      checkedAt: Date.now(),
    },
  };

  const sampleWarn: DigitalMaterial = {
    ...samplePassed,
    rubric: { ...samplePassed.rubric, totalScore: 18, passed: false },
    gate3Report: {
      passed: false,
      passedCount: 10,
      totalRules: 12,
      blockingFailCount: 2,
      rules: [],
      checkedAt: Date.now(),
    },
  };

  // 1. Thiếu dữ liệu Tầng 1/2 -> Bước 1 đang active
  const prep = computeMacroWorkflowStages({
    hasPlo: false,
    hasTemplate: true,
    courseCount: 0,
    agentSteps: makeSteps(),
    pendingGate: null,
    selectedMaterial: null,
    isPipelineRunning: false,
    isRepairingQuality: false,
    isCheckingQuality: false,
    isRefining: false,
    isExportBusy: false,
    activeActivityLabel: null,
  });
  assert.equal(prep[0].status, "active");
  assert.equal(prep[1].status, "pending");

  // 2. Đang chạy Agent 1–3 dù đang mở bài cũ -> Bước 2 active, Bước 3–5 pending
  const runningPhase1 = computeMacroWorkflowStages({
    hasPlo: true,
    hasTemplate: true,
    courseCount: 1,
    agentSteps: makeSteps({ orchestrator: "done", obe_mapper: "running" }),
    pendingGate: null,
    selectedMaterial: samplePassed,
    isPipelineRunning: true,
    isRepairingQuality: false,
    isCheckingQuality: false,
    isRefining: false,
    isExportBusy: false,
    activeActivityLabel: "Agent 2: Đang ánh xạ PLO–CLO...",
  });
  assert.deepEqual(
    runningPhase1.map((s) => s.status),
    ["done", "active", "pending", "pending", "pending"]
  );

  // 3. Đang chạy Cổng 3 vs Agent 6 AI Check -> tách rõ Bước 4 và Bước 5
  const gate3Step = computeMacroWorkflowStages({
    hasPlo: true,
    hasTemplate: true,
    courseCount: 1,
    agentSteps: makeSteps({
      orchestrator: "done",
      obe_mapper: "done",
      knowledge_grounder: "done",
      content_builder: "done",
      assessment_builder: "done",
      quality_gate: "running",
    }),
    pendingGate: null,
    selectedMaterial: null,
    isPipelineRunning: true,
    isRepairingQuality: false,
    isCheckingQuality: false,
    isRefining: false,
    isExportBusy: false,
    activeActivityLabel: "Cổng 3: Đang kiểm định cứng 12 luật...",
  });
  assert.equal(gate3Step[3].status, "active");
  assert.equal(gate3Step[4].status, "pending");

  const aiCheckStep = computeMacroWorkflowStages({
    hasPlo: true,
    hasTemplate: true,
    courseCount: 1,
    agentSteps: makeSteps({
      orchestrator: "done",
      obe_mapper: "done",
      knowledge_grounder: "done",
      content_builder: "done",
      assessment_builder: "done",
      quality_gate: "running",
    }),
    pendingGate: null,
    selectedMaterial: null,
    isPipelineRunning: true,
    isRepairingQuality: false,
    isCheckingQuality: false,
    isRefining: false,
    isExportBusy: false,
    activeActivityLabel: "Agent 6 · AI Check: Đang thẩm định Rubric 28đ...",
  });
  assert.equal(aiCheckStep[3].status, "done");
  assert.equal(aiCheckStep[4].status, "active");

  // 4. Mở bài đã lưu: Đạt chuẩn vs Cảnh báo vs Bấm AI Check lại
  const savedPass = computeMacroWorkflowStages({
    hasPlo: true,
    hasTemplate: true,
    courseCount: 1,
    agentSteps: makeSteps(),
    pendingGate: null,
    selectedMaterial: samplePassed,
    isPipelineRunning: false,
    isRepairingQuality: false,
    isCheckingQuality: false,
    isRefining: false,
    isExportBusy: false,
    activeActivityLabel: null,
  });
  assert.deepEqual(
    savedPass.map((s) => s.status),
    ["done", "done", "done", "done", "done"]
  );

  const savedWarn = computeMacroWorkflowStages({
    hasPlo: true,
    hasTemplate: true,
    courseCount: 1,
    agentSteps: makeSteps(),
    pendingGate: null,
    selectedMaterial: sampleWarn,
    isPipelineRunning: false,
    isRepairingQuality: false,
    isCheckingQuality: false,
    isRefining: false,
    isExportBusy: false,
    activeActivityLabel: null,
  });
  assert.equal(savedWarn[3].status, "warning");
  assert.equal(savedWarn[4].status, "warning");

  const standaloneCheck = computeMacroWorkflowStages({
    hasPlo: true,
    hasTemplate: true,
    courseCount: 1,
    agentSteps: makeSteps(),
    pendingGate: null,
    selectedMaterial: sampleWarn,
    isPipelineRunning: false,
    isRepairingQuality: false,
    isCheckingQuality: true,
    isRefining: false,
    isExportBusy: false,
    activeActivityLabel: "Agent 6 · AI Check: Đang thẩm định lại...",
  });
  assert.equal(standaloneCheck[4].status, "active");

  // 5. Đang chạy AI chuẩn bị Tầng 1-2 (isPreparingAi) -> Bước 1 sáng active & phần trăm tiến độ chính xác
  const prepAi = computeMacroWorkflowStages({
    hasPlo: true,
    hasTemplate: true,
    courseCount: 1,
    agentSteps: makeSteps(),
    pendingGate: null,
    selectedMaterial: samplePassed,
    isPreparingAi: true,
    isPipelineRunning: false,
    isRepairingQuality: false,
    isCheckingQuality: false,
    isRefining: false,
    isExportBusy: false,
    activeActivityLabel: "Tầng 2 · AI đang trích xuất CLO...",
  });
  assert.equal(prepAi[0].status, "active");
  assert.equal(computeWorkflowProgressPercent(prepAi), 10);
  assert.equal(computeWorkflowProgressPercent(savedPass), 100);
});

test("Lecturer Auth Engine hashes passwords securely, signs/verifies session tokens & isolates cookies", async () => {
  assert.equal(isValidEmail("nguyenvana@vutech.edu.vn"), true);
  assert.equal(isValidEmail("khong-phai-email"), false);

  // Scrypt password hash & constant-time verification
  const h1 = hashPassword("Vutech@2026");
  const h2 = hashPassword("Vutech@2026");
  assert.ok(h1.startsWith("scrypt$"), "Phải lưu định dạng băm scrypt có salt");
  assert.notEqual(h1, h2, "Mỗi lần băm cùng mật khẩu phải có salt ngẫu nhiên khác nhau");
  assert.equal(verifyPassword("Vutech@2026", h1), true);
  assert.equal(verifyPassword("SaiMatKhau", h1), false);
  assert.equal(verifyPassword("Vutech@2026", "broken-hash"), false);

  // Signed HMAC-SHA256 session token & tamper rejection
  const token = createSessionToken({
    email: "GiangVien.A@VUTECH.edu.vn",
    uid: "usr_abc123",
    pwdVer: 1735000000000,
  });
  const verified = verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified?.email, "giangvien.a@vutech.edu.vn");
  assert.equal(verified?.uid, "usr_abc123");
  assert.equal(verified?.pwdVer, 1735000000000);

  // Giả mạo nội dung token -> bị từ chối tuyệt đối
  const [rawBody, rawSig] = token.split(".");
  const tamperedBody = Buffer.from(
    JSON.stringify({
      email: "admin@vutech.edu.vn",
      uid: "usr_abc123",
      pwdVer: 1735000000000,
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  ).toString("base64url");
  assert.equal(verifySessionToken(`${tamperedBody}.${rawSig}`), null);
  assert.equal(verifySessionToken(`${rawBody}.fakesig`), null);

  // Cookie builders & parser
  const setCookie = buildSessionCookie(token, true);
  assert.ok(setCookie.includes("HttpOnly"));
  assert.ok(setCookie.includes("SameSite=Lax"));
  assert.ok(setCookie.includes("Secure"));
  const parsed = parseCookieHeader(`foo=1; ${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; bar=2`);
  assert.equal(parsed[SESSION_COOKIE_NAME], token);

  const clearCookie = buildClearSessionCookie(false);
  assert.ok(clearCookie.includes("Max-Age=0"));

  // Offline / no-DB fallback
  const prevDb = process.env.DATABASE_URL;
  const prevPg = process.env.POSTGRES_URL;
  const prevSkip = process.env.VUTECH_SKIP_ENV_FILE;
  delete process.env.DATABASE_URL;
  delete process.env.POSTGRES_URL;
  process.env.VUTECH_SKIP_ENV_FILE = "1";
  try {
    const sess = await getAuthenticatedLecturer("");
    assert.equal(sess.body.configured, false);
    assert.equal(sess.body.authMode, "local_only");
    const wsAuth = await requireWorkspaceSession("");
    assert.equal(wsAuth.ok, true);
    assert.equal(wsAuth.configured, false);
  } finally {
    if (prevDb !== undefined) process.env.DATABASE_URL = prevDb;
    if (prevPg !== undefined) process.env.POSTGRES_URL = prevPg;
    if (prevSkip !== undefined) process.env.VUTECH_SKIP_ENV_FILE = prevSkip;
    else delete process.env.VUTECH_SKIP_ENV_FILE;
  }
});

test("Login brute-force rate limit & AI cancellation helper work reliably", () => {
  const email = "ratelimit_test@vutech.edu.vn";
  const ip = "10.0.0.42";
  clearLoginRateLimit(email, ip);
  assert.equal(checkLoginRateLimit(email, ip).blocked, false);

  for (let i = 0; i < 10; i++) {
    recordFailedLogin(email, ip);
  }
  const blocked = checkLoginRateLimit(email, ip);
  assert.equal(blocked.blocked, true);
  assert.ok(blocked.retryAfterSec > 0);

  clearLoginRateLimit(email, ip);
  assert.equal(checkLoginRateLimit(email, ip).blocked, false);

  // AI cancellation error identification & clean reset
  resetAiCancellation();
  cancelActiveAiOperations();
  const err = new AiOperationCancelledError();
  assert.equal(isAiOperationCancelledError(err), true);
  assert.equal(isAiOperationCancelledError(new Error("other")), false);
  resetAiCancellation();
});

test("Slide visual utils sanitize SVG safely, normalize tables/charts, compress brief & validate Claude proxy", async () => {
  // 1. SVG sanitizer strips scripts & event handlers while preserving valid vector elements
  const dirtySvg = `<svg viewBox="0 0 640 360" onload="alert(1)"><script>alert(2)</script><rect x="10" y="10" width="200" height="80" fill="#1E3A8A" onclick="hack()"/><text x="30" y="55" fill="#fff">Khối điều khiển</text></svg>`;
  const cleanSvg = sanitizeSlideSvg(dirtySvg);
  assert.ok(cleanSvg);
  assert.ok(!cleanSvg!.includes("<script"));
  assert.ok(!cleanSvg!.includes("onload"));
  assert.ok(!cleanSvg!.includes("onclick"));
  assert.ok(cleanSvg!.includes("xmlns=\"http://www.w3.org/2000/svg\""));
  assert.ok(cleanSvg!.includes("Khối điều khiển"));

  // 2. Table & Chart normalizers enforce valid shapes
  const tbl = normalizeTableData({
    headers: ["Tiêu chí", "HTTP/1.1", "HTTP/2"],
    rows: [["Ghép kênh", "Không", "Có"], ["Nén Header", "Không"]],
    caption: "So sánh giao thức",
  });
  assert.ok(tbl);
  assert.equal(tbl!.rows[1].length, 3);
  assert.equal(tbl!.rows[1][2], "—");

  const chart = normalizeChartData({
    chartType: "bar",
    title: "Phân bổ thời lượng",
    unit: "phút",
    labels: ["Khởi động", "Nội dung", "Thực hành"],
    values: [10, 45, 35],
  });
  assert.ok(chart);
  assert.equal(chart!.chartType, "bar");
  assert.equal(chart!.values.length, 3);

  // 3. Compact Slide Brief stays concise & 0-API instant slides include native table_matrix when >=2 CLOs
  const mat = makeSampleMaterial();
  mat.mappings = [
    {
      cloCode: "CLO1",
      cloDescription: "Giải thích kiến trúc giao thức mạng",
      ploCodes: "PLO1",
      bloomLevel: "Hiểu",
      contributionNote: "Nền tảng",
    },
    {
      cloCode: "CLO2",
      cloDescription: "Vận dụng phân tích gói tin thực tế",
      ploCodes: "PLO3",
      bloomLevel: "Vận dụng",
      contributionNote: "Thực hành",
    },
  ];
  const brief = buildCompactSlideBrief(mat);
  assert.ok(brief.length < 4000, "Compact brief phải gọn để tiết kiệm token");
  const instant = buildInstantSlideDeckNoApi(mat);
  assert.ok(
    instant.some((s) => s.layout === "table_matrix" && (s.tableData?.rows.length || 0) >= 2),
    "Slide 0 API phải tự sinh slide bảng ma trận CLO native"
  );

  // 4. Claude proxy rejects invalid API key format cleanly without making external requests
  assert.equal(isValidClaudeApiKeyFormat("sk-ant-api03-abcdefghijklmnopqrstuvwxyz12345"), true);
  assert.equal(isValidClaudeApiKeyFormat("AIzaSyFakeGeminiKey"), false);
  const badRes = await handleClaudeSlideRequest({ apiKey: "invalid-key", action: "verify" });
  assert.equal(badRes.status, 400);
});

test("Template [...] placeholder extractor & resolver handles custom templates, bare [...] & preserves code/CLO tags", () => {
  const customTemplate = [
    "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH",
    "BÀI GIẢNG: [Tên bài giảng]",
    "Học phần: [Tên học phần] · Mã HP: [Mã học phần] · Số tín chỉ: [...]",
    "",
    "I. MỤC TIÊU BÀI HỌC",
    "1. Về kiến thức: [...]",
    "2. Về kỹ năng: [Ghi rõ kỹ năng thực hành sinh viên làm được sau buổi học]",
    "3. Về thái độ: [...]",
    "",
    "II. CHUẨN BỊ",
    "| Đối tượng | Nội dung chuẩn bị |",
    "| Giảng viên | [...] |",
    "| Sinh viên | [Yêu cầu chuẩn bị trước buổi học] |",
    "",
    "III. NỘI DUNG & VÍ DỤ",
    "Ví dụ minh họa: [Nêu ví dụ thực tế gắn với bài học]",
    "Lưu ý kỹ thuật: dùng mảng arr[studentName] tại vị trí [0] theo chuẩn [CLO1] (tài liệu [1]).",
  ].join("\n");

  // 1. Extraction finds every real [...] slot (including bare [...] & custom hints) while ignoring code/CLO/citation brackets
  const slots = extractTemplatePlaceholderSlots(customTemplate);
  assert.equal(slots.length, 10, `Phải nhận diện đúng 10 vị trí [...] nhưng thấy ${slots.length}`);
  assert.equal(slots[0].slotId, "SLOT_1");
  assert.equal(slots[0].rawMarker, "[Tên bài giảng]");
  assert.equal(slots[3].rawMarker, "[...]");
  assert.ok(slots[3].surroundingContext.includes("Số tín chỉ"));
  assert.equal(slots[4].rawMarker, "[...]");
  assert.equal(slots[4].sectionHeading, "I. MỤC TIÊU BÀI HỌC");
  assert.equal(slots[7].inTable, true);
  assert.ok(slots[7].surroundingContext.includes("Giảng viên"));

  // Code indices, citations, and CLO codes must NOT be treated as placeholders
  const codeLineSpans = findPlaceholdersInLine(
    "Lưu ý kỹ thuật: dùng mảng arr[studentName] tại vị trí [0] theo chuẩn [CLO1] (tài liệu [1])."
  );
  assert.equal(codeLineSpans.length, 0);

  // 2. AI fills (templatePlaceholderFills) take priority by exact slotId even when multiple slots are bare "[...]"
  const mat = makeSampleMaterial();
  mat.templatePlaceholderFills = {
    SLOT_5: "• Trình bày bản chất mô hình Client–Server và quy trình bắt tay HTTP.",
    SLOT_8: "• Chuẩn bị máy chủ mô phỏng HTTP và slide minh họa luồng Request/Response.",
  };
  const aiKnowledge = resolveTemplatePlaceholderValue(slots[4], mat);
  assert.ok(aiKnowledge.includes("Client–Server"));
  const aiLecturerPrep = resolveTemplatePlaceholderValue(slots[7], mat);
  assert.ok(aiLecturerPrep.includes("máy chủ mô phỏng HTTP"));

  // 3. Deterministic 0-API smart fallback cleanly fills ALL remaining slots for ANY brand-new template (0 leftover [...])
  for (const sl of slots) {
    const val = resolveTemplatePlaceholderValue(sl, mat);
    assert.ok(val.length > 0, `Slot ${sl.slotId} (${sl.rawMarker}) phải có nội dung điền`);
    assert.equal(
      findUnfilledPlaceholdersInText(val).length,
      0,
      `Giá trị điền cho ${sl.slotId} không được còn sót [...]`
    );
  }
  assert.ok(resolveTemplatePlaceholderValue(slots[0], mat).includes(mat.lessonTitle));
  assert.equal(resolveTemplatePlaceholderValue(slots[2], mat), mat.courseCode);
  assert.ok(resolveTemplatePlaceholderValue(slots[3], mat).includes(`${mat.credits}`));

  // 4. fillPlaceholdersInBlocks cleans preview/export blocks & Gate 3 catches unfilled [...]
  const rawBlocks = [
    {
      heading: "I. MỤC TIÊU: [Tên bài giảng]",
      blockType: "section" as const,
      paragraphs: [
        "1. Về kiến thức: [...]",
        "2. Về thái độ: [Ghi rõ thái độ nghề nghiệp]",
      ],
      tableHeaders: ["Hạng mục", "Chi tiết"],
      tableRows: [["Giảng viên", "[...]"]],
    },
  ];
  const gateBefore = evaluateGate3Rules({
    ...mat,
    templateAlignedBlocks: rawBlocks,
  });
  const r7Before = gateBefore.rules.find((r) => r.id === "source_traceability_clean");
  assert.equal(r7Before?.passed, false, "Cổng 3 phải bắt được [...] chưa điền");

  const cleanedBlocks = fillPlaceholdersInBlocks(rawBlocks, mat);
  const joinedCleaned = [
    cleanedBlocks[0].heading,
    ...cleanedBlocks[0].paragraphs,
    ...(cleanedBlocks[0].tableRows?.[0] || []),
  ].join("\n");
  assert.equal(findUnfilledPlaceholdersInText(joinedCleaned).length, 0);
  assert.ok(cleanedBlocks[0].heading.includes(mat.lessonTitle));
});

test("auditAndPolishSlideDeck with preserveUserEdits respects manual layouts, image slides, and deleted quiz slides", () => {
  const mat = makeSampleMaterial();
  const userSlides = [
    {
      slideNumber: 1,
      layout: "split_cards" as const,
      title: "Slide 1",
      bullets: ["Ý 1", "Ý 2"],
      visualSuggestion: "",
      speakerNotes: "Lời giảng đầy đủ cho slide 1 của giảng viên.",
    },
    {
      slideNumber: 2,
      layout: "split_cards" as const,
      title: "Slide 2 cùng bố cục do GV chọn",
      bullets: ["Ý A", "Ý B"],
      visualSuggestion: "",
      speakerNotes: "Lời giảng đầy đủ cho slide 2 của giảng viên.",
    },
    {
      slideNumber: 3,
      layout: "diagram_showcase" as const,
      title: "Slide ảnh custom toàn khung",
      bullets: ["Quan sát sơ đồ"],
      imageDataUrl: "data:image/png;base64,iVBORw0KGgo=",
      imagePlacement: "full" as const,
      imageCaption: "Hình 1. Sơ đồ mạch",
      visualSuggestion: "",
      speakerNotes: "Lời giảng mô tả chi tiết hình ảnh thực tế.",
    },
  ];
  const res = auditAndPolishSlideDeck(userSlides, mat, { preserveUserEdits: true });
  assert.equal(res.slides.length, 3, "Không tự chèn thêm slide khi preserveUserEdits=true");
  assert.equal(res.slides[0].layout, "split_cards");
  assert.equal(res.slides[1].layout, "split_cards");
  assert.equal(res.slides[2].layout, "diagram_showcase");
  assert.equal(res.slides[2].imagePlacement, "full");
});
