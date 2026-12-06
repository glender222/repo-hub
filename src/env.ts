/**
 * Variables de entorno, validadas en runtime (no en el build).
 *
 * `next build` y la CI no necesitan secretos reales: nada aquí se evalúa al
 * importar. Cada parte pide solo lo que usa.
 */
import { z } from "zod";

const Servidor = z.object({
  DATABASE_URL: z.string().url(),
  AUTH_SECRET: z.string().min(16),
  AUTH_GITHUB_ID: z.string().min(1),
  AUTH_GITHUB_SECRET: z.string().min(1),
  /** 32 bytes en base64: cifra el token del owner de cada proyecto. */
  ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, "ENCRYPTION_KEY debe ser 32 bytes en base64"),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().optional(),
});

export type EnvServidor = z.infer<typeof Servidor>;

let cache: EnvServidor | undefined;

export function getEnv(): EnvServidor {
  if (cache) return cache;
  const r = Servidor.safeParse(process.env);
  if (!r.success) {
    const faltan = r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Configuración inválida: ${faltan}`);
  }
  cache = r.data;
  return cache;
}
