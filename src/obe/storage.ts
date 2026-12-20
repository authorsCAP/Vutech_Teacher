import type { ObeStudioState, TeachingTemplate } from "./types";

const DB_NAME = "vutech_digital_materials_db";
const DB_VERSION = 2; // Non-destructive upgrade from v1: preserves workspace_store, adds obe_studio_store
const LEGACY_STORE_NAME = "workspace_store";
const OBE_STORE_NAME = "obe_studio_store";
const OBE_RECORD_KEY = "obe_studio_state_v2";
const OBE_LOCAL_FALLBACK_KEY = "vutech_obe_studio_fallback_v2";

export function createDefaultReferenceTemplates(ownerId = "shared"): TeachingTemplate[] {
  const now = Date.now();
  return [
    {
      id: "tpl_ref_lesson_plan_v1",
      name: "Mẫu giáo án chi tiết theo buổi (OBE)",
      kind: "lesson_plan",
      version: 1,
      status: "approved",
      isReferenceDefault: true,
      noticeLabel: "Mẫu tham khảo – cần đơn vị xác nhận",
      content: [
        "TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT VINH (VUTECH)",
        "Học phần: {{COURSE_CODE}} — {{COURSE_NAME}} ({{CREDITS}} TC)",
        "Tuần {{WEEK}} · Buổi {{SESSION_ORDER}} · Thời lượng: {{DURATION_MINUTES}} phút",
        "Tên bài: {{LESSON_TITLE}}",
        "Chuẩn đầu ra học phần (CLO): {{CLO_LIST}}",
        "I. Mục tiêu buổi học:\n{{OBJECTIVES}}",
        "II. Tiến trình hoạt động dạy & học:\n{{ACTIVITIES}}",
        "III. Đánh giá & Kiểm tra:\n{{ASSESSMENTS}}",
        "IV. Tài liệu & Nguồn trích dẫn:\n{{SOURCES}}",
      ].join("\n\n"),
      placeholders: [
        "{{COURSE_CODE}}",
        "{{COURSE_NAME}}",
        "{{CREDITS}}",
        "{{WEEK}}",
        "{{SESSION_ORDER}}",
        "{{DURATION_MINUTES}}",
        "{{LESSON_TITLE}}",
        "{{CLO_LIST}}",
        "{{OBJECTIVES}}",
        "{{ACTIVITIES}}",
        "{{ASSESSMENTS}}",
        "{{SOURCES}}",
      ],
      fontFamily: "Times New Roman",
      fontSizePt: 13,
      ownerId,
      updatedAt: now,
    },
    {
      id: "tpl_ref_slide_v1",
      name: "Mẫu Slide bài giảng OBE",
      kind: "slide",
      version: 1,
      status: "approved",
      isReferenceDefault: true,
      noticeLabel: "Mẫu tham khảo – cần đơn vị xác nhận",
      content: [
        "Slide bìa: {{COURSE_CODE}} — {{COURSE_NAME}} | {{LESSON_TITLE}}",
        "Mục tiêu & CLO: {{CLO_LIST}}",
        "Nội dung trọng tâm: {{ACTIVITIES}}",
        "Nguồn trích dẫn: {{SOURCES}}",
      ].join("\n"),
      placeholders: [
        "{{COURSE_CODE}}",
        "{{COURSE_NAME}}",
        "{{LESSON_TITLE}}",
        "{{CLO_LIST}}",
        "{{ACTIVITIES}}",
        "{{SOURCES}}",
      ],
      fontFamily: "Arial",
      fontSizePt: 18,
      ownerId,
      updatedAt: now,
    },
    {
      id: "tpl_ref_schedule_v1",
      name: "Mẫu Lịch trình giảng dạy học phần",
      kind: "schedule",
      version: 1,
      status: "approved",
      isReferenceDefault: true,
      noticeLabel: "Mẫu tham khảo – cần đơn vị xác nhận",
      content: [
        "LỊCH TRÌNH GIẢNG DẠY HỌC PHẦN: {{COURSE_CODE}} — {{COURSE_NAME}}",
        "Học kỳ: {{TERM}} · Tổng số tuần: {{TOTAL_WEEKS}}",
        "Chi tiết lịch các buổi: {{SESSIONS_TABLE}}",
      ].join("\n\n"),
      placeholders: [
        "{{COURSE_CODE}}",
        "{{COURSE_NAME}}",
        "{{TERM}}",
        "{{TOTAL_WEEKS}}",
        "{{SESSIONS_TABLE}}",
      ],
      fontFamily: "Times New Roman",
      fontSizePt: 12,
      ownerId,
      updatedAt: now,
    },
  ];
}

