# PLAN PARA CODEX: que cada escena lleve su imagen precisa (3 cambios)

Fecha: 2026-10-19. Autor del diagnóstico: Claude (sesión del 18–19 oct). Ejecuta: Codex.

> **La regla de John, que manda sobre todo lo demás:** cada clip lleva imágenes y **cada imagen debe
> concordar muy bien con lo que se está diciendo** (100 % de la importancia). **Mejor ninguna imagen que
> una equivocada.** Ningún cambio de este plan puede relajar la verificación visual (umbral 8/10, decide
> Cipher, no el modelo). Lo que se busca es **que no se pierdan las imágenes buenas** y **que haya dónde
> ponerlas**, no que se acepte relleno.

---

## 0. PUNTO DE GUARDADO (volver aquí si algo sale mal)

```
repo       https://github.com/seon4200/cipher-studio.git   (privado)
worktree   C:\graphify\_worktrees\cipher-visuales-20261014
rama       checkpoint/cipher-visuales-start-20261015
código     commit 2223dd29   tag punto-seguro/2026-10-19-imagenes-verificadas
este plan  tag punto-seguro/2026-10-19-antes-de-cobertura   (= el código de arriba + este documento y
           scripts/hojas-de-contacto.py; el código de src/ es idéntico a 2223dd29)
volver     git switch --detach punto-seguro/2026-10-19-antes-de-cobertura
```

**Cómo trabajar (recomendado):** `git switch -c feature/cobertura-imagenes punto-seguro/2026-10-19-antes-de-cobertura`,
un commit por paso (§3, §4, §5) y un tag `punto-seguro/…` al cerrar cada uno. No tocar la rama
`checkpoint/…` hasta que John apruebe.

La biblioteca instalada de plantillas (fuera del repo, en `%APPDATA%\cipher-studio\visuals-library`)
tiene hoy `templates-2026-10-14.1` y `templates-2026-10-18.1` (activa: 60 plantillas). Nada de este plan
las pisa: el paso 2 crea una versión **nueva** y `--revertir` devuelve el puntero (ver §4.6).

---

## 1. QUÉ PASÓ (primera pasada real del pipeline de imágenes verificadas)

Proyecto **Zahara** (`%APPDATA%\cipher-studio\projects\zahara-1792384712535`, 27 escenas, solo visuales).
El acta de la pasada: `%APPDATA%\cipher-studio\visuals-library\test-projects\direccion-1792384871821-f991f46d\visuals-attempt.json`
y, por escena, `visualsSelections[].verificacionImagenes` del `project-state.json`.

**Lo que funcionó** (no hay que tocarlo): el verificador con ChatGPT real (95 pasos, 0 errores fatales), la
prueba rojo/azul, el director con `imageSearch` (27/27), 18 imágenes colocadas con nota 8–9 y **ninguna
equivocada**.

**Lo que falló: la cobertura.** Solo **12 de 27 escenas** llevan alguna imagen. 41 huecos: 18 llenos, 23 vacíos.

| causa medida | huecos/escenas | qué la arregla |
|---|---|---|
| **A.** Imagen buena (nota 9–10, casi todas Wikimedia) **descartada al bajarla en grande**: 8 huecos. `descargar()` no manda `User-Agent`, no reintenta, no tiene plazo, y el error se traga (`catch {}`); además «lado menor < 600» (Bodélé mide 720×480) y «no se pudo bajar» comparten el resultado `descarga-fallida`. Descargadas a mano funcionan → fallo intermitente (hipótesis: límite de peticiones de Wikimedia; **sin confirmar**, porque el error no se guarda). | 8 huecos | **Paso 1** |
| **B.** Plantillas de diagrama **sin ningún hueco de imagen** (R39, R46, R42, R18, R27…): 8 escenas ni siquiera buscaron imagen (0, 2, 5, 7, 8, 13, 19, 24). Escena 0, la apertura, salió con barras de colores. | 8 escenas | **Paso 2** |
| **C.** La plantilla se elige **antes** de saber qué imágenes hay, y la búsqueda va escena por escena y hueco por hueco: ~21 de los 26,4 min son búsqueda y verificación (~30 s por hueco). | tiempo | **Paso 3** |
| **D.** No hay imagen precisa en internet (suelo de la selva, «debate sobre la cantidad de polvo», Guayana Francesa…). 15 huecos. | — | **No es un fallo: ahí no se pone nada.** |

Plantillas usadas en Zahara: R39 ×4, R31/R46/P04 ×3, P07/R42/R19/R25/R27 ×2, otras ×1.

---

## 2. REGLAS DE TRABAJO (leer antes de tocar nada)

1. **No bajar el umbral 8/10 ni aceptar imágenes sin verificar.** Sin verificación no se usa stock ni se coloca imagen.
2. **Cipher en desarrollo se reinicia sola** cuando se guarda un fichero del proceso principal
   (`vite-plugin-electron` recompila `dist-electron/main`). No editar mientras John tenga una pasada corriendo.
3. `CLAUDE.md` de la raíz del repo: mostrar plan antes de implementar, `npx tsc --noEmit` tras cada cambio, no hacer
   commit final sin aprobación de John. La lista «NO TOCAR» de ese fichero (audio, timeline, stock de Pexels,
   undo/redo…) sigue vigente: nada de este plan la toca.
