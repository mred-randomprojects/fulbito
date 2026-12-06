# Player profiles, PocketBase and futbolin.ar — plan (not built)

Status (2026-12-06): decided (see "Decisions"). Built: the on-screen rename;
the server foundation in the private repo `mred-randomprojects/futbolin-server`
(Google-only accounts, the owner's island, 25 API tests, CI with govulncheck,
the daily security watch); in this repo `lib/islandId.ts` and `lib/pbSync.ts`
(pure, tested, not wired). Next: wire the client (below), deploy, public pages.

## The idea

Today a "player" is one thing: a `Player` record in an organiser's plantel. The
proposal splits it in two:

- **La ficha** — the organiser's `Player`, exactly as today: rating, attributes,
  notes, uno x uno, avoid/together, tags. It stays in `users/{uid}` and stays
  private forever. It gains one optional field, `personId`.
- **La persona** — the human, owned by their own Google account
  (`personId = uid`): name, nickname, photo, foot, and a read-only history.

Claiming a player = linking a ficha to a persona. No data is copied or migrated:
every plantel keeps its fichas, a person who plays in three groups is three
fichas pointing at one persona, and an unlinked ficha behaves exactly as today.
Fully optional on both sides.

## Claim flow (phone, two taps)

1. Organiser, on the ficha: "Invitar a reclamar" → shares a one-use link by
   WhatsApp (`invites/{token}`: ownerUid, playerId, name, face, expiry).
2. The player opens it: "¿Sos El Gordo, del plantel de Max?" → "Sí, entrar con
   Google" → lands on their profile. The organiser's app sees the acceptance and
   stamps `Player.personId`.

Link rather than e-mail: the organiser already knows who is who, sending it to
the right chat *is* the verification, and nobody has to store other people's
addresses.

Existing data: `recaps/{id}/identities/{uid}` already holds verified addresses
of people who commented or voted in a tercer tiempo. The organiser can match
those accounts to fichas ("¿quién es quién?") without sending anything; the
person confirms on their next visit ("Max dice que sos El Gordo").

Either side can unlink; unlinking deletes everything published to the persona.

## What crosses the wall

The profile cannot read the organiser's plantel. The organiser's sync engine
publishes, per played match (with a result) and per linked player, a redacted
document `people/{personId}/appearances/{ownerUid_matchId}`: date, group name,
side and teammates, result, torneo, videos. One door, field by field
(`appearanceFromMatch`, the `recapFromMatch` pattern), with a key-set test and a
`hasOnly` rule — two locks, as for the recap.

Never on a profile: rating, attributes, role ratings, notes, uno x uno,
avoid/together, tags, encuesta results, tercer tiempo ballots or figuras
(pending decision), forecast notes.

## What the player gains

- Their history across every group: games, won/drawn/lost, streaks, torneos,
  most frequent teammates — facts from lineups and results, not opinions.
- The videos of their games in one place.
- La lista: "Voy" in one tap, already identified.
- Their own photo and nickname, offered to each organiser as a suggestion
  adopted by a tap (like an encuesta's number).
- Later: being added to another plantel by searching personas you have played
  with — the "every player exists on their own" end state.

## Decisions (Max, 2026-12-06)

- The ficha/persona split and the claim flow above: yes, as written.
- A player sees about themself: won/drawn/lost, torneos, teammates' names per
  game. **Not** what they owe for canchas (the organiser may simply not have
  marked it yet). **Not** figura counts (an opinion of the grupo).
- Backend: **PocketBase on `ovh-shared`** (the OVH VPS-1 that already runs
  terrateniente and Caddy), at `api.futbolin.ar`.
- Front end and DNS on **Cloudflare's free plan**, like `tiendas`: the build as
  Workers static assets with **no Worker script** (static requests are free and
  unlimited; a script would count toward the account's 100k/day shared with
  tiendas, so never add one and never use `run_worker_first`).
  `api.futbolin.ar` is DNS-only (grey cloud): PocketBase traffic never passes
  through Cloudflare, so realtime connections are not cut and TLS ends at our
  Caddy.
- New name **Futbolín**, domain **futbolin.ar** (unregistered at NIC on
  2026-12-06). The on-screen rename shipped the same day; storage keys, repo
  and paths keep `fulbito`.
- Migrate before building profiles.

## PocketBase, checked 2026-12-06

- One volunteer maintainer (Gani Georgiev), no company, no donations, "no
  promises for maintenance" (pocketbase.io/faq). Scope intentionally limited:
  one server, embedded SQLite, scales vertically only.
- Left GitHub on 2026-10-26 for a self-hosted platform at
  `ganigeorgiev.com/pocketbase` (reason given: LLM spam, and not depending on
  GitHub). GitHub repo archived, no mirror; security notices need a resubscribe
  there; Go imports change host. For us: download the binary from the new host
  and pin the version.
- Pre-1.0 (v0.43.0 on the site): breaking changes between versions happen.
  Pin it and upgrade on purpose. Exit cost is low: MIT, data is one SQLite file.
- Memory: the FAQ claims 10 000+ realtime connections on a 2 vCPU / 4 GB box.
  `ovh-shared` has 2 vCPU, 3.8 GB, ~3.3 GB available, no swap (2026-12-06).
  Set `GOMEMLIMIT` (e.g. 512MiB), `LimitNOFILE=4096`, and add swap.

## Security notices (decided: must be subscribed, privately)

PocketBase's new host (a JavaScript app on ganigeorgiev.com) exposes no feed we
could find on 2026-12-06. Machine-readable sources that do work: the Go module
proxy (`proxy.golang.org/ganigeorgiev.com/pocketbase/pocketbase/@latest`) and
the OSV API, queried for both module paths.

**The watch lives in the private repo `mred-randomprojects/futbolin-server`,
never here.** This repo is public, and so are its issues and Actions logs: an
issue saying "GHSA-… affects our pinned version" is a public notice that the
server is unpatched, with the exact hole. A first version of the watch ran here
for an hour on 2026-12-06 (it found nothing and opened no issue) and was moved
out at Max's call. The server code and its pinned version live in that private
repo for the same reason.

## Device secret (replaces anonymous sessions)

Max asked for a secret derived from the device and post-quantum crypto.
Recommendation pending his call: **no fingerprinting**. Two identical phones
give the same fingerprint, a browser update changes it (the person loses their
entries), and it is tracking. Instead a random 256-bit secret from
`crypto.getRandomValues`, kept in the browser; the server stores only its
SHA-256 and checks it in a hook. No public-key crypto at all, so nothing
quantum-breakable: a 256-bit random secret and SHA-256 stay safe against a
quantum computer (Grover leaves 128 bits).

## Post-quantum status of the pieces (checked 2026-12-06)

- TLS key exchange: Caddy (Go 1.24+) and Chrome/Safari 26 negotiate hybrid
  X25519MLKEM768 by default: post-quantum, with X25519 as the classical half.
- TLS certificates: RSA/ECDSA only. Let's Encrypt plans post-quantum (Merkle
  tree) certificates in staging late 2026, production 2027. No alternative now.
