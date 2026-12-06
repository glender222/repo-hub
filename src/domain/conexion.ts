/**
 * HU-24 y HU-25 · Qué pasa al conectar un repo. De su revisión salen los pasos que se
 * ven antes ("Qué va a pasar") o el motivo por el que no se puede; del resultado, los
 * que se ven después ("Listo"). Un repo nuevo se crea vacío y sigue el mismo camino. En
 * los textos, lo que viene del repo va entre `comillas invertidas` y la pantalla lo
 * muestra en mono.
 */
import type { EnlacesGithub } from "./enlaces";
import type { CodigoError } from "./schemas";

/** Lo que se sabe de un repo antes de conectarlo. */
export type Revision = {
  owner: string;
  nombre: string;
  privado: boolean;
  puedeEscribir: boolean;
  /** Rama por defecto en GitHub. En un repo vacío, la que crea el primer commit. */
  principal: string;
  /** Ramas que pueden ser la base, con la principal primero. Sin ninguna, el repo está vacío. */
  ramas: string[];
  /** Las que tienen reglas en GitHub: Repo Hub no escribe en ellas. */
  protegidas: string[];
  /** La rama hub que ya tiene. "ajena" si no es de Repo Hub. */
  hub: { clave: string; ramaBase: string } | "ajena" | null;
  /** El AGENTS.md de la rama base de su hub ya tiene el bloque de Repo Hub al día. */
  agentsAlDia: boolean;
  /** El proyecto que ya usa este repo. */
  proyecto: { owner: string; soyMiembro: boolean } | null;
};

export type Bloqueo = {
  code: CodigoError;
  texto: string;
  abrir: "proyecto" | "rama_hub" | null;
};

/** Por qué no se puede conectar, o null si se puede. */
export function bloqueoDe(r: Revision): Bloqueo | null {
  const repo = `\`${r.owner}/${r.nombre}\``;
  if (r.proyecto?.soyMiembro) {
    return { code: "ALREADY_LINKED", texto: `${repo} ya está conectado y eres parte del proyecto.`, abrir: "proyecto" };
  }
  if (r.proyecto) {
    return {
      code: "ALREADY_LINKED",
      texto: `${repo} ya está conectado a Repo Hub. Pídele una invitación a \`@${r.proyecto.owner}\`.`,
      abrir: null,
    };
  }
  if (!r.puedeEscribir) {
    return { code: "NOT_ALLOWED", texto: `No tienes permiso de escritura en ${repo}.`, abrir: null };
  }
  if (r.hub === "ajena") {
    return {
      code: "CONFLICT",
      texto:
        `${repo} ya tiene una rama \`hub\` que no es de Repo Hub: le falta un \`docs/hub/config.yml\` válido. ` +
        "Ahí va el plan, así que no se toca nada. Renombra o borra esa rama y vuelve a elegir el repo.",
      abrir: "rama_hub",
    };
  }
  return null;
}

/** Nombre que acepta GitHub, a partir de lo que se escribió: "Gestión de pagos" → "Gestion-de-pagos". */
export function nombreDeRepo(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/^[^\w.-]+|[^\w.-]+$/g, "")
    .replace(/[^\w.-]+/g, "-")
    .slice(0, 100);
}

/**
 * Dónde va el bloque de AGENTS.md: en la rama base, porque de ella salen las ramas donde
 * trabajan los agentes. Si ya no existe, en la principal.
 */
export function ramaDeAgents(r: Pick<Revision, "principal" | "ramas">, base: string): string {
  return r.ramas.includes(base) ? base : r.principal;
}

export type Paso = { icono: string; texto: string };

const primerCommit = (principal: string | null): Paso => ({
  icono: "description",
  texto:
    `Primer commit: \`AGENTS.md\`${principal ? ` en \`${principal}\`` : ""}, ` +
    "con las instrucciones de Repo Hub para los agentes.",
});

const crearHub = (privado: boolean): Paso => ({
  icono: "fork_right",
  texto:
    "Se crea la rama `hub`, sin código: solo `docs/hub/`, donde vive el plan." +
    (privado ? "" : " El repo es público, así que cualquiera puede leerlo."),
});

/** "Qué va a pasar" al crear un repo. Su rama principal se sabe recién cuando GitHub lo crea. */
export function pasosDeCreacion(r: { owner: string; nombre: string; privado: boolean }): Paso[] {
  const visibilidad = r.privado ? "privado" : "público";
  return [
    { icono: "add_box", texto: `Se crea \`${r.owner}/${r.nombre}\`, ${visibilidad}, en tu cuenta de GitHub.` },
    primerCommit(null),
    crearHub(r.privado),
  ];
}

