# Player profiles and claiming — proposal (not built)

Status: proposal from 2026-12-06, waiting on Max's decisions (listed at the end).
Nothing here is implemented.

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

## Backend (Firebase out)

Only 2 accounts sync and 2 recaps exist (checked 2026-12-06), so moving now is
cheap; every user after opening up is one more migration. Move before building
profiles, or the new collections and rules get written twice.

- **PocketBase on an OVHcloud server (recommended):** fixed monthly price, so
  no bill can grow; Google OAuth2, realtime over SSE, per-collection rules,
  SQLite (a backup is a file copy). Costs: the server is ours to run; rules and
  `rules.test.ts` get rewritten; Firestore's persistent offline queue is
  replaced by our own (planSync already does most of it).
- **Cloudflare free plan (Workers + D1):** past the daily limits it fails
  instead of billing (100k requests/day per account; D1 refuses queries). Costs:
  realtime has to be built; the limit is per account, so it needs an account
  separate from `tiendas`; a busy day takes the app down until midnight UTC.

## Own origin

Opening up on `mred-randomprojects.github.io` shares the origin with every
sibling app (any of their scripts can read every rating). An own domain fixes
it, but local data does not follow an origin: do it in the same move as the
backend (one migration: sync first, or export/import).

## Order

1. New backend + own domain (one move).
2. Persona, claim by link, redacted appearances.
3. Linking from tercer tiempo identities; suggested photo/nickname; la lista
   recognises people.
4. Adding personas to another plantel.

## Pending decisions (Max)

1. Secrecy (AGENTS.md "Stop and ask"): what a player sees about themself —
   won/drawn/lost and torneos; what they owe for canchas; how many times they
   were la figura (an opinion of the grupo); teammates' names per game.
2. Backend: PocketBase on OVHcloud or Cloudflare free.
3. Own domain, and which.
4. Migrate before building profiles.
