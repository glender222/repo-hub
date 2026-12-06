import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getEnv } from "@/env";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

const global_ = globalThis as unknown as { __repoHubPool?: Pool; __repoHubDb?: Db };

/** Conexión perezosa: nada se conecta al importar (el build no necesita base). */
export function getDb(): Db {
  if (!global_.__repoHubDb) {
    global_.__repoHubPool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 5 });
    global_.__repoHubDb = drizzle(global_.__repoHubPool, { schema });
  }
  return global_.__repoHubDb;
}

/** Cierra el pool (tests y scripts). */
export async function cerrarDb() {
  await global_.__repoHubPool?.end();
  global_.__repoHubPool = undefined;
  global_.__repoHubDb = undefined;
}
