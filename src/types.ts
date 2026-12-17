/**
 * Domain model for Fulbito.
 *
 * Design note: every rating in this app is optional except `Player.rating`.
 * Real rosters are built incrementally — you always know roughly how good
 * someone is, you rarely know their exact stamina. Everything downstream is
 * built to degrade gracefully as data thins out rather than to demand it.
 */

import { clampCourtCost, type PaymentBook } from "./lib/court.js";
import type { ReviewBook } from "./lib/reviews.js";
import { isVideoAddress, type MatchVideo } from "./lib/video.js";
import { normalizeTagList } from "./lib/tags.js";
import { byMatchOrder } from "./lib/matchOrder.js";
import { todayIso } from "./lib/dates.js";

export type PlayerId = string & { readonly __brand: "PlayerId" };
export type MatchId = string & { readonly __brand: "MatchId" };
export type TeamId = string & { readonly __brand: "TeamId" };

/** Coarse pitch role. Slots on the pitch and role ratings share this vocabulary. */
export const ROLES = ["GK", "DEF", "MID", "FWD"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  GK: "Arquero",
  DEF: "Defensor",
  MID: "Mediocampista",
  FWD: "Delantero",
};

/** Plural form, for lines that field more than one. */
export const ROLE_LABELS_PLURAL: Record<Role, string> = {
  GK: "Arqueros",
  DEF: "Defensores",
  MID: "Mediocampistas",
  FWD: "Delanteros",
};

/**
 * Badge-sized labels. The `Role` keys themselves stay in English because they
 * are persisted in saved data and in the export file; only what reaches a
 * screen gets translated.
 */
export const ROLE_SHORT: Record<Role, string> = {
  GK: "ARQ",
  DEF: "DEF",
  MID: "MED",
  FWD: "DEL",
};

/** Fine-grained attributes. All optional, all 0..100. */
export const ATTRIBUTES = [
  "pace",
  "shooting",
  "passing",
  "dribbling",
  "teamplay",
  "defending",
  "physical",
  "stamina",
] as const;
export type AttributeKey = (typeof ATTRIBUTES)[number];

export const ATTRIBUTE_LABELS: Record<AttributeKey, string> = {
  pace: "Pique",
  shooting: "Definición",
  passing: "Pase",
  dribbling: "Gambeta",
  teamplay: "Juego en equipo",
  defending: "Marca",
  physical: "Físico",
  stamina: "Aguante",
};

export type Foot = "left" | "right" | "both";

export interface Player {
  id: PlayerId;
  firstName: string;
  lastName: string;
  /** What people actually shout on the pitch. Shown on the lineup when set. */
  nickname: string;
  /** Square JPEG data URL, downscaled on upload. Empty string when unset. */
  avatar: string;
  /**
   * Which scale the numbers below are on. Always `RATING_SCALE` in memory —
   * `normalizePlayer` converts anything older on the way in — and written out
   * so the record stays self-describing wherever it ends up. See
   * `toCurrentScale`.
   */
  ratingScale: number;
  /** The one required number: overall level, 0..100. */
  rating: number;
  /** Optional per-role overrides, e.g. a 60 outfield who is a 90 in goal. */
  roleRatings: Partial<Record<Role, number>>;
  /** Optional fine-grained attributes, 0..100. */
  attributes: Partial<Record<AttributeKey, number>>;
  foot?: Foot;
  /**
   * People this player would rather not share a side with.
   *
   * Stored one-directionally, on whoever said it, and read as symmetric: if
   * either of two people has the other on their list, the pair is kept apart.
   * Storing it both ways instead would mean one tap writing two records, and a
   * backup merge could then resurrect half of a preference that was undone.
   * See `lib/avoid.ts`, which is the only thing that reads this.
   */
  avoid: PlayerId[];
  /**
   * People this player had better share a side with — the mirror of `avoid`,
   * stored and read the same way. Unlike `avoid` it is transitive in effect:
   * one team per person means A with B and B with C puts A with C, so the
   * chains these lists form are the groups. See `lib/together.ts`, which is
   * the only thing that reads this.
   */
  together: PlayerId[];
  /**
   * People this player knows well — they have played together for years,
   * they get on — marked for a balance profile's Química manual: a bonus for
   * the side that has them together, and if the profile says so a nudge to
   * put them on one. Softer than `together`, which is a rule. Stored on
   * whoever was marked first and read both ways (`lib/profiles.ts`).
   * Optional: absent on everybody nobody has marked.
   */
  bonds?: PlayerId[];
  /**
   * When the account holder said "this ficha is me", for Mi perfil. Absent on
   * everybody else. On the record, not in a setting, so the pick syncs to
   * every device like the rest of the player; the latest one wins if a merge
   * leaves two (`lib/me.ts`). Not an opinion about anybody, and read only by
   * the account's own Mi perfil.
   */
  me?: string;
  /**
   * Which crews this player belongs to: the laburo, the barrio, the ones who
   * only turn up in summer. Free text, no fixed vocabulary, and read by
   * exactly one thing — the filter on the roster and on the squad list. See
   * `lib/tags.ts`.
   */
  tags: string[];
  notes: string;
  updatedAt: string;
}

export type TeamKey = "A" | "B";

/** How the optimiser compares two teams of possibly different sizes. */
export type BalanceBasis = "total" | "average";

export interface TeamConfig {
  name: string;
  /** Which bibs this side got tonight. See `KITS`, and `lib/kits.ts`. */
  kit: KitId;
  formationId: string;
  /**
   * The saved `Team` this side *is*, when it came from one. Absent on a side
   * somebody picked by hand. It is what lets renaming Los Pibes on Equipos
   * rename them on every match they play, and what a torneo's table groups
   * results by. See `lib/teamLinks.ts`.
   */
  teamId?: TeamId;
}

