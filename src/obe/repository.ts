import type { VutechWorkspaceData } from "../types/vutech";
import {
  assertLearningResourceAccess,
  assertPermission,
} from "./permissions";
import { buildResourceChunks } from "./search";
import type {
  ArtifactKind,
  ArtifactRevision,
  ArtifactSection,
  ArtifactStructuredContent,
  AssessmentItem,
  CourseOutcome,
  CourseVersion,
  DataOrigin,
  GenerationInputSnapshot,
  GenerationJob,
  LearningResource,
  MappingScale,
  ObeActor,
  ObeStudioState,
  OutcomeMapping,
  PeriodBreakdown,
  PloCategory,
  Program,
  ProgramOutcome,
  ProgramVersion,
  ResourceKind,
  ReviewAction,
  ReviewRecord,
  TeachingArtifact,
  TeachingPlan,
  TeachingSession,
  TeachingTemplate,
  TemplateKind,
  TemplateSectionRule,
} from "./types";
import {
  extractTemplatePlaceholders,
  sumClassPeriods,
  validateArtifactRevision,
  validateCloCodeUnique,
  validateOutcomeMappingIntegrity,
  validatePloCodeUnique,
  validateTeachingPlan,
} from "./validation";

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function appendAudit(
  state: ObeStudioState,
  actor: ObeActor,
  action: string,
  targetId: string,
  detail: string
): ObeStudioState["auditLogs"] {
  const entry = {
    id: uid("aud"),
    actorId: actor.uid,
    actorRole: actor.role,
    action,
    targetId,
    detail,
    createdAt: Date.now(),
  };
  return [entry, ...state.auditLogs].slice(0, 300);
}

// ============================================================
// M01 – Chương trình đào tạo (CTĐT) & PLO
// ============================================================

export function createProgramWithVersion(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    code: string;
    name: string;
    managingUnit: string;
    version: string;
    effectiveYear: string;
    mappingScale: MappingScale;
    sourceFileName?: string;
    sourceRawText?: string;
  }
): { state: ObeStudioState; program: Program; programVersion: ProgramVersion } {
  assertPermission(actor, "manage_programs", "Tạo Chương trình đào tạo");
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code || !name) {
    throw new Error("Cần nhập đầy đủ Mã ngành và Tên CTĐT.");
  }

  const now = Date.now();
  const existingProgram = state.programs.find(
    (p) => p.code.trim().toUpperCase() === code
  );
  const program: Program = existingProgram || {
    id: uid("prog"),
    code,
    name,
    managingUnit: input.managingUnit.trim() || actor.orgUnit,
    ownerId: actor.uid,
    createdAt: now,
  };

  const versionLabel = input.version.trim() || "v1.0";
  const dupVer = state.programVersions.find(
    (v) =>
      v.programId === program.id &&
      v.version.trim().toLowerCase() === versionLabel.toLowerCase()
  );
  if (dupVer) {
    throw new Error(
      `Phiên bản "${versionLabel}" đã tồn tại cho CTĐT ${program.code}.`
    );
  }

  const programVersion: ProgramVersion = {
    id: uid("pv"),
    programId: program.id,
    version: versionLabel,
    effectiveYear: input.effectiveYear.trim() || String(new Date().getFullYear()),
    mappingScale: input.mappingScale,
    status: "draft",
    sourceFileName: input.sourceFileName,
    sourceRawText: input.sourceRawText,
    ownerId: actor.uid,
    createdAt: now,
    updatedAt: now,
  };

  const nextState: ObeStudioState = {
    ...state,
    programs: existingProgram ? state.programs : [program, ...state.programs],
    programVersions: [programVersion, ...state.programVersions],
    auditLogs: appendAudit(
      state,
      actor,
      "create_program_version",
      programVersion.id,
      `Tạo CTĐT ${program.code} (${programVersion.version})`
    ),
  };

  return { state: nextState, program, programVersion };
}

export function upsertProgramOutcome(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    id?: string;
    programVersionId: string;
    code: string;
    description: string;
    category: PloCategory;
    sourceRef?: ProgramOutcome["sourceRef"];
    origin: DataOrigin;
  }
): { state: ObeStudioState; plo: ProgramOutcome } {
  assertPermission(actor, "manage_programs", "Lưu chuẩn đầu ra PLO");
  const dupErr = validatePloCodeUnique(
    input.programVersionId,
    input.code,
    state.programOutcomes,
    input.id
  );
  if (dupErr) throw new Error(dupErr);
  if (!input.description.trim()) {
    throw new Error("Nội dung mô tả PLO không được để trống.");
  }

  const now = Date.now();
  const plo: ProgramOutcome = {
    id: input.id || uid("plo"),
    programVersionId: input.programVersionId,
    code: input.code.trim().toUpperCase(),
    description: input.description.trim(),
    category: input.category,
    sourceRef: input.sourceRef,
    origin: input.origin,
    updatedAt: now,
  };

  const exists = state.programOutcomes.some((p) => p.id === plo.id);
  const programOutcomes = exists
    ? state.programOutcomes.map((p) => (p.id === plo.id ? plo : p))
    : [...state.programOutcomes, plo];

  return {
    state: {
      ...state,
      programOutcomes,
      auditLogs: appendAudit(
        state,
        actor,
        exists ? "update_plo" : "create_plo",
        plo.id,
        `${plo.code} (${input.programVersionId})`
      ),
    },
    plo,
  };
}

