import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { describe, it } from "node:test";
import { base32, islandId, ISLAND_ID_LENGTH } from "./islandId.js";

describe("islandId", () => {
  it("matches the server's IslandID (pinned in futbolin-server/fixtures_test.go)", async () => {
    assert.equal(
      await islandId(webcrypto.subtle, "aliceaaaaaaaaaa", "players", "p1"),
      "zi63h3kuoodjimp3qlsnvyk2yi",
    );
  });

  it("changes with the owner, the collection and the key", async () => {
    const base = await islandId(webcrypto.subtle, "u", "players", "k");
    assert.equal(base.length, ISLAND_ID_LENGTH);
    assert.notEqual(base, await islandId(webcrypto.subtle, "v", "players", "k"));
    assert.notEqual(base, await islandId(webcrypto.subtle, "u", "matches", "k"));
    assert.notEqual(base, await islandId(webcrypto.subtle, "u", "players", "l"));
  });

  it("encodes base32 like RFC 4648, lower case, unpadded", () => {
    const text = (s: string): Uint8Array => new TextEncoder().encode(s);
    assert.equal(base32(text("")), "");
    assert.equal(base32(text("f")), "my");
    assert.equal(base32(text("fo")), "mzxq");
    assert.equal(base32(text("foo")), "mzxw6");
    assert.equal(base32(text("foobar")), "mzxw6ytboi");
  });
});