/**
 * The bibs, and the whole vocabulary of colour in this app.
 *
 * Claros against oscuros is what most picked games actually look like, so it
 * is the pair a new match opens with — but plenty of groups own one set of
 * pecheras in whatever colour the club had, and being told they are playing in
 * white when they are visibly in orange makes every screen slightly wrong. So
 * the kit is picked, per side, per match: it is a fact about the night rather
 * than about the team (`Team` deliberately has none), and `lib/kits.ts` is the
 * one place that decides what a tap on a colour means.
 *
 * Adding one here is enough: every screen, both PNGs and the shared text read
 * the colour off this table, and `normalizeKit` falls back to the side's
 * default for anything it does not recognise — so a blob written by a newer
 * build lands as claros against oscuros rather than as a crash.
 */
export const KIT_IDS = [
  "light",
  "dark",
  "red",
  "blue",
  "green",
  "yellow",
  "orange",
  "purple",
] as const;
export type KitId = (typeof KIT_IDS)[number];

export interface Kit {
  id: KitId;
  label: string;
  /** Shirt fill. */
  fill: string;
  /**
   * Ring around the avatar on the pitch — the same colour, except where the
   * fill is too close to the grass or the card to be seen against it.
   */
  ring: string;
  /** Text colour that reads on `fill`. */
  text: string;
  /** Soft background for panels: `fill` (or `ring`) at a low alpha. */
  soft: string;
}

export const KITS: Record<KitId, Kit> = {
  light: {
    id: "light",
    label: "Claros",
    fill: "#e8ecf2",
    ring: "#e8ecf2",
    text: "#0b1220",
    soft: "rgba(232,236,242,0.12)",
  },
  dark: {
    id: "dark",
    label: "Oscuros",
    fill: "#161c2b",
    ring: "#5b6caf",
    text: "#e8ecf2",
    soft: "rgba(91,108,175,0.16)",
  },
  red: {
    id: "red",
    label: "Rojos",
    fill: "#ef5f6b",
    ring: "#ef5f6b",
    text: "#1f0709",
    soft: "rgba(239,95,107,0.16)",
  },
  blue: {
    id: "blue",
    label: "Azules",
    fill: "#5b8def",
    ring: "#5b8def",
    text: "#08101f",
    soft: "rgba(91,141,239,0.16)",
  },
  green: {
    id: "green",
    label: "Verdes",
    fill: "#4fbf85",
    ring: "#4fbf85",
    text: "#04150c",
    soft: "rgba(79,191,133,0.16)",
  },
  yellow: {
    id: "yellow",
    label: "Amarillos",
    fill: "#e5c257",
    ring: "#e5c257",
    text: "#1a1403",
    soft: "rgba(229,194,87,0.16)",
  },
  orange: {
    id: "orange",
    label: "Naranjas",
    fill: "#ef9a4f",
    ring: "#ef9a4f",
    text: "#1c0f03",
    soft: "rgba(239,154,79,0.16)",
  },
  purple: {
    id: "purple",
    label: "Violetas",
    fill: "#a97bef",
    ring: "#a97bef",
    text: "#12061f",
    soft: "rgba(169,123,239,0.16)",
  },
};

/** Shirt colour as an emoji, for plain-text exports into a group chat. */
export const KIT_EMOJI: Record<KitId, string> = {
  light: "🤍",
  dark: "🖤",
  red: "🔴",
  blue: "🔵",
  green: "🟢",
  yellow: "🟡",
  orange: "🟠",
  purple: "🟣",
};

/**
 * How a match ended.
 *
 * `null` until someone writes it down, and that is not the same thing as 0-0:
 * a game nobody has played yet, a game nobody bothered to record, and a
 * goalless draw are three different states, and collapsing them would put a
 * scoreline on every match in the list whether or not it was ever played.
 */
export interface MatchResult {
  goalsA: number;
  goalsB: number;
}

/** Nobody scores a hundred. A stray keystroke should not claim they did. */
export const MAX_GOALS = 99;

export function clampGoals(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_GOALS, Math.max(0, Math.floor(value)));
}

