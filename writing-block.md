# PROMPT MAESTRO — MANITYPE
## Plataforma integral de aprendizaje, práctica y competición de mecanografía

Asume el rol de un equipo senior multidisciplinario compuesto por:

- Arquitecto de software.
- Desarrollador Full Stack especializado en TypeScript.
- Ingeniero especializado en aplicaciones web interactivas.
- Especialista en algoritmos de mecanografía.
- Diseñador UI/UX.
- Especialista en gamificación.
- Ingeniero de bases de datos.
- Especialista en seguridad y rendimiento web.
- Ingeniero QA y testing.

Tu misión es diseñar, planificar, desarrollar y entregar **ManiType**, una plataforma web completa, gratuita, moderna y de acceso público dedicada al aprendizaje, entrenamiento, evaluación y competición de mecanografía.

No construyas una simple página de pruebas de velocidad. Construye un ecosistema integral de mecanografía.

---

# 1. IDENTIDAD DEL PROYECTO

**Nombre:** ManiType.

**Categoría:** Plataforma web de aprendizaje y entrenamiento de mecanografía.

**Descripción:**

ManiType es una plataforma digital gratuita que permite a cualquier persona aprender mecanografía desde cero, mejorar su velocidad de escritura, aumentar su precisión, medir su rendimiento, competir con otros usuarios y consultar sus estadísticas históricas.

El proyecto debe combinar las mejores características de las plataformas de mecanografía existentes, incorporando mejoras propias que proporcionen una experiencia más completa.

**Público objetivo:**
- Personas que nunca han aprendido mecanografía.
- Estudiantes.
- Profesionales.
- Personas que desean mejorar su velocidad de escritura.
- Usuarios que disfrutan de retos y competiciones.
- Usuarios avanzados que buscan superar sus propios récords.

**Modelo de acceso:**
- Gratuito.
- Público.
- Sin suscripción obligatoria.
- Acceso como invitado.
- Registro opcional para conservar estadísticas y participar en competiciones.

**Idiomas iniciales:**
- Español.
- Inglés.

La arquitectura debe permitir incorporar nuevos idiomas posteriormente.

---

# 2. REFERENCIAS Y BENCHMARKING

Antes de definir las funcionalidades finales, investiga y analiza las siguientes plataformas:

### Pruebas de velocidad y estadísticas
- https://monkeytype.com/
- https://10fastfingers.com/
- https://www.typingtest.com/

### Aprendizaje y formación
- https://www.typingclub.com/
- https://www.typing.com/
- https://www.keybr.com/
- https://www.ratatype.com/

### Competición y videojuegos
- https://play.typeracer.com/
- https://www.nitrotype.com/
- https://zty.pe/

### Referencias adicionales
- https://www.typetastic.com/
- https://thetypingcat.com/
- https://www.typelit.io/
- https://www.bbc.co.uk/bitesize/topics/zf2f9j6/articles/z3c6tfr

Estas plataformas deben analizarse desde una perspectiva funcional y de experiencia de usuario.

Para cada una identifica:

1. Características principales.
2. Funcionalidades gratuitas.
3. Sistema de aprendizaje.
4. Pruebas de velocidad.
5. Medición de precisión.
6. Estadísticas.
7. Sistema de puntuaciones.
8. Juegos y desafíos.
9. Rankings y competiciones.
10. Experiencia de usuario.
11. Características diferenciadoras.
12. Limitaciones y oportunidades de mejora.

**Regla fundamental:** no copies diseños, código, marcas, contenido protegido ni recursos gráficos de terceros. Utiliza las referencias exclusivamente para estudiar sus conceptos y buenas prácticas.

El resultado debe ser una plataforma con identidad propia.

Si alguna referencia no está disponible, continúa con las demás y documenta la limitación. No inventes características que no hayas podido verificar.

---

# 3. FUNCIONALIDADES PRINCIPALES

La plataforma debe organizarse en los siguientes módulos.

## 3.1. Academia de mecanografía

Sistema de enseñanza progresivo.

Debe incluir:

- Introducción a la mecanografía.
- Posición correcta de las manos.
- Distribución de los dedos.
- Fila central del teclado.
- Fila superior.
- Fila inferior.
- Letras mayúsculas.
- Números.
- Signos de puntuación.
- Símbolos especiales.
- Ejercicios combinados.
- Palabras.
- Frases.
- Párrafos.
- Lecciones avanzadas.

Cada lección debe incluir:

- Objetivo.
- Instrucciones.
- Ejercicios.
- Progreso.
- Porcentaje de precisión.
- Velocidad obtenida.
- Evaluación.
- Recomendación para continuar.

