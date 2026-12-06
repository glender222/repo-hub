/**
 * Equipo, ramas, PRs y actividad de la demo. El plan (ítems y decisiones) vive en
 * ./hub/docs/hub, igual que en la rama hub real. Las ramas y los PRs existen de
 * verdad en glender222/pagos-app: los crea scripts/sembrar-demo.mts con estos mismos
 * datos, así los links de la demo funcionan. Todo es relativo a DEMO_AHORA para que
 * sea determinista.
 */
import type { Evento, Miembro, Rama } from "../domain/vista";

export const REPO_DEMO = { owner: "glender222", nombre: "pagos-app" };

export const DEMO_AHORA = "2026-12-06T12:00:00-05:00";

const hace = (horas: number) => new Date(Date.parse(DEMO_AHORA) - horas * 3600_000).toISOString();

export const MIEMBROS: Miembro[] = [
  {
    handle: "clara",
    nombre: "Clara",
    iniciales: "CM",
    rol: "owner",
    agente: { id: "cursor-clara", producto: "Cursor" },
  },
  { handle: "ana", nombre: "Ana", iniciales: "AL", rol: "miembro", agente: null },
  {
    handle: "beto",
    nombre: "Beto",
    iniciales: "BR",
    rol: "miembro",
    agente: { id: "claude-code-beto", producto: "Claude Code" },
  },
];

/** `mensaje` es el commit con el que se siembra la rama; sin él, la rama solo existe en la demo. */
export type RamaDemo = Rama & { mensaje?: string };

/** Los PRs van en el orden en que se siembran: GitHub los numera desde 1. */
export const RAMAS: RamaDemo[] = [
  // Vinculadas por ID
  {
    nombre: "feat/PAY-8-hmac",
    mensaje: "Firma HMAC en las notificaciones IPN",
    autor: "ana",
    archivos: ["src/ipn/firma.ts", "src/ipn/firma.test.ts", "src/ipn/receptor.ts"],
    ultimoCommit: hace(24 * 6),
    pr: { numero: 1, titulo: "PAY-8: firma HMAC en IPN", estado: "mergeado" },
  },
  {
    nombre: "feat/PAY-9-auth",
    mensaje: "Refactor del módulo auth",
    autor: "beto",
    archivos: ["src/auth/sesiones.ts", "src/auth/guards.ts", "src/auth/auth.test.ts"],
    ultimoCommit: hace(20),
    pr: { numero: 2, titulo: "PAY-9: refactor del módulo auth", estado: "abierto" },
  },
  {
    nombre: "feat/PAY-11-retries",
    mensaje: "Reintentos de webhook con backoff",
    autor: "clara",
    archivos: ["src/webhooks/cola.ts", "src/webhooks/backoff.ts"],
    ultimoCommit: hace(9),
    pr: { numero: 3, titulo: "PAY-11: reintentos de webhook", estado: "abierto" },
  },
  {
    nombre: "feat/PAY-12-api",
    mensaje: "API de cobro con Yape",
    autor: "ana",
    archivos: ["src/payments/yape.ts", "src/payments/yape.test.ts", "src/payments/index.ts", "src/checkout/metodos.ts"],
    ultimoCommit: hace(1),
    // Vinculada a T1 por el título del PR.
    pr: { numero: 4, titulo: "PAY-12/T1: API de cobro con Yape", estado: "abierto" },
  },
  {
    // Vinculada a T3 por su nombre.
    nombre: "feat/PAY-12-T3-webhook",
    mensaje: "Webhook de confirmación de Yape",
    autor: "beto",
    archivos: ["src/payments/webhook.ts", "src/payments/webhook.test.ts"],
    ultimoCommit: hace(4),
    pr: null,
  },
  // Sin vincular
  {
    nombre: "hotfix/checkout-fix",
    mensaje: "Corrige el total del carrito",
    autor: "clara",
    archivos: ["src/checkout/total.ts", "src/checkout/total.test.ts"],
    ultimoCommit: hace(3),
    pr: null,
  },
  {
    nombre: "experimento-graphql",
    mensaje: "Prueba de una API GraphQL",
    autor: "beto",
    archivos: [
      "src/api/schema.graphql",
      "src/api/resolvers.ts",
      "src/api/server.ts",
      "src/api/context.ts",
      "src/api/index.ts",
    ],
    ultimoCommit: hace(24 * 12),
    pr: null,
  },
  {
    nombre: "chore/logging",
    mensaje: "Mejoras de logging",
    autor: "ana",
    archivos: ["src/lib/logger.ts", "src/lib/http.ts", "src/lib/errores.ts"],
    ultimoCommit: hace(24),
    pr: { numero: 5, titulo: "Mejoras de logging", estado: "abierto" },
  },
  // Fuera de la ventana de actividad (40 días): no aparece
  { nombre: "spike/pagos-qr", autor: "clara", archivos: ["src/checkout/qr.ts"], ultimoCommit: hace(24 * 40), pr: null },
  // Ignorada por config (dependabot/**)
  {
    nombre: "dependabot/npm/zod-4.6",
    autor: "dependabot",
    archivos: ["package.json"],
    ultimoCommit: hace(2),
    pr: null,
  },
];

