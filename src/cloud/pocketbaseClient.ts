/**
 * The real Futbolín server client, from the official PocketBase SDK (pinned
 * exactly in package.json; no dependencies of its own). Loaded on demand, like
 * Firebase, so nobody downloads it before signing in. Everything that decides
 * something is in `pocketbase.ts`; this file only builds the client and signs
 * in and out.
 *
 * Sign-in is Google or a six-digit code by mail, and an account keeps the
 * method it was made with (the server enforces it). Sessions last 90 days;
 * `refreshSession` on every open keeps a weekly player signed in for good.
 */
import type { IslandClient } from "./pocketbase";

/** The session lives under this app's own key (the browser origin is shared). */
const AUTH_KEY = "futbolin-auth";

export interface FutbolinServer {
  client: IslandClient;
  /** The signed-in account's id, or null. */
  owner(): string | null;
  requestCode(email: string): Promise<string>;
  signInWithCode(otpId: string, code: string): Promise<void>;
  signInWithGoogle(): Promise<void>;
  refreshSession(): Promise<void>;
  signOut(): void;
  /** Calls back on every sign-in, refresh and sign-out; returns the way to stop. */
  onAuthChange(callback: () => void): () => void;
}

export async function connectFutbolinServer(baseUrl: string): Promise<FutbolinServer> {
  const { default: PocketBase, LocalAuthStore } = await import("pocketbase");
  const pb = new PocketBase(baseUrl, new LocalAuthStore(AUTH_KEY));
  const users = (): ReturnType<typeof pb.collection> => pb.collection("users");
  return {
    client: pb,
    owner: () => (pb.authStore.isValid ? (pb.authStore.record?.id ?? null) : null),
    requestCode: async (email) => (await users().requestOTP(email)).otpId,
    signInWithCode: async (otpId, code) => {
      await users().authWithOTP(otpId, code);
    },
    signInWithGoogle: async () => {
      await users().authWithOAuth2({ provider: "google" });
    },
    refreshSession: async () => {
      if (pb.authStore.isValid) await users().authRefresh();
    },
    signOut: () => pb.authStore.clear(),
    onAuthChange: (callback) => pb.authStore.onChange(() => callback(), false),
  };
}
