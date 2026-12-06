/** HU-16 · Onboarding (pantalla de Stitch): el resumen de la IA, con los datos del índice al lado. */
import Link from "next/link";
import type { ReactNode } from "react";
import { enElLimite, LIMITES_GRATIS, type Plan } from "@/domain/planes";
import type { Onboarding } from "@/domain/schemas";
import { haceCuanto, plural, resumirItem, type Proyecto } from "@/domain/vista";
import { BotonOnboarding } from "./editor/onboarding";
import type { Editor } from "./editor/tipos";
import { Icono } from "./icono";
import { Avatar, BadgeEstado, BOTON_SECUNDARIO, LinkGithub, Mono } from "./ui";

export type OnboardingVista = { datos: Onboarding; creado: string; fuentesItems: number; fuentesDecisiones: number };

const FILA = "rounded-md border border-border bg-background p-sm";

function Tarjeta(p: { icono: string; titulo: string; extra: string; children: ReactNode }) {
  return (
    <section className="flex h-full flex-col gap-md rounded-lg border border-border bg-surface p-md">
      <header className="flex items-center justify-between gap-sm border-b border-border pb-sm">
        <div className="flex items-center gap-sm">
          <Icono nombre={p.icono} className="text-[18px] text-text-muted" />
          <h2 className="font-headline text-headline-md">{p.titulo}</h2>
        </div>
        <span className="text-label-sm text-text-muted tabular-nums">{p.extra}</span>
      </header>
      {p.children}
    </section>
  );
}

const CHIP =
  "inline-flex shrink-0 items-center rounded-sm border border-border bg-surface-raised px-sm py-xs font-mono text-mono-sm text-text transition-colors hover:border-text-muted focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none";

function ChipItem({ base, id }: { base: string; id: string }) {
  return (
    <Link href={`${base}/items/${id}`} className={CHIP}>
      {id}
    </Link>
  );
}