4. Los tests **no pueden usar la red**. Lección ya pagada: un test llamó a la red real en vez del `d.buscar`
   inyectado y devolvió una imagen del Hubble. Todo lo externo entra por `Dependencias` (resolver-imagenes.ts).
5. Las credenciales de ChatGPT solo viven **dentro** de Cipher (almacén seguro de Electron): la verificación real
   solo se puede probar lanzando una pasada desde la app (§6). Fuera de la app, solo tests herméticos.
6. `plantillas/**` se versiona **byte a byte** (`.gitattributes: plantillas/** -text`): `engineSHA256` es el hash del
   fichero tal cual. Si Git normaliza finales de línea de `scene.js`, el hash deja de coincidir.
7. Dos suites de render histórico son **inestables por entorno** (`test:v15-color-system-v1`,
   `test:background-black-foundation-v1`): si fallan, ejecutarlas en solitario varias veces antes de culpar a un cambio.
   `tests/visuals-orchestrator.test.mjs` ya fallaba antes de este trabajo: no se arregla aquí.
8. Las plantillas deben seguir siendo **reutilizables para cualquier tema**: todo texto e imagen se puede cambiar; ningún
   `role` nombra un objeto concreto (Cipher añade el tema a la consulta de búsqueda).

---

## 3. PASO 1 — Que las imágenes buenas no se pierdan al bajarlas (cambio pequeño)

**Objetivo:** recuperar los 8 huecos de la causa A sin aceptar nada que el modelo no haya aprobado.

### Tocar

| archivo | cambio |
|---|---|
| `src/main/visuals/buscar-externo.ts` → `descargar()` (l. 159) | aceptar opciones `{ headers, timeoutMs }`; por defecto mandar el `User-Agent` de Cipher (el `UA` de `fuentes-imagen.ts`; exportarlo, no duplicarlo), plazo de 25 s y **hasta 2 reintentos** ante 429/503/error de red (espera `Retry-After` o 900 ms · 2ⁿ). Nombre del `.part` con sufijo aleatorio (hoy `sha1(proveedor+id)`: dos descargas de la misma imagen en paralelo —paso 3— se pisarían). `cubrirHuecosFuera` (l. 225) la sigue llamando igual: los valores por defecto no cambian su comportamiento. |
| `src/main/visuals/imagenes-escena.ts` → `dependenciasProduccion().descargar` (l. 149) | tras agotar `c.url` y `c.alternativas`, **caer a la miniatura que el modelo ya vio** (`c.miniatura`, 960 px en Wikimedia) bajada con la misma función. Devolver `resolucionReducida: true` para que quede en la procedencia. |
| `src/main/visuals/resolver-imagenes.ts` (l. 170-187) | separar los resultados de peldaño: `'descarga-fallida'` (no se pudo bajar) vs **`'demasiado-pequena'`** (bajó, pero no llega al mínimo). Guardar en el intento `errorDescarga` (mensaje del último fallo) y `resolucionReducida`. Hoy el `catch {}` lo oculta y por eso no se puede diagnosticar. |
| `src/main/visuals/fuentes-imagen.ts` | **limitador por host** (`upload.wikimedia.org`, `commons.wikimedia.org`, `api.openverse.org`): máx. 2 peticiones simultáneas y ≥ 250 ms entre salidas, usado por la búsqueda, `bajarDataUrl` y `descargar`. Es lo que evita que el paso 3 (paralelo) **empeore** el 429. |
| `src/shared/image-verification.ts` | solo si hace falta ampliar el tipo del intento (`resultado`, `errorDescarga`, `resolucionReducida`). |
| `docs/imagenes-precisas.md` | actualizar §4 («no probado») con lo medido en Zahara y §5 con lo hecho. |

### Decisión de John pendiente (implementar con esta propuesta, como constante fácil de cambiar)
`minLado` hoy es 600 px. Propuesta: **600 como mínimo normal; 480 si la nota es ≥ 9** (`MIN_LADO_EXACTA`).
Razón: Bodélé (720×480, nota 9–10) es justo lo que dice la frase y se descartó por tamaño; una imagen exacta y
algo blanda vale más que ninguna. Si John prefiere mantener 600, basta una constante.

### Tests (en `tests/imagenes-precisas.cjs` y `tests/imagenes-escena.cjs`, sin red)
- La descarga falla dos veces con 429 y la tercera responde → imagen elegida.
- La descarga falla siempre → cae a la miniatura → elegida con `resolucionReducida: true`.
- Imagen 720×480 con nota 9 → aceptada; con nota 8 → rechazada como `demasiado-pequena` (no `descarga-fallida`).
- El error de descarga queda en `intentos[].errorDescarga`.
- Dos descargas simultáneas de la misma imagen no se pisan (`.part` distinto).
- El limitador no deja pasar más de 2 simultáneas por host (reloj falso).

### No tocar en este paso
El verificador (`SiwcRuntime.verifyImages`), `UMBRAL_ENCAJE`, `seleccionarParaVerificar`, el orden de fuentes, el
director, las plantillas.