export function deleteProgramOutcome(
  state: ObeStudioState,
  actor: ObeActor,
  ploId: string
): ObeStudioState {
  assertPermission(actor, "manage_programs", "Xóa PLO");
  return {
    ...state,
    programOutcomes: state.programOutcomes.filter((p) => p.id !== ploId),
    outcomeMappings: state.outcomeMappings.filter((m) => m.ploId !== ploId),
    auditLogs: appendAudit(state, actor, "delete_plo", ploId, "Xóa PLO"),
  };
}

// ============================================================
// M02 – Học phần & CLO
// ============================================================

export function createCourseVersion(
  state: ObeStudioState,
  actor: ObeActor,
  input: Omit<
    CourseVersion,
    "id" | "courseId" | "ownerId" | "createdAt" | "updatedAt" | "status" | "missingFields"
  > & { courseId?: string }
): { state: ObeStudioState; courseVersion: CourseVersion } {
  assertPermission(actor, "manage_courses", "Tạo phiên bản học phần");
  const code = input.courseCode.trim().toUpperCase();
  const name = input.courseName.trim();
  if (!code || !name) {
    throw new Error("Cần nhập Mã học phần và Tên học phần.");
  }
  const linkedPv = state.programVersions.find((v) => v.id === input.programVersionId);
  if (!linkedPv) {
    throw new Error("Học phần phải liên kết tới một phiên bản CTĐT cụ thể.");
  }

  const missingFields: string[] = [];
  if (!input.credits || input.credits <= 0) missingFields.push("Số tín chỉ");
  if (sumClassPeriods(input.periodBreakdown) <= 0) missingFields.push("Phân bổ số tiết lên lớp");
  if (input.assessmentWeights.length === 0) missingFields.push("Bảng trọng số đánh giá");
  if (input.chapters.length === 0) missingFields.push("Danh mục chương/mục");

  const now = Date.now();
  const courseVersion: CourseVersion = {
    ...input,
    id: uid("cv"),
    courseId: input.courseId || `course_${code.toLowerCase()}`,
    courseCode: code,
    courseName: name,
    faculty: input.faculty.trim() || actor.orgUnit,
    version: input.version.trim() || "v1.0",
    missingFields,
    status: "draft",
    ownerId: actor.uid,
    createdAt: now,
    updatedAt: now,
  };

  return {
    state: {
      ...state,
      courseVersions: [courseVersion, ...state.courseVersions],
      auditLogs: appendAudit(
        state,
        actor,
        "create_course_version",
        courseVersion.id,
        `${courseVersion.courseCode} (${courseVersion.version})`
      ),
    },
    courseVersion,
  };
}

export function updateCourseVersion(
  state: ObeStudioState,
  actor: ObeActor,
  courseVersionId: string,
  patch: Partial<
    Pick<
      CourseVersion,
      | "courseName"
      | "faculty"
      | "credits"
      | "periodBreakdown"
      | "prerequisites"
      | "objectives"
      | "chapters"
      | "assessmentWeights"
      | "sourceFileName"
      | "sourceRawText"
    >
  >
): ObeStudioState {
  assertPermission(actor, "manage_courses", "Cập nhật đề cương học phần");
  const existing = state.courseVersions.find((c) => c.id === courseVersionId);
  if (!existing) throw new Error("Không tìm thấy phiên bản học phần.");

  const merged: CourseVersion = {
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  };

  const missingFields: string[] = [];
  if (!merged.credits || merged.credits <= 0) missingFields.push("Số tín chỉ");
  if (sumClassPeriods(merged.periodBreakdown) <= 0) missingFields.push("Phân bổ số tiết lên lớp");
  if (merged.assessmentWeights.length === 0) missingFields.push("Bảng trọng số đánh giá");
  if (merged.chapters.length === 0) missingFields.push("Danh mục chương/mục");
  merged.missingFields = missingFields;

  return {
    ...state,
    courseVersions: state.courseVersions.map((c) =>
      c.id === courseVersionId ? merged : c
    ),
    auditLogs: appendAudit(
      state,
      actor,
      "update_course_version",
      courseVersionId,
      `Cập nhật đề cương ${merged.courseCode}`
    ),
  };
}

export function upsertCourseOutcome(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    id?: string;
    courseVersionId: string;
    code: string;
    description: string;
    bloomLevel: string;
    expectedEvidence: string;
    sourceRef?: CourseOutcome["sourceRef"];
    origin: DataOrigin;
    verified: boolean;
  }
): { state: ObeStudioState; clo: CourseOutcome } {
  assertPermission(actor, "manage_courses", "Lưu chuẩn đầu ra CLO");
  const dupErr = validateCloCodeUnique(
    input.courseVersionId,
    input.code,
    state.courseOutcomes,
    input.id
  );
  if (dupErr) throw new Error(dupErr);
  if (!input.description.trim()) {
    throw new Error("Nội dung nguyên văn CLO không được để trống.");
  }

  const prev = input.id
    ? state.courseOutcomes.find((c) => c.id === input.id)
    : undefined;

  const clo: CourseOutcome = {
    id: input.id || uid("clo"),
    courseVersionId: input.courseVersionId,
    code: input.code.trim().toUpperCase(),
    description: input.description.trim(),
    bloomLevel: input.bloomLevel.trim(),
    expectedEvidence: input.expectedEvidence.trim(),
    sourceRef: input.sourceRef,
    origin: input.origin,
    verified: input.verified,
    version: prev ? prev.version + 1 : 1,
    updatedAt: Date.now(),
  };

  const courseOutcomes = prev
    ? state.courseOutcomes.map((c) => (c.id === clo.id ? clo : c))
    : [...state.courseOutcomes, clo];

  return {
    state: {
      ...state,
      courseOutcomes,
      auditLogs: appendAudit(
        state,
        actor,
        prev ? "update_clo" : "create_clo",
        clo.id,
        `${clo.code} v${clo.version}`
      ),
    },
    clo,
  };
}

