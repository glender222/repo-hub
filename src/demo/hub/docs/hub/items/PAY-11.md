---
id: PAY-11
tipo: feature
titulo: Reintentos de webhook
estado: en_curso
owner: clara
modulos:
  - src/webhooks
tareas:
  - id: T1
    titulo: Cola de reintentos
    asignado: clara
    hecha: true
    depende_de: null
  - id: T2
    titulo: Backoff exponencial
    asignado: clara
    hecha: true
    depende_de: T1
  - id: T3
    titulo: Alertar tras 5 fallos seguidos
    asignado: null
    hecha: false
    depende_de: null
ramas_vinculadas: []
---

Reintentar los webhooks salientes que fallan, con backoff exponencial.
