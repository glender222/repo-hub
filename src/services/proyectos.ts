/**
 * HU-02, HU-24 y HU-25: crear un proyecto conectando un repo de GitHub, que ya existe o se crea acá.
 * Solo el owner da el token con scope repo; queda cifrado en `proyectos`.
 */
import "server-only";
import { and, eq, sql } from "drizzle-orm";
import type { Octokit } from "@octokit/rest";
import { descifrar } from "@/adapters/crypto";
import { getDb } from "@/adapters/db/client";
import { membresias, miembros, proyectos } from "@/adapters/db/schema";
import { explicar } from "@/adapters/errores";
import { asegurarAgentsMd, asegurarRamaHub, crearRepo, infoRepo, iniciarRepo } from "@/adapters/github/bootstrap";
import { octokitCon } from "@/adapters/github/cliente";
import { RamaHub, type Repo } from "@/adapters/github/rama-hub";
import { bloqueoDe, nombreDeRepo, ramaDeAgents, type Conexion, type Revision } from "@/domain/conexion";
import { HubError } from "@/domain/errores";
import { exigirCupo, type Plan } from "@/domain/planes";
import { Clave, Config } from "@/domain/schemas";
import { getEnv } from "@/env";
import { proyectosGratisDe } from "./planes";
import { sincronizar } from "./sincronizacion";

const REPO = /^([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})$/;

export type RepoDisponible = { completo: string; privado: boolean };

const octokitDe = (tokenCifrado: string) => octokitCon(descifrar(tokenCifrado, getEnv().ENCRYPTION_KEY));

/** Todos los repos donde puede escribir, del más reciente al más viejo. */
export async function reposDisponibles(tokenCifrado: string): Promise<RepoDisponible[]> {
  const octokit = octokitDe(tokenCifrado);
  const repos = await octokit.paginate(octokit.repos.listForAuthenticatedUser, {
    sort: "pushed",
    per_page: 100,
    affiliation: "owner,collaborator,organization_member",
  });
  return repos
    .filter((r) => (r.permissions?.push || r.permissions?.admin) && !r.archived)
    .map((r) => ({ completo: r.full_name, privado: r.private }));
}

function leerNombre(completo: string): Repo {
  const m = REPO.exec(completo.trim());
  if (!m) throw new HubError("VALIDATION", "El repo tiene que tener la forma dueño/nombre");
  return { owner: m[1]!, repo: m[2]! };
}

/** Estado del repo y si ya hay un proyecto que lo usa. Solo lee. */
async function revisar(octokit: Octokit, repo: Repo, miembroId: number): Promise<Revision> {
  const info = await infoRepo(octokit, repo);
  const [p] = await getDb()
    .select({ owner: miembros.handle, rol: membresias.rol })
    .from(proyectos)
    .innerJoin(miembros, eq(miembros.id, proyectos.ownerId))
    .leftJoin(membresias, and(eq(membresias.proyectoId, proyectos.id), eq(membresias.miembroId, miembroId)))
    .where(
      and(
        sql`lower(${proyectos.repoOwner}) = lower(${info.owner})`,
        sql`lower(${proyectos.repoNombre}) = lower(${info.nombre})`,
      ),
    );
  return { ...info, proyecto: p ? { owner: p.owner, soyMiembro: p.rol !== null } : null };
}

/** HU-24: lo que se muestra al elegir un repo, antes de conectarlo. */
export async function revisarRepo(p: { miembroId: number; repo: string; tokenCifrado: string }): Promise<Revision> {
  return revisar(octokitDe(p.tokenCifrado), leerNombre(p.repo), p.miembroId);
}

function leerClave(texto: string): string {
  const clave = Clave.safeParse(texto.trim().toUpperCase());
  if (clave.success) return clave.data;
  throw new HubError("VALIDATION", "La clave va en mayúsculas, empieza con letra y tiene de 2 a 10 caracteres");
}

/** Config de la rama hub que se va a crear: la clave y la rama base que eligió el owner. */
function configInicial(r: Revision, p: { clave: string; ramaBase?: string }): Config {
  const clave = leerClave(p.clave);
  const base = p.ramaBase || r.principal;
  const posibles = r.ramas.length ? r.ramas : [r.principal];
  if (!posibles.includes(base)) {
    throw new HubError("VALIDATION", `No existe la rama \`${base}\` en \`${r.owner}/${r.nombre}\``);
  }
  return Config.parse({ clave, rama_base: base });
}

export type ProyectoCreado = { owner: string; nombre: string; conexion: Conexion | null };

/**
 * Conecta un repo: rama hub, AGENTS.md, proyecto y primera sincronización. Se puede
 * repetir: lo que ya está hecho no se vuelve a hacer. null si ya es parte del proyecto.
 */