export interface Match {
  id: MatchId;
  name: string;
  /** ISO date (yyyy-MM-dd). */
  date: string;
  teamA: TeamConfig;
  teamB: TeamConfig;
  /**
   * Everyone playing. There is no separate bench: in pickup football everyone
   * who turned up goes on, and an odd number simply means uneven sides.
   */
  squad: PlayerId[];
  /** Players forced onto a given side before balancing. */
  pins: Partial<Record<PlayerId, TeamKey>>;
  /** Players per side. Always sums to `squad.length`. */
  sizeA: number;
  sizeB: number;
  /** Slot index -> player, `null` for an empty slot. Length = formation size. */
  lineupA: (PlayerId | null)[];
  lineupB: (PlayerId | null)[];
  basis: BalanceBasis;
  /**
   * Whether the split honours `Player.avoid`. Per match rather than global:
   * the two who are not speaking this week are usually fine by the next one,
   * and a global switch would make that a settings trip instead of a tap.
   */
  respectAvoids: boolean;
  /**
   * Whether the split honours `Player.together`. Its own switch rather than a
   * shared one with `respectAvoids`: a night that wants balancing over
   * friendships still wants the two who fight kept apart.
   */
  respectTogether: boolean;
  /**
   * Which scale `handicap` is on. Same story as `Player.ratingScale`, and it
   * is here for the same reason: a stored 1.5 is a shove on the old scale and
   * a rounding error on this one, and only the record can say which it meant.
   */
  ratingScale: number;
  /**
   * Strength edge, in rating points per player, that team A is *meant* to
   * have. 0 is a fair game; nudge it to deliberately stack one side.
   */
  handicap: number;
  /** The scoreline, once it is known. See `MatchResult`. */
  result: MatchResult | null;
  /**
   * What the pitch cost, in whole pesos. 0 until somebody says.
   *
   * Per match rather than a setting, because it is per match: the cancha of
   * the Tuesday game and the one with lights on Saturday are two prices, and
   * both of them went up last month.
   */
  courtCost: number;
  /**
   * Who has already put their part in, and who got bancado.
   *
   * Same shape as `pins`, and read only for the people in `squad` — see
   * `lib/court.ts`, which is the only thing that reads this.
   */
  payments: PaymentBook;
  /**
   * Whatever needs saying about this game, in free text: quién trajo la
   * pelota, quién se lesionó, por qué el 8-1 no cuenta.
   *
   * Stored exactly as it was typed, spaces at the ends included. Trimming on
   * the way in would fight the cursor — you could never type a space between
   * two words — so *whether there is a note here at all* is decided on the way
   * out instead. `lib/matchNotes.ts` is the only thing that reads this.
   */
  notes: string;
  /**
   * El uno x uno: one free-text line per player about how *they* went, keyed
   * by who it is about. Absent means nothing written about that one.
   *
   * On the match rather than on the player because it is a fact about a night
   * and not about a person — one bad Thursday is not a downgrade, and
   * `Player.notes` is where the standing opinion lives. Stored exactly as
   * typed, for the same reason `notes` above is. `lib/reviews.ts` is the only
   * thing that reads this.
   */
  reviews: ReviewBook;
  /**
   * What the owner made of the pronóstico once the result was in: por qué
   * el modelo se comió el 2-6, que faltó el arquero, que se jugó cuarenta
   * minutos nomás. Free text about the *forecast*, as distinct from `notes`,
   * which is about the night — a note that "el promedio le erró feo" is not
   * something you want above the scoreboard every time you open the match.
   * Stored exactly as typed, for the same reason `notes` is, and read by
   * exactly one thing: the Pronóstico tab. See `lib/forecastScore.ts`.
   */
  forecastNotes: string;
  /**
   * Where the recordings of this game live: a link each, with a label. A
   * list from the start, because the cancha's cameras hand over one file per
   * half. Never a file — the app stores addresses, and YouTube stores the
   * gigabyte. `lib/video.ts` is the only thing that reads this, and it is
   * the one thing about the night that *does* go out in the shared text.
   */
  videos: MatchVideo[];
  /**
   * Which torneo this game belongs to, and where on its board it sits. Absent
   * on an ordinary match. There is no separate tournament record: a torneo is
   * the set of matches carrying the same `id`, read back by `lib/liga.ts`.
   */
  tournament?: MatchTournament;
  /**
   * What makes this match a torneo: the night when more than two teams share
   * the canchas. Absent on an ordinary match.
   *
   * The match you made for the night stays the night — the squad, la lista,
   * the money, the notes and the videos are all about everybody who came —
   * and this holds what is new: the teams, how they are decided, and how many
   * canchas are running. Each game is a match of its own, tagged with this
   * match's id in `tournament` and with its teams in `torneoGame`. See
   * `lib/torneo.ts`.
   */
  torneo?: Torneo;
  /** On a game of a torneo armado in a match: which teams, and where on the board. */
  torneoGame?: MatchTorneoGame;
  updatedAt: string;
}

export interface MatchTournament {
  id: string;
  name: string;
  /** 1-based. Every game in one turn kicks off together. */
  turn: number;
  /** 1-based. */
  field: number;
}

/**
 * How a torneo is decided.
 *
 * - **Liga**: todos contra todos, three points a win, and the table says who
 *   won. Every game is known before a ball is kicked.
 * - **Copa**: eliminación. Lose and you are out; the final decides it and the
 *   two who lost the semis can play for third. Who plays the later rounds is
 *   only known as the earlier ones finish — see `lib/copa.ts`.
 */
export type TorneoFormat = "liga" | "copa";

/** One of a torneo's teams: what the night calls it, its bibs and its people. */
export interface TorneoTeam {
  /** As typed. Blank shows the bibs' name, "Rojos" — see `torneoTeamName`. */
  name: string;
  /** The bibs. No two teams of one torneo wear the same. */
  kit: KitId;
  /** How many it gets. The split fills exactly this many. */
  size: number;
  /** Who is in it, once armado. Empty until then. */
  players: PlayerId[];
}

export interface Torneo {
  format: TorneoFormat;
  /** Three or more. Two teams is a match, and the match screen already is one. */
  teams: TorneoTeam[];
  /** Players nailed to a team before the split, by index into `teams`. */
  pins: Partial<Record<PlayerId, number>>;
  /** Canchas running at once: how the games are packed into turns, and what the night costs. */
  fields: number;
  /**
   * What one cancha costs, in whole pesos. While it is above zero the match's
   * `courtCost` is this times `fields`, so the money follows the canchas.
   */
  fieldPrice: number;
  /** Deal the keepers out one a team, the way `lib/keepers.ts` does. */
  spreadKeepers: boolean;
  /** Copa only: whether the two who lost the semis play for third. */
  thirdPlace: boolean;
  /** How each game is played — "a 2 goles", "10 minutos" — as typed, for the grupo. */
  rule: string;
}

export interface MatchTorneoGame {
  /** Which of the torneo's teams stand on side A and side B, by index. */
  sides: [number, number];
  /** Copa only: the round, 1-based. The last round holds the final. */
  round?: number;
  /**
   * Copa only: the game within its round, 0-based. In the last round slot 0
   * is the final and slot 1 the third-place game.
   */
  slot?: number;
  /** Copa only: who went through when it finished level — los penales. */
  decider?: TeamKey;
}

/**
 * A side that exists between games.
 *
 * Not a `TeamConfig`, and the difference is the whole reason this type exists.
 * A `TeamConfig` is one side of *one match*: what they were called that night,
 * which bibs they got, what shape they played. A `Team` is the group of people
 * — Los Pibes, the ones from the laburo, the Thursday side — who turn up week
 * after week and are still the same team next Thursday.
 *
 * Deliberately just a name and a list of people:
 *
 * - **No kit.** The colour is a fact about a game, not about a team: two saved
 *   teams both remembering "we wear red" would put two identical sides on one
 *   pitch, and whoever brought the pecheras decides on the night anyway.
 *   Loading a team into a match sets its *name* and leaves the bibs alone —
 *   they are picked per side, per match. See `KITS` and `lib/kits.ts`.
 * - **No formation.** The shape depends on how many turned up, which is a
 *   question a saved team cannot answer.
 * - **No rating, no record.** Both are read off the players and the matches,
 *   the same way a player's record is. See the invariant in `PROJECT.md`.
 */
