# IMÁGENES PRECISAS: cada imagen debe concordar con lo que se dice

Fecha: 2026-10-19. Rama `checkpoint/cipher-visuales-start-20261015`.

La regla (de John): **cada clip lleva imágenes, y cada imagen debe concordar muy bien con lo que se
está diciendo; es el 100 % de la importancia.** Mejor ninguna imagen que una equivocada.

---

## 1. Qué falló y por qué (medido en un vídeo real: Sahara y Amazonas, 27 escenas)

Imágenes sin relación con la frase: pilas de piedras en un río para «el polvo compensa la pérdida de
fósforo», una bailarina para «el humo de los incendios», un busto con una bombilla para «la selva crece
sobre un suelo pobre», un globo terráqueo que mostraba Asia en una frase sobre Chad.

```
CAUSA 1  La instrucción del director decía que la SEGUNDA consulta fuera «deliberadamente GENÉRICA» y
         que evitara nombres propios, como red de seguridad para no quedarse vacío. Eso garantiza
         cobertura… y relleno. (La validación además solo admitía 2 consultas.)
CAUSA 2  Solo se buscaba en Pexels y Pixabay (fotos de estilo de vida), que no tienen lo específico.
         Y se ponía la PRIMERA imagen cuyas etiquetas compartieran palabras con la consulta.
CAUSA 3  Nadie miraba la imagen. Ni la de internet, ni la del catálogo (Jev elige por la descripción),
         ni los planos de stock (se aprobaban por etiquetas: «el stock es ambiente»).
CAUSA 4  Plantilla elegida ANTES de saber qué imágenes habría, y elección forzada: 13 de 27 escenas
         con confianza < 0,5 y 9 de 27 como diagrama sin ninguna imagen.
CAUSA 5  Cada frase se repartía entre las 3 fuentes en trozos de ≥ 2 s y en orden FIJO
         (original → stock → visual): el original se cortaba a los 2,5 s en mitad de su animación.
```

Y un dato de entorno: la cuota de **Coverr está agotada** (`403 Exceeded query limit`); el pase lo
trataba como «sin resultados» y el stock salía solo de Pixabay sin que nadie lo supiera.

---

## 2. Qué hace ahora

```
director      imageSearch (opcional): 1-4 consultas de la más específica (con nombres propios) a la más
              general pero VERDADERA, + una frase de lo que debe verse. searchQueries no cambia.
fuentes       Wikimedia Commons · NASA · Openverse · Pexels · Pixabay, con título y licencia.
              Lo específico se busca primero en Wikimedia/NASA; lo común, en los bancos.
verificación  un modelo con visión MIRA hasta 8 candidatas junto a la frase y puntúa cada una de 0 a 10.
              Se acepta la mejor SOLO si llega a 8. La decisión la calcula Cipher, no el modelo.
resolutor     escalera de consultas; si ninguna encaja, NO se pone ninguna y se dice por qué.
catálogo      la imagen que Jev elige del catálogo también se mira antes de aceptarla.
plantilla     si faltan imágenes que concuerden, Jev vuelve a elegir estructura entre las que se llenan
              con las imágenes que SÍ hay (mismas imágenes, otra plantilla): nada de marcos vacíos.
stock         cada plano se aprueba mirando su miniatura (Pixabay, Coverr) contra la frase; sin
              verificación NO se usa stock (la cuota la reparte el planificador).
mezcla        una frase entera va a UNA fuente; solo se parte si cada trozo llega a 6 s.
prueba        antes de empezar, un cuadrado rojo y uno azul: si el modelo no distingue, se para.
```

Cada imagen colocada deja su prueba en `visualsSelections[].verificacionImagenes`: qué se vio, nota,
fuente, licencia, consulta e intentos. Los clips del timeline dicen de dónde vienen
(`stock · 14 · "dust storm desert" · pixabay · encaja 9/10`).

---

## 3. Lo medido (con consultas reales del guion del Sahara)

```
Wikimedia/NASA/Openverse devuelven justo lo pedido:
  «Saharan Dust over the Atlantic (MODIS)», «Bodélé Depression» (el mapa rotulado),
  «Dust storms from Bodélé Depression, Chad (MODIS)», «Diatoms through the microscope»,
  «Kourou in French Guiana (Copernicus)», «Fires in Central and Southern Africa (MODIS)»
Pexels/Pixabay meten ruido con las mismas consultas: loros («amazon»), un huracán, un hombre en Miami.
```

De 14 escenas probadas con consultas escritas como lo haría el director, **9 tienen candidatas precisas**
y **5 no** (suelo pobre de la selva, el satélite CALIPSO, el lecho de un lago, Joseph Prospero, un mapa de
la distancia). En esas el sistema **no coloca imagen**, y es lo correcto: son justo las escenas donde el
vídeo original ya traía infografías perfectas. Con la mezcla por frase entera, esas escenas se pueden
quedar con el original.

Planificador (simulado con las 27 escenas reales, mezcla 28/18/54): frases con más de una fuente **0 de 27**
(antes 10); lograda 26 / 19,7 / 54,3; cada colocación es una frase entera (mín. 4,7 s, mediana 6,2 s).

---

## 4. LO QUE NO ESTÁ PROBADO

```
· La verificación contra el modelo REAL. Corre dentro de Cipher (las credenciales están en el almacén
  seguro de Electron), así que no se ha podido ejecutar desde fuera. Hay ~100 tests herméticos de la
  lógica de decisión, y la prueba inicial detecta en 3 s si el modelo no sabe mirar. La primera pasada
  real es la prueba de verdad.
· El tiempo. Cada hueco = búsqueda + miniaturas + una llamada al modelo por peldaño. Estimado: de 20 a
  40 min para 27 escenas. No medido. Se puede paralelizar entre escenas si hace falta.
· La calidad de las consultas del director: depende de que el modelo siga la instrucción nueva.
· Que el modelo puntúe con criterio (≥ 8 solo si de verdad muestra lo que dice la frase).
```

## 5. Pendiente

```
1  Probar una pasada real y mirar verificacionImagenes: ¿qué vio el modelo y qué nota puso?
2  Los diagramas de la tanda 001 (R29–R48) con un hueco de imagen opcional, para que no queden vacíos.
3  Paralelizar la resolución entre escenas y cachear búsquedas entre vídeos.
4  Wikimedia como fuente de VÍDEO de stock (hoy: Pixabay; Coverr sin cuota).
```