export async function crearProyecto(p: {
  miembro: { id: number; handle: string };
  repo: string;
  /** Clave y rama base del proyecto. Si el repo ya tiene la rama hub de Repo Hub, valen las suyas. */
  clave: string;
  ramaBase?: string;
  plan: Plan;
  tokenCifrado: string;
}): Promise<ProyectoCreado> {
  const octokit = octokitDe(p.tokenCifrado);
  const r = await revisar(octokit, leerNombre(p.repo), p.miembro.id);
  const { owner, nombre } = r;
  if (r.proyecto?.soyMiembro) return { owner, nombre, conexion: null };
  const bloqueo = bloqueoDe(r);
  if (bloqueo) throw new HubError(bloqueo.code, bloqueo.texto);
  // Antes de escribir en el repo (y otra vez al insertar, con la fila del owner bloqueada).
  exigirCupo(p.plan, "proyectos", await proyectosGratisDe(p.miembro.id));

  const repo = { owner, repo: nombre };
  const actor = { miembro: p.miembro.handle, via: "ui" as const };
  const propuesta =
    r.hub && r.hub !== "ajena" ? Config.parse({ clave: r.hub.clave, rama_base: r.hub.ramaBase }) : configInicial(r, p);
  const vacio = r.ramas.length === 0;
  if (vacio) await iniciarRepo(octokit, repo, { clave: propuesta.clave, actor });
  const { creada, config } = await asegurarRamaHub(octokit, repo, propuesta, actor);
  const rama = ramaDeAgents(r, config.rama_base);
  const agents = vacio
    ? { modo: "escrito" as const, rama }
    : await asegurarAgentsMd(octokit, repo, {
        rama,
        protegida: r.protegidas.includes(rama),
        clave: config.clave,
        actor,
      });

  const proyectoId = await getDb().transaction(async (tx) => {
    await tx.select({ id: miembros.id }).from(miembros).where(eq(miembros.id, p.miembro.id)).for("update");
    exigirCupo(p.plan, "proyectos", await proyectosGratisDe(p.miembro.id, tx));
    const [nuevo] = await tx
      .insert(proyectos)
      .values({
        repoOwner: owner,
        repoNombre: nombre,
        clave: config.clave,
        config,
        plan: p.plan,
        ownerId: p.miembro.id,
        tokenOwnerCifrado: p.tokenCifrado,
      })
      .returning({ id: proyectos.id });
    await tx.insert(membresias).values({ proyectoId: nuevo!.id, miembroId: p.miembro.id, rol: "owner" });
    return nuevo!.id;
  });

  // El tablero arranca con las ramas que ya existen. Si falla, el proyecto ya está y se reintenta al abrirlo.
  const sync = await sincronizar({
    proyectoId,
    miembroId: p.miembro.id,
    clave: config.clave,
    hub: new RamaHub(octokit, repo),
    actor,
    esOwner: true,
  }).then(
    ({ ramas }) => ({ ramas }),
    (e) => ({ error: explicar(e) }),
  );
  return {
    owner,
    nombre,
    conexion: {
      owner,
      nombre,
      repoNuevo: null,
      clave: config.clave,
      ramaBase: config.rama_base,
      hub: creada ? "creada" : "conservada",
      agents,
      sync,
    },
  };
}

/**
 * HU-25: crea el repo en la cuenta del owner y lo conecta por el mismo camino que
 * cualquier repo vacío. Lo que se puede saber antes (nombre, clave y cupo) se revisa
 * sin llamar a GitHub. Si el repo ya existe, o se creó y falló el resto, el error lo
 * lleva en `detalle.repo`: la conexión se termina eligiéndolo como existente.
 */
export async function crearRepoYProyecto(p: {
  miembro: { id: number; handle: string };
  nombre: string;
  privado: boolean;
  clave: string;
  plan: Plan;
  tokenCifrado: string;
}): Promise<ProyectoCreado> {
  const { privado, ...datos } = p;
  const nombre = nombreDeRepo(p.nombre);
  if (!nombre) throw new HubError("VALIDATION", "Escribe un nombre para el repo");
  leerClave(p.clave);
  exigirCupo(p.plan, "proyectos", await proyectosGratisDe(p.miembro.id));

  const creado = await crearRepo(octokitDe(p.tokenCifrado), { nombre, privado });
  if (!creado) {
    const repo = `${p.miembro.handle}/${nombre}`;
    throw new HubError("CONFLICT", `Ya tienes un repo \`${repo}\`. Elige otro nombre o conecta ese.`, { repo });
  }
  const repo = `${creado.owner}/${creado.repo}`;
  try {
    const r = await crearProyecto({ ...datos, repo });
    return { ...r, conexion: r.conexion && { ...r.conexion, repoNuevo: { privado } } };
  } catch (e) {
    throw new HubError("CONFLICT", `Se creó \`${repo}\`, pero no se terminó de conectar. ${explicar(e)}`, { repo });
  }
}
