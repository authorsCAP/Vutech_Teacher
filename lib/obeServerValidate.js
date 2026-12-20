/**
 * Server-side OBE validation & RBAC authorization endpoint logic.
 * Shared by Vercel Serverless Function (`api/obe/validate.js`) and Express dev server (`server.ts`).
 * Pure Node ESM with 0 external dependencies to stay ultra-light on Vercel Free.
 */

const ALLOWED_REVIEW_ROLES = new Set(["admin", "lecturer", "reviewer"]);
const PLACEHOLDER_REGEX = /\{\{[^}]+\}\}/g;

export function runServerObeValidation(payload) {
  const actor = payload?.actor || {};
  const action = String(payload?.action || "validate_revision");
  const role = String(actor.role || "student");

  if (action === "approve_review" && !ALLOWED_REVIEW_ROLES.has(role)) {
    return {
      status: 403,
      body: {
        ok: false,
        error: `Truy cập bị từ chối (403): Vai trò "${role}" không có quyền phê duyệt hồ sơ OBE.`,
      },
    };
  }

  if (action === "access_resource") {
    const resource = payload?.resource;
    if (!resource || resource.deletedAt) {
      return {
        status: 404,
        body: { ok: false, error: "Học liệu không tồn tại hoặc đã bị xóa." },
      };
    }
    const allowed =
      role === "admin" ||
      role === "reviewer" ||
      (role === "lecturer" &&
        (resource.isDemoData ||
          resource.ownerId === actor.uid ||
          resource.ownerId === "shared"));
    if (!allowed) {
      return {
        status: 403,
        body: {
          ok: false,
          error:
            "Truy cập bị từ chối (403): Bạn không có quyền truy cập học liệu này.",
        },
      };
    }
    return { status: 200, body: { ok: true, authorized: true } };
  }

  if (action === "validate_mapping") {
    const { courseVersion, clo, plo } = payload || {};
    if (!courseVersion || !clo || !plo) {
      return {
        status: 400,
        body: { ok: false, error: "Thiếu dữ liệu courseVersion, clo hoặc plo." },
      };
    }
    if (clo.courseVersionId !== courseVersion.id) {
      return {
        status: 422,
        body: {
          ok: false,
          error: `CLO "${clo.code}" không thuộc phiên bản học phần này.`,
        },
      };
    }
    if (plo.programVersionId !== courseVersion.programVersionId) {
      return {
        status: 422,
        body: {
          ok: false,
          error: `Chặn liên kết xuyên phiên bản: PLO "${plo.code}" không thuộc phiên bản CTĐT của học phần.`,
        },
      };
    }
    return { status: 200, body: { ok: true } };
  }

  const issues = [];
  const courseVersion = payload?.courseVersion;
  const clos = Array.isArray(payload?.clos) ? payload.clos : [];
  const validCloIds = new Set(
    clos
      .filter((c) => !courseVersion || c.courseVersionId === courseVersion.id)
      .map((c) => c.id)
  );

  if (action === "validate_plan") {
    const plan = payload?.plan;
    const sessions = Array.isArray(payload?.sessions) ? payload.sessions : [];
    if (!plan || !courseVersion) {
      return {
        status: 400,
        body: { ok: false, error: "Thiếu dữ liệu lịch trình hoặc đề cương." },
      };
    }

    const scheduled = { theory: 0, practice: 0, discussion: 0, selfStudy: 0 };
    for (const s of sessions) {
      scheduled.theory += Number(s.periodBreakdown?.theory) || 0;
      scheduled.practice += Number(s.periodBreakdown?.practice) || 0;
      scheduled.discussion += Number(s.periodBreakdown?.discussion) || 0;
      scheduled.selfStudy += Number(s.periodBreakdown?.selfStudy) || 0;
      for (const cid of Array.isArray(s.cloIds) ? s.cloIds : []) {
        if (!validCloIds.has(cid)) {
          issues.push({
            rule: "INVALID_CLO_REF",
            severity: "error",
            blockingApproval: true,
            location: `Tuần ${s.week} - Buổi ${s.order}`,
            message: `CLO (${cid}) không tồn tại trong đề cương học phần.`,
          });
        }
      }
    }

    const target = courseVersion.periodBreakdown || {};
    const hasException = Boolean(String(plan.periodDeviationNote || "").trim());
    for (const key of ["theory", "practice", "discussion", "selfStudy"]) {
      const exp = Number(target[key]) || 0;
      const act = Number(scheduled[key]) || 0;
      if (exp > 0 && act !== exp) {
        issues.push({
          rule: "PERIOD_MISMATCH",
          severity: hasException ? "warning" : "error",
          blockingApproval: !hasException,
          location: key,
          message: `Tổng tiết ${key} trên lịch (${act}) lệch đề cương (${exp}).`,
        });
      }
    }

    const blockingCount = issues.filter((i) => i.blockingApproval).length;
    return {
      status: 200,
      body: { ok: blockingCount === 0, blockingCount, issues },
    };
  }

  // Default: validate_revision
  const revision = payload?.revision;
  if (!revision?.structuredContent) {
    return {
      status: 400,
      body: { ok: false, error: "Thiếu dữ liệu revision để kiểm định." },
    };
  }
  const content = revision.structuredContent;
  const cloRefs = new Set([
    ...(Array.isArray(content.cloIds) ? content.cloIds : []),
    ...(Array.isArray(content.objectives) ? content.objectives.map((o) => o.cloId) : []),
    ...(Array.isArray(content.sections) ? content.sections.flatMap((s) => s.cloIds || []) : []),
    ...(Array.isArray(content.assessments) ? content.assessments.map((a) => a.cloId) : []),
  ]);

  for (const cid of cloRefs) {
    if (cid && !validCloIds.has(cid)) {
      issues.push({
        rule: "INVALID_CLO_REF",
        severity: "error",
        blockingApproval: true,
        location: content.title || "Hồ sơ",
        message: `CLO (${cid}) không thuộc phiên bản học phần.`,
      });
    }
  }

  const allText = [
    content.title || "",
    ...(Array.isArray(content.sections) ? content.sections.map((s) => `${s.heading} ${s.content}`) : []),
  ].join("\n");
  const placeholders = Array.from(new Set(allText.match(PLACEHOLDER_REGEX) || []));
  if (placeholders.length > 0) {
    issues.push({
      rule: "UNFILLED_PLACEHOLDER",
      severity: "error",
      blockingApproval: true,
      location: "Nội dung hồ sơ",
      message: `Còn placeholder chưa điền: ${placeholders.join(", ")}`,
    });
  }

  const blockingCount = issues.filter((i) => i.blockingApproval).length;
  return {
    status: 200,
    body: {
      ok: blockingCount === 0,
      blockingCount,
      issues,
      validatedAt: new Date().toISOString(),
    },
  };
}
