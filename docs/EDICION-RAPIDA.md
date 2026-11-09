# Edición rápida en CIPHER — plan por fases

Pedido de John (9-11-2026). Objetivo: subir vídeos rápido **sin pasar por CapCut**.
Estado: **plan sin implementar**. Nada de esto está en el código todavía.

Reglas de siempre: una fase a la vez, `npx tsc --noEmit` tras cada cambio, prueba real antes de dar
una fase por buena, y **ningún commit sin el sí de John**. Tocar `src/main` reinicia la app: preguntar
antes si hay un vídeo en marcha.

---

## Lo que ya existe (revisado en el código el 9-11)

| Pieza | Dónde | Qué hace hoy |
|---|---|---|
| Recortar bordes de un clip | `main.tsx` (asas `cursor-ew-resize`) | A mano, en la pista Vídeo |
| Partir con Ctrl+B | `partir-clip.ts` + `export-entrada.ts` | La 2.ª mitad empieza donde se cortó (commit `4d3ee886`) |
| Clips añadidos a mano | `validateLocalMixExport` (`mix-project.ts:381`) | **Ya se aceptan** al exportar si el fichero existe y no es más corto que su hueco |
| Sonido de los clips | Export, `-map 0:v -map 1:a` (`index.ts:3684`) | El vídeo final lleva **solo la pista de voz**: los clips ya van mudos |
| Subtítulos | `subtitulos-export.ts`, pasada final | Se pintan sobre el vídeo entero, **sin saber qué clip va debajo** |
| Trozos del montaje | `repartirEnTrozos` (`mix-project.ts:36`) | Todas las fuentes en trozos de ~2,8 s (máx. 3,5 s) |
| Stock | `preparar-stock.ts` | **Un** plano verificado por escena, recortado a la escena |

---

## Fase 1 — Subtítulos solo sobre original, stock y clips propios

**Qué:** los subtítulos **no salen encima de visuales ni de Motion**, que ya traen su texto y se ven
cargados.
**Ajuste del 9-11:** Motion **mapa** sí lleva subtítulos (es fondo con lugares); Motion **objetos**
no. Se reconoce por `resourceId` (`motion:mapa@...`), con el nombre del clip de respaldo. Salen en original, stock, IA y en cualquier clip que John meta a mano.

**Cómo:**
- Al exportar, el exportador ya sabe el fotograma de inicio y fin de cada clip, y su `category`.
  Las transiciones no cambian la duración total (`index.ts:3578`), así que la cuenta es exacta.
- Se arma la lista de tramos sin subtítulos (`category` = `visuals` o `motion`) y se pasa a
  `grabarSubtitulos`, que no pinta dentro de ellos.
- **Se decide con el timeline tal como esté al exportar.** Si John borra un visual y pone un clip suyo,
  ese hueco lleva subtítulos solo.
- En la vista previa, `CapaSubtitulos` mira el clip bajo el cabezal y se esconde igual.
- Casilla en el panel: «Solo sobre original y stock», **marcada por defecto**. Desmarcada = como hoy.
- Altura automática: hoy baja al 90 % si hay mucho visual o Motion, para no pisar sus rótulos. Con la
  casilla marcada, ese motivo desaparece y vuelve al 78 %.
- Un clip sin `category` (importado a mano) **sí** lleva subtítulos.

**Ficheros:** `subtitulos-export.ts`, `subtitulos-auto.ts`, export en `index.ts`, `CapaSubtitulos`,
`PanelSubtitulos.tsx`, `main.tsx`.

**Control (sí/no):**
- [x] tsc limpio (renderer 0 errores; en `tsconfig.main.json` quedan los 12 de antes, ninguno mío).
- [x] Un vídeo de prueba con tramos original / visuales / Motion / stock / manual: en cada tramo,
      ¿hay texto donde debe y no donde no debe? `tests/subtitulos-tramos.cjs` (8/8), pasada real
      mirando píxeles blancos: marcada 16567 / **0** / **0** / 16564 / 16565; desmarcada, texto en los 5.
- [x] Con los subtítulos apagados, la pasada no corre (`subtitulos?.activo`): el MP4 sale igual que antes.
- [x] La casilla sobrevive al reabrir el proyecto (`tests/persistencia.js`, 33/33 con `soloSobreVideo: false`).
- [ ] John exporta un vídeo real con visuales/Motion desde la app y lo da por bueno.

**Hecho el 9-11-2026, sin commit.** Ficheros: `src/shared/subtitulos-tramos.ts` (nuevo),
`subtitulos-estilo.ts` (`soloSobreVideo`, `subtitulosSoloSobreVideo`), `subtitulos-auto.ts` (3.er
parámetro), `subtitulos-export.ts` (`ocultarEn`), `index.ts` (export), `PanelSubtitulos.tsx` (capa y
casilla), `main.tsx` (tres líneas), `tests/subtitulos-tramos.cjs` (nuevo), `tests/persistencia.js`.

