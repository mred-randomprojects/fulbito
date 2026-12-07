import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { describe, it } from "node:test";
import type { AppData, Player, PlayerId } from "../types.js";
import { RATING_SCALE } from "../types.js";
import { islandId } from "../lib/islandId.js";
import type { BatchRequest } from "../lib/pbSync.js";
import type { SyncPlan } from "../lib/syncPlan.js";
import {
  applyIslandPlan,
  subscribeIsland,
  type IslandClient,
  type IslandView,
  type RowEvent,
  type ServerRow,
  type Stop,
} from "./pocketbase.js";

const subtle = webcrypto.subtle;
const OWNER = "aliceaaaaaaaaaa";

function player(id: string, rating = 60): Player {
  return {
    id: id as PlayerId,
    firstName: id,
    lastName: "",
    nickname: "",
    ratingScale: RATING_SCALE,
    avatar: "",
    rating,
    roleRatings: {},
    attributes: {},
    avoid: [],
    together: [],
    tags: [],
    notes: "",
    updatedAt: "2026-12-07T00:00:00.000Z",
  };
}

function plan(overrides: Partial<SyncPlan> = {}): SyncPlan {
  return {
    putPlayers: [],
    putMatches: [],
    putTeams: [],
    dropPlayers: [],
    dropMatches: [],
    dropTeams: [],
    tombstones: null,
    ...overrides,
  };
}

/**
 * A server in memory that speaks the four calls of `IslandClient`: lists,
 * realtime events, the connect event, and `/api/batch` with PUT upserts and
 * DELETEs, all or nothing, like PocketBase.
 */
class FakeServer {
  readonly tables = new Map<string, Map<string, ServerRow>>();
  readonly listeners = new Map<string, Set<(event: RowEvent) => void>>();
  readonly connectListeners = new Set<(data: unknown) => void>();
  /** Set to hold every list until it is released, to put events "in flight". */
  hold: Promise<void> | null = null;
  failLists = false;
  batches: BatchRequest[][] = [];

  table(name: string): Map<string, ServerRow> {
    let table = this.tables.get(name);
    if (table === undefined) {
      table = new Map();
      this.tables.set(name, table);
    }
    return table;
  }

  /** A change made by another device: stored, and announced. */
  write(collection: string, row: ServerRow): void {
    const action = this.table(collection).has(row.id) ? "update" : "create";
    this.table(collection).set(row.id, row);
    this.announce(collection, { action, record: row });
  }

  remove(collection: string, id: string): void {
    const row = this.table(collection).get(id);
    if (row === undefined) return;
    this.table(collection).delete(id);
    this.announce(collection, { action: "delete", record: row });
  }

  announce(collection: string, event: RowEvent): void {
    for (const listener of this.listeners.get(collection) ?? []) listener(event);
  }

  reconnect(): void {
    for (const listener of this.connectListeners) listener({ clientId: "x" });
  }

  client(): IslandClient {
    return {
      collection: (name) => ({
        getFullList: async () => {
          if (this.failLists) throw new Error("server down");
          const snapshot = [...this.table(name).values()];
          if (this.hold !== null) await this.hold;
          return snapshot;
        },
        subscribe: async (topic, callback) => {
          assert.equal(topic, "*");
          const set = this.listeners.get(name) ?? new Set();
          set.add(callback);
          this.listeners.set(name, set);
          const stop: Stop = async () => {
            set.delete(callback);
          };
          return stop;
        },
      }),
      realtime: {
        subscribe: async (topic, callback) => {
          assert.equal(topic, "PB_CONNECT");
          this.connectListeners.add(callback);
          return async () => {
            this.connectListeners.delete(callback);
          };
        },
      },
      send: async (path, options) => {
        assert.equal(path, "/api/batch");
        const requests = options.body.requests;
        // All or nothing: refuse the whole batch if any delete misses.
        for (const request of requests) {
          if (request.method === "DELETE") {
            const [, , , collection, , id] = request.url.split("/");
            if (collection === undefined || id === undefined || !this.table(collection).has(id)) {
              throw new Error(`404 ${request.url}`);
            }
          }
        }
        this.batches.push(requests);
        for (const request of requests) {
          const collection = request.url.split("/")[3] ?? "";
          if (request.method === "PUT") this.write(collection, { id: request.body.id, body: request.body.body });
          else this.remove(collection, request.url.split("/")[5] ?? "");
        }
        return requests.map(() => ({ status: 200 }));
      },
    };
  }
}

const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

interface Watch {
  stop: Stop;
  latest: () => AppData | undefined;
  views: IslandView[];
  errors: unknown[];
  reports: () => number;
}

async function watch(server: FakeServer): Promise<Watch> {
  let latest: AppData | undefined;
  let reports = 0;
  const views: IslandView[] = [];
  const errors: unknown[] = [];
  const stop = await subscribeIsland(
    server.client(),
    (data, view) => {
      latest = data;
      reports += 1;
      views.push(view);
    },
    (error) => errors.push(error),
    0,
  );
  await tick();
  return { stop, latest: () => latest, views, errors, reports: () => reports };
}

