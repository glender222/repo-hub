import { sql } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/adapters/db/client";

/** 200 si la app responde y la base está conectada; 503 si no. Lo usa el despliegue. */
export async function GET() {
  await connection();
  const version = process.env.APP_VERSION ?? "dev";
  try {
    await getDb().execute(sql`select 1`);
    return Response.json({ ok: true, db: "ok", version }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("health: la base no responde", e);
    return Response.json(
      { ok: false, db: "error", version },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
