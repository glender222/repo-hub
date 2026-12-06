---
id: DEC-3
item: PAY-12
titulo: Webhooks en vez de polling para confirmar pagos
autor: beto
fecha: 2026-12-05
---

## Contexto

Consultar el estado del pago cada pocos segundos gasta cuota de la API y demora la confirmación.

## Decisión

Confirmar los pagos de Yape por webhook firmado; el polling queda solo como respaldo manual.
