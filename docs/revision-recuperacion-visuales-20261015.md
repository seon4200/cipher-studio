# Revisión de implementación y propuesta de recuperación

Fecha: 15 de octubre de 2026, 23:01 aproximadamente, America/Bogota.
Motivo: el usuario rechaza el cambio de estética del apartado de porcentajes y solicita evaluar recuperación de un punto seguro.

## Conclusión

La entrega no cumple el objetivo original de cerrar selección local y montaje real de 15 segundos. Hay componentes útiles probados, pero falta una integración central. El cambio de interfaz fue innecesariamente invasivo. Recomiendo recuperación selectiva de la interfaz anterior y conservar el trabajo técnico aparte; no un reset general ni declarar completadas las fases.

Esta revisión no aplica un retroceso de código, no cambia ramas, no reinicia la aplicación ni modifica proyectos o credenciales. Primero deja un respaldo comprobado y una decisión revisable.

## Qué se comprobó ahora

- Checkout: C:\graphify\_worktrees\cipher-visuales-20261014.
- Rama: checkpoint/cipher-visuales-start-20261015.
- HEAD: 816ee68a4e8688bad38bcb53d631ccdaf36c136a.
- La instancia PID 19588 ejecuta .tmp-visuals-audit\app, NO app-typesafe. El aviso de la captura pertenece al build anterior al adaptador TypeSafe. Haber compilado app-typesafe no actualizó la instancia abierta.
- En todo src, visualsSelections solo aparece como lectura en mix-project.ts: no existe un productor que guarde esa selección y sus renders para el montaje.
- El orquestador termina explícitamente en RENDER_INTEGRATION_PENDING.
- Las listas enviadas a Jev para las cinco escenas tenían 8/8/2/4/8 imágenes y CERO plantillas. Por tanto, la prueba no acreditó selección de plantillas.
- La prueba real de Jev respondió correctamente: un recurso elegido (escena 2, confianza 0.56) y cuatro “ninguno adecuado”. Eso no demuestra que la imagen elegida sea visualmente correcta ni que la biblioteca no pueda cubrir las otras escenas.
- El proyecto de prueba continúa con 450 cuadros pendientes. No existe video final nuevo.

## Qué se hizo mal o quedó incompleto

1. Se añadió LocalMixPanel con checkbox, campos numéricos, un segundo guion y otro botón. Esto ocultó los deslizadores y el montaje anterior al activar el modo nuevo. El encargo pedía adaptar la mezcla existente; no justificaba ese cambio de experiencia.
2. El guion opcional genera tiempos fijos de tres segundos por línea. Es útil como dato de prueba, pero no sustituye el guion temporizado y el audio del recorrido normal. No debía imponerse como interfaz de producción.
3. Las decisiones reales y los candidatos quedaron en registros de auditoría, sin un enlace completo a configuración de plantillas, render y timeline.
4. El filtro de coincidencias textuales es demasiado limitado para acreditar una selección editorial completa. No ofreció plantillas en el ensayo real. No corresponde culpar solo a Jev o pedir más recursos sin corregir ese recorrido.
5. Se dejó abierta una compilación desactualizada. Eso mostró un bloqueo de conexión que ya estaba resuelto.
6. Las pruebas de contratos y compilación se comunicaron sin dar suficiente peso a que no había montaje completo, audio verificado ni video revisado.
7. El primer ingreso seguro comprobó el cifrado, pero no todo el recorrido de terminal. Ese fallo sí se reprodujo y corrigió después mediante un canal local de Windows protegido.

## Estado real por fase

| Fase | Evidencia disponible | Falta | Estado |
|---|---|---|---|
| 1 | 309 PNG verificados por hash; 40 referencias; renders históricos de tres contratos | Validación individual necesaria de presets elegidos y revisión de su resultado | Parcial |
| 2 | Solicitudes reales a ChatGPT; catálogo local; cinco solicitudes reales a Jev; validación de ID/hash/confianza | Selección adecuada de plantillas y ranuras; persistencia integrada por escena; usar el resultado dentro del recorrido normal | Pendiente |
| 3 | Planificador por cuadros; exclusión 0 %; redistribución y persistencia ensayadas; UI de prueba guarda/reabre | Integración completa con recursos renderizados; audio; montaje/exportación desde UI; revisión de continuidad, encuadre y duración | En progreso, no cerrada |
| 4 | Ningún proveedor nuevo de imágenes | Fuera del alcance actual | No iniciada |

