# Cipher: implementación de Visuales

Acuerdo aprobado el 14 de octubre de 2026 (Colombia).

## Objetivo y responsabilidades

Integrar Visuales como fuente propia y automatizar guion con tiempos → selección → recursos → plantilla animada → montaje con audio → guardado.

- ChatGPT dirige: interpreta el guion, plantea escenas, prepara textos y dirige búsquedas mediante herramientas.
- Jev selecciona rápidamente entre candidatos de plantillas y recursos; puede indicar que ninguno sirve. No se presupone generación libre de textos.
- Cipher ejecuta: consulta índices, filtra candidatos, llama modelos/herramientas, descarga, valida, aplica reglas, controla estados y reintentos y monta/exporta.
- Canvas coloca y anima imágenes, textos y elementos usando las plantillas existentes.
- El director debe funcionar dentro del flujo técnico; no depender de copiar mensajes desde este chat.

## Material inicial

40 opciones animadas (12 anteriores y 28 variantes, no 40 diseños únicos), vinculadas en indice-plantillas.json e indice-jev.json. Paquete: cipher-indice-40-plantillas-v1.zip. Existencia de referencias comprobada en la preparación anterior; no equivale a una validación nueva de render.

309 recursos seleccionados hero-core/support. Las imágenes adicionales hasta el total histórico de 395 no forman parte de la selección acordada; no se deben recuperar ni activar por defecto.

## Reglas obligatorias

1. Fuente al 0 % prohibida, incluso para cubrir faltantes.
2. Stock se busca y valida primero.
3. Faltantes de Stock se reparten entre Original y Visuales habilitados según pertinencia del guion.
4. Cada fuente conserva su asignación inicial; sustituir Stock añade trabajo.
5. Si Original está al 0 %, no entra ningún clip original.
6. Si ninguna fuente habilitada puede completar el intervalo, queda pendiente; no activar otras fuentes.
7. Reparto por duración; conservar solicitado y obtenido.
8. Imágenes externas dentro de plantillas cuentan como Visuales, no Stock.
9. Video IA futuro seguirá estas restricciones; cuando IA y Visuales estén habilitados se repartirá su carga.
10. Visuales son escenas completas; Gráficos son superposiciones y no deben confundirse con el reparto de duración.

## Fases y criterios de salida

0. Confirmar la base y preservar cambios locales. Salida: revisión actual, respaldo verificable y mapa de puntos de integración.
1. Incorporar Visuales en configuración, porcentajes, contratos, planificador y estados del ejecutor. Salida: intervalos asignados respetando todas las reglas, con pruebas de fuentes al 0 %, faltantes y contabilidad temporal. No marcar como renderizado lo que aún no tiene motor.
2. Conectar índices de 40 plantillas y 309 recursos. Salida: IDs resueltos a archivos reales y candidatos consultables; ampliación mediante registros sin reprogramar selector. Entradas incompletas fuera de selección.
3. Conectar Canvas. Salida: una plantilla rellenada con texto e imágenes, renderizada, incorporada con audio, guardada y reabierta correctamente.
4. Conectar director ChatGPT y selector Jev. Salida: guion temporizado produce escenas usando catálogo local; validar IDs, campos, duración y reglas antes de ejecutar. Medir coste y latencia reales.
5. Resolver faltantes. Salida: búsqueda dirigida, descarga validada con procedencia y caché, selección de candidatos y preparación automática. Una búsqueda inicial y una reformulación como límite inicial; pendientes explícitos si no se resuelve.
6. Prueba integral real. Salida: exportación con audio conservado, mezcla de fuentes comprobada, medición por etapa, recuperación de errores y modificación de una escena sin rehacer todas.

## Experiencia y límites

Interfaz inicial: porcentaje de Visuales, progreso y resultado. Índice descriptivo prioritario; galería visual opcional posterior. Sin aprobación manual por escena. Conservar confirmaciones entre etapas generales ya acordadas. Registrar decisiones y permitir revisión opcional.

No usar el catálogo entero en cada petición: filtrar candidatos pertinentes, agrupar decisiones independientes y reutilizar resultados solo cuando coincidan entradas, código y configuración.

## Inicio de fase 0: verificado en esta sesión

PC conectado: DESKTOP-AC5AAK0.
Base: C:\graphify\_worktrees\cipher-v1-vibes-engine-20261012.
Rama: codex/remove-vibes-cipher-20261013. HEAD: c0fa142.
Cambios locales: src/main/build/runner.ts, src/shared/build-plan.ts y vite.config.ts; documentos sin seguimiento bajo docs/vibes y cuatro documentos vibes adicionales.
La revisión y el respaldo no significan que Visuales ya esté integrado ni probado.

## Cierre de preparación de fase 0

Respaldo: C:\graphify\_backups\cipher-visuales-fase0-20261014-232216. Diez archivos locales copiados y verificados mediante SHA-256.
Base aislada: C:\graphify\_worktrees\cipher-visuales-20261014.
Rama nueva: codex/visuales-20261014, desde c0fa142, con los diez archivos locales conservados y verificados.
Confirmado en código: SourceKind solo incluye original, stock e ia; BuildStatus declara Visuales pendiente; la interfaz exige tres pesos y mantiene IA deshabilitada. Puntos iniciales: src/shared/build-plan.ts, src/main/build/runner.ts, src/renderer/src/main.tsx, src/renderer/src/components/BuildStatus.tsx y persistencia en src/main/index.ts.
No se han modificado fuentes funcionales, ejecutado renders ni gastado créditos Jev en esta fase. Fase 1 pendiente.
