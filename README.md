# Repo Hub

**Quién está en qué, y el trabajo duplicado antes del PR.** Para equipos remotos y sus agentes de IA.

Repo Hub conecta el plan con el código de un repo de GitHub:

- El plan (ítems, tareas y decisiones) vive como `.md` en una rama huérfana `hub` del propio repo: es la fuente de verdad, versionada y legible sin la app.
- La app lee las ramas y PRs, los vincula con sus ítems y avisa cuando un trabajo entra en módulos de otro ítem sin estar planificado (cruces).
- Humanos (UI) y agentes (MCP) usan los mismos servicios y las mismas reglas: dos puertas, un solo cerebro.

Producción: https://repo-hub.glendervargas.me · MCP: `https://repo-hub.glendervargas.me/api/mcp`

## Correr en local

Requisitos: **Node 22** (ver `.nvmrc`), **pnpm** (`corepack enable`) y **Docker** (para PostgreSQL).

```bash
# 1. Dependencias
corepack enable
pnpm install

# 2. Variables de entorno
cp .env.example .env
#    Completa AUTH_SECRET y ENCRYPTION_KEY con `openssl rand -base64 32`
#    y AUTH_GITHUB_ID / AUTH_GITHUB_SECRET con una OAuth App de GitHub cuyo
#    callback sea http://localhost:3000/api/auth/callback/github

# 3. Base de datos (PostgreSQL 16 en el puerto 5433) y migraciones
pnpm db:up
pnpm db:migrate

# 4. App en http://localhost:3000
pnpm dev
```

### Verificación

```bash
pnpm lint        # ESLint
pnpm typecheck   # tsc --noEmit
pnpm test        # Vitest: dominio, contratos y hooks (sin red: GitHub y OpenAI se simulan)
pnpm build       # build de producción (output standalone)
pnpm verify      # todo lo anterior, en orden
```

## Arquitectura

| Capa        | Dónde           | Qué hace                                                                                     |
| ----------- | --------------- | -------------------------------------------------------------------------------------------- |
| Dominio     | `src/domain/`   | Esquemas (Zod, única fuente de los contratos), reglas, cruces y estados calculados. Sin I/O. |
| Servicios   | `src/services/` | Casos de uso con la firma `(actor, input) => resultado`. Los usan la UI y el MCP.            |
| Adaptadores | `src/adapters/` | GitHub (rama hub, ramas, PRs), PostgreSQL (índice, actividad) y LLM.                         |
| App         | `src/app/`      | Pantallas, server actions y el servidor MCP (`/api/mcp`).                                    |

- **Contratos:** `src/domain/schemas.ts`. De ahí salen los tipos, la validación de los `.md` y los parámetros de las tools del MCP. Un snapshot del JSON Schema de cada tool hace visible cualquier cambio de contrato en el PR.
- **Rama hub:** `docs/hub/config.yml`, `docs/hub/items/<ID>.md` y `docs/hub/decisions/DEC-N.md`. Cada acción es un commit de un solo archivo, con autor `hub-bot` y el actor real en el trailer (`Actor: ana via ui`).
- **Datos de la demo:** `src/demo/hub/` contiene el proyecto `pagos-app` (PAY-8 a PAY-14, DEC-2 y DEC-3).

## Despliegue

Un push a `main` que pasa la CI construye la imagen en GitHub Actions, la publica en GHCR y la despliega por SSH en una VM con Docker Compose (app + PostgreSQL + Caddy con HTTPS automático). Ver `.github/workflows/ci.yml` y `deploy/`.

## Agentes y Claude Code

`.claude/settings.json` define hooks para agentes: formatean cada archivo editado, bloquean la edición de `.env` y del lockfile, bloquean comandos destructivos (push forzado, `reset --hard`) y no dejan terminar al agente si el typecheck o los tests fallan.

## Limitaciones conocidas (prototipo)

- Las escrituras en la rama hub usan el token OAuth del owner del proyecto (scope `repo`, que da acceso a todos sus repos privados). En producción sería una GitHub App instalada por repo.
- El autor `hub-bot` de los commits se puede falsificar; las ediciones externas se detectan por autor.
