import { ScorePrivacyPanel } from "./ScorePrivacy";
import { useRef, useState } from "react";
import { Download, HardDrive, Info, SlidersHorizontal, Upload } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { formatBytes, ORIGIN_QUOTA_BYTES, storageUsage } from "@/storage";
import { normalizeAppData, type AppData } from "@/types";
import { deletedInFile, describeRemoved, nothingRemoved, type RemovedRecords } from "@/lib/removed";
import { allRubrics } from "@/lib/scales";
import { todayIso } from "@/lib/dates";
import { AdminPanel } from "./AdminPanel";
import { ViewAsPanel } from "./ViewAsPanel";
import { CloudPanel } from "./CloudPanel";
import { InstallPanel } from "./InstallPanel";
import { UsagePanel } from "./UsagePanel";
import { track } from "@/lib/track";
import { downloadBlob } from "@/share";
import type { CloudSync } from "@/useCloudSync";
import { ServerPanel, ServerSyncPanel } from "@/components/ServerPanel";
import type { AvatarStorageStatus } from "@/avatarStorage";

interface Props {
  data: AppData;
  onImport: (data: AppData) => void;
  /** Bring back what a backup file has that was deleted here. */
  onRestore: (records: RemovedRecords) => void;
  cloud: CloudSync;
  avatarStorage: AvatarStorageStatus;
}

