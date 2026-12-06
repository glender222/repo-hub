/**
 * Cifrado simétrico AES-256-GCM para el token OAuth del owner de cada proyecto.
 * Formato: base64url(iv) . base64url(tag) . base64url(cifrado)
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITMO = "aes-256-gcm";

function clave(claveBase64: string): Buffer {
  const k = Buffer.from(claveBase64, "base64");
  if (k.length !== 32) throw new Error("La clave de cifrado debe tener 32 bytes");
  return k;
}

export function cifrar(texto: string, claveBase64: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv(ALGORITMO, clave(claveBase64), iv);
  const cifrado = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), cifrado].map((b) => b.toString("base64url")).join(".");
}

export function descifrar(paquete: string, claveBase64: string): string {
  const partes = paquete.split(".");
  if (partes.length !== 3) throw new Error("Texto cifrado con formato inválido");
  const [iv, tag, cifrado] = partes.map((p) => Buffer.from(p, "base64url")) as [Buffer, Buffer, Buffer];
  const d = createDecipheriv(ALGORITMO, clave(claveBase64), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(cifrado), d.final()]).toString("utf8");
}
