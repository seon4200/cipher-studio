# Estilos narrativos

Plan escrito el 5-11-2026. **Las fases 1 a 4 están hechas** (5 y 6-11-2026, sin commitear), y también la ficha **desde una carpeta** de vídeos de TikTok o Facebook, y el paso que elige los datos que encajan antes de escribir.

## Fase 1 · hecha

- **Dónde está.** La lógica, en `src/main/estilos.ts`, y los tipos, en `src/shared/estilos-tipos.ts`. Los manejadores `estilos-*` están en `src/main/index.ts`, junto a Descargas. La pantalla es `src/renderer/src/EstilosNarrativos.tsx` y se abre con el botón «🎭 Estilos narrativos» de Crear IA. Las pruebas son `tests/estilos.cjs` (`npm run test:estilos`, 32 pruebas).
- **Desde la fase 3, la ficha se usa en la reescritura** de Crear IA.
- **Probado de verdad** tres veces con QuantumFracture: 10 vídeos, unos 2 min y unos 41.000 tokens de DeepSeek, menos de 1 céntimo. La carpeta de trabajo queda vacía.

**Lo que la medición corrigió del plan:**

1. **Los subtítulos automáticos SÍ traen puntos**, pero solo los recientes y solo en `json3`; el plan decía lo contrario porque miraba `vtt`. De 10 vídeos de un canal, los 2 nuevos venían puntuados y los 8 antiguos no, y esos eran justo los más vistos. Esos antiguos tienen subtítulos escritos a mano: de ahí sale el texto, y de los automáticos, los tiempos de cada palabra.
2. **Si se piden muchos idiomas a la vez, YouTube contesta 429.** Por eso se piden en este orden: primero solo el original (`.*-orig`), luego el español y, si no hay ninguno, solo el audio para Whisper.
3. **La IA copiaba las cifras del ejemplo del prompt** («cada 60-90 s») como si las hubiera medido. Ahora el ejemplo no lleva cifras, y las preguntas por minuto le llegan ya calculadas.
4. **La ficha tiene que llevar escritas las reglas de base de John**; si no, las contradice. Sin ellas salieron:
   - «vosotros», porque el canal era de España;
   - «agradece por ver el vídeo»;
   - «cada bloque con su subtítulo».
   
   Ahora el prompt de la ficha las lleva todas:
   - de tú y en español neutro para México;
   - ninguna frase de más de 22 palabras;
   - sin títulos;
   - sin clickbait;
   - cierre en la reflexión y sin dar las gracias;
   - ningún dato inventado.

**Cambia respecto al plan:** el gancho del original ya no «se conserva tal cual». La regla de John del 5-11-2026 es que del original se copian 5 palabras como mucho.


## Qué pidió John

- En Crear IA, poder elegir **un estilo de narración** además de la fuente, para videos de 3, 5, 8 y 15 min.
- El estilo se saca **de un canal de YouTube, con 5 a 10 videos** (5 como mínimo), para capturar la esencia del canal y no las manías de un solo video.
- Del canal no basta la forma de contar: hay que sacar **sus puntos fuertes, hacia qué temas tira y qué tipo de información usa**.
- **Escribir con un estilo es también investigar en internet.** El guion nuevo se hace con el estilo copiado y con información buscada, no solo con el texto de origen.
- **Al terminar se borran los textos y los audios.** Solo queda guardado el estilo.

## Fase 2 · hecha

- **Dónde está.** La lógica, en `src/main/investigar.ts`, y los tipos `Dosier*`, en `src/shared/estilos-tipos.ts`. Los manejadores `investigar-tema` e `investigar-cancelar` están en `src/main/index.ts`, tras los de estilos. Se prueba en la pestaña «🔎 Investigar un tema (prueba)» de la pantalla de Estilos. Las pruebas son `tests/investigar.cjs` (`npm run test:investigar`, 19 pruebas).
- **El buscador.** Primero Serper y, si falla, Brave, como en las fotos. Si Serper falla una vez, ya no se vuelve a intentar en esa investigación. El país por defecto es México (`codigoPais` lo pasa a `MX`).
- **La guarda que manda.**
  - Cada dato trae una cita literal de su página, y el código comprueba que esa cita está en el texto leído.
  - Toda cifra del dato tiene que estar en su cita; los números escritos en letra cuentan, y «un/una/uno» no, porque son artículos.
  - Lo que no pasa se descarta y se cuenta.
  - Un dato con un solo sitio que lo respalde sale marcado «una sola fuente».