export function SettingsPage({ data, onImport, onRestore, cloud, avatarStorage }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /**
   * What the file last imported has that was deleted here after the file was
   * made. The merge keeps those deleted — a delete beats every older copy —
   * so they come back only when asked.
   */
  const [deletedSince, setDeletedSince] = useState<RemovedRecords | null>(null);
  // Split by owner: the ~5 MB belongs to every app on the site, and a total
  // alone would pin a sibling's bytes on fulbito.
  const usage = storageUsage();
  const minePercent = Math.min(100, (usage.mine / ORIGIN_QUOTA_BYTES) * 100);
  const othersPercent = Math.min(100 - minePercent, (usage.others / ORIGIN_QUOTA_BYTES) * 100);
  const withPhotos = data.players.filter((p) => p.avatar !== "").length;

  const exportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    downloadBlob(blob, `futbolin-${todayIso()}.json`);
    track({ name: "backup_exported" });
  };

  const importData = async (file: File | undefined) => {
    if (file === undefined) return;
    setMessage(null);
    setError(null);
    setDeletedSince(null);
    try {
      const parsed = normalizeAppData(JSON.parse(await file.text()));
      const before = data.players.length;
      const gone = deletedInFile(data, parsed);
      onImport(parsed);
      if (!nothingRemoved(gone)) setDeletedSince(gone);
      track({ name: "backup_imported" });
      setMessage(
        `Listo. Vinieron ${parsed.players.length} jugador${parsed.players.length === 1 ? "" : "es"}, ${parsed.matches.length} partido${parsed.matches.length === 1 ? "" : "s"} y ${parsed.teams.length} equipo${parsed.teams.length === 1 ? "" : "s"}. Antes tenías ${before}.`,
      );
    } catch {
      setError("Ese archivo no se entiende. ¿Seguro que es un backup de Futbolín?");
    } finally {
      if (fileInput.current != null) fileInput.current.value = "";
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 px-4 py-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Tus datos</h1>
        <p className="text-sm text-muted-foreground">
          Todo vive en este navegador.
        </p>
      </header>

      <ScorePrivacyPanel />

      <Link
        to="/balanceo"
        className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40 hover:bg-accent/40"
      >
        <SlidersHorizontal className="h-5 w-5 shrink-0 text-primary" />
        <span className="min-w-0">
          <span className="block text-sm font-medium">Balanceo</span>
          <span className="block text-xs text-muted-foreground">
            Las perillas de Armar, la curva del puntaje y tus perfiles, con un partido de prueba.
          </span>
        </span>
      </Link>

      {cloud.engines.firebase && <CloudPanel state={cloud.firebase.state} />}

      <ServerSyncPanel cloud={cloud} />

      <ServerPanel cloud={cloud} />

      <AdminPanel />

      <ViewAsPanel />

      <InstallPanel />

      <UsagePanel />

      <section className="rounded-xl border border-primary/30 bg-primary/5 p-4">
        <h2 className="mb-1 text-base font-medium">Backup</h2>
        <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
          Bajate todo en un archivo: jugadores, fotos, equipos, partidos y
          niveles. Ese
          mismo archivo lo subís en otra compu, en el celu, o acá mismo si
          alguna vez se borra el navegador. Al subirlo se junta con lo que ya
          tengas en vez de pisarlo, y si trae algo que borraste acá, te
          pregunta si lo querés de vuelta.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={exportData} disabled={data.players.length === 0}>
            <Download className="mr-1.5 h-4 w-4" />
            Bajar el archivo
          </Button>
          <Button variant="secondary" onClick={() => fileInput.current?.click()}>
            <Upload className="mr-1.5 h-4 w-4" />
            Subir un archivo
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => void importData(e.target.files?.[0])}
          />
        </div>
        {message != null && (
          <p className="mt-3 text-sm text-emerald-400">{message}</p>
        )}
        {deletedSince !== null && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">
              El archivo también trae {describeRemoved(deletedSince)}, que borraste
              acá después de bajarlo.
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                onRestore(deletedSince);
                setMessage("Listo, ya está de vuelta.");
                setDeletedSince(null);
              }}
            >
              Traer de vuelta
            </Button>
          </div>
        )}
        {error != null && <p className="mt-3 text-sm text-destructive">{error}</p>}
        {data.players.length === 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            Todavía no hay nada para bajar. Cargá algún jugador primero.
          </p>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-3 flex items-center gap-1.5 text-sm font-medium">
          <HardDrive className="h-4 w-4" />
          Lugar usado
        </h2>
        <div className="flex h-2 overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full bg-primary transition-all"
            style={{ width: `${minePercent}%` }}
          />
          <div
            className="h-full bg-muted-foreground/40 transition-all"
            style={{ width: `${othersPercent}%` }}
          />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Futbolín ocupa {formatBytes(usage.mine)} y otras apps de este sitio{" "}
          {formatBytes(usage.others)}, de unos{" "}
          {(ORIGIN_QUOTA_BYTES / 1024 / 1024).toFixed(0)} MB que el navegador
          les da a todas juntas.{" "}
          {withPhotos === 0
            ? "Todavía no subiste ninguna foto."
            : `${withPhotos} foto${withPhotos === 1 ? "" : "s"} guardada${withPhotos === 1 ? "" : "s"}. Se achican al subirlas, pero igual son lo que más ocupa.`}{" "}
          Si el navegador se limpia, esto se va: por eso conviene bajar el
          archivo de vez en cuando.
        </p>
        <AvatarStorageLine status={avatarStorage} />
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-2 text-sm font-medium">Qué significa cada número</h2>
        <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
          Para que tu 7 y el mío quieran decir lo mismo.
        </p>
        <dl className="space-y-2.5">
          {allRubrics().map(({ key, title, rubric }) => (
            <div key={key} className="text-sm">
              <dt className="font-medium">{title}</dt>
              <dd className="text-xs leading-relaxed text-muted-foreground">
                {rubric.what}{" "}
                <span className="text-foreground/70">0 = {rubric.low}</span> ·{" "}
                <span className="text-foreground/70">100 = {rubric.high}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-2 flex items-center gap-1.5 text-sm font-medium">
          <Info className="h-4 w-4" />
          Cómo se arman los equipos
        </h2>
        <ul className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <li>
            Cada jugador tiene un nivel general. Ese es el piso: si no cargaste
            nada más, vale exactamente ese número.
          </li>
          <li>
            El nivel por puesto, cuando lo cargás, lo mueve fuerte en ese puesto.
            Los atributos después lo corren un poco, según cuántos hayas puesto.
            Lo que dejás vacío nunca le juega en contra a nadie.
          </li>
          <li>
            <em>Juego en equipo</em> es el único que le pega a otro: al que se
            la come, la gambeta no le sirve al equipo. Un 10 gambeteando que
            nunca la pasa cuenta como un 3, que es más o menos lo que se siente
            desde afuera. Si no le cargaste nada, no le descuenta nada.
          </li>
          <li>
            Cada equipo se mide con la mejor acomodada posible, así que un
            arquero de verdad solo suma si el esquema lo pone al arco.
          </li>
          <li>
            El reparto sale de probar todas las combinaciones posibles y
            puntuarlas por nivel total, línea por línea, cuánto dependen de las
            figuras, y la diferencia entre las dos figuras.
          </li>
          <li>
            El arco es la excepción: saber jugar no es saber atajar. Al que no
            le cargaste nivel de arquero se lo trata como uno del montón, así
            que conviene mandar al arco al más flojo y no a la figura.
          </li>
        </ul>
      </section>
    </div>
  );
}

function AvatarStorageLine({ status }: { status: AvatarStorageStatus }) {
  if (status.kind === "copying") {
    return (
      <p className="mt-2 text-xs text-muted-foreground">
        Copiando {status.total} foto{status.total === 1 ? "" : "s"} a IndexedDB… La copia anterior sigue intacta.
      </p>
    );
  }
  if (status.kind === "ready") {
    return (
      <p className="mt-2 text-xs text-emerald-400">
        IndexedDB: {status.verified} de {status.total} foto{status.total === 1 ? "" : "s"} verificadas byte por byte ({(status.storedBytes / 1024).toFixed(0)} KB). La copia anterior sigue intacta.
      </p>
    );
  }
  if (status.kind === "unsupported") {
    return (
      <p className="mt-2 text-xs text-amber-300">
        Este navegador no ofrece IndexedDB. La copia anterior sigue intacta.
      </p>
    );
  }
  return (
    <p className="mt-2 text-xs text-destructive">
      IndexedDB no quedó verificado: {status.message} La copia anterior sigue intacta.
    </p>
  );
}
