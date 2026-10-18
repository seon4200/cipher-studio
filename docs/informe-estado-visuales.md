# INFORME DE ESTADO — VISUALES

Fecha: 2026-10-17. Rama `checkpoint/cipher-visuales-start-20261015`.
Proyecto de prueba: «prueba 17», 4,9 minutos, 69 escenas, guion sobre disciplina y sistemas.

---

## 1. ¿QUÉ ESTÁ CONECTADO Y VERIFICADO?

Todo lo siguiente se comprobó **ejecutando el flujo real de Cipher**, no un banco de
pruebas aparte. Las llamadas salen de la ventana de la aplicación, pasan el guardián
`requireCipherWindow` y usan el mismo orquestador que usa el botón.

| tramo | estado | evidencia |
|---|---|---|
| Transcripción (Whisper) | ✅ | el usuario creó el proyecto desde la interfaz |
| Director (ChatGPT) | ✅ | 69 clips dirigidos, 273-292 s |
| Elección de plantilla (Jev) | ✅ | 29 plantillas distintas de 40 |
| Elección de imagen por hueco (Jev) | ✅ | 124 huecos evaluados |
| Búsqueda en internet | ✅ | 106 imágenes descargadas y colocadas |
| Render (Canvas) | ✅ | 69 de 69 escenas |
| Mezcla 100 % visuales | ✅ | `status: complete`, 129 clips, **0 pendientes** |
| **Stock de vídeo** | ❌ | 0 de 27 escenas cubiertas |
| **Exportación final** | ⚠️ | sin verificar por quien escribe este informe |

**Sobre la exportación.** El montaje produce los 129 clips y los deja listos. El paso de
escribirlos en la línea de tiempo lo rechazó el arnés de pruebas, no la aplicación:
existe un guardián que solo acepta el estado construido por la interfaz
(`No se puede guardar un estado antiguo sobre otro proyecto`). Por el camino normal —
pulsando el botón — ese guardián se cumple solo. **No hay indicio de que falle, pero
tampoco prueba de que funcione: hay que pulsarlo.**

---

## 2. CIFRAS DEL ÚLTIMO VÍDEO, COMPARADAS

| | primera versión | versión actual |
|---|---|---|
| escenas renderizadas | 69 de 69 | 69 de 69 |
| huecos de imagen | 111 | 124 |
| del catálogo local | 50 | **13** |
| de internet | 47 | **106** |
| huecos vacíos | 3 | 5 |
| recursos locales distintos | 24 para 50 huecos | **13 para 13 huecos** |
| plantillas distintas usadas | 27 de 40 | 29 de 40 |
| duración del montaje | 286,9 s | 292,7 s (el audio son 292,9 s) |

Reparto del tiempo en la última pasada, 19,6 minutos en total:

```
búsqueda   769,6 s   65 %
ChatGPT    273,4 s   23 %
render      87,2 s    7 %
Jev         45,7 s    4 %
```

---

## 3. ¿PUEDE YA AMPLIAR EL CATÁLOGO? SÍ, Y ES LO MÁS RENTABLE QUE PUEDE HACER AHORA

La respuesta corta es que sí, sin reservas: **el sistema ya consume lo que se le añada
sin tocar una línea de código.** Las plantillas se leen del índice instalado y las
imágenes del índice de recursos; añadir más es instalar una versión nueva del paquete.

La respuesta larga es que además **hace falta**, y los números lo dicen:

### 3.1 Las plantillas

```
29 de 40 plantillas usadas en un vídeo de 69 escenas
```

Con 40 plantillas y 69 escenas, la repetición es inevitable. Más plantillas es lo único
que da variedad real, y es exactamente lo que el usuario pidió: «hacen falta muchas más
plantillas para darle más vida y más calidad».

Lo que conviene saber antes de encargarlas:

