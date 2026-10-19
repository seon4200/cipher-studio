# Tanda 001 · R29–R48

Veinte estructuras narrativas animadas para Cipher (familia R, 1080×1920 a 30 fps, de 1 a 15 s).
**Estado: validada e INSTALADA en Cipher** como la versión `2026-10-18.1` (60 plantillas en total:
las 40 de siempre y estas 20). Se instaló con `scripts/instalar-tanda-plantillas.cjs`; para deshacerlo:
`node scripts/instalar-tanda-plantillas.cjs --revertir`.

## De dónde salen
Los 20 diseños son los bocetos estáticos que preparó Codex (`cipher-r29-r48-bocetos-canvas.zip`).
Este paquete los anima con un motor propio y los adapta al contrato de Cipher. El código y los
presets son nuevos; no se incluyen las fotografías de los bocetos (la imagen de muestra
`assets/muestra.jpg` se genera con canvas, sin terceros).

## La regla que cumplen: todo se puede cambiar
- **Texto:** `title` (2 líneas) y `labels` (≤14 caracteres). Un rótulo vacío no dibuja su píldora, y
  una píldora crece o encoge el texto para que el rótulo quepa.
- **Imágenes:** los cinco diseños que en el boceto llevaban una foto fija (cuaderno, despertador,
  lápiz, atleta) tienen ahora **huecos reemplazables** (`images.<clave>`, tipo `photo`). Sin imagen
  muestran un marco neutro. Ningún `role` nombra objetos: Cipher lo añade a la consulta de búsqueda.
- Los diagramas (palanca, embudo, dominó…) son estructura del diseño, no contenido.

| R29 regla y excepción | R30 bifurcación por condición | R31 lo visible y lo oculto ◻ | R32 resultado diferido ◻◻ |
|---|---|---|---|
| R33 cuello de botella | R34 carga acumulada | R35 interrupciones del foco | R36 corrección de rumbo |
| R37 intercambio de prioridades ◻ | R38 barrera protectora ◻ | R39 efecto dominó | R40 requisitos de entrada |
| R41 urgente frente a importante ◻ | R42 traspaso de responsabilidad | R43 umbral de cambio | R44 fuerzas en conflicto |
| R45 palanca y apoyo | R46 estímulo y respuesta | R47 inercia del hábito | R48 abanico de posibilidades |

◻ = hueco de imagen (R32 tiene dos).

## Aspecto: el mismo que el resto de plantillas
Fondo negro **idéntico** (`assets/fondo-negro.png`, mismo fichero que `r01-r28`), título centrado,
tarjetas blancas y acentos azul/naranja/turquesa/amarillo. Los bocetos de Codex usaban otro fondo y
paneles verdosos y marrones; se sustituyeron por zonas de cristal neutro con el color en el contorno.
`tests/tanda-001.cjs` y el validador (`FONDO_DISTINTO`) lo protegen.

## Cómo funciona la animación
`scene.js` expone `configure(cfg)` y `renderAt(t)`, igual que `r01-r28`. Cada plantilla se diseña
sobre 3 s y el tiempo se **normaliza** a la duración pedida, de modo que entra y termina entera a
1,33 s igual que a 6 s; el último tramo queda quieto. Es inmediata (se dibuja todo en cada
fotograma), sin capas precalculadas.

## Regenerar y validar
```bash
node scripts/construir-tanda-001.cjs          # presets, índice y engineSHA256 (hay que repetirlo si cambia scene.js)
node scripts/validar-tanda-plantillas.cjs plantillas/tanda-001 --canvas <node_modules con @napi-rs/canvas 0.1.100>
```
`tests/tanda-001.cjs` falla si el índice se descuadra del motor.
