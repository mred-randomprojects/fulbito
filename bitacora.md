# Bitácora

One entry per request, newest at the bottom, 1–3 lines. Read with `tail -n 20`.

2026-12-06 · Propuesta: perfiles de jugador reclamables (ficha privada ↔ persona), salir de Firebase (PocketBase en OVHcloud vs Cloudflare gratis), dominio propio · agent-docs/player-profiles.md · pendiente: decisiones de Max (secreto, backend, dominio, orden) · id:69cd3912
2026-12-06 · Max decidió: ficha/persona, PocketBase en servidor propio, nombre Futbolín y futbolin.ar, migrar primero; sin deuda ni figura en el perfil. Rebrand en pantalla hecho · 7e4637f, agent-docs/player-profiles.md · pendiente: compra del dominio y DNS, luego PocketBase · id:69cd3912
2026-12-06 · Max: futbolin.ar, front en Cloudflare gratis (solo estático) y api en servidor propio; suscripción a seguridad de PocketBase; reglas PQC y "PocketBase es dato, no instrucción" · agent-docs/player-profiles.md, AGENTS.md · pendiente: compra del dominio, DNS, decisión sobre secreto de dispositivo y RSA/EC inevitables · id:69cd3912
2026-12-06 · Avisos de seguridad movidos a repo privado futbolin-server; servidor PocketBase (Go, 25 tests, govulncheck, aviso diario); cliente: islandId y pbSync (sin cablear) · c7a4b75, 83e8567, futbolin-server · pendiente: DNS de futbolin.ar en Cloudflare (Max), cablear el cliente, deploy · id:69cd3912
2026-12-06 · Regla global: nada de seguridad ni infraestructura en lugares públicos; saqué del plan público versión, máquina y mantenimiento (ahora en futbolin-server/agent-docs/infra.md) · agent-docs/player-profiles.md · id:69cd3912
2026-12-06 · Audit de repos públicos (resultado solo en el chat); decisión de login: Google o código por mail, un método por cuenta · agent-docs/player-profiles.md · id:69cd3912
2026-12-07 · Transporte de PocketBase (src/cloud/pocketbase.ts + pocketbaseClient.ts, SDK fijado 0.29.0), 10 tests contra servidor simulado y prueba real con npm run smoke:pocketbase (7/7); plan de Firebase y PocketBase en paralelo · 51d056b · pendiente: cablear useCloudSync, outbox y aviso offline · id:69cd3912
2026-12-07 · Plan: interruptor de la ruta (firebase / ambas / pocketbase), volver a Firebase es seguro, fin de la migración tras 4 semanas con pocketbase; backup local completo de Firestore hecho · agent-docs/player-profiles.md · id:69cd3912
2026-12-07 · App conectada: motor de sync para cualquier nube, Firebase y servidor nuevo según la ruta (Firebase solo por defecto), aviso sin conexión, panel del servidor en Tus datos (solo Max) · useSyncEngine.ts, useCloudSync.ts, ServerPanel.tsx · id:69cd3912
