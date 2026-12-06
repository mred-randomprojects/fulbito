import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { describe, it } from "node:test";
import type { Player, PlayerId } from "../types.js";
import { RATING_SCALE } from "../types.js";
import { islandId } from "./islandId.js";
import { BATCH_LIMIT, planToBatches, snapshotToAppData, type BatchRequest } from "./pbSync.js";
import type { SyncPlan } from "./syncPlan.js";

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
    updatedAt: "2026-12-06T00:00:00.000Z",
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

describe("planToBatches", () => {
  it("writes nothing for an empty plan", async () => {
    assert.deepEqual(await planToBatches(plan(), OWNER, subtle), []);
  });

  it("upserts a record under the row id the server will accept", async () => {
    const [[request]] = await planToBatches(plan({ putPlayers: [player("p1")] }), OWNER, subtle);
    assert.equal(request?.method, "PUT");
    assert.equal(request?.url, "/api/collections/players/records");
    if (request?.method !== "PUT") return;
    assert.equal(request.body.id, "zi63h3kuoodjimp3qlsnvyk2yi");
    assert.equal(request.body.owner, OWNER);
    assert.equal(request.body.key, "p1");
    assert.deepEqual(request.body.body, player("p1"));
  });

  it("deletes by the same row id", async () => {
    const [[request]] = await planToBatches(plan({ dropMatches: ["m1"] }), OWNER, subtle);
    assert.deepEqual(request, {
      method: "DELETE",
      url: `/api/collections/matches/records/${await islandId(subtle, OWNER, "matches", "m1")}`,
    });
  });

  it("keeps the tombstones in their one row", async () => {
    const book = { deletedPlayers: [{ id: "x", deletedAt: "2026-12-06T00:00:00.000Z" }], deletedMatches: [], deletedTeams: [] };
    const [[request]] = await planToBatches(plan({ tombstones: book }), OWNER, subtle);
    if (request?.method !== "PUT") return assert.fail("expected an upsert");
    assert.equal(request.body.key, "tombstones");
    assert.equal(request.body.id, await islandId(subtle, OWNER, "tombstones", "tombstones"));
    assert.deepEqual(request.body.body, book);
  });

  it("splits a big plan into batches the server accepts, in order", async () => {
    const players = Array.from({ length: BATCH_LIMIT + 3 }, (_, i) => player(`p${i}`));
    const batches = await planToBatches(plan({ putPlayers: players, dropTeams: ["t1"] }), OWNER, subtle);
    assert.deepEqual(batches.map((batch) => batch.length), [BATCH_LIMIT, 4]);
    const last: BatchRequest | undefined = batches[1]?.[3];
    assert.equal(last?.method, "DELETE");
  });
});

describe("snapshotToAppData", () => {
  it("reads the rows' bodies back through normalizeAppData", () => {
    const data = snapshotToAppData({
      players: [{ body: player("p1", 72) }],
      matches: [],
      teams: [],
      tombstones: { body: { deletedPlayers: [{ id: "gone", deletedAt: "2026-12-05T00:00:00.000Z" }] } },
    });
    assert.equal(data.players.length, 1);
    assert.equal(data.players[0]?.rating, 72);
    assert.equal(data.deletedPlayers[0]?.id, "gone");
  });

  it("survives a missing or malformed tombstones row", () => {
    for (const tombstones of [null, { body: null }, { body: "nonsense" }]) {
      const data = snapshotToAppData({ players: [], matches: [], teams: [], tombstones });
      assert.deepEqual(data.deletedPlayers, []);
    }
  });
});