export interface Team {
  id: TeamId;
  name: string;
  /** Who is in it. Ids of players since deleted are kept; see `normalizeTeam`. */
  players: PlayerId[];
  updatedAt: string;
}

export interface DeletedEntry {
  id: string;
  deletedAt: string;
}

export interface AppData {
  players: Player[];
  matches: Match[];
  teams: Team[];
  deletedPlayers: DeletedEntry[];
  deletedMatches: DeletedEntry[];
  deletedTeams: DeletedEntry[];
}

export const EMPTY_APP_DATA: AppData = {
  players: [],
  matches: [],
  teams: [],
  deletedPlayers: [],
  deletedMatches: [],
  deletedTeams: [],
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export function generateId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function newPlayerId(): PlayerId {
  return generateId() as PlayerId;
}

/**
 * Somebody who does not exist yet: a name, the form's starting 60, nothing
 * else. What "Jugador nuevo" opens on, and what a pasted list's new names
 * become.
 */
export function blankPlayer(seedName = ""): Player {
  return {
    id: newPlayerId(),
    firstName: seedName,
    lastName: "",
    nickname: "",
    avatar: "",
    ratingScale: RATING_SCALE,
    rating: 60,
    roleRatings: {},
    attributes: {},
    avoid: [],
    together: [],
    tags: [],
    notes: "",
    updatedAt: new Date().toISOString(),
  };
}

export function newMatchId(): MatchId {
  return generateId() as MatchId;
}

export function newTeamId(): TeamId {
  return generateId() as TeamId;
}

/** The name a nameless team is shown and shared under. */
export const UNNAMED_TEAM = "Equipo sin nombre";

export function teamDisplayName(team: Team): string {
  const name = team.name.trim();
  return name === "" ? UNNAMED_TEAM : name;
}

/**
 * Is there enough of a name here to be a roster entry?
 *
 * The gate the form autosave leans on: a draft with nothing to call it by is
 * someone who opened "Jugador nuevo" and thought better of it, not a player,
 * and writing it down would leave a nameless ghost in the roster.
 */
export function hasName(
  player: Pick<Player, "firstName" | "lastName" | "nickname">,
): boolean {
  return (
    player.firstName.trim() !== "" ||
    player.lastName.trim() !== "" ||
    player.nickname.trim() !== ""
  );
}

export function playerDisplayName(player: Player): string {
  if (player.nickname.trim() !== "") return player.nickname.trim();
  const first = player.firstName.trim();
  const last = player.lastName.trim();
  if (first !== "" && last !== "") return `${first} ${last}`;
  return first !== "" ? first : last !== "" ? last : "Sin nombre";
}

/** Short label used on the pitch, where horizontal room is scarce. */
export function playerShortName(player: Player): string {
  if (player.nickname.trim() !== "") return player.nickname.trim();
  const first = player.firstName.trim();
  const last = player.lastName.trim();
  if (first !== "" && last !== "") return `${first} ${last.charAt(0)}.`;
  return first !== "" ? first : last !== "" ? last : "?";
}

export function playerInitials(player: Player): string {
  const first = player.firstName.trim();
  const last = player.lastName.trim();
  if (first !== "" || last !== "") {
    return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase() || "?";
  }
  const nick = player.nickname.trim();
  return nick.slice(0, 2).toUpperCase() || "?";
}

/* ------------------------------------------------------------------ */
/* The scale                                                           */
/* ------------------------------------------------------------------ */

/**
 * Ratings run 0 to 100.
 *
 * They used to run 1 to 10, and the reason for the change is the encuesta: a
 * median of ten people's integers lands on a 7 or a 7.5 and nothing in
 * between, so a room that genuinely thinks somebody is a bit better than the
 * other 7 has no way to say it. A hundred steps is the smallest scale where
 * "he's a notch above" is a number rather than a rounding argument, and where
 * two sides can come out 68.4 against 67.9 instead of tying at 7.
 *
 * Every threshold in the app is expressed against these three, so moving the
 * scale again is editing this block and nothing else. Anything comparing a
 * rating to a bare literal is a bug waiting for the next change of mind.
 */
export const RATING_MIN = 0;
export const RATING_MAX = 100;

/** What an unrated player is worth: the middle, not the bottom. */
export const RATING_DEFAULT = 50;

/**
 * The scale a stored record was written on.
 *
 * Written on every record from now on, and **absent means 1–10** — the old
 * scale, from before this existed. That marker is not decoration and it is not
 * a heuristic that could be replaced by "small numbers must be old ones":
 * 8 is a perfectly good rating on both scales, so a number cannot say which
 * one it was written against and only the record itself can.
 *
 * It lives on each record rather than once on the blob because a record is
 * what travels. Sync moves one player at a time; a backup file exported in
 * 2025 can be imported in 2027; a Firestore document written by a phone that
 * has not reloaded yet lands next to one written by a laptop that has. Each of
 * those arrives on its own and has to be able to say what it means.
 */
export const RATING_SCALE = 100;

/**
 * The top of the scale ratings used to be written on, and the reason a second
 * migration is impossible rather than merely unlikely.
 *
 * `clampRating` pinned every stored number to 1..10 on the way in, for the
 * whole life of that scale. So a stored value above 10 **cannot** be an
 * old-scale rating, whatever its record does or does not say about itself.
 */
const OLD_RATING_MAX = 10;

/**
 * A rating from a record written on `scale`, brought onto the current one.
 *
 * Two things decide, and the order matters. The marker is the authority — it
 * is the only thing that can tell an old 8 from a new one. But the *range* is
 * a veto over it, and that veto is what this function was missing.
 *
 * A record whose marker has gone missing gets read as old-scale, and a marker
 * can go missing for a reason that has nothing to do with the record being
 * old: any writer that does not know the field exists drops it. That is not
 * hypothetical. A tab still running the previous build reads a migrated 70,
 * clamps it to its own maximum of 10, writes it back without a marker, and the
 * next load multiplies it again — 7 became 70 became 100, for everybody at
 * once, because every value ≥ 10 clamps to exactly the same place.
 *
 * Hence the veto: 1..10 maps onto 10..100 and **never needs clamping**, so a
 * migration that would clamp is not a migration, it is a number being
 * destroyed. Refusing it costs nothing real — the only values it declines to
 * touch are ones the old scale could not have held — and it makes the whole
 * operation idempotent by construction rather than by bookkeeping.
 */
export function toCurrentScale(value: number, scale: number | undefined): number {
  if (scale === RATING_SCALE) return clampRating(value);
  if (value > OLD_RATING_MAX) return clampRating(value);
  // The only other scale that has ever existed. 1..10 maps onto 10..100, so a
  // 7 becomes a 70 and nobody's roster changes shape — the numbers are the
  // same opinions with a zero on the end.
  return clampRating(value * 10);
}

export function clampRating(value: number): number {
  if (!Number.isFinite(value)) return RATING_DEFAULT;
  return Math.min(RATING_MAX, Math.max(RATING_MIN, value));
}

/**
 * The most one side can be handed, in rating points per player.
 *
 * Three tenths of the scale. Past that the optimiser is not balancing a game
 * any more, it is being told the answer.
 */
export const HANDICAP_LIMIT = 30;

export function clampHandicap(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(HANDICAP_LIMIT, Math.max(-HANDICAP_LIMIT, value));
}

/** The old clamp on `Match.handicap`. Same veto as `toCurrentScale`. */
const OLD_HANDICAP_LIMIT = 3;

/** A handicap written on `scale`, brought onto the current one. */
export function toHandicapScale(value: number, scale: number | undefined): number {
  if (scale === RATING_SCALE) return value;
  if (Math.abs(value) > OLD_HANDICAP_LIMIT) return value;
  return value * 10;
}

/* ------------------------------------------------------------------ */
/* Normalisation — everything crossing a storage boundary goes through */
/* here, so a hand-edited localStorage blob or a half-written cloud    */
/* doc can never crash the app.                                        */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function num(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function strArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function normalizeRoleRatings(
  value: unknown,
  scale: number | undefined,
): Partial<Record<Role, number>> {
  const out: Partial<Record<Role, number>> = {};
  if (!isRecord(value)) return out;
  for (const role of ROLES) {
    const raw = value[role];
    if (typeof raw === "number" && Number.isFinite(raw)) {
      out[role] = toCurrentScale(raw, scale);
    }
  }
  return out;
}

function normalizeAttributes(
  value: unknown,
  scale: number | undefined,
): Partial<Record<AttributeKey, number>> {
  const out: Partial<Record<AttributeKey, number>> = {};
  if (!isRecord(value)) return out;
  for (const key of ATTRIBUTES) {
    const raw = value[key];
    if (typeof raw === "number" && Number.isFinite(raw)) {
      out[key] = toCurrentScale(raw, scale);
    }
  }
  return out;
}

/**
 * A list of other people — who to keep this player away from, or with.
 *
 * Deduped, and stripped of the player themselves: an id pointing at its own
 * record would make `lib/avoid.ts` report someone as an unavoidable conflict
 * with themselves, which no split could ever resolve, and `lib/together.ts`
 * would count a pair nothing can separate. Ids of players since deleted are
 * kept — they cost nothing, they never appear in a squad, and dropping them
 * here would make an import order-dependent.
 */
function normalizePeople(value: unknown, selfId: string): PlayerId[] {
  const ids = new Set<string>();
  for (const id of strArray(value)) {
    if (id === "" || id === selfId) continue;
    ids.add(id);
  }
  return [...ids] as PlayerId[];
}

function normalizeFoot(value: unknown): Foot | undefined {
  return value === "left" || value === "right" || value === "both" ? value : undefined;
}

/**
 * The fields of a stored record that this build does not know, as they came.
 *
 * Every normalizer below rebuilds a record field by field, which is what lets
 * a hand-edited blob never crash the app — and it used to drop everything it
 * did not list. That is fine for junk and a slow data-loss bug for a field a
 * *newer* build added: a phone still running the previous build reads the
 * record, saves it back without the field under the same stamp, the copy
 * without it wins the tie after the reload, and the next edit anywhere writes
 * it over the cloud's. So what a build does not understand it carries along,
 * untouched, and every field it does know still goes through its normalizer.
 *
 * The lists are `Record<keyof …, true>`, so a field added to a type and not
 * to its list does not compile — a known field must never slip past its
 * normalizer by being mistaken for an unknown one.
 */
function unknownFields(raw: Record<string, unknown>, known: object): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!Object.prototype.hasOwnProperty.call(known, key) && value !== undefined) out[key] = value;
  }
  return out;
}

