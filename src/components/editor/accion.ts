"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { Resultado } from "@/app/p/acciones";

/** Corre una server action con estado de espera y error, y refresca la página si sale bien. */
export function useAccion() {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const correr = (f: () => Promise<Resultado>, despues?: (r: Resultado) => void) => {
    setError(null);
    iniciar(async () => {
      const r = await f();
      if (r.error) return setError(r.error);
      despues?.(r);
      router.refresh();
    });
  };
  return { pendiente, error, correr };
}