- **No se leen:**
  - redes y sitios de documentos que sube cualquiera (Prezi, Scribd, Facebook…), comparando el dominio exacto, para que «x.com» no tape netflix.com;
  - la red de casa (localhost, 192.168…, 10…).
- **Una página que no se deja leer** (Justia responde 403 a un programa) no se intenta esquivar: se usan los fragmentos que el buscador ya trae de ella.
- **El dosier se guarda como `investigacion.json`**, y solo en el proyecto abierto.

**Medido con tu ejemplo** («¿qué pasaría legalmente si te conviertes en el Hombre Araña…?»), dos pasadas:

| | 1.ª | 2.ª |
|---|---|---|
| Tiempo | 52 s | 45 s |
| Búsquedas | 5 (Serper sin saldo → Brave, ~2,5 centavos) | 5 |
| Páginas | 12 (5-6 solo por fragmentos) | 12 |
| Datos comprobados | 21 | 17 |
| Descartados | 3 | 8 |
| Tokens de DeepSeek | 16.500 | 15.300 |

Salen datos reales con su artículo:
- la detención en flagrancia (art. 16 de la Constitución);
- la usurpación de funciones: de 1 a 6 años, y de 5 a 12 si se usan uniformes;
- el daño en propiedad ajena en la CdMx, por tramos según la UMA;
- los límites de la legítima defensa.

**El límite de la guarda:** comprueba que la cita existe, no que el dato la interprete bien. En la 1.ª pasada salió «por un particular» en un dato cuya cita hablaba de la policía. La regla 3 del prompt («el dato no puede decir más que sus citas») lo arregló en la 2.ª.

## Fase 3 · hecha

- **Dónde está.** El recorte del prompt y el dosier, en `src/main/prompt-estilo.ts`. La reescritura (`rewrite-transcript`, en `src/main/index.ts`) recibe `idEstilo` y `dosier`, y `construirPrompt` tiene un quinto parámetro, `datos`. En Crear IA, debajo de la duración y el formato, están el selector «Estilo narrativo» y la casilla «🔎 Investigar el tema antes de escribir», con el país. Las pruebas son `tests/prompt-estilo.cjs` (`npm run test:prompt-estilo`, 11 pruebas).
- **«Mi estilo» no cambia.** Sin estilo y sin dosier, el prompt sale por la misma línea de siempre.
  - La prueba lo compara con `tests/fixtures/duracion-guion-congelado-2026-11-06.ts`, una copia hecha antes de tocar nada.
  - Usa el prompt maestro real, todas las duraciones, y con y sin gancho.
  - Si un día se cambia la reescritura a propósito, la prueba falla, y se actualiza la copia sabiendo lo que se cambia.
- **Cómo se aplica la ficha.** Se buscan las 9 líneas que abren cada parte del prompt maestro. Tienen que estar todas, una vez y en su orden.
  - Se va la forma de John: la parte 1, las frases puente, el efecto espejo y los bloques 2-4.
  - Entran el bloque de la ficha, sus tics como frases prohibidas y una regla: «si algo choca con las partes 2, 3 y 4, mandan ellas».
  - El cierre conserva su prohibición, copiada tal cual: «NO pidas comentarios…».
  - El gancho (desde el 6-11-2026) es el del estilo, no las palabras del original. Del gancho de John se queda su prohibición del clickbait.
  - Si John reescribe el prompt maestro y falta una línea, el estilo NO se aplica, y el error dice cuál. No se mezclan las dos formas en silencio.
- **El dosier entra el último**, después del gancho, como «datos que puedes usar». Si un dato no coincide con la transcripción, vale el del dosier.
  - También lo ve el revisor, para que no «corrija» un dato comprobado solo porque no está en la transcripción.
  - Cada dato llega limpio: en una línea, sin corchetes y 25 como mucho.
- **Cuándo vale.**
  - El estilo, solo con 3 min o más. Con 30 s, 1 min o «como el original» sale apagado.
  - Investigar vale con cualquier duración que reescriba. Si falla, los 3 guiones salen igual, solo del texto de origen, y se avisa.
  - «Rehacer los 3» reutiliza el dosier: no se vuelve a pagar la búsqueda.
  - Cancelar corta la investigación a medias.
  - Si la ficha elegida se borró, el selector vuelve a «Mi estilo».
