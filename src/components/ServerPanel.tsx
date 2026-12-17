import { useState, type FormEvent } from "react";
import { Loader2, Server } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CLOUD_ROUTES, parseRoute, type CloudRoute } from "@/lib/cloudRoute";
import { cloudsAgree } from "@/lib/cloudCompare";
import type { CloudState } from "@/lib/cloudStatus";
import type { CloudSync } from "@/useCloudSync";

/**
 * The Futbolín server in Tus datos, in two panels:
 *
 * - `ServerSyncPanel`, for everybody whose route includes the new server:
 *   signing in (Google, or a six-digit code by mail) and how the sync is going.
 *   With the route at `pocketbase` it is the one sync panel there is.
 * - `ServerPanel`, for the site owner only: which route this device takes and
 *   whether the two clouds hold the same thing (`agent-docs/player-profiles.md`,
 *   "The switch"). Everybody else follows the build's route and never sees it.
 */

const ROUTE_LABEL: Record<CloudRoute, string> = {
  firebase: "Solo Firebase",
  "both-firebase-first": "Los dos, manda Firebase",
  "both-pocketbase-first": "Los dos, manda el servidor nuevo",
  pocketbase: "Solo el servidor nuevo",
};

function stateLabel(state: CloudState): string {
  switch (state.kind) {
    case "off":
      return "apagado";
    case "blocked":
      return "esta cuenta no sincroniza";
    case "connecting":
      return "conectando…";
    case "pending":
      return "guardado acá, falta subir";
    case "syncing":
      return "subiendo…";
    case "synced":
      return "sincronizado";
    case "offline":
      return "sin conexión";
    case "error":
      return state.message;
  }
}

export function ServerPanel({ cloud }: { cloud: CloudSync }) {
  if (!cloud.mayOverride) return null;
  const { owner } = cloud.server;

  return (
    <section className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4">
      <h2 className="mb-1 flex items-center gap-1.5 text-base font-medium">
        <Server className="h-4 w-4" />
        Ruta de la nube
      </h2>
      <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
        Solo lo ves vos. Elegí con qué nube sincroniza este dispositivo; los demás siguen
        con lo que diga la versión publicada.
      </p>

      <label className="mb-3 block text-sm">
        <span className="mb-1 block text-xs text-muted-foreground">Ruta en este dispositivo</span>
        <select
          className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
          value={cloud.override ?? ""}
          onChange={(event) => cloud.setOverride(parseRoute(event.target.value))}
        >
          <option value="">Como la versión publicada</option>
          {CLOUD_ROUTES.map((route) => (
            <option key={route} value={route}>
              {ROUTE_LABEL[route]}
            </option>
          ))}
        </select>
      </label>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Ahora</dt>
        <dd>{ROUTE_LABEL[cloud.route]}</dd>
        {cloud.engines.firebase && (
          <>
            <dt className="text-muted-foreground">Firebase</dt>
            <dd>{stateLabel(cloud.firebase.state)}</dd>
          </>
        )}
        {cloud.engines.pocketbase && (
          <>
            <dt className="text-muted-foreground">Servidor nuevo</dt>
            <dd>{owner === null ? "sin sesión" : stateLabel(cloud.server.state)}</dd>
          </>
        )}
        {cloud.diff !== null && (
          <>
            <dt className="text-muted-foreground">Comparación</dt>
            <dd>
              {cloudsAgree(cloud.diff)
                ? `Coinciden: ${cloud.diff.same} registros iguales.`
                : `No coinciden: ${cloud.diff.onlyFirst} distintos o solo en Firebase, ${cloud.diff.onlySecond} distintos o solo en el servidor nuevo.`}
            </dd>
          </>
        )}
      </dl>
    </section>
  );
}

export function ServerSyncPanel({ cloud }: { cloud: CloudSync }) {
  const [email, setEmail] = useState("");
  const [otpId, setOtpId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!cloud.engines.pocketbase || !cloud.serverConfigured) return null;
  const { server, owner } = cloud.server;

  async function run(action: () => Promise<void>, failure: string) {
    setError(null);
    setWorking(true);
    try {
      await action();
    } catch (e: unknown) {
      console.warn("[server] sign-in step failed:", e);
      setError(failure);
    } finally {
      setWorking(false);
    }
  }

  function askCode(event: FormEvent) {
    event.preventDefault();
    if (server === null) return;
    void run(async () => setOtpId(await server.requestCode(email.trim())), "No se pudo pedir el código.");
  }

  function submitCode(event: FormEvent) {
    event.preventDefault();
    if (server === null || otpId === null) return;
    void run(async () => {
      await server.signInWithCode(otpId, code.trim());
      setOtpId(null);
      setCode("");
    }, "Ese código no anda. Pedí otro.");
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="mb-1 text-base font-medium">Sincronizar entre dispositivos</h2>
      <p className="mb-3 text-sm leading-relaxed text-muted-foreground">
        {owner === null
          ? "Entrá y tu plantel queda guardado en Futbolín: lo ves igual en el celu y en la compu, y si perdés el teléfono no perdés nada."
          : `Sesión iniciada. Estado: ${stateLabel(cloud.server.state)}.`}
      </p>

      {server === null && (
        <p className="text-sm text-muted-foreground">
          <Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" />
          Conectando…
        </p>
      )}

      {server !== null && owner === null && (
        <div className="space-y-2">
          <Button
            type="button"
            variant="outline"
            disabled={working}
            onClick={() => void run(() => server.signInWithGoogle(), "No se pudo entrar con Google.")}
          >
            Entrar con Google
          </Button>
          {otpId === null ? (
            <form className="flex gap-2" onSubmit={askCode}>
              <Input
                type="email"
                required
                placeholder="o tu mail, y te mandamos un código"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
              <Button type="submit" disabled={working || email.trim() === ""}>
                Pedir código
              </Button>
            </form>
          ) : (
            <form className="flex gap-2" onSubmit={submitCode}>
              <Input
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                placeholder="El código de 6 números"
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
              <Button type="submit" disabled={working || code.trim() === ""}>
                Entrar
              </Button>
            </form>
          )}
        </div>
      )}

      {server !== null && owner !== null && (
        <Button type="button" variant="ghost" onClick={() => server.signOut()}>
          Salir
        </Button>
      )}

      {error !== null && <p className="mt-2 text-sm text-destructive">{error}</p>}
    </section>
  );
}