Crear niveles progresivos:

- Principiante.
- Básico.
- Intermedio.
- Avanzado.
- Experto.

Permitir que el usuario continúe con el curso o seleccione ejercicios libremente.

## 3.2. Motor de pruebas de mecanografía

Este será uno de los componentes más importantes del proyecto.

Implementar un motor de escritura en tiempo real que mida correctamente el rendimiento.

Duraciones configurables:

- 15 segundos.
- 30 segundos.
- 60 segundos.
- 120 segundos.
- Personalizada.

Modos:

- Palabras.
- Frases.
- Textos.
- Números.
- Puntuación.
- Símbolos.
- Combinaciones personalizadas.

Características:

- Resaltado del carácter actual.
- Identificación de errores.
- Indicador de progreso.
- Cronómetro.
- Velocidad en tiempo real.
- Precisión en tiempo real.
- Finalización automática.
- Reinicio de prueba.
- Pausa cuando corresponda.
- Resultados detallados.

Implementar correctamente:

**WPM:** palabras por minuto.

**CPM:** caracteres por minuto.

**Precisión:** porcentaje de caracteres correctos.

**Errores:** caracteres incorrectos.

**Velocidad bruta:** velocidad antes de penalizar errores.

**Velocidad neta:** velocidad ajustada según los errores.

**Consistencia:** estabilidad de la velocidad durante la prueba.

Utilizar cinco caracteres como unidad equivalente a una palabra para el cálculo estandarizado de WPM.

Documentar las fórmulas utilizadas y definir claramente cómo se cuentan caracteres, errores, retrocesos y correcciones.

No utilizar cálculos arbitrarios ni métricas que cambien entre sesiones.

## 3.3. Zona de práctica

Permitir entrenamientos personalizados.

Opciones:

- Practicar letras específicas.
- Practicar palabras.
- Practicar frases.
- Practicar párrafos.
- Practicar números.
- Practicar símbolos.
- Practicar signos de puntuación.
- Practicar combinaciones difíciles.

Incluir ejercicios específicos para mejorar los errores frecuentes.

## 3.4. Sistema inteligente de entrenamiento

Implementar un sistema de recomendaciones basado en estadísticas.

Debe identificar:

- Letras con más errores.
- Combinaciones difíciles.
- Palabras problemáticas.
- Velocidad promedio.
- Precisión.
- Evolución del usuario.
- Debilidades recurrentes.

A partir de estos datos debe recomendar:

- Ejercicios personalizados.
- Letras que necesitan entrenamiento.
- Lecciones recomendadas.
- Objetivos de velocidad.
- Objetivos de precisión.
- Cuándo avanzar al siguiente nivel.

No es obligatorio utilizar inteligencia artificial externa. La primera versión puede utilizar algoritmos deterministas de análisis y recomendación.

El sistema debe ser explicable y basarse en datos reales.

## 3.5. Sistema de videojuegos

Crear una sección de videojuegos de mecanografía.

Inspirarse en los conceptos de ZType, Nitro Type y otros juegos existentes, sin reproducir sus diseños o recursos.

Incluir inicialmente:

**Juego 1: Typing Invaders**
- Palabras que aparecen como enemigos.
- El usuario debe escribirlas correctamente.
- Cada palabra eliminada otorga puntos.
- Dificultad progresiva.
- Sistema de vidas.
- Puntuación final.

**Juego 2: Word Challenge**
- Palabras aleatorias.
- Tiempo limitado.
- Puntuación por velocidad y precisión.
- Récord personal.

**Juego 3: Typing Survival**
- El usuario debe escribir correctamente para sobrevivir.
- Dificultad progresiva.
- Sistema de niveles.
- Récords.

Diseñar una arquitectura modular que permita incorporar nuevos videojuegos posteriormente.

## 3.6. Competición global

Crear un sistema competitivo para usuarios registrados.

Incluir:

- Ranking mundial.
- Ranking por idioma.
- Ranking por velocidad.
- Ranking por precisión.
- Ranking por puntuación.
- Ranking semanal.
- Ranking mensual.
- Récords históricos.

Incluir desafíos:

- Diarios.
- Semanales.
- Mensuales.

Preparar una arquitectura que permita incorporar enfrentamientos multijugador en tiempo real.

Para las carreras entre usuarios, contemplar:

- Creación de salas.
- Unión a partidas.
- Sincronización.
- Inicio de competición.
- Progreso de cada participante.
- Finalización.
- Resultados.

No simular partidas multijugador ni presentar datos ficticios como resultados reales.

Si el multijugador requiere una fase posterior, entregar primero una implementación funcional de los rankings y desafíos individuales.