- **Junto a las 3 propuestas** se ven el estilo usado y «📚 N datos investigados · M fuentes», con cada dato, sus fuentes y los enlaces.

**Probado de verdad** una vez (6-11-2026): ficha de QuantumFracture, dosier del Hombre Araña, 3 min. Tardó 9 s y leyó 3.500 tokens.
- Sin títulos, sin tics del canal, sin «vosotros», sin pedir nada al final, y cierre en una reflexión.
- Usa 5 datos del dosier: la flagrancia, la usurpación, los uniformes, el daño en propiedad ajena y la UMA. Las cifras, en palabras.
- Lo que falla:
  - una frase de 24 palabras;
  - «UMA» como sigla, cuando la parte 4 pide no usarlas;
  - 2.089 caracteres frente a los 2.772 pedidos: un 25 % más corto.
- Fue una sola pasada, sin el revisor ni el pulido. Falta medirlo dentro de Cipher.

## Desde una carpeta · hecha (6-11-2026)

**Por qué.** Con TikTok el listado del perfil falla en muchas cuentas. MEDIDO con yt-dlp 2026.10.26: con @nasa saca la lista con duración y vistas; con @tiktok y @bbcnews da «Unable to extract secondary user ID». Facebook no deja listar una página. Así que John (6-11-2026) baja él los vídeos a una carpeta, y Cipher la analiza.

- **Dónde está.** En «＋ Nueva ficha», la pestaña «📁 Desde una carpeta (TikTok, Facebook…)». La de «🔗 Enlaces de YouTube» sigue como estaba. La lógica es `transcribirLote`, `corregirLote`, `barrerCargas` y `crearEstiloDesdeLote`, en `src/main/estilos.ts`. Los manejadores `estilos-elegir-carpeta`, `estilos-transcribir`, `estilos-lote*` y `estilos-crear-lote` están en `index.ts`. Las pruebas, en `tests/estilos.cjs` (47 en total, 15 nuevas).
- **Los pasos.**
  1. Se elige la carpeta. Se listan sus vídeos y audios (sin subcarpetas) y se marcan los 10 primeros.
  2. «🎙 Transcribir»: Whisper, uno por uno, con el tiempo de cada palabra. El que falla o casi no tiene voz queda marcado, y se sigue con los demás.
  3. **La corrección automática** (desde el 6-11-2026): a cada texto se le pasa la misma corrección de Whisper que en un proyecto (`corregirTranscripcion`, con su control). Si no se aplica (sin clave, sin respuesta, o no pasa el control), se queda el texto de Whisper y la carga sigue.
  4. Revisar: cada texto se abre, ya corregido, y se arregla lo que quede o se descarta. La marca «IA: N palabras» dice cuánto cambió la corrección. Lo que corrige John manda sobre lo de la IA. El ritmo y las pausas salen de los tiempos de Whisper; lo corregido cambia el texto que lee la IA.
  5. «Crear la ficha»: la misma ficha, la misma prueba de que no copia y el mismo guardado que con YouTube.
- **Lo que se guarda.** Solo el texto con sus tiempos, en `<userData>/estilos/_cargas/<id>.json`. Los vídeos de John no se copian ni se tocan.
  - **Se borra solo a los 5 días**, al arrancar Cipher y cada 6 horas. Cuenta la fecha de dentro del fichero, así que corregir un texto no le alarga la vida.
  - Cancelar no guarda nada. Si Cipher se cierra a mitad, lo transcrito se queda, porque se guarda tras cada vídeo.
  - Solo se transcriben las rutas que salieron del diálogo: la pantalla no puede mandar una ruta cualquiera.
- **Ficha corta o larga.** Corta si la mitad o más de los vídeos duran menos de 3 min.
  - Corta: se usa con 30 s y 1 min. Larga: con 3 min o más. Las fichas de antes no traen formato y son largas.
  - En una corta, el gancho se mide en los primeros 3 s, no en 15, y la IA sabe que describe vídeos cortos.
  - En Crear IA, cada ficha sale marcada como «corta» o «larga». La que no vale para la duración elegida sale apagada, y la reescritura la rechaza con el motivo.

