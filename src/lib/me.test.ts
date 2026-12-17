import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeAppData, type PlayerId } from "../types.js";
import { findMe, frequentTeammates, pickMe, withoutMe } from "./me.js";
import type { PlayedMatch } from "./stats.js";

const id = (s: string) => s as PlayerId;

describe("findMe", () => {
  it("is nobody until somebody is picked", () => {
    assert.equal(findMe([{ id: id("a") }, { id: id("b") }]), null);
  });

  it("takes the latest pick when a merge left two", () => {
    const players = [
      { id: id("a"), me: "2026-12-01T10:00:00.000Z" },
      { id: id("b"), me: "2026-12-17T10:00:00.000Z" },
    ];
    assert.equal(findMe(players)?.id, "b");
  });

  it("ignores an empty mark", () => {
    assert.equal(findMe([{ id: id("a"), me: "" }]), null);
  });
});

describe("pickMe", () => {
  const now = "2026-12-17T12:00:00.000Z";

  it("marks the new one and takes the mark off the old one, and touches nobody else", () => {
    const players = [
      { id: id("a"), me: "2026-12-01T00:00:00.000Z" },
      { id: id("b") },
      { id: id("c") },
    ];
    const changed = pickMe(players, id("b"), now);
    assert.deepEqual(changed, [{ id: "a" }, { id: "b", me: now }]);
    assert.equal("me" in changed[0], false, "the key goes, never undefined");
  });

  it("clears everybody on null", () => {
    const changed = pickMe([{ id: id("a"), me: now }, { id: id("b") }], null, now);
    assert.deepEqual(changed, [{ id: "a" }]);
  });

  it("withoutMe leaves the rest of the record alone", () => {
    assert.deepEqual(withoutMe({ id: id("a"), me: now, avatar: "x" }), { id: "a", avatar: "x" });
  });
});

describe("Player.me through normalizeAppData", () => {
  it("survives the door, and is absent when unset", () => {
    const data = normalizeAppData({
      players: [
        { id: "a", firstName: "Max", me: "2026-12-17T12:00:00.000Z" },
        { id: "b", firstName: "Juan" },
      ],
    });
    assert.equal(data.players[0].me, "2026-12-17T12:00:00.000Z");
    assert.equal("me" in data.players[1], false);
  });
});

describe("frequentTeammates", () => {
  const match = (
    matchId: string,
    a: string[],
    b: string[],
    result: { goalsA: number; goalsB: number } | null,
  ): PlayedMatch => ({
    id: matchId,
    date: "2026-12-01",
    lineupA: a.map(id),
    lineupB: b.map(id),
    result,
  });

  it("counts shared sides with a result, most games first, then most wins", () => {
    const matches = [
      match("1", ["me", "x", "y"], ["z"], { goalsA: 3, goalsB: 1 }),
      match("2", ["z"], ["me", "y", "x"], { goalsA: 2, goalsB: 0 }),
      match("3", ["me", "y"], ["x"], { goalsA: 1, goalsB: 0 }),
      match("4", ["me", "z"], ["x"], null),
    ];
    assert.deepEqual(frequentTeammates(matches, id("me")), [
      { id: "y", games: 3, won: 2 },
      { id: "x", games: 2, won: 1 },
    ]);
  });

  it("skips games they missed or that list them on both sides", () => {
    const matches = [
      match("1", ["x", "y"], ["z"], { goalsA: 1, goalsB: 1 }),
      match("2", ["me", "x"], ["me"], { goalsA: 1, goalsB: 0 }),
    ];
    assert.deepEqual(frequentTeammates(matches, id("me")), []);
  });

  it("counts a teammate once per game and honours the limit", () => {
    const matches = [match("1", ["me", "x", "x", "y", "z"], [], { goalsA: 0, goalsB: 0 })];
    const mates = frequentTeammates(matches, id("me"), 2);
    assert.deepEqual(mates, [
      { id: "x", games: 1, won: 0 },
      { id: "y", games: 1, won: 0 },
    ]);
  });
});
