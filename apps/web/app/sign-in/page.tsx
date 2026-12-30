"use client";

import { FirebaseError } from "firebase/app";
import { GoogleAuthProvider, OAuthProvider, signInWithEmailAndPassword, signInWithPopup } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button, Field, Loading, Notice } from "@/components/ui";
import { brand } from "@/lib/brand";
import { appleSignIn, firebaseConfigured } from "@/lib/env";
import { firebaseAuth } from "@/lib/firebase";
import { useSession } from "@/lib/session";

function message(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "";
      case "auth/invalid-credential":
      case "auth/wrong-password":
      case "auth/user-not-found":
        return "Wrong email or password.";
      case "auth/invalid-email":
        return "Please check your email address.";
      case "auth/email-already-in-use":
        return "That email already has an account. Sign in instead.";
      case "auth/weak-password":
        return "Use at least 6 characters for your password.";
      case "auth/account-exists-with-different-credential":
        return "That email already signs in another way. Use the method you used before.";
      case "auth/operation-not-allowed":
        return "This sign-in method isn't turned on yet.";
      case "auth/network-request-failed":
        return "Couldn't reach the sign-in service. Check your connection.";
    }
  }
  return "Couldn't sign in. Try again.";
}

export default function SignInPage() {
  const { status, signUp } = useSession();
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // An account that could not load has Try again and Sign out there.
    if (status === "ready" || status === "error") router.replace("/");
  }, [status, router]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    run(() => (mode === "signup" ? signUp(name.trim(), email.trim(), password) : signInWithEmailAndPassword(firebaseAuth(), email.trim(), password)));
  }

  const popup = (provider: GoogleAuthProvider | OAuthProvider) => run(() => signInWithPopup(firebaseAuth(), provider));
  const working = busy || status === "loading" || status === "ready" || status === "error";

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <span className="mx-auto grid size-11 place-items-center rounded-xl bg-primary text-lg font-semibold text-on-primary">{brand.name.charAt(0)}</span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">{mode === "signup" ? "Create your account" : `Sign in to ${brand.name}`}</h1>
          <p className="mt-1 text-sm text-muted">Book appointments and classes, and manage your packages.</p>
        </div>

        {!firebaseConfigured ? (
          <Notice tone="info">Sign-in is not configured. Set the NEXT_PUBLIC_FIREBASE_* variables.</Notice>
        ) : status === "loading" && !busy ? (
          <Loading />
        ) : (
          <div className="card space-y-5 p-6">
            <div className="space-y-2.5">
              <Button variant="secondary" size="lg" className="w-full" disabled={working} onClick={() => popup(new GoogleAuthProvider())}>
                <GoogleLogo /> Continue with Google
              </Button>
              {appleSignIn && (
                <Button variant="secondary" size="lg" className="w-full" disabled={working} onClick={() => popup(new OAuthProvider("apple.com"))}>
                  <AppleLogo /> Continue with Apple
                </Button>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs text-muted">
              <span className="h-px flex-1 bg-line" /> or with email <span className="h-px flex-1 bg-line" />
            </div>

            <form onSubmit={submit} className="space-y-4">
              {mode === "signup" && (
                <Field label="Name">
                  <input className="field" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
                </Field>
              )}
              <Field label="Email">
                <input className="field" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </Field>
              <Field label="Password" hint={mode === "signup" ? "At least 6 characters." : undefined}>
                <input
                  className="field"
                  type="password"
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
              </Field>
              <Notice>{error}</Notice>
              <Button type="submit" size="lg" className="w-full" busy={working}>
                {mode === "signup" ? "Create account" : "Sign in"}
              </Button>
            </form>

            <p className="text-center text-sm text-muted">
              {mode === "signup" ? "Already have an account? " : "New here? "}
              <button
                type="button"
                className="font-medium text-primary hover:underline"
                onClick={() => {
                  setMode(mode === "signup" ? "signin" : "signup");
                  setError("");
                }}
              >
                {mode === "signup" ? "Sign in" : "Create an account"}
              </button>
            </p>
          </div>
        )}
      </div>
    </main>
  );
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function AppleLogo() {
  return (
    <svg width="16" height="18" viewBox="0 0 814 1000" aria-hidden fill="currentColor">
      <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.6-57-155.5-127C46.7 790.7 0 663 0 541.8c0-194.4 126.4-297.5 250.8-297.5 66.1 0 121.2 43.4 162.7 43.4 39.5 0 101.1-46 176.3-46 28.5 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z" />
    </svg>
  );
}