### Cierre
`npx tsc --noEmit` limpio y `node --test tests/imagenes-precisas.cjs tests/imagenes-escena.cjs tests/stock-verificado.cjs tests/director-imagenes.cjs`
en verde. Commit + tag `punto-seguro/2026-10-19-descargas-robustas`.

---

## 4. PASO 2 — Hueco de imagen OPCIONAL en los 15 diagramas de la tanda 001

**Objetivo:** que ninguna escena quede hueca por culpa de la plantilla. Un diagrama puede llevar **una** imagen de
contexto; si no hay imagen que concuerde, el diagrama se ve **exactamente igual que hoy**.

Plantillas sin hueco (las 15 de este paso): **R29, R30, R33, R34, R35, R36, R39, R40, R42, R43, R44, R45, R46, R47, R48**.
Ya tienen hueco obligatorio y no cambian: R31, R32, R37, R38, R41.
Fuera de alcance (segunda etapa si John quiere): las 6 antiguas sin huecos (R02, R18, R22, R25, R26, R27).

### 4.1 Decisiones de diseño (ya tomadas; no reabrir sin hablar con John)

- **Mismos ids, versión `1.1.0`** de cada plantilla (no ids nuevos): un diagrama con imagen opcional es la misma
  estructura, y ids nuevos con la misma descripción chocarían con `DESCRIPCION_REPETIDA` y confundirían a Jev.
- **Una clave nueva, igual en las 15: `images.contexto`**, `kind: "photo"`, **`required: false`**, `fitModes: ["cover","contain"]`,
  `role` genérico sin nombrar objetos (p. ej. «imagen de contexto: lo que nombra la frase»).
- **Vacío = no se dibuja nada.** Distinto del hueco obligatorio (que pinta un marco neutro). El motor ya trata
  `_vacio.png` y archivos ilegibles como «sin imagen» (`scene.js` ~l. 467).
- **No se mueve nada del diagrama**: la imagen va en la franja libre inferior (en las hojas de contacto de Zahara los
  diagramas ocupan aprox. y 560–1350 de 1920 y el título está arriba; queda unos 450 px libres abajo, de ~y 1380 a 1840).
  Tarjeta ~800×440 centrada, con la misma estética que `slotCard` (marco blanco, sombra, ligera inclinación),
  **entrada animada tarde** (cuando el diagrama ya está formado, ~65 % de la escena normalizada), sin tapar título,
  rótulos ni píldoras. **Comprobar plantilla por plantilla** con una hoja de contacto (15 × {vacía, llena}):
  algunas tienen elementos abajo (R30, R42, R44, R45) y habrá que ajustar la posición de esa plantilla.
- **Consecuencia que se puede probar:** con el hueco vacío, cada fotograma debe ser **idéntico bit a bit** al de la
  versión 1.0.0 instalada para la misma configuración. Eso se convierte en test (4.4).

### 4.2 Tocar

| archivo | cambio |
|---|---|
| `plantillas/tanda-001/packages/r29-r48/scene.js` | nueva función `slotOpcional(u, d, key, …)` (no dibuja nada si `IMG[key]` es `null`; si hay imagen, tarjeta + animación). Llamarla al final del dibujo de cada una de las 15 escenas, con su posición. **No tocar** el dibujo existente ni las 5 plantillas con hueco obligatorio. Respetar la normalización de tiempo (`renderAt(t)`) para que entre y termine entera a 1,33 s igual que a 6 s. |
| `scripts/construir-tanda-001.cjs` | añadir `contexto` a la lista de huecos de esas 15 (`required: false`), `images.contexto` en cada preset (con `assets/muestra.jpg` de ejemplo, como los otros 5; **`fijarEnHueco` solo escribe donde la clave ya existe en el preset**), subir `version` a `1.1.0`, una línea en `constraints` («Puede llevar una imagen de contexto opcional; sin imagen no cambia nada»). **No cambiar `description` ni `tags`**: es lo único que ve Jev y su elección actual funciona. Regenerar: recalcula `engineSHA256`. |
| `plantillas/tanda-001/**` (presets, `metadata/indice-plantillas.json`, `LEEME.md`) | salida del builder + actualizar el LEEME (tabla: ◻ también en los 15, marcados «opcional»). |
| `src/main/visuals/validar-tanda.ts` | aceptar ids ya instalados **solo** si la tanda se declara como actualización (4.3) y la versión sube; nueva comprobación: un hueco `required:false` debe tener `images.<clave>` en el preset; el caso «huecos vacíos» ya existe y debe pasar. |
| `src/main/visuals/instalar-tanda.ts` | **modo actualización** (4.3). |
| `scripts/instalar-tanda-cli.ts`, `scripts/validar-tanda-cli.ts`, `scripts/empaquetar-validador.cjs` | bandera `--actualiza` en ambos CLI; **`scripts/instalar-tanda-plantillas.cjs` y `scripts/validar-tanda-plantillas.cjs` son bundles GENERADOS (cabecera «No editar»): se regeneran con `node scripts/empaquetar-validador.cjs`, no a mano.** |
| `src/main/visuals/orchestrator.ts` (solo lo mínimo de este paso) | ver 4.5. |
| `docs/requisitos-plantillas-nuevas.md` §6 (fila `required`), `docs/brief-codex-plantillas.md` | documentar `required:false` y «vacío = no se dibuja». |

