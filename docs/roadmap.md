# Registro de funcionalidades

Estado a 2026-11-02. "Probado" significa cubierto por pruebas automáticas (ver `testing.md`).

## Terminado y probado

| Módulo (`writing-block.md`) | Estado |
|---|---|
| 3.1 Academia | ✅ 2 cursos (ES/EN QWERTY), 30 lecciones cada uno en 5 niveles: introducción, postura, dedos, fila central/superior/inferior, mayúsculas, números, puntuación, tildes (ES) / comillas (EN), símbolos, combinados, palabras, frases, párrafos, velocidad y precisión expertas. Objetivo, instrucciones, ejercicios, progreso, precisión, velocidad, evaluación por estrellas y recomendación. Libre elección de lecciones. |
| 3.2 Motor de pruebas | ✅ 15/30/60/120 s y duración personalizada; por palabras (10/25/50/100); modos palabras, frases, textos, números, puntuación, símbolos y personalizado. Carácter actual, errores, progreso, cronómetro, WPM y precisión en vivo, fin automático, reinicio (Tab), pausa en práctica/academia, resultados detallados (WPM neto/bruto, CPM, precisión, errores, correcciones, sin corregir, consistencia, puntuación, gráfico por segundo). Fórmulas en `metrics.md`. |
| 3.3 Práctica | ✅ Letras concretas, palabras, frases, párrafos, números, símbolos, puntuación, combinaciones difíciles, puntos débiles y texto/lista propia. |
| 3.4 Entrenamiento inteligente | ✅ Determinista y explicable: teclas con más errores y más lentas, bigramas, palabras problemáticas, media, precisión, tendencia, objetivos, cuándo subir de nivel, ejercicios personalizados con un clic. |
| 3.5 Videojuegos | ✅ Typing Rally (carrera de coches contra rivales; nivel 1–10 y distancia a elección del jugador; sustituye a Typing Invaders), Cometas de Palabras (sustituye a Word Challenge; antes Globos de Palabras, adaptado para personas con globofobia) y Heladería de Palabras (sustituye a Typing Survival; diseño sin desencadenantes habituales de fobias); arquitectura modular con carga diferida y opciones previas por juego; récords y rankings por juego. |
| 3.6 Competición | ✅ Rankings por idioma de velocidad, precisión, puntuación y nivel; semanal, mensual e histórico; récords históricos; desafíos diarios, semanales y mensuales; **carreras multijugador en tiempo real** (salas públicas/privadas, cuenta atrás sincronizada, progreso en vivo, validación, resultados) con pista ilustrada de coches y semáforo. **Abierta a invitados** (ADR‑010): carreras con apodo validadas por el servidor y desafíos con el mismo texto; sin rankings ni XP para invitados. |
| 3.7 Estadísticas | ✅ Media, mejor velocidad y precisión, pruebas, caracteres, palabras, tiempo, errores, evolución diaria/semanal/mensual/histórica, por idioma y modalidad, filtros, mapa de calor por tecla, últimas pruebas. |
| 3.8 Gamificación | ✅ XP, niveles, 28 logros con reglas verificables, rachas, récords personales, temas desbloqueables como recompensa. |
| 3.9 Perfiles | ✅ Público/privado, avatar generado, país, idioma, fecha de registro, nivel, XP, récords, estadísticas (ocultables) y logros. |
| 3.10 Certificados | ✅ Requisitos por categoría, código verificable, página pública de verificación, versión imprimible, aviso de que no es acreditación oficial. |
| 4 Acceso | ✅ Invitados (todo excepto nube, rankings y XP; también compiten en carreras y desafíos; datos en el navegador) y registrados. |
| 5 Idiomas y teclados | ✅ Interfaz ES/EN tipada, idioma del ejercicio separado, distribuciones ES/EN QWERTY, rankings separados por idioma. |
| 6 Diseño | ✅ Identidad propia, 9 temas (2 base + 7 desbloqueables), color de acento, tamaño de texto, cursor, responsive, modo foco al escribir, animaciones moderadas con `prefers-reduced-motion`. |
| 7 Tecnología | ✅ TypeScript + HTML + CSS, Vite, Node.js + Fastify, PostgreSQL, WebSocket. |
| 8 Base de datos | ✅ Todas las entidades pedidas + sesiones, textos, idiomas, carreras, auditoría, eventos de seguridad y ajustes. Migraciones y seed. |
| 9 Seguridad | ✅ Ver `security.md`. |
| 11 Administración | ✅ Roles superadmin/admin/editor; usuarios, cursos, lecciones, ejercicios, textos, idiomas, juegos, desafíos, logros, certificados, reportes (resultados marcados y eventos de seguridad), auditoría y configuración general. |
| 12 Contenido | ✅ Textos originales clasificados por idioma, dificultad, extensión, temática y tipo; administrables; soporte de textos con licencia (obliga a indicar licencia y atribución). |
| 13 Pruebas | ✅ 162 pruebas automáticas (unitarias, integración, E2E y auditoría de accesibilidad con axe). Revisión de QA con 30 hallazgos corregidos (`qa.md`). |
| 16 Entregables | ✅ Código, frontend, backend, PostgreSQL, migraciones, seed, autenticación, documentación técnica y de instalación, `.env.example`, pruebas, instrucciones locales y de despliegue (Docker), diagramas de arquitectura y ER, este registro. |

## Pendiente o limitado (documentado, sin eliminar del alcance)

| Funcionalidad | Situación | Siguiente paso |
|---|---|---|
| Recuperación de contraseña por email | No implementada: requiere un proveedor de correo (SMTP) que no forma parte del entorno. La interfaz ya no la promete y avisa al elegir la contraseña. | Añadir servicio de email y tokens de un solo uso con caducidad. |
| Importar el historial de invitado al registrarse | No implementado a propósito: esos resultados no tienen sesión emitida por el servidor y no son verificables. | Opcional: importarlos como "no verificados", fuera de rankings y logros. |
| Validación de juegos por replay | Solo plausibilidad (puntos por carácter, WPM, volumen). Los juegos no alimentan los rankings de pruebas. | Motor de juego determinista con semilla y registro de pulsaciones verificado en el servidor. |
| XP de resultados aprobados tras revisión | Al aprobar un resultado marcado entra en rankings, pero no se otorga XP retroactiva. | Recalcular XP y logros al aprobar. |
| Escalado horizontal de carreras | Salas en memoria (una instancia). | Redis pub/sub o afinidad de sesión (`deployment.md`). |
| Exportación de datos personales | No implementada (sí el borrado de cuenta). | Endpoint `GET /me/export` en JSON. |
| Benchmarking completo | 6 de 14 referencias no se pudieron consultar en vivo (`benchmarking.md`). | Revisarlas manualmente. |
| Más distribuciones (AZERTY, QWERTZ, Dvorak…) | Arquitectura preparada; solo ES/EN QWERTY declaradas. | Declarar filas en `core/layouts`. |
| Auditoría de rendimiento (Lighthouse) | No ejecutada. La accesibilidad WCAG 2.1 AA ya se audita con axe en la suite E2E (`e2e/a11y.spec.ts`). | Añadir Lighthouse CI si se despliega públicamente. |
| App móvil nativa | Fuera del alcance actual; flujo y arquitectura MVVM en `mobile_flow.md`. | — |
