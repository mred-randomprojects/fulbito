/**
 * Which cloud the app syncs with, during the move from Firebase to the
 * Futbolín server (`agent-docs/player-profiles.md`, "The switch").
 *
 * One build setting, `VITE_CLOUD_ROUTE`, picks the route for everybody: a
 * commit and a deploy, undone the same way. The site owner can override it on
 * one device (Tus datos), to run the next stage on his own phone first. With
 * no server address in the build, the new server cannot be reached, so every
 * route falls back to Firebase alone.
 */

export const CLOUD_ROUTES = [
  "firebase",
  "both-firebase-first",
  "both-pocketbase-first",
  "pocketbase",
] as const;

export type CloudRoute = (typeof CLOUD_ROUTES)[number];

export type CloudName = "firebase" | "pocketbase";

/** Today's route, and the fallback for anything unreadable. */
export const DEFAULT_ROUTE: CloudRoute = "firebase";

/** The per-device override (site owner only). */
export const ROUTE_OVERRIDE_KEY = "fulbito-cloud-route";

export function parseRoute(value: string | null | undefined): CloudRoute | null {
  const trimmed = value?.trim() ?? "";
  return CLOUD_ROUTES.find((route) => route === trimmed) ?? null;
}

export interface RouteInputs {
  /** `VITE_CLOUD_ROUTE` as built. */
  build: string | undefined;
  /** This device's override, if one is stored. */
  override: string | null;
  /** Whether the signed-in account is the site owner's. */
  isOwner: boolean;
  /** Whether the build carries the new server's address. */
  serverConfigured: boolean;
}

export function resolveRoute(inputs: RouteInputs): CloudRoute {
  if (!inputs.serverConfigured) return DEFAULT_ROUTE;
  const override = inputs.isOwner ? parseRoute(inputs.override) : null;
  return override ?? parseRoute(inputs.build) ?? DEFAULT_ROUTE;
}

export interface Engines {
  firebase: boolean;
  pocketbase: boolean;
  /** The one the app trusts: its state is what the pill and the warning show. */
  primary: CloudName;
}

export function enginesFor(route: CloudRoute): Engines {
  switch (route) {
    case "firebase":
      return { firebase: true, pocketbase: false, primary: "firebase" };
    case "both-firebase-first":
      return { firebase: true, pocketbase: true, primary: "firebase" };
    case "both-pocketbase-first":
      return { firebase: true, pocketbase: true, primary: "pocketbase" };
    case "pocketbase":
      return { firebase: false, pocketbase: true, primary: "pocketbase" };
  }
}