export function deleteCourseOutcome(
  state: ObeStudioState,
  actor: ObeActor,
  cloId: string
): ObeStudioState {
  assertPermission(actor, "manage_courses", "Xóa CLO");
  return {
    ...state,
    courseOutcomes: state.courseOutcomes.filter((c) => c.id !== cloId),
    outcomeMappings: state.outcomeMappings.filter((m) => m.cloId !== cloId),
    auditLogs: appendAudit(state, actor, "delete_clo", cloId, "Xóa CLO"),
  };
}

// ============================================================
// M03 – Ma trận PLO – CLO
// ============================================================

export function upsertOutcomeMapping(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    courseVersionId: string;
    cloId: string;
    ploId: string;
    level: string;
    note?: string;
    evidence?: string;
    origin: DataOrigin;
    approvalStatus?: "draft" | "approved";
  }
): ObeStudioState {
  assertPermission(actor, "manage_courses", "Cập nhật ma trận PLO–CLO");

  const courseVersion = state.courseVersions.find(
    (c) => c.id === input.courseVersionId
  );
  if (!courseVersion) throw new Error("Không tìm thấy phiên bản học phần.");

  const clo = state.courseOutcomes.find((c) => c.id === input.cloId);
  const plo = state.programOutcomes.find((p) => p.id === input.ploId);

  const err = validateOutcomeMappingIntegrity({ courseVersion, clo, plo });
  if (err) throw new Error(err);

  const existing = state.outcomeMappings.find(
    (m) =>
      m.courseVersionId === input.courseVersionId &&
      m.cloId === input.cloId &&
      m.ploId === input.ploId
  );

  // Quy tắc M03: AI gợi ý KHÔNG được ghi đè liên kết chính thức đã duyệt
  if (
    input.origin === "ai_suggested" &&
    existing &&
    existing.approvalStatus === "approved"
  ) {
    return state;
  }

  const trimmedLevel = input.level.trim();
  if (!trimmedLevel) {
    return {
      ...state,
      outcomeMappings: state.outcomeMappings.filter((m) => m.id !== existing?.id),
    };
  }

  const mapping: OutcomeMapping = {
    id: existing?.id || uid("map"),
    courseVersionId: courseVersion.id,
    programVersionId: courseVersion.programVersionId,
    cloId: input.cloId,
    ploId: input.ploId,
    level: trimmedLevel,
    note: input.note ?? existing?.note ?? "",
    evidence: input.evidence ?? existing?.evidence ?? "",
    origin: input.origin,
    approvalStatus:
      input.approvalStatus ??
      (input.origin === "ai_suggested" ? "draft" : existing?.approvalStatus || "draft"),
    updatedAt: Date.now(),
  };

  const outcomeMappings = existing
    ? state.outcomeMappings.map((m) => (m.id === mapping.id ? mapping : m))
    : [...state.outcomeMappings, mapping];

  return {
    ...state,
    outcomeMappings,
    auditLogs: appendAudit(
      state,
      actor,
      "upsert_outcome_mapping",
      mapping.id,
      `${clo?.code} -> ${plo?.code} (${mapping.level})`
    ),
  };
}

// ============================================================
// M04 – Kho biểu mẫu
// ============================================================

export function saveTeachingTemplate(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    id?: string;
    name: string;
    kind: TemplateKind;
    content: string;
    description?: string;
    aiInstructions?: string;
    sectionRules?: TemplateSectionRule[];
    fileName?: string;
    isReferenceDefault?: boolean;
    noticeLabel?: string;
    fontFamily?: string;
    fontSizePt?: number;
  }
): { state: ObeStudioState; template: TeachingTemplate } {
  assertPermission(actor, "manage_templates", "Lưu biểu mẫu bài giảng");
  if (!input.name.trim() || !input.content.trim()) {
    throw new Error("Tên biểu mẫu và nội dung biểu mẫu không được để trống.");
  }

  const prev = input.id ? state.templates.find((t) => t.id === input.id) : undefined;
  const placeholders = extractTemplatePlaceholders(input.content);
  const template: TeachingTemplate = {
    id: input.id || uid("tpl"),
    name: input.name.trim(),
    kind: input.kind,
    version: prev ? prev.version + 1 : 1,
    status: "draft",
    isReferenceDefault: input.isReferenceDefault ?? false,
    noticeLabel:
      input.noticeLabel ??
      (input.isReferenceDefault
        ? "Mẫu tham khảo – cần đơn vị xác nhận"
        : "Biểu mẫu đơn vị"),
    description: (input.description ?? prev?.description ?? "").trim(),
    aiInstructions: (input.aiInstructions ?? prev?.aiInstructions ?? "").trim(),
    sectionRules: input.sectionRules ?? prev?.sectionRules ?? [],
    fileName: input.fileName ?? prev?.fileName,
    content: input.content,
    placeholders,
    fontFamily: input.fontFamily || prev?.fontFamily || "Times New Roman",
    fontSizePt: input.fontSizePt || prev?.fontSizePt || 13,
    ownerId: actor.uid,
    updatedAt: Date.now(),
  };

  const templates = prev
    ? state.templates.map((t) => (t.id === template.id ? template : t))
    : [template, ...state.templates];

  return {
    state: {
      ...state,
      templates,
      auditLogs: appendAudit(
        state,
        actor,
        prev ? "update_template" : "create_template",
        template.id,
        `${template.name} v${template.version}`
      ),
    },
    template,
  };
}

