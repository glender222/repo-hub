/** Lo que necesitan los controles de edición (solo en proyectos reales, no en la demo). */
export type Editor = {
  owner: string;
  repo: string;
  clave: string;
  /** Handle del usuario de la sesión. */
  yo: string;
  /** Rol owner del proyecto (puede liberar tareas de otros). */
  esOwner: boolean;
  equipo: { handle: string; nombre: string; iniciales: string }[];
};
