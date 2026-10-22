# Entrega — Producción/Dirección a fondo (22-10-2026)

El encargo completo, punto por punto. Detalle en: `docs/stock-punto1-20261022.md` (bug y
modelos), `docs/reglas-produccion-20261022.md` (inventario y conflictos),
`docs/seleccion-de-fuentes-20261022.md` (selección contada simple).

## 1 · El bug del stock colgado — causa y arreglo

**Causa medida** (reproducida fuera de la app con `scripts/simular-stock.cjs`): Google degradó
las cuentas de Gemini (5 de 9 claves con 401 permanente; las vivas a 20–100 s por llamada con
401 intermitentes), y tres debilidades nuestras convertían ese bache en catástrofe:
la reserva de emergencia elegía claves muertas → `AUTH_FAILED` instantáneo; un fatal mataba el
pase ENTERO tirando escenas ya verificadas; y las llamadas de visión no tenían plazo (una
colgada = cargando infinito, que es lo que veías).

**Arreglado con timeout + error visible, nunca carga infinita** — tal como pedía el encargo.

## 2 · Modelo recomendado para stock

**DeepSeek verifica el stock; Gemini sigue dirigiendo.** Ya cableado (lo elegiste: "automático
con reserva"): con `DEEPSEEK_API_KEY` el stock verifica con DeepSeek y el proveedor del director
queda de reserva; sin la clave, todo como antes.

| Mismo proyecto, mismas escenas, mismo día | Gemini | **DeepSeek** | ChatGPT |
|---|---|---|---|
| ¿Funciona? | A medias (degradado por Google) | **Sí, perfecto** | Solo probable en app |
| Tiempo (8 miniaturas) | 21–168 s + 401s | **4–6 s, 19/19 llamadas sin UN error** | 17 s (histórico) |
| Calidad de selección | buena | **finísima** ("es una cría, no el adulto", "camina, no descansa", distractores a 0) | buena |
| Errores | AUTH_FAILED en cadena | **ninguno** | agotó su crédito 3 veces |
| Coste | gratis (9 cuentas, humor de Google) | **≈ $0,07/video ≈ $4/día a 60 videos** | crédito limitado |

La nota vieja "DeepSeek no ve imágenes" quedó desmentida con sondas directas (valida el base64
en el servidor; 4/4 en discriminación cruzada).

## 3 · Inventario de reglas y conflictos

46 reglas inventariadas con fichero:línea en `docs/reglas-produccion-20261022.md` (dirección,
visuales, stock, mezcla, sistema viejo, cuentas). **8 conflictos detectados: 5 arreglados hoy,
1 es tensión diseñada (documentada), 2 pendientes de tu OK** porque tocan el pipeline viejo:

- **G5**: el panel viejo (BuildStatus) sigue visible ×2 y sus botones LLAMAN al constructor
  viejo. Propuesta: ocultarlo cuando dirige el mezclador nuevo. Está en tu lista NO TOCAR,
  así que espero tu OK.
- **G3**: el prompt del director DeepSeek (pipeline viejo) no pide imageSearch/icons.
  Propuesta: compartir `INSTRUCCIONES_DIRECTOR`. Igual: tu OK.

## 4 · Cómo se elige la fuente de cada segmento

En `docs/seleccion-de-fuentes-20261022.md`, simple: una frase = una fuente; una fuente sin
material pesa cero y su cuota pasa sola a las demás (**ese ES el respaldo stock→visuales→
original que pediste**); dentro del visual, foto verificada ≥8 o icono del tema; y si ni
redistribuyendo se cubre, Cipher dice "Faltan N s" y NO construye con huecos ni con material
que no concuerda (tu regla del 100 %).

## 5 · Simulaciones (código real, proyecto real de 37 escenas recortado a 8)

| Caso | ¿Terminó? | Tiempo | Fuente por segmento | Errores | ¿Render final correcto? |
|---|---|---|---|---|---|
| a · solo original | ✔ | 10 s | 8/8 original | 0 | ✔ reparto 100/0/0 |
| b · original+stock (stock REAL con DeepSeek) | ✔ | 70 s stock + 10 s montaje | 7 original · 1 stock | 0 | ✔ 88/12 (guion histórico: el verificador rechazó honesto el genérico) |
| c · original+visuales | ✔ | 10 s | 4 original · 4 visuals | 0 | ✔ 45/55 vs 50/50 pedido (margen de frases enteras) |
| **d · los tres (caso principal)** | ✔ | 11 s | 4 original · 3 visuals · 1 stock | 0 | ✔ 45/12/43, una fuente por frase, ningún hueco |
| e · fallo a mitad | ✔ dos niveles | — | pase de stock: el verificador cayó a mitad y SE CONTUVO (conservó lo verificado, terminó en 103 s con parte claro) · mezcla: cuota de stock sin material se redistribuyó sola (45/0/55) | contenidos | ✔ |
| f · conflictos | ✔ | — | G1 (espera corta/director muerto): arreglado + test de mutación (60 s → 2 s) · G8 (mezclas imposibles): validación al arrancar en ambos lanzadores + tests | — | ✔ |

Bancos: `scripts/simular-stock.cjs` y `scripts/simular-mezcla.cjs` (quedan en el repo).

## Cambios hechos hoy (13 commits, cada uno con checkpoint)

1. `17cdde36` reserva de claves nunca elige una rechazada; clave fija no toca estado compartido
2. `6cd2fa19` plazo de 180 s en visión Gemini — nunca carga infinita
3. `5feaf06e` caída del verificador contenida: conserva lo verificado
4. `961a2dad` DeepSeek como verificador (adaptador + banco)
5. `bf96e2d2` parte del punto 1
6. `fd73940f` DeepSeek+reserva cableado en la app (tu elección); selección unificada
7. `8f2aea31` espera de consultas: tope del director + corte cuando el director muere
8. `505450e3` inventario de reglas (punto 2)
9. `da65b8c1` validación de mezcla al arrancar (G8)
10. `cd0b9f64` mensajes neutros (G4) + etiqueta 'director' (G6)
11. `c0559c73` selección de fuentes contada simple (punto 3)
12. `4f3a33ba` banco de simulación del montaje
13. (este informe)

Suite: **329/329**, cada arreglo verificado por mutación (revertir → su test cae).

## Pendientes

- **Tuyos**: revisar en Google AI Studio las claves 3, 5, 6, 8, 9 (401 permanente desde hoy);
  decidir G5 (panel viejo) y G3 (prompt del director viejo); si quieres la columna ChatGPT
  completa, una pasada de stock en la app con sesión ChatGPT activa.
- **Validación en vivo**: una pasada real en Cipher con los tres porcentajes — debería verse
  "stock: verifica DeepSeek (reserva: Gemini)" en el progreso.
- Atrasos ya conocidos (no de este encargo): tanda-002 de plantillas; iconos pequeños
  (R46/R36/R33/R35); test muerto `visuals-orchestrator.test.mjs`.