export function VistaOnboarding({
  proyecto,
  base,
  editor,
  plan,
  usados,
  ultimo,
  ejemplo = false,
}: {
  proyecto: Proyecto;
  base: string;
  editor?: Editor;
  plan: Plan;
  usados: number;
  ultimo: OnboardingVista | null;
  /** La demo muestra un texto fijo: no se presenta como salida de la IA. */
  ejemplo?: boolean;
}) {
  const { datos } = proyecto;
  const lleno = enElLimite(plan, "onboardings", usados);
  const item = (id: string) => datos.items.find((i) => i.id === id && i.estado !== "cancelada");
  const boton = <BotonOnboarding editor={editor} primera={!ultimo} lleno={lleno} />;
  const cupo = plan === "gratis" && !ejemplo && (
    <p className="text-label-sm text-text-muted tabular-nums">
      {usados} de {LIMITES_GRATIS.onboardings} generaciones este mes (plan Gratis).{" "}
      {lleno && (
        <>
          Llegaste al límite: con el plan Team no hay.{" "}
          <Link href={`${base}/ajustes`} className="text-text underline underline-offset-4">
            Ver plan Team
          </Link>
        </>
      )}
    </p>
  );

  return (
    <>
      <header className="flex flex-col gap-sm border-b border-border pb-md">
        <div className="flex flex-wrap items-center justify-between gap-md">
          <div className="flex flex-col gap-xs">
            <h1 className="font-headline text-headline-lg">
              Te damos la bienvenida a <span className="font-mono">{datos.nombre}</span>
            </h1>
            <p className="text-body-md text-text-muted">Resumen del proyecto para quien recién llega</p>
          </div>
          {ultimo && boton}
        </div>
        {ultimo && (
          <p className="flex items-center gap-xs text-label-sm text-text-muted tabular-nums">
            <Icono nombre="auto_awesome" className="shrink-0 text-[16px]" />
            {ejemplo ? (
              "Ejemplo con texto fijo. En un proyecto real se genera con IA a partir del índice de la rama hub."
            ) : (
              <>
                Generado con IA a partir del índice de la rama hub · {haceCuanto(ultimo.creado, datos.ahora)} · fuentes:{" "}
                {plural(ultimo.fuentesItems, "ítem", "ítems")} y{" "}
                {plural(ultimo.fuentesDecisiones, "decisión", "decisiones")}
              </>
            )}
          </p>
        )}
        {cupo}
      </header>

      {!ultimo ? (
        <section className="flex flex-col items-start gap-md rounded-lg border border-border bg-surface p-lg">
          <p className="max-w-[40rem] text-body-md text-text-muted">
            Todavía no hay un resumen. Se genera con OpenAI a partir de los ítems, las decisiones y el equipo del
            proyecto; el código no se envía.
          </p>
          {boton}
        </section>
      ) : (
        <div className="grid grid-cols-1 items-stretch gap-lg xl:grid-cols-2">
          <Tarjeta
            icono="construction"
            titulo="Qué se está construyendo"
            extra={plural(ultimo.datos.que_se_construye.length, "ítem", "ítems")}
          >
            <ul className="flex flex-col gap-sm">
              {ultimo.datos.que_se_construye.map((x) => {
                const i = item(x.item_id);
                if (!i) return null;
                const personas = resumirItem(proyecto, i).participantes;
                return (
                  <li key={x.item_id} className={`flex flex-col gap-sm ${FILA}`}>
                    <div className="flex flex-wrap items-center justify-between gap-sm">
                      <div className="flex min-w-0 items-center gap-sm">
                        <ChipItem base={base} id={i.id} />
                        <span className="truncate text-body-md">{i.titulo}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-sm">
                        <BadgeEstado estado={i.estado} />
                        <span className="text-label-sm text-text-muted">
                          {(personas.length ? personas : [i.owner]).map((h) => proyecto.miembro(h).nombre).join(" y ")}
                        </span>
                      </div>
                    </div>
                    <p className="text-body-md text-text-muted">{x.resumen}</p>
                  </li>
                );
              })}
            </ul>
          </Tarjeta>

          <Tarjeta
            icono="gavel"
            titulo="Decisiones que debes conocer"
            extra={plural(ultimo.datos.decisiones.length, "decisión", "decisiones")}
          >
            <ul className="flex flex-col gap-sm">
              {ultimo.datos.decisiones.map((x) => {
                const d = datos.decisiones.find((y) => y.id === x.decision_id);
                if (!d) return null;
                return (
                  <li key={d.id} className={`flex flex-col gap-sm ${FILA}`}>
                    <div className="flex items-center gap-sm">
                      <LinkGithub href={proyecto.enlaces.decision(d.id)} className={CHIP}>
                        {d.id}
                      </LinkGithub>
                      <span className="text-body-md">{d.titulo}</span>
                    </div>
                    <p className="text-body-md text-text-muted">{x.por_que_importa}</p>
                    <p className="text-label-sm text-text-muted">
                      <Link href={`${base}/items/${d.item}`} className="hover:underline">
                        <Mono>{d.item}</Mono>
                      </Link>{" "}
                      · registrada por {proyecto.miembro(d.autor).nombre}
                    </p>
                  </li>
                );
              })}
              {ultimo.datos.decisiones.length === 0 && (
                <li className="text-body-md text-text-muted">Todavía no hay decisiones registradas.</li>
              )}
            </ul>
          </Tarjeta>

          <Tarjeta
            icono="folder_shared"
            titulo="A quién preguntar"
            extra={plural(ultimo.datos.a_quien_preguntar.length, "módulo", "módulos")}
          >
            <ul className="flex flex-col gap-sm">
              {ultimo.datos.a_quien_preguntar.map((x) => {
                const m = proyecto.miembro(x.miembro);
                return (
                  <li key={x.modulo + x.miembro} className={`flex items-center justify-between gap-sm ${FILA}`}>
                    <Mono>{x.modulo}</Mono>
                    <span className="flex items-center gap-sm text-body-md">
                      <Avatar miembro={m} />
                      {m.nombre}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Tarjeta>

          <Tarjeta icono="explore" titulo="Por dónde empezar" extra="Primeros pasos">
            <ol className="flex flex-1 flex-col gap-sm">
              {ultimo.datos.por_donde_empezar.map((x, n) => (
                <li key={n} className={`flex items-start justify-between gap-sm ${FILA}`}>
                  <span className="flex items-start gap-sm text-body-md">
                    <Mono className="text-text-muted">{n + 1}.</Mono>
                    {x.texto}
                  </span>
                  {x.item_id && item(x.item_id) && <ChipItem base={base} id={x.item_id} />}
                </li>
              ))}
            </ol>
            <footer className="flex items-center justify-between gap-md border-t border-border pt-sm">
              <span className="flex items-center gap-sm text-body-md">
                <Icono nombre="smart_toy" className="text-[18px] text-text-muted" />
                Conecta tu agente en Ajustes
              </span>
              <Link href={`${base}/ajustes`} className={`${BOTON_SECUNDARIO} shrink-0`}>
                Ir a Ajustes
              </Link>
            </footer>
          </Tarjeta>
        </div>
      )}
    </>
  );
}