const ev = (e: Omit<Evento, "creada"> & { horas: number }): Evento => {
  const { horas, ...resto } = e;
  return { ...resto, creada: hace(horas) };
};

export const ACTIVIDAD: Evento[] = [
  // PAY-12 (lo que muestra el detalle)
  ev({
    itemId: "PAY-12",
    tareaId: "T1",
    accion: "claim_task",
    descripcion: "tomó T1",
    actor: "ana",
    via: "ui",
    sha: "a4f9c12",
    horas: 1,
  }),
  ev({
    itemId: "PAY-12",
    decisionId: "DEC-3",
    accion: "record_decision",
    descripcion: "registró DEC-3",
    actor: "beto",
    via: "mcp",
    sha: "8e21b04",
    horas: 3,
  }),
  ev({
    itemId: "PAY-12",
    tareaId: "T3",
    accion: "claim_task",
    descripcion: "tomó T3",
    actor: "beto",
    via: "mcp",
    sha: "b71e0a2",
    horas: 4,
  }),
  ev({
    itemId: "PAY-12",
    accion: "sync",
    descripcion: "Sincronización: 2 ramas vinculadas",
    actor: "hub-bot",
    via: "sistema",
    sha: "3c7d901",
    horas: 5,
  }),
  // PAY-11: T1 y T2 hechas por el agente de Clara
  ev({
    itemId: "PAY-11",
    tareaId: "T2",
    accion: "update_task",
    descripcion: "completó T2",
    actor: "clara",
    via: "mcp",
    sha: "5d20e9a",
    horas: 10,
  }),
  ev({
    itemId: "PAY-11",
    tareaId: "T1",
    accion: "update_task",
    descripcion: "completó T1",
    actor: "clara",
    via: "mcp",
    sha: "c19a7f3",
    horas: 22,
  }),
  // PAY-9: todo por el agente de Beto
  ev({
    itemId: "PAY-9",
    tareaId: "T3",
    accion: "update_task",
    descripcion: "completó T3",
    actor: "beto",
    via: "mcp",
    sha: "0be4c58",
    horas: 21,
  }),
  ev({
    itemId: "PAY-9",
    tareaId: "T2",
    accion: "update_task",
    descripcion: "completó T2",
    actor: "beto",
    via: "mcp",
    sha: "7f3d2a1",
    horas: 26,
  }),
  ev({
    itemId: "PAY-9",
    tareaId: "T1",
    accion: "update_task",
    descripcion: "completó T1",
    actor: "beto",
    via: "mcp",
    sha: "e8a61b0",
    horas: 30,
  }),
  // PAY-8: desde la UI
  ev({
    itemId: "PAY-8",
    tareaId: "T2",
    accion: "update_task",
    descripcion: "completó T2",
    actor: "beto",
    via: "ui",
    sha: "4a9e3c2",
    horas: 24 * 6,
  }),
  ev({
    itemId: "PAY-8",
    tareaId: "T1",
    accion: "update_task",
    descripcion: "completó T1",
    actor: "ana",
    via: "ui",
    sha: "91bd7e6",
    horas: 24 * 7,
  }),
  ev({
    itemId: "PAY-8",
    decisionId: "DEC-2",
    accion: "record_decision",
    descripcion: "registró DEC-2",
    actor: "ana",
    via: "ui",
    sha: "2c6f0d8",
    horas: 24 * 8,
  }),
];

/** Última sincronización: hace 2 min. */
export const ULTIMA_SYNC = new Date(Date.parse(DEMO_AHORA) - 2 * 60_000).toISOString();