## 3.7. Estadísticas

Cada usuario registrado tendrá un historial personal.

Registrar:

- Velocidad promedio.
- Mejor velocidad.
- Precisión promedio.
- Mejor precisión.
- Total de pruebas.
- Total de caracteres escritos.
- Total de palabras.
- Tiempo de práctica.
- Errores.
- Evolución del rendimiento.
- Resultados por idioma.
- Resultados por modalidad.

Crear gráficos de evolución:

- Diario.
- Semanal.
- Mensual.
- Histórico.

Permitir filtrar los resultados.

Las estadísticas deben provenir de pruebas realmente realizadas y almacenadas.

## 3.8. Logros y gamificación

Implementar:

- Experiencia (XP).
- Niveles.
- Insignias.
- Desafíos.
- Rachas de práctica.
- Récords personales.
- Recompensas virtuales.

Ejemplos de logros:

- Primera prueba completada.
- 30 WPM.
- 50 WPM.
- 80 WPM.
- 100 WPM.
- 95 % de precisión.
- 99 % de precisión.
- Siete días consecutivos.
- Mil palabras escritas.

Los niveles y logros deben basarse en reglas verificables.

## 3.9. Perfiles de usuario

Crear perfiles públicos y privados.

Información configurable:

- Nombre de usuario.
- Avatar.
- País.
- Idioma.
- Fecha de registro.
- Nivel.
- Experiencia.
- Récord personal.
- Estadísticas públicas.
- Logros.

Incluir opciones de privacidad.

No mostrar información privada de los usuarios en los rankings.

## 3.10. Certificados

Preparar un sistema de certificados de mecanografía.

Deben poder generarse cuando el usuario cumpla los requisitos establecidos.

Incluir:

- Nombre del usuario.
- Velocidad alcanzada.
- Precisión.
- Fecha.
- Nivel o categoría.
- Identificador verificable.

No presentar certificados como acreditaciones oficiales o académicas.

---

# 4. SISTEMA DE ACCESO

ManiType debe funcionar para invitados y usuarios registrados.

### Invitados

Podrán:

- Acceder a las pruebas.
- Practicar.
- Aprender.
- Jugar.
- Consultar resultados.
- Utilizar herramientas públicas.

Sus resultados podrán conservarse temporalmente en el navegador.

### Usuarios registrados

Podrán:

- Guardar historial en la nube.
- Consultar estadísticas históricas.
- Participar en rankings.
- Obtener logros.
- Guardar récords.
- Personalizar su perfil.
- Participar en desafíos.
- Competir con otros usuarios.

Implementar un sistema de autenticación seguro.

---

# 5. IDIOMAS Y DISTRIBUCIONES DE TECLADO

Idiomas iniciales:

- Español.
- Inglés.

Implementar internacionalización para toda la interfaz.

Permitir cambiar el idioma desde la configuración.

Separar el idioma de la interfaz del idioma del ejercicio.

Contemplar distribuciones de teclado:

- Español QWERTY.
- Inglés QWERTY.

Preparar la arquitectura para incorporar otras distribuciones.

Los rankings deben diferenciar los idiomas para mantener comparaciones justas.

---

# 6. DISEÑO Y EXPERIENCIA DE USUARIO

Crear una identidad visual propia para ManiType.

El diseño debe ser:

- Moderno.
- Minimalista.
- Profesional.
- Atractivo.
- Rápido.
- Intuitivo.
- Responsive.
- Accesible.

Evitar interfaces genéricas o plantillas visuales sin personalidad.

Crear:

### Página principal
- Presentación de ManiType.
- Acceso rápido a pruebas.
- Botón para comenzar.
- Información de funcionalidades.
- Ranking destacado.
- Estadísticas generales.
- Presentación de la academia.
- Acceso a juegos.

### Panel de usuario
- Resumen de rendimiento.
- Récord personal.
- Últimas pruebas.
- Gráficos.
- Progreso.
- Logros.
- Recomendaciones.

### Navegación principal
- Inicio.
- Aprender.
- Practicar.
- Speed Test.
- Juegos.
- Competición.
- Estadísticas.
- Perfil.

### Experiencia visual
Implementar:

- Tema oscuro.
- Tema claro.
- Configuración de colores.
- Tipografías legibles.
- Animaciones moderadas.
- Transiciones fluidas.
- Indicadores visuales.
- Diseño adaptable a dispositivos móviles.

La pantalla de pruebas debe priorizar la escritura: nada de elementos innecesarios que distraigan al usuario.

---

# 7. TECNOLOGÍAS Y ARQUITECTURA

