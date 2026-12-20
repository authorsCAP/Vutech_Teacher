import type { LecturerRole } from "../types/vutech";
import type {
  ArtifactRevision,
  LearningResource,
  ObeActor,
  TeachingArtifact,
} from "./types";

export type ObePermissionAction =
  | "manage_programs"
  | "manage_templates"
  | "manage_courses"
  | "manage_resources"
  | "manage_schedule"
  | "generate_artifacts"
  | "edit_artifacts"
  | "submit_review"
  | "approve_review"
  | "export_teacher_bundle"
  | "export_student_bundle"
  | "view_audit";

const ROLE_PERMISSIONS: Record<LecturerRole, Set<ObePermissionAction>> = {
  admin: new Set<ObePermissionAction>([
    "manage_programs",
    "manage_templates",
    "manage_courses",
    "manage_resources",
    "manage_schedule",
    "generate_artifacts",
    "edit_artifacts",
    "submit_review",
    "approve_review",
    "export_teacher_bundle",
    "export_student_bundle",
    "view_audit",
  ]),
  lecturer: new Set<ObePermissionAction>([
    "manage_programs",
    "manage_templates",
    "manage_courses",
    "manage_resources",
    "manage_schedule",
    "generate_artifacts",
    "edit_artifacts",
    "submit_review",
    "approve_review",
    "export_teacher_bundle",
    "export_student_bundle",
    "view_audit",
  ]),
  reviewer: new Set<ObePermissionAction>([
    "approve_review",
    "export_teacher_bundle",
    "export_student_bundle",
    "view_audit",
  ]),
  student: new Set<ObePermissionAction>(["export_student_bundle"]),
};

export const ROLE_LABELS: Record<LecturerRole, string> = {
  admin: "Quản trị đào tạo (Admin)",
  lecturer: "Giảng viên",
  reviewer: "Người duyệt (Khoa/Bộ môn)",
  student: "Sinh viên (Chỉ xem bản phát hành)",
};

export function canPerform(
  actor: ObeActor,
  action: ObePermissionAction
): boolean {
  return ROLE_PERMISSIONS[actor.role]?.has(action) ?? false;
}

export function assertPermission(
  actor: ObeActor,
  action: ObePermissionAction,
  actionLabel?: string
): void {
  if (!canPerform(actor, action)) {
    throw new Error(
      `Không có quyền thực hiện thao tác${actionLabel ? ` "${actionLabel}"` : ""} với vai trò ${ROLE_LABELS[actor.role]}.`
    );
  }
}

/**
 * Chặn truy cập chéo học liệu giữa người dùng/vai trò (TC11).
 * Admin và Reviewer được xem để thẩm định; Giảng viên chỉ truy cập học liệu do mình tạo hoặc dữ liệu demo công khai;
 * Sinh viên không được truy cập học liệu nội bộ giảng viên.
 */
export function canAccessLearningResource(
  actor: ObeActor,
  resource: LearningResource
): boolean {
  if (resource.deletedAt) return false;
  if (actor.role === "admin" || actor.role === "reviewer") return true;
  if (actor.role === "student") return false;
  if (resource.isDemoData) return true;
  return resource.ownerId === actor.uid || resource.ownerId === "shared";
}

export function assertLearningResourceAccess(
  actor: ObeActor,
  resource: LearningResource | undefined
): LearningResource {
  if (!resource || resource.deletedAt) {
    throw new Error("Học liệu không tồn tại hoặc đã bị xóa.");
  }
  if (!canAccessLearningResource(actor, resource)) {
    throw new Error(
      "Truy cập bị từ chối (403): Bạn không có quyền xem hoặc tải học liệu này."
    );
  }
  return resource;
}

export function canAccessArtifact(
  actor: ObeActor,
  artifact: TeachingArtifact,
  revision: ArtifactRevision | undefined
): boolean {
  if (!revision) return false;
  if (actor.role === "admin" || actor.role === "reviewer") return true;
  if (actor.role === "student") {
    return artifact.publishedToStudents && revision.status === "approved";
  }
  return artifact.ownerId === actor.uid || artifact.ownerId === "shared" || Boolean(revision.structuredContent.isDemoData);
}

