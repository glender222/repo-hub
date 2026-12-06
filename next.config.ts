import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Imagen de Docker mínima: .next/standalone + server.js
  output: "standalone",
  // Modelo de render clásico: casi todas las pantallas dependen de la sesión y
  // de la rama hub, así que son dinámicas por naturaleza.
  cacheComponents: false,
  poweredByHeader: false,
  // La demo lee los .md de la rama hub de ejemplo en runtime: hay que incluirlos en la imagen.
  outputFileTracingIncludes: {
    "/demo": ["./src/demo/hub/**/*"],
    "/demo/**/*": ["./src/demo/hub/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
