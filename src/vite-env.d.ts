/// <reference types="vite/client" />

/**
 * Every one of these is `| undefined` on purpose: a build made without the
 * Firebase secrets is a supported build — it is what a fork gets, and what
 * this repo produced until sync shipped — and typing them as plain strings
 * would let code assume a value that is not there at runtime.
 */
interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY: string | undefined;
  readonly VITE_FIREBASE_AUTH_DOMAIN: string | undefined;
  readonly VITE_FIREBASE_PROJECT_ID: string | undefined;
  readonly VITE_FIREBASE_STORAGE_BUCKET: string | undefined;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID: string | undefined;
  readonly VITE_FIREBASE_APP_ID: string | undefined;
  /** Comma-separated. Empty means anybody may sync. See `lib/allowlist.ts`. */
  readonly VITE_ALLOWED_EMAILS: string | undefined;
  /**
   * The OAuth web client Google sign-in goes through directly. Missing means
   * Firebase's own popup, helper page and all. See `cloud/googleIdentity.ts`.
   */
  readonly VITE_GOOGLE_CLIENT_ID: string | undefined;
  /** The Futbolín server's address (PocketBase). Missing means Firebase alone, whatever the route says. */
  readonly VITE_FUTBOLIN_API: string | undefined;
  /** Which cloud the app syncs with during the move; see `lib/cloudRoute.ts`. Missing means Firebase alone. */
  readonly VITE_CLOUD_ROUTE: string | undefined;
  /** PostHog project key. Missing means no analytics at all. See `analytics/posthog.ts`. */
  readonly VITE_POSTHOG_KEY: string | undefined;
  /** PostHog ingestion host. Missing means US Cloud. */
  readonly VITE_POSTHOG_HOST: string | undefined;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
