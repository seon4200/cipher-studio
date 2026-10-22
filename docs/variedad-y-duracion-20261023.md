# Diagnóstico y plan — duración por clip y variedad de fuentes (23-10-2026)

Medido sobre el plan real del proyecto `pppp` (35 escenas, mezcla pedida 25/45/30, salió 23/46/31).
**Nada de esto está implementado todavía**: es el diagnóstico y el plan que pidió John antes de tocar.

## Lo que se observa en pantalla

1. Un mismo plano corre **6–8 segundos seguidos**, aunque el timeline muestre varios clips
   cortados con sus 2,7 s / 3,0 s / 2,5 s.
2. Los clips de la misma categoría **salen en rachas** (varios stock seguidos, luego varios
   visuales) en vez de alternarse a lo largo del vídeo.

## Punto 1 — La duración

### Lo medido

| | |
|---|---|
| Trozos del plan | 35 |
| Mínimo (2 s) | ✅ se respeta — 0 por debajo |
| Máximo (3,5 s) | ❌ **17 de 35 lo pasan** — hay de 4, 5, 6 y 8 s |
| Media real | 3,91 s |
| Rachas del **mismo recurso** | **0** |

Ese último dato es el que lo explica: no hay planos repetidos. Lo que hay son **trozos largos
partidos visualmente**. `repartirEnTrozos` (`mix-project.ts:32`) corta un trozo de 8 s en 3+3+2
para que ningún bloque del timeline pase de 3,5 s, pero los tres bloques son **el mismo vídeo
corriendo seguido**. La regla se cumple en la pista; no en lo que ve el espectador.

### La causa, en dos capas

**Capa 1 — la escena entera va a UNA fuente.** `MIN_SPLIT_FRAMES = 180` (6 s) en
`shared/local-mix.ts:85`: una escena solo se reparte entre fuentes si **cada** trozo llega a 6 s.
Con la mezcla 25/45/30 y escenas de 4–8 s, el reparto proporcional da trozos de 1–3,6 s, que se
consideran "esquirla", y entonces la escena entera se adjudica a una sola fuente.

Esa regla se puso por un motivo real y medido: repartir escenas de 2–4 s dejaba 132 clips de
menos de 2 segundos y 80 de menos de uno, que pasan tan rápido que no se leen.

**Capa 2 — cada fuente aporta UN recurso.** El bucle de `placements` recorre varios recursos,
pero solo pasa al siguiente cuando el primero se queda corto. Y hoy el primero nunca se queda
corto: el stock trae **un** clip por escena (el pase para en el primero que aprueba), visuales
renderiza **un** clip por escena, y el original es el vídeo completo. Resultado: una escena de
8 s = un plano de 8 s.

### Lo que hay para trabajar

| | |
|---|---|
| Escenas | 35 (de 2,0 a 8,0 s, media 3,9) |
| De más de 3,5 s | **17** |
| De más de 6 s | **2** ← las únicas que hoy pueden partirse |
| Con material de **2 fuentes** | 19 |
| Con material de **3 fuentes** | 16 |
| Con material de 1 sola | **0** |

**Ninguna escena depende de una sola fuente.** Hay con qué repartir; lo que falta es permitirlo.

## Punto 2 — La variedad

```
S1 V2 O1 V2 O1 V1 S4 O1 V1 S1 O2 V2 S3 O1 V2 S2 O1 S2 O1 S1 V1 S2
```

| | |
|---|---|
| Cambios de fuente | 21 de 34 transiciones |
| Racha más larga | **4 escenas seguidas** de la misma fuente |

**La causa:** cuando la escena va entera a una fuente, se elige por *urgencia* =
`cuota pendiente / material que le queda de aquí al final` (`local-mix.ts:193`). Es una regla
buena — la puso el arreglo que subió el stock del 10,6 % al 31 % — pero **no mira qué se usó en
la escena anterior**. Si al stock le sobra urgencia, se lleva cuatro escenas seguidas.

## El plan, en tres fases

Ordenadas de menos a más riesgo. Cada una con su checkpoint; no se pasa a la siguiente sin
verificar la anterior.

### Fase A — Que no haya rachas (riesgo bajo)

Al adjudicar una escena entera, **desempatar a favor de la fuente que no se usó en la escena
anterior**. La urgencia sigue mandando: solo decide cuando dos fuentes están cerca.

- No toca cuotas ni capacidades: solo el criterio de desempate.
- **Checkpoint**: medir sobre el plan real la racha máxima (hoy 4) y los cambios de fuente
  (hoy 21/34), y comprobar que los porcentajes finales no se alejan más de lo que ya se
  tolera (`tests/local-mix.cjs`: desvío máximo de una escena por fuente).

### Fase B — Partir las escenas largas entre dos fuentes (riesgo medio)

Para una escena por encima del doble del mínimo (≥ 4 s), repartir entre las **dos** fuentes de
mayor urgencia **con material**, en partes de al menos 2 s, en vez de dárselas enteras a una.
Una escena de 8 s pasa a ser 4 s + 4 s **de fuentes distintas**: dos planos de verdad, no uno
estirado.

- Es donde está el grueso de la mejora: 17 escenas afectadas de 35.
- No hace falta material nuevo: todas las escenas tienen ya 2 o 3 fuentes disponibles.
- **Riesgo**: mueve los porcentajes finales y puede reabrir el problema de los clips cortos.
  Por eso el reparto solo se hace si **ambas** partes llegan al mínimo.
- **Checkpoint**: los trozos de más de 3,5 s bajan de 17 a los que no se puedan partir; ningún
  trozo por debajo de 2 s; las cuotas siguen dentro de la tolerancia del test; y la suite
  entera en verde (hay dos tests sensibles: *small uneven scenes…* y *una fuente escasa se
  queda con cada escena…*).

### Fase C — Varios planos de la MISMA fuente (riesgo alto, solo si hace falta)

Si tras A y B siguen quedando trozos largos — una escena de 8 s donde solo hay stock —, la
única forma de darle dos planos distintos es **traer dos clips** en vez de uno: hoy el pase de
stock para en el primero que aprueba (`puesto = true; break`).

- Cuesta descargas y verificaciones extra, así que solo para escenas largas.
- Se decide **después** de medir cuánto queda sin resolver tras la Fase B.

## Lo que NO se toca

- La regla de concordancia: nada entra sin ser verificado.
- `MIN_PLACEMENT_FRAMES = 60` (2 s): el suelo que evita los clips que no se leen.
- El descuento de cuota por lo **usado** y no por lo asignado: es lo que arregló el reparto real
  del stock, y cualquier cambio tiene que mantenerlo.
