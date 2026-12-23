import type {
  DbSyncState,
  GoogleLecturerUser,
  VutechWorkspaceData,
} from "../types/vutech";
import { normalizeWorkspaceData } from "../utils/storage";

export interface RemoteWorkspaceLoadResult {
  configured: boolean;
  connected: boolean;
  exists: boolean;
  authRequired?: boolean;
  label?: string;
  updatedAt?: number;
  data: VutechWorkspaceData | null;
  error?: string;
}

export interface RemoteWorkspaceSaveResult {
  configured: boolean;
  connected: boolean;
  saved: boolean;
  authRequired?: boolean;
  label?: string;
  savedAt?: number;
  error?: string;
}

const MAX_INLINE_MEDIA_CHARS = 350_000;

/**
 * Tạo bản payload gọn nhẹ gửi qua HTTP (giữ nguyên toàn bộ text, JSON, đề cương, lịch dạy,
 * cấu trúc mẫu .docx và phiên bản V.1/V.2; loại bỏ các blob render video/audio/ảnh JPG nặng
 * để luôn nằm trong ngưỡng 4.5MB của Vercel Hobby Free).
 */
export function prepareWorkspacePayloadForRemoteSync(
  data: VutechWorkspaceData
): VutechWorkspaceData {
  const normalized = normalizeWorkspaceData(data);
  return {
    ...normalized,
    materials: normalized.materials.map((mat) => ({
      ...mat,
      pdfJpgPages: undefined,
      audioDataUrl:
        mat.audioDataUrl && mat.audioDataUrl.length <= MAX_INLINE_MEDIA_CHARS
          ? mat.audioDataUrl
          : undefined,
      videoDataUrl:
        mat.videoDataUrl && mat.videoDataUrl.length <= MAX_INLINE_MEDIA_CHARS
          ? mat.videoDataUrl
          : undefined,
      approvedArtifacts: (mat.approvedArtifacts || []).map((art) => ({
        ...art,
        audioDataUrl:
          art.audioDataUrl && art.audioDataUrl.length <= MAX_INLINE_MEDIA_CHARS
            ? art.audioDataUrl
            : undefined,
        videoDataUrl:
          art.videoDataUrl && art.videoDataUrl.length <= MAX_INLINE_MEDIA_CHARS
            ? art.videoDataUrl
            : undefined,
      })),
    })),
  };
}

export async function fetchDatabaseStatus(): Promise<DbSyncState> {
  try {
    const res = await fetch("/api/db/status", {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return {
        provider: "local_only",
        configured: false,
        connected: false,
        label: "CSDL cục bộ trình duyệt",
        syncing: false,
      };
    }
    const json = (await res.json()) as Partial<DbSyncState>;
    return {
      provider: json.provider === "postgresql" ? "postgresql" : "local_only",
      configured: Boolean(json.configured),
      connected: Boolean(json.connected),
      label: json.label || "CSDL cục bộ trình duyệt",
      syncing: false,
      error: json.error,
    };
  } catch {
    return {
      provider: "local_only",
      configured: false,
      connected: false,
      label: "CSDL cục bộ trình duyệt",
      syncing: false,
    };
  }
}

export async function loadRemoteWorkspace(
  userEmail: string
): Promise<RemoteWorkspaceLoadResult> {
  const cleanEmail = (userEmail || "").trim().toLowerCase();
  if (!cleanEmail) {
    return { configured: false, connected: false, exists: false, data: null };
  }
  try {
    const res = await fetch(
      `/api/db/workspace?email=${encodeURIComponent(cleanEmail)}`,
      {
        method: "GET",
        credentials: "include",
        headers: { Accept: "application/json" },
      }
    );
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return { configured: false, connected: false, exists: false, data: null };
    }
    const json = (await res.json()) as {
      configured?: boolean;
      connected?: boolean;
      exists?: boolean;
      authRequired?: boolean;
      label?: string;
      updatedAt?: number;
      data?: Partial<VutechWorkspaceData> | null;
      error?: string;
    };
    return {
      configured: Boolean(json.configured),
      connected: Boolean(json.connected),
      exists: Boolean(json.exists),
      authRequired: res.status === 401 || Boolean(json.authRequired),
      label: json.label,
      updatedAt: json.updatedAt,
      data: json.data ? normalizeWorkspaceData(json.data) : null,
      error: json.error,
    };
  } catch (err) {
    return {
      configured: false,
      connected: false,
      exists: false,
      data: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function saveRemoteWorkspace(
  user: GoogleLecturerUser,
  data: VutechWorkspaceData
): Promise<RemoteWorkspaceSaveResult> {
  if (!user?.email) {
    return { configured: false, connected: false, saved: false };
  }
  try {
    const payload = prepareWorkspacePayloadForRemoteSync(data);
    const res = await fetch("/api/db/workspace", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        user,
        data: payload,
      }),
    });
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      return { configured: false, connected: false, saved: false };
    }
    const json = (await res.json()) as Partial<RemoteWorkspaceSaveResult>;
    return {
      configured: Boolean(json.configured),
      connected: Boolean(json.connected),
      saved: Boolean(json.saved),
      authRequired: res.status === 401 || Boolean(json.authRequired),
      label: json.label,
      savedAt: json.savedAt,
      error: json.error,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      saved: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
