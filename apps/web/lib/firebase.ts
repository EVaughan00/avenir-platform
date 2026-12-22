"use client";

import { getApp, getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { authEmulator, firebaseConfig } from "@/lib/env";

let auth: Auth | undefined;

export function firebaseAuth(): Auth {
  if (!auth) {
    auth = getAuth(getApps().length ? getApp() : initializeApp(firebaseConfig));
    if (authEmulator) connectAuthEmulator(auth, authEmulator, { disableWarnings: true });
  }
  return auth;
}