- **Las duraciones ya no son un problema.** Estaba verificado solo a 3 segundos exactos
  y ahora se usa de 1 a 15, medido a 1,33 / 2,4 / 2,73 / 3 y 6 segundos. Las escenas de
  este vídeo iban de 1,00 s a 8,77 s.
- **Las dos familias leen campos distintos**: la familia P usa `scenes[0].end` y la R usa
  `scenes[0].duration`. Una plantilla nueva debe declarar el de su motor.
- **La familia R renderiza en ~4 s y la P en ~10 s.** Si el volumen importa, R es dos
  veces y media más barata.
- **Los huecos `cutout` exigen PNG con transparencia.** Hay 11 y hoy no se pueden cubrir
  desde internet, porque los bancos entregan fotos con fondo.
- **Los rótulos del preset ya no se heredan**: se escriben para cada escena o se dejan en
  blanco. Una plantilla nueva no arrastrará su tema de origen.

### 3.2 Las imágenes

Aquí el dato es incómodo y conviene mirarlo de frente: de 124 huecos, **el catálogo de
309 imágenes solo cubrió 13**. Los motivos registrados:

```
NINGUNA_ADECUADA         59    Jev dijo honestamente que no encajaba
CONFIANZA_BAJA           28    eligió, pero por debajo de 0,50
SIN_CANDIDATOS           13    nada se parecía ni de lejos
YA_USADA_EN_ESTE_VIDEO   11    evitar repetir la misma imagen
```

El catálogo son imágenes editoriales de otros temas — democracia, ahorro, economía — y
un guion sobre disciplina no tiene nada que ver con ellas. En la versión anterior eso se
veía en pantalla: una urna electoral y una hucha ilustrando una idea sobre constancia.

**Conclusión: ampliar el catálogo de imágenes rinde solo si las nuevas se parecen a lo
que el usuario graba.** Trescientas imágenes de otro mundo editorial no ayudan; treinta
sobre trabajo, estudio, rutina y esfuerzo cambiarían la cifra de inmediato.

Y hay una razón de coste además de la de calidad: **la búsqueda es hoy el 65 % del
tiempo** (769 s de 1.176 s). Cada hueco que el catálogo resuelve es un viaje a internet
que no se hace.

---

## 4. LO QUE FALTA, EN ORDEN DE IMPORTANCIA

```
1  el stock de vídeo          0 de 27 escenas; el filtro exige metadatos y
                              Pexels no los da en vídeo. Pixabay y Coverr sí
2  verificar la exportación   pulsar el botón y ver
3  el caché entre vídeos      la búsqueda es el 65 % del tiempo y hoy no se
                              reutiliza nada entre vídeos
4  no re-renderizar lo hecho  reabrir un proyecto lo rehace entero
5  los 11 huecos `cutout`     sin resolver desde internet
```

---

## 5. LOS NUEVE FALLOS CORREGIDOS HOY, Y SU PATRÓN

```
4c75d5b  la duración de la escena llega hasta el render    0 → 32 clips
e9b259e  el stock llega a la mezcla sin aprobación manual
7da659b  límite del director, IDs numéricos, silencios de Whisper
1a620a7  los cuadros se cuentan igual en los dos extremos
b481c06  el catálogo deja de ganar por ser el catálogo
3c3ff0e  los textos los escribe quien dirige; el título deja de desordenarse
0339622  el título se parte equilibrado; los rótulos no quedan en blanco
212fc07  la duración del contenedor no es la cuenta de fotogramas
```

**Todos tienen la misma forma: una regla que era cierta cuando se escribió y dejó de
serlo sin que nadie la revisara.** Los 3 segundos exactos, los 120 segundos del director,
los identificadores de texto, la preferencia del catálogo, los rótulos heredados, la
tolerancia de una millonésima.

Ninguno aparecía con el proyecto de prueba de 81 segundos, porque ese proyecto las hacía
ciertas a todas. Aparecieron con un vídeo real de cinco minutos.

**Por eso conviene medir con material real y no con el ensayo corto.**
