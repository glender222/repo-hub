import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // "server-only" falla fuera del bundler de Next; en los tests es un módulo vacío.
      "server-only": fileURLToPath(new URL("./tests/vacio.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    // Con base real, los archivos de integración comparten tablas: uno a la vez.
    fileParallelism: !process.env.TEST_DATABASE,
    // Determinismo: zona horaria fija para fechas relativas y formateo.
    env: { TZ: "America/Lima" },
  },
});