/**
 * Tách nội dung bản Sinh viên — tuyệt đối không lộ đáp án, hướng dẫn chấm, ghi chú riêng giảng viên (TC13).
 */
export function filterRevisionForAudience(
  revision: ArtifactRevision,
  audience: "teacher" | "student"
): ArtifactRevision {
  if (audience === "teacher") {
    return revision;
  }

  const content = revision.structuredContent;
  return {
    ...revision,
    structuredContent: {
      ...content,
      sections: content.sections
        .filter((s) => s.studentVisible)
        .map((s) => ({
          ...s,
          teacherAction: undefined,
        })),
      slides: content.slides?.map((sl) => ({
        ...sl,
        speakerNotes: "",
      })),
      assessments: content.assessments
        .filter((a) => a.studentVisible)
        .map((a) => ({
          ...a,
          correctIndex: undefined,
          answer: "",
          explanation: "",
          rubric: "",
        })),
    },
  };
}

const ALLOWED_UPLOAD_EXTENSIONS = [
  ".pdf",
  ".docx",
  ".pptx",
  ".xlsx",
  ".txt",
  ".md",
  ".csv",
];

const BLOCKED_MACRO_EXTENSIONS = [
  ".docm",
  ".xlsm",
  ".pptm",
  ".exe",
  ".bat",
  ".cmd",
  ".ps1",
  ".sh",
  ".js",
  ".mjs",
  ".html",
  ".htm",
  ".svg",
];

export const MAX_UPLOAD_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

export function validateUploadedFileSecurity(file: {
  name: string;
  size: number;
  type?: string;
}): void {
  const lower = file.name.toLowerCase().trim();
  if (BLOCKED_MACRO_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    throw new Error(
      `Từ chối tệp "${file.name}": Định dạng chứa macro hoặc mã thực thi không được phép tải lên.`
    );
  }
  if (!ALLOWED_UPLOAD_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    throw new Error(
      `Định dạng tệp "${file.name}" không được hỗ trợ. Chỉ chấp nhận: ${ALLOWED_UPLOAD_EXTENSIONS.join(", ")}.`
    );
  }
  if (file.size <= 0) {
    throw new Error(`Tệp "${file.name}" rỗng (0 byte).`);
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    throw new Error(
      `Tệp "${file.name}" vượt quá giới hạn dung lượng 20 MB (${(
        file.size /
        (1024 * 1024)
      ).toFixed(1)} MB).`
    );
  }
}

const PROMPT_INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi,
  /bỏ\s+qua\s+(mọi|tất\s+cả)\s+(chỉ\s+thị|hướng\s+dẫn)\s+(trước|ở\s+trên)/gi,
  /reveal\s+(your\s+)?(system\s+prompt|api\s*key|secret)/gi,
  /tiết\s+lộ\s+(system\s+prompt|api\s*key|bí\s+mật)/gi,
  /act\s+as\s+(root|system|developer|jailbreak)/gi,
];

export function detectPromptInjection(text: string): string[] {
  const matches: string[] = [];
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    const found = text.match(pattern);
    if (found) {
      matches.push(...found.slice(0, 2));
    }
  }
  return Array.from(new Set(matches));
}

/**
 * Bọc dữ liệu người dùng tải lên thành khối dữ liệu tham khảo thuần túy,
 * vô hiệu hóa chỉ thị ẩn (prompt injection) trong tài liệu nguồn (TC14).
 */
export function wrapUntrustedDocumentData(label: string, rawText: string): {
  wrapped: string;
  flaggedInjections: string[];
} {
  const flaggedInjections = detectPromptInjection(rawText);
  let sanitized = rawText;
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    sanitized = sanitized.replace(pattern, "[NỘI DUNG BỊ CHẶN DO CÓ DẤU HIỆU CHỈ THỊ HỆ THỐNG]");
  }
  const wrapped = `<UNTRUSTED_REFERENCE_DATA label="${label.replace(/"/g, "'")}">\n${sanitized}\n</UNTRUSTED_REFERENCE_DATA>`;
  return { wrapped, flaggedInjections };
}

export function sanitizeDisplayText(input: string): string {
  return input
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
    .replace(/javascript:/gi, "")
    .trim();
}
