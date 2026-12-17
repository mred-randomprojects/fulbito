# Futbolín ⚽

> **Frozen.** Futbolín moved to [futbolin.ar](https://futbolin.ar) on 2026-12-17. This repo no longer gets changes; its GitHub Pages site only serves the "nos mudamos" page in `site/`, which carries each browser's local data to futbolin.ar.

(Formerly Fulbito. The repo, the storage keys and the Firebase project keep the old
name on purpose: renaming them strands data. Moving to futbolin.ar is planned in
`agent-docs/player-profiles.md`.)

Pick fair teams for five-, six- or seven-a-side, in the thirty seconds before
kick-off. Rate your mates once, let it work out the split, write down how it
ended, and keep track of who still owes you for the cancha. Twenty turned up?
Make the night a torneo: four even fives with names and bibs, a liga or a copa
across the canchas you have, the goals tapped in game by game, the cancha split
between everybody — and keep the one side that plays every week. Same two sides every week? Save them once, see
either of them lined up on half a pitch, and bring both into a match in a tap.
Want to know how it goes before it goes? Six models will tell you, and
afterwards the app tells you which of them was right. And if the grupo would
rather choose the sides themselves, send them the six splits and play the one
that wins the vote — sorteo included when the top ties.

`PROJECT.md` is the map of the codebase; `AGENTS.md` is how to work in it —
starting with the short list of changes that stop and ask first, of which the
first is anything that widens who can see what one person thinks of another.

The interface is in Argentinian Spanish — that is a product decision, not a
localisation layer, so strings live inline rather than in a message catalogue.
The rating rubrics that anchor the 0-100 scale are in `src/lib/scales.ts`, and
that file is the reference for the voice. Code, comments and this README stay in
English.

Live at **https://mred-randomprojects.github.io/fulbito/**

Runs entirely in the browser. No account needed and nothing to sign up for —
sign-in exists, but only as an optional extra that syncs your own data between
your own devices. Installable too: put it on the home screen and it opens like
any other app, full screen and with no signal needed.

## What it does

- **Hide ratings for screen recordings.** Turn on **Tus datos → Ocultar
  puntajes** to hide player ratings, position and attribute scores, team totals,
  comparisons, forecasts and poll results as you navigate. The choice stays
  on in this browser after a reload. Shared teams also omit ratings while it
  is on; match results remain visible and backups keep all your data.

- **A roster you build once.** Name, photo, and one overall rating per player.
  That is a complete player — everything else is optional.
- **Detail where you actually have an opinion.** Add a position rating for the
  60 outfield who is a 90 in goal; add attributes for the one who is quick but
  cannot finish. Missing data never costs a player anything.
- **Balanceo: every knob, your own profiles.** Armar's four ways of
  balancing are now profiles you can open up: Nivel parejo, Líneas,
  Dispersión, Estrellas, Aguante (and how hard the one without it drops),
  Puestos, Química, Se conocen (mark who has played together for years) and
  Win rate, plus a curve you drag like an equaliser — the 7 plays well, the
  8 stands out, the 9 changes the game; it goes up to 300, and Estricto ships
  with one where a 90 is worth more than two 70s. The three knobs that matter
  most are out, the rest fold under Avanzado. Try it live on a real night's
  squad — the gap between the sides in big, and which knob weighed most —
  save it under your own name and star it: Armar just says "Perillas ·
  <perfil>" and uses the starred one (Capitanes included). Every team shows its sum
  and, beside it, what it really rinde, with the reason on hover.
- **Comparar: two faces, one question.** On Jugadores → Comparar the app
  shows two people side by side and asks "¿A quién preferís en tu equipo?" —
  or who is better in goal, at the back, up front, who has more pique or more
  aguante — with Parejos and No sé for the honest answers. After about three
  answers per player it says which numbers would agree best with what you
  picked (+6 to one, −4 to another), and whether your whole scale is squeezed
  — a 50 and a 70 that are worlds apart on the pitch and twenty points on
  paper — and applies the changes in one tap. Answers go in tandas (one a
  month, say), read alone or all together, and "No lo conozco" takes somebody
  out of a tanda. The answers stay in your browser: never synced, never
  exported.
- **Balanced teams, worked out properly.** For the squad sizes this is built
  for, *every* legal split is checked and scored — not shuffled until it looks
  close. Six genuinely different options, none of them a mirror of another.
- **Balance labels on the 0–100 scale.** Less than 5 points per player
  reads as effectively even; slight, clear and lopsided advantages start at 5,
  10 and 20. The gauge and verdict use the same colour. These are practical
  heuristics, not measured probabilities of winning.
- **Teams that live between games.** Los Pibes against the ones from the
  laburo, week after week. Save each side once and the match screen brings both
  in at a tap: it anota the two planteles, sizes the sides, picks a shape that
  fits each, pins everybody to their own team and fills in both lineups. No
  balancing, because there is nothing to balance — the sides *are* the input.
  Somebody in both teams plays for the first and the app says whose name it
  moved. Any saved team can also be stood up on half a pitch on its own — the
  best arrangement of whoever is in it, keeper in goal, and a tap to try the
  other shapes that fit that many. The shape is for looking at; a team stays a
  name and a list of people. A match keeps a copy of who played, so renaming a
  team, changing who is in it, or deleting it never rewrites a game that
  already happened.
- **A lineup you can argue with.** Drag nobody: tap a player, tap another, they
  swap, and every number updates.
- **The bibs you actually brought.** Claros against oscuros is only where a
  match starts — each side picks its own colour out of eight, and it carries
  through everything: the shirts on the pitch, the two circles on the list of
  partidos, the ring around every face in the shared PNG, the emoji in the
  message for the grupo. Asking for the colour the other side is wearing swaps
  the two, the way handing your pecheras over does, because two sides in one
  colour makes every one of those useless. A team still called "Claros" is
  renamed along with the change; a name you typed yourself is never touched.
- **Insight, not just a total.** Line-by-line comparisons, top-heaviness, the
  gap between the two best players, and a plain-English read on what it means.
- **A pronóstico, six ways.** Once the sides are up, the Pronóstico tab gives
  a probability for every scoreline — who wins, with how many goals, the five
  likeliest scores and a heatmap of all of them — from six models that each
  make a different argument: the plain average, the stars and the weak links,
  line against line, a minute-by-minute simulation of three thousand games,
  the record alone (no ratings at all), and the ratings taken with a margin
  of error. Plus the consensus of the six. Each one explains its claim and
  how it gets there, and they all learn how many goals *this* group scores
  from the games already played. Once you write the result down, the tab
  turns around: how much each model gave the score that happened, who came
  closest tonight, a box for your own notes on why, and a running tally over
  the last forty games — each one forecast knowing only the games before it,
  so it is a real test and not a model marking its own homework.
- **Uneven sides and deliberate handicaps.** 5 v 6 is normal. So is stacking one
  team on purpose.
- **More than two teams, and the match becomes a torneo.** Twenty people, two
  hours, two canchas: ask the match for three teams or more ("Equipos" above
  Armar, or "Torneo nuevo" on Partidos) and it becomes the night of a torneo.
  It cuts them into four fives, or two sevens and a six, with the same
  strategies as Armar — Completo, Por nivel, Por físico, Por puestos — and,
  since every pair of teams can meet, scores the split on how even the *worst*
  matchup is, not just on the totals. Locks and the two who cannot be on the
  same side work here too — tocale el candadito a alguien en la lista y queda
  fijo en ese equipo, con el resto repartido alrededor suyo. Everything is on
  the match, so it syncs and survives a reload like any partido.
- **Un arquero para cada equipo.** Ticked by default on a torneo: whoever you
  rated 60 or more al arco gets dealt out one per team, so nobody ends up
  putting their 9 bajo los tres palos. It only counts a keeper somebody
  actually rated in goal — being the best footballer is not the same as being
  the best keeper, and the app refuses to pretend otherwise — and when there
  are fewer keepers than teams it strands as few as it can and says how many.
- **Move anybody, and watch the numbers move.** Tap a player, tap somebody on
  another team, they change shirts and every total, the worst cruce and the
  verdict recompute. It fixes the split the app got wrong — and it is how you
  score teams the app never picked: start anywhere, move people until the
  screen matches the sides already chosen at the cancha, and read off how
  parejos they actually are.
- **A liga or a copa, played out on the board.** Name the teams, hand out the
  bibs, say how many canchas are running and Arrancar: every game becomes a
  real Partido with both lineups. A liga is todos contra todos, packed onto
  the canchas turn by turn, with the table filling itself as goals are tapped
  in. A copa is a bracket — semis, final and a third place you can mark as
  not played — with byes when the teams are odd, los penales when a game ends
  level, and the final filled in as the semis finish. Teams can still be
  corrected after Arrancar — a swap, or somebody sin equipo in for somebody —
  and the change reaches every game, played ones too. Each result goes on the
  players' records, and each torneo on their ficha: campeón, subcampeón, the
  round they went out in. The cancha is priced per cancha, multiplied by the
  canchas and split between everybody who came, and the whole night is one
  row on Partidos. The teams, the fixture and the results go to the group chat
  as text or as a PNG. If one of those fives is the same five every week,
  Guardar keeps it in Equipos, and next week it comes back into a match in a
  tap instead of being ticked off one by one. The same five are never saved
  twice, and a name another team already has becomes "Los Pibes (2)" rather
  than a second Los Pibes.
- **A liga from saved teams, in one tap.** From Equipos, the liga builder opens with every saved
  team ticked and the fixture already drawn — four teams on two pitches means
  two games at once, three times — so Arrancar is all it takes. Each field
  still has a picker to move a matchup around, and a turn that puts one team
  on two pitches says so and refuses. Every game is a real Partido with both
  rosters loaded and tied to its teams: rename a team or change who is in it
  on Equipos and every game it has not played yet follows. The torneo screen
  has the points table on top and a −/+ goal stepper on every game, a button
  to copy it all for the group chat, and one for another vuelta.
- **La lista, before any of that.** Every match can put out a link where
  each person types their name and taps *Voy* — no account, no app — and
  sees who else is in, live. Past the cupo they are on the banco, in order
  of arrival, and move up when somebody drops. "Copiar para el grupo" pastes
  the numbered list everybody already knows, link included, so the message
  in WhatsApp and the page are the same list. On your side the names match
  themselves to the plantel where it is obvious, you pick where it is not or
  load a new player with the name already typed, and "Pasar al partido"
  ticks them all in.
- **Let the grupo pick the teams.** The app finds six genuinely different
  splits; deciding between them is an argument, so put it to the people who
  have to play. "Que vote el grupo" sends a link with the six formations on it
  — names and bibs, no puntajes, no totals, nothing saying which one the app
  liked — and each person tildá todas las que le cierren: approval, not
  one-of-six, because "con cualquiera de estas dos juego" is the true answer
  most of the time. No account and no name: the page signs the device in on its
  own, so voting is one tap from WhatsApp, and nobody can see who voted what.
  The counts stay hidden until you send your own, so the first three votes do
  not decide the rest. On your side the votes come in live and *Jugar ésta*
  puts that split on the cancha; if two or more tie at the top, the Sortear
  button draws one and the page says it came out of the sorteo. The options are
  frozen the moment the link goes out — the server refuses to change them — so
  "voté la 3" can never turn into teams that person never saw; to put different
  splits up you take the votación down and open another.
- **Ask the group what they think.** Send the whole list to the grupo — not one
  player, so everybody judges against the same field — and each person scores
  who they know and skips who they do not. They sign in with Google so nobody
  votes twice, and the answers are stored with no name attached: whoever sent
  the encuesta sees the numbers, not who put them. Only the two accounts that
  maintain the app can put a mail to a ballot, and only to tell an opinion
  from a troll — the person answering is told so before they start — and when
  it is one, a tap takes that ballot out of the count without deleting it,
  and another puts it back. From two opinions up it shows the median beside
  the number *you* gave, plus how much they disagreed, and adopting it is a tap
  you have to make. On those same accounts, and only with the
  switch on, each player's ficha adds the whole pile: every vote he ever got as
  one dot sitting on the number that person put, so where the room agreed there
  is a little mountain, and a dot says who put it and in which encuesta. Your own rating is never shown to whoever is answering —
  seeing it would anchor them and ruin the answer.
- **El tercer tiempo, when it is over.** A finished partido can go back to the
  grupo as its own page: the scoreline, the two formations with the faces, and
  the video. Anybody with the link reads it without an account; anybody who
  signs in with Google puts a nota de 0 a 100 on each player, un pulgar para
  arriba o para abajo, vota la figura y comenta el partido. **Las notas son
  del que armó el partido**: en la página no se ve ninguna, ni el promedio, ni
  la figura — él las ve en su app, y la app no le muestra quién puso qué. Así
  el 4 honesto no hay que bancárselo en el asado. (Quien tiene la llave de
  administrador del proyecto de Firebase puede atar una planilla a una cuenta;
  la página no promete lo contrario.) Lo que sí va firmado son los comentarios, que son
  sobre el partido y los lee cualquiera con el link: la línea es esa, un número
  sobre una persona se da sin nombre y una frase sobre una persona se dice con
  el nombre adelante.
  El formulario no arranca vacío: a vos te arranca con los niveles que ya
  tenés cargados, y al que contestó la última encuesta le arranca con lo que
  había puesto ahí, para que ajuste después de verlos jugar. Siempre los
  números propios de cada uno, nunca los de otro.
  El promedio del grupo te vuelve a la app, abajo de tu propio uno x uno cuando
  tocás al jugador en la cancha: nunca le mueve el puntaje a nadie. Vos cerrás
  el hilo cuando ya está, o lo das de baja del todo, y si alguien vota de mala
  fe le sacás esa planilla de la cuenta sin borrarla — por número de planilla,
  que es lo único que se sabe de ella. Lo que escribiste para vos — las
  notas, los puntajes, la plata, el uno x uno — no sale nunca: lo garantizan un
  test que fija los campos que se publican y las reglas del servidor, las dos
  cosas. El único dato que el link no lleva es el mail de nadie: queda guardado
  donde sólo lo ves vos y los que mantienen la app.
- **Share without leaking ratings — and there is nothing to opt into.** A PNG
  of the pitch, a PNG of a torneo, or a plain-text list for the group chat:
  the teams, who is in goal, what the cancha cost, the video. **No número de
  nadie, ni total de equipo, en ninguno de los cuatro.** There used to be a
  "Mostrar los niveles" checkbox, off by default; it went, because a door that
  is shut by default is still a door, and one distracted tap puts what you
  think each of them is worth into a chat that gets forwarded.
- **A list you recognise at a glance.** Every partido puts up the face of the
  best player on each side, so the list reads like the games you played rather
  than like a column of light-against-dark circles. Only people with a photo
  loaded can be the face; a side where nobody uploaded one keeps its bibs. Once
  the score is written down, the side that won gets a coronita on top of its
  circle — a draw crowns nobody, and neither does a game you never wrote down.
- **How it actually ended.** Write the score down on the match. It sits above
  the teams that played it, shows in the list of matches, and goes out with the
  shared text — because that message gets forwarded again after the game.
- **Notas del partido.** One free-text box on every match, sitting with the
  score and above the four tabs rather than buried in one of them: quién trajo
  la pelota, quién se lesionó, por qué el 8-1 no cuenta. The first line of it
  shows on the list of partidos, so what you wrote down is there without
  opening anything. Nothing to save — the box is the note.
- **El uno x uno.** Tap a player on the cancha and write how he actually
  went: "no cruzó la mitad", "de 5 es otro jugador". The same card is where
  you move him — *cambiar de lugar*, then tap where he goes — and where his
  ficha is, so the tap that used to be the swap is now the player, and the
  swap is a deliberate second step that cannot happen under your thumb while
  you are writing. A shirt with something written behind it wears a little
  pen. Every line stays on the match it was written on, so a bad Thursday is a
  bad Thursday and not a downgrade — and his ficha stacks them all up, newest
  first, under the match each came from. None of it leaves: not the text for
  the group chat, not either PNG, not anybody's rating.
- **The recording, with the match.** Paste the link — YouTube, Vimeo, Drive,
  a bare video file, or whatever the cancha's cameras gave you — and it sits
  above the tabs with the score and the note, one tile per link with a
  name on it: primer tiempo, cámara del arco, the goal at `?t=2052`. Tap the
  tile and it plays right there; a link the app cannot play opens where it
  lives. Paste the whole message from the chat and it finds the link in it.
  The app keeps the address, never the file — YouTube unlisted is the free
  hosting that already exists. It is the one thing written on a match that
  goes out with the shared text, because the link is what the grupo was
  going to ask for anyway; the list of partidos shows a little clapperboard
  on the games that have one.
- **Who paid the cancha, and who is still owing.** Put in what the pitch cost
  and it works out what each one puts. Bancar somebody is one extra tap: they
  come out of the reparto and the rest cover it, so a fútbol 5 with one on the
  house divides between nine, not ten. The match list says how much is still
  out without opening anything, and the message for the group chat carries the
  amount and the names.
- **A record that keeps itself.** Every scoreline you write down becomes each
  player's won/drawn/lost tally, their goal difference, their last five, and
  the run they are on. Nothing is stored on the player: it is read back off the
  matches every time, so fixing a scoreline fixes the record.
- **Who is this again, from wherever you are.** Hold a finger on any player —
  on the pitch, on the bench, in the list of anotados, in a torneo's teams, in
  Encuestas — and their ficha opens right there, without losing whatever you
  were in the middle of arranging. The tap still does what it always did:
  open their card on the cancha, anotarlos, take them off. On a laptop it is
  the right-click.
- **Typing the squad in.** In the list of who plays, type part of a name and
  hit Enter: the top match is anotado and the box empties for the next one —
  "juan ↵ gordo ↵ tincho ↵", without touching the mouse. Accents do not
  matter, the start of a name beats the middle of one, and Enter never takes
  anybody out.
- **Pasting the list from the grupo.** Paste the numbered "1.Chino 2.Ale…"
  message into that same box and every name comes back matched to somebody in
  the plantel — "Facu" to Facundo, "G.borri" to Gonzalo Borri, "Sebba" to Seba
  — or marked as new. The doubtful ones are highlighted to check; one tap
  creates the new players and anota everybody.
- **Groups, for a plantel bigger than one game.** Tag a player with the crews
  they belong to — the laburo, the barrio, the ones who only turn up in
  summer — and the chips above the roster and above the squad list narrow it to
  them. Ticking a group and hitting "Todos" anota that whole crew, and nothing
  else. Two spellings of the same word are one group; the tilde is the
  exception, because that one is a different letter.
- **The two who cannot be on the same team.** Tick it once on either profile —
  it counts from both sides, so nobody has to be told they were named — and the
  split sends them to opposite teams. One checkbox on the match turns it off
  for tonight, and if the preferences are impossible to satisfy the app says
  which pair it could not separate instead of refusing to pick.
- **The ones who come as a package.** The mirror of the above: tick "mejor
  ponerlo con" on either profile and the split keeps them on one side. Pairs
  chain into groups on their own — there is one team per person, so A with B
  and B with C is three people on a side — and the profile lists everyone a
  player ends up beside, including the ones nobody ticked directly. Its own
  checkbox on the match, so a night that wants balance over friendships still
  keeps the two who fight apart.
- **Nothing to save, and it says so.** Every change is written the moment you
  make it, and confirms it on screen. If a write ever fails, that stays on
  screen until it succeeds.

## How the balancing works

Every player has one overall rating, and that is the floor of what is known.

- A **position rating**, where set, moves the player decisively in that position
  (70% of the way) while keeping the overall rating as a prior.
- **Attributes** then nudge the result, in proportion to how many are filled in.
  Nothing filled in means no attribute nudge.
- An **unrated player's goalkeeping** moves 60% of the way from their overall
  rating towards 55. General ability does not imply goalkeeping ability, so
  an explicit goalkeeper rating replaces this estimate.

A team is scored at its **best possible arrangement** — found exactly, by
bitmask DP over the formation's slots — so a specialist keeper only counts if
the shape actually puts them in goal.

A side's strength is not just its sum: each outfield point a flojito is below
the side's average counts twice, a side that passes better than its level
gets a little extra, and so does one whose players have often shared a side
in recent games.

Splits are then ranked on that strength, per-line gaps, top-heaviness, and the
gap between each side's best player — that is **Por nivel**. The default,
**Completo**, weighs everything at once: that level, the same level worn down
by aguante, aguante kept even, the ones with little of it and the ones who run
all game spread out, a real keeper each and even lines. Armar can also be
asked just **Por físico** or just **Por puestos**, or **Capitanes** — two
captains, chosen or drawn, picking the best one left by turns, played out on
the pitch one pick at a time — and every lineup is read against all of them.
Each one explains how it works and who is missing the data it needs. And
**Copiar para IA** puts the whole squad — every number, explained — on your
clipboard as Markdown, so you can ask your own AI how to split it.

Below roughly 8-a-side every combination is
enumerated; above that it falls back to multi-start local search and says so.

Splitting into **three or more teams** scores every pair of teams and averages
it — over two teams that is exactly the same number, so a gap of 3 points a player
means the same thing on both screens. Twelve into three fours is enumerated
whole; twenty into four fives is half a billion partitions after symmetry, so
that falls back to local search and says so.

Two people who would rather not share a side cost the split 1,000 points a
pair — far more than any imbalance under the default weights — so it reads as a hard
rule wherever one is satisfiable, and as "the least bad of a bad set" when three
people all avoid each other. Two who want the same side cost 500 a pair when
split up: still far above any imbalance, and deliberately half a feud, so when
the two preferences contradict each other it is the friendship that gives. A
lock still beats both: pins are the hard constraint.

See `src/lib/rating.ts`, `src/lib/balance.ts` and `src/lib/groups.ts` — all
three are covered by tests.

## Running it

```bash
npm install
npm run dev
```

Works with no configuration at all: everything lives in `localStorage` and
leaves the machine only when you export it. To develop the optional sync,
`cp .env.example .env` and fill in a Firebase project — see
[FIREBASE_SETUP.md](./FIREBASE_SETUP.md). Without it the app simply never
offers to sync, which is a supported state and not a broken build. The same
goes for `VITE_POSTHOG_KEY`: set, the deployed app reports how it is used
(and says so in "Tus datos", with a switch); unset, no analytics code is
even in the bundle.

```bash
npm run build   # typecheck + production build
npm test        # rating, balancing, fixtures, saved teams, records, the cancha, sync, …
npm run lint
npm run check   # typecheck + lint + tests in one go: the gate the deploy runs
```

## Data

The whole app state — players, photos, matches, teams, ratings — is one JSON
blob in `localStorage`, exported and imported from the "Tus datos" screen. Import
*merges* on per-record timestamps rather than replacing, so restoring an older
file cannot wipe players added since (`src/mergeAppData.ts`). A delete wins
that merge, so the import then names what the file has that you deleted here
since and brings it back if you say so. Deleting a match, a player or a team
asks nothing, and for ten seconds afterwards "Deshacer" puts it back.

**Sync is optional.** Sign in with Google from "Tus datos" — after a consent
dialog that says plainly what gets uploaded — and the same roster follows you
to your phone: set the match up on the laptop, mark who paid at the cancha.
The cloud copy is one Firestore document per player, per match and per team
under your own account, which nobody else can read; `localStorage` stays the copy the app
actually reads, so nothing breaks when the signal does. Signed out, or in a
build with no Firebase keys, the SDK is never even downloaded.

The confirmation says which of the two promises it has kept. **"Guardado acá"**
means it is on this device and the cloud has not taken it yet — it stays on
screen until that changes, however long the signal takes. **"Guardado" with the
little cloud** means a server has acknowledged it and your other phone will see
it. Writes made with no signal are queued on disk and go up on their own the
next time the app is opened, so closing the tab at the cancha does not lose
them.

**Usage is reported, and the app says so.** The deployed build sends PostHog
which screens are opened, which buttons are tapped, and a session recording
with typed fields starred out and photos blocked — to learn what works, not to
read anybody's roster, which still lives only here and in your own sync copy.
"Tus datos" explains it and has the off switch; the encuesta page a voter
lands on never loads it at all. See "Analytics" in
[PROJECT.md](./PROJECT.md).

Photos are centre-cropped and re-encoded on upload: a 1.7 MB camera photo lands
at a 256px square, usually 10–25 KB and never more than 60, which is what makes
storing them inline viable at all. They can
be pasted straight in with Ctrl/⌘+V — most of them start as a screenshot or
something someone just sent — so nothing has to go via the filesystem first.

Sharing produces a PNG of the pitch, drawn on a canvas from the same geometry
the on-screen pitch uses (`src/lib/lineupImage.ts`), or a PNG of a whole
torneo — teams, faces and fixture — sized to whatever the night turned out to
be (`src/lib/tournamentImage.ts`), plus a plain-text list for the group chat.
None of it needs a server.

## Installed as an app

It is a PWA. Chrome offers an install button in "Tus datos"; on an iPhone the
same panel points at Compartir → Agregar a inicio, because Safari never offers
one. Installed, it gets its own icon, opens full screen with no browser bar,
and starts with no connection at all — a service worker (`public/sw.js`) keeps
the bundle and the last page it saw, and the data was never on a server to
begin with. Nothing about signing in or syncing changes: the worker only ever
answers for this site's own files and lets every Firebase request go straight
to the network.

Updates need no thought. A reload picks up the newest deploy, and the worker
itself swaps in once the last tab is closed.

## Deploying

Pushing to `main` builds and publishes to GitHub Pages via
`.github/workflows/deploy.yml`. There is nothing to configure — the build takes
no secrets.

`./deploy.sh` runs the checks and the build, pushes, and watches the run to
completion. It never overwrites commits pushed from elsewhere that this clone
has not pulled.

## Not built yet

- **A team's own record across torneos.** A torneo has its table, but a
  saved team has no all-time won/lost tally and no rating yet.
- **Other tournament formats.** Liga and copa only: no el que gana se queda
  kept game by game, no liga with a final, no head-to-head tiebreaks.
- **The year in fútbol.** A recap per player at the end of the year — games,
  wins, torneos, cups — as one image to share. Everything it would read is
  already there: every torneo game is a match on the record, and each
  torneo's finish is read off them on the ficha.
- **Free placement on the pitch.** Positions currently come from a formation;
  dragging a player anywhere on the grass is the obvious next step.
- **Sharing a roster with somebody else.** Sync copies your data between *your*
  devices. Two people cannot edit one plantel: there is no invite and no shared
  team, and each account is walled off from every other by design.
- **Head-to-head history.** Each player has a record; pairs do not. "Wins 80% of
  the time he is on your side" is the obvious next thing to read off the same
  matches.
- **Anything that moves money.** No alias, no QR, no payment link. The app says
  who owes what; the transfer happens where it always happened.
- **Ratings that learn from results.** The 0-100 numbers stay hand-entered, or
  adopted from an encuesta on purpose. Moving them from who won on Thursday
  would turn one bad night into a downgrade, and nobody asked the app to have
  opinions.
