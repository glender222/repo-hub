/** HU-26: DESIGN.md es la fuente del diseño. Si la app se aparta de él, falla acá. */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

type Tipografia = { fontFamily: string; fontSize: string; fontWeight: number; lineHeight: number };
const diseno = parse(/^---\n([\s\S]*?)\n---/.exec(readFileSync("DESIGN.md", "utf8"))![1]!) as {
  colors: Record<string, string>;
  typography: Record<string, Tipografia>;
  rounded: Record<string, string>;
  spacing: Record<string, string>;
};

const tema = /@theme \{([\s\S]*?)\n\}/.exec(readFileSync("src/app/globals.css", "utf8"))![1]!;
const variables = Object.fromEntries(
  [...tema.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, nombre, valor]) => [nombre!, valor!.trim()]),
);
/** Variables con ese prefijo, sin él: `grupo("color")` → { background: "#0b0d12", … } */
const grupo = (prefijo: string) =>
  Object.fromEntries(
    Object.entries(variables)
      .filter(([n]) => n.startsWith(`${prefijo}-`))
      .map(([n, v]) => [n.slice(prefijo.length + 1), v]),
  );

describe("los tokens de la app son los de DESIGN.md", () => {
  it("colores", () => {
    const esperados = Object.fromEntries(Object.entries(diseno.colors).map(([n, v]) => [n, v.toLowerCase()]));
    expect(grupo("color")).toEqual(esperados);
  });

  it("radios y espaciados", () => {
    // "full" (redondo) es el rounded-full que ya trae Tailwind.
    const radios = Object.fromEntries(Object.entries(diseno.rounded).filter(([n]) => n !== "full"));
    expect(grupo("radius")).toEqual(radios);
    expect(grupo("spacing")).toEqual(diseno.spacing);
  });

  it("tipografía", () => {
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    expect(layout).toContain('Inter({ variable: "--font-inter"');
    expect(layout).toContain('JetBrains_Mono({ variable: "--font-jetbrains"');
    const familias = { Inter: "var(--font-inter)", "JetBrains Mono": "var(--font-jetbrains)" };

    const texto = grupo("text");
    const enLaApp = Object.keys(texto)
      .filter((n) => !n.includes("--"))
      .map((n) => [
        n,
        {
          fontFamily: Object.entries(familias).find(([, v]) => variables[`font-${n.split("-")[0]}`]?.startsWith(v))![0],
          fontSize: texto[n],
          fontWeight: Number(texto[`${n}--font-weight`] ?? 400),
          lineHeight: Number(texto[`${n}--line-height`]),
        },
      ]);
    expect(Object.fromEntries(enLaApp)).toEqual(diseno.typography);
  });
});

it("el aurora solo aparece en Login y Aceptar invitación", () => {
  const conAurora = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".tsx") && readFileSync(`src/${f}`, "utf8").includes("aurora-"))
    .sort();
  expect(conAurora).toEqual(["app/invitacion/[token]/page.tsx", "app/page.tsx"]);
});

it("AGENTS.md y el README señalan DESIGN.md", () => {
  for (const f of ["AGENTS.md", "README.md"]) expect(readFileSync(f, "utf8")).toContain("(DESIGN.md)");
});
