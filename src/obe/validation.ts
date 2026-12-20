import type {
  ArtifactRevision,
  AssessmentWeight,
  CloCoverageMetrics,
  CourseOutcome,
  CourseVersion,
  LearningResource,
  OutcomeMapping,
  PeriodBreakdown,
  ProgramOutcome,
  TeachingArtifact,
  TeachingPlan,
  TeachingSession,
  TeachingTemplate,
  ValidationIssue,
} from "./types";

function makeIssue(
  partial: Omit<ValidationIssue, "id">
): ValidationIssue {
  return {
    id: `${partial.rule}_${partial.targetId}_${Math.random().toString(36).slice(2, 7)}`,
    ...partial,
  };
}

export function sumPeriods(p: PeriodBreakdown): number {
  return (
    (Number(p.theory) || 0) +
    (Number(p.practice) || 0) +
    (Number(p.discussion) || 0) +
    (Number(p.selfStudy) || 0)
  );
}

export function sumClassPeriods(p: PeriodBreakdown): number {
  return (
    (Number(p.theory) || 0) +
    (Number(p.practice) || 0) +
    (Number(p.discussion) || 0)
  );
}

/**
 * Kiểm tra trùng mã PLO trong cùng 1 phiên bản CTĐT (TC02).
 */
export function validatePloCodeUnique(
  programVersionId: string,
  code: string,
  existing: ProgramOutcome[],
  ignoreId?: string
): string | null {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return "Mã PLO không được để trống.";
  const dup = existing.find(
    (p) =>
      p.programVersionId === programVersionId &&
      p.id !== ignoreId &&
      p.code.trim().toUpperCase() === normalized
  );
  if (dup) {
    return `Mã PLO "${normalized}" đã tồn tại trong phiên bản CTĐT này.`;
  }
  return null;
}

/**
 * Kiểm tra trùng mã CLO trong cùng 1 phiên bản học phần (TC02).
 */
export function validateCloCodeUnique(
  courseVersionId: string,
  code: string,
  existing: CourseOutcome[],
  ignoreId?: string
): string | null {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return "Mã CLO không được để trống.";
  const dup = existing.find(
    (c) =>
      c.courseVersionId === courseVersionId &&
      c.id !== ignoreId &&
      c.code.trim().toUpperCase() === normalized
  );
  if (dup) {
    return `Mã CLO "${normalized}" đã tồn tại trong phiên bản học phần này.`;
  }
  return null;
}

/**
 * Chặn ánh xạ CLO với PLO thuộc phiên bản CTĐT khác phiên bản mà học phần liên kết (TC03).
 */
export function validateOutcomeMappingIntegrity({
  courseVersion,
  clo,
  plo,
}: {
  courseVersion: CourseVersion;
  clo: CourseOutcome | undefined;
  plo: ProgramOutcome | undefined;
}): string | null {
  if (!clo) return "CLO không tồn tại.";
  if (!plo) return "PLO không tồn tại.";
  if (clo.courseVersionId !== courseVersion.id) {
    return `CLO "${clo.code}" không thuộc phiên bản học phần "${courseVersion.courseCode} (${courseVersion.version})".`;
  }
  if (plo.programVersionId !== courseVersion.programVersionId) {
    return `Không thể ánh xạ xuyên phiên bản: PLO "${plo.code}" không thuộc phiên bản CTĐT mà học phần "${courseVersion.courseCode}" liên kết.`;
  }
  return null;
}

/**
 * Kiểm tra tổng trọng số đánh giá = 100% khi có cấu hình trọng số (M02).
 */
export function validateAssessmentWeights(
  courseVersionId: string,
  weights: AssessmentWeight[]
): ValidationIssue[] {
  if (!weights || weights.length === 0) return [];
  const total = weights.reduce((acc, w) => acc + (Number(w.percent) || 0), 0);
  if (Math.abs(total - 100) > 0.01) {
    return [
      makeIssue({
        targetType: "course",
        targetId: courseVersionId,
        rule: "ASSESSMENT_WEIGHT_TOTAL",
        severity: "warning",
        blockingApproval: false,
        location: "Đề cương / Bảng trọng số đánh giá",
        message: `Tổng trọng số đánh giá hiện là ${total}% (phải đúng 100%).`,
        suggestion: "Điều chỉnh tỷ trọng các thành phần đánh giá sao cho tổng bằng 100%.",
      }),
    ];
  }
  return [];
}