**Probado de verdad** (6-11-2026) fuera de Cipher, con 6 reels de las descargas de John (de 26 a 56 s), Whisper `base` y DeepSeek:
- **Transcribir:** 6 de 6 con texto. Cinco tardaron de 13 a 23 s cada uno. El sexto, casi sin voz, tardó 3 min y dio un texto sin sentido: para eso está «Descartar». La carga ocupa 15 KB.
- **Errores de Whisper que la revisión deja corregir:** «sus denazaré» (Jesús de Nazaret), «No liportas», «estoy cismo» (estoicismo).
- **La ficha:** salió corta en 23 s, con unos 3.700 tokens (menos de 1 céntimo). La prueba de que no copia cazó 3 trozos, los pidió con otras palabras y quitó la frase que seguía copiando.
- **La corrección, sobre esos 6 textos:** unos 2,5 s cada uno y 4.500 tokens entre los 6.
  - «que sus denazaré dijo» → «Jesús de Nazaret dijo» (10 palabras);
  - «No liportas» → «No le importas», con sus ¿? (5);
  - «Maquiabilismo» → «Maquiavelismo», «si copatía» → «psicopatía» (2);
  - «estoy cismo» → «estoicismo» (2);
  - uno ya estaba bien (0);
  - el de música solo cambió «wat» por «qué»: sigue sin sentido, y hay que descartarlo a mano.
- **Lo que no se probó:** la pantalla dentro de Cipher, y una ficha de un solo canal. Los 6 reels eran de cuentas distintas, y por eso la ficha mezcla las muletillas de dos creadores.

**La primera ficha de John** («Que Pasaria Si», 6 TikToks de 82 a 130 s, 6-11-2026) salió corta y usable, pero con tres fallos, que se arreglaron a mano. Hay copia previa en el scratchpad de la sesión.
1. Puso entre las muletillas prohibidas la fórmula del formato («¿Qué pasaría legalmente si…?», «Imagina que…»), que el mismo bloque pide usar.
2. Pedía «frases largas de 20 a 26 palabras» y «250 palabras por minuto». En un guion de prueba salió una frase de 38 palabras.
3. Copiaba expresiones del canal («partirte el lomo») y pedía SAT o CFE en cada consecuencia. Un guion inventó que «el SAT pregunta de dónde salió el dinero».

Arreglada, en 3 guiones de 1 min: 0, 1 y 2 frases de más de 22 palabras; ningún SAT inventado; ningún modismo copiado; y los datos del dosier, dentro.

**El prompt de la ficha ya no repite esos fallos** (6-11-2026). La regla 5 dice que la fórmula del formato no es una muletilla. La regla 6 prohíbe fijar el largo de frase o la velocidad, copiar expresiones y pedir instituciones o cifras concretas. Además, `formulaFuera` saca de las muletillas la frase que el bloque pide usar y que dicen al arrancar la mitad o más de los vídeos.

**Con un estilo, manda el gancho del estilo** (lo decidió John el 6-11-2026). Antes, con un enlace, el guion empezaba con las 5 primeras palabras del vídeo de origen, y en 1 de 3 pruebas no salió la fórmula del estilo.
- Con estilo, la regla 1 de la estructura pasa a ser «el gancho que describe el estilo», y del original no se copia ninguna frase. Se quedan la prohibición del clickbait y la prueba de la primera frase.
- `promptConEstilo` no añade el bloque del gancho probado.
- «Mi estilo» no cambia: sigue empezando con las palabras del original.
- MEDIDO, 3 guiones de 1 min con el texto que antes falló: los 3 empiezan con «¿Qué pasaría legalmente si…?», con ninguna frase de más de 22 palabras (la más larga, 22), y salen de 959 a 1.155 caracteres para 1.086 pedidos.

**Descargas a 1080p como mucho** (`-S res:1080`, 6-11-2026). MEDIDO: un vídeo de YouTube de 13 min pasa de 4K, AV1 y 515 MB a 1080p y 94 MB. Un TikTok vertical sigue en 1080×1920.

## Fase 4 · hecha (6-11-2026): la pestaña «💡 Idea»

- **Qué es.** En Crear IA, una idea sin vídeo de origen («¿qué pasaría legalmente si…?»). Cipher la investiga, escribe los 3 guiones (con un estilo o con «Mi estilo») y sigue como siempre: elegir, voz y montaje. Original no se usa, porque no hay vídeo.
- **La condición con la que vuelve.** Se quitó el 5-11-2026 porque, sin fuentes, el modelo inventaba. Ahora:
  - con una idea, la casilla de investigar está siempre marcada;
  - si la investigación falla o no saca datos, el paso se para con el error y «Reintentar»;
  - `rewrite-transcript` con `esIdea` rechaza escribir si no le llegan datos.
