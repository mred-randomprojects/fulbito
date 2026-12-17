import { useMemo, useRef, useState } from "react";
import { Camera, Loader2, Search, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PlayerAvatar } from "./PlayerAvatar";
import { RecordPanel, TorneoHistory } from "./PlayerForm";
import { computeStats, emptyStats } from "@/lib/stats";
import { torneoFinishes } from "@/lib/torneo";
import { FOOT_LABEL, findMe, frequentTeammates, pickMe } from "@/lib/me";
import { ImageError, fileToAvatar } from "@/lib/image";
import { playerDisplayName, type Match, type Player, type PlayerId } from "@/types";

interface Props {
  players: Player[];
  matches: Match[];
  onSavePlayer: (player: Player) => void;
}

/**
 * Mi perfil: the account holder's own ficha, seen from their side.
 *
 * Lineups and results only (`lib/me.ts` says why and lists what never goes
 * here): no rating, no attribute, no note, no uno x uno, no encuesta, no
 * figura, no debt. The one thing editable is the photo. Nothing on this page
 * leaves the device except the photo and the "this is me" mark, which sync
 * with the rest of the player record to the account's own cloud.
 */
export function MyProfilePage({ players, matches, onSavePlayer }: Props) {
  const me = findMe(players);
  const [choosing, setChoosing] = useState(false);

  const choose = (id: PlayerId | null) => {
    for (const player of pickMe(players, id, new Date().toISOString())) onSavePlayer(player);
    setChoosing(false);
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Mi perfil</h1>
        <p className="text-sm text-muted-foreground">
          Solo lo ves vos. Partidos y resultados, nada de puntajes.
        </p>
      </header>
      {me === null || choosing ? (
        <ChooseMe
          players={players}
          current={me?.id ?? null}
          onChoose={choose}
          onCancel={me === null ? null : () => setChoosing(false)}
        />
      ) : (
        <Profile
          me={me}
          players={players}
          matches={matches}
          onSavePlayer={onSavePlayer}
          onChange={() => setChoosing(true)}
        />
      )}
    </div>
  );
}

function ChooseMe({
  players,
  current,
  onChoose,
  onCancel,
}: {
  players: Player[];
  current: PlayerId | null;
  onChoose: (id: PlayerId | null) => void;
  onCancel: (() => void) | null;
}) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = fold(query.trim());
    const sorted = [...players].sort((a, b) =>
      playerDisplayName(a).localeCompare(playerDisplayName(b), "es"),
    );
    if (q === "") return sorted;
    return sorted.filter((player) =>
      fold(`${playerFullName(player)} ${player.nickname}`).includes(q),
    );
  }, [players, query]);

  if (players.length === 0) {
    return (
      <p className="rounded-lg border border-border bg-secondary/25 p-4 text-sm text-muted-foreground">
        Todavía no tenés a nadie en el plantel. Cargate en Jugadores y volvé acá.
      </p>
    );
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-secondary/25 p-4">
      <div>
        <p className="font-medium">¿Cuál de estos sos vos?</p>
        <p className="text-xs text-muted-foreground">
          Elegilo una vez y queda guardado en todos tus dispositivos. Lo podés cambiar cuando quieras.
        </p>
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscate"
          className="pl-8"
          aria-label="Buscar en el plantel"
        />
      </div>
      <ul className="max-h-[50vh] space-y-1 overflow-y-auto">
        {shown.map((player) => (
          <li key={player.id}>
            <button
              type="button"
              onClick={() => onChoose(player.id)}
              className={
                "flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-secondary" +
                (player.id === current ? " bg-secondary font-medium" : "")
              }
            >
              <PlayerAvatar player={player} size={32} />
              <span className="min-w-0 flex-1 truncate">{playerFullName(player)}</span>
              {player.nickname.trim() !== "" && (
                <span className="truncate text-xs text-muted-foreground">{player.nickname}</span>
              )}
            </button>
          </li>
        ))}
        {shown.length === 0 && (
          <li className="px-2 py-1.5 text-sm text-muted-foreground">Nadie se llama así.</li>
        )}
      </ul>
      {onCancel !== null && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
            Dejalo como estaba
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => onChoose(null)}>
            No soy ninguno
          </Button>
        </div>
      )}
    </div>
  );
}

