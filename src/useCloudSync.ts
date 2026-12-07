import { useCallback, useEffect, useMemo, useState } from "react";
import type { AppDataApi } from "./useAppData";
import { allowsEmail } from "./lib/allowlist";
import type { CloudState } from "./lib/cloudStatus";
import { errorCode } from "./lib/authErrors";
import { maySync } from "./lib/syncConsent";
import { isOwnerEmail } from "./lib/owner";
import {
  ROUTE_OVERRIDE_KEY,
  enginesFor,
  parseRoute,
  resolveRoute,
  type CloudRoute,
  type Engines,
} from "./lib/cloudRoute";
import { compareClouds, type CloudDiff } from "./lib/cloudCompare";
import { useCloudAuth } from "./cloud/auth";
import { ALLOWED_EMAILS, loadCloud } from "./cloud/firebase";
import { applyPlan, subscribeCloud } from "./cloud/firestore";
import { writeProfile } from "./cloud/accounts";
import { applyIslandPlan, subscribeIsland } from "./cloud/pocketbase";
import { connectFutbolinServer, type FutbolinServer } from "./cloud/pocketbaseClient";
import { useSyncEngine, type SyncBackend, type SyncEngine } from "./useSyncEngine";

/**
 * Keeping two devices holding the same roster.
 *
 * This file picks the clouds (`lib/cloudRoute.ts`: Firebase, the Futbolín
 * server, or both during the move) and hands each to the one engine in
 * `useSyncEngine.ts`, which is what the paragraphs below describe.
 *
 * The whole engine is two triggers and one pure function. A local edit and an
 * incoming snapshot both ask `planSync` what the cloud is missing, and both
 * act on the answer, which is almost always "nothing".
 *
 * The second trigger is the one that is easy to leave out and expensive to be
 * without. Firestore writes are blind overwrites, so a device working from a
 * stale view can put an old copy of a player on top of a newer one. Planning
 * on every snapshot means whoever still holds the newer copy notices and puts
 * it straight back, which is what makes this safe without a transaction per
 * record. `lib/syncPlan.ts` carries the argument in full.
 *
 * `localStorage` stays the copy the app actually reads. The cloud is a second
 * home for the same data, never the source of truth, so losing the network at
 * the cancha costs nothing and losing the account costs nothing either.
 *
 * ## What the hook is allowed to claim
 *
 * The state it returns ends up as a word on screen, and one of those words —
 * "sincronizado" — is a promise about a *different device*. So it is never
 * inferred here. It is `cloudStateFrom` reading signals that come from
 * Firestore itself: a snapshot that arrived from the server rather than the
 * offline cache, with nothing of ours still queued behind it. Everything else
 * is `pending`, which is the app saying the honest half — it is on this phone,
 * it is not up there yet.
 *
 * That is a real change in behaviour and the reason for it is worth keeping.
 * The old version reported "synced" after a plan came back empty, and set no
 * state at all during the debounce before a push — so for the first second
 * after every tap the pill showed a cloud tick over a change that had not left
 * the device, and it showed it again against a plan computed on a cached view
 * of the cloud. Both are the sentence somebody relies on when they decide not
 * to check, which is the one sentence that has to be earned.
 */

export type { CloudState };

/** The new server's address, baked into the build; empty means it is not reachable from this build. */
const SERVER_URL = import.meta.env.VITE_FUTBOLIN_API ?? "";

function firebaseMessage(error: unknown): string {
  const code = errorCode(error);
  if (code === "permission-denied") {
    return "Firebase no nos deja guardar con esta cuenta. Revisá las reglas del proyecto.";
  }
  if (code === "unavailable") {
    return "No se llega a la nube ahora mismo. Lo tuyo está guardado igual en este dispositivo.";
  }
  return "Falló la sincronización. Lo tuyo está guardado igual en este dispositivo.";
}

function serverMessage(error: unknown): string {
  const status = typeof error === "object" && error !== null && "status" in error ? error.status : null;
  if (status === 0) {
    return "No se llega al servidor ahora mismo. Lo tuyo está guardado igual en este dispositivo.";
  }
  if (status === 401 || status === 403) {
    return "El servidor no reconoce tu sesión. Volvé a entrar desde Tus datos.";
  }
  return "Falló la sincronización con el servidor. Lo tuyo está guardado igual en este dispositivo.";
}

function readOverride(): string | null {
  try {
    return localStorage.getItem(ROUTE_OVERRIDE_KEY);
  } catch {
    return null;
  }
}

