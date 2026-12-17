import { ScorePrivacyStatus } from "./ScorePrivacy";
import { Link, NavLink } from "react-router-dom";
import { ClipboardList, Database, Shield, Trophy, UserRound, Users } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Partidos holds the torneos too: a night of more than two teams is a match
 * that became one, so it is listed, opened and paid for where every other
 * night is. Torneos made from saved teams are still reached from Equipos.
 */
const LINKS = [
  { to: "/matches", label: "Partidos", icon: Trophy },
  { to: "/teams", label: "Equipos", icon: Shield },
  { to: "/players", label: "Jugadores", icon: Users },
  { to: "/encuestas", label: "Encuestas", icon: ClipboardList },
  { to: "/settings", label: "Tus datos", icon: Database },
];

export function NavBar() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
      <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-2">
        {/* The logo is the way back to the start, because every site has
            trained everybody to expect that it is. */}
        <Link
          to="/"
          className="mr-2 flex items-center gap-1.5 rounded-lg px-1 py-2 font-semibold tracking-tight transition-colors hover:text-foreground/80"
        >
          <span aria-hidden>⚽</span>
          <span className="hidden sm:inline">Futbolín</span>
          <span className="sr-only sm:hidden">Futbolín</span>
        </Link>
        <nav className="flex flex-1 gap-1">
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm transition-colors",
                  isActive
                    ? "bg-secondary font-medium text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )
              }
            >
              <link.icon className="h-4 w-4" />
              <span className="hidden sm:inline">{link.label}</span>
            </NavLink>
          ))}
        </nav>
        {/* Apart from the tabs: it is about you, not the grupo. */}
        <NavLink
          to="/yo"
          className={({ isActive }) =>
            cn(
              "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors",
              isActive
                ? "border-primary/60 bg-primary/15 font-medium text-foreground"
                : "border-border text-muted-foreground hover:text-foreground",
            )
          }
        >
          <UserRound className="h-4 w-4" />
          <span className="hidden sm:inline">Mi perfil</span>
          <span className="sr-only sm:hidden">Mi perfil</span>
        </NavLink>
      </div>
      <ScorePrivacyStatus />
    </header>
  );
}