### 4.3 El instalador es solo-añadir: hace falta un modo «actualizar»

Hoy `instalarTanda` **se niega** a reinstalar ids existentes (`ID_YA_INSTALADO` en `validar-tanda.ts` l. 99) y a pisar
ficheros (`CONFLICTO`, `instalar-tanda.ts` l. 199). Modo nuevo `actualizar: true` (`--actualiza`):

1. Validar con el catálogo **sin** los ids que se reemplazan; exigir `version` mayor que la instalada y que el paquete
   (`implementation.package`) sea el mismo.
2. En la carpeta de trabajo (copia de la versión activa), **borrar** `packages/r29-r48` (salvo `externas/`) y los
   `presets/R29…R48.json` **de los ids que se reemplazan**, y copiar los nuevos.
3. Reemplazar **en su posición** las entradas del índice (el total sigue en 60) y anotar en `tandasInstaladas` y en
   `install-report.json` `{ tanda, ids, actualiza: true, desde: '2026-10-18.1' }`.
4. Conservar sin cambios: carpeta de trabajo `.instalando-…`, renombrado de una sola vez, prueba de contrato desde la
   carpeta instalada, **puerta todo-o-nada de Cipher** (`renderReadyCount === metadataCount`), puntero anterior
   (`active-resources.previous.json`) y `--revertir`. `engineSHA256` y `contratoDeMotor` (`r-scenes:r29-r48`) no cambian de forma.
5. Test nuevo en `tests/instalar-tanda.cjs`: actualizar mantiene 60 plantillas; la versión anterior queda intacta en
   disco; `--revertir` devuelve el puntero; una actualización con la misma versión o un paquete distinto se rechaza.

### 4.4 Tests de plantillas (`tests/tanda-001.cjs`, `tests/validar-tanda.cjs`)
- Las 15 declaran `images.contexto` opcional; las 5 con hueco obligatorio siguen igual.
- **Regresión de píxeles:** con `contexto` vacío, 3 fotogramas (inicio, mitad, final) de cada una de las 15 son idénticos a los
  de 1.0.0. Guardar los hashes de 1.0.0 como fixture **antes** de tocar `scene.js`.
- Con `contexto` lleno, el contenido de la tarjeta no se solapa con el título ni con los rótulos (comprobación geométrica con las cajas que el motor ya calcula, o diff de zonas).
- A 1,33 s y a 15 s la plantilla entra y termina entera.
- Validador real (`node scripts/validar-tanda-plantillas.cjs plantillas/tanda-001 --canvas <node_modules con @napi-rs/canvas 0.1.100>`): 0 errores.
- `tests/contrato-motor.cjs` y `tests/visuals-plantillas.cjs` siguen en verde.

### 4.5 Lo que cambia en el orquestador para que «opcional» signifique algo
(sin esto, un hueco opcional vacío disparará un cambio de plantilla absurdo)
- `src/main/visuals/orchestrator.ts` l. 434 y 501: la búsqueda externa **sí** cubre huecos opcionales (es el objetivo), pero la
  **re-elección de plantilla** se dispara solo por `info.vacios.filter(v => v.required)`. Un diagrama con su imagen opcional
  vacía **no** se cambia por otra plantilla.
- `local-catalog.ts` l. 78: `requiredSlots` ya cuenta solo los `required`; añadir `slotCount` (todos) para el paso 3.
- La re-elección (l. 503-506) usa `requiredSlots ≤ imágenes obtenidas` y prefiere las que **usan todas** las imágenes
  (`requiredSlots` máximo). Cambiar «usa todas» a `slotCount`, o un diagrama con hueco opcional nunca ganaría a una
  plantilla de foto cuando solo hay una imagen.
- El parte de faltantes (l. 542) ya lleva `required`; que el informe distinga «hueco obligatorio sin imagen» de «imagen opcional sin imagen».
- `tests/imagenes-escena.cjs`: `ordenarObtenidas` y la lógica de elección con huecos opcionales.

### 4.6 Instalar y volver atrás
```
node scripts/validar-tanda-plantillas.cjs plantillas/tanda-001 --canvas <node_modules> --actualiza   # 0 errores (el validador también debe aceptar --actualiza)
node scripts/instalar-tanda-plantillas.cjs --tanda plantillas/tanda-001 --actualiza                 # crea templates-<AAAA-MM-DD.n> y la activa
node scripts/instalar-tanda-plantillas.cjs --revertir                                               # devuelve el puntero a 2026-10-18.1
```
**Cerrar Cipher antes de instalar** (el instalador lo avisa) y reabrirla después para que lea la versión nueva.
La carpeta `externas/` del paquete **no se arrastra** (el pipeline la llena y nunca la limpia).

### 4.7 No tocar en este paso
Las 5 plantillas con hueco obligatorio (R31, R32, R37, R38, R41), las 40 plantillas de siempre (R01–R28 y P01–P10, P17, P35), el
fondo negro compartido (`assets/fondo-negro.png`, sha256 `48c14c66…59c37c6`), la paleta de la tanda (la que John aprobó), `description`/`tags`,
`engineSHA256` de otros paquetes, `readiness.ts` (la puerta se respeta tal cual), `contrato-motor.ts`.