// ============================================================
// M05 – Kho giáo trình & học liệu
// ============================================================

export function addLearningResource(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    scopeCourseVersionId: string;
    title: string;
    kind: ResourceKind;
    author: string;
    year: string;
    edition: string;
    licenseNote: string;
    fileName?: string;
    mimeType?: string;
    fileSize?: number;
    rawText: string;
    parseStatus: LearningResource["parseStatus"];
    parseError?: string;
  }
): { state: ObeStudioState; resource: LearningResource; chunkCount: number } {
  assertPermission(actor, "manage_resources", "Tải lên học liệu");
  if (!input.title.trim()) {
    throw new Error("Cần nhập tên giáo trình / tài liệu.");
  }

  const now = Date.now();
  const id = uid("res");
  const resource: LearningResource = {
    id,
    scopeCourseVersionId: input.scopeCourseVersionId,
    ownerId: actor.uid,
    title: input.title.trim(),
    kind: input.kind,
    author: input.author.trim() || "Chưa rõ tác giả",
    year: input.year.trim() || String(new Date().getFullYear()),
    edition: input.edition.trim() || "Bản 1",
    licenseNote:
      input.licenseNote.trim() || "Tài liệu giảng viên được phép sử dụng giảng dạy",
    fileName: input.fileName,
    mimeType: input.mimeType,
    fileSize: input.fileSize,
    parseStatus: input.parseStatus,
    parseError: input.parseError,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  const chunks =
    input.parseStatus !== "error" && input.rawText.trim()
      ? buildResourceChunks(id, input.fileName || resource.title, input.rawText)
      : [];

  return {
    state: {
      ...state,
      resources: [resource, ...state.resources],
      resourceChunks: [...state.resourceChunks, ...chunks],
      auditLogs: appendAudit(
        state,
        actor,
        "add_resource",
        resource.id,
        `${resource.title} (${chunks.length} đoạn chỉ mục)`
      ),
    },
    resource,
    chunkCount: chunks.length,
  };
}

export function softDeleteLearningResource(
  state: ObeStudioState,
  actor: ObeActor,
  resourceId: string
): ObeStudioState {
  assertPermission(actor, "manage_resources", "Xóa học liệu");
  const target = assertLearningResourceAccess(
    actor,
    state.resources.find((r) => r.id === resourceId)
  );
  // Xóa mềm: gỡ chunk khỏi chỉ mục tìm kiếm nhưng vẫn giữ metadata đánh dấu deletedAt
  // để hồ sơ cũ không mất dữ liệu bất ngờ và hiển thị cảnh báo nguồn không còn truy cập được.
  return {
    ...state,
    resources: state.resources.map((r) =>
      r.id === target.id ? { ...r, deletedAt: Date.now(), updatedAt: Date.now() } : r
    ),
    resourceChunks: state.resourceChunks.filter((c) => c.resourceId !== target.id),
    auditLogs: appendAudit(
      state,
      actor,
      "delete_resource",
      target.id,
      `Đã gỡ học liệu "${target.title}" khỏi chỉ mục`
    ),
  };
}

// ============================================================
// M06 – Lịch trình giảng dạy
// ============================================================

export function createTeachingPlan(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    courseVersionId: string;
    term: string;
    totalWeeks: number;
    startDate: string;
    minutesPerPeriod: number;
    defaultPeriodsPerSession: number;
    holidays: string[];
    cloneFromPlanId?: string;
  }
): { state: ObeStudioState; plan: TeachingPlan; clonedSessions: TeachingSession[] } {
  assertPermission(actor, "manage_schedule", "Tạo lịch trình giảng dạy");
  if (input.minutesPerPeriod <= 0) {
    throw new Error("Thời lượng 1 tiết (phút) phải lớn hơn 0.");
  }

  const existingVersions = state.teachingPlans.filter(
    (p) => p.courseVersionId === input.courseVersionId
  );
  const nextVersion =
    existingVersions.reduce((max, p) => Math.max(max, p.version), 0) + 1;

  const now = Date.now();
  const planId = uid("plan");
  const plan: TeachingPlan = {
    id: planId,
    courseVersionId: input.courseVersionId,
    term: input.term.trim() || "HK1 2026-2027",
    version: nextVersion,
    status: "draft",
    totalWeeks: Math.max(1, input.totalWeeks || 15),
    startDate: input.startDate,
    minutesPerPeriod: input.minutesPerPeriod,
    defaultPeriodsPerSession: Math.max(1, input.defaultPeriodsPerSession || 3),
    holidays: input.holidays,
    history: [
      {
        version: nextVersion,
        summary: input.cloneFromPlanId
          ? "Sao chép từ lịch trình phiên bản trước"
          : "Khởi tạo lịch trình giảng dạy mới",
        changedBy: actor.displayName,
        changedAt: now,
      },
    ],
    ownerId: actor.uid,
    createdAt: now,
    updatedAt: now,
  };

  let clonedSessions: TeachingSession[] = [];
  if (input.cloneFromPlanId) {
    clonedSessions = state.teachingSessions
      .filter((s) => s.planId === input.cloneFromPlanId)
      .map((s) => ({
        ...s,
        id: uid("sess"),
        planId,
        durationMinutes: sumClassPeriods(s.periodBreakdown) * plan.minutesPerPeriod,
        updatedAt: now,
      }));
  }

  return {
    state: {
      ...state,
      teachingPlans: [plan, ...state.teachingPlans],
      teachingSessions: [...state.teachingSessions, ...clonedSessions],
      auditLogs: appendAudit(
        state,
        actor,
        "create_teaching_plan",
        plan.id,
        `Lịch trình v${plan.version} (${plan.term})`
      ),
    },
    plan,
    clonedSessions,
  };
}

