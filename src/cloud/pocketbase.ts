/**
 * The transport between the app and the Futbolín server (PocketBase): the
 * owner's island read live, and sync plans written to it.
 *
 * The server is typed structurally (`IslandClient`, the four calls this needs),
 * so the logic here runs in plain Node against a fake server in the tests;
 * `pocketbaseClient.ts` builds the real one from the official SDK. What a plan
 * becomes on the wire and how rows become `AppData` is `lib/pbSync.ts`.
 *
 * Not wired yet: `useCloudSync` still talks to Firestore. See
 * `agent-docs/player-profiles.md` for the switch, including the period when
 * both run side by side.
 */
import type { AppData } from "../types.js";
import type { Digester } from "../lib/islandId.js";
import {
  MATCHES,
  PLAYERS,
  TEAMS,
  TOMBSTONES,
  planToBatches,
  snapshotToAppData,
  type BatchRequest,
} from "../lib/pbSync.js";
import type { SyncPlan } from "../lib/syncPlan.js";

/** One row as the server sends it. */
export interface ServerRow {
  id: string;
  body: unknown;
}

/** A realtime event: `create`, `update` or `delete`, and the row it is about. */
export interface RowEvent {
  action: string;
  record: ServerRow;
}

export type Stop = () => Promise<void>;

export interface IslandCollection {
  getFullList(options: { batch: number; requestKey: string | null }): Promise<ServerRow[]>;
  subscribe(topic: string, callback: (event: RowEvent) => void): Promise<Stop>;
}

/** The part of the PocketBase SDK client this transport uses. */
export interface IslandClient {
  collection(name: string): IslandCollection;
  realtime: {
    subscribe(topic: string, callback: (data: unknown) => void): Promise<Stop>;
  };
  send(path: string, options: { method: "POST"; body: { requests: BatchRequest[] } }): Promise<unknown>;
}

/** Same shape as the Firestore engine's `CloudView`, so `useCloudSync` can take either. */
export interface IslandView {
  /** The data reflects the server, not a guess. */
  fromServer: boolean;
  /** Writes this device sent that the server has not acknowledged yet. */
  pendingWrites: boolean;
}

const COLLECTIONS = [PLAYERS, MATCHES, TEAMS, TOMBSTONES] as const;

/** Bursts of events (one batch is many rows) are reported once. */
const SETTLE_MS = 60;

/** Rows per page when loading a collection whole. */
const PAGE = 500;

/**
 * Reads the signed-in owner's island and keeps it live: the four collections
 * are loaded whole, then followed by realtime events, and loaded again after
 * every reconnect, since events sent while the connection was down are lost.
 * The server's rules return only the owner's own rows, so there is no filter
 * here to get wrong.
 *
 * An event that arrives while a load is in flight wins over that load: the
 * list was read before the event happened.
 */
export async function subscribeIsland(
  client: IslandClient,
  onData: (data: AppData, view: IslandView) => void,
  onError: (error: unknown) => void,
  settleMs: number = SETTLE_MS,
): Promise<Stop> {
  const rows = new Map<string, Map<string, ServerRow>>(COLLECTIONS.map((name) => [name, new Map()]));
  const touched = new Set<string>();
  let loading = false;
  let loaded = false;
  let stopped = false;
  let settling: ReturnType<typeof setTimeout> | null = null;
  let chain: Promise<void> = Promise.resolve();

  function table(name: string): Map<string, ServerRow> {
    const found = rows.get(name);
    if (found === undefined) throw new Error(`unknown collection ${name}`);
    return found;
  }

  function report(): void {
    settling = null;
    if (stopped) return;
    const [tombstones] = table(TOMBSTONES).values();
    onData(
      snapshotToAppData({
        players: [...table(PLAYERS).values()],
        matches: [...table(MATCHES).values()],
        teams: [...table(TEAMS).values()],
        tombstones: tombstones ?? null,
      }),
      { fromServer: true, pendingWrites: false },
    );
  }

  function emit(): void {
    if (!loaded || stopped) return;
    if (settling !== null) clearTimeout(settling);
    settling = setTimeout(report, settleMs);
  }

  function follow(name: string): (event: RowEvent) => void {
    return (event) => {
      if (stopped) return;
      if (loading) touched.add(`${name}/${event.record.id}`);
      if (event.action === "delete") table(name).delete(event.record.id);
      else table(name).set(event.record.id, event.record);
      emit();
    };
  }

  async function load(): Promise<void> {
    loading = true;
    touched.clear();
    try {
      const lists = await Promise.all(
        COLLECTIONS.map((name) => client.collection(name).getFullList({ batch: PAGE, requestKey: null })),
      );
      COLLECTIONS.forEach((name, index) => {
        const current = table(name);
        const fetched = new Map((lists[index] ?? []).map((row) => [row.id, row]));
        for (const id of [...current.keys()]) {
          if (!fetched.has(id) && !touched.has(`${name}/${id}`)) current.delete(id);
        }
        for (const [id, row] of fetched) {
          if (!touched.has(`${name}/${id}`)) current.set(id, row);
        }
      });
    } finally {
      loading = false;
    }
    loaded = true;
    emit();
  }

  function reload(): void {
    chain = chain.then(load).catch((error: unknown) => {
      if (!stopped) onError(error);
    });
  }

  const stops: Stop[] = [];
  try {
    for (const name of COLLECTIONS) stops.push(await client.collection(name).subscribe("*", follow(name)));
    // Every (re)connect after the first load: whatever happened while the
    // connection was down never arrived as an event.
    stops.push(
      await client.realtime.subscribe("PB_CONNECT", () => {
        if (loaded && !stopped) reload();
      }),
    );
  } catch (error) {
    await Promise.all(stops.map((stop) => stop()));
    throw error;
  }
  reload();

  return async () => {
    stopped = true;
    if (settling !== null) clearTimeout(settling);
    await Promise.all(stops.map((stop) => stop()));
  };
}

/**
 * Writes a sync plan: one `/api/batch` call per batch, in order, each atomic
 * on the server. Resolves when every batch was accepted; a refused batch
 * rejects, and the batches after it are not sent.
 */
export async function applyIslandPlan(
  client: IslandClient,
  owner: string,
  plan: SyncPlan,
  subtle: Digester,
): Promise<void> {
  for (const requests of await planToBatches(plan, owner, subtle)) {
    await client.send("/api/batch", { method: "POST", body: { requests } });
  }
}
