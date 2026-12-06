/**
 * Corre las migraciones pendientes de ./drizzle.
 * En la imagen de producción se empaqueta con esbuild en un solo archivo
 * (migrate.mjs) para no depender de node_modules.
 *
 *   local:      pnpm db:migrate        (lee DATABASE_URL del .env)
 *   producción: node migrate.mjs       (dentro del contenedor app)
 */
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL");
  process.exit(1);
}

const pool = new Pool({ connectionString: url, max: 1 });
const inicio = Date.now();
try {
  await migrate(drizzle(pool), { migrationsFolder: process.env.MIGRATIONS_DIR ?? "./drizzle" });
  console.log(`Migraciones al día (${Date.now() - inicio} ms)`);
} catch (e) {
  console.error("Falló la migración:", e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