export function upsertTeachingSession(
  state: ObeStudioState,
  actor: ObeActor,
  input: Omit<TeachingSession, "id" | "updatedAt" | "durationMinutes"> & {
    id?: string;
    durationMinutes?: number;
  }
): { state: ObeStudioState; session: TeachingSession; impactedArtifactCount: number } {
  assertPermission(actor, "manage_schedule", "Lưu buổi giảng");
  const plan = state.teachingPlans.find((p) => p.id === input.planId);
  if (!plan) throw new Error("Không tìm thấy lịch trình giảng dạy.");

  const classPeriods = sumClassPeriods(input.periodBreakdown);
  const computedDuration =
    input.durationMinutes && input.durationMinutes > 0
      ? input.durationMinutes
      : classPeriods * plan.minutesPerPeriod;

  const now = Date.now();
  const session: TeachingSession = {
    ...input,
    id: input.id || uid("sess"),
    durationMinutes: computedDuration,
    updatedAt: now,
  };

  const exists = state.teachingSessions.some((s) => s.id === session.id);
  const teachingSessions = exists
    ? state.teachingSessions.map((s) => (s.id === session.id ? session : s))
    : [...state.teachingSessions, session];

  const impactedArtifactCount = state.artifacts.filter(
    (a) => a.sessionId === session.id
  ).length;

  return {
    state: {
      ...state,
      teachingSessions,
      teachingPlans: state.teachingPlans.map((p) =>
        p.id === plan.id
          ? {
              ...p,
              status: p.status === "approved" ? "draft" : p.status,
              updatedAt: now,
              history: [
                ...p.history,
                {
                  version: p.version,
                  summary: `${exists ? "Cập nhật" : "Thêm"} Buổi ${session.order}: ${session.title}`,
                  changedBy: actor.displayName,
                  changedAt: now,
                },
              ].slice(-30),
            }
          : p
      ),
    },
    session,
    impactedArtifactCount,
  };
}

export function deleteTeachingSession(
  state: ObeStudioState,
  actor: ObeActor,
  sessionId: string
): ObeStudioState {
  assertPermission(actor, "manage_schedule", "Xóa buổi học");
  return {
    ...state,
    teachingSessions: state.teachingSessions.filter((s) => s.id !== sessionId),
    auditLogs: appendAudit(state, actor, "delete_session", sessionId, "Xóa buổi học"),
  };
}

// ============================================================
// M07 – Teaching Artifacts, Revisions (Immutable Approved!) & Job Queue
// ============================================================

export function enqueueGenerationJob(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    idempotencyKey: string;
    courseVersionId: string;
    planId: string;
    sessionIds: string[];
    artifactKinds: ArtifactKind[];
    mode: "ai" | "manual";
    model?: string;
    inputSnapshot: Partial<GenerationInputSnapshot>;
  }
): { state: ObeStudioState; job: GenerationJob; deduplicated: boolean } {
  assertPermission(actor, "generate_artifacts", "Tạo tác vụ sinh học liệu");

  // Chống tạo trùng khi nhấn Generate nhiều lần (TC08)
  const existingActive = state.generationJobs.find(
    (j) =>
      j.idempotencyKey === input.idempotencyKey &&
      (j.status === "queued" || j.status === "running")
  );
  if (existingActive) {
    return { state, job: existingActive, deduplicated: true };
  }

  const now = Date.now();
  const totalSteps = Math.max(
    1,
    input.sessionIds.length * input.artifactKinds.length
  );
  const job: GenerationJob = {
    id: uid("job"),
    idempotencyKey: input.idempotencyKey,
    scopeId: `${input.courseVersionId}:${input.planId}`,
    courseVersionId: input.courseVersionId,
    planId: input.planId,
    sessionIds: input.sessionIds,
    artifactKinds: input.artifactKinds,
    status: "queued",
    progress: 0,
    completedSteps: 0,
    totalSteps,
    retryCount: 0,
    maxRetries: 2,
    inputSnapshot: input.inputSnapshot,
    providerMetadata: {
      mode: input.mode,
      model: input.model,
    },
    createdBy: actor.displayName,
    createdAt: now,
    updatedAt: now,
  };

  return {
    state: {
      ...state,
      generationJobs: [job, ...state.generationJobs].slice(0, 50),
    },
    job,
    deduplicated: false,
  };
}

export function updateGenerationJob(
  state: ObeStudioState,
  jobId: string,
  patch: Partial<
    Pick<
      GenerationJob,
      "status" | "progress" | "completedSteps" | "error" | "retryCount"
    >
  >
): ObeStudioState {
  return {
    ...state,
    generationJobs: state.generationJobs.map((j) =>
      j.id === jobId ? { ...j, ...patch, updatedAt: Date.now() } : j
    ),
  };
}