### 4.8 Cierre
Validador 0 errores, tests en verde, hoja de contacto (15 plantillas × vacía/llena) revisada **a ojo** (el diff de píxeles no
detecta «queda feo»), instalada y activada, `readiness` 60/60. Commit + tag `punto-seguro/2026-10-19-diagramas-con-imagen`.

---

## 5. PASO 3 — Buscar la imagen ANTES de fijar la plantilla, y varias escenas a la vez

**Depende de los pasos 1 y 2:** necesita el limitador por host (paso 1, si no el paralelo empeora el 429) y la semántica
`required:false` / `slotCount` (paso 2).

**Objetivo:** bajar de ~26 min a ≤ 12 min en un guion de 27 escenas **y** que la plantilla se elija sabiendo cuántas
imágenes precisas existen. Hoy: `Jev elige plantilla → catálogo por hueco → búsqueda externa por hueco → (si faltan) Jev
re-elige`, todo secuencial por escena (`orchestrator.ts` l. 258-582).

### 5.1 Diseño

```
FASE A  (nueva, antes del bucle de escenas; en paralelo, 3 escenas a la vez)
        por cada escena con imageSearch: n = clamp(elementos.length, 1, 3)
        para i en 0..n-1:  resolverImagen(necesidadDeHueco(escena, i))   // dentro de una escena, EN SERIE:
                                                                         // cada una excluye las ya elegidas
        → scene.imagenesPrevias = [{ indice, resultado }]               // procedencia completa, mismo formato
FASE B  (el bucle actual, SECUENCIAL: Jev y la variedad de plantillas dependen del historial)
        candidatas = plantillas con requiredSlots ≤ nº de imágenes obtenidas en la FASE A
        Jev elige estructura (exigirEleccion) entre ellas
        huecos de la plantilla: catálogo → si queda vacío, se usa la imagen previa i (NO se vuelve a buscar)
        la re-elección actual queda como red de seguridad (con required, ver 4.5)
FASE C  render secuencial, como hoy (renderMs total ~2,8 min en Zahara: no es el cuello de botella)
```

### 5.2 Tocar

| archivo | cambio |
|---|---|
| nuevo `src/main/visuals/concurrencia.ts` | `conConcurrencia(items, n, fn)`: pool con tope `n`, **orden de resultados estable**, y un error `fatalVerificacion` **cancela el resto** (no se siguen lanzando llamadas). Tope por defecto 3 (`CIPHER_IMAGENES_CONCURRENCIA` para cambiarlo); si el verificador devuelve límite de uso, bajar a 1 y seguir. |
| `src/main/visuals/resolver-imagenes.ts` | **reservar la imagen al elegirla**, no al terminar de bajarla (`d.yaUsadas.add` hoy está tras la descarga, l. 179): dos escenas en paralelo podrían elegir la misma. Liberar la reserva si la descarga falla. |
| `src/main/visuals/imagenes-escena.ts` | `resolverImagenesDeEscena(escena, n, deps)` (serie dentro de la escena) y adaptar `cubrirHuecosVerificados` para recibir imágenes ya resueltas. Mantener `necesidadDeHueco` (el hueco i se verifica contra el elemento i). |
| `src/main/visuals/orchestrator.ts` | FASE A antes del bucle (l. 258); filtro de plantillas por imágenes obtenidas antes de `jev.select` (l. 289); en la FASE B, rellenar huecos vacíos con `imagenesPrevias` en vez de llamar a `cubrirHuecosVerificados` (l. 434-465); **rellenar `record.metrics.searchMs` y `downloadMs`** (hoy salen `null`: por eso no se sabía cuánto tardaba cada cosa); `scene.verificacionImagenes` conserva su formato (las herramientas de revisión lo leen). |
| `src/main/visuals/local-catalog.ts` | `slotCount` (si no se hizo en el paso 2). |
| `docs/imagenes-precisas.md` | diseño nuevo + tiempos medidos. |

### 5.3 Reglas de este paso
- **El catálogo local sigue teniendo su camino** (Jev por hueco, confianza ≥ 0,5, sin repetir, verificado). La FASE A solo
  guarda las imágenes de internet; si el catálogo gana un hueco, la imagen previa de ese hueco queda sin usar (coste aceptado).
- Elección de plantilla y render **siguen en serie**: la variedad (`historialPlantillas`, `usoPlantillas`) y `save()` dependen del orden.
- Una escena sin imagen precisa **no se rellena**: pasa a una plantilla con `requiredSlots = 0` (diagrama, ahora con hueco opcional vacío) o al original.
- `externasUsadas`, `recursosUsados`, `selecciones`, `renderMs` son estado compartido: tocarlos solo desde la FASE B (serie) o con la reserva atómica de arriba.