- **En el prompt.** `BLOQUE_IDEA` (en `prompt-estilo.ts`) va delante de los datos:
  - el texto es solo la idea; los hechos salen de los datos, y lo que no está ahí no existe;
  - el escenario puede ser ficción; los datos, no;
  - cada dato se aplica solo a lo que dice, y si ninguna ley encaja, se dice;
  - pocos datos, contados con palabras propias;
  - si no alcanzan, el guion es más corto.
- **Dónde está.** `CrearIA.tsx` (la pestaña, y la casilla de investigar forzada), `main.tsx` (el encadenado) y `index.ts` (`esIdea`). Pruebas en `tests/prompt-estilo.cjs` (13).

**Probado de verdad** (6-11-2026), fuera de Cipher: «¿qué pasaría legalmente si construyes un traje de Iron Man y sales a volar sobre la Ciudad de México?», con la ficha de John y 1 min.
- **La investigación:** 53 s, 5 búsquedas en Brave (Serper sin saldo) y 25 datos reales: la Ley de Aviación Civil, la AFAC, los drones, el espacio aéreo.
- **El guion:** empieza con la fórmula y no pide nada. Con el bloque nuevo, las frases de más de 22 palabras bajan de 5 a 0-2, y dice bien las dudas («La ley no previó a un tipo con reactor casero»).
- **El límite que tenía, y cómo se resolvió.** Con los 25 datos delante, la IA metía casi todos y forzaba los que no encajaban. En 3 de 3 guiones aplicó al que vuela la pena de 3 a 8 años de quien construye instalaciones de tránsito aéreo, y salían un 30-50 % más largos. Pedírselo en el prompt no bastó.

**Elegir los datos antes de escribir** (6-11-2026). Lo hace `elegirDatos`, en `investigar.ts`, con el manejador `elegir-datos`, una vez por vídeo y antes de los 3 guiones.
- La IA elige como mucho los que caben: 3 para 30 s, 5 para 1 min, 8 para 3 min, y así hasta 15.
- De cada uno dice si es **directo** (habla de lo mismo) o **analogía** (de algo parecido). Una pena solo es directa si castiga exactamente esa conducta.
- El guionista ve solo los elegidos, con su encaje (`datosElegidos`, en `prompt-estilo.ts`). El revisor sigue viendo todos.
- Va con cualquier fuente que tenga dosier: idea, enlace o noticia. «Rehacer los 3» la reutiliza.
- Si falla, el guion recibe todos los datos y se avisa.
- Junto a las propuestas se marca cada dato como «elegido · se aplica» o «elegido · solo por analogía».

MEDIDO con el código guardado y la misma idea del Iron Man:
- Elegir tarda 2 s y lee unos 1.600 tokens. Eligió 5 datos y marcó la pena de instalaciones como analogía.
- Los 3 guiones la cuentan como «lo más parecido es…», con 1.015, 1.113 y 1.163 caracteres para 1.086 pedidos.
- **Quedan:**
  - 3-4 frases de más de 22 palabras por guion, que arregla «✨ Pulir para la voz»;
  - en 2 de 3, el final insinúa la cárcel aunque la pena sea por analogía.

## Sin límite de duración (6-11-2026)

**Lo pidió John:** «los estilos que copie no deben estar sujetos a tiempos». Cualquier ficha vale con cualquier duración, de 30 s a 15 min, y basada en el vídeo original o en la idea.
- **Lo que se quitó:** `estiloValePara`, `PARA_QUE_DURACION` y `MIN_MINUTOS_ESTILO` (de `estilos-tipos.ts`), y el rechazo en `rewrite-transcript`. En Crear IA no se apaga ninguna ficha.
- «Corta» y «larga» se quedan solo como información, y para medir el gancho en 3 o en 15 s.
- **En su lugar, `bloqueAdaptacion`** (en `prompt-estilo.ts`):
  - conserva la forma del estilo de principio a fin;
  - no resume el texto de origen en su orden;
  - si el guion es más largo que los vídeos del estilo, lo escribe en tramos, unos 2 en 3 min y unos 9 en 15 min con una ficha de vídeos de 1:37; cada tramo, un momento distinto del original;
  - si es más corto, se queda con el gancho y los giros más fuertes.
  - `index.ts` le pasa lo que duran los vídeos de la ficha (`medidas.segundos`).