export function createArtifactWithInitialRevision(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    courseVersionId: string;
    planId: string;
    sessionId: string | null;
    kind: ArtifactKind;
    title: string;
    templateId: string | null;
    structuredContent: ArtifactStructuredContent;
    inputSnapshot: GenerationInputSnapshot;
    changeSummary: string;
  }
): { state: ObeStudioState; artifact: TeachingArtifact; revision: ArtifactRevision } {
  assertPermission(actor, "edit_artifacts", "Tạo hồ sơ giảng dạy");
  const now = Date.now();
  const artifactId = uid("art");
  const revisionId = uid("rev");

  const revision: ArtifactRevision = {
    id: revisionId,
    artifactId,
    version: 1,
    status: "draft", // Không bao giờ tự phê duyệt kết quả AI (M08)
    structuredContent: input.structuredContent,
    inputSnapshot: input.inputSnapshot,
    createdBy: actor.displayName,
    createdAt: now,
    changeSummary: input.changeSummary,
  };

  const artifact: TeachingArtifact = {
    id: artifactId,
    courseVersionId: input.courseVersionId,
    planId: input.planId,
    sessionId: input.sessionId,
    kind: input.kind,
    title: input.title,
    templateId: input.templateId,
    ownerId: actor.uid,
    publishedToStudents: false,
    currentRevisionId: revisionId,
    updatedAt: now,
  };

  return {
    state: {
      ...state,
      artifacts: [artifact, ...state.artifacts],
      revisions: [revision, ...state.revisions],
      auditLogs: appendAudit(
        state,
        actor,
        "create_artifact",
        artifact.id,
        `Tạo ${artifact.kind}: ${artifact.title} (v1 draft)`
      ),
    },
    artifact,
    revision,
  };
}

/**
 * Sửa nội dung hồ sơ (M07 & TC10):
 * - Nếu revision hiện tại đã `approved` hoặc `in_review`, KHÔNG ghi đè bản cũ mà tự động tạo revision mới ở trạng thái `draft`!
 * - Nếu đang là `draft` và `forceNewRevision = false`, cập nhật trực tiếp bản nháp hiện tại.
 */
export function saveArtifactEdit(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    artifactId: string;
    structuredContent: ArtifactStructuredContent;
    changeSummary: string;
    forceNewRevision?: boolean;
  }
): { state: ObeStudioState; revision: ArtifactRevision; forkedNewVersion: boolean } {
  assertPermission(actor, "edit_artifacts", "Chỉnh sửa hồ sơ giảng dạy");
  const artifact = state.artifacts.find((a) => a.id === input.artifactId);
  if (!artifact) throw new Error("Không tìm thấy hồ sơ giảng dạy.");
  const currentRev = state.revisions.find(
    (r) => r.id === artifact.currentRevisionId
  );
  if (!currentRev) throw new Error("Không tìm thấy phiên bản hồ sơ hiện tại.");

  const now = Date.now();
  const mustFork =
    currentRev.status === "approved" ||
    currentRev.status === "in_review" ||
    Boolean(input.forceNewRevision);

  if (mustFork) {
    const allArtifactRevs = state.revisions.filter(
      (r) => r.artifactId === artifact.id
    );
    const nextVersion =
      allArtifactRevs.reduce((max, r) => Math.max(max, r.version), 0) + 1;

    const newRev: ArtifactRevision = {
      id: uid("rev"),
      artifactId: artifact.id,
      version: nextVersion,
      status: "draft",
      structuredContent: input.structuredContent,
      inputSnapshot: currentRev.inputSnapshot,
      createdBy: actor.displayName,
      createdAt: now,
      changeSummary:
        input.changeSummary || `Chỉnh sửa tạo bản nháp mới v${nextVersion}`,
    };

    return {
      state: {
        ...state,
        revisions: [newRev, ...state.revisions],
        artifacts: state.artifacts.map((a) =>
          a.id === artifact.id
            ? {
                ...a,
                title: input.structuredContent.title || a.title,
                currentRevisionId: newRev.id,
                updatedAt: now,
              }
            : a
        ),
        auditLogs: appendAudit(
          state,
          actor,
          "fork_revision",
          newRev.id,
          `Tạo draft v${nextVersion} từ v${currentRev.version} (${currentRev.status})`
        ),
      },
      revision: newRev,
      forkedNewVersion: true,
    };
  }

  const updatedRev: ArtifactRevision = {
    ...currentRev,
    structuredContent: input.structuredContent,
    changeSummary: input.changeSummary || currentRev.changeSummary,
    createdAt: now,
  };

  return {
    state: {
      ...state,
      revisions: state.revisions.map((r) =>
        r.id === updatedRev.id ? updatedRev : r
      ),
      artifacts: state.artifacts.map((a) =>
        a.id === artifact.id
          ? {
              ...a,
              title: input.structuredContent.title || a.title,
              updatedAt: now,
            }
          : a
      ),
    },
    revision: updatedRev,
    forkedNewVersion: false,
  };
}

/**
 * Thay thế duy nhất 1 section chưa bị khóa, bảo toàn tuyệt đối các section còn lại & bản đã duyệt (TC07).
 */