- Google sign-in: ID tokens are signed RS256 (RSA). No alternative from Google.
- SSH Mac to ovh-shared: key exchange already `mlkem768x25519-sha256`; host and
  user keys are Ed25519/ECDSA.
- These are the RSA/EC uses Max's rule asks to flag; his call.

## What Firebase does today, and its replacement

| Firebase piece in use | Replacement |
|---|---|
| Google sign-in | PocketBase OAuth2 with a Google Cloud OAuth client (no billing account needed) |
| Anonymous sessions (la lista, readers of recap/encuesta/votación) | PocketBase has none: a per-device secret plus a `pb_hooks` check — to design |
| `firestore.rules` (51 KB) + emulator tests | Collection API rules; multi-document invariants (marker before ballot, `siblingIsMineOrAbsent`, `hasOnly`) in `pb_hooks`; tests against a pinned PocketBase binary in CI |
| `onSnapshot` listeners | Realtime subscriptions (server-sent events), filtered by the view rules |
| Persistent offline cache and write queue | Our own outbox in IndexedDB; "synced" = the server acknowledged that write; the screen says plainly when you are offline and your changes are not syncing yet |
| Batched writes | PocketBase batch API (enable it in settings) |
| Ver como (owner reads everything) | A rule exception for the owner's verified address |
| Daily Firestore backup (launchd) | PocketBase scheduled backup, pulled daily by Max's Mac over SSH and kept encrypted with AES-256 (key in the macOS Keychain) |
| Google's abuse protection | Built-in rate limiter, Caddy body limit, superuser IP allowlist and MFA |
| Google runs the servers | Ours: pinned version, own Dockerfile (no official image), uptime check. `ovh-shared` already reboots itself after upgrades (06:00, containers `unless-stopped`) |

## Moving to futbolin.ar

`localStorage` does not follow a site to a new origin, and setting a custom
domain on this GitHub Pages repo makes GitHub redirect `/fulbito/` there at
once — stranding everybody's local plantel. So:

1. `futbolin.ar` on Cloudflare (static), `api.futbolin.ar` on `ovh-shared`
   (Caddy to PocketBase, CORS allowing only `https://futbolin.ar`).
2. The old site stays at `/fulbito/` with a "Nos mudamos" screen. With nothing
   stored locally it redirects after a few seconds. With a plantel it downloads
   a backup file first, and one tap opens `futbolin.ar/#/mudanza` and hands the
   data over with `postMessage` (a popup needs that tap; an iframe would not see
   the data, since browsers partition third-party storage). An app installed on
   the iPhone home screen may not be able to hand it over: the backup file is
   the fallback, imported on the new site.
3. Cloud data of the 2 syncing accounts: a one-off Firestore → PocketBase
   script, accounts matched by verified address. Rewrites stored data: ask and
   back up first (AGENTS.md).

## Client port (next)

- Transport in `src/cloud/pocketbase.ts`: the official `pocketbase` JS SDK
  (no dependencies, same author), pinned to an exact version; auth store under
  a `futbolin-` key. Realtime subscriptions on the four collections feed
  `snapshotToAppData`; `planToBatches` goes out through `/api/batch`.
- Outbox: plans that could not be sent are kept in IndexedDB and replayed on
  reconnect; the pill says "Sin conexión: tus cambios se guardan acá y se
  sincronizan cuando vuelva" until the server acknowledges.
- `useCloudSync` keeps `planSync` and swaps Firestore for this transport.

## Order

1. Max buys futbolin.ar and points its DNS. PocketBase + Caddy on `ovh-shared`.
2. Sync engine on PocketBase; rules and their tests; the public pages (lista,
   encuesta, tercer tiempo, votación) on PocketBase.
3. The mover on the old site; the 2 accounts' cloud data.
4. Persona, claim by link, redacted appearances.
5. Linking from tercer tiempo identities; suggested photo/nickname; la lista
   recognises people.
6. Adding personas to another plantel.
