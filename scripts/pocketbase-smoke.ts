/**
 * The PocketBase transport (`src/cloud/pocketbase.ts`) against a real Futbolín
 * server running on this machine — the check `npm test` cannot make, because
 * the server's code lives in the private `futbolin-server` repo, and because
 * this public repo's CI must not print a server's output. Run it by hand:
 *
 *   npm run smoke:pocketbase              # server checkout in ../futbolin-server
 *   FUTBOLIN_SERVER_DIR=… npm run smoke:pocketbase
 *
 * It builds the server, starts it on a free local port with a throwaway data
 * directory, makes two accounts as a local superuser (no Google, no mail), and
 * then plays two devices of one owner and a stranger through the transport.
 * Everything it made is deleted at the end.
 */
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { randomBytes, webcrypto } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import PocketBase from "pocketbase";
import { applyIslandPlan, subscribeIsland } from "../src/cloud/pocketbase.ts";
import type { AppData, Player, PlayerId } from "../src/types.ts";
import { RATING_SCALE } from "../src/types.ts";
import type { SyncPlan } from "../src/lib/syncPlan.ts";

const subtle = webcrypto.subtle;
const serverDir = resolve(process.env.FUTBOLIN_SERVER_DIR ?? join(import.meta.dirname, "../../futbolin-server"));
const work = mkdtempSync(join(tmpdir(), "futbolin-smoke-"));
const binary = join(work, "futbolin-server");
const data = join(work, "pb_data");
const running: { server: ChildProcess | null } = { server: null };
let failures = 0;

function check(name: string, ok: boolean): void {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failures += 1;
}

function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      probe.close(() => resolvePort(port));
    });
    probe.on("error", reject);
  });
}

async function waitFor<T>(what: string, read: () => T | undefined, ms = 5000): Promise<T> {
  const until = Date.now() + ms;
  for (;;) {
    const value = read();
    if (value !== undefined) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 50));
  }
}

function player(id: string, rating: number): Player {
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
    updatedAt: new Date().toISOString(),
  };
}

function plan(overrides: Partial<SyncPlan>): SyncPlan {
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

/** A device signed in as `token`'s account. */
function device(url: string, token: string): PocketBase {
  const pb = new PocketBase(url);
  pb.autoCancellation(false);
  pb.authStore.save(token);
  return pb;
}

async function main(): Promise<void> {
  console.log("building the server…");
  execFileSync("go", ["build", "-o", binary, "."], { cwd: serverDir, stdio: "ignore" });
  const email = "smoke@local.test";
  const password = randomBytes(24).toString("hex");
  execFileSync(binary, ["superuser", "upsert", email, password, `--dir=${data}`], { stdio: "ignore" });

  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  running.server = spawn(binary, ["serve", `--http=127.0.0.1:${port}`, `--dir=${data}`], { stdio: "ignore" });
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${url}/api/health`)).ok) break;
    } catch {
      // not up yet
    }
    if (i > 100) throw new Error("the server never came up");
    await new Promise((r) => setTimeout(r, 100));
  }

  const admin = new PocketBase(url);
  admin.autoCancellation(false);
  await admin.collection("_superusers").authWithPassword(email, password);
  const make = async (address: string): Promise<{ id: string; token: string }> => {
    const secret = randomBytes(24).toString("hex");
    const user = await admin.collection("users").create({
      email: address,
      method: "email",
      verified: true,
      password: secret,
      passwordConfirm: secret,
    });
    const as = await admin.collection("users").impersonate(user.id, 3600);
    return { id: user.id, token: as.authStore.token };
  };
  const alice = await make("alice@local.test");
  const bob = await make("bob@local.test");

  // Two devices of Alice's: the laptop watches, the phone writes.
  let laptopData: AppData | undefined;
  const errors: unknown[] = [];
  const laptop = device(url, alice.token);
  const stopLaptop = await subscribeIsland(
    laptop,
    (d) => {
      laptopData = d;
    },
    (e) => errors.push(e),
  );
  await waitFor("the first load", () => laptopData);
  check("an empty island loads empty", laptopData?.players.length === 0);

  const phone = device(url, alice.token);
  await applyIslandPlan(phone, alice.id, plan({ putPlayers: [player("p1", 81)] }), subtle);
  const seen = await waitFor("the phone's player on the laptop", () =>
    laptopData?.players.find((p) => p.id === "p1"),
  );
  check("a player written on the phone reaches the laptop live", seen.rating === 81);

  await applyIslandPlan(
    phone,
    alice.id,
    plan({
      dropPlayers: ["p1"],
      tombstones: {
        deletedPlayers: [{ id: "p1", deletedAt: new Date().toISOString() }],
        deletedMatches: [],
        deletedTeams: [],
      },
    }),
    subtle,
  );
  await waitFor("the delete on the laptop", () =>
    laptopData?.players.length === 0 && laptopData.deletedPlayers.some((d) => d.id === "p1") ? true : undefined,
  );
  check("a delete and its tombstone reach the laptop", true);

  // Bob: sees none of Alice's island, cannot write into it, and his own stays his.
  let bobData: AppData | undefined;
  const bobDevice = device(url, bob.token);
  const stopBob = await subscribeIsland(
    bobDevice,
    (d) => {
      bobData = d;
    },
    (e) => errors.push(e),
  );
  await waitFor("Bob's first load", () => bobData);
  await applyIslandPlan(phone, alice.id, plan({ putPlayers: [player("secret", 40)] }), subtle);
  await waitFor("Alice's new player on her laptop", () => laptopData?.players.find((p) => p.id === "secret"));
  await new Promise((r) => setTimeout(r, 300));
  check("another account never sees her players, not even live", bobData?.players.length === 0);

  let refused = false;
  try {
    await applyIslandPlan(bobDevice, alice.id, plan({ putPlayers: [player("intruder", 1)] }), subtle);
  } catch {
    refused = true;
  }
  check("another account cannot write into her island", refused);

  await applyIslandPlan(bobDevice, bob.id, plan({ putPlayers: [player("b1", 50)] }), subtle);
  await waitFor("Bob's own player", () => bobData?.players.find((p) => p.id === "b1"));
  await new Promise((r) => setTimeout(r, 300));
  check("his own player stays out of her island", !laptopData?.players.some((p) => p.id === "b1"));

  check("no errors reached onError", errors.length === 0);
  await stopLaptop();
  await stopBob();
}

try {
  await main();
} catch (error) {
  failures += 1;
  console.log("FAIL", error instanceof Error ? error.message : String(error));
} finally {
  running.server?.kill();
  rmSync(work, { recursive: true, force: true });
}
console.log(failures === 0 ? "all good" : `${failures} failed`);
process.exit(failures === 0 ? 0 : 1);