export function replaceSingleSectionSafely(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    artifactId: string;
    sectionId: string;
    replacement: ArtifactSection;
  }
): { state: ObeStudioState; revision: ArtifactRevision } {
  const artifact = state.artifacts.find((a) => a.id === input.artifactId);
  if (!artifact) throw new Error("Không tìm thấy hồ sơ.");
  const currentRev = state.revisions.find(
    (r) => r.id === artifact.currentRevisionId
  );
  if (!currentRev) throw new Error("Không tìm thấy revision hiện tại.");

  const targetSec = currentRev.structuredContent.sections.find(
    (s) => s.id === input.sectionId
  );
  if (!targetSec) throw new Error("Không tìm thấy mục (section) cần sinh lại.");
  if (targetSec.locked) {
    throw new Error(
      `Mục "${targetSec.heading}" đang bị khóa. Hãy mở khóa trước khi sinh lại.`
    );
  }

  const nextSections = currentRev.structuredContent.sections.map((s) =>
    s.id === input.sectionId ? { ...input.replacement, id: s.id, locked: false } : s
  );

  const res = saveArtifactEdit(state, actor, {
    artifactId: input.artifactId,
    structuredContent: {
      ...currentRev.structuredContent,
      sections: nextSections,
    },
    changeSummary: `Sinh lại riêng mục "${targetSec.heading}"`,
    forceNewRevision: currentRev.status === "approved",
  });
  return { state: res.state, revision: res.revision };
}

// ============================================================
// M08 – Phê duyệt & Quy trình Review (draft -> in_review -> approved)
// ============================================================

export function reviewRevisionWorkflow(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    revisionId: string;
    action: ReviewAction;
    comment: string;
  }
): { state: ObeStudioState; record: ReviewRecord } {
  if (input.action === "submit_review") {
    assertPermission(actor, "submit_review", "Gửi phê duyệt hồ sơ");
  } else {
    assertPermission(actor, "approve_review", "Phê duyệt / Yêu cầu sửa hồ sơ");
  }

  const revision = state.revisions.find((r) => r.id === input.revisionId);
  if (!revision) throw new Error("Không tìm thấy phiên bản hồ sơ.");
  const artifact = state.artifacts.find((a) => a.id === revision.artifactId);
  if (!artifact) throw new Error("Không tìm thấy hồ sơ gốc.");
  const courseVersion = state.courseVersions.find(
    (c) => c.id === artifact.courseVersionId
  );
  if (!courseVersion) throw new Error("Không tìm thấy đề cương học phần.");

  // Khi phê duyệt bắt buộc chạy deterministic validation và chặn nếu có lỗi blocking
  if (input.action === "approve") {
    const session = artifact.sessionId
      ? state.teachingSessions.find((s) => s.id === artifact.sessionId)
      : undefined;
    const template = artifact.templateId
      ? state.templates.find((t) => t.id === artifact.templateId)
      : undefined;
    const issues = validateArtifactRevision({
      revision,
      courseVersion,
      clos: state.courseOutcomes,
      session,
      resources: state.resources,
      template,
    });
    const blockers = issues.filter((i) => i.blockingApproval);
    if (blockers.length > 0) {
      throw new Error(
        `Không thể phê duyệt vì còn ${blockers.length} lỗi nghiêm trọng: ${blockers
          .map((b) => b.message)
          .join(" | ")}`
      );
    }
  }

  const nextStatus =
    input.action === "submit_review"
      ? "in_review"
      : input.action === "approve"
        ? "approved"
        : "draft";

  const record: ReviewRecord = {
    id: uid("revrec"),
    targetType: "revision",
    targetId: revision.id,
    reviewerId: actor.uid,
    reviewerName: actor.displayName,
    action: input.action,
    comment: input.comment.trim(),
    createdAt: Date.now(),
  };

  return {
    state: {
      ...state,
      revisions: state.revisions.map((r) =>
        r.id === revision.id ? { ...r, status: nextStatus } : r
      ),
      reviewRecords: [record, ...state.reviewRecords],
      auditLogs: appendAudit(
        state,
        actor,
        `review_${input.action}`,
        revision.id,
        `${artifact.title} v${revision.version} -> ${nextStatus}`
      ),
    },
    record,
  };
}

export function reviewTeachingPlanWorkflow(
  state: ObeStudioState,
  actor: ObeActor,
  input: {
    planId: string;
    action: ReviewAction;
    comment: string;
  }
): { state: ObeStudioState; record: ReviewRecord } {
  if (input.action === "submit_review") {
    assertPermission(actor, "submit_review", "Gửi duyệt lịch trình");
  } else {
    assertPermission(actor, "approve_review", "Phê duyệt lịch trình");
  }

  const plan = state.teachingPlans.find((p) => p.id === input.planId);
  if (!plan) throw new Error("Không tìm thấy lịch trình.");
  const courseVersion = state.courseVersions.find(
    (c) => c.id === plan.courseVersionId
  );
  if (!courseVersion) throw new Error("Không tìm thấy đề cương học phần.");

  if (input.action === "approve") {
    const issues = validateTeachingPlan({
      plan,
      sessions: state.teachingSessions,
      courseVersion,
      clos: state.courseOutcomes,
    });
    const blockers = issues.filter((i) => i.blockingApproval);
    if (blockers.length > 0) {
      throw new Error(
        `Không thể phê duyệt lịch trình vì còn ${blockers.length} lỗi: ${blockers
          .map((b) => b.message)
          .join(" | ")}`
      );
    }
  }

  const nextStatus =
    input.action === "submit_review"
      ? "in_review"
      : input.action === "approve"
        ? "approved"
        : "draft";

  const record: ReviewRecord = {
    id: uid("revrec"),
    targetType: "plan",
    targetId: plan.id,
    reviewerId: actor.uid,
    reviewerName: actor.displayName,
    action: input.action,
    comment: input.comment.trim(),
    createdAt: Date.now(),
  };

  return {
    state: {
      ...state,
      teachingPlans: state.teachingPlans.map((p) =>
        p.id === plan.id ? { ...p, status: nextStatus, updatedAt: Date.now() } : p
      ),
      reviewRecords: [record, ...state.reviewRecords],
      auditLogs: appendAudit(
        state,
        actor,
        `plan_${input.action}`,
        plan.id,
        `Lịch trình v${plan.version} -> ${nextStatus}`
      ),
    },
    record,
  };
}

