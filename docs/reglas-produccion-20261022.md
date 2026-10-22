# Punto 2 — Todas las reglas de Producción/Dirección, sus conflictos y el orden único (22-10-2026)

Inventario con fichero:línea (verificado hoy, rama `checkpoint/cipher-visuales-start-20261015`).
Las líneas se mueven con los commits; el ancla fiable es el nombre de la constante o función.

## A. Dirección

| # | Regla | Dónde |
|---|---|---|
| A1 | UNA llamada dirige el guion entero; tope global 20 min | `visuals/orchestrator.ts:67,252` (`TOPE_DIRECTOR_MS`) |
| A2 | Escalera de modelos Gemini: 3.8-flash → 3.6-flash → 3.5-flash-lite; 2 intentos/modelo, espera 4 s×intento | `director/gemini.ts:28,30,137` (`MODELOS_DE_RESPALDO`) |
| A3 | Plazo por intento = 420 s + 4 s/escena (calibrado con 46 llamadas reales; 120 s cortaba el 47 %) | `director/gemini.ts:74` (`plazoDirector`) |
| A4 | Tope de salida 64k tokens; el corte por longitud se declara ("se cortó por longitud"), nunca "no es JSON válido" | `director/gemini.ts:71,180` (`truncada`) |
| A5 | El contrato del prompt: 2 `searchQueries` para VÍDEO (1ª precisa 2–5 palabras, 2ª GENÉRICA a propósito — red de seguridad); `imageSearch` para FOTOS (kind foto/diagrama, "en la duda, foto", EXACTAMENTE 2 y las DOS precisas, prohibido genérico); `mustShow` ≤200 car. para el verificador; `icons` 4 campos lucide opcionales, prohibido decorativo; `onScreenTitle` ≤90, 3–5 `onScreenLabels` ≤14, `onScreenCaption` ≤60; `sourceStart` = segundo del original o −1 ("el original no trata esto") | `shared/director-instrucciones.ts:9` |
| A6 | Validación de la respuesta: normaliza, rechaza ilegible, conserva ids | `director/validate.ts:19–80` |
| A7 | Persistencia TEMPRANA: consultas + `sourceMatches` se guardan al validarse, SIN `renderPath`; con visuals=0 el pase para ahí (`solo-consultas`, código `VISUALS_QUERIES_ONLY`) | `visuals/orchestrator.ts:332` |
| A8 | Director DeepSeek: prompt PROPIO y más corto | `director/deepseek.ts:17` → **conflicto G3** |

## B. Visuales (imágenes por escena)

| # | Regla | Dónde |
|---|---|---|
| B1 | Umbral de encaje 8/10; máx. 8 candidatas por llamada; la decisión la calcula Cipher (`leerVeredictos`), nunca el modelo | `shared/image-verification.ts:18,19,107` |
| B2 | Tope 4 candidatas por fuente; consulta 1 se abandona si lo mejor ≤3 (`SIN_ESPERANZA`); rondas 1–2 'especifico', después 'general' | `visuals/resolver-imagenes.ts:107,113,178,216` |
| B3 | Miniaturas entre 800 B y 1,8 MB | `visuals/imagenes-escena.ts:24,127,146` |
| B4 | `verificadorSeguro`: FATALES = {IMAGE_UNSUPPORTED, USAGE_LIMIT, SESSION_EXPIRED, AUTH_FAILED, DISCONNECTED, MODEL_UNAVAILABLE, ACCOUNT_MODEL, PERMISSION_REQUIRED}; lo demás, 1 reintento | `visuals/imagenes-escena.ts:33–48` → **conflicto G4 (mensajes)** |
| B5 | Prueba inicial rojo/azul: exige DISTINGUIR, no puntuar alto | `visuals/imagenes-escena.ts:103` |
| B6 | Jev elige plantilla; umbral de confianza local 0,5 | `visuals/orchestrator.ts:569` |
| B7 | Suelo de iconos: hueco de foto sin imagen recibe un PNG de icono del catálogo — nunca marco vacío | `visuals/icono-png.ts` |
| B8 | Una selección solo entra en la mezcla con `jev-real` + `jevRequestId` + `chatgptResponseId` + `renderPath` + `sha256` | `visuals/mix-project.ts:127–128` |

## C. Stock

