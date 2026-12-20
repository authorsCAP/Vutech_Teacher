import type { GoogleLecturerUser } from "../types/vutech";

const LOCAL_LECTURER_SESSION_KEY = "vutech_local_lecturer_session_v1";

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
  };

  try {
    localStorage.setItem(LOCAL_LECTURER_SESSION_KEY, JSON.stringify(user));
  } catch {
    // Ignore storage quota errors
  }
  return user;
}

export function clearLocalLecturerSession(): void {
  try {
    localStorage.removeItem(LOCAL_LECTURER_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}
