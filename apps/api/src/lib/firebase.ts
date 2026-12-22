import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { env } from "../config/env.js";

function firebaseApp(): App {
  const existing = getApps()[0];
  if (existing) return existing;
  const { FIREBASE_SERVICE_ACCOUNT, FIREBASE_PROJECT_ID } = env();
  return initializeApp({
    projectId: FIREBASE_PROJECT_ID,
    ...(FIREBASE_SERVICE_ACCOUNT
      ? {
          credential: cert({
            projectId: FIREBASE_SERVICE_ACCOUNT.project_id,
            clientEmail: FIREBASE_SERVICE_ACCOUNT.client_email,
            privateKey: FIREBASE_SERVICE_ACCOUNT.private_key,
          }),
        }
      : {}),
  });
}

export const db = (): Firestore => getFirestore(firebaseApp());
export const auth = (): Auth => getAuth(firebaseApp());