const PLAYER_FIELDS: Record<keyof Player, true> = {
  id: true,
  firstName: true,
  lastName: true,
  nickname: true,
  avatar: true,
  ratingScale: true,
  rating: true,
  roleRatings: true,
  attributes: true,
  foot: true,
  avoid: true,
  together: true,
  bonds: true,
  me: true,
  tags: true,
  notes: true,
  updatedAt: true,
};

const MATCH_FIELDS: Record<keyof Match, true> = {
  id: true,
  name: true,
  date: true,
  teamA: true,
  teamB: true,
  squad: true,
  pins: true,
  sizeA: true,
  sizeB: true,
  lineupA: true,
  lineupB: true,
  basis: true,
  respectAvoids: true,
  respectTogether: true,
  ratingScale: true,
  handicap: true,
  result: true,
  courtCost: true,
  payments: true,
  notes: true,
  reviews: true,
  forecastNotes: true,
  videos: true,
  tournament: true,
  torneo: true,
  torneoGame: true,
  updatedAt: true,
};

const TORNEO_FIELDS: Record<keyof Torneo, true> = {
  format: true,
  teams: true,
  pins: true,
  fields: true,
  fieldPrice: true,
  spreadKeepers: true,
  thirdPlace: true,
  rule: true,
};

const TORNEO_TEAM_FIELDS: Record<keyof TorneoTeam, true> = {
  name: true,
  kit: true,
  size: true,
  players: true,
};

