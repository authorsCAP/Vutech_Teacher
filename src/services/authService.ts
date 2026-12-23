import type { GoogleLecturerUser, LecturerRole } from "../types/vutech";

const LOCAL_LECTURER_SESSION_KEY = "vutech_local_lecturer_session_v1";

const VALID_ROLES: LecturerRole[] = ["admin", "lecturer", "reviewer", "student"];

export type AuthBackendMode = "postgresql" | "local_only";

export interface ServerAuthSessionResult {
  configured: boolean;
  authenticated: boolean;
  authMode: AuthBackendMode;
  user: GoogleLecturerUser | null;
  error?: string;
}

export interface ServerAuthActionResult {
  ok: boolean;
  user?: GoogleLecturerUser;
  claimedLegacy?: boolean;
  needsPasswordSetup?: boolean;
  message?: string;
  error?: string;
}

function normalizeRole(role: unknown): LecturerRole {
  if (typeof role === "string" && VALID_ROLES.includes(role as LecturerRole)) {
    return role as LecturerRole;
  }
  return "lecturer";
}

function normalizeServerUser(raw: Partial<GoogleLecturerUser> | null | undefined): GoogleLecturerUser | null {
  if (!raw || typeof raw.email !== "string" || !raw.email.trim()) return null;
  return {
    uid: typeof raw.uid === "string" && raw.uid.trim() ? raw.uid.trim() : `usr_${raw.email}`,
    email: raw.email.trim().toLowerCase(),
    displayName:
      typeof raw.displayName === "string" && raw.displayName.trim()
        ? raw.displayName.trim()
        : raw.email.split("@")[0] || "Giảng viên VUTECH",
    photoURL: typeof raw.photoURL === "string" ? raw.photoURL : null,
    role: normalizeRole(raw.role),
    orgUnit:
      typeof raw.orgUnit === "string" && raw.orgUnit.trim()
        ? raw.orgUnit.trim()
        : "Khoa Công nghệ Thông tin",
  };
}

export async function fetchServerAuthSession(): Promise<ServerAuthSessionResult> {
  try {
    const res = await fetch("/api/auth", {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return {
        configured: false,
        authenticated: false,
        authMode: "local_only",
        user: null,
      };
    }
    const json = (await res.json()) as {
      configured?: boolean;
      authenticated?: boolean;
      authMode?: string;
      user?: Partial<GoogleLecturerUser> | null;
      error?: string;
    };
    const configured = Boolean(json.configured);
    const user = normalizeServerUser(json.user);
    return {
      configured,
      authenticated: Boolean(json.authenticated && user),
      authMode: configured ? "postgresql" : "local_only",
      user,
      error: json.error,
    };
  } catch {
    return {
      configured: false,
      authenticated: false,
      authMode: "local_only",
      user: null,
    };
  }
}

export async function loginWithServerAccount(payload: {
  email: string;
  password: string;
}): Promise<ServerAuthActionResult> {
  try {
    const res = await fetch("/api/auth", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        action: "login",
        email: payload.email.trim(),
        password: payload.password,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      user?: Partial<GoogleLecturerUser>;
      needsPasswordSetup?: boolean;
      error?: string;
    };
    const user = normalizeServerUser(json.user);
    if (!res.ok || !json.ok || !user) {
      return {
        ok: false,
        needsPasswordSetup: Boolean(json.needsPasswordSetup),
        error: json.error || "Đăng nhập không thành công. Vui lòng thử lại.",
      };
    }
    return { ok: true, user };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Không kết nối được máy chủ xác thực.",
    };
  }
}

export async function registerWithServerAccount(payload: {
  displayName: string;
  email: string;
  password: string;
  orgUnit?: string;
  role?: LecturerRole;
}): Promise<ServerAuthActionResult> {
  try {
    const res = await fetch("/api/auth", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        action: "register",
        displayName: payload.displayName.trim(),
        email: payload.email.trim(),
        password: payload.password,
        orgUnit: (payload.orgUnit || "").trim(),
        role: payload.role || "lecturer",
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      claimedLegacy?: boolean;
      user?: Partial<GoogleLecturerUser>;
      error?: string;
    };
    const user = normalizeServerUser(json.user);
    if (!res.ok || !json.ok || !user) {
      return {
        ok: false,
        error: json.error || "Đăng ký tài khoản chưa thành công.",
      };
    }
    return { ok: true, user, claimedLegacy: Boolean(json.claimedLegacy) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Không kết nối được máy chủ xác thực.",
    };
  }
}

export async function changeServerPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<ServerAuthActionResult> {
  try {
    const res = await fetch("/api/auth", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        action: "change_password",
        currentPassword: payload.currentPassword,
        newPassword: payload.newPassword,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
      error?: string;
    };
    if (!res.ok || !json.ok) {
      return {
        ok: false,
        error: json.error || "Không thể đổi mật khẩu lúc này.",
      };
    }
    return {
      ok: true,
      message: json.message || "Đã đổi mật khẩu thành công.",
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Lỗi kết nối máy chủ.",
    };
  }
}

export async function logoutServerAccount(): Promise<void> {
  try {
    await fetch("/api/auth", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ action: "logout" }),
    });
  } catch {
    // Ignore network failures during logout
  }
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
            ? parsed.email.trim().toLowerCase()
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
  const cleanEmail = (profile.email || "").trim().toLowerCase();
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
