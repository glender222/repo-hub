/** Onboarding de la demo: texto fijo (no sale de una llamada a la IA). Los tests lo validan contra el índice. */
import type { Onboarding } from "@/domain/schemas";

export const ONBOARDING_DEMO: Onboarding = {
  que_se_construye: [
    { item_id: "PAY-12", resumen: "Cobrar con Yape desde el checkout, con confirmación por webhook." },
    { item_id: "PAY-11", resumen: "Reintentar los webhooks que fallan; queda una tarea libre." },
    { item_id: "PAY-9", resumen: "Ordenar el módulo de autenticación; está en revisión." },
  ],
  decisiones: [
    {
      decision_id: "DEC-3",
      por_que_importa: "El pago se confirma por webhook; el polling queda solo como respaldo manual.",
    },
    { decision_id: "DEC-2", por_que_importa: "Toda notificación IPN se verifica con su firma antes de procesarla." },
  ],
  a_quien_preguntar: [
    { modulo: "src/payments", miembro: "ana" },
    { modulo: "src/checkout", miembro: "ana" },
    { modulo: "src/auth", miembro: "beto" },
    { modulo: "src/webhooks", miembro: "clara" },
  ],
  por_donde_empezar: [
    {
      texto: "Toma una tarea de la actualización del SDK: las 3 están libres y no se cruzan con nadie.",
      item_id: "PAY-14",
    },
    { texto: "Antes de tocar src/checkout, coordina con Ana y revisa el error del carrito.", item_id: "PAY-13" },
    { texto: "Nombra tu rama con el ID del ítem y de la tarea, por ejemplo feat/PAY-14-T1-sdk." },
  ],
};
