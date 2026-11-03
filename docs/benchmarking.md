# Benchmarking de plataformas de referencia

Fecha de consulta: 2026-11-02. Método: lectura de la página pública de cada sitio.

**Regla aplicada:** solo se anotan características que aparecían en el contenido consultado. Cuando un sitio no devolvió contenido legible (aplicaciones de una sola página que requieren JavaScript, bloqueos de descarga), se marca como **no verificado** y no se le atribuyen características concretas. No se ha copiado diseño, código, texto ni recurso gráfico alguno.

## Resultados por plataforma

### Pruebas de velocidad y estadísticas

| Plataforma | Estado | Lo verificado |
|---|---|---|
| monkeytype.com | **No verificado** (la página devolvió una pantalla de error de carga de CSS) | — |
| 10fastfingers.com | Verificado | Prueba gratuita de 60 s con las 200 palabras más frecuentes de cada idioma (más de 40 idiomas); multijugador de hasta 20 jugadores; competiciones de 24 h públicas y privadas; modo de texto propio; modo personalizado (duración y palabras); puntos y niveles por tiempo dedicado. La página no explica el cálculo de WPM ni medidas antitrampas. |
| typingtest.com | Verificado | Duraciones 30 s, 1, 2, 3, 5 y 10 min; tipos de texto (fácil, medio, difícil, benchmark, tricky spelling, escritura a ciegas, historias, temáticos, profesionales: legal, médico, negocios, código; personalizado); temas (cultura pop, deporte, naturaleza, tecnología, viajes); FAQ: 1 palabra = 5 caracteres; precisión = correctos / total escritos. |

### Aprendizaje y formación

| Plataforma | Estado | Lo verificado |
|---|---|---|
| typingclub.com | Verificado | Lecciones secuenciales con 5 estrellas por lección; niveles, insignias y estrellas; guía de postura de manos con el dedo correcto por tecla; voz en off; reproducción de la escritura; planes QWERTY/Dvorak/una mano; cursos en español, francés, alemán; gratuito sin cuenta obligatoria (perfil opcional). |
| typing.com | Verificado | Lecciones adaptativas para todos los niveles; juegos; prueba de velocidad; logros; portal docente gratuito; referencia a certificados (sin detalle). |
| keybr.com | **No verificado** (la página de ayuda solo devolvió el título) | — |
| ratatype.com | Verificado | Cursos de lecciones y ejercicios obligatorios en orden; hasta 3 recompensas por ejercicio (completar, sin errores, buena velocidad); varias distribuciones (QWERTY, AZERTY, Dvorak, español…); certificado de curso con nombre, fecha, número y enlace de verificación; dos juegos; uso docente gratuito. |

### Competición y videojuegos

| Plataforma | Estado | Lo verificado |
|---|---|---|
| play.typeracer.com | **No verificado** (solo título: carreras de mecanografía contra amigos) | Concepto general: carreras. |
| nitrotype.com | **No verificado** (solo título: juego competitivo, "corre contra tus amigos") | Concepto general: carreras. |
| zty.pe | **No verificado** (solo título: "Type to Shoot") | Concepto general: disparar escribiendo. |

### Referencias adicionales

| Plataforma | Estado | Lo verificado |
|---|---|---|
| typetastic.com | Verificado | Orientado a K‑12; actividades por niveles escolares; teclado visual; feedback inmediato; repaso inteligente; pruebas cronometradas; "gratis y sin anuncios" (700+ actividades). |
| thetypingcat.com | Verificado | Curso de 3 niveles con evaluación final y manos animadas; prueba de 1 minuto (WPM y precisión); 8 juegos (velocidad, precisión, ritmo, memoria); QWERTY, Dvorak, Colemak, Workman; recomienda 10–15 min diarios. |
| typelit.io | Verificado | Practicar escribiendo libros de dominio público (Project Gutenberg), 9 idiomas, WPM en tiempo real, más de 200 rangos desbloqueables. |
| bbc.co.uk/bitesize (Dance Mat Typing) | **No verificado** (la herramienta no puede descargar este dominio) | — |

## Matriz de características (sobre lo verificado)

| Característica | Patrón observado | Aplicación en ManiType |
|---|---|---|
| Aprendizaje progresivo | Lecciones en orden con recompensas por lección (estrellas, 3 recompensas) | Cursos por idioma/teclado, 5 niveles, 1–3 estrellas por precisión y velocidad, recomendación al terminar. Se permite elegir lecciones libremente. |
| Postura y dedos | Guía de manos por tecla | Teclado en pantalla con color por dedo y la siguiente tecla resaltada, lecciones teóricas interactivas. |
| Pruebas | Duraciones fijas y personalizadas; textos por dificultad/temática | 15/30/60/120 s y personalizada; palabras, frases, textos, números, puntuación, símbolos y combinaciones. |
| Fórmula de WPM | 5 caracteres = 1 palabra | Igual, más métricas bruta/neta, CPM, consistencia y errores corregidos/no corregidos (`metrics.md`). |
| Competición | Multijugador en vivo, competiciones con plazo | Rankings por idioma/periodo, desafíos diarios/semanales/mensuales con texto común, carreras en tiempo real por WebSocket. |
| Certificados | Nombre, fecha, número y enlace de verificación | Certificado con código verificable y página pública, con aviso explícito de que no es una acreditación oficial. |
| Gamificación | Niveles, insignias, rangos | XP, niveles, insignias con reglas verificables, rachas, temas desbloqueables. |
| Literatura | Libros de dominio público | Textos originales del proyecto clasificados por tema, dificultad y extensión, administrables. |

## Limitaciones detectadas y oportunidades

1. **Métricas opacas:** de los sitios verificados, solo typingtest.com publica en su página que 1 palabra = 5 caracteres; ninguno explica la consistencia. → ManiType publica todas sus fórmulas en la interfaz y en `metrics.md`.
2. **Separación aprendizaje / competición:** los sitios verificados se especializan en una de las dos cosas. → ManiType integra academia, práctica, pruebas, juegos y competición con un perfil y estadísticas comunes.
3. **Recomendaciones:** typetastic menciona "repaso inteligente" sin detalle. → ManiType ofrece recomendaciones **explicables** (cada recomendación muestra el dato que la motiva).
4. **Idioma:** ManiType separa el idioma de la interfaz del idioma del ejercicio, y los rankings se dividen por idioma.

## Limitación del estudio

Seis de las catorce referencias no pudieron consultarse en vivo. Las decisiones de diseño de ManiType no dependen de detalles no verificados de esas plataformas; solo se toma de ellas el concepto general que indica su propio título (carreras, disparar escribiendo).
