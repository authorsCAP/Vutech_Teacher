import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";
import type { GoogleLecturerUser } from "../types/vutech";

export const WORKSPACE_SCOPES = [
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile",
];

const LOCAL_LECTURER_SESSION_KEY = "vutech_local_lecturer_session_v1";

let appInstance: FirebaseApp | null = null;
let cachedAccessToken: string | null = null;
let isSigningIn = false;

function getEnvRecord(): Record<string, string | undefined> {
  return (import.meta.env ?? {}) as Record<string, string | undefined>;
}

function getResolvedFirebaseConfig() {
  const env = getEnvRecord();
  if (env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_AUTH_DOMAIN) {
    return {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID || firebaseConfig.projectId,
      storageBucket:
        env.VITE_FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket,
      messagingSenderId:
        env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseConfig.messagingSenderId,
      appId: env.VITE_FIREBASE_APP_ID || firebaseConfig.appId,
    };
  }
  return firebaseConfig;
}

export function isGoogleAuthAvailable(): boolean {
  const env = getEnvRecord();
  if (env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_AUTH_DOMAIN) {
    return true;
  }
  if (typeof window === "undefined") {
    return false;
  }
  const host = window.location.hostname.toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".firebaseapp.com") ||
    host.endsWith(".web.app") ||
    host.endsWith(".run.app")
  );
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

function getFirebaseApp(): FirebaseApp {
  if (appInstance) return appInstance;
  const existing = getApps();
  appInstance =
    existing.length > 0 ? existing[0] : initializeApp(getResolvedFirebaseConfig());
  return appInstance;
}

function toLecturerUser(user: User): GoogleLecturerUser {
  return {
    uid: user.uid,
    email: user.email || "",
    displayName: user.displayName || user.email || "Giảng viên VUTECH",
    photoURL: user.photoURL || null,
  };
}

export function subscribeGoogleAuth(
  onAuthenticated: (user: GoogleLecturerUser, accessToken: string | null) => void,
  onSignedOut: () => void
): () => void {
  const localUser = getStoredLocalLecturer();
  if (localUser) {
    onAuthenticated(localUser, null);
    return () => {};
  }

  if (!isGoogleAuthAvailable()) {
    onSignedOut();
    return () => {};
  }

  try {
    const auth = getAuth(getFirebaseApp());
    return onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        onAuthenticated(toLecturerUser(firebaseUser), cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        const storedLocal = getStoredLocalLecturer();
        if (storedLocal) {
          onAuthenticated(storedLocal, null);
        } else {
          onSignedOut();
        }
      }
    });
  } catch {
    onSignedOut();
    return () => {};
  }
}

export async function signInWithGoogleMail(): Promise<{
  user: GoogleLecturerUser;
  accessToken: string | null;
}> {
  const auth = getAuth(getFirebaseApp());
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken || null;
    clearLocalLecturerSession();
    return {
      user: toLecturerUser(result.user),
      accessToken: cachedAccessToken,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("auth/unauthorized-domain")) {
      throw new Error(
        "Tên miền này chưa bật đăng nhập Google trên Firebase. Thầy/Cô chỉ cần nhập họ tên ở biểu mẫu phía trên để vào dùng ngay."
      );
    }
    throw err;
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleMail(): Promise<void> {
  clearLocalLecturerSession();
  cachedAccessToken = null;
  if (!appInstance && getApps().length === 0) {
    return;
  }
  try {
    const auth = getAuth(getFirebaseApp());
    await signOut(auth);
  } catch {
    // Ignore Firebase sign-out errors when running local-only session
  }
}

export function getInMemoryGoogleToken(): string | null {
  return cachedAccessToken;
}
