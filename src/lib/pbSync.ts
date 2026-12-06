/**
 * The owner's island on the Futbolín server (PocketBase), as plain data: how a
 * `SyncPlan` becomes batch requests, and how the server's rows become an
 * `AppData` again. The transport (fetch, realtime) lives in `src/cloud/`; this
 * module only decides, so it is tested without a server.
 *
 * Shapes mirror `futbolin-server`: collections `players`, `matches`, `teams`
 * and `tombstones`; a row is `{ id, owner, key, body }`, where `key` is the
 * record's own id, `body` the record exactly as the app stores it, and `id`
 * is `islandId(owner, collection, key)`.
 */
import { normalizeAppData, type AppData } from "../types.js";
import { islandId, type Digester } from "./islandId.js";
import type { SyncPlan } from "./syncPlan.js";

export const PLAYERS = "players";
export const MATCHES = "matches";
export const TEAMS = "teams";
export const TOMBSTONES = "tombstones";
/** The fixed key of the one tombstones row per owner (server: `TombstonesKey`). */
export const TOMBSTONES_KEY = "tombstones";

/** The server's `Batch.MaxRequests` (migration `1765000000_island.go`). */
export const BATCH_LIMIT = 50;

export interface IslandRow {
  id: string;
  owner: string;
  key: string;
  body: unknown;
}

export type BatchRequest =
  | { method: "PUT"; url: string; body: IslandRow }
  | { method: "DELETE"; url: string };

function recordsUrl(collection: string): string {
  return `/api/collections/${collection}/records`;
}

async function put(
  subtle: Digester,
  owner: string,
  collection: string,
  key: string,
  body: unknown,
): Promise<BatchRequest> {
  const id = await islandId(subtle, owner, collection, key);
  return { method: "PUT", url: recordsUrl(collection), body: { id, owner, key, body } };
}

async function drop(
  subtle: Digester,
  owner: string,
  collection: string,
  key: string,
): Promise<BatchRequest> {
  const id = await islandId(subtle, owner, collection, key);
  return { method: "DELETE", url: `${recordsUrl(collection)}/${id}` };
}

/**
 * The plan as batches of at most `BATCH_LIMIT` requests, in order: each batch
 * is atomic on the server, the sequence is not — the same bargain the
 * Firestore engine made with its 400-write batches. A PUT is an upsert, so no
 * device needs to know whether a row exists. A DELETE of a row somebody else
 * already deleted fails its batch; the next snapshot plans without it.
 */
export async function planToBatches(
  plan: SyncPlan,
  owner: string,
  subtle: Digester,
): Promise<BatchRequest[][]> {
  const requests: BatchRequest[] = [];
  for (const player of plan.putPlayers) requests.push(await put(subtle, owner, PLAYERS, player.id, { ...player }));
  for (const match of plan.putMatches) requests.push(await put(subtle, owner, MATCHES, match.id, { ...match }));
  for (const team of plan.putTeams) requests.push(await put(subtle, owner, TEAMS, team.id, { ...team }));
  for (const id of plan.dropPlayers) requests.push(await drop(subtle, owner, PLAYERS, id));
  for (const id of plan.dropMatches) requests.push(await drop(subtle, owner, MATCHES, id));
  for (const id of plan.dropTeams) requests.push(await drop(subtle, owner, TEAMS, id));
  if (plan.tombstones !== null) {
    const book = plan.tombstones;
    requests.push(
      await put(subtle, owner, TOMBSTONES, TOMBSTONES_KEY, {
        deletedPlayers: book.deletedPlayers,
        deletedMatches: book.deletedMatches,
        deletedTeams: book.deletedTeams,
      }),
    );
  }
  const batches: BatchRequest[][] = [];
  for (let i = 0; i < requests.length; i += BATCH_LIMIT) batches.push(requests.slice(i, i + BATCH_LIMIT));
  return batches;
}

/** What the server holds for one owner, as the rows' bodies. */
export interface IslandSnapshot {
  players: readonly { body: unknown }[];
  matches: readonly { body: unknown }[];
  teams: readonly { body: unknown }[];
  tombstones: { body: unknown } | null;
}

function field(body: unknown, name: string): unknown {
  if (typeof body !== "object" || body === null) return [];
  return name in body ? (body as Record<string, unknown>)[name] : [];
}

/** The rows back into the app's data, through the same door as everything else. */
export function snapshotToAppData(snapshot: IslandSnapshot): AppData {
  const tomb = snapshot.tombstones?.body ?? null;
  return normalizeAppData({
    players: snapshot.players.map((row) => row.body),
    matches: snapshot.matches.map((row) => row.body),
    teams: snapshot.teams.map((row) => row.body),
    deletedPlayers: field(tomb, "deletedPlayers"),
    deletedMatches: field(tomb, "deletedMatches"),
    deletedTeams: field(tomb, "deletedTeams"),
  });
}
