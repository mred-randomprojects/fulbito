import type { Foot, PlayerId } from "../types.js";
import type { PlayedMatch } from "./stats.js";

/**
 * Mi perfil: which ficha of the plantel is the person holding the phone, and
 * what their own page shows about it.
 *
 * **Which one is me** is a mark on the player record (`Player.me`, the time it
 * was picked) rather than a setting of its own. A record is what sync moves,
 * so the pick follows the account to every device with no new kind of stored
 * thing; an older build carries the field along untouched like any field it
 * does not know. Picking somebody else clears the mark on whoever had it, but
 * two devices picking at once could still leave two marks after a merge, so
 * the latest pick wins on the way out rather than trusting that only one
 * exists.
 *
 * **What the page shows** is lineups and results only, never an opinion: the
 * record, the torneos and who they played next to. No rating, no attribute,
 * no note, no uno x uno, no encuesta, no figura, no debt. That list is Max's
 * (2026-12-06) and the page is built from this module and `stats.ts` /
 * `torneo.ts` alone so there is nothing else to reach for.
 */

/** The part of a player this module reads. */
export interface MeCandidate {
  id: PlayerId;
  me?: string;
}

/** The ficha marked as me, the most recent mark if a merge left two; null when none is. */
export function findMe<P extends MeCandidate>(players: readonly P[]): P | null {
  let best: P | null = null;
  for (const player of players) {
    if (player.me === undefined || player.me === "") continue;
    if (
      best === null ||
      player.me > (best.me ?? "") ||
      (player.me === best.me && player.id > best.id)
    ) {
      best = player;
    }
  }
  return best;
}

/** A copy of the player without the mark. The key goes, never `undefined`: Firestore refuses that. */
export function withoutMe<P extends MeCandidate>(player: P): P {
  const copy = { ...player };
  delete copy.me;
  return copy;
}

/**
 * The records to save so that `id` is me: that player marked at `now`, and
 * everybody else who carries a mark with it taken off. `id` null clears them
 * all ("no soy ninguno"). Only the records that change are returned.
 */
export function pickMe<P extends MeCandidate>(
  players: readonly P[],
  id: PlayerId | null,
  now: string,
): P[] {
  const out: P[] = [];
  for (const player of players) {
    if (player.id === id) out.push({ ...player, me: now });
    else if (player.me !== undefined) out.push(withoutMe(player));
  }
  return out;
}

export interface Teammate {
  id: PlayerId;
  /** Played games (with a result) on the same side. */
  games: number;
  /** Of those, the ones that side won. */
  won: number;
}

/** How many teammates the page lists. */
export const TEAMMATES_SHOWN = 5;

/**
 * Who this player shared a side with most, over every game with a result:
 * most games first, then most wins together, then by id so the order holds
 * still between renders. Lineups and scores only, like `stats.ts`.
 */
export function frequentTeammates(
  matches: readonly PlayedMatch[],
  id: PlayerId,
  limit = TEAMMATES_SHOWN,
): Teammate[] {
  const table = new Map<PlayerId, Teammate>();
  for (const match of matches) {
    const result = match.result;
    if (result == null) continue;
    const inA = match.lineupA.includes(id);
    const inB = match.lineupB.includes(id);
    // In both lineups is a broken record, in neither is a game they missed.
    if (inA === inB) continue;
    const side = inA ? match.lineupA : match.lineupB;
    const other = inA ? match.lineupB : match.lineupA;
    const own = inA ? result.goalsA : result.goalsB;
    const theirs = inA ? result.goalsB : result.goalsA;
    const seen = new Set<PlayerId>([id]);
    for (const mate of side) {
      if (mate == null || seen.has(mate) || other.includes(mate)) continue;
      seen.add(mate);
      const row = table.get(mate) ?? { id: mate, games: 0, won: 0 };
      row.games += 1;
      if (own > theirs) row.won += 1;
      table.set(mate, row);
    }
  }
  return [...table.values()]
    .sort((a, b) => b.games - a.games || b.won - a.won || a.id.localeCompare(b.id))
    .slice(0, limit);
}

export const FOOT_LABEL: Record<Foot, string> = {
  right: "Derecha",
  left: "Izquierda",
  both: "Las dos",
};