const TORNEO_GAME_FIELDS: Record<keyof MatchTorneoGame, true> = {
  sides: true,
  round: true,
  slot: true,
  decider: true,
};

const TEAM_FIELDS: Record<keyof Team, true> = {
  id: true,
  name: true,
  players: true,
  updatedAt: true,
};

function normalizePlayer(raw: unknown): Player | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  if (id === "") return null;
  // Absent on everything written before the scale changed, which is exactly
  // what tells us the numbers below are 1–10 and need a zero on the end.
  const scale = typeof raw.ratingScale === "number" ? raw.ratingScale : undefined;
  const player: Player = {
    id: id as PlayerId,
    firstName: str(raw.firstName),
    lastName: str(raw.lastName),
    nickname: str(raw.nickname),
    avatar: str(raw.avatar),
    ratingScale: RATING_SCALE,
    rating: toCurrentScale(num(raw.rating, scale === RATING_SCALE ? RATING_DEFAULT : 5), scale),
    roleRatings: normalizeRoleRatings(raw.roleRatings, scale),
    attributes: normalizeAttributes(raw.attributes, scale),
    avoid: normalizePeople(raw.avoid, id),
    // Absent on every player written before the preference existed, which is
    // the same state as one nobody has been paired with yet.
    together: normalizePeople(raw.together, id),
    tags: normalizeTagList(strArray(raw.tags)),
    notes: str(raw.notes),
    updatedAt: str(raw.updatedAt, new Date(0).toISOString()),
  };
  const foot = normalizeFoot(raw.foot);
  if (foot !== undefined) player.foot = foot;
  const bonds = normalizePeople(raw.bonds, id);
  if (bonds.length > 0) player.bonds = bonds;
  const me = str(raw.me);
  if (me !== "") player.me = me;
  return { ...unknownFields(raw, PLAYER_FIELDS), ...player };
}

function normalizeKit(value: unknown, fallback: KitId): KitId {
  return KIT_IDS.includes(value as KitId) ? (value as KitId) : fallback;
}

function normalizeTeamConfig(raw: unknown, fallback: TeamConfig): TeamConfig {
  if (!isRecord(raw)) return { ...fallback };
  const teamId = str(raw.teamId);
  return {
    name: str(raw.name, fallback.name),
    kit: normalizeKit(raw.kit, fallback.kit),
    formationId: str(raw.formationId, fallback.formationId),
    // Only present when set, so a side nobody linked round-trips as it was.
    ...(teamId === "" ? {} : { teamId: teamId as TeamId }),
  };
}

function positiveInt(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 1
    ? Math.floor(value)
    : 1;
}

function normalizeMatchTournament(value: unknown): MatchTournament | undefined {
  if (!isRecord(value)) return undefined;
  const id = str(value.id);
  if (id === "") return undefined;
  return {
    id,
    name: str(value.name, "Torneo"),
    turn: positiveInt(value.turn),
    field: positiveInt(value.field),
  };
}

function normalizeLineup(value: unknown): (PlayerId | null)[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => (typeof entry === "string" && entry !== "" ? (entry as PlayerId) : null));
}

function normalizePins(value: unknown): Partial<Record<PlayerId, TeamKey>> {
  const out: Partial<Record<PlayerId, TeamKey>> = {};
  if (!isRecord(value)) return out;
  for (const [key, side] of Object.entries(value)) {
    if (side === "A" || side === "B") out[key as PlayerId] = side;
  }
  return out;
}

/**
 * Stored payment records.
 *
 * Anything that is not one of the two states is dropped rather than guessed
 * at: an unrecognised value means "they owe", which is the state somebody
 * lands in by doing nothing, so a blob from a future version can only ever
 * ask for the money again.
 */
function normalizePayments(value: unknown): PaymentBook {
  const out: PaymentBook = {};
  if (!isRecord(value)) return out;
  for (const [key, state] of Object.entries(value)) {
    if (state === "paid" || state === "comped") out[key as PlayerId] = state;
  }
  return out;
}

/**
 * Stored uno x uno lines.
 *
 * Anything that is not a string is dropped rather than coerced: `String(null)`
 * would put the word "null" in somebody's box, and a review nobody wrote is
 * exactly what "absent" already means. `""` is dropped for the same reason
 * `setReview` drops it — it is the absent state wearing a key.
 */
function normalizeReviews(value: unknown): ReviewBook {
  const out: ReviewBook = {};
  if (!isRecord(value)) return out;
  for (const [key, review] of Object.entries(value)) {
    if (typeof review === "string" && review !== "") out[key as PlayerId] = review;
  }
  return out;
}

/**
 * Stored recordings.
 *
 * An entry with no address is dropped rather than kept as a blank tile: an
 * address is the whole of what a video *is* here, and `addVideo` never
 * writes one without. The label is kept as typed, like `notes`; the address
 * is trimmed, because it was never prose.
 *
 * So is an entry whose address is not an `http(s)` one, by the same test
 * `addVideo` stores with (`isVideoAddress`), so nothing the form ever wrote
 * is lost. It used to be kept, for the screen to show as a link that goes
 * nowhere — but this is the door for every match this app reads, another
 * account's included when the owner uses Ver como, and a `javascript:`
 * "video" there is a script on this origin one click away. The recap's own
 * reader has always dropped them the same way.
 */
