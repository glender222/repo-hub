---
id: PAY-12
tipo: feature
titulo: Pagos con Yape
estado: en_curso
owner: ana
modulos:
  - src/payments
  - src/checkout
tareas:
  - id: T1
    titulo: API de cobro
    asignado: ana
    hecha: false
    depende_de: null
  - id: T2
    titulo: Pantalla de pago
    asignado: null
    hecha: false
    depende_de: T1
  - id: T3
    titulo: Webhook de confirmación
    asignado: beto
    hecha: false
    depende_de: null
ramas_vinculadas: []
---

Cobrar con Yape desde el checkout. La confirmación llega por webhook (ver DEC-3).
