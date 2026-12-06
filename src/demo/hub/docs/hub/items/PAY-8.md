---
id: PAY-8
tipo: feature
titulo: Firma HMAC en IPN
estado: hecha
owner: ana
modulos:
  - src/ipn
tareas:
  - id: T1
    titulo: Firmar el payload con HMAC-SHA256
    asignado: ana
    hecha: true
    depende_de: null
  - id: T2
    titulo: Verificar la firma en el receptor
    asignado: beto
    hecha: true
    depende_de: T1
ramas_vinculadas: []
---

Las notificaciones IPN se firman con HMAC-SHA256 para que el receptor pueda verificar su origen.