export function createEmptyObeState(): ObeStudioState {
  return {
    schemaVersion: 2,
    programs: [],
    programVersions: [],
    programOutcomes: [],
    courseVersions: [],
    courseOutcomes: [],
    outcomeMappings: [],
    templates: createDefaultReferenceTemplates(),
    resources: [],
    resourceChunks: [],
    teachingPlans: [],
    teachingSessions: [],
    artifacts: [],
    revisions: [],
    assessmentBank: [],
    generationJobs: [],
    reviewRecords: [],
    auditLogs: [],
  };
}

function openObeDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB không khả dụng trên môi trường này."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      // Non-destructive: giữ nguyên store cũ của 6 AI Agents
      if (!db.objectStoreNames.contains(LEGACY_STORE_NAME)) {
        db.createObjectStore(LEGACY_STORE_NAME);
      }
      if (!db.objectStoreNames.contains(OBE_STORE_NAME)) {
        db.createObjectStore(OBE_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Không mở được IndexedDB."));
  });
}

function normalizeLoadedState(raw: Partial<ObeStudioState> | undefined): ObeStudioState {
  const base = createEmptyObeState();
  if (!raw || typeof raw !== "object") return base;
  return {
    schemaVersion: 2,
    programs: Array.isArray(raw.programs) ? raw.programs : [],
    programVersions: Array.isArray(raw.programVersions) ? raw.programVersions : [],
    programOutcomes: Array.isArray(raw.programOutcomes) ? raw.programOutcomes : [],
    courseVersions: Array.isArray(raw.courseVersions) ? raw.courseVersions : [],
    courseOutcomes: Array.isArray(raw.courseOutcomes) ? raw.courseOutcomes : [],
    outcomeMappings: Array.isArray(raw.outcomeMappings) ? raw.outcomeMappings : [],
    templates:
      Array.isArray(raw.templates) && raw.templates.length > 0
        ? raw.templates
        : base.templates,
    resources: Array.isArray(raw.resources) ? raw.resources : [],
    resourceChunks: Array.isArray(raw.resourceChunks) ? raw.resourceChunks : [],
    teachingPlans: Array.isArray(raw.teachingPlans) ? raw.teachingPlans : [],
    teachingSessions: Array.isArray(raw.teachingSessions) ? raw.teachingSessions : [],
    artifacts: Array.isArray(raw.artifacts) ? raw.artifacts : [],
    revisions: Array.isArray(raw.revisions) ? raw.revisions : [],
    assessmentBank: Array.isArray(raw.assessmentBank) ? raw.assessmentBank : [],
    generationJobs: Array.isArray(raw.generationJobs) ? raw.generationJobs : [],
    reviewRecords: Array.isArray(raw.reviewRecords) ? raw.reviewRecords : [],
    auditLogs: Array.isArray(raw.auditLogs) ? raw.auditLogs : [],
  };
}

export async function loadObeState(): Promise<ObeStudioState> {
  try {
    const db = await openObeDatabase();
    try {
      return await new Promise<ObeStudioState>((resolve) => {
        const tx = db.transaction(OBE_STORE_NAME, "readonly");
        const store = tx.objectStore(OBE_STORE_NAME);
        const req = store.get(OBE_RECORD_KEY);
        req.onsuccess = () => {
          if (req.result) {
            resolve(normalizeLoadedState(req.result as Partial<ObeStudioState>));
          } else {
            try {
              const fb = localStorage.getItem(OBE_LOCAL_FALLBACK_KEY);
              resolve(
                fb
                  ? normalizeLoadedState(JSON.parse(fb) as Partial<ObeStudioState>)
                  : createEmptyObeState()
              );
            } catch {
              resolve(createEmptyObeState());
            }
          }
        };
        req.onerror = () => resolve(createEmptyObeState());
      });
    } finally {
      db.close();
    }
  } catch {
    try {
      const fb = localStorage.getItem(OBE_LOCAL_FALLBACK_KEY);
      return fb
        ? normalizeLoadedState(JSON.parse(fb) as Partial<ObeStudioState>)
        : createEmptyObeState();
    } catch {
      return createEmptyObeState();
    }
  }
}

export async function saveObeState(state: ObeStudioState): Promise<void> {
  try {
    const db = await openObeDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(OBE_STORE_NAME, "readwrite");
        const store = tx.objectStore(OBE_STORE_NAME);
        const req = store.put(state, OBE_RECORD_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      return;
    } finally {
      db.close();
    }
  } catch {
    try {
      localStorage.setItem(OBE_LOCAL_FALLBACK_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota limits
    }
  }
}

/**
 * Rollback chỉ store OBE (không bao giờ động vào workspace_store cũ của 6 AI Agents).
 */
export async function rollbackObeStoreOnly(): Promise<ObeStudioState> {
  const empty = createEmptyObeState();
  try {
    localStorage.removeItem(OBE_LOCAL_FALLBACK_KEY);
  } catch {
    // ignore
  }
  await saveObeState(empty);
  return empty;
}
