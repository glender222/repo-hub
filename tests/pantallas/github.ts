/**
 * Se carga dentro del proceso de la app construida (`node --import`): GitHub es
 * el falso de los demás tests y cualquier otra petición a internet falla.
 */
import { setupServer } from "msw/node";
import { githubFalso } from "../github-falso";

setupServer(...githubFalso().handlers).listen({ onUnhandledFrame: "error" });