### 5.4 Tests (herméticos; inyectar `d.buscar`, `d.bajarMiniatura`, `d.verificar`, `d.descargar`)
- `conConcurrencia` nunca supera `n` en vuelo, conserva el orden y un error fatal cancela lo pendiente.
- Dos escenas concurrentes con los mismos candidatos **no eligen la misma imagen**.
- Una descarga fallida libera la reserva y la imagen puede usarla otra escena.
- La FASE B filtra las plantillas por `requiredSlots ≤ obtenidas` y rellena con las previas sin llamar al buscador (contador de llamadas = 0).
- Con 0 imágenes obtenidas Jev recibe solo plantillas de `requiredSlots = 0`.
- Si hay una prueba hermética del orquestador (`options.verificador` y un `jev` falso ya se pueden inyectar), cubrir el flujo completo; si no, extraer la lógica a funciones puras en `imagenes-escena.ts`.

### 5.5 No tocar en este paso
Whisper/ElevenLabs/DeepSeek, el planificador de mezcla (`planLocalMix`, `MIN_SPLIT_FRAMES`), `mix-project.ts`, el stock
(`preparar-stock.ts`, `stock-para-mezcla.ts`), el director (`runtime.ts` / `validate.ts`), `jev.ts`, el render
(`renderOne`, `createTestConfig` salvo lo ya cambiado en el paso 2).

### 5.6 Cierre
`npx tsc --noEmit`, tests en verde, commit + tag `punto-seguro/2026-10-19-imagen-antes-que-plantilla`. Después, la prueba real (§6).

---

## 6. PRUEBA REAL (la única que cuenta)

La verificación con ChatGPT solo corre **dentro de Cipher**. Codex deja todo en verde y **John lanza la pasada** sobre el mismo
guion (proyecto de origen con las 27 escenas del Sahara; modo «solo visuales», mezcla 100 % visuales).
Después se lee `visuals-attempt.json` y `project-state.json` → `visualsSelections[].verificacionImagenes`, y se mira el vídeo con
`python scripts/hojas-de-contacto.py <carpeta-del-proyecto> <carpeta-de-salida>` (ffmpeg en `CIPHER_FFMPEG` o en el PATH).

**Línea base (Zahara, antes de este plan) → objetivo**

| medida | antes | objetivo |
|---|---|---|
| escenas con ≥ 1 imagen verificada | 12 / 27 | **≥ 20 / 27** |
| imágenes colocadas con nota < 8 | 0 | **0** (innegociable) |
| imágenes repetidas en el vídeo | 0 | **0** |
| huecos perdidos por descarga/tamaño con nota ≥ 8 | 8 | **0** (o cada uno con `errorDescarga` explicado) |
| tiempo total de la pasada | 26,4 min | **≤ 12 min** |
| `metrics.searchMs` / `downloadMs` | `null` | con valor |
| plantilla de diagrama con imagen opcional vacía sustituida por otra | — | **nunca** |

Mirar **a ojo**, además de los números: que la imagen de cada escena se corresponda con la frase (la nota 8–9 del modelo
dejó dos ríos «de ambiente» en las escenas 1 y 12 que son laxos) y que los diagramas con imagen no queden recargados ni con texto tapado.

Si la cobertura sube pero aparece **una sola** imagen equivocada: parar, subir el umbral o endurecer la verificación; no seguir.

---

## 7. RIESGOS Y COSAS QUE NO SE SABEN

- **El límite de Wikimedia es una hipótesis.** Si tras el paso 1 siguen fallando descargas, el error ahora queda en
  `intentos[].errorDescarga`: leerlo antes de seguir. Puede ser otra cosa (plazo, tamaño, cabeceras).
- **Concurrencia 3 es un punto de partida.** Si ChatGPT devuelve límite de uso, bajar a 1–2; el ahorro de tiempo sale sobre todo de
  solapar búsqueda/descarga con la verificación.
- **Exportar de punta a punta nunca se ha probado** (la mezcla y los clips se generan; el vídeo final exportado no se ha comprobado).
- **Un hueco opcional anima algo nuevo en 15 plantillas**: riesgo de solapes visuales en cuentas de duración corta (1,33 s). Probar 1,33 / 3 / 6 / 15 s.
- Las claves API que estuvieron en el historial público antes de que el repo fuera privado **deben rotarse** (pendiente de John; no es parte de este plan).
- Segunda etapa fuera de alcance: caché de búsquedas entre vídeos, Wikimedia como fuente de **vídeo** de stock, cuota agotada de Coverr
  (`403 Exceeded query limit`), hueco opcional en las 6 plantillas antiguas sin huecos.

---

## 7-bis. DÓNDE SE VA EL TIEMPO, MEDIDO (2026-10-20)

Tres pasadas reales más (`metas` 50 escenas / 81,6 min, `aas` 24 escenas, `prueba-dia-20` 22 escenas / 23,5 min) y
mediciones directas desde el equipo de John, con el código real, dejan el reparto de **un peldaño (~28 s)** así:

```
buscar en las 5 fuentes   10–27 s   ← AQUÍ ESTÁ EL TIEMPO. Se espera a la más lenta y NO HAY PLAZO.
  solo wikimedia+nasa        0,4 s
  openverse (3 consultas nuevas): 9,5 s · 15,5 s · 26,7 s   | wikimedia las mismas: 1,9 · 1,3 · 0,9 s
bajar 8 miniaturas         2,3 s    ya van en PARALELO (6 en serie = 8,1 s; las mismas 6 en paralelo = 1,65 s)
mirarlas (ChatGPT visión) 10–15 s
bajar la aprobada          0,7–1,2 s  (0,36–0,67 MB)
```