export function upsertAssessmentBankItem(
  state: ObeStudioState,
  actor: ObeActor,
  item: Omit<AssessmentItem, "id"> & { id?: string }
): ObeStudioState {
  assertPermission(actor, "edit_artifacts", "Lưu câu hỏi ngân hàng");
  const fullItem: AssessmentItem = {
    ...item,
    id: item.id || uid("qbank"),
  };
  const exists = state.assessmentBank.some((q) => q.id === fullItem.id);
  return {
    ...state,
    assessmentBank: exists
      ? state.assessmentBank.map((q) => (q.id === fullItem.id ? fullItem : q))
      : [fullItem, ...state.assessmentBank],
  };
}

// ============================================================
// Đồng bộ non-destructive từ Workspace 3 tầng hiện có sang OBE Studio
// ============================================================

export function importLegacyWorkspaceIntoObe(
  obeState: ObeStudioState,
  legacy: VutechWorkspaceData,
  actor: ObeActor
): { state: ObeStudioState; importedSummary: string } {
  assertPermission(actor, "manage_programs", "Đồng bộ dữ liệu 3 tầng sẵn có");
  let next = obeState;
  let importedPlos = 0;
  let importedCourses = 0;

  let targetProgramVersionId = next.programVersions[0]?.id || "";
  if (legacy.ploData && legacy.ploData.ploItems.length > 0) {
    const existingLegacyPv = next.programVersions.find(
      (v) => v.sourceFileName === (legacy.ploData?.fileName || "Workspace 3 tầng VUTECH")
    );
    if (existingLegacyPv) {
      targetProgramVersionId = existingLegacyPv.id;
    } else {
      const created = createProgramWithVersion(next, actor, {
        code: "VUTECH-CTDT",
        name: "Chương trình đào tạo đồng bộ từ Tài nguyên 3 Tầng",
        managingUnit: actor.orgUnit,
        version: "v1.0",
        effectiveYear: String(new Date().getFullYear()),
        mappingScale: "IRM",
        sourceFileName: legacy.ploData.fileName || "Workspace 3 tầng VUTECH",
        sourceRawText: legacy.ploData.rawText,
      });
      next = created.state;
      targetProgramVersionId = created.programVersion.id;
    }

    for (const p of legacy.ploData.ploItems) {
      const dupErr = validatePloCodeUnique(
        targetProgramVersionId,
        p.code,
        next.programOutcomes
      );
      if (!dupErr && p.description?.trim()) {
        const res = upsertProgramOutcome(next, actor, {
          programVersionId: targetProgramVersionId,
          code: p.code,
          description: p.description,
          category: "",
          sourceRef: {
            sourceId: "legacy_plo",
            fileName: legacy.ploData.fileName || "Tầng 1 PLO",
          },
          origin: "extracted",
        });
        next = res.state;
        importedPlos += 1;
      }
    }
  }

  if (legacy.courses.length > 0) {
    if (!targetProgramVersionId) {
      const created = createProgramWithVersion(next, actor, {
        code: "VUTECH-CTDT",
        name: "Chương trình đào tạo chung VUTECH",
        managingUnit: actor.orgUnit,
        version: "v1.0",
        effectiveYear: String(new Date().getFullYear()),
        mappingScale: "IRM",
      });
      next = created.state;
      targetProgramVersionId = created.programVersion.id;
    }

    for (const c of legacy.courses) {
      const alreadyExists = next.courseVersions.some(
        (cv) => cv.courseCode.toUpperCase() === c.code.toUpperCase()
      );
      if (alreadyExists) continue;

      const defaultPeriods: PeriodBreakdown = {
        theory: 0,
        practice: 0,
        discussion: 0,
        selfStudy: 0,
      };
      const createdCv = createCourseVersion(next, actor, {
        programVersionId: targetProgramVersionId,
        courseCode: c.code,
        courseName: c.name,
        faculty: c.faculty,
        version: "v1.0",
        credits: c.credits,
        periodBreakdown: defaultPeriods,
        prerequisites: [],
        objectives: [],
        chapters: c.chapters,
        assessmentWeights: [],
        sourceFileName: c.syllabusFileName,
        sourceRawText: c.syllabusText,
      });
      next = createdCv.state;
      importedCourses += 1;

      for (const clo of c.clos) {
        const dupErr = validateCloCodeUnique(
          createdCv.courseVersion.id,
          clo.code,
          next.courseOutcomes
        );
        if (!dupErr && clo.description?.trim()) {
          const addedClo = upsertCourseOutcome(next, actor, {
            courseVersionId: createdCv.courseVersion.id,
            code: clo.code,
            description: clo.description,
            bloomLevel: clo.bloomLevel || "",
            expectedEvidence: "",
            sourceRef: {
              sourceId: c.id,
              fileName: c.syllabusFileName || "Đề cương Tầng 2",
            },
            origin: "extracted",
            verified: false,
          });
          next = addedClo.state;
        }
      }
    }
  }

  return {
    state: next,
    importedSummary: `Đã đồng bộ ${importedPlos} PLO và ${importedCourses} học phần từ Tài nguyên 3 Tầng (không ảnh hưởng dữ liệu cũ).`,
  };
}