async function row(collection: string, body: { id: string }): Promise<ServerRow> {
  return { id: await islandId(subtle, OWNER, collection, body.id), body };
}

describe("subscribeIsland", () => {
  it("reports the server's rows as the app's data once loaded", async () => {
    const server = new FakeServer();
    server.write("players", await row("players", player("p1", 72)));
    server.write("tombstones", {
      id: await islandId(subtle, OWNER, "tombstones", "tombstones"),
      body: { deletedPlayers: [{ id: "gone", deletedAt: "2026-12-06T00:00:00.000Z" }] },
    });
    const w = await watch(server);
    assert.equal(w.latest()?.players[0]?.rating, 72);
    assert.equal(w.latest()?.deletedPlayers[0]?.id, "gone");
    assert.deepEqual(w.views.at(-1), { fromServer: true, pendingWrites: false });
    await w.stop();
  });

  it("reports nothing before the first load, and an empty island as empty", async () => {
    const server = new FakeServer();
    server.hold = new Promise(() => undefined);
    const held = await watch(server);
    assert.equal(held.reports(), 0, "reported before the server answered");
    await held.stop();

    const empty = await watch(new FakeServer());
    assert.deepEqual(empty.latest()?.players, []);
    await empty.stop();
  });

  it("follows another device's changes live", async () => {
    const server = new FakeServer();
    const w = await watch(server);
    server.write("players", await row("players", player("p2", 55)));
    await tick();
    assert.deepEqual(w.latest()?.players.map((p) => p.id), ["p2"]);
    server.remove("players", await islandId(subtle, OWNER, "players", "p2"));
    await tick();
    assert.deepEqual(w.latest()?.players, []);
    await w.stop();
  });

  it("a list read before an event never undoes that event", async () => {
    const server = new FakeServer();
    server.write("players", await row("players", player("old")));
    let release: () => void = () => undefined;
    server.hold = new Promise((resolve) => {
      release = resolve;
    });
    const w = await watch(server);
    // While the lists are in flight: "old" is deleted and "new" arrives.
    server.remove("players", await islandId(subtle, OWNER, "players", "old"));
    server.write("players", await row("players", player("new")));
    server.hold = null;
    release();
    await tick();
    assert.deepEqual(w.latest()?.players.map((p) => p.id), ["new"]);
    await w.stop();
  });

  it("loads again after a reconnect, catching what happened while it was down", async () => {
    const server = new FakeServer();
    const w = await watch(server);
    // Written while disconnected: stored, never announced.
    const missed = await row("players", player("missed"));
    server.table("players").set(missed.id, missed);
    await tick();
    assert.deepEqual(w.latest()?.players, []);
    server.reconnect();
    await tick();
    assert.deepEqual(w.latest()?.players.map((p) => p.id), ["missed"]);
    await w.stop();
  });

  it("hands a failed load to onError", async () => {
    const server = new FakeServer();
    server.failLists = true;
    const w = await watch(server);
    assert.equal(w.errors.length, 1);
    assert.equal(w.reports(), 0);
    await w.stop();
  });

  it("stops: no more reports, and every subscription is released", async () => {
    const server = new FakeServer();
    const w = await watch(server);
    const before = w.reports();
    await w.stop();
    server.write("players", await row("players", player("late")));
    server.reconnect();
    await tick();
    assert.equal(w.reports(), before);
    for (const set of server.listeners.values()) assert.equal(set.size, 0);
    assert.equal(server.connectListeners.size, 0);
  });
});

describe("applyIslandPlan", () => {
  it("writes a plan that another device then sees", async () => {
    const server = new FakeServer();
    const other = await watch(server);
    await applyIslandPlan(server.client(), OWNER, plan({ putPlayers: [player("p1", 80)] }), subtle);
    await tick();
    assert.equal(other.latest()?.players[0]?.rating, 80);
    const [request] = server.batches[0] ?? [];
    assert.equal(request?.method, "PUT");
    assert.equal(request?.url, "/api/collections/players/records");
    await other.stop();
  });

  it("sends nothing for an empty plan", async () => {
    const server = new FakeServer();
    await applyIslandPlan(server.client(), OWNER, plan(), subtle);
    assert.deepEqual(server.batches, []);
  });

  it("stops at a refused batch and rejects, so the caller can plan again", async () => {
    const server = new FakeServer();
    const players = Array.from({ length: 51 }, (_, i) => player(`p${i}`));
    // First batch: 50 upserts. Second: one upsert and a delete of a row that is not there.
    await assert.rejects(
      applyIslandPlan(server.client(), OWNER, plan({ putPlayers: players, dropTeams: ["missing"] }), subtle),
    );
    assert.equal(server.batches.length, 1);
    assert.equal(server.table("players").size, 50);
  });
});
