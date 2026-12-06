---
id: PAY-9
tipo: refactor
titulo: Refactor módulo auth
estado: en_review
owner: beto
modulos:
  - src/auth
tareas:
  - id: T1
    titulo: Extraer el servicio de sesiones
    asignado: beto
    hecha: true
    depende_de: null
  - id: T2
    titulo: Migrar los guards de rutas
    asignado: beto
    hecha: true
    depende_de: T1
  - id: T3
    titulo: Tests del módulo auth
    asignado: beto
    hecha: true
    depende_de: null
ramas_vinculadas: []
---

Separar sesiones y guards para que el módulo auth sea testeable.