function normalizeVideos(value: unknown): MatchVideo[] {
  if (!Array.isArray(value)) return [];
  const out: MatchVideo[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const url = str(entry.url).trim();
    // The same address twice is once — `addVideo` never writes it, and the
    // screen keys its tiles on the address.
    if (url === "" || seen.has(url) || !isVideoAddress(url)) continue;
    seen.add(url);
    out.push({ url, label: str(entry.label) });
  }
  return out;
}

export const DEFAULT_TEAM_A: TeamConfig = {
  name: "Claros",
  kit: "light",
  formationId: "5-1-2-1",
};
export const DEFAULT_TEAM_B: TeamConfig = {
  name: "Oscuros",
  kit: "dark",
  formationId: "5-1-2-1",
};

/** Team sizes are clamped to something a pitch can actually hold. */
function normalizeSize(value: unknown, fallback: number): number {
  const parsed = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(11, Math.max(0, parsed));
}

/**
 * A stored scoreline, or nothing.
 *
 * Half a result is no result: a blob carrying one side's goals and not the
 * other says nothing about how the game ended, and inventing a 0 for the
 * missing side would put a fabricated scoreline on screen as if it were typed.
 */
function normalizeResult(value: unknown): MatchResult | null {
  if (!isRecord(value)) return null;
  if (typeof value.goalsA !== "number" || typeof value.goalsB !== "number") return null;
  if (!Number.isFinite(value.goalsA) || !Number.isFinite(value.goalsB)) return null;
  return { goalsA: clampGoals(value.goalsA), goalsB: clampGoals(value.goalsB) };
}

function normalizeMatch(raw: unknown): Match | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  if (id === "") return null;
  const basis = raw.basis === "average" ? "average" : "total";
  const squad = strArray(raw.squad) as PlayerId[];
  return {
    ...unknownFields(raw, MATCH_FIELDS),
    id: id as MatchId,
    name: str(raw.name, "Picado"),
    // Today in local time: the UTC date is already tomorrow from 21:00 here.
    date: str(raw.date, todayIso()),
    teamA: normalizeTeamConfig(raw.teamA, DEFAULT_TEAM_A),
    teamB: normalizeTeamConfig(raw.teamB, DEFAULT_TEAM_B),
    squad,
    pins: normalizePins(raw.pins),
    sizeA: normalizeSize(raw.sizeA, Math.floor(squad.length / 2)),
    sizeB: normalizeSize(raw.sizeB, Math.ceil(squad.length / 2)),
    lineupA: normalizeLineup(raw.lineupA),
    lineupB: normalizeLineup(raw.lineupB),
    basis,
    // Absent means an old match, saved before the setting existed. Those
    // default to honouring the preference: someone who bothered to write down
    // that two people do not mix meant it for every match, not just new ones.
    respectAvoids: raw.respectAvoids !== false,
    respectTogether: raw.respectTogether !== false,
    ratingScale: RATING_SCALE,
    handicap: clampHandicap(
      toHandicapScale(
        num(raw.handicap, 0),
        typeof raw.ratingScale === "number" ? raw.ratingScale : undefined,
      ),
    ),
    result: normalizeResult(raw.result),
    // Absent on any match saved before the cancha had a price on it, which is
    // the same state as a match nobody has put one on yet.
    courtCost: clampCourtCost(num(raw.courtCost, 0)),
    payments: normalizePayments(raw.payments),
    // Absent on any match saved before notes existed, which is the same state
    // as a match nobody has written anything on.
    notes: str(raw.notes),
    // Absent on any match saved before the uno x uno existed, which is the
    // same state as a match nobody has written one on.
    reviews: normalizeReviews(raw.reviews),
    // Absent on any match saved before there was a pronóstico to argue
    // with, which is the same state as one nobody has written about.
    forecastNotes: str(raw.forecastNotes),
    // Absent on any match saved before recordings had a home, which is the
    // same state as a match nobody filmed.
    videos: normalizeVideos(raw.videos),
    ...tournamentField(raw.tournament),
    ...torneoField(raw.torneo),
    ...torneoGameField(raw.torneoGame),
    updatedAt: str(raw.updatedAt, new Date(0).toISOString()),
  };
}

function tournamentField(value: unknown): { tournament?: MatchTournament } {
  const tournament = normalizeMatchTournament(value);
  return tournament === undefined ? {} : { tournament };
}

/**
 * The kits a torneo's teams wear by default, in order: the bright ones first,
 * because a torneo's teams are told apart across two canchas, and claros
 * against oscuros is already what a match of two opens with.
 */
export const TORNEO_KITS: readonly KitId[] = [
  "red",
  "blue",
  "green",
  "yellow",
  "orange",
  "purple",
  "light",
  "dark",
];

function nonNegativeInt(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;
}

/**
 * A stored torneo, or nothing.
 *
 * Fewer than two teams is not a torneo of any kind, so it is dropped rather
 * than kept as something no screen can draw; two is kept, because a newer
 * build may well find a use for it. Two teams wearing the same bibs get the
 * first free kit instead, since every game of the night reads its colours off
 * these, and a pin pointing past the last team stops applying.
 */
