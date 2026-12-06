---
version: alpha
name: Repo Hub
description: Plataforma docs-as-code que coordina features, tareas, decisiones y ramas de equipos de desarrollo remotos, para humanos y agentes de IA.
colors:
  background: "#0B0D12"
  surface: "#12151C"
  surface-raised: "#1A1E27"
  border: "#262B36"
  text: "#E6E8EE"
  text-muted: "#9AA3B2"
  primary: "#2DD4BF"
  on-primary: "#04201C"
  agent: "#A78BFA"
  on-agent: "#1E1238"
  info: "#60A5FA"
  success: "#4ADE80"
  warning: "#FBBF24"
  danger: "#F87171"
typography:
  headline-lg:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.3
  headline-md:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.4
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.4
  mono-sm:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: 4px
  md: 8px
  lg: 12px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.md}"
    padding: 10px
  button-secondary:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.text}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.md}"
    padding: 10px
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.lg}"
    padding: 16px
  badge-agent:
    backgroundColor: "{colors.agent}"
    textColor: "{colors.on-agent}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: 4px
  badge-info:
    backgroundColor: "{colors.info}"
    textColor: "{colors.background}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: 4px
  badge-success:
    backgroundColor: "{colors.success}"
    textColor: "{colors.background}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: 4px
  badge-warning:
    backgroundColor: "{colors.warning}"
    textColor: "{colors.background}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: 4px
  badge-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.background}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
    padding: 4px
  divider:
    backgroundColor: "{colors.border}"
    height: 1px
  chip-code:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.text-muted}"
    typography: "{typography.mono-sm}"
    rounded: "{rounded.sm}"
    padding: 4px
---

## Overview

Herramienta para desarrolladores, sobria y densa en información, en la línea de Linear y GitHub. Modo oscuro por defecto. La interfaz es casi toda neutra: el color solo aparece cuando comunica algo (estado, alerta o la acción de un agente). Si un elemento tiene color, tiene que significar algo.

## Colors

- Neutros (background, surface, surface-raised, border, text, text-muted): el 90% de la interfaz.
- primary (teal): solo acciones principales y foco. Una acción primaria por pantalla.
- agent (violeta): exclusivo para lo que hizo o hace un agente de IA (badge con ícono de robot, "via MCP"). Nunca se usa para otra cosa.
- Estados de ítem: propuesta = gris, en_curso = info (azul), en_review = primary (teal), hecha = success (verde).
- Estados de tarea: libre = borde gris punteado, tomada = info con avatar, bloqueada = warning con ícono de candado, hecha = success.
- Alertas: cruce = warning (ámbar), edición externa = danger (rojo).
- El color nunca va solo: siempre se acompaña de ícono y etiqueta de texto.

## Typography

Inter para toda la interfaz. JetBrains Mono para todo lo que viene del repo: IDs (PAY-12, DEC-3), nombres de ramas, rutas de archivos y hashes de commits. Así se distingue de un vistazo lo que es "código" de lo que es interfaz.

## Layout

Sidebar izquierda fija con navegación del proyecto (Tablero, Equipo, Sin vincular, Onboarding, Ajustes) y selector de proyecto arriba. Contenido principal con encabezado de página y acciones a la derecha. Escritorio primero (1440px). Espaciado en múltiplos de 4px.

## Shapes

Tarjetas con radio de 12px, botones e inputs con 8px, chips de código con 4px, badges y avatares redondos. Bordes de 1px con el color border. Sin sombras: la profundidad se marca con surface y surface-raised.

## Components

- Selector de proyecto: arriba de la sidebar. Lista tus proyectos (owner/repo en mono, el actual marcado), "Conectar otro repo" y "Salir". A su lado, un botón "GitHub ↗" abre el repo. Se cierra con Esc o con un clic fuera.
- Tarjeta de ítem: ID en mono, título, badge de tipo (feature, bug, refactor, chore), estado, avatares de quienes tienen tareas y un contador de ramas vinculadas. Si tiene un cruce abierto, lo muestra con ícono y texto, nunca solo con un punto de color.
- Fila de tarea: estado, título, asignado (avatar, más badge violeta si la tomó un agente) y dependencia ("depende de T1"). La tarea libre lleva borde punteado y la etiqueta "Libre".
- Chip de rama: ícono de git más el nombre en mono. Si la tarea todavía no tiene rama, muestra el nombre sugerido con un botón Copiar.
- Link a GitHub: todo lo que viene del repo (ítem, tarea, rama, PR, decisión, commit) abre GitHub en otra pestaña y lleva el ícono ↗. Su etiqueta accesible dice que abre GitHub. Sin ↗, el link se queda dentro de Repo Hub.
- Banner de alerta: borde izquierdo de color, ícono, explicación en una línea ("cruza porque ambas tocan src/payments") y acciones (Ver, Descartar).
- Estado vacío: un tablero sin ítems dice por dónde empezar (crear un ítem, conectar tu agente, invitar al equipo), con una sola acción primaria.

## Do's and Don'ts

- Sí: densidad tipo Linear, mucho espacio negativo entre grupos y jerarquía clara.
- Sí: textos de la interfaz en español.
- No: degradados, glassmorphism, ilustraciones decorativas ni sombras fuertes.
- Excepción única: Login y Aceptar invitación llevan detrás de la tarjeta central un fondo aurora (un resplandor difuminado). Es decorativo, no comunica estado y no aparece en ninguna otra pantalla.
- No: usar el violeta para algo que no sea un agente.
- No: más de una acción primaria por pantalla.