Desglose de UNA petición, que explica el suelo de la descarga:
`dns 0,19 s | tcp 1,29 s | tls 1,60 s | primer byte 1,86 s` → **abrir la conexión cuesta 1,6 s; los datos, milésimas.**
Es latencia, no ancho de banda. Por eso la 1ª descarga a un host tarda 2,6 s y las siguientes 0,5 s (conexión reutilizada).

**AUDITORÍA DE LAS 31 PASADAS GUARDADAS (2026-10-20).** El `resto` es el total menos director, selección y render,
es decir: búsqueda de imágenes + llamadas a Jev.

```
ANTES del buscador de imágenes          DESPUÉS
110 escenas  23,8 min  resto  4,3       27 escenas (zahara)        26,4 min  resto 21,0
 69 escenas  17,6 min  resto  2,3       50 escenas (metas)         81,6 min  resto 74,5
 27 escenas   7,1 min  resto  1,2       22 escenas (prueba-dia-20) 23,5 min  resto 20,6
```

Un vídeo de **110 escenas** se hacía en 23,8 min; ahora uno de **22** tarda lo mismo. La búsqueda se lleva el **85-91 %**.

**NO son las plantillas ni Jev.** `NO_TEMPLATE_AVAILABLE`: 1 escena en `metas`, 0 en el resto. Una llamada a Jev tarda
**1,0-1,8 s** (medido sobre las escenas sin huecos, que solo hacen Jev + render: 1,9-3,7 s en total). Las 145 llamadas de
`metas` suman ~2,8 min de 81,6.

**El problema es CUÁNTOS peldaños se gastan sin encontrar nada:** 589 peldaños en total para colocar 57 imágenes.
Según la nota del **primer** peldaño (222 huecos):

| 1er peldaño | huecos | acaban con imagen |
|---|---|---|
| 1-3 /10 | 53 | **0 (0 %)** |
| 4-5 /10 | 72 | 12 (17 %) |
| 6-7 /10 | 65 | 16 (25 %) |
| 8-10 /10 | 32 | 29 (91 %) |

Cortar en 3 ahorra el **21 %** de los peldaños y cuesta **2 imágenes de 57**. Cortar en 5 ahorraría el 46 % pero costaría
14 de 57, demasiado para la regla de John. **Implementado** como `SIN_ESPERANZA` en `resolver-imagenes.ts`.

**La llamada de visión era el trozo más caro** (~12 s de los 20 del peldaño) y mandaba las imágenes con `detail: 'auto'`,
que las trocea a alta resolución, ocho por llamada. El revisor de stock del mismo fichero ya usaba `detail: 'low'`.
**Corregido**: `low` en `verifyImages`, que casa con las miniaturas de 500 px (`low` reescala a 512×512 de todos modos).

**Consecuencias para el plan:**
1. **Plazo por fuente (6–8 s) y quitar Openverse** es el cambio que más rinde y el más barato. Openverse aportó
   1 de 18 imágenes en Zahara y 1 de 9 en `prueba-dia-20`: no compensa esperarlo. (Entra en el **paso 1**.)
2. **Las miniaturas se piden a 960 px** (`fuentes-imagen.ts`, `miniaturaWikimedia(ii.thumburl, 960)`), entre 71 y 365 KB.
   Para juzgar «¿muestra lo que dice la frase?» sobran. Bajarlas a ~480 px acorta la descarga **y** la llamada de visión,
   que es el otro trozo grande. (Entra en el **paso 1**.)
3. **Optimizar la descarga de las aprobadas NO vale la pena.** Son ~1 s y ocurren poco (7 descargas en 50 escenas en
   `metas`). Aunque fueran instantáneas, se ahorrarían ~10 s de 80 min.

## 7-ter. EL MOTOR DE DESCARGAS DE JOHN: para VÍDEO de stock, no para imágenes

`C:\graphify\cipher-download-lab` (fuera del repo de Cipher). yt-dlp 2026.08.19 x64 verificado por SHA-256 contra el
`SHA2-256SUMS` de su release, lanzador PowerShell `scripts\download-video.ps1` con perfiles `best`/`fhd`, reintentos
acotados, sin playlists, y validación posterior con FFprobe (contenedor, duración, códecs, resolución, fps) más capturas
de inicio/medio/fin. Probado con YouTube, Instagram, Facebook y TikTok.

**No sirve para imágenes:** una imagen son 0,5 MB por HTTPS directo y se baja en 0,7 s; arrancar un proceso de yt-dlp por
imagen costaría más que la descarga. El cuello de botella medido no es el ancho de banda (ver 7-bis).

**Sí sirve para el VÍDEO de stock, que es un problema real y abierto:**
- Hoy el stock sale de Pixabay y Coverr (`stock-para-mezcla.ts`), y **Coverr tiene la cuota agotada** (`403 Exceeded query limit`),
  así que de hecho solo queda Pixabay.