/**
 * Kiểm tra lịch trình giảng dạy (M06 & TC04):
 * - Tổng tiết từng loại so với đề cương (không tự ý sửa đề cương!).
 * - Trùng ngày/thứ tự buổi.
 * - CLO không tồn tại ở đề cương (lỗi chặn duyệt).
 * - CLO chưa có buổi dạy (cảnh báo).
 */
export function validateTeachingPlan({
  plan,
  sessions,
  courseVersion,
  clos,
}: {
  plan: TeachingPlan;
  sessions: TeachingSession[];
  courseVersion: CourseVersion;
  clos: CourseOutcome[];
}): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const courseCloIds = new Set(
    clos.filter((c) => c.courseVersionId === courseVersion.id).map((c) => c.id)
  );
  const planSessions = sessions.filter((s) => s.planId === plan.id);

  const scheduled: PeriodBreakdown = {
    theory: 0,
    practice: 0,
    discussion: 0,
    selfStudy: 0,
  };

  const taughtCloSet = new Set<string>();
  const dateSlotMap = new Map<string, number>();

  for (const s of planSessions) {
    scheduled.theory += Number(s.periodBreakdown.theory) || 0;
    scheduled.practice += Number(s.periodBreakdown.practice) || 0;
    scheduled.discussion += Number(s.periodBreakdown.discussion) || 0;
    scheduled.selfStudy += Number(s.periodBreakdown.selfStudy) || 0;

    if (s.date && plan.holidays.includes(s.date)) {
      issues.push(
        makeIssue({
          targetType: "plan",
          targetId: plan.id,
          rule: "SESSION_ON_HOLIDAY",
          severity: "warning",
          blockingApproval: false,
          location: `Tuần ${s.week} - Buổi ${s.order}`,
          message: `Buổi "${s.title}" rơi vào ngày nghỉ lễ (${s.date}).`,
          suggestion: "Chuyển buổi học sang ngày làm việc khác hoặc cập nhật danh sách ngày nghỉ.",
        })
      );
    }

    if (s.date) {
      const count = (dateSlotMap.get(s.date) || 0) + 1;
      dateSlotMap.set(s.date, count);
      if (count === 2) {
        issues.push(
          makeIssue({
            targetType: "plan",
            targetId: plan.id,
            rule: "DUPLICATE_SESSION_DATE",
            severity: "warning",
            blockingApproval: false,
            location: `Ngày ${s.date}`,
            message: `Có nhiều buổi học trùng ngày ${s.date}.`,
            suggestion: "Kiểm tra lại lịch học xem có bị xếp trùng buổi không.",
          })
        );
      }
    }

    for (const cid of s.cloIds) {
      if (!courseCloIds.has(cid)) {
        issues.push(
          makeIssue({
            targetType: "plan",
            targetId: plan.id,
            rule: "INVALID_CLO_REF",
            severity: "error",
            blockingApproval: true,
            location: `Tuần ${s.week} - Buổi ${s.order}`,
            message: `Buổi "${s.title}" tham chiếu CLO (${cid}) không tồn tại trong đề cương học phần.`,
            suggestion: "Xóa CLO không hợp lệ và chỉ chọn CLO thuộc phiên bản đề cương hiện tại.",
          })
        );
      } else {
        taughtCloSet.add(cid);
      }
    }
  }

  const target = courseVersion.periodBreakdown;
  const periodKinds: Array<{ key: keyof PeriodBreakdown; label: string }> = [
    { key: "theory", label: "Lý thuyết" },
    { key: "practice", label: "Thực hành" },
    { key: "discussion", label: "Thảo luận" },
    { key: "selfStudy", label: "Tự học" },
  ];

  const hasExceptionNote = Boolean(plan.periodDeviationNote?.trim());
  for (const { key, label } of periodKinds) {
    const expected = Number(target[key]) || 0;
    const actual = Number(scheduled[key]) || 0;
    if (expected > 0 && actual !== expected) {
      issues.push(
        makeIssue({
          targetType: "plan",
          targetId: plan.id,
          rule: "PERIOD_MISMATCH",
          severity: hasExceptionNote ? "warning" : "error",
          blockingApproval: !hasExceptionNote,
          location: `Tổng số tiết ${label}`,
          message: `Tổng tiết ${label} trên lịch là ${actual}, lệch so với đề cương chính thức (${expected} tiết).`,
          suggestion:
            "Điều chỉnh số tiết các buổi cho khớp đề cương (hệ thống không tự đổi đề cương) hoặc ghi nhận lý do ngoại lệ.",
        })
      );
    }
  }

  for (const clo of clos.filter((c) => c.courseVersionId === courseVersion.id)) {
    if (!taughtCloSet.has(clo.id)) {
      issues.push(
        makeIssue({
          targetType: "plan",
          targetId: plan.id,
          rule: "UNCOVERED_CLO_TEACHING",
          severity: "warning",
          blockingApproval: false,
          location: `Độ bao phủ CLO (${clo.code})`,
          message: `${clo.code} chưa được gán cho bất kỳ buổi giảng nào trong lịch trình.`,
          suggestion: `Gán ${clo.code} vào ít nhất một buổi học phù hợp.`,
        })
      );
    }
  }

  return issues;
}

