/**
 * Do the two clouds hold the same thing? While Firebase and the Futbolín
 * server run side by side, this is the number that says whether the new one
 * can be trusted: every record compared by id and version stamp (`updatedAt`
 * for players, matches and teams; `deletedAt` for a tombstone). Never the
 * contents: the answer is a count, so it can be shown without showing anybody's
 * numbers.
 */
import type { AppData } from "../types.js";

export interface CloudDiff {
  /** Records both hold in the same version. */
  same: number;
  /** Records only the first holds, or holds in another version. */
  onlyFirst: number;
  /** Records only the second holds. */
  onlySecond: number;
}

function versions(data: AppData): Map<string, string> {
  const out = new Map<string, string>();
  for (const player of data.players) out.set(`player/${player.id}`, player.updatedAt);
  for (const match of data.matches) out.set(`match/${match.id}`, match.updatedAt);
  for (const team of data.teams) out.set(`team/${team.id}`, team.updatedAt);
  for (const entry of data.deletedPlayers) out.set(`deleted-player/${entry.id}`, entry.deletedAt);
  for (const entry of data.deletedMatches) out.set(`deleted-match/${entry.id}`, entry.deletedAt);
  for (const entry of data.deletedTeams) out.set(`deleted-team/${entry.id}`, entry.deletedAt);
  return out;
}

export function compareClouds(first: AppData, second: AppData): CloudDiff {
  const a = versions(first);
  const b = versions(second);
  let same = 0;
  let onlyFirst = 0;
  for (const [key, version] of a) {
    if (b.get(key) === version) same += 1;
    else onlyFirst += 1;
  }
  let onlySecond = 0;
  for (const [key, version] of b) {
    if (a.get(key) !== version) onlySecond += 1;
  }
  return { same, onlyFirst, onlySecond };
}

export function cloudsAgree(diff: CloudDiff): boolean {
  return diff.onlyFirst === 0 && diff.onlySecond === 0;
}
