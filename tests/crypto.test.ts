import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { cifrar, descifrar } from "@/adapters/crypto";

const CLAVE = randomBytes(32).toString("base64");

describe("cifrado del token del owner", () => {
  it("ida y vuelta", () => {
    const token = "gho_1234567890abcdef";
    const paquete = cifrar(token, CLAVE);
    expect(paquete).not.toContain(token);
    expect(descifrar(paquete, CLAVE)).toBe(token);
  });

  it("cada cifrado usa un IV distinto", () => {
    expect(cifrar("x", CLAVE)).not.toBe(cifrar("x", CLAVE));
  });

  it("falla con otra clave o si se altera el texto", () => {
    const paquete = cifrar("secreto", CLAVE);
    expect(() => descifrar(paquete, randomBytes(32).toString("base64"))).toThrow();
    const [iv, tag, c] = paquete.split(".");
    const alterado = [iv, tag, Buffer.from("otro").toString("base64url") + c!.slice(6)].join(".");
    expect(() => descifrar(alterado, CLAVE)).toThrow();
  });

  it("rechaza claves que no son de 32 bytes", () => {
    expect(() => cifrar("x", Buffer.from("corta").toString("base64"))).toThrow(/32 bytes/);
  });
});