const PLACEHOLDER_REGEX = /\{\{[^}]+\}\}/g;

/**
 * Bộ kiểm tra chất lượng xác định bằng code cho Revision bài giảng (M08).
 */
export function validateArtifactRevision({
  revision,
  courseVersion,
  clos,
  session,
  resources,
  template,
}: {
  revision: ArtifactRevision;
  courseVersion: CourseVersion;
  clos: CourseOutcome[];
  session?: TeachingSession;
  resources: LearningResource[];
  template?: TeachingTemplate;
}): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const content = revision.structuredContent;
  const courseClos = clos.filter((c) => c.courseVersionId === courseVersion.id);
  const validCloIds = new Set(courseClos.map((c) => c.id));

  // 1. Kiểm tra CLO tồn tại trong đề cương (lỗi chặn duyệt)
  const referencedClos = new Set<string>([
    ...content.cloIds,
    ...content.objectives.map((o) => o.cloId),
    ...content.sections.flatMap((s) => s.cloIds),
    ...content.assessments.map((a) => a.cloId),
  ]);

  for (const cid of referencedClos) {
    if (cid && !validCloIds.has(cid)) {
      issues.push(
        makeIssue({
          targetType: "revision",
          targetId: revision.id,
          rule: "INVALID_CLO_REF",
          severity: "error",
          blockingApproval: true,
          location: `Hồ sơ "${content.title}"`,
          message: `CLO (${cid}) trong hồ sơ không tồn tại ở phiên bản đề cương ${courseVersion.courseCode} (${courseVersion.version}).`,
          suggestion: "Thay thế bằng mã CLO hợp lệ thuộc đề cương hiện tại.",
        })
      );
    }
  }

  // 2. Kiểm tra tổng thời lượng hoạt động so với thời lượng buổi học
  if (content.artifactType === "lesson_plan" && content.sections.length > 0) {
    const sumActivityMinutes = content.sections.reduce(
      (acc, sec) => acc + (Number(sec.minutes) || 0),
      0
    );
    const expectedMinutes = session?.durationMinutes || content.durationMinutes || 0;
    if (expectedMinutes > 0 && sumActivityMinutes > 0 && sumActivityMinutes !== expectedMinutes) {
      issues.push(
        makeIssue({
          targetType: "revision",
          targetId: revision.id,
          rule: "ACTIVITY_DURATION_MISMATCH",
          severity: "warning",
          blockingApproval: false,
          location: "Tiến trình hoạt động dạy học",
          message: `Tổng thời lượng các hoạt động là ${sumActivityMinutes} phút, chưa khớp thời lượng buổi học (${expectedMinutes} phút).`,
          suggestion: "Điều chỉnh phút của các hoạt động cho khớp tổng thời lượng buổi học.",
        })
      );
    }
  }

  // 3. Kiểm tra nguồn trích dẫn
  const hasAnySource =
    content.sourceRefs.length > 0 ||
    content.sections.some((s) => s.sourceRefs.length > 0);
  if (!hasAnySource && !content.lecturerAuthoredNote?.trim()) {
    issues.push(
      makeIssue({
        targetType: "revision",
        targetId: revision.id,
        rule: "MISSING_SOURCE_CITATIONS",
        severity: "warning",
        blockingApproval: false,
        location: "Trích dẫn nguồn học liệu",
        message: "Hồ sơ chưa có trích dẫn nguồn học liệu (source ID + trang/mục).",
        suggestion:
          "Bổ sung trích dẫn từ Kho học liệu hoặc ghi chú xác nhận nội dung do giảng viên tự biên soạn.",
      })
    );
  }

  // 4. Kiểm tra tài liệu hoặc CLO đã đổi phiên bản / bị xóa sau khi sinh
  for (const snapRes of revision.inputSnapshot.resourceVersions || []) {
    const currentRes = resources.find((r) => r.id === snapRes.resourceId);
    if (!currentRes || currentRes.deletedAt) {
      issues.push(
        makeIssue({
          targetType: "revision",
          targetId: revision.id,
          rule: "DELETED_SOURCE_RESOURCE",
          severity: "warning",
          blockingApproval: false,
          location: `Nguồn "${snapRes.title}"`,
          message: `Tài liệu nguồn "${snapRes.title}" đã bị xóa hoặc không còn truy cập được.`,
          suggestion: "Rà soát lại các trích dẫn liên quan hoặc thay thế tài liệu nguồn mới.",
        })
      );
    } else if (currentRes.version !== snapRes.version) {
      issues.push(
        makeIssue({
          targetType: "revision",
          targetId: revision.id,
          rule: "STALE_RESOURCE_VERSION",
          severity: "warning",
          blockingApproval: false,
          location: `Nguồn "${currentRes.title}"`,
          message: `Tài liệu nguồn đã nâng lên v${currentRes.version} (hồ sơ được sinh từ v${snapRes.version}).`,
          suggestion: "Rà soát nội dung hồ sơ để đảm bảo đồng bộ với phiên bản tài liệu mới.",
        })
      );
    }
  }

  for (const snapClo of revision.inputSnapshot.cloVersions || []) {
    const currentClo = courseClos.find((c) => c.id === snapClo.cloId);
    if (currentClo && currentClo.version !== snapClo.version) {
      issues.push(
        makeIssue({
          targetType: "revision",
          targetId: revision.id,
          rule: "STALE_CLO_VERSION",
          severity: "warning",
          blockingApproval: false,
          location: `Chuẩn đầu ra ${currentClo.code}`,
          message: `${currentClo.code} trong đề cương đã được cập nhật (v${currentClo.version} so với bản sinh v${snapClo.version}).`,
          suggestion: "Kiểm tra lại mục tiêu và hoạt động của hồ sơ cho khớp nội dung CLO mới.",
        })
      );
    }
  }

  if (template && revision.inputSnapshot.templateVersion && template.version !== revision.inputSnapshot.templateVersion) {
    issues.push(
      makeIssue({
        targetType: "revision",
        targetId: revision.id,
        rule: "STALE_TEMPLATE_VERSION",
        severity: "info",
        blockingApproval: false,
        location: `Biểu mẫu "${template.name}"`,
        message: `Biểu mẫu đã có phiên bản mới (v${template.version}). Hồ sơ đã tạo vẫn giữ nguyên cấu trúc cũ (v${revision.inputSnapshot.templateVersion}).`,
        suggestion: "Có thể giữ nguyên hoặc áp dụng mẫu mới nếu cần.",
      })
    );
  }

  // 5. Kiểm tra câu hỏi lượng giá thiếu đáp án / rubric / điểm
  content.assessments.forEach((item, idx) => {
    if (item.type === "mcq") {
      const missingKey =
        item.correctIndex === undefined ||
        !Array.isArray(item.options) ||
        item.options.length < 2 ||
        item.correctIndex < 0 ||
        item.correctIndex >= item.options.length;
      if (missingKey) {
        issues.push(
          makeIssue({
            targetType: "revision",
            targetId: revision.id,
            rule: "ASSESSMENT_MISSING_ANSWER",
            severity: "error",
            blockingApproval: true,
            location: `Câu hỏi trắc nghiệm #${idx + 1}`,
            message: `Câu trắc nghiệm "${item.prompt.slice(0, 60)}" thiếu phương án hoặc đáp án đúng hợp lệ.`,
            suggestion: "Bổ sung đủ phương án và chọn đáp án đúng.",
          })
        );
      }
    } else if (!item.answer?.trim() && !item.rubric?.trim()) {
      issues.push(
        makeIssue({
          targetType: "revision",
          targetId: revision.id,
          rule: "ASSESSMENT_MISSING_RUBRIC",
          severity: "warning",
          blockingApproval: false,
          location: `Câu hỏi ${item.type.toUpperCase()} #${idx + 1}`,
          message: `Câu hỏi "${item.prompt.slice(0, 60)}" chưa có đáp án gợi ý hoặc rubric chấm điểm.`,
          suggestion: "Bổ sung hướng dẫn chấm / rubric dành cho giảng viên.",
        })
      );
    }

    if (typeof item.points !== "number" || item.points <= 0) {
      issues.push(
        makeIssue({
          targetType: "revision",
          targetId: revision.id,
          rule: "ASSESSMENT_INVALID_POINTS",
          severity: "error",
          blockingApproval: true,
          location: `Câu hỏi #${idx + 1}`,
          message: `Điểm câu hỏi phải lớn hơn 0 (hiện tại: ${item.points}).`,
          suggestion: "Nhập số điểm dương hợp lệ.",
        })
      );
    }
  });

  // 6. Kiểm tra placeholder chưa thay hoặc nội dung rỗng (chặn xuất bản chính thức)
  const combinedText = [
    content.title,
    ...content.objectives.map((o) => o.text),
    ...content.sections.map((s) => `${s.heading} ${s.content}`),
    ...(content.slides || []).map((sl) => `${sl.title} ${sl.bullets.join(" ")}`),
  ].join("\n");

  const unfilledPlaceholders = Array.from(
    new Set(combinedText.match(PLACEHOLDER_REGEX) || [])
  );
  if (unfilledPlaceholders.length > 0) {
    issues.push(
      makeIssue({
        targetType: "revision",
        targetId: revision.id,
        rule: "UNFILLED_PLACEHOLDER",
        severity: "error",
        blockingApproval: true,
        location: "Nội dung hồ sơ",
        message: `Còn placeholder chưa được điền: ${unfilledPlaceholders.join(", ")}.`,
        suggestion: "Thay thế toàn bộ placeholder bằng nội dung cụ thể trước khi phê duyệt/xuất bản chính thức.",
      })
    );
  }

  const hasContent =
    content.sections.some((s) => s.content.trim().length > 0) ||
    (content.slides && content.slides.length > 0) ||
    content.assessments.length > 0;
  if (!hasContent) {
    issues.push(
      makeIssue({
        targetType: "revision",
        targetId: revision.id,
        rule: "EMPTY_CONTENT",
        severity: "error",
        blockingApproval: true,
        location: "Nội dung hồ sơ",
        message: "Hồ sơ đang rỗng, chưa có mục nội dung, slide hoặc câu hỏi nào.",
        suggestion: "Bổ sung nội dung thủ công hoặc chạy AI sinh nội dung.",
      })
    );
  }

  if (content.missingInputs.length > 0) {
    issues.push(
      makeIssue({
        targetType: "revision",
        targetId: revision.id,
        rule: "MISSING_INPUTS",
        severity: "warning",
        blockingApproval: false,
        location: "Đầu vào hồ sơ",
        message: `Thiếu thông tin đầu vào: ${content.missingInputs.join("; ")}.`,
        suggestion: "Bổ sung thông tin còn thiếu trước khi hoàn thiện hồ sơ.",
      })
    );
  }

  return issues;
}

