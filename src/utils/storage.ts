import type {
  CourseItem,
  DigitalMaterial,
  PloMatrixData,
  SavedLessonInputRecord,
  VutechBackupFile,
  VutechTemplateData,
  VutechWorkspaceData,
} from "../types/vutech";

const DB_NAME = "vutech_digital_materials_db";
const DB_VERSION = 2;
const STORE_NAME = "workspace_store";
const OBE_STORE_NAME = "obe_studio_store";
const LEGACY_RECORD_KEY = "vutech_workspace_v1";
const LOCAL_FALLBACK_KEY = "vutech_workspace_fallback_v1";

export const EMPTY_WORKSPACE: VutechWorkspaceData = {
  ploData: null,
  ploSets: [],
  activePloSetId: null,
  templateData: null,
  templateLibrary: [],
  activeTemplateId: null,
  courses: [],
  lessonInputs: {},
  materials: [],
};

export function buildLessonInputKey(courseId: string, lessonTitle: string): string {
  const cleanCourse = (courseId || "").trim();
  const cleanTitle = (lessonTitle || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  if (!cleanCourse || !cleanTitle) return "";
  return `${cleanCourse}::${cleanTitle}`;
}

export function buildPloSetId(seed?: number): string {
  return `plo_${seed || Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export function getPloSetDisplayName(plo: PloMatrixData): string {
  const label = (plo.label || "").trim();
  if (label) return label;
  const file = (plo.fileName || "").trim();
  if (file) return file;
  return `Bộ PLO (${plo.ploItems?.length || 0} chuẩn)`;
}

export function normalizeWorkspaceData(
  raw?: Partial<VutechWorkspaceData> | null
): VutechWorkspaceData {
  if (!raw || typeof raw !== "object") {
    return { ...EMPTY_WORKSPACE, ploSets: [], templateLibrary: [], courses: [], lessonInputs: {}, materials: [] };
  }

  // 1. Normalize PLO sets (backward-compatible with legacy single ploData)
  const rawPloSets = Array.isArray(raw.ploSets) ? raw.ploSets : [];
  const ploMap = new Map<string, PloMatrixData>();
  for (const item of rawPloSets) {
    if (!item || typeof item !== "object") continue;
    const id = (item.id || "").trim() || buildPloSetId(item.savedAt);
    ploMap.set(id, {
      ...item,
      id,
      label: getPloSetDisplayName(item),
      ploItems: Array.isArray(item.ploItems) ? item.ploItems : [],
      savedAt: Number(item.savedAt) || Date.now(),
    });
  }
  if (raw.ploData && typeof raw.ploData === "object") {
    const legacyId =
      (raw.ploData.id || "").trim() ||
      (raw.activePloSetId && ploMap.has(raw.activePloSetId) ? raw.activePloSetId : "") ||
      `plo_${raw.ploData.savedAt || Date.now()}`;
    if (!ploMap.has(legacyId)) {
      ploMap.set(legacyId, {
        ...raw.ploData,
        id: legacyId,
        label: getPloSetDisplayName(raw.ploData),
        ploItems: Array.isArray(raw.ploData.ploItems) ? raw.ploData.ploItems : [],
        savedAt: Number(raw.ploData.savedAt) || Date.now(),
      });
    }
  }
  const ploSets = Array.from(ploMap.values()).sort((a, b) => b.savedAt - a.savedAt);
  const activePlo =
    (raw.activePloSetId ? ploSets.find((p) => p.id === raw.activePloSetId) : undefined) ||
    (raw.ploData?.id ? ploSets.find((p) => p.id === raw.ploData!.id) : undefined) ||
    ploSets[0] ||
    null;

  // 2. Normalize Template library (backward-compatible with legacy single templateData)
  const rawTemplates = Array.isArray(raw.templateLibrary) ? raw.templateLibrary : [];
  const tplMap = new Map<string, VutechTemplateData>();
  for (const tpl of rawTemplates) {
    if (!tpl || typeof tpl !== "object") continue;
    const id =
      (tpl.templateId || "").trim() ||
      `tpl_${tpl.source || "upload"}_${tpl.updatedAt || Date.now()}`;
    tplMap.set(id, {
      ...tpl,
      templateId: id,
      label:
        (tpl.label || "").trim() ||
        (tpl.fileName || "").trim() ||
        (tpl.source === "ai" ? "Mẫu thiết kế AI VUTECH" : "Mẫu bài giảng VUTECH"),
      updatedAt: Number(tpl.updatedAt) || Date.now(),
    });
  }
  if (raw.templateData && typeof raw.templateData === "object") {
    const legacyTplId =
      (raw.templateData.templateId || "").trim() ||
      (raw.activeTemplateId && tplMap.has(raw.activeTemplateId) ? raw.activeTemplateId : "") ||
      `tpl_${raw.templateData.source || "upload"}_${raw.templateData.updatedAt || Date.now()}`;
    if (!tplMap.has(legacyTplId)) {
      tplMap.set(legacyTplId, {
        ...raw.templateData,
        templateId: legacyTplId,
        label:
          (raw.templateData.label || "").trim() ||
          (raw.templateData.fileName || "").trim() ||
          (raw.templateData.source === "ai"
            ? "Mẫu thiết kế AI VUTECH"
            : "Mẫu bài giảng VUTECH"),
        updatedAt: Number(raw.templateData.updatedAt) || Date.now(),
      });
    }
  }
  const templateLibrary = Array.from(tplMap.values()).sort(
    (a, b) => b.updatedAt - a.updatedAt
  );
  const activeTpl =
    (raw.activeTemplateId
      ? templateLibrary.find((t) => t.templateId === raw.activeTemplateId)
      : undefined) ||
    (raw.templateData?.templateId
      ? templateLibrary.find((t) => t.templateId === raw.templateData!.templateId)
      : undefined) ||
    templateLibrary[0] ||
    null;

  // 3. Normalize lessonInputs
  const lessonInputs: Record<string, SavedLessonInputRecord> = {};
  if (raw.lessonInputs && typeof raw.lessonInputs === "object") {
    for (const [key, val] of Object.entries(raw.lessonInputs)) {
      if (!val || typeof val !== "object") continue;
      const resolvedKey = val.inputKey || key;
      if (!resolvedKey) continue;
      lessonInputs[resolvedKey] = {
        inputKey: resolvedKey,
        courseId: String(val.courseId || ""),
        lessonTitle: String(val.lessonTitle || ""),
        selectedScheduleSessionNumber: val.selectedScheduleSessionNumber ?? null,
        supplementaryDocs: Array.isArray(val.supplementaryDocs)
          ? val.supplementaryDocs
          : [],
        lecturerIdeas: String(val.lecturerIdeas || ""),
        allowStandardKnowledgeFallback: Boolean(val.allowStandardKnowledgeFallback),
        updatedAt: Number(val.updatedAt) || Date.now(),
      };
    }
  }

  return {
    ploData: activePlo,
    ploSets,
    activePloSetId: activePlo?.id || null,
    templateData: activeTpl,
    templateLibrary,
    activeTemplateId: activeTpl?.templateId || null,
    courses: Array.isArray(raw.courses) ? raw.courses : [],
    lessonInputs,
    materials: Array.isArray(raw.materials) ? raw.materials : [],
  };
}

export function isWorkspaceEmpty(data: VutechWorkspaceData): boolean {
  return (
    !data.ploData &&
    (data.ploSets?.length || 0) === 0 &&
    !data.templateData &&
    (data.templateLibrary?.length || 0) === 0 &&
    data.courses.length === 0 &&
    data.materials.length === 0 &&
    Object.keys(data.lessonInputs || {}).length === 0
  );
}

/**
 * Hợp nhất an toàn giữa CSDL Server/Cloud và bản đệm cục bộ (giữ bản mới hơn theo từng ID, không mất dữ liệu).
 */
export function mergeRemoteAndLocalWorkspace(
  localRaw: VutechWorkspaceData,
  remoteRaw: VutechWorkspaceData
): VutechWorkspaceData {
  const local = normalizeWorkspaceData(localRaw);
  const remote = normalizeWorkspaceData(remoteRaw);

  const mergeById = <T>(
    a: T[],
    b: T[],
    getId: (x: T) => string,
    getTs: (x: T) => number
  ): T[] => {
    const map = new Map<string, T>();
    for (const item of a) map.set(getId(item), item);
    for (const item of b) {
      const id = getId(item);
      const prev = map.get(id);
      if (!prev || getTs(item) >= getTs(prev)) {
        map.set(id, item);
      }
    }
    return Array.from(map.values()).sort((x, y) => getTs(y) - getTs(x));
  };

  const ploSets = mergeById<PloMatrixData>(
    local.ploSets || [],
    remote.ploSets || [],
    (x) => x.id || `plo_${x.savedAt}`,
    (x) => x.savedAt || 0
  );
  const templateLibrary = mergeById<VutechTemplateData>(
    local.templateLibrary || [],
    remote.templateLibrary || [],
    (x) => x.templateId || `tpl_${x.updatedAt}`,
    (x) => x.updatedAt || 0
  );
  const courses = mergeById<CourseItem>(
    local.courses,
    remote.courses,
    (x) => x.id,
    (x) => Math.max(x.createdAt || 0, x.mainTextbookSavedAt || 0, x.schedule?.updatedAt || 0)
  );
  const materials = mergeById<DigitalMaterial>(
    local.materials,
    remote.materials,
    (x) => x.id,
    (x) => x.updatedAt || x.createdAt || 0
  );

  // Preserve local media blobs (pdfJpgPages / audioDataUrl / videoDataUrl) when remote stripped them for payload size
  const localMatMap = new Map(local.materials.map((m) => [m.id, m]));
  const hydratedMaterials = materials.map((mat) => {
    const localMat = localMatMap.get(mat.id);
    if (!localMat) return mat;
    return {
      ...mat,
      pdfJpgPages: mat.pdfJpgPages || localMat.pdfJpgPages,
      audioDataUrl: mat.audioDataUrl || localMat.audioDataUrl,
      audioMimeType: mat.audioMimeType || localMat.audioMimeType,
      videoDataUrl: mat.videoDataUrl || localMat.videoDataUrl,
      videoMimeType: mat.videoMimeType || localMat.videoMimeType,
    };
  });

  const lessonInputs: Record<string, SavedLessonInputRecord> = {
    ...(local.lessonInputs || {}),
  };
  for (const [key, val] of Object.entries(remote.lessonInputs || {})) {
    const prev = lessonInputs[key];
    if (!prev || (val.updatedAt || 0) >= (prev.updatedAt || 0)) {
      lessonInputs[key] = val;
    }
  }

  return normalizeWorkspaceData({
    ploSets,
    activePloSetId: remote.activePloSetId || local.activePloSetId || ploSets[0]?.id || null,
    templateLibrary,
    activeTemplateId:
      remote.activeTemplateId ||
      local.activeTemplateId ||
      templateLibrary[0]?.templateId ||
      null,
    courses,
    lessonInputs,
    materials: hydratedMaterials,
  });
}

function getRecordKey(userEmail?: string): string {
  const clean = (userEmail || "").trim().toLowerCase();
  return clean ? `vutech_workspace_user_${clean}` : LEGACY_RECORD_KEY;
}

function openWorkspaceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB không khả dụng trên trình duyệt này."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      if (!db.objectStoreNames.contains(OBE_STORE_NAME)) {
        db.createObjectStore(OBE_STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Không mở được IndexedDB."));
  });
}

function readLocalFallback(userEmail?: string): VutechWorkspaceData {
  try {
    const key = userEmail
      ? `${LOCAL_FALLBACK_KEY}_${userEmail.trim().toLowerCase()}`
      : LOCAL_FALLBACK_KEY;
    const raw =
      localStorage.getItem(key) ||
      (userEmail ? localStorage.getItem(LOCAL_FALLBACK_KEY) : null);
    if (!raw) return normalizeWorkspaceData(EMPTY_WORKSPACE);
    return normalizeWorkspaceData(JSON.parse(raw) as Partial<VutechWorkspaceData>);
  } catch {
    return normalizeWorkspaceData(EMPTY_WORKSPACE);
  }
}

function stripHeavyMediaForLocalFallback(data: VutechWorkspaceData): VutechWorkspaceData {
  return {
    ...data,
    materials: data.materials.map((mat) => ({
      ...mat,
      pdfJpgPages: undefined,
      audioDataUrl: undefined,
      videoDataUrl: undefined,
    })),
  };
}

export async function loadWorkspaceData(
  userEmail?: string
): Promise<VutechWorkspaceData> {
  const scopedKey = getRecordKey(userEmail);
  try {
    const db = await openWorkspaceDb();
    try {
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(scopedKey);
        req.onsuccess = () => {
          const result = req.result as Partial<VutechWorkspaceData> | undefined;
          if (result) {
            resolve(normalizeWorkspaceData(result));
            return;
          }
          // Migrate legacy single-key record seamlessly for existing browsers
          if (scopedKey !== LEGACY_RECORD_KEY) {
            const legacyReq = store.get(LEGACY_RECORD_KEY);
            legacyReq.onsuccess = () => {
              const legacyRes = legacyReq.result as
                | Partial<VutechWorkspaceData>
                | undefined;
              if (legacyRes) {
                resolve(normalizeWorkspaceData(legacyRes));
              } else {
                resolve(readLocalFallback(userEmail));
              }
            };
            legacyReq.onerror = () => resolve(readLocalFallback(userEmail));
          } else {
            resolve(readLocalFallback(userEmail));
          }
        };
        req.onerror = () => resolve(readLocalFallback(userEmail));
      });
    } finally {
      db.close();
    }
  } catch {
    return readLocalFallback(userEmail);
  }
}

export async function saveWorkspaceData(
  data: VutechWorkspaceData,
  userEmail?: string
): Promise<void> {
  const normalized = normalizeWorkspaceData(data);
  const scopedKey = getRecordKey(userEmail);
  try {
    const db = await openWorkspaceDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(normalized, scopedKey);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      return;
    } finally {
      db.close();
    }
  } catch {
    try {
      const lightweight = stripHeavyMediaForLocalFallback(normalized);
      const fallbackKey = userEmail
        ? `${LOCAL_FALLBACK_KEY}_${userEmail.trim().toLowerCase()}`
        : LOCAL_FALLBACK_KEY;
      localStorage.setItem(fallbackKey, JSON.stringify(lightweight));
    } catch {
      // Ignore storage quota limits
    }
  }
}

export function downloadWorkspaceBackup(data: VutechWorkspaceData): void {
  const payload: VutechBackupFile = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    institution: "VUTECH",
    data: normalizeWorkspaceData(data),
  };
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const datePart = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `vutech-hoc-lieu-backup-${datePart}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function parseWorkspaceBackupFile(
  file: File
): Promise<VutechWorkspaceData> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<VutechBackupFile> &
    Partial<VutechWorkspaceData>;
  const source = parsed.data ? parsed.data : parsed;
  if (!source || typeof source !== "object") {
    throw new Error("Tệp sao lưu .json không đúng định dạng dữ liệu VUTECH.");
  }
  return normalizeWorkspaceData(source);
}