/** Firebase's engine: on while the route includes it and the account may sync. */
function useFirebaseSync(app: AppDataApi, enabled: boolean): SyncEngine {
  const { available, user, loading, gate } = useCloudAuth();
  const allowed = allowsEmail(user?.email, ALLOWED_EMAILS);
  const uid = enabled && user !== null && allowed && maySync(gate) ? user.uid : null;
  const email = user?.email ?? null;
  const name = user?.name ?? "";

  const backend = useMemo<SyncBackend | null>(() => {
    if (uid === null) return null;
    return {
      key: `firebase:${uid}`,
      start: async (onData, onError) => {
        const cloud = await loadCloud();
        if (email !== null) {
          writeProfile(cloud.db, uid, { email, name }).catch((error: unknown) =>
            console.warn("[cloud] profile not written:", error),
          );
        }
        return subscribeCloud(cloud.db, uid, onData, onError);
      },
      apply: async (plan) => {
        const cloud = await loadCloud();
        await applyPlan(cloud.db, uid, plan);
      },
      messageFor: firebaseMessage,
    };
  }, [uid, email, name]);

  const engine = useSyncEngine(app, backend);
  if (!enabled || !available) return { state: { kind: "off" }, remote: null };
  if (loading) return { state: { kind: "connecting" }, remote: null };
  if (user === null) return { state: { kind: "off" }, remote: null };
  if (!allowed) return { state: { kind: "blocked" }, remote: null };
  if (!maySync(gate)) return { state: { kind: "off" }, remote: null };
  return engine;
}

export interface ServerSession {
  /** The client, once loaded; null before the first use or without a server address. */
  server: FutbolinServer | null;
  /** The signed-in account on the new server, or null. */
  owner: string | null;
}

/** The new server's engine: on while the route includes it and somebody is signed in there. */
function useServerSync(app: AppDataApi, enabled: boolean): SyncEngine & ServerSession {
  const [server, setServer] = useState<FutbolinServer | null>(null);
  const [owner, setOwner] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || SERVER_URL === "") return;
    let live = true;
    let stopWatching: (() => void) | null = null;
    connectFutbolinServer(SERVER_URL)
      .then((connected) => {
        if (!live) return;
        setServer(connected);
        setOwner(connected.owner());
        stopWatching = connected.onAuthChange(() => setOwner(connected.owner()));
        connected.refreshSession().catch((error: unknown) => {
          console.warn("[server] session not refreshed:", error);
          setOwner(connected.owner());
        });
      })
      .catch((error: unknown) => console.error("[server] could not load:", error));
    return () => {
      live = false;
      if (stopWatching !== null) stopWatching();
    };
  }, [enabled]);

  const backend = useMemo<SyncBackend | null>(() => {
    if (!enabled || server === null || owner === null) return null;
    return {
      key: `server:${owner}`,
      start: (onData, onError) => subscribeIsland(server.client, onData, onError),
      apply: (plan) => applyIslandPlan(server.client, owner, plan, crypto.subtle),
      messageFor: serverMessage,
    };
  }, [enabled, server, owner]);

  const engine = useSyncEngine(app, backend);
  return { ...engine, server, owner };
}

export interface CloudSync {
  /** What the pill and the warning line show: the trusted cloud's state. */
  state: CloudState;
  route: CloudRoute;
  engines: Engines;
  /** This device's override of the route; only the site owner may set one. */
  override: CloudRoute | null;
  setOverride: (route: CloudRoute | null) => void;
  mayOverride: boolean;
  serverConfigured: boolean;
  firebase: SyncEngine;
  server: SyncEngine & ServerSession;
  /** How the two clouds compare, once both have been read. */
  diff: CloudDiff | null;
}

export function useCloudSync(app: AppDataApi): CloudSync {
  const { user } = useCloudAuth();
  const isOwner = isOwnerEmail(user?.email);
  const [override, setOverrideState] = useState<string | null>(readOverride);

  const setOverride = useCallback((route: CloudRoute | null) => {
    try {
      if (route === null) localStorage.removeItem(ROUTE_OVERRIDE_KEY);
      else localStorage.setItem(ROUTE_OVERRIDE_KEY, route);
    } catch {
      // Storage refused: the override lasts until the tab closes.
    }
    setOverrideState(route);
  }, []);

  const serverConfigured = SERVER_URL !== "";
  const route = resolveRoute({
    build: import.meta.env.VITE_CLOUD_ROUTE,
    override,
    isOwner,
    serverConfigured,
  });
  const engines = enginesFor(route);
  const firebase = useFirebaseSync(app, engines.firebase);
  const server = useServerSync(app, engines.pocketbase);
  const diff =
    firebase.remote !== null && server.remote !== null ? compareClouds(firebase.remote, server.remote) : null;

  return {
    state: engines.primary === "firebase" ? firebase.state : server.state,
    route,
    engines,
    override: isOwner ? parseRoute(override) : null,
    setOverride,
    mayOverride: isOwner && serverConfigured,
    serverConfigured,
    firebase,
    server,
    diff,
  };
}
