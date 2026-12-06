import { AvisoExterna } from "@/components/editor/externa";
import type { Editor } from "@/components/editor/tipos";
import { enlacesGithub } from "@/domain/enlaces";
import type { ExternaVista } from "@/services/lectura";
import { AvisoInvalidos } from "./aviso-invalidos";

/** Avisos sobre la rama hub que se ven en todas las pantallas del proyecto. */
export function AvisoHub(p: { invalidos: string[]; externas: ExternaVista[]; editor: Editor }) {
  return (
    <>
      {p.externas.map((e) => (
        <AvisoExterna key={e.sha} externa={e} editor={p.editor} />
      ))}
      <AvisoInvalidos rutas={p.invalidos} enlaces={enlacesGithub({ owner: p.editor.owner, nombre: p.editor.repo })} />
    </>
  );
}
