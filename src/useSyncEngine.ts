import { useCallback, useEffect, useRef, useState } from "react";
import type { AppData } from "./types";
import type { AppDataApi } from "./useAppData";
import { browserClock } from "./lib/browserClock";
import { isEmptyPlan, planSync, type SyncPlan } from "./lib/syncPlan";
import { cloudStateFrom, retryDelay, type CloudState } from "./lib/cloudStatus";

/**
 * The sync engine, for any cloud. It used to be Firestore's alone; it is the
 * same engine with the cloud handed in, so Firestore and the Futbolín server
 * can run side by side during the move, each reconciled against the one local
 * copy (`agent-docs/player-profiles.md`, "Both at once, then one").
 *
 * Two triggers and one pure function, as before: a local edit or a cloud
 * snapshot runs `planSync`, and almost every run writes nothing. The local
 * copy is the source of truth, so nothing sent while offline needs a queue of
 * its own: the next plan against the cloud finds whatever is missing.
 */

/** What a snapshot says about itself (Firestore's metadata; the new server is always `fromServer`). */
export interface CloudView {
  fromServer: boolean;
  pendingWrites: boolean;
}

export interface SyncBackend {
  /** Changes when the account changes; the engine starts over on a new one. */
  key: string;
  start(
    onData: (remote: AppData, view: CloudView) => void,
    onError: (error: unknown) => void,
  ): Promise<() => void>;
  apply(plan: SyncPlan): Promise<void>;
  messageFor(error: unknown): string;
}

export interface SyncEngine {
  state: CloudState;
  /** The cloud's copy as last seen, for comparing two clouds. */
  remote: AppData | null;
}

const PUSH_DEBOUNCE = 900;

const UNSEEN: CloudView = { fromServer: false, pendingWrites: false };

function isOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine;
}

export function useSyncEngine(app: AppDataApi, backend: SyncBackend | null): SyncEngine {
  const [syncState, setSyncState] = useState<CloudState>({ kind: "connecting" });
  const [remoteCopy, setRemoteCopy] = useState<AppData | null>(null);
  const key = backend?.key ?? null;

  const seen = useRef<AppData | null>(null);
  const view = useRef<CloudView>(UNSEEN);
  const backendRef = useRef<SyncBackend | null>(backend);
  backendRef.current = backend;
  const live = useRef<string | null>(null);
  const timer = useRef<number | null>(null);
  const writing = useRef(false);
  const again = useRef(false);
  const failure = useRef<string | null>(null);
  const attempt = useRef(0);
  const retry = useRef<number | null>(null);
  const appRef = useRef(app);
  appRef.current = app;

  const evaluate = useCallback(() => {
    const remote = seen.current;
    const plan = remote === null ? null : planSync(appRef.current.getData(), remote);
    const state = cloudStateFrom({
      connected: remote !== null,
      writing: writing.current,
      planEmpty: plan !== null && isEmptyPlan(plan),
      fromServer: view.current.fromServer,
      pendingWrites: view.current.pendingWrites,
      error: failure.current,
      online: isOnline(),
    });
    if (state.kind === "synced") {
      failure.current = null;
      attempt.current = 0;
    }
    setSyncState(state);
  }, []);

  const pushRef = useRef<() => void>(() => {});

  const push = useCallback(async () => {
    const cloud = backendRef.current;
    const remote = seen.current;
    if (cloud === null || live.current === null || remote === null) return;
    if (writing.current) {
      again.current = true;
      return;
    }
    const plan = planSync(appRef.current.getData(), remote);
    if (isEmptyPlan(plan)) {
      evaluate();
      return;
    }
    writing.current = true;
    evaluate();
    try {
      await cloud.apply(plan);
      failure.current = null;
      attempt.current = 0;
    } catch (error) {
      console.error("[cloud] upload failed:", error);
      failure.current = cloud.messageFor(error);
      if (retry.current !== null) browserClock.clearTimeout(retry.current);
      retry.current = browserClock.setTimeout(() => {
        retry.current = null;
        pushRef.current();
      }, retryDelay(attempt.current));
      attempt.current += 1;
    } finally {
      writing.current = false;
      evaluate();
      if (again.current) {
        again.current = false;
        void push();
      }
    }
  }, [evaluate]);
  pushRef.current = () => void push();

  const schedulePush = useCallback(() => {
    evaluate();
    if (timer.current !== null) return;
    timer.current = browserClock.setTimeout(() => {
      timer.current = null;
      pushRef.current();
    }, PUSH_DEBOUNCE);
  }, [evaluate]);

  useEffect(() => {
    const cloud = backendRef.current;
    if (key === null || cloud === null) return;
    let running = true;
    let stop: (() => void) | null = null;
    live.current = key;
    setSyncState({ kind: "connecting" });
    cloud
      .start(
        (remote, snapshot) => {
          if (!running) return;
          seen.current = remote;
          view.current = snapshot;
          setRemoteCopy(remote);
          appRef.current.mergeRemote(remote);
          schedulePush();
        },
        (error) => {
          console.error("[cloud] subscription failed:", error);
          failure.current = cloud.messageFor(error);
          evaluate();
        },
      )
      .then((unsubscribe) => {
        if (running) stop = unsubscribe;
        else unsubscribe();
      })
      .catch((error: unknown) => {
        console.error("[cloud] could not start:", error);
        if (!running) return;
        failure.current = cloud.messageFor(error);
        evaluate();
      });
    return () => {
      running = false;
      live.current = null;
      if (stop !== null) stop();
      if (timer.current !== null) browserClock.clearTimeout(timer.current);
      if (retry.current !== null) browserClock.clearTimeout(retry.current);
      timer.current = null;
      retry.current = null;
      seen.current = null;
      view.current = UNSEEN;
      writing.current = false;
      again.current = false;
      failure.current = null;
      attempt.current = 0;
      setRemoteCopy(null);
    };
  }, [key, schedulePush, evaluate]);

  useEffect(() => {
    if (key === null) return;
    schedulePush();
  }, [app.data, key, schedulePush]);

  // Losing the network changes what the pill should say; getting it back is
  // the moment to send what piled up.
  useEffect(() => {
    if (key === null || typeof window === "undefined") return;
    const offline = (): void => evaluate();
    const online = (): void => schedulePush();
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, [key, evaluate, schedulePush]);

  return { state: key === null ? { kind: "off" } : syncState, remote: key === null ? null : remoteCopy };
}