/**
 * Tính tỷ lệ bao phủ CLO theo đúng công thức M08 (TC09):
 * - Tách riêng bao phủ dạy học và bao phủ đánh giá.
 * - Khi 0 CLO => trả null (UI hiển thị "N/A").
 * - Phân biệt rõ đây là ĐỘ BAO PHỦ THIẾT KẾ, không phải tỷ lệ sinh viên đạt CLO.
 */
export function computeCloCoverage({
  courseVersionId,
  clos,
  mappings,
  sessions,
  artifacts,
  revisions,
  assessmentBank,
}: {
  courseVersionId: string;
  clos: CourseOutcome[];
  mappings: OutcomeMapping[];
  sessions: TeachingSession[];
  artifacts: TeachingArtifact[];
  revisions: ArtifactRevision[];
  assessmentBank: { courseVersionId: string; cloId: string }[];
}): CloCoverageMetrics {
  const courseClos = clos.filter((c) => c.courseVersionId === courseVersionId);
  const validCloIds = new Set(courseClos.map((c) => c.id));
  const totalClos = courseClos.length;

  const mappedCloIds = new Set(
    mappings
      .filter((m) => m.courseVersionId === courseVersionId && Boolean(m.level.trim()))
      .map((m) => m.cloId)
  );

  const taughtSet = new Set<string>();
  for (const s of sessions) {
    for (const cid of s.cloIds) {
      if (validCloIds.has(cid)) taughtSet.add(cid);
    }
  }

  const assessedSet = new Set<string>();
  const courseArtifacts = artifacts.filter((a) => a.courseVersionId === courseVersionId);
  for (const art of courseArtifacts) {
    const rev = revisions.find((r) => r.id === art.currentRevisionId);
    if (!rev) continue;
    for (const cid of rev.structuredContent.cloIds) {
      if (validCloIds.has(cid)) taughtSet.add(cid);
    }
    for (const item of rev.structuredContent.assessments) {
      if (validCloIds.has(item.cloId)) assessedSet.add(item.cloId);
    }
  }
  for (const bankItem of assessmentBank) {
    if (bankItem.courseVersionId === courseVersionId && validCloIds.has(bankItem.cloId)) {
      assessedSet.add(bankItem.cloId);
    }
  }

  const taughtCloIds = courseClos.filter((c) => taughtSet.has(c.id)).map((c) => c.id);
  const assessedCloIds = courseClos.filter((c) => assessedSet.has(c.id)).map((c) => c.id);
  const untaughtCloIds = courseClos.filter((c) => !taughtSet.has(c.id)).map((c) => c.id);
  const unassessedCloIds = courseClos.filter((c) => !assessedSet.has(c.id)).map((c) => c.id);
  const unmappedPloCloIds = courseClos
    .filter((c) => !mappedCloIds.has(c.id))
    .map((c) => c.id);

  const teachingCoveragePct =
    totalClos === 0 ? null : Math.round((taughtCloIds.length / totalClos) * 100);
  const assessmentCoveragePct =
    totalClos === 0 ? null : Math.round((assessedCloIds.length / totalClos) * 100);

  return {
    totalClos,
    taughtCloIds,
    assessedCloIds,
    untaughtCloIds,
    unassessedCloIds,
    unmappedPloCloIds,
    teachingCoveragePct,
    assessmentCoveragePct,
    note: "Đây là tỷ lệ bao phủ THIẾT KẾ chương trình/bài giảng, không phải tỷ lệ sinh viên đạt chuẩn đầu ra thực tế.",
  };
}

export function extractTemplatePlaceholders(content: string): string[] {
  const matches = content.match(PLACEHOLDER_REGEX) || [];
  return Array.from(new Set(matches));
}

export function previewTemplateWithSample(
  content: string,
  values: Record<string, string>
): { rendered: string; unfilled: string[] } {
  let rendered = content;
  for (const [key, val] of Object.entries(values)) {
    const token = key.startsWith("{{") ? key : `{{${key}}}`;
    rendered = rendered.split(token).join(val);
  }
  const unfilled = extractTemplatePlaceholders(rendered);
  return { rendered, unfilled };
}
