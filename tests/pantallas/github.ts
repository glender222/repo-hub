/**
 * Se carga dentro del proceso de la app construida (`node --import`): GitHub es
 * el falso de los demás tests y cualquier otra petición a internet falla.
 */
import { setupServer } from "msw/node";
import { reposDePrueba } from "./repos";

setupServer(...reposDePrueba().handlers).listen({ onUnhandledFrame: "error" });
