import type { VutechBackupFile, VutechWorkspaceData } from "../types/vutech";

const DB_NAME = "vutech_digital_materials_db";
const DB_VERSION = 2;
const STORE_NAME = "workspace_store";
const OBE_STORE_NAME = "obe_studio_store";
const RECORD_KEY = "vutech_workspace_v1";
const LOCAL_FALLBACK_KEY = "vutech_workspace_fallback_v1";

const EMPTY_WORKSPACE: VutechWorkspaceData = {
  ploData: null,
  templateData: null,
  courses: [],
  materials: [],
};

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

function readLocalFallback(): VutechWorkspaceData {
  try {
    const raw = localStorage.getItem(LOCAL_FALLBACK_KEY);
    if (!raw) return EMPTY_WORKSPACE;
    const parsed = JSON.parse(raw) as Partial<VutechWorkspaceData>;
    return {
      ploData: parsed.ploData ?? null,
      templateData: parsed.templateData ?? null,
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      materials: Array.isArray(parsed.materials) ? parsed.materials : [],
    };
  } catch {
    return EMPTY_WORKSPACE;
  }
}

/**
 * Tạo bản sao nhẹ (loại bỏ các chuỗi base64 ảnh/audio/video nặng)
 * để dự phòng vào localStorage khi IndexedDB không khả dụng, tránh đơ trình duyệt.
 */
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

export async function loadWorkspaceData(): Promise<VutechWorkspaceData> {
  try {
    const db = await openWorkspaceDb();
    try {
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(RECORD_KEY);
        req.onsuccess = () => {
          const result = req.result as Partial<VutechWorkspaceData> | undefined;
          if (result) {
            resolve({
              ploData: result.ploData ?? null,
              templateData: result.templateData ?? null,
              courses: Array.isArray(result.courses) ? result.courses : [],
              materials: Array.isArray(result.materials) ? result.materials : [],
            });
          } else {
            resolve(readLocalFallback());
          }
        };
        req.onerror = () => resolve(readLocalFallback());
      });
    } finally {
      db.close();
    }
  } catch {
    return readLocalFallback();
  }
}

export async function saveWorkspaceData(data: VutechWorkspaceData): Promise<void> {
  try {
    const db = await openWorkspaceDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        const req = store.put(data, RECORD_KEY);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
      return;
    } finally {
      db.close();
    }
  } catch {
    // Chỉ fallback sang localStorage (bản nhẹ không kèm media base64) nếu IndexedDB lỗi
    try {
      const lightweight = stripHeavyMediaForLocalFallback(data);
      localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(lightweight));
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
    data,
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

export async function parseWorkspaceBackupFile(file: File): Promise<VutechWorkspaceData> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<VutechBackupFile> & Partial<VutechWorkspaceData>;
  const source = parsed.data ? parsed.data : parsed;
  if (!source || typeof source !== "object") {
    throw new Error("Tệp sao lưu .json không đúng định dạng dữ liệu VUTECH.");
  }
  return {
    ploData: source.ploData ?? null,
    templateData: source.templateData ?? null,
    courses: Array.isArray(source.courses) ? source.courses : [],
    materials: Array.isArray(source.materials) ? source.materials : [],
  };
}
