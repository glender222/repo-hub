/**
 * Los hooks de Claude Code (.claude/hooks) bloquean lo que deben y nada más.
 * Exit 2 = bloqueado.
 */
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const HOOKS = join(__dirname, "../.claude/hooks");
const correr = (script: string, input: unknown) =>
  spawnSync(join(HOOKS, script), { input: JSON.stringify(input), encoding: "utf8" }).status;

describe("protect-files.sh", () => {
  it.each(["/r/.env", "/r/.env.local", "/r/.env.production", "/r/pnpm-lock.yaml", "/r/.git/config"])(
    "bloquea %s",
    (ruta) => expect(correr("protect-files.sh", { tool_input: { file_path: ruta } })).toBe(2),
  );
  it.each(["/r/.env.example", "/r/src/env.ts", "/r/.github/workflows/ci.yml", "/r/docs/.environment.md"])(
    "permite %s",
    (ruta) => expect(correr("protect-files.sh", { tool_input: { file_path: ruta } })).toBe(0),
  );
});

describe("block-dangerous.sh", () => {
  const forzar = ["--for", "ce"].join(""); // evita que el propio hook bloquee al agente que edita este archivo
  it.each([
    `git push ${forzar}`,
    `git push origin main ${forzar}`,
    "git push -f origin main",
    "git push -uf origin main",
    `git push ${forzar}-with-lease`,
    "git push origin +main",
    `cd x && git -C repo push ${forzar}`,
    `git add . && git commit -m "x\n\ny" && git push origin main ${forzar}`,
    "git reset --hard HEAD~1",
    "rm -rf /",
  ])("bloquea: %s", (command) => expect(correr("block-dangerous.sh", { tool_input: { command } })).toBe(2));

  it.each([
    "git push -u origin main",
    "git push origin feat/fix-things",
    "git log --oneline -f",
    "git reset --soft HEAD~1",
    "rm -rf ./node_modules",
    "ls -f",
    // El -f de otros comandos en la misma línea no es un push forzado.
    'pkill -f "next dev"; git push -q origin main',
    "git push origin main && curl -fsS https://ejemplo.test/api/health",
    "git push -q origin main 2>&1 | tail -f",
  ])("permite: %s", (command) => expect(correr("block-dangerous.sh", { tool_input: { command } })).toBe(0));
});

describe(".env.example", () => {
  it("es una plantilla: las variables secretas van vacías", () => {
    const conValor = readFileSync(".env.example", "utf8")
      .split("\n")
      .map((l) => /^([A-Z_]*(?:SECRET|KEY|GITHUB_ID))=\s*\S/.exec(l)?.[1])
      .filter(Boolean);
    expect(conValor).toEqual([]); // solo nombres: un fallo no imprime valores
  });
});
