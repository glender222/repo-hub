---
id: PAY-13
tipo: bug
titulo: Error en total del carrito
estado: propuesta
owner: clara
modulos:
  - src/checkout
tareas:
  - id: T1
    titulo: Reproducir el error de redondeo
    asignado: null
    hecha: false
    depende_de: null
  - id: T2
    titulo: Corregir el cálculo con descuentos
    asignado: null
    hecha: false
    depende_de: null
ramas_vinculadas: []
---

El total del carrito no coincide con la suma de líneas cuando hay descuentos.
