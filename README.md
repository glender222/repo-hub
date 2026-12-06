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

# 3. Base de datos (PostgreSQL 16 en el puerto 5434) y migraciones
pnpm db:up
pnpm db:migrate

# 4. App en http://localhost:3000
pnpm dev
```

### Verificación

```bash
pnpm lint            # ESLint
pnpm typecheck       # tsc --noEmit
pnpm test            # Vitest: dominio, contratos y hooks (sin red: GitHub y OpenAI se simulan)
pnpm build           # build de producción (output standalone)
pnpm test:pantallas  # el HTML de la app construida, con una base propia (necesita `pnpm db:up`)
pnpm verify          # todo lo anterior, en orden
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
- **Conectar un repo:** antes de escribir, la app revisa el repo y dice qué va a pasar (`src/domain/conexion.ts`). Después crea la rama `hub`, o conserva la que ya tenga, pone al día el bloque de Repo Hub en el `AGENTS.md` de la rama base, de donde salen las ramas de trabajo, y sincroniza. Si esa rama está protegida no escribe en ella: da el bloque para pegarlo a mano.
- **Crear un repo:** Repo Hub lo crea vacío en la cuenta del owner y lo conecta por ese mismo camino: el primer commit es `AGENTS.md` y después va la rama `hub`. Si algo falla a mitad, se termina eligiéndolo como existente.
- **Links a GitHub:** ítems, tareas, ramas, PRs, decisiones y commits abren su página (`src/domain/enlaces.ts`), tanto en las pantallas como en lo que `get_item` le da a un agente.
- **Rama de una tarea:** es la que lleva el ID de la tarea después del ID del ítem, en su nombre (`feat/PAY-12-T3-webhook`) o en el título de su PR. La app y `get_item` sugieren ese nombre, así que el vínculo aparece solo al sincronizar.
- **Datos de la demo:** `src/demo/` contiene el proyecto `pagos-app`: el plan (PAY-8 a PAY-14, DEC-2 y DEC-3), las ramas y los PRs. `scripts/sembrar-demo.mts` siembra esos mismos datos en [glender222/pagos-app](https://github.com/glender222/pagos-app). Ana, Beto y Clara son ficticios.
- **Ediciones externas:** un commit en la rama hub que no es de `hub-bot` abre una alerta roja. El owner la acepta (si los archivos cumplen el esquema) o la revierte con otro commit.
- **Onboarding con IA:** se genera con OpenAI (`OPENAI_API_KEY` y `OPENAI_MODEL`, opcionales) a partir del índice; el código no se envía. Si la respuesta menciona un ítem, una decisión, un módulo o una persona que no existe, se descarta.
- **Diseño:** [DESIGN.md](DESIGN.md) es la fuente de los colores, la tipografía, los componentes y las reglas de la interfaz. Los tests comparan sus tokens con los de la app y cuentan las acciones primarias de cada pantalla.
- **Planes:** el Gratis incluye 1 proyecto por owner, 5 miembros y 5 onboardings al mes (`src/domain/planes.ts`). El cobro del plan Team es simulado.

## Despliegue

Un push a `main` que pasa la CI construye la imagen en GitHub Actions, la publica en GHCR y la despliega por SSH en una VM con Docker Compose (app + PostgreSQL + Caddy con HTTPS automático). Ver `.github/workflows/ci.yml` y `deploy/`.

## Agentes y Claude Code

`.claude/settings.json` define hooks para agentes: formatean cada archivo editado, bloquean la edición de `.env` y del lockfile, bloquean comandos destructivos (push forzado, `reset --hard`) y no dejan terminar al agente si el typecheck o los tests fallan.

## Limitaciones conocidas (prototipo)

- Las escrituras en la rama hub usan el token OAuth del owner del proyecto (scope `repo`, que da acceso a todos sus repos privados). En producción sería una GitHub App instalada por repo.
- El autor `hub-bot` de los commits se puede falsificar; las ediciones externas se detectan por autor.
- Al aceptar una invitación se verifica que la cuenta pueda leer el repo en GitHub; en un repo público eso lo cumple cualquiera que tenga el link.
