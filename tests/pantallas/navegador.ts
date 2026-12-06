/** Abre pantallas de la app construida, con o sin sesión. */
import { http, passthrough } from "msw";
import { setupServer } from "msw/node";
import { encode } from "next-auth/jwt";
import { afterAll, beforeAll, inject } from "vitest";
import { cifrar } from "@/adapters/crypto";
import { cerrarDb } from "@/adapters/db/client";
import { getEnv } from "@/env";
import { buscar, dentroDe, leerHtml, texto, tieneClase, type Nodo } from "./html";

/** En los tests, la única red permitida es la app construida. */
export const server = setupServer(http.all(/^http:\/\/127\.0\.0\.1:/, () => passthrough()));
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterAll(async () => {
  server.close();
  await cerrarDb();
});

/** Token del owner con scope repo, cifrado como lo guarda la app. */
export const tokenCifrado = () => cifrar("gho_de_prueba", getEnv().ENCRYPTION_KEY);

export type Sesion = { id: number; handle: string; repoToken?: string };

async function cookie({ id, handle, repoToken }: Sesion) {
  const salt = "authjs.session-token";
  const token = { sub: String(id), miembroId: id, handle, repoToken };
  return `${salt}=${await encode({ token, salt, secret: getEnv().AUTH_SECRET })}`;
}

async function pedir(ruta: string, sesion?: Sesion, opciones: RequestInit = {}): Promise<Nodo> {
  const headers = { origin: inject("url"), ...(sesion ? { cookie: await cookie(sesion) } : {}) };
  const r = await fetch(inject("url") + ruta, { headers, ...opciones });
  if (!r.ok || r.redirected) throw new Error(`${ruta} respondió ${r.status} en ${r.url}`);
  return leerHtml(await r.text());
}

export const abrir = (ruta: string, sesion?: Sesion) => pedir(ruta, sesion);

/** Envía el formulario de una pantalla como el navegador sin JavaScript. `datos` son los campos que se llenan. */
export function enviar(ruta: string, form: Nodo, datos: Record<string, string>, sesion?: Sesion): Promise<Nodo> {
  const body = new FormData();
  for (const { atributos: a } of buscar(form, (n) => n.etiqueta === "input" && n.atributos.type === "hidden")) {
    body.append(a.name!, a.value ?? "");
  }
  for (const [nombre, valor] of Object.entries(datos)) body.set(nombre, valor);
  return pedir(ruta, sesion, { method: "POST", body });
}

const esDialogo = (n: Nodo) => n.etiqueta === "dialog";

export const dialogos = (pantalla: Nodo) => buscar(pantalla, esDialogo);

/** Botones y links con el color de acción primaria. Un diálogo cuenta aparte de la pantalla que lo abre. */
export function accionesPrimarias(n: Nodo): string[] {
  return buscar(n, (x) => ["a", "button"].includes(x.etiqueta) && tieneClase(x, "bg-primary"))
    .filter((x) => dentroDe(x, esDialogo) === dentroDe(n, esDialogo))
    .map((x) => texto(x).trim());
}
