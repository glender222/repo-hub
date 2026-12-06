---
id: DEC-2
item: PAY-8
titulo: Firmar las notificaciones IPN con HMAC
autor: ana
fecha: 2026-11-28
---

## Contexto

Cualquiera que conozca la URL del receptor puede enviar notificaciones falsas.

## Decisión

Firmar el cuerpo con HMAC-SHA256 y una clave compartida; el receptor descarta lo que no verifica.