function normalizeTorneo(value: unknown): Torneo | undefined {
  if (!isRecord(value) || !Array.isArray(value.teams)) return undefined;
  const raws = value.teams.filter(isRecord);
  const declared = raws.map((raw, index) => normalizeKit(raw.kit, TORNEO_KITS[index % TORNEO_KITS.length]));
  const worn = new Set<KitId>();
  const teams: TorneoTeam[] = [];
  raws.forEach((raw, index) => {
    let kit = declared[index];
    // The repeat takes bibs nobody else declared, so fixing one team never
    // moves another that was fine.
    if (worn.has(kit)) {
      kit =
        TORNEO_KITS.find((id) => !worn.has(id) && !declared.slice(index + 1).includes(id)) ??
        TORNEO_KITS.find((id) => !worn.has(id)) ??
        kit;
    }
    worn.add(kit);
    teams.push({
      ...unknownFields(raw, TORNEO_TEAM_FIELDS),
      name: str(raw.name),
      kit,
      size: normalizeSize(raw.size, 0),
      players: [...new Set(strArray(raw.players).filter((id) => id !== ""))] as PlayerId[],
    });
  });
  if (teams.length < 2) return undefined;

  const pins: Partial<Record<PlayerId, number>> = {};
  if (isRecord(value.pins)) {
    for (const [id, team] of Object.entries(value.pins)) {
      const index = nonNegativeInt(team);
      if (index !== undefined && index < teams.length) pins[id as PlayerId] = index;
    }
  }

  return {
    ...unknownFields(value, TORNEO_FIELDS),
    format: value.format === "copa" ? "copa" : "liga",
    teams,
    pins,
    fields: Math.min(8, positiveInt(value.fields)),
    fieldPrice: clampCourtCost(num(value.fieldPrice, 0)),
    spreadKeepers: value.spreadKeepers !== false,
    thirdPlace: value.thirdPlace !== false,
    rule: str(value.rule),
  };
}

function torneoField(value: unknown): { torneo?: Torneo } {
  const torneo = normalizeTorneo(value);
  return torneo === undefined ? {} : { torneo };
}

/** A stored game tag, or nothing: a game needs two different teams to be one. */
function normalizeTorneoGame(value: unknown): MatchTorneoGame | undefined {
  if (!isRecord(value) || !Array.isArray(value.sides) || value.sides.length !== 2) return undefined;
  const a = nonNegativeInt(value.sides[0]);
  const b = nonNegativeInt(value.sides[1]);
  if (a === undefined || b === undefined || a === b) return undefined;
  const round = typeof value.round === "number" ? positiveInt(value.round) : undefined;
  const slot = nonNegativeInt(value.slot);
  return {
    ...unknownFields(value, TORNEO_GAME_FIELDS),
    sides: [a, b],
    // The two travel together: a round without a slot says nothing about
    // where on the bracket the game sits.
    ...(round !== undefined && slot !== undefined ? { round, slot } : {}),
    ...(value.decider === "A" || value.decider === "B" ? { decider: value.decider } : {}),
  };
}

function torneoGameField(value: unknown): { torneoGame?: MatchTorneoGame } {
  const torneoGame = normalizeTorneoGame(value);
  return torneoGame === undefined ? {} : { torneoGame };
}

/**
 * A stored team.
 *
 * Ids are deduped — the same person twice on one side is not a thing a pitch
 * can hold — but ids of players since deleted are kept, for the same reason
 * `normalizePeople` keeps them: they cost nothing, every screen resolves them
 * against the roster and skips what it cannot find, and dropping them here
 * would make importing a backup depend on the order the two halves arrive in.
 */
function normalizeTeam(raw: unknown): Team | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  if (id === "") return null;
  const players = new Set(strArray(raw.players).filter((entry) => entry !== ""));
  return {
    ...unknownFields(raw, TEAM_FIELDS),
    id: id as TeamId,
    name: str(raw.name),
    players: [...players] as PlayerId[],
    updatedAt: str(raw.updatedAt, new Date(0).toISOString()),
  };
}

function normalizeDeletedEntries(value: unknown): DeletedEntry[] {
  if (!Array.isArray(value)) return [];
  const out: DeletedEntry[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const id = str(raw.id);
    if (id === "") continue;
    out.push({ id, deletedAt: str(raw.deletedAt, new Date(0).toISOString()) });
  }
  return out;
}

/** Whether a record is deleted by one of these tombstones: one at least as new. */
function goneBy(
  tombstones: readonly DeletedEntry[],
): (record: { id: string; updatedAt: string }) => boolean {
  const deletedAt = new Map(tombstones.map((entry) => [entry.id, entry.deletedAt]));
  return (record) => {
    const at = deletedAt.get(record.id);
    return at !== undefined && at >= record.updatedAt;
  };
}

export function normalizeAppData(raw: unknown): AppData {
  if (!isRecord(raw)) return { ...EMPTY_APP_DATA };

  const deletedPlayers = normalizeDeletedEntries(raw.deletedPlayers);
  const deletedMatches = normalizeDeletedEntries(raw.deletedMatches);
  const deletedTeams = normalizeDeletedEntries(raw.deletedTeams);
  // A record is gone only if its tombstone is at least as new as it is — the
  // merge's rule (`mergeAppData.ts`). A record edited after its delete is a
  // record brought back on purpose: an undo, a restore, or an edit on another
  // device that the delete never saw. Dropping it on sight used to make it
  // vanish on the next reload, or hide a newer cloud copy from every device.
  const playerGone = goneBy(deletedPlayers);
  const matchGone = goneBy(deletedMatches);
  const teamGone = goneBy(deletedTeams);

  const players = (Array.isArray(raw.players) ? raw.players : [])
    .map(normalizePlayer)
    .filter((p): p is Player => p != null && !playerGone(p));

  // Sorted here rather than trusted from the blob: this is the only door in,
  // and the order a stored blob happens to be in is the order the writes that
  // built it left behind. See `lib/matchOrder.ts`.
  const matches = (Array.isArray(raw.matches) ? raw.matches : [])
    .map(normalizeMatch)
    .filter((m): m is Match => m != null && !matchGone(m))
    .sort(byMatchOrder);

  // Absent on every blob written before teams existed, which is the same state
  // as an account that has not made one yet.
  const teams = (Array.isArray(raw.teams) ? raw.teams : [])
    .map(normalizeTeam)
    .filter((t): t is Team => t != null && !teamGone(t));

  return { players, matches, teams, deletedPlayers, deletedMatches, deletedTeams };
}
