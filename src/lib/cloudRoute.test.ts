import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AppData, Player, PlayerId } from "../types.js";
import { EMPTY_APP_DATA, RATING_SCALE } from "../types.js";
import { CLOUD_ROUTES, enginesFor, parseRoute, resolveRoute } from "./cloudRoute.js";
import { cloudsAgree, compareClouds } from "./cloudCompare.js";

const BASE = { build: undefined, override: null, isOwner: false, serverConfigured: true };

describe("resolveRoute", () => {
  it("is Firebase alone unless told otherwise", () => {
    assert.equal(resolveRoute(BASE), "firebase");
  });

  it("follows the build setting for everybody", () => {
    assert.equal(resolveRoute({ ...BASE, build: "both-firebase-first" }), "both-firebase-first");
  });

  it("lets the site owner override it on one device, and nobody else", () => {
    assert.equal(resolveRoute({ ...BASE, override: "pocketbase", isOwner: true }), "pocketbase");
    assert.equal(resolveRoute({ ...BASE, override: "pocketbase", isOwner: false }), "firebase");
  });

  it("ignores an unreadable setting or override", () => {
    assert.equal(resolveRoute({ ...BASE, build: "mongo" }), "firebase");
    assert.equal(resolveRoute({ ...BASE, build: "pocketbase", override: "x", isOwner: true }), "pocketbase");
  });

  it("falls back to Firebase alone when the build has no server address", () => {
    assert.equal(
      resolveRoute({ ...BASE, build: "pocketbase", override: "pocketbase", isOwner: true, serverConfigured: false }),
      "firebase",
    );
  });

  it("reads every route it names", () => {
    for (const route of CLOUD_ROUTES) assert.equal(parseRoute(` ${route} `), route);
  });
});

describe("enginesFor", () => {
  it("runs both clouds in the two middle stages, and trusts one of them", () => {
    assert.deepEqual(enginesFor("firebase"), { firebase: true, pocketbase: false, primary: "firebase" });
    assert.deepEqual(enginesFor("both-firebase-first"), { firebase: true, pocketbase: true, primary: "firebase" });
    assert.deepEqual(enginesFor("both-pocketbase-first"), { firebase: true, pocketbase: true, primary: "pocketbase" });
    assert.deepEqual(enginesFor("pocketbase"), { firebase: false, pocketbase: true, primary: "pocketbase" });
  });
});

function player(id: string, updatedAt: string): Player {
  return {
    id: id as PlayerId,
    firstName: id,
    lastName: "",
    nickname: "",
    ratingScale: RATING_SCALE,
    avatar: "",
    rating: 60,
    roleRatings: {},
    attributes: {},
    avoid: [],
    together: [],
    tags: [],
    notes: "",
    updatedAt,
  };
}

function data(overrides: Partial<AppData>): AppData {
  return { ...EMPTY_APP_DATA, ...overrides };
}

describe("compareClouds", () => {
  const T1 = "2026-12-07T10:00:00.000Z";
  const T2 = "2026-12-07T11:00:00.000Z";

  it("agrees when both hold the same versions", () => {
    const one = data({ players: [player("a", T1)], deletedPlayers: [{ id: "x", deletedAt: T1 }] });
    const diff = compareClouds(one, one);
    assert.deepEqual(diff, { same: 2, onlyFirst: 0, onlySecond: 0 });
    assert.equal(cloudsAgree(diff), true);
  });

  it("counts a record in another version on both sides", () => {
    const diff = compareClouds(data({ players: [player("a", T1)] }), data({ players: [player("a", T2)] }));
    assert.deepEqual(diff, { same: 0, onlyFirst: 1, onlySecond: 1 });
    assert.equal(cloudsAgree(diff), false);
  });

  it("counts what only one side holds, tombstones included", () => {
    const diff = compareClouds(
      data({ players: [player("a", T1)] }),
      data({ players: [player("a", T1)], deletedMatches: [{ id: "m", deletedAt: T1 }] }),
    );
    assert.deepEqual(diff, { same: 1, onlyFirst: 0, onlySecond: 1 });
  });
});
