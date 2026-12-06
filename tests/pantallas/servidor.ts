/**
 * Crea la base de las pantallas, levanta la app construida (la misma salida
 * standalone que va en la imagen de Docker) y les pasa su URL a los tests.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    url: string;
  }
}

const SERVIDOR = ".next/standalone/server.js";

async function conBase(url: string, f: (c: Client) => Promise<unknown>) {
  const c = new Client({ connectionString: url });
  await c.connect();
  try {
    await f(c);
  } finally {
    await c.end();
  }
}

/** Base vacía y recién migrada. */
async function crearBase(url: string) {
  const administracion = new URL(url);
  const nombre = administracion.pathname.slice(1);
  administracion.pathname = "/postgres";
  await conBase(administracion.href, async (c) => {
    await c.query(`drop database if exists ${nombre} with (force)`);
    await c.query(`create database ${nombre}`);
  });
  await conBase(url, (c) => migrate(drizzle(c), { migrationsFolder: "./drizzle" }));
}

function puertoLibre(): Promise<number> {
  return new Promise((ok, error) => {
    const s = createServer();
    s.once("error", error);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => ok(port));
    });
  });
}

export default async function levantar(project: TestProject) {
  if (!existsSync(SERVIDOR)) throw new Error(`No existe ${SERVIDOR}: corre antes \`pnpm build\`.`);
  const { env } = project.config;
  await crearBase(env.DATABASE_URL!).catch((e) => {
    throw new Error("No se pudo crear la base de las pantallas. ¿Está arriba PostgreSQL (`pnpm db:up`)?", { cause: e });
  });

  const puerto = await puertoLibre();
  const url = `http://127.0.0.1:${puerto}`;
  const app = spawn(process.execPath, ["--import", "tsx", "--import", "./tests/pantallas/github.ts", SERVIDOR], {
    env: { ...process.env, ...env, PORT: String(puerto), HOSTNAME: "127.0.0.1", AUTH_URL: url },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let salida = "";
  app.stdout.on("data", (d) => (salida += d));
  app.stderr.on("data", (d) => (salida += d));

  for (let i = 0; ; i++) {
    const lista = await fetch(`${url}/api/health`).then(
      (r) => r.ok,
      () => false,
    );
    if (lista) break;
    if (app.exitCode !== null || i === 100) {
      app.kill();
      throw new Error(`La app construida no respondió:\n${salida}`);
    }
    await new Promise((ok) => setTimeout(ok, 100));
  }
  project.provide("url", url);
  return () => {
    app.kill();
  };
}