**MEDIDO** con la ficha de John y el resumen de *Yo, Robot* (13.776 caracteres, unos 10 min):

| | Largo (pedido) | Trozos copiados del original | Forma |
|---|---|---|---|
| Sin aviso, 3 min | 5.003 (2.772), cortado a media frase | 9 | resume la película |
| Aviso v2, 3 min, sin investigar | 2.239 (2.772) | 3 | gancho legal y luego la película |
| **Aviso v2, 3 min, con investigar** | 3.438 (2.772) | **0** | **consecuencias legales** |
| Aviso v2, 15 min, sin investigar | 9.849 (14.850) | 18 | resume la película |
| Aviso v2, 15 min, con investigar | 9.263 (14.850) | 22 | resume la película con leyes |

**Conclusión:**
- Hasta unos 3-5 min, el estilo funciona con investigación.
- **A 15 min todavía no:** sale de unos 9-10 min, cuenta la película en orden y copia frases del original, y eso rompe la regla de no copiar.
- Lo que falta es escribir los guiones largos por tramos, con un plan previo (cada tramo con su momento de la historia y su dato) y una comprobación de que no copia del original.

## La forma «¿Qué pasaría legalmente si…?» que aprobó John (7-11-2026)

John la fue corrigiendo sobre guiones de prueba de *Una cuestión de tiempo*, *Yo, Robot* y *El caballero de la noche*. Cuando la vio en el de Batman, dijo «muy brillante; guarda esto». **Así se escribe el estilo, y así lo tiene que hacer Cipher.**

**Las reglas, cada una con la corrección de la que salió:**
1. **Un narrador cuenta los hechos del personaje, en tercera persona.** Nada de «imagina que eres Tim»; eso estaba mal. Los hechos le pasan a él.
2. **Solo lo que cuenta el vídeo o el guion de origen, en su orden.** Si el vídeo no lo narra, no hay imágenes del original para mostrarlo: en una prueba salió «un robot lo sacó de un río», y el vídeo hablaba de un accidente de coche.
3. **No se traslada a México ni se nombra México.** Se dice «la ley».
4. **Un solo hecho desata todo.** El gancho lo dice: lo descubren, se entrega o le abren una investigación. Por ejemplo, «¿Qué pasaría legalmente si Batman le hiciera caso al Joker y revelara su identidad?».
5. **El papel hipotético.** «Supongamos que…», y cada consecuencia se ESCENIFICA con alguien que actúa: el fiscal empieza por…, el abogado alegaría…, el teniente le quita la placa. Una lista de leyes («primero… después… luego…») quedó «pésima».
6. **En cada parte, la sentencia breve:**
   - el delito, con su nombre;
   - por qué se aplica, con palabras sencillas;
   - la pena real investigada.
   - Si la fuente no da los años, se dice «cárcel y multa», sin inventarlos.
   - No vale una pena de otro país; salió una del Código Penal español y se descartó.
   - Si hay una defensa, se dice qué pasa si el juez la acepta.
7. **Encadenado con «pero», «entonces», «al final».** El humor sale de aplicar la ley real a la ficción: «el único habitante era el robot que intentaba aplastarlo».
8. **Un final que da la vuelta** y vuelve al gancho: Bruce se quita la máscara para salvar vidas… y arrastra a la cárcel al único policía honesto.
9. **Corto si el vídeo es corto.** Con las sentencias, 1 minuto pedido sale de unos 1:15.

**El ejemplo aprobado** (*El caballero de la noche*, 1 min). Las penas están investigadas: art. 364 del Código Penal Federal, art. 177 del Código Penal Federal y art. 16 de la Constitución, y art. 312 del Código Penal de la Ciudad de México.