| # | Regla | Dónde |
|---|---|---|
| C1 | Sin verificador NO hay stock (su cuota se reparte); la cuota solo es puerta | `visuals/preparar-stock.ts:61–64` |
| C2 | La espera de consultas cubre el tope del director (22 min), habla cada minuto, y el renderer la CORTA si el director murió | `visuals/esperar-consultas.ts` (`ESPERA_CONSULTAS_MS`, `desistirDeConsultas`; canal `stock-desistir`) — **conflicto G1, arreglado hoy** |
| C3 | Escalera de consultas: las PRECISAS de `imageSearch` primero, las genéricas de `searchQueries` después | `visuals/stock-para-mezcla.ts:73` (`escalones`) |
| C4 | 3 proveedores en paralelo; Pexels SOLO con verificador (no da metadatos que juzgar) | `stock-para-mezcla.ts:341–344,228` |
| C5 | Selección MIRANDO: umbral 8, máx. 8 miniaturas ordenadas por afinidad | `stock-para-mezcla.ts:261–282` |
| C6 | Descarga: el fichero más pequeño que cubra la salida (`CIPHER_STOCK_LADO_MINIMO`, 1080 por defecto, suelo 240); copia pequeña ANTES de la buena (`miraEnPequeno`) | `stock-para-mezcla.ts:105,117–163` |
| C7 | Reserva del plano al elegirlo; se suelta solo si falla la MÁQUINA (un plano malo no vale para nadie) | `stock-para-mezcla.ts` (candidate loop) |
| C8 | Clip recortado se revisa en 3 fotogramas (10/50/90 %) y decide el PEOR | `visuals/fotogramas-stock.ts:88` |
| C9 | El candidato debe cubrir la escena ENTERA; recorte a duración exacta, techo 15 s | `stock-para-mezcla.ts` + `shared/build-plan.ts:20` |
| C10 | Caída del verificador CONTENIDA: bandera, escena SIN plano con motivo, lo verificado se conserva, parte final | `stock-para-mezcla.ts` (`verificacionCaida`) — arreglado hoy |
| C11 | Máx. 2 consultas de stock por escena | `shared/build-plan.ts:168` |
| C12 | Verificador del stock: **DeepSeek principal + proveedor del director de reserva** (elección de John, 22-10); fallo definitivo aparta la pasada, bache solo esa llamada | `main/index.ts` (`verificadorParaStock`) + `visuals/verificador-con-reserva.ts` |

## D. Mezcla (pipeline NUEVO: `buildLocalMix`)

| # | Regla | Dónde |
|---|---|---|
| D1 | `planLocalMix` reparte por cuotas {original, stock, visuals}; fuente sin material pesa 0 y su cuota SE REDISTRIBUYE | `shared/local-mix.ts:87` |
| D2 | Candidatos por fuente: original ← `sourceMatches` (−1 = "no lo trata"; sin emparejar y con guion reescrito → −1); stock ← `timelineVideoClips` categoría 'stock' en el `startFrame` EXACTO; visuals ← B8 | `visuals/mix-project.ts:93–136` |
| D3 | Tolerancia de duración: medio fotograma; encuadre RECORTANDO, no rechazando; sha256 comprobado | `mix-project.ts:144–183` |
| D4 | Cobertura incompleta → "Faltan N segundos… No se modificó el timeline" | `mix-project.ts:192–193` |
| D5 | Troceo en pantalla ≤105 cuadros (3,5 s) | `mix-project.ts:32` |
| D6 | El stock escrito a mitad de pase RE-LEE el estado (no pisa visuales) | `preparar-stock.ts:127` (`guardarClipsDeStock`) |

## E. El sistema VIEJO (convive y confunde)

| # | Qué | Dónde |
|---|---|---|
| E1 | `previewAllocation`: clips de 2–3 s, pesos[], "IA no disponible" — el planificador del pipeline viejo | `shared/build-plan.ts:244+` |
| E2 | `BuildStatus` montado DOS veces mostrando ese plan viejo, mientras el botón real usa `handleLocalMixBuild` — el panel que John señaló en pantalla | `renderer/main.tsx:4261,6517` + `components/BuildStatus.tsx` |
| E3 | Dos techos de clip distintos según pipeline: 3 s (viejo) vs 15 s (nuevo) | `shared/build-plan.ts:4,20` |

## F. Cuentas y proveedores

