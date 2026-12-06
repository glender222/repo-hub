/** Pantallas: revisa el HTML de la app construida (`pnpm build` antes de `pnpm test:pantallas`). */
import { defineConfig } from "vitest/config";
import base from "./vitest.config.mjs";

// Base propia, en el mismo servidor que la de desarrollo: se crea de cero en cada corrida.
const url = new URL(process.env.DATABASE_URL ?? "postgres://repohub:repohub@localhost:5434/repohub");
url.pathname = "/repohub_pantallas";

export default defineConfig({
  resolve: base.resolve,
  test: {
    environment: "node",
    include: ["tests/pantallas/**/*.test.ts"],
    globalSetup: ["tests/pantallas/servidor.ts"],
    // Comparten la app y la base.
    fileParallelism: false,
    // También son el entorno de la app construida. Todo es de prueba.
    env: {
      TZ: "America/Lima",
      DATABASE_URL: url.href,
      AUTH_SECRET: "secreto-solo-para-las-pantallas",
      AUTH_GITHUB_ID: "prueba",
      AUTH_GITHUB_SECRET: "prueba",
      ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
      // `next build` copia el .env local a la salida standalone: así no se usa la clave real.
      OPENAI_API_KEY: "",
    },
  },
});