> ¿Qué pasaría legalmente si Batman le hiciera caso al Joker y revelara su identidad? El payaso amenaza con matar a alguien cada día hasta que el murciélago se quite la máscara. Supongamos que Bruce Wayne se entrega. El problema ya no es el Joker. Es el expediente de Batman.
>
> El fiscal empieza por China. Batman fue hasta allá por un empresario y lo trajo a la fuerza, sin orden de ningún juez. Eso es privación ilegal de la libertad: de seis meses a tres años de cárcel. Y como fue con violencia, la pena sube hasta la mitad.
>
> Pero lo peor viene después. Para encontrar al Joker, Batman convirtió cada celular de la ciudad en un micrófono. Para escuchar una sola llamada hace falta la orden previa de un juez. Batman no pidió ninguna. Intervenir comunicaciones privadas se paga con cárcel y multa. Y no espió a un sospechoso: espió a todos.
>
> Entonces llega la noche de Harvey. Batman lo empujó para salvar al hijo de Gordon, y Harvey murió. Su abogado alegaría legítima defensa: una agresión real contra un niño, necesidad y una respuesta proporcional. Si el juez la acepta, por esa muerte no hay pena.
>
> Pero hay un detalle. Esa noche, Gordon le echó a Batman la culpa de todos los crímenes de Harvey. Declarar en falso para exculpar a alguien en un proceso penal se castiga con cárcel: de tres a siete años si el caso no es grave. Y los de Harvey lo eran. Así que Bruce Wayne se quita la máscara para salvar vidas… y arrastra a la cárcel al único policía honesto de la ciudad.

**Cómo entraría en Cipher (pendiente; John quiere probar antes otro guion):**
1. **Hechos del vídeo**, con su minuto.
2. **El hecho que lo desata**, y que John lo elija entre 3 que proponga Cipher.
3. **Investigar cada delito y su pena.**
4. **El plan por partes:** escena, delito, porqué, pena real o «cárcel y multa», y defensa si la hay. Se revisa: nada de penas de otro país, nada de condenar por analogía, nada civil que termine en cárcel.
5. **Escribir con el narrador**, el «supongamos», la sentencia breve en cada parte y el final que da la vuelta.

Hay que cambiar la ficha «Que Pasaria Si»: dice «imagina que…», en segunda persona.

## Medido antes de planear (5-11-2026)

| Qué | Resultado |
|---|---|
| Subtítulos de un video de YouTube con `yt-dlp --skip-download` | 4,3 s, unos 5 KB de texto; no baja ni imagen ni audio |
| Lista de videos de un canal (`--flat-playlist`) | 2 s para 12 videos, con título, duración y vistas |
| Búsqueda de texto en Brave con la clave de CIPHER | 200 en 1,5 s; 5 resultados reales (Clarín, La Nación…) |
| Precio de Brave (medido el 23-10-2026) | 5 USD por 1.000 consultas |

Los subtítulos automáticos de YouTube llegan **en minúsculas y sin puntos ni comas**, y cada línea se repite en el bloque siguiente, porque así va desplegándose el texto en pantalla. Sirven para el tono y la estructura, pero no para medir el largo de las frases.

## Fase 1 · La ficha del estilo

1. **Entrada.** Se pega un enlace de canal, o de 5 a 10 videos sueltos.
   - Con un canal, CIPHER lista sus videos y descarta los de menos de 3 min.
   - Deja marcados los 10 más vistos. John puede quitar o poner; con menos de 5 no se puede seguir.
2. **El texto de cada video.**
   - Primero los subtítulos: los de verdad si existen y, si no, los automáticos.
   - Si no hay ninguno, se baja **solo el audio** y pasa por el mismo Whisper de siempre.
3. **Las medidas, sacadas de los tiempos y no de la puntuación:**
   - palabras por minuto;
   - largo de cada video;
   - lo que dice en sus primeros 15 s (el gancho);
   - cuántas pausas de más de 0,6 s hay por minuto.
4. **La ficha.** La escribe DeepSeek, con Gemini de respaldo como en la reescritura, leyendo todos los textos juntos. Lleva:
   - **forma:** gancho, bloques, ritmo, tono, frases puente, cómo habla al espectador y cierre;
   - **puntos fuertes:** qué hace que el canal funcione;
   - **hacia dónde tira:** temas y ángulos;
   - **tipo de información:** cifras, fechas, estudios, testimonios, casos…;
   - **tics que no se copian:** las muletillas propias del canal, para que el guion no suene a imitación;
   - **el bloque para el prompt:** el texto que sustituye a las partes 1-3 del prompt maestro (ver la fase 3).