Las 24 pruebas previas son principalmente pruebas de contratos y cálculo. No equivalen a 24 pruebas audiovisuales. La comprobación de reapertura conservó un plan incompleto, no un montaje terminado. El ensayo no contiene audio y no demuestra conservación de audio.

## Qué conservar y qué retirar/retrabajar

| Componente | Recomendación |
|---|---|
| Conexión ChatGPT existente | Conservar. No volver a conectar ni pedir API key. |
| TypeSafe Jev y clave cifrada | Conservar; llamadas reales comprobadas. No copiar la credencial al respaldo. |
| JevClient y validación de respuestas | Conservar; ampliar solo según las necesidades de selección y composición. |
| Motor de cuotas y sus pruebas | Conservar como componente probado; falta validar su integración audiovisual. |
| Catálogo local | Conservar inventario y verificaciones; revisar compatibilidad, selección de plantillas y ranuras. |
| LocalMixPanel y guion paralelo | Retirar de la pantalla principal al recuperar la interfaz; conservar su código en respaldo como experimento. |
| Nueva ruta de montaje | Mantener separada hasta completar el puente selección/render; no presentarla como función terminada. |
| Informes, solicitudes y proyecto de ensayo | Conservar como evidencia; no mezclarlos con proyectos del usuario. |

## Punto de referencia y respaldo

Referencia de interfaz anterior a estos cambios: commit 816ee68. Es el HEAD que ya estaba al empezar esta intervención. No se afirma que ese commit tenga todas las fases funcionando; todavía tenía limitaciones de Visuales. Es una referencia de recuperación de interfaz, no una certificación integral.

Existe además 8c9c033 (checkpoint inicial de Visuales), pero retroceder hasta allí descartaría más trabajo anterior. No recomiendo hacerlo sin una comparación y necesidad concretas.

Respaldo nuevo:
C:\graphify\_cipher-recovery\before-review-2026-10-16T04-01-01-797Z

Contenido: 28 archivos de código, scripts, pruebas e informes modificados/nuevos; parche de cambios rastreados; manifest.json con rama, HEAD y SHA-256 de cada archivo. Se verificó la copia de cada archivo por hash.
Se excluyeron credenciales, .env, proyectos del usuario, biblioteca de medios y compilaciones regenerables. No se hizo commit, stash, checkout ni reset.

## Opciones para decidir

A. Recuperación selectiva — recomendada:
- Restablecer la composición visual anterior de porcentajes y el recorrido principal.
- Preservar los campos nuevos de proyectos sin reinterpretarlos como IA ni borrarlos al guardar.
- Mantener backend, pruebas, credenciales e informes.
- Integrar Original/Stock/Visuales después sobre los controles existentes, conservando estética. Cambiar etiquetas sin conectar el comportamiento no sería suficiente.
- Compilar una única versión identificable y verificarla desde la aplicación.

B. Continuar con el panel añadido:
- Evita retirarlo, pero mantiene el cambio de experiencia rechazado y no resuelve por sí mismo el enlace de montaje.
- No recomendada.

C. Retroceso completo al HEAD de inicio:
- Requiere conservar/restaurar por separado todos los avances y preservar los cambios locales preexistentes.
- Más pérdida de trabajo y no garantiza video terminado.
- No recomendada como primera medida.

## Plan de iteración corregido

1. Recuperar la interfaz según opción A y comprobar apertura, guardado y reapertura sin alterar proyectos.
2. Completar un segmento real: ChatGPT → candidatos válidos de plantilla y sus imágenes → Jev → validación → configuración → render → timeline. Registrar “ninguno” sin forzar selección.
3. Conectar las cuotas al mismo recorrido y probar el caso obligatorio 100 s / 30 Stock / 70 Visuales / 0 Original con medios reales compatibles.
4. Ejecutar el proyecto aislado de 15 segundos desde la UI con Visuales 100 %. Si falta cobertura, mostrar la causa exacta sin sustituir fuentes.
5. Exportar, revisar el video, corregir defectos y reabrir el proyecto. Añadir prueba con audio existente.
6. Cerrar las fases únicamente con esas evidencias.

En esta revisión se pausa la ampliación funcional para elegir entre recuperación selectiva y retroceso completo. No falta una clave ni una autorización de cuenta; lo que falta es trabajo de integración y validación dentro del proyecto.