---

## Fase 2 — Cambiar cualquier clip con encaje automático

**Qué:** John arrastra un clip (de su PC o del apartado **Descargas**) **sobre cualquier clip** de la
pista Vídeo, casi siempre el del inicio. El nuevo **sustituye** al de debajo y **se ajusta solo** al
tiempo exacto de ese hueco. No hay que recortar a mano. Va sin sonido: la voz sigue igual.

**Cómo:**
- Soltar sobre un clip: el nuevo ocupa **su mismo inicio y su misma duración**, y empieza desde el
  principio de su fichero (`segmentStartOffset` 0).
- **Más largo que el hueco:** se usa solo el trozo que cabe.
- **Más corto que el hueco:** ver la pregunta 1. Hoy el export lo rechaza (`mix-project.ts:387`).
- El clip queda en la línea de tiempo con su miniatura y nombre, como uno más: se puede volver a
  cambiar, partir con Ctrl+B o quitar.
- Es un paso de **Deshacer** (Ctrl+Z lo devuelve).
- Entra como clip manual (sin `localMixPlanId`), que el export ya acepta.
- Subtítulos: por la fase 1, este clip los lleva.

**Lo que hay que mirar al hacerla:**
- Arrastrar desde **Descargas** dentro de la app y desde el Explorador de Windows son dos caminos
  distintos (`dataTransfer` interno o fichero). Hay que cubrir los dos.
- El encuadre del original (`encuadre-corte.ts`) no se aplica a un clip manual: se recorta por el
  centro, como hoy al exportar.

**Decidido (9-11):** si es hasta un 20 % más corto se ralentiza (`origDurationSeconds`, que el
reproductor ya usaba y el export ahora respeta con `setpts`); si es más corto, se avisa y no se pone.

**Control:**
- [x] Lógica del encaje: `tests/encajar-clip.cjs` 7/7. Las 11 de `tests/export-montaje.cjs` siguen pasando.
- [x] Vídeo de prueba (`C:\graphify\Cipher_Prueba_Edicion_30s.mp4`, proyecto `aaa`): dos descargas
      soltadas encima del intro y de un visual; ocupan 0,00-2,40 y 20,03-22,73 s exactos y nada se movió.
- [ ] En la app: soltar desde Descargas, desde Windows y desde Clips importados; Ctrl+Z lo devuelve.

**Hecho el 9-11-2026, sin commit.** `src/renderer/src/encajar-clip.ts` (nuevo), `export-entrada.ts`
(`filtroDeVelocidad`), `index.ts` (normalización), `mix-project.ts` (validación con ralentí), `main.tsx`
(soltar encima, arrastrar desde Descargas y Clips importados, velocidad en el preview).

---

## Fase 3 — Stock más rápido (1,5 a 2,4 s por plano)

**Qué:** los planos de stock duran **menos que los demás**, entre 1,5 y 2,4 s, para sostener la
atención. Hoy duran como cualquier trozo: ~2,8 s, hasta 3,5 s.

**Lo delicado:** partir un plano de stock en dos trozos del **mismo** clip no se nota: es la misma
toma seguida. Para que se sienta rápido, **cada trozo tiene que ser una toma distinta**. Dos formas:

| | A. Otros momentos del mismo vídeo | B. Varias tomas verificadas por escena |
|---|---|---|
| Material | Del fichero de stock completo en caché (`_raw.mp4`), saltando unos segundos entre trozos | 2-3 vídeos de stock distintos por escena |
| Coste | Gratis | Más búsquedas, descargas y verificaciones (DeepSeek ~0,004 USD cada 8 fotos) |
| Riesgo | La verificación miró **un** momento; otro momento puede no encajar | Ninguno nuevo: cada toma se verifica |
| Variedad | Mismo tema, otro encuadre | Más variada |

**Implicaciones revisadas:**
- **No toca la lista NO TOCAR:** las escenas (frases, sub-segmentación >4 s) siguen igual. Solo
  cambia cómo se trocea **dentro** de una escena de stock, en `repartirEnTrozos`.
- La sincronía no cambia: los trozos suman los mismos fotogramas que la escena.
- Más cortes = más pares donde caben transiciones. Las transiciones piden trozos de ≥30 fotogramas;
  1,5 s son 45, así que caben.
- El export tarda un poco más (más clips). Se mide antes y después.
- Visuales y Motion no cambian.

**Control:**
- [ ] En un montaje real, todos los trozos de stock miden entre 45 y 72 fotogramas, salvo escenas
      más cortas que 1,5 s, que se quedan enteras.
- [ ] Cada trozo es una toma distinta (hoja de fotogramas).
- [ ] Mismo total de fotogramas que el plan; el export pasa.

---