5. **Prueba de que no copia.** Ningún trozo de 7 palabras seguidas de la ficha puede estar en los textos del canal. Es la misma vara del «no te repitas» del prompt maestro, y se comprueba **antes** de borrar los textos.
6. **Se guarda y se borra.**
   - La ficha queda en `<userData>/estilos/<id>.json`, con el nombre, el canal, la lista de enlaces (título, duración y vistas), las medidas, el modelo usado y el coste.
   - Los textos y los audios viven en `<userData>/estilos/_trabajo/<id>/` y se borran al terminar, **también si falla o si John cancela**.
   - Al arrancar CIPHER se barren las carpetas de trabajo que hayan quedado de un cierre a medias.
7. **Pantalla.** Un apartado «🎭 Estilos» dentro de Crear IA para crear, leer, corregir, renombrar y borrar fichas.

## Fase 2 · Investigar el tema

1. Con el tema (el texto de origen) y el **tipo de información** de la ficha, la IA escribe de 4 a 6 búsquedas.
2. Las búsquedas van a Brave. Se leen las páginas mejor colocadas, con tiempo y tamaño máximos y el HTML pasado a texto.
3. La IA saca **datos sueltos, cada uno con la página de donde sale**, y solo del texto de esas páginas.
   - Una cifra que aparece en una sola fuente queda marcada como «una sola fuente».
4. El resultado es un **dosier**: la lista de datos con sus fuentes. Se guarda en el proyecto.
5. Si no hay clave de Brave, no sale nada o falla la red, el guion **se escribe igual con el texto de origen** y Crear IA lo avisa. No bloquea.

Coste estimado: 6 búsquedas son unos 3 centavos de Brave, más la IA. Es una estimación y se mide en la primera prueba.

## Fase 3 · Unirlo al guion

El prompt maestro tiene reglas de dos clases. Las que son **de John o de su voz** se quedan siempre. Las que son **de la forma de narrar** las sustituye la ficha.

| Se quedan siempre (la base) | Las sustituye la ficha |
|---|---|
| El rol, «presentaré en cámara», el público de México y el español neutro | 1. Estilo y Tono |
| Ninguna frase pasa de 22 palabras (medido sobre su voz clonada) | Las frases puente |
| No repetir ningún trozo de 7 palabras | El efecto espejo («tú») |
| Del original, 5 palabras como mucho (regla del 5-11); nada de clickbait | Los bloques 2-4 de la estructura |
| El cierre sin pedir comentarios, ni seguir, ni compartir | |
| Toda la parte 4: cómo se escribe para la voz de ElevenLabs | |
| Las reglas de duración y el gancho probado que ya añade `construirPrompt` | |

Además:

- **Con «Mi estilo» el prompt sale idéntico, letra por letra, al de hoy.** Una prueba automática lo comprueba.
- El dosier entra en el prompt como «datos que puedes usar»: **ningún dato que no esté en el texto de origen o en el dosier**.
- Las 3 propuestas siguen igual. Junto a ellas se enseña la lista de fuentes.
- El selector de estilo solo funciona con 3 min o más; con 30 s y 1 min sale apagado.

## Pendiente de Crear IA (de antes)

- **Nada está commiteado.** Son 7 ficheros: `CrearIA.tsx`, `main.tsx`, `duracion-guion.ts`, `guion-para-voz.ts`, `tests/duracion-guion.cjs`, `docs/TENDENCIAS.md` y `docs/CREAR-IA.md`.
- **La voz real de ElevenLabs** no se ha probado dentro de Crear IA en el CIPHER real de John; en el banco de prueba se usó una voz falsa.
- **Los cortos se pasan de largo.** Con 30 s pedidos salen de 38 a 50 s. Arreglarlo toca la reescritura (NO TOCAR) y espera el sí de John.
- Voice Studio y la música siguen como «próximamente».

## Lo que queda

- **Probar la pestaña Idea dentro de Cipher**, con el paso de elegir los datos.
- **Probar la fase 3 dentro de Cipher**: con un enlace real de 3 min o más, una ficha y la investigación encendida.
- **Probar la carpeta dentro de Cipher**, con vídeos de un mismo canal de TikTok o Facebook.

## Preguntas para John

- **Respondidas.** El reparto de la tabla de la fase 3 se dio por bueno con el «Sí, fase 3» del 6-11-2026. «Mi estilo» queda elegido por defecto, y la investigación, apagada.
- **Abierta.** ¿Vale México como país por defecto para las leyes y los datos? Se cambia en la casilla del país, y se recuerda.
