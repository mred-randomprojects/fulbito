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
- Backend: **PocketBase on our own server**, at `api.futbolin.ar`. Server,
  versions and infrastructure are documented only in the private repo
  `futbolin-server` (see "Security information" below).
- Front end and DNS on **Cloudflare's free plan**, like `tiendas`: the build as
  Workers static assets with **no Worker script** (static requests are free and
  unlimited; a script would count toward the account's 100k/day shared with
  tiendas, so never add one and never use `run_worker_first`).
  `api.futbolin.ar` is DNS-only (grey cloud): PocketBase traffic never passes
  through Cloudflare, so realtime connections are not cut and TLS ends at our
  own server.
- New name **Futbolín**, domain **futbolin.ar** (unregistered at NIC on
  2026-12-06). The on-screen rename shipped the same day; storage keys, repo
  and paths keep `fulbito`.
- Migrate before building profiles.
- Sign-in (2026-12-06): **Google or a six-digit code by mail**, and an account
  keeps the method it was made with: a Google account never gets a code, a mail
  account never enters with Google. Sessions last long and refresh on every
  open, so a weekly player never signs in again. No passwords.
- Google sign-in reuses the OAuth client that already exists in the Firebase
  project's Google Cloud project.

## Security information lives in the private repo

This repo is public: its docs, issues, Actions logs and history are readable
by anyone, forever. What PocketBase is like, which versions run, the server's
layout, its maintenance, backups and the security watch are all in the private
repo `mred-randomprojects/futbolin-server` (`AGENTS.md`, `agent-docs/infra.md`).
Never add them here (Max's rule, 2026-12-06, after a watch was first put here).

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
- SSH: host and user keys are Ed25519/ECDSA (details in the private repo).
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
| Daily Firestore backup (launchd) | Daily encrypted backups (AES-256), kept off the server; details in the private repo |
| Google's abuse protection | Built-in rate limiter and more (private repo) |
| Google runs the servers | Ours (private repo) |

## Moving to futbolin.ar

**Ready for domain day (2026-12-07):** the server already runs privately on
our server (deploy kit and the domain-day checklist live in the private repo,
`deploy/README.md`); the front end builds for futbolin.ar with
`npm run build:futbolin` (base `/`, the server's address baked in, route still
`firebase` for everybody) and goes out with `npm run deploy:futbolin`
(`wrangler.jsonc`: static files only, no Worker script). A dry run of that
deploy passes.

`localStorage` does not follow a site to a new origin, and setting a custom
domain on this GitHub Pages repo makes GitHub redirect `/fulbito/` there at
once — stranding everybody's local plantel. So:

1. `futbolin.ar` on Cloudflare (static), `api.futbolin.ar` on our server
   (CORS allowing only `https://futbolin.ar`).
2. The old site stays at `/fulbito/` with a "Nos mudamos" screen. With nothing
   stored locally it redirects after a few seconds. With a plantel it downloads
   a backup file first, and one tap opens `futbolin.ar/#/mudanza` and hands the
   data over with `postMessage` (a popup needs that tap; an iframe would not see
   the data, since browsers partition third-party storage). An app installed on
   the iPhone home screen may not be able to hand it over: the backup file is
   the fallback, imported on the new site.
3. Cloud data of the accounts that sync today: a one-off Firestore → PocketBase
   script, accounts matched by verified address. Rewrites stored data: ask and
   back up first (AGENTS.md).

## Client port

Built 2026-12-07, not wired: `src/cloud/pocketbase.ts` (the transport, typed
structurally and tested against a server in memory in `npm test`) and
`src/cloud/pocketbaseClient.ts` (the real client from the official
`pocketbase` SDK, pinned exactly, loaded on demand; session under
`futbolin-auth`). `npm run smoke:pocketbase` checks it against a real server
built from the private repo on this machine: two devices of one owner, live
writes and deletes, and a stranger who can neither see nor write the island.
Reconnects are covered by the unit tests only.

Wired 2026-12-07: `useSyncEngine` is the old engine with the cloud handed in,
`useCloudSync` runs one per cloud as `lib/cloudRoute.ts` says, and the pill and
the line under the nav say "Sin conexión: tus cambios se guardan acá y se
sincronizan cuando vuelva" when there is no network and something is left to
send. No outbox was needed: the local copy is the source of truth, so the
first plan after reconnecting finds whatever is missing. A build without
`VITE_FUTBOLIN_API` (today's) is exactly the Firebase-only app.

## Both at once, then one (Max, 2026-12-07)

Firebase is not switched off on a date: for a period the app syncs to both,
and the move happens only once the two have been seen to agree.

- **Why it fits:** sync is a side car. `localStorage` is the source of truth
  and each cloud is reconciled against it by `planSync`, so two side cars, one
  per cloud, both merging into the same local data, converge on their own: a
  record written by a device on PocketBase alone reaches a device on both
  through the local merge, by `updatedAt` as today.
- **Stage 1, PocketBase as a shadow:** Firestore stays the one the app trusts;
  every plan is also written to PocketBase. A check compares the two clouds
  record by record (ids and `updatedAt`, never contents in any log) and Tus
  datos shows how many differ. Nothing leaves the device but the two syncs.
- **Stage 2, PocketBase first:** once the count has stayed at zero for a
  stretch on real use, the roles swap; Firestore becomes the shadow.
- **Stage 3, Firestore off:** after another clean stretch, the Firestore side
  car is removed and its data deleted (asked first: deleting cloud data).
- **The cost:** during stages 1 and 2 an account signs in twice (Firebase's
  Google session and the new server's), since the two have different ids.

### The switch, and when the migration is over (Max, 2026-12-07)

- **One setting picks the route:** `firebase` (today), `both-firebase-first`
  (stage 1), `both-pocketbase-first` (stage 2), `pocketbase` (Firebase's route
  off). It is a build setting, so changing it is a commit and a deploy, the
  same for everybody, and undone the same way. On top of it the site owner gets
  a per-device override in Tus datos, to run the next stage on his own phone
  before everybody does.
- **Turning Firebase back on is safe:** the local copy is the source of truth
  and every side car uploads what its cloud lacks, so whatever was written to
  PocketBase alone while Firebase was off reaches Firebase again on its own.
- **Over when:** `pocketbase` has run for 4 weeks of real use without being
  turned back (the grupo plays weekly, so that is about 4 partidos with
  lineups, results and payments going through the new server). Then: delete
  the Firebase code (`src/cloud/firebase.ts`, `firestore.ts`, `firestore.rules`
  and its tests, the `firebase` dependency, the rules deploy in CI), delete the
  Firestore data (asked first, with a fresh backup), and mark the migration
  done in `PROJECT.md` and here.
- **Backups first:** a full local Firestore backup was taken 2026-12-07, before
  any of this, and another one is taken before each stage changes.

## Public profiles (Max, 2026-12-17; visibility decided the same day)

Max's picture, which replaces "Este soy yo" on a ficha:

- **Every ficha has a profile page** that anybody on the internet can open:
  the player's matches with results, won/drawn/lost, win rate, streak,
  torneos. Published by the organiser's app through one redacting door, as
  in "What crosses the wall" above: never a rating, a note, a figura, a
  payment.
- **Claiming:** the organiser sends the player a link ("che, reclamá este
  perfil"); the player signs in (Google or a code by mail) and the profile
  becomes theirs. Max claims his own ficha the same way.
- **Visibility, decided (Max, voice call, 2026-12-17):**
  1. **Unlisted for now.** A profile is seen only by whoever has a link, and
     kept out of search engines (`noindex`). Indexing may come later, to make
     profiles discoverable.
  2. **Photo.** Before the claim the profile shows the photo the organiser
     put on the ficha; once the player claims it they can change it.
  3. **Teammates.** Every teammate's name is shown, and from a profile you can
     go to the teammates' profiles and their matches. Max accepts that one
     link then lets you walk the whole grupo: "unlisted" means "not in search
     engines", not "one profile per link".
  4. **Hiding one's own profile: yes** (changed later the same call). A
     player who claimed their profile gets a setting ("Ocultar mi perfil" or
     similar), with a warning before it takes effect: from then on, in every
     match shown on anyone's profile, they appear as a generic other player
     ("un compañero") instead of by name.
  5. **A photo nudge for organisers.** When an organiser uploads a photo on a
     ficha, a gentle warning: this is a photo of somebody; we recommend
     sending that person the link to claim their profile and letting them
     upload their own photo. A nudge, not a block.
- **A match on a public profile** shows only the date (no time of day, no
  place or cancha), who played on each side and the result. Still never:
  puntajes, attributes, notes, uno x uno, encuestas, figuras, payments. Max's
  reasoning: a name, a photo and having played a match on a date are not
  sensitive.

## The short path (Max, 2026-12-17)

Firestore holds 2 accounts, so the staged plan above is skipped for the
island: futbolin.ar's build goes straight to `pocketbase`, the 2 accounts are
imported with `import-firestore`, and sign-in (Google or a code by mail) is in
Tus datos for everybody. The GitHub Pages build stays on Firebase until the
mover exists (its users' local data lives on that origin). The shared pages
(lista, encuesta, tercer tiempo, votación) still use Firebase on both sites
until they are ported. Privacy page: `public/privacidad/index.html`.

## Order

1. Max buys futbolin.ar and points its DNS. The server goes up (private repo).
2. Sync engine on PocketBase; rules and their tests; the public pages (lista,
   encuesta, tercer tiempo, votación) on PocketBase.
3. The mover on the old site; the syncing accounts' cloud data.
4. Persona, claim by link, redacted appearances.
5. Linking from tercer tiempo identities; suggested photo/nickname; la lista
   recognises people.
6. Adding personas to another plantel.