## Fase 4 — Pista de audio para música

**Qué:** una pista nueva **solo de audio**, debajo de la voz, para música. Se arrastra o se importa,
con su volumen.

**Cómo:**
- Pista «Audio a2» en la línea de tiempo.
- Al exportar, hoy se mete solo la voz (`-map 1:a`). Pasa a mezclarse voz + música con `amix`, la
  música más baja. **La voz no se mueve ni un fotograma.**
- Si no hay música, el export sale exactamente como hoy.

**Decidido (9-11):** una música por proyecto, empieza con el vídeo, se repite si es más corta, fundido
de 1,5 s al final, 15 % por defecto y «baja cuando hablas» marcado (sidechaincompress). En el preview
suena a su volumen; el apartarse se aplica al exportar.

**Control:**
- [x] `tests/musica.cjs` 3/3 con audio real: la voz -21,1 dB antes y después; la música se repite hasta
      el final; con «baja cuando hablas» se aparta 10 dB mientras hay voz; la imagen sale copiada (mismo md5).
- [x] Sin música: el paso no se llama (`if (musica && musica.ruta)`).
- [x] Se guarda y se vuelve a cargar (`tests/persistencia.js`, 34/34).
- [ ] En la app: arrastrar un mp3 a la pista, oírla en el preview y exportar.

**Hecho el 9-11-2026, sin commit.** `src/shared/musica.ts` y `src/main/musica-export.ts` (nuevos),
export en `index.ts`, tipo en `preload/types.d.ts`, pista «Música a2» y su reproductor en `main.tsx`.

---

## Más adelante, con plan propio

- **Efectos de sonido automáticos** para darle vida al vídeo: necesitan la fase 4 y una biblioteca de
  sonidos con licencia libre, y decidir dónde van (cortes, transiciones, cifras).
- **Formato con intervenciones** (gancho del original → pausa con sticker y tu voz → original por
  tramos → tu final), para podcasts.
- **Buscador de mejores momentos** de un vídeo largo (subtítulos de YouTube que CIPHER ya sabe bajar
  en `estilos.ts`, más DeepSeek con una tabla de criterios) y **cortos** al estilo Opus Clip.

---

## Preguntas para John

1. **Clip más corto que el hueco** (fase 2): ¿se **ralentiza** un poco para llenarlo, se **congela el
   último fotograma**, se **repite** desde el principio, o CIPHER **avisa** y no lo deja poner?
2. **Stock** (fase 3): ¿opción **A** (gratis, otros momentos del mismo vídeo) o **B** (más variada,
   cuesta algo más)? Se puede empezar por A y medir.
3. **Música** (fase 4): ¿volumen por defecto (por ejemplo 15 %) y que baje sola cuando hablas, o
   fijo?

---

## Fase 2b — Vídeos ENCIMA en pistas propias, como CapCut (9-11-2026, sin commit)

John, con captura de CapCut: soltar un vídeo debe crear una pista arriba y quedar encima, sin tapar
ni borrar lo de abajo, ubicándose solo. Sustituye al «soltar encima reemplaza» de la fase 2.

- `src/shared/capas.ts`: estado `capas` aparte de `timelineVideoClips` (no toca validación ni transiciones).
  Fila «Encima» donde soltar, pistas v2, v3…; se pega al corte más cercano (imán 0,35 s); mover y
  recortar arrastrando; ✕ para quitar. Soltar sobre un clip de abajo = capa con el hueco exacto.
- Ctrl+Z las deshace (John autorizó tocar Undo/Redo): `MilestoneState.capas`.
- Export: `src/main/capas-export.ts`, **por tramos** (montaje / capa / montaje), no con `overlay`:
  con overlay y dos descargas VP9 1080x1920 FFmpeg acumulaba casi 1 GB y se paraba.
- Pruebas: `tests/capas.cjs` 11/11 (export real: azul/rojo/verde/rojo/azul, audio idéntico);
  persistencia 35/35; vídeo de prueba: 2 capas, 900 fotogramas exactos tras la pasada de capas.

## Fallo VIEJO encontrado de paso: la pasada de subtítulos pierde fotogramas

Medido el 9-11 con el vídeo tal como lo deja el export de siempre (sin capas ni música): 900
fotogramas entran, 896 salen tras superponer cualquier cosa con `overlay` (también una capa vacía de
lavfi). Se pierden en uniones entre clips, donde algunas marcas de tiempo están desplazadas <1 ms.
Los que quedan conservan su tiempo: la imagen NO se desfasa de la voz, pero hay un salto de 1-3
fotogramas en esos cortes. Probado sin éxito: `-fps_mode passthrough` (896), `fps=30` (894),
`setpts=round`, `-fflags +genpts` (897), `-r 30` de entrada (894); `setpts=N/30/TB` corta el vídeo.
Pendiente de investigar y de decisión de John.