/** "Qué va a pasar" al conectar un repo sin bloqueos, con la rama base elegida. La de su rama hub manda. */
export function pasosDeConexion(r: Revision, elegida: string): Paso[] {
  if (r.ramas.length === 0) return [primerCommit(r.principal), crearHub(r.privado)];
  const hub = r.hub !== "ajena" ? r.hub : null;
  const rama = ramaDeAgents(r, hub?.ramaBase ?? elegida);
  return [
    hub
      ? {
          icono: "fork_right",
          texto: `Se conserva la rama \`hub\` que ya tiene, con su clave \`${hub.clave}\` y su plan.`,
        }
      : crearHub(r.privado),
    {
      icono: "description",
      texto: r.agentsAlDia
        ? "`AGENTS.md` ya tiene el bloque de Repo Hub: no se toca."
        : r.protegidas.includes(rama)
          ? `\`${rama}\` está protegida, así que Repo Hub no escribe en ella: al terminar te da el bloque de ` +
            "`AGENTS.md` para que lo pegues en GitHub."
          : `Se pone al día el bloque de Repo Hub en \`AGENTS.md\` de \`${rama}\`. El resto del archivo no se toca.`,
    },
    { icono: "sync", texto: "Primera sincronización: trae las ramas y los PRs con actividad." },
  ];
}

export type ResultadoAgents = { rama: string } & (
  | { modo: "escrito" | "al_dia" }
  /** No se escribió: se muestra el bloque y el link para pegarlo. Sin motivo, la rama está protegida. */
  | { modo: "manual"; motivo: string | null; bloque: string; url: string }
);

/** Lo que quedó hecho al conectar un repo. */
export type Conexion = {
  owner: string;
  nombre: string;
  /** Si el repo lo creó Repo Hub, con qué visibilidad. */
  repoNuevo: { privado: boolean } | null;
  clave: string;
  ramaBase: string;
  hub: "creada" | "conservada";
  agents: ResultadoAgents;
  sync: { ramas: number } | { error: string };
};

export type PasoHecho = Paso & {
  bien: boolean;
  link?: { texto: string; url: string };
  /** Texto para copiar y pegar en el link. */
  copiar?: string;
};

/** "Listo": qué se hizo, con sus links, y qué falta. */
export function pasosHechos(c: Conexion, gh: EnlacesGithub): PasoHecho[] {
  const a = c.agents;
  const creado: PasoHecho[] = c.repoNuevo
    ? [
        {
          icono: "add_box",
          bien: true,
          texto: `Repo ${c.repoNuevo.privado ? "privado" : "público"} creado en tu cuenta.`,
        },
      ]
    : [];
  return [
    ...creado,
    {
      icono: "fork_right",
      bien: true,
      texto:
        c.hub === "creada"
          ? `Rama \`hub\` creada, con la clave \`${c.clave}\` y la rama base \`${c.ramaBase}\`.`
          : `Rama \`hub\` conservada, con su clave \`${c.clave}\` y su plan.`,
      link: { texto: "Ver la rama hub", url: gh.arbol("hub") },
    },
    a.modo === "manual"
      ? {
          icono: "description",
          bien: false,
          texto:
            (a.motivo ?? `\`${a.rama}\` está protegida, así que Repo Hub no escribió en ella.`) +
            " Copia este bloque y pégalo en `AGENTS.md`: les dice a los agentes cómo trabajar con Repo Hub.",
          link: { texto: "Pegarlo en GitHub", url: a.url },
          copiar: a.bloque,
        }
      : {
          icono: "description",
          bien: true,
          texto:
            a.modo === "escrito"
              ? `Bloque de Repo Hub escrito en \`AGENTS.md\` de \`${a.rama}\`.`
              : "`AGENTS.md` ya tenía el bloque de Repo Hub: no se tocó.",
          link: { texto: "Ver AGENTS.md", url: gh.archivoEn(a.rama, "AGENTS.md") },
        },
    "error" in c.sync
      ? {
          icono: "sync_problem",
          bien: false,
          texto: `La primera sincronización falló: ${c.sync.error} El proyecto quedó creado; puedes reintentar al abrirlo.`,
        }
      : {
          icono: "sync",
          bien: true,
          texto: `Primera sincronización: ${
            c.sync.ramas === 0
              ? "todavía no hay ramas activas"
              : c.sync.ramas === 1
                ? "1 rama activa"
                : `${c.sync.ramas} ramas activas`
          }.`,
        },
  ];
}
