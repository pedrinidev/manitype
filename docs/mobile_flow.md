# Flujo móvil

ManiType no incluye (todavía) una aplicación nativa: el requisito es una plataforma web. Este documento describe cómo funciona la web en móviles y tabletas, y la arquitectura prevista para una futura app nativa.

## Web en móviles y tabletas (implementado)

| Aspecto | Solución |
|---|---|
| Diseño | Rejillas fluidas; punto de corte a 760 px (navegación en menú desplegable, una columna) y 960 px (resultados y juegos en una columna). |
| Teclado virtual | La entrada usa un `<textarea>` oculto con `font-size: 16px` (evita el zoom de iOS) y eventos `input`/`composition`, compatibles con teclados virtuales, autocorrección e IME. Al tocar el área de escritura se enfoca el campo y aparece el teclado. |
| Teclado en pantalla | Se oculta por debajo de 760 px (el teclado virtual del sistema ocupa ese espacio). |
| Tamaño del texto | `min(tamaño elegido, 7vw)` para que siempre quepan tres líneas. |
| Juegos | Los lienzos se adaptan al contenedor (`ResizeObserver`, `devicePixelRatio`). |
| Carreras | Mismo protocolo WebSocket, también para invitados (cookie `mt_guest` + apodo). La pista reduce coches y carriles en pantallas estrechas. |
| Accesibilidad táctil | Objetivos de toque ≥ 38 px; navegación por pestañas y radios accesibles. |

Flujo típico en móvil:
1. Inicio → menú (☰) → *Speed Test*.
2. Tocar el área de escritura → aparece el teclado del sistema → el cronómetro empieza con la primera letra.
3. Resultados en una columna → *Nueva prueba* o *Repetir*.

## App nativa futura (MVVM, no implementada)

Siguiendo `CLAUDE.md §10`, una app Android/iOS consumiría la misma API REST/WebSocket:

```
UI (Views: Compose / SwiftUI)  ──observa──▶  ViewModel (estado inmutable, sin lógica en vistas)
                                                │ casos de uso
                                                ▼
                                   Domain (motor de escritura = port de @manitype/core,
                                           métricas idénticas para pasar la validación por replay)
                                                │ interfaces
                                                ▼
                                   Data (Repository: ApiClient REST + WebSocket,
                                         caché local para modo invitado)
```

Consideraciones:
- La autenticación por cookie funciona en apps con almacenamiento de cookies; alternativa: añadir un flujo de tokens de corta duración (no implementado).
- Las métricas deben calcularse con el mismo algoritmo (`docs/metrics.md`); el servidor siempre recalcula por replay, así que una implementación divergente solo afectaría a la vista previa.