- yt-dlp abre fuentes que Cipher no toca hoy, y ya trae la validación con FFprobe que el stock necesita.
- Encaja con la verificación visual que ya existe: el plano se aprueba **mirando su miniatura** antes de descargarlo
  (`seleccionarVerificados`), así que el descargador solo baja lo aprobado y el coste de un proceso por vídeo sí se amortiza
  (un vídeo son decenas de MB, no 0,5).
- **Cuidado con los derechos:** Pixabay y Coverr tienen licencia clara. Antes de tomar vídeo de plataformas generales hay que
  decidir de qué fuentes se permite y dejarlo en la procedencia del clip, igual que hoy se guarda `stockProvider`/licencia.

**Estado: anotado, sin implementar.** No está en los pasos 1–3. Es candidato a un paso 4 propio.

---

## 7-quater. SI BRAVE EMPIEZA A COSTAR: alternativas, medidas y descartadas (2026-10-21)

**El dato, leído de la cuenta real de John, no de un blog.** Una consulta a Brave devuelve:

```
x-ratelimit-policy:    50;w=1, 0;w=2678400      ← 50 por segundo, y 0 en una ventana de 31 días
x-ratelimit-remaining: 49, 0
```

El segundo límite apunta a que **el plan gratuito mensual de 2.000 ya no existe** (se habría retirado en
febrero de 2026; ahora ~5 USD por 1.000 con 5 USD de crédito al mes). **Las peticiones siguen funcionando**,
así que o queda crédito o esa cuota no se aplica: hay que mirarlo en el panel de Brave, no se puede
confirmar desde el código.

**Consumo medido:** 35 llamadas por vídeo de 2 min, y ~27 cuando la fase 1 deja de buscar a ciegas. Con
1.000 consultas al mes serían ~37 vídeos. **Mientras eso baste, no hay problema que resolver.**

**Alternativas, por orden de lo que costaría cambiarlas:**

| opción | coste | esfuerzo | pega |
|---|---|---|---|
| **Serper** (resultados de Google) | 0,30-1 USD/1.000, 5-16× más barato; 2.500 gratis al empezar | media hora: una clave y una URL | ninguna conocida |
| **SearXNG** (autoalojado) | 0 | instalar Docker (**no está instalado** en el equipo de John) | consulta a otros buscadores y a veces lo bloquean |
| Tavily | 1.000/mes gratis | — | **está pensado para texto, no imágenes**: no encaja |
| Google Custom Search | — | — | **cerrado a clientes nuevos, se apaga el 1-1-2027** |

**Dos ideas descartadas, y por qué.** La extensión de Claude para Chrome es para navegación supervisada por
una persona; Cipher corre sola 8 minutos haciendo 27 búsquedas, así que no encaja. Y navegar con n8n sería
**más lento**: MEDIDO, una API responde en 0,4-1,9 s y cargar una página real tarda de 5 a 30 s; con 27
búsquedas eso son minutos en vez de segundos, además de romperse cada vez que una web cambia.

**Lo más barato sigue siendo lo de 7-ter:** Internet Archive, Library of Congress y Europeana. Gratis, sin
clave, con licencia clara, y cada acierto suyo es una llamada menos a Brave.

**Estado: anotado, sin implementar.** Se decide midiendo el consumo real, no antes.

---

## 8. ORDEN Y TIEMPO

```
Paso 1  descargas robustas + limitador            pequeño   → tag punto-seguro/2026-10-19-descargas-robustas
Paso 2  hueco opcional en 15 diagramas + modo     grande    → tag punto-seguro/2026-10-19-diagramas-con-imagen
        actualizar del instalador
Paso 3  imagen antes que plantilla + paralelo     mediano   → tag punto-seguro/2026-10-19-imagen-antes-que-plantilla
Prueba  John lanza la pasada; se leen los números de §6
```
Cada paso deja el repo funcionando y se puede entregar solo; el 1 ya recupera las 8 imágenes perdidas.

---

## ANEXO — Zahara escena por escena (estado final de la pasada)

`huecos` = huecos de la plantilla elegida primero; `col.` = imágenes verificadas colocadas. Plantilla = la final (tras re-elección).

```
E0  R39 0/0   E1  R31 2/1   E2  R46 0/0   E3  R06 2/1   E4  P07 1/1   E5  R39 0/0   E6  P04 3/3
E7  R42 0/0   E8  R46 0/0   E9  R19 1/1   E10 R19 2/1   E11 R39 1/0   E12 P07 2/1   E13 R42 0/0
E14 P04 3/3   E15 R25 2/0   E16 R25 2/0   E17 R31 1/1   E18 R39 4/0   E19 R18 0/0   E20 R46 3/0
E21 R27 1/0   E22 P04 4/3   E23 R44 2/0   E24 R27 0/0   E25 R31 3/1   E26 R28 2/1
sin ninguna imagen (15): E0 E2 E5 E7 E8 E11 E13 E15 E16 E18 E19 E20 E21 E23 E24
huecos perdidos por descarga/tamaño (8): E3·1 (8) E10·1 (8) E15·2 (Bodélé, 9 y 10) E16·2 (Dust Storm in Chad, 9) E22·1 (9) E23·1 (8)
re-elegidas (14): E1 E3 E10 E11 E12 E15 E16 E18 E20 E21 E22 E23 E25 E26
```
