import type { GoogleLecturerUser, LecturerRole } from "../types/vutech";

const LOCAL_LECTURER_SESSION_KEY = "vutech_local_lecturer_session_v1";

const VALID_ROLES: LecturerRole[] = ["admin", "lecturer", "reviewer", "student"];

function normalizeRole(role: unknown): LecturerRole {
  if (typeof role === "string" && VALID_ROLES.includes(role as LecturerRole)) {
    return role as LecturerRole;
  }
  return "lecturer";
}

export function getStoredLocalLecturer(): GoogleLecturerUser | null {
  try {
    const raw = localStorage.getItem(LOCAL_LECTURER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleLecturerUser>;
    if (typeof parsed?.uid === "string" && typeof parsed?.displayName === "string") {
      return {
        uid: parsed.uid,
        displayName: parsed.displayName.trim() || "Giảng viên VUTECH",
        email:
          typeof parsed.email === "string" && parsed.email.trim()
            ? parsed.email.trim()
            : "giangvien@vutech.edu.vn",
        photoURL: typeof parsed.photoURL === "string" ? parsed.photoURL : null,
        role: normalizeRole(parsed.role),
        orgUnit:
          typeof parsed.orgUnit === "string" && parsed.orgUnit.trim()
            ? parsed.orgUnit.trim()
            : "Khoa Công nghệ Thông tin",
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function signInAsLocalLecturer(profile: {
  displayName: string;
  email?: string;
  role?: LecturerRole;
  orgUnit?: string;
}): GoogleLecturerUser {
  const cleanEmail = (profile.email || "").trim();
  const fallbackName = cleanEmail.includes("@")
    ? cleanEmail.split("@")[0]
    : "Giảng viên VUTECH";
  const cleanName = (profile.displayName || "").trim() || fallbackName;

  const user: GoogleLecturerUser = {
    uid: `local-${Date.now().toString(36)}`,
    displayName: cleanName,
    email: cleanEmail || "giangvien@vutech.edu.vn",
    photoURL: null,
    role: normalizeRole(profile.role),
    orgUnit: (profile.orgUnit || "").trim() || "Khoa Công nghệ Thông tin",
  };

  try {
    localStorage.setItem(LOCAL_LECTURER_SESSION_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota errors
  }
  return user;
}

export function updateLocalLecturerRole(
  current: GoogleLecturerUser,
  role: LecturerRole
): GoogleLecturerUser {
  const next: GoogleLecturerUser = {
    ...current,
    role: normalizeRole(role),
  };
  try {
    localStorage.setItem(LOCAL_LECTURER_SESSION_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function clearLocalLecturerSession(): void {
  try {
    localStorage.removeItem(LOCAL_LECTURER_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}
