# Punto 1 — El stock colgado: causa, arreglos y modelo recomendado (22-10-2026)

## La causa, medida (no supuesta)

El "cargando infinito" del stock eran **tres fallos encadenados**, reproducidos fuera de la app
con `scripts/simular-stock.cjs` sobre una copia del proyecto real `stock-1792645606967`:

1. **Las cuentas de Gemini se degradaron en Google.** A las 09:07 las 9 claves respondían en
   1,4–2,0 s; a las 11:00, **5 de 9 rechazadas con 401** (posiciones 3, 5, 6, 8 y 9) y las 4
   vivas a **20–100 s por llamada**, con 401 intermitentes bajo carga en paralelo. Eso es de
   Google, no de Cipher — pero Cipher lo convertía en catástrofe por los puntos 2 y 3.
2. **La reserva de emergencia elegía claves muertas.** Cuando todas descansaban, se probaba "la
   primera de todas" sin mirar cómo estaba apartada: 401 en 0,3 s → `AUTH_FAILED` → fatal.
3. **Un fatal mataba el pase entero.** A +276 s la escena 2 estaba **cubierta y verificada**, y
   un `AUTH_FAILED` escapado de otra escena tiró todo: en pantalla, "se omite el stock" y
   "Faltan 49,5 segundos". Además, las llamadas de visión **no tenían plazo ninguno** (el vigía
   midió 122 s en vuelo): una colgada de verdad = cargando para siempre.

## Los arreglos (4 commits, cada uno con tests verificados por mutación)

| Commit | Qué cambia |
|---|---|
| `17cdde36` | La reserva **nunca** elige una clave rechazada; entre pausadas, la que antes vuelve; con TODAS rechazadas, error claro que manda a Google AI Studio. Y una clave fija (`clavesFijas`) ya no toca el registro ni resetea la rotación del grupo. |
| `6cd2fa19` | **Plazo de 180 s por llamada de visión** (por encima del peor éxito medido, 122 s). Vencer = `PROVIDER_BUSY`: no quema la clave, se reintenta con otra cuenta, y al segundo vencimiento la pasada para con motivo visible. **Nunca carga infinita.** |
| `5feaf06e` | **Un verificador caído ya no mata el pase**: su escena queda SIN plano con su motivo, las que no empezaron se rinden sin gastar búsquedas, lo verificado **se conserva**, y el parte final lo cuenta. La regla sigue intacta: sin verificar no se coloca nada. |
| `961a2dad` | **DeepSeek entra como verificador visual** (mismo contrato, plazo de 120 s, códigos de error compartidos) y el banco de simulación lo puede probar. |

Suite: **316/316**. Cada arreglo se verificó revirtiéndolo y comprobando que sus tests caen.

## La prueba de flujo: mismo proyecto, mismas 4 escenas, mismo día

| | Gemini (mañana, sin arreglos) | Gemini (tarde, arreglado) | **DeepSeek** |
|---|---|---|---|
| Resultado | **REVENTÓN** a 307 s; clip bueno perdido | Terminó en 103 s; caída contenida y contada | **Terminó en 39 s, cero errores** |
| Visión (8 miniaturas) | 21–168 s | 21–99 s + 401 intermitentes | **4–6 s constantes** (19/19 llamadas) |
| Escenas cubiertas | 1 antes de morir | 0 (cayó antes de poder bajar las aprobadas) | 1, y 3 SIN plano con motivo honesto |
| Errores de cuenta | AUTH_FAILED en cadena | AUTH_FAILED contenidos | **ninguno** |

Nota: las 3 escenas sin plano son frases abstractas de software donde Gemini también rechazaba
casi todo ("mejor sin imagen que una equivocada" trabajando — la cuota se la reparten las otras
fuentes en la mezcla, ninguna escena queda vacía).

## DeepSeek ve imágenes (la nota vieja ya no vale)

Medido el 22-10-2026 con sondas directas: acepta `image_url` (formato OpenAI), **valida el
base64 en el servidor**, distingue 4/4 en rojo/azul con posiciones cruzadas, y con la pregunta
real de Cipher y el lote de producción de 8 miniaturas reales responde en **3,5 s** con criterio
fino: distractores a 0, "es una cría, no el adulto que nombra la frase", "camina, no descansa",
señala fotomontajes.

**Coste** (precios de agregadores que citan la página oficial; contrastar en
api-docs.deepseek.com): $0,27/M entrada (cache-miss), $0,07/M con caché, $1,10/M salida. Con lo
medido (~3,1k entrada + ~0,43k salida por llamada, ~54 llamadas/video):
**≈ $0,07 por video → ≈ $4/día a 60 videos**, menos con caché (las instrucciones se repiten).

## Recomendación de modelo

- **Stock → DeepSeek** como verificador por defecto cuando haya `DEEPSEEK_API_KEY`, con Gemini
  de reserva. 5–10× más rápido que Gemini sano, inmune al humor de Google, una sola cuenta, y
  severidad equivalente con mejor explicación de los rechazos.
- **Dirección → Gemini se queda** (1 llamada por video; sus límites diarios dan de sobra y es
  gratis). Los visuales pueden seguir con Gemini mientras las cuentas se recuperen — o probar
  DeepSeek también ahí si un día flaquea.
- **ChatGPT**: solo se puede probar DENTRO de la app (sesión OAuth cifrada). Histórico: 17 s por
  llamada y agotó su crédito 3 veces haciendo este mismo trabajo. No compite.

## Pendiente del punto 1

- Cablear la elección del verificador de stock en la app (decisión de John: cómo elegirlo).
- Prueba de ChatGPT en la app, si se quiere la tercera columna completa.
- John: revisar en Google AI Studio las claves 3, 5, 6, 8 y 9 (401 permanente desde hoy).
- Conflicto ya documentado para Fase 2: `esperarConsultas` espera 8 min pero el director puede
  tardar legítimamente más (visto en vivo: "+480 s … se omite el stock").