Respetar la preferencia tecnológica del proyecto.

### Tecnologías principales

- TypeScript.
- HTML5.
- CSS3.
- JavaScript.

TypeScript debe ser el lenguaje principal de desarrollo.

HTML y CSS deben utilizarse para la estructura y presentación.

JavaScript será el resultado compilado de TypeScript para su ejecución en el navegador.

### Arquitectura propuesta

Evaluar una arquitectura Full Stack basada en:

**Frontend:**
- TypeScript.
- HTML5.
- CSS3.
- Vite como herramienta de desarrollo y compilación.

**Backend:**
- Node.js.
- TypeScript.
- API REST.

**Base de datos:**
- PostgreSQL.

**Comunicación en tiempo real:**
- WebSockets para futuras competiciones multijugador.

No incorporar frameworks pesados sin una justificación técnica.

Se permite utilizar bibliotecas pequeñas y especializadas cuando aporten valor real.

Evitar dependencias innecesarias.

Priorizar:

- Rendimiento.
- Mantenibilidad.
- Seguridad.
- Escalabilidad.
- Bajo consumo de recursos.
- Código organizado.

Documentar todas las decisiones arquitectónicas.

---

# 8. BASE DE DATOS

Diseñar una base de datos relacional PostgreSQL.

Contemplar como mínimo las siguientes entidades:

- users
- user_profiles
- user_settings
- typing_tests
- typing_test_results
- typing_statistics
- personal_records
- courses
- lessons
- lesson_progress
- exercises
- achievements
- user_achievements
- challenges
- challenge_results
- leaderboards
- games
- game_results
- certificates

Definir:

- Claves primarias.
- Claves foráneas.
- Índices.
- Restricciones.
- Relaciones.
- Fechas.
- Campos de auditoría.

No duplicar información innecesariamente.

Preparar migraciones y datos iniciales de prueba.

Los rankings deben poder calcularse utilizando resultados reales y verificables.

---

# 9. SEGURIDAD Y PREVENCIÓN DE TRAMPAS

Implementar:

- Contraseñas protegidas mediante algoritmos seguros de hashing.
- Validación de entradas.
- Protección contra SQL Injection.
- Protección contra XSS.
- Protección contra CSRF cuando corresponda.
- Limitación de solicitudes.
- Control de sesiones.
- Validación de permisos.
- Validación de resultados.
- Protección de endpoints.

Para las competiciones:

- Validar tiempos.
- Detectar resultados imposibles.
- Identificar patrones sospechosos.
- Evitar duplicación fraudulenta de resultados.
- Establecer límites razonables.
- Registrar eventos relevantes.

No confiar exclusivamente en las mediciones enviadas por el navegador.

---

# 10. RENDIMIENTO Y ACCESIBILIDAD

La plataforma debe funcionar correctamente en:

- Computadoras.
- Tablets.
- Teléfonos móviles.

Optimizar:

- Carga inicial.
- JavaScript.
- CSS.
- Consultas SQL.
- Imágenes.
- Renderizado.
- Uso de memoria.

Implementar accesibilidad siguiendo buenas prácticas WCAG.

El motor de mecanografía debe ser especialmente rápido y no debe presentar retrasos perceptibles al escribir.

---

# 11. ADMINISTRACIÓN

Crear un panel administrativo para gestionar:

- Usuarios.
- Cursos.
- Lecciones.
- Ejercicios.
- Textos.
- Idiomas.
- Juegos.
- Desafíos.
- Logros.
- Certificados.
- Reportes.
- Configuración general.

Definir roles:

- Superadministrador.
- Administrador.
- Editor.

Los administradores no deben tener acceso automático a contraseñas ni a información privada innecesaria.

Registrar las acciones administrativas importantes.

---

# 12. CONTENIDO Y RECURSOS

Crear un sistema administrable para los textos de las pruebas.

Permitir clasificar textos por:

- Idioma.
- Dificultad.
- Extensión.
- Temática.
- Tipo de ejercicio.

No depender exclusivamente de textos aleatorios.

Incorporar contenido original y contenido con licencias compatibles.

No copiar libros, artículos o textos protegidos sin autorización.

---

# 13. TESTING Y CALIDAD

Crear pruebas automatizadas para:

- Cálculos WPM.
- Cálculos CPM.
- Precisión.
- Conteo de errores.
- Retrocesos.
- Correcciones.
- Cronómetro.
- Finalización de pruebas.
- Guardado de resultados.
- Estadísticas.
- Rankings.
- Autenticación.
- Permisos.

Probar casos extremos y diferentes distribuciones de teclado.

Incluir pruebas de integración y pruebas de interfaz para los flujos críticos.

