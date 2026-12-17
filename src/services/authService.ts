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

let appInstance: FirebaseApp | null = null;
let cachedAccessToken: string | null = null;
let isSigningIn = false;

function getFirebaseApp(): FirebaseApp {
  if (appInstance) return appInstance;
  const existing = getApps();
  appInstance = existing.length > 0 ? existing[0] : initializeApp(firebaseConfig);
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
  const auth = getAuth(getFirebaseApp());
  return onAuthStateChanged(auth, (firebaseUser) => {
    if (firebaseUser) {
      onAuthenticated(toLecturerUser(firebaseUser), cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onSignedOut();
    }
  });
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
    return {
      user: toLecturerUser(result.user),
      accessToken: cachedAccessToken,
    };
  } finally {
    isSigningIn = false;
  }
}

export async function signOutGoogleMail(): Promise<void> {
  const auth = getAuth(getFirebaseApp());
  cachedAccessToken = null;
  await signOut(auth);
}

export function getInMemoryGoogleToken(): string | null {
  return cachedAccessToken;
}
