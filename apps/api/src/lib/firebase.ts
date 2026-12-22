import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { env } from "../config/env.js";

function parseServiceAccount(raw: string): Record<string, string> {
  const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  return JSON.parse(text);
}

function firebaseApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const { FIREBASE_SERVICE_ACCOUNT, FIREBASE_PROJECT_ID } = env();
  return initializeApp({
    projectId: FIREBASE_PROJECT_ID,
    ...(FIREBASE_SERVICE_ACCOUNT ? { credential: cert(parseServiceAccount(FIREBASE_SERVICE_ACCOUNT)) } : {}),
  });
}

export const db = (): Firestore => getFirestore(firebaseApp());
export const auth = (): Auth => getAuth(firebaseApp());