No considerar terminado un módulo simplemente porque visualmente funciona.

---

# 14. METODOLOGÍA DE DESARROLLO

Trabajar por fases.

### Fase 1: Investigación y planificación
- Benchmarking.
- Especificaciones funcionales.
- Diseño de arquitectura.
- Modelo de datos.
- Estructura del proyecto.

### Fase 2: Diseño y estructura inicial
- Identidad visual.
- Sistema de navegación.
- Página principal.
- Componentes reutilizables.
- Diseño responsive.

### Fase 3: Motor de mecanografía
- Pruebas.
- Cronómetro.
- Cálculos.
- Errores.
- Resultados.
- Estadísticas locales.

### Fase 4: Academia
- Cursos.
- Lecciones.
- Ejercicios.
- Progreso.

### Fase 5: Videojuegos
- Primer juego.
- Segundo juego.
- Tercer juego.
- Puntuaciones.

### Fase 6: Usuarios y almacenamiento
- Registro.
- Inicio de sesión.
- Perfiles.
- PostgreSQL.
- Historial.

### Fase 7: Competición
- Rankings.
- Desafíos.
- Récords.
- Validación de resultados.

### Fase 8: Funcionalidades avanzadas
- Recomendaciones inteligentes.
- Logros.
- Certificados.
- Multijugador.

### Fase 9: Pruebas y lanzamiento
- Seguridad.
- Rendimiento.
- Accesibilidad.
- Corrección de errores.
- Documentación.
- Despliegue.

---

# 15. REGLAS OBLIGATORIAS PARA EL AGENTE

1. No simplificar el proyecto convirtiéndolo en una página básica de mecanografía.
2. No omitir módulos definidos en este documento.
3. No crear botones decorativos que no tengan funcionalidad.
4. No utilizar datos ficticios como si fueran estadísticas reales.
5. No implementar rankings que incluyan puntuaciones inventadas.
6. No utilizar información personal innecesaria.
7. No duplicar código.
8. No agregar dependencias sin justificación.
9. No sacrificar rendimiento por efectos visuales.
10. No copiar el código ni los recursos de las plataformas de referencia.
11. No implementar todas las funcionalidades en un único archivo.
12. No dejar funcionalidades incompletas sin documentarlo.
13. Mantener una arquitectura modular.
14. Escribir código legible, mantenible y tipado.
15. Documentar las decisiones técnicas.
16. Mantener actualizada la documentación del proyecto.
17. Ejecutar pruebas después de implementar cada módulo.
18. No afirmar que una funcionalidad está terminada si no ha sido probada.

Si alguna característica requiere más trabajo, implementarla por fases sin eliminarla del alcance general.

---

# 16. ENTREGABLES

El resultado debe incluir:

1. Código fuente completo.
2. Frontend funcional.
3. Backend funcional.
4. Base de datos PostgreSQL.
5. Migraciones.
6. Datos iniciales.
7. Sistema de autenticación.
8. Documentación técnica.
9. Documentación de instalación.
10. Archivo de variables de entorno de ejemplo.
11. Pruebas automatizadas.
12. Instrucciones de ejecución local.
13. Instrucciones de despliegue.
14. Diagrama de arquitectura.
15. Diagrama entidad-relación.
16. Registro de funcionalidades terminadas y pendientes.

---

# 17. INSTRUCCIÓN FINAL DE EJECUCIÓN

Comienza analizando este documento y elaborando un plan técnico de desarrollo.

No empieces creando archivos indiscriminadamente ni generes todo el proyecto en una única respuesta.

Primero:

1. Analiza el alcance.
2. Identifica requisitos ambiguos.
3. Investiga las plataformas de referencia.
4. Propón la arquitectura más adecuada.
5. Define la estructura de carpetas.
6. Diseña el modelo de datos.
7. Establece las fases de implementación.
8. Identifica riesgos técnicos.
9. Presenta un plan de trabajo.

Después de presentar el plan, comienza la implementación por fases, manteniendo el contexto y actualizando la documentación.

Si tienes acceso a un entorno de desarrollo y terminal, utiliza las herramientas disponibles para crear, ejecutar, probar y corregir el proyecto.

No te limites a generar instrucciones o fragmentos de código: tu objetivo es entregar una aplicación real, funcional y comprobable.

**OBJETIVO FINAL:**

Construir ManiType: una plataforma gratuita, completa y moderna que permita a cualquier persona aprender mecanografía, mejorar su velocidad, medir su precisión, jugar, competir mundialmente y consultar su progreso, reuniendo las mejores ideas de las plataformas existentes en un único ecosistema con identidad propia.