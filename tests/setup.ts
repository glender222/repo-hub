/**
 * Setup común: ningún test sale a la red.
 * GitHub y OpenAI se simulan con MSW; una petición no simulada (onUnhandledFrame: "error") hace fallar el test.
 */
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll } from "vitest";

export const server = setupServer();

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