| # | Regla | Dónde |
|---|---|---|
| F1 | Gemini multi-clave: rotación por turno, 429 → pausa 15 min, 401/403 → apartada PARA SIEMPRE, registro persistente con huellas (jamás la clave), reserva de emergencia nunca elige rechazada, con TODAS rechazadas error claro | `main/gemini-claves.ts` |
| F2 | Freno GLOBAL del verificador Gemini: 1200 ms repartidos entre n cuentas (suelo 150 ms) | `visuals/verificador-gemini.ts:54–57` |
| F3 | Plazos de visión: Gemini 180 s, DeepSeek 120 s (por encima del peor ÉXITO medido de cada uno) | `verificador-gemini.ts:72`, `verificador-deepseek.ts:42` |
| F4 | Una clave FIJA no toca estado compartido (ni registro ni turno) | `gemini-claves.ts` (`clavesFijas`) |

## G. Conflictos — y qué se hizo con cada uno

| # | Conflicto | Estado |
|---|---|---|
| G1 | C2 viejo (8 min) < A2+A3 (director legítimo hasta 20 min) → el stock se rendía con el director trabajando (visto en vivo "+480 s"); y si el director MORÍA, el stock esperaba el tope entero | **Arreglado hoy** (`esperar-consultas.ts` + corte desde el renderer) |
| G2 | A5 (2ª consulta de stock GENÉRICA a propósito) vs C5 (verificador anti-relleno) → en frases abstractas se miran decenas de miniaturas que se rechazan | Tensión DISEÑADA, no bug: la genérica solo se busca si la precisa no dio (C3), y su coste con DeepSeek es 4–6 s. Se mantiene, documentada |
| G3 | A8: el prompt del director DeepSeek NO pide `imageSearch`, ni `icons`, ni la pareja precisa/genérica. OJO: ese director pertenece al pipeline VIEJO (visuales fuerza ChatGPT cuando DeepSeek está elegido), así que hoy no afecta al camino nuevo | **Pendiente con propuesta** (compartir `INSTRUCCIONES_DIRECTOR`; necesita OK porque toca el pipeline viejo) |
| G4 | B4/C1: mensajes decían "ChatGPT" aunque verificara Gemini o DeepSeek | **Arreglado hoy** (texto neutro en `mensajeFatal` y en el omitido del stock) |
| G5 | E2: panel viejo visible ×2 con números de otro pipeline — y sus botones LLAMAN al constructor viejo (`handleBuildIATimeline`), que está en la lista NO TOCAR | **Pendiente con propuesta** (necesita OK de John: ocultar el panel cuando dirige el mezclador nuevo, sin tocar el pipeline viejo) |
| G6 | Etiqueta de progreso `stage: 'chatgpt'` aunque dirigiera Gemini | **Arreglado hoy** (`stage: 'director'`, 9 usos, ningún consumidor la distinguía) |
| G7 | Cadena de decisión de fallos repartida en 4 capas (conReserva → conClaveGemini → verificadorSeguro → bandera del pase) | Coherente tras lo de hoy; el ORDEN queda escrito aquí como referencia única |
| G8 | NO existía validación al arrancar una mezcla: lo imposible se descubría a mitad de pasada | **Arreglado hoy** (`visuals/validar-mezcla.ts` en `stock-prepare` y `local-mix-build`: suma 100, stock>0 exige alguna clave de proveedor, original>0 exige vídeo importado) |

## H. El orden de prioridad ÚNICO (cómo se decide la fuente de cada escena)

1. El reparto lo decide `planLocalMix` (D1) con las cuotas del usuario; **una fuente sin material pesa 0 y su cuota se redistribuye** — por eso "stock falla → lo cubren visuales/original" ya es el comportamiento, no un deseo.
2. Por escena, cada fuente ofrece candidatos solo si cumple su contrato (D2): original exige emparejamiento del director (−1 = no ofrece), stock exige clip YA verificado en ese segundo exacto, visuales exige clip renderizado y firmado.
3. Dentro del stock: consultas precisas antes que genéricas (C3); verificado por mirada antes que por metadatos (C5); el peor fotograma manda (C8).
4. Dentro de los visuales: foto verificada ≥8; si no hay, icono del tema (B7) — **nunca un marco vacío**.
5. Si tras todo esto faltan segundos: D4 — se dice cuántos y NO se toca el timeline (mejor un "faltan" honesto que un montaje con huecos).