function Profile({
  me,
  players,
  matches,
  onSavePlayer,
  onChange,
}: {
  me: Player;
  players: Player[];
  matches: Match[];
  onSavePlayer: (player: Player) => void;
  onChange: () => void;
}) {
  const stats = useMemo(() => computeStats(matches).get(me.id) ?? emptyStats(), [matches, me.id]);
  const finishes = useMemo(() => torneoFinishes(matches, me.id), [matches, me.id]);
  const mates = useMemo(() => frequentTeammates(matches, me.id), [matches, me.id]);
  const byId = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);

  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  const handleImage = async (image: Blob | undefined) => {
    if (image === undefined) return;
    setUploading(true);
    setImageError(null);
    try {
      onSavePlayer({ ...me, avatar: await fileToAvatar(image) });
    } catch (e) {
      setImageError(e instanceof ImageError ? e.message : "No se pudo procesar esa foto.");
    } finally {
      setUploading(false);
      if (fileInput.current != null) fileInput.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <section className="flex flex-col items-center gap-3 text-center">
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="group relative rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Cambiar foto"
        >
          <PlayerAvatar player={me} size={144} />
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55 opacity-0 transition-opacity group-hover:opacity-100">
            {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <Camera className="h-6 w-6" />}
          </span>
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => void handleImage(e.target.files?.[0])}
        />
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => fileInput.current?.click()}
            disabled={uploading}
          >
            {uploading ? "Achicando…" : me.avatar === "" ? "Subir foto" : "Cambiar foto"}
          </Button>
          {me.avatar !== "" && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onSavePlayer({ ...me, avatar: "" })}>
              <X className="mr-1 h-3.5 w-3.5" />
              Borrar foto
            </Button>
          )}
        </div>
        {imageError != null && <p className="text-xs text-destructive">{imageError}</p>}
        <div>
          <p className="text-xl font-semibold">{playerFullName(me)}</p>
          {me.nickname.trim() !== "" && (
            <p className="text-sm text-muted-foreground">«{me.nickname.trim()}»</p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            Pierna hábil: {me.foot === undefined ? "sin cargar" : FOOT_LABEL[me.foot]}
          </p>
        </div>
      </section>

      {stats.played > 0 ? (
        <RecordPanel stats={stats} />
      ) : (
        <p className="rounded-lg border border-border bg-secondary/25 p-3 text-sm text-muted-foreground">
          Todavía no jugaste ningún partido con resultado cargado.
        </p>
      )}

      {finishes.length > 0 && <TorneoHistory finishes={finishes} />}

      {mates.length > 0 && (
        <div className="rounded-lg border border-border bg-secondary/25 p-3">
          <div className="flex items-center gap-3">
            <Users className="h-4 w-4 shrink-0 text-primary/70" />
            <p className="text-sm font-medium">Con quién jugás más</p>
          </div>
          <ul className="mt-2.5 space-y-1.5 border-t border-border pt-2.5">
            {mates.map((mate) => {
              const player = byId.get(mate.id);
              if (player === undefined) return null;
              return (
                <li key={mate.id} className="flex items-center gap-2 text-sm">
                  <PlayerAvatar player={player} size={28} />
                  <span className="min-w-0 flex-1 truncate">{playerDisplayName(player)}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {mate.games} juntos · {mate.won} ganado{mate.won === 1 ? "" : "s"}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <p className="text-center text-xs text-muted-foreground">
        ¿No sos vos?{" "}
        <button type="button" onClick={onChange} className="underline underline-offset-2 hover:text-foreground">
          Cambiá de ficha
        </button>
      </p>
    </div>
  );
}

/** First and last name, or the apodo when there is neither. */
function playerFullName(player: Player): string {
  const full = `${player.firstName.trim()} ${player.lastName.trim()}`.trim();
  return full !== "" ? full : playerDisplayName(player);
}

/** Lower case without accents, so "Matías" is found by "matias". */
function fold(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}
