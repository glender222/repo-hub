import type { CodigoError, ErrorHub } from "./schemas";

/** Error de Repo Hub con la forma del contrato: { code, message, detalle? }. */
export class HubError extends Error {
  constructor(
    public readonly code: CodigoError,
    message: string,
    public readonly detalle?: unknown,
  ) {
    super(message);
    this.name = "HubError";
  }

  toJSON(): ErrorHub {
    return this.detalle === undefined
      ? { code: this.code, message: this.message }
      : { code: this.code, message: this.message, detalle: this.detalle };
  }
}

export const esHubError = (e: unknown): e is HubError => e instanceof HubError;
