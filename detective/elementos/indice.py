# -*- coding: utf-8 -*-
# INDICE DEL CATALOGO DE ELEMENTOS (estilo-stock, 24-11-2026).
#
# Las 202 piezas de catalogo1-3 son variantes (colores, formas) de ~130 FAMILIAS. El director no elige
# "Nombre con rayita (roja)": elige la familia "nombre-con-rayita" y una de sus formas. Este script lee
# PIEZAS y escribe elementos.json con una ficha por familia:
#   id, grupo, nombre, formas [{forma, pieza}], y los campos que aun hay que rellenar a mano por familia:
#   campos (que contenido recibe), cuando / cuando_no (regla para el director), tamano, origen.
# Las fichas ya rellenadas a mano en elementos.json se conservan: solo se agregan familias nuevas.
#
#   python indice.py        -> escribe/actualiza elementos.json
import os, re, json, sys, unicodedata

AQ = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQ)
import base, catalogo3  # noqa: F401  (catalogo3 registra sus piezas en la misma lista)
import tanda1, tanda2, tanda3, tanda4, tanda5, tanda6, tanda7, tanda8, tanda9, tanda10, tanda11, tanda12
from catalogo1 import PIEZAS
FICHAS_LIBRERIA = {
    'Nombre con rayita': {'campos': ['nombre', 'cargo o detalle'], 'cuando': 'La voz presenta o menciona a una persona por su nombre y su cargo, rol o parentesco.', 'cuando_no': 'No hay nombre propio ni rol claro en la frase.'},
    'Foto en tarjeta': {'campos': ['foto', 'pie opcional'], 'cuando': 'Se muestra la fotografía de un protagonista, testigo o lugar en estilo polaroid.', 'cuando_no': 'No hay fotografía disponible para la escena.'},
    'Banda con apellido': {'campos': ['foto', 'apellido'], 'cuando': 'Se destaca con fuerza el apellido o alias de una persona clave sobre su foto.', 'cuando_no': 'No se menciona a una persona concreta.'},
    'Placa de cargo': {'campos': ['foto', 'cargo'], 'cuando': 'Se subraya el puesto, rango o condición oficial de una persona.', 'cuando_no': 'La frase no menciona ningún cargo ni función.'},
    'Ficha: foto + nombre + bandera': {'campos': ['foto', 'bandera', 'nombre', 'detalle'], 'cuando': 'Se presenta a un personaje vinculándolo a su país, nombre y cargo.', 'cuando_no': 'Falta la persona o el país.'},
    'Cara a cara': {'campos': ['2 fotos'], 'cuando': 'La frase enfrenta, conecta o compara directamente a dos personas.', 'cuando_no': 'Solo interviene una persona.'},
    'Fila de fichas de personas': {'campos': ['4 nombres', '4 fotos', '4 banderas'], 'cuando': 'La voz enumera a un grupo de cuatro personas o implicados de distintos orígenes.', 'cuando_no': 'No se listan varias personas.'},
    'Foto con rejas': {'campos': ['foto'], 'cuando': 'La frase habla de prisión, captura, condena o arresto de alguien.', 'cuando_no': 'El tema no tiene relación con cárcel o detención.'},
    'Foto que pasa a blanco y negro': {'campos': ['foto', 'año o pie'], 'cuando': 'Se recuerda un hecho del pasado, una caída en desgracia o un fallecimiento.', 'cuando_no': 'Es una acción actual sin tono de archivo.'},
    'Foto tachada con X': {'campos': ['foto'], 'cuando': 'Alguien queda descartado, eliminado, destituido o desmentido.', 'cuando_no': 'La persona sigue activa o no hay rechazo.'},
    '«0» sobre una cara con aro rojo': {'campos': ['cifra 0', 'resultado'], 'cuando': 'La voz remarca que hubo cero capturas, cero sancionados o impunidad total.', 'cuando_no': 'La cifra no es cero.'},
    'Precio sobre la escena': {'campos': ['monto', 'unidad o por quién'], 'cuando': 'Se menciona un costo, precio, soborno o gasto por persona u objeto.', 'cuando_no': 'No se habla de dinero ni precio.'},
    'Recorte de persona (silueta) con nombre': {'campos': ['apodo o rol', 'motivo'], 'cuando': 'Se habla de un testigo protegido, informante anónimo o persona sin rostro público.', 'cuando_no': 'La persona es pública y conocida.'},
    'Número gigante': {'campos': ['cifra', 'qué mide', 'fuente'], 'cuando': 'La frase da un dato numérico impactante con su concepto y su fuente.', 'cuando_no': 'No hay cifra relevante en la frase.'},
    'Contador que sube': {'campos': ['cifra con unidad'], 'cuando': 'Se menciona una cantidad que creció o se acumuló (años, días, casos, porcentaje).', 'cuando_no': 'La frase no contiene números.'},
    'Cifra que cambia de valor': {'campos': ['cifra inicial', 'cifra final'], 'cuando': 'Un monto o presupuesto salta bruscamente de un valor a otro mayor.', 'cuando_no': 'Solo hay una cifra estática.'},
    'Siluetas que cuentan': {'campos': ['proporción (X de cada Y)'], 'cuando': 'La voz expresa una proporción de personas, como «3 de cada 4» o «7 de cada 10».', 'cuando_no': 'No es una proporción sobre un grupo de personas.'},
    'Siluetas que se apagan': {'campos': ['estado o verbo'], 'cuando': 'Se habla de personas que desaparecieron, cayeron o dejaron su puesto.', 'cuando_no': 'No trata de bajas ni ausencias.'},
    'Dos grupos de siluetas comparados': {'campos': ['cifra grupo 1', 'cifra grupo 2'], 'cuando': 'Se comparan dos contingentes o poblaciones con cantidades distintas.', 'cuando_no': 'No se comparan dos grupos humanos.'},
    'Cuadrícula de íconos repetidos': {'campos': ['ícono'], 'cuando': 'Se habla de una flota, multitud o conjunto repetido de objetos (aviones, bancos, coches, bombas).', 'cuando_no': 'Se habla de un concepto abstracto sin objeto contable.'},
    'Rejilla de puntos': {'campos': ['total', 'equivalencia por punto'], 'cuando': 'Se dimensiona una cifra masiva de víctimas o personas donde cada punto representa a muchos.', 'cuando_no': 'La cantidad es pequeña.'},
    'Barras que comparan': {'campos': ['etiquetas', 'valores'], 'cuando': 'Se comparan dos o tres cifras o años para ver cuál es mayor o cómo cayó.', 'cuando_no': 'Solo se menciona un dato aislado.'},
    'Gráfica con flecha que sube': {'campos': [], 'cuando': 'La voz describe un crecimiento sostenido, récord o disparo de una tendencia.', 'cuando_no': 'La tendencia baja o no hay evolución.'},
    'Gráfico de tarta': {'campos': ['porcentaje o fracción y fuente'], 'cuando': 'Se menciona qué tajada del total representa algo (90 %, la mitad, un tercio).', 'cuando_no': 'El dato no es una parte o porcentaje de un todo.'},
    'Barra de umbral': {'campos': ['meta o mayoría', 'valor actual'], 'cuando': 'Se explica cuánto falta para alcanzar un límite, quórum o mayoría.', 'cuando_no': 'No hay una meta ni tope con el que comparar.'},
    'Velocímetro': {'campos': [], 'cuando': 'La frase habla de nivel de riesgo, alerta, presión o peligro alto o bajo.', 'cuando_no': 'No se evalúa intensidad ni riesgo.'},
    'Termómetro que sube': {'campos': ['temperatura o nivel'], 'cuando': 'Se menciona calor extremo, grados de temperatura o tensión que se calienta.', 'cuando_no': 'No se habla de temperatura ni fiebre.'},
    'Círculo de progreso': {'campos': ['cifra', 'etiqueta'], 'cuando': 'Se destaca cuántos días lleva un proceso o qué porcentaje de avance tiene.', 'cuando_no': 'No hay cifra ni avance.'},
    'Pastillas de datos apiladas': {'campos': ['dato 1', 'dato 2', 'dato 3'], 'cuando': 'La frase resume tres cifras o datos rápidos seguidos sobre un mismo tema.', 'cuando_no': 'Solo hay un dato en la frase.'},
    'Torre de billetes que crece con la cifra': {'campos': ['monto en dinero'], 'cuando': 'Se habla de una fortuna, deuda o presupuesto gigantesco en millones o miles de millones.', 'cuando_no': 'La cifra no es de dinero.'},
    'Fichas por periodo': {'campos': ['monto por periodo', 'frecuencia', 'meses'], 'cuando': 'La voz explica un cobro, pérdida o ingreso que se repite cada mes.', 'cuando_no': 'Es un pago único sin periodicidad.'},
    'Cota con flecha doble': {'campos': ['distancia o medida'], 'cuando': 'Se menciona una distancia en kilómetros, metros o el ancho de una frontera o tramo.', 'cuando_no': 'No se habla de medidas físicas ni distancias.'},
    'Barra de plazo fija': {'campos': ['plazo o rango de años'], 'cuando': 'Se sitúa la duración de un ultimátum, lapso corto o periodo entre dos años.', 'cuando_no': 'La frase no menciona tiempo.'},
    'Reloj de días fijo': {'campos': ['días'], 'cuando': 'Se cuenta el paso de los días de espera, secuestro o trámite.', 'cuando_no': 'No se habla de días transcurridos.'},
    'Calendario: una hoja': {'campos': ['día o mes', 'número'], 'cuando': 'La voz señala un día puntual clave en el calendario.', 'cuando_no': 'No hay fecha ni día concreto.'},
    'Calendario: dos fechas': {'campos': ['mes 1', 'día 1', 'mes 2', 'día 2'], 'cuando': 'Se marcan la fecha de inicio y la fecha de fin de un suceso.', 'cuando_no': 'Solo se menciona una fecha.'},
    'Calendario: tira de tres días': {'campos': ['día 1', 'num 1', 'día 2', 'num 2', 'día 3', 'num 3'], 'cuando': 'Se narra una secuencia rápida de tres días consecutivos.', 'cuando_no': 'No son días seguidos.'},
    'Calendario de mes con día marcado y sello': {'campos': ['evento', 'sello'], 'cuando': 'Una cita o fecha oficial importante queda cancelada, suspendida o marcada con un sello.', 'cuando_no': 'No hay evento en calendario.'},
    'Línea de tiempo con evento': {'campos': ['años', 'hito y fecha'], 'cuando': 'Se ubica un acontecimiento exacto dentro de una cronología de varios años.', 'cuando_no': 'No se mencionan años ni fechas.'},
    'Línea de años arriba': {'campos': ['años', 'lugar o tema', 'año clave'], 'cuando': 'Se sitúa el país o caso y el año exacto en el que arranca la historia.', 'cuando_no': 'No hay año de referencia.'},
    'Año en banda': {'campos': ['foto', 'año'], 'cuando': 'Se muestra una imagen de archivo fechada con el año en grande encima.', 'cuando_no': 'No hay año ni imagen.'},
    'Días tachados': {'campos': ['total de días'], 'cuando': 'Se cuenta una cuarentena, plazo o encierro tachando los días uno a uno.', 'cuando_no': 'No se habla de una cuenta de días.'},
    'Calendario de años': {'campos': ['etiqueta AÑOS', 'cantidad'], 'cuando': 'La frase abarca varias décadas o medio siglo de historia acumulada.', 'cuando_no': 'Es un lapso breve.'},
    'Titular de noticia con resaltado': {'campos': ['medio', 'fecha', 'titular'], 'cuando': 'La voz cita lo que publicó un periódico o portal de noticias y subraya la palabra clave.', 'cuando_no': 'No se menciona prensa ni noticia.'},
    'Captura de publicación con resaltado': {'campos': ['nombre', 'usuario', 'línea 1', 'línea 2 resaltada', 'fecha'], 'cuando': 'Se cita un mensaje o publicación en redes sociales donde alguien reveló o dijo algo comprometedor.', 'cuando_no': 'No se habla de una declaración o post.'},
    'Recorte de página web con círculo': {'campos': ['web', 'línea 1', 'línea 2'], 'cuando': 'Se muestra un portal o artículo web rodeando en rojo el titular.', 'cuando_no': 'No se cita una fuente web.'},
    'Ficha de registro con marcador': {'campos': ['título del registro', '4 pares etiqueta/valor'], 'cuando': 'Se exponen los datos oficiales de registro de una empresa, fundación o contrato (nombre, fecha, capital, representante).', 'cuando_no': 'No hay datos de expediente o registro.'},
    'Contratos apilados': {'campos': ['título', 'entidad', 'cantidad de contratos'], 'cuando': 'La voz revela que se firmaron varios contratos o adjudicaciones seguidas.', 'cuando_no': 'No se habla de contratos ni papeles firmados.'},
    'Carpeta de expediente con asunto rodeado': {'campos': ['entidad', 'delito o asunto'], 'cuando': 'Se menciona que la fiscalía o un juez abrió un expediente por un delito concreto.', 'cuando_no': 'No hay investigación ni caso judicial.'},
    'Lista con casillas que se marcan': {'campos': ['encabezado', '3 puntos'], 'cuando': 'La frase enumera tres requisitos, obligaciones o puntos que se cumplen (check) o se incumplen (X).', 'cuando_no': 'No hay lista de tres puntos.'},
    'Cita con comillas': {'campos': ['línea 1', 'línea 2', 'autor y cargo'], 'cuando': 'Se reproduce una frase textual dicha por un protagonista, con su nombre al pie.', 'cuando_no': 'No hay cita textual.'},
    'Sobre con foto': {'campos': ['foto'], 'cuando': 'Se habla de un informe confidencial, carta filtrada o sobre que involucra a alguien.', 'cuando_no': 'No hay foto ni envío.'},
    'Globo de diálogo': {'campos': ['frase corta'], 'cuando': 'Se destaca una expresión corta y directa que alguien pronunció.', 'cuando_no': 'No hay frase hablada.'},
    'Cartel «SE BUSCA»': {'campos': ['SE BUSCA', 'qué se busca', 'detalle'], 'cuando': 'La historia plantea la búsqueda de un prófugo, un bien desaparecido o una pieza perdida.', 'cuando_no': 'No se está buscando nada.'},
    'Crédito / fuente': {'campos': ['fuente o crédito'], 'cuando': 'Hace falta atribuir de forma discreta la fuente oficial o archivo de un dato.', 'cuando_no': 'No se nombra ninguna fuente.'},
    'Documento que se rompe': {'campos': ['nombre del tratado o acuerdo'], 'cuando': 'La voz cuenta que un pacto, tratado, ley o promesa se rompió o anuló.', 'cuando_no': 'No se rompe ningún acuerdo.'},
    'Declaración con puntos que se marcan': {'campos': ['título', '4 puntos'], 'cuando': 'Se enumeran cuatro compromisos o puntos de un acuerdo o declaración oficial.', 'cuando_no': 'No hay lista de cuatro puntos.'},
    'Círculo a mano': {'campos': [], 'cuando': 'Se quiere rodear a mano el centro del plano para llamar la atención sobre lo que muestra el video.', 'cuando_no': 'El video de fondo no tiene un punto central claro.'},
    'X que tacha': {'campos': ['concepto'], 'cuando': 'Se niega, cancela o tacha un servicio o idea (por ejemplo, sin salud o clausurado).', 'cuando_no': 'La frase es afirmativa.'},
    'Sello «QUIEBRA»': {'campos': ['texto del sello'], 'cuando': 'Una empresa, banco o proyecto cae en quiebra o bancarrota.', 'cuando_no': 'No trata de un colapso financiero.'},
    'Sello «CONGELADO»': {'campos': ['texto del sello'], 'cuando': 'Cuentas, fondos, ahorros o trámites quedan bloqueados o congelados.', 'cuando_no': 'Nada queda retenido ni congelado.'},
    'Sello «NUNCA LOS ABRIÓ»': {'campos': ['texto del sello'], 'cuando': 'Se estampa un veredicto contundente de algo que jamás se hizo o se ocultó.', 'cuando_no': 'Es una descripción neutra.'},
    'Sello «PROHIBIDO»': {'campos': ['texto del sello'], 'cuando': 'La voz habla de una prohibición, veto, censura o bloqueo legal.', 'cuando_no': 'No hay prohibición.'},
    'Sello «OTRA VEZ»': {'campos': ['texto del sello'], 'cuando': 'Un escándalo, fallo o patrón se repite de nuevo.', 'cuando_no': 'Es la primera vez que ocurre.'},
    'Sello «COPIA»': {'campos': ['texto del sello'], 'cuando': 'Se denuncia plagio, imitación, documento duplicado o falsificación.', 'cuando_no': 'No se habla de copias ni réplicas.'},
    'Sello «INVESTIGADO»': {'campos': ['texto del sello'], 'cuando': 'Una persona o entidad pasa a estar formalmente bajo investigación.', 'cuando_no': 'No hay indagatoria ni sospecha.'},
    'Sello «DEL ESTADO»': {'campos': ['texto del sello'], 'cuando': 'Se remarca que un bien, dinero o empresa es público o pertenece al Estado.', 'cuando_no': 'No se habla de propiedad estatal.'},
    'Palabra en caja roja': {'campos': ['palabra 1', 'palabra destacada'], 'cuando': 'Se quiere golpear la vista con una palabra clave encerrada en una caja roja.', 'cuando_no': 'La frase no tiene un término corto para resaltar.'},
    'Subrayado que se dibuja': {'campos': ['frase corta'], 'cuando': 'Se destaca una frase breve trazando una línea verde debajo mientras suena.', 'cuando_no': 'El texto es muy largo.'},
    'Resaltado de marcador': {'campos': ['frase corta'], 'cuando': 'Se pasa un marcador fluorescente sobre las tres o cuatro palabras más reveladoras de la frase.', 'cuando_no': 'No hay una frase corta que subrayar.'},
    'Diana / mira sobre un punto': {'campos': [], 'cuando': 'La narración apunta a un blanco, objetivo militar o foco exacto en la imagen.', 'cuando_no': 'No se habla de apuntar ni de un objetivo.'},
    'Aro que late': {'campos': [], 'cuando': 'Se señala una alerta, epicentro o señal activa tipo radar sobre el video.', 'cuando_no': 'No hay foco ni epicentro.'},
    'Flecha a mano': {'campos': [], 'cuando': 'Un trazo amarillo señala hacia el centro del video para guiar la mirada.', 'cuando_no': 'No hay nada puntual que señalar en el fondo.'},
    'Ícono grande en tarjeta': {'campos': ['concepto corto'], 'cuando': 'La frase gira en torno a un sector o símbolo concreto (salud, universidad, vivienda, petróleo, banco, fábrica, barco, vacuna, juicio, elecciones).', 'cuando_no': 'El tema no se representa con un objeto o sector claro.'},
    'Fila de íconos uno por palabra': {'campos': ['3 conceptos cortos'], 'cuando': 'La voz menciona tres sectores, bienes o pilares seguidos (por ejemplo: salud, universidad y vivienda).', 'cuando_no': 'No se nombran tres elementos.'},
    'Íconos en círculo con texto': {'campos': ['3 pasos cortos'], 'cuando': 'Se dan tres instrucciones o pasos rápidos en orden.', 'cuando_no': 'No es una secuencia de tres pasos.'},
    'Ícono en círculo con brillo': {'campos': [], 'cuando': 'Se lanza una señal visual de alerta, peligro, fuego, bloqueo o defensa militar.', 'cuando_no': 'El tono de la frase es tranquilo.'},
    'Fila de íconos tachados': {'campos': ['conclusión (SIN...)'], 'cuando': 'La voz enumera tres cosas que faltan o se cortaron y remata con «SIN...».', 'cuando_no': 'No se habla de carencia ni bloqueo.'},
    'Banderas en círculo con nombre': {'campos': ['4 países'], 'cuando': 'Se menciona a un grupo de cuatro países o potencias involucradas.', 'cuando_no': 'No se nombran cuatro países.'},
    'Bandera rectangular con marco': {'campos': ['bandera'], 'cuando': 'La frase se centra en un país concreto que protagoniza el tramo.', 'cuando_no': 'No se habla de un país.'},
    'Banderas con flechas hacia un país': {'campos': ['bandera destino', '3 banderas origen'], 'cuando': 'Varios países presionan, envían ayuda, atacan o apuntan hacia un mismo país.', 'cuando_no': 'No hay relación de varios países hacia uno.'},
    'Calavera grande con brillo': {'campos': [], 'cuando': 'La frase habla de peligro mortal, veneno, muerte o amenaza extrema.', 'cuando_no': 'El tema no es letal ni peligroso.'},
    'Emoji de miedo': {'campos': [], 'cuando': 'Se habla de pánico, susto o temor colectivo.', 'cuando_no': 'El tono es serio o técnico.'},
    'Bandera blanca': {'campos': [], 'cuando': 'La voz menciona rendición, tregua, alto el fuego o entrega.', 'cuando_no': 'No se habla de rendirse.'},
    'Cadenas con candado': {'campos': [], 'cuando': 'Se habla de censura, bloqueo total, encierro o acceso cerrado con candado.', 'cuando_no': 'No hay bloqueo ni cierre.'},
    'Balanza que se inclina': {'campos': ['2 banderas'], 'cuando': 'Se compara el peso, poder o ventaja que se inclina entre dos países.', 'cuando_no': 'No se comparan dos países.'},
    'Dos sillas con caras y reloj': {'campos': ['2 fotos', 'duración'], 'cuando': 'Se cuenta una reunión, interrogatorio o cara a cara tenso que duró cierto tiempo.', 'cuando_no': 'No hay reunión ni tiempo.'},
    'Nubes que pasan': {'campos': [], 'cuando': 'Transición suave sobre paso del tiempo, clima o espera.', 'cuando_no': 'La frase pide un dato duro.'},
    'Fuego sobre la foto': {'campos': ['foto'], 'cuando': 'Se habla de incendio, destrucción, crisis que arde o quema sobre una imagen.', 'cuando_no': 'No hay foto ni destrucción.'},
    'Objetos que cambian de estado': {'campos': [], 'cuando': 'Se habla de deterioro, sequía, recursos que se agotan o algo que se marchita.', 'cuando_no': 'No hay pérdida ni desgaste.'},
    'Teléfono con chat': {'campos': ['remitente', '4 mensajes cortos'], 'cuando': 'La historia reproduce una conversación de WhatsApp o mensajes de texto clave.', 'cuando_no': 'No se habla de mensajes ni chats.'},
    'Mano que toca la pantalla': {'campos': [], 'cuando': 'Se habla de hacer clic, usar una aplicación en el móvil o caer en una trampa digital.', 'cuando_no': 'No tiene que ver con teléfonos ni pantallas.'},
    'Dos pantallas comparadas': {'campos': ['dispositivo 1', 'dispositivo 2'], 'cuando': 'Se compara el teléfono de la víctima con otro dispositivo o clon.', 'cuando_no': 'No se comparan dos móviles o pantallas.'},
    'Llamada entrante': {'campos': ['inicial', 'nombre', 'estado'], 'cuando': 'La voz cuenta que entró una llamada telefónica decisiva o sospechosa.', 'cuando_no': 'No se menciona ninguna llamada.'},
    'Lista que se tacha': {'campos': ['3 frases con NI...'], 'cuando': 'Se recalca una triple negación («ni esto, ni aquello, ni lo otro»).', 'cuando_no': 'No hay tres negaciones seguidas.'},
    'Pasos con barra de progreso': {'campos': ['3 pasos'], 'cuando': 'Se explican tres pasos o medidas que se completan uno tras otro.', 'cuando_no': 'No hay tres etapas o acciones.'},
    'Cuadrícula que se ilumina': {'campos': [], 'cuando': 'Se habla de contagio, red de teléfonos afectados o nodos que caen uno a uno.', 'cuando_no': 'No trata de una red ni propagación.'},
    'Título de dos colores': {'campos': ['línea 1 blanca', 'línea 2 en color'], 'cuando': 'Se abre un bloque o idea fuerte con un titular de impacto en dos líneas.', 'cuando_no': 'Es un dato menor de relleno.'},
    'Título de caso con contador': {'campos': ['CASO X / Y', 'nombre del caso', 'año'], 'cuando': 'El video avanza por casos numerados (Caso 1, Caso 2) indicando lugar y año.', 'cuando_no': 'El guion no está dividido en casos numerados.'},
    'Palabra en otra fuente': {'campos': ['inicio de frase', 'palabra final destacada'], 'cuando': 'Se remata una frase corta cambiando la tipografía y el color en la última palabra.', 'cuando_no': 'La frase es larga.'},
    'Título con brillo de neón': {'campos': ['titular corto'], 'cuando': 'Se lanza una advertencia o titular eléctrico muy llamativo arriba de la pantalla.', 'cuando_no': 'El tono no pide alerta ni énfasis fuerte.'},
    'Pregunta al espectador': {'campos': ['primera mitad de la pregunta', 'segunda mitad'], 'cuando': 'La voz plantea la gran pregunta o misterio central en dos bloques.', 'cuando_no': 'La frase no es una pregunta.'},
    'Cierre con llamada a seguir': {'campos': ['pregunta final', 'invitación a comentar', 'llamada a seguir'], 'cuando': 'Es el cierre del video y se invita a la audiencia a comentar y seguir el canal.', 'cuando_no': 'No es el final del video.'},
    'Subtítulo': {'campos': ['3 palabras'], 'cuando': 'Se enfatizan tres palabras contundentes que aparecen una por una.', 'cuando_no': 'Ya hay subtítulos normales diciendo exactamente lo mismo.'},
    'Etiqueta de lugar en píldora': {'campos': ['ciudad y país'], 'cuando': 'La narración se traslada a una ciudad o lugar nuevo y conviene rotularlo arriba.', 'cuando_no': 'No se menciona ningún lugar.'},
    'Etiqueta con punto rojo y línea': {'campos': ['nombre del punto o lugar'], 'cuando': 'Se señala en pantalla un punto geográfico, estrecho, edificio o foco exacto.', 'cuando_no': 'No se nombra un sitio u objeto concreto.'},
    'Rótulo de cámara de seguridad': {'campos': ['lugar', 'REC'], 'cuando': 'La escena habla de cámaras de vigilancia, grabación filtrada, comisaría o monitoreo.', 'cuando_no': 'No tiene relación con vigilancia ni grabación.'},
    'Ciclo en círculo': {'campos': ['5 pasos cortos'], 'cuando': 'Se explica un esquema repetitivo, círculo vicioso o mecanismo de cinco pasos que vuelve a empezar.', 'cuando_no': 'No hay un ciclo de cinco etapas.'},
    'Flujo de ícono a ícono': {'campos': ['origen', 'destino', 'verbo en la flecha'], 'cuando': 'Se explica cómo pasa dinero, poder o recursos de una entidad a otra.', 'cuando_no': 'No hay transferencia ni relación entre dos partes.'},
    'Cambio tachado': {'campos': ['lo viejo (tachado)', 'lo nuevo'], 'cuando': 'Algo antiguo (una moneda, nombre, ley o sistema) se tacha y es reemplazado por otro nuevo.', 'cuando_no': 'No hay sustitución de una cosa por otra.'},
    'Corte bajo tierra con profundidad': {'campos': ['3 niveles de metros'], 'cuando': 'Se habla de túneles, búnkeres, pozos, minería o profundidad bajo tierra en metros.', 'cuando_no': 'No trata de profundidad subterránea.'},
    'Número sobre una cara': {'campos': ['foto', 'cifra', 'unidad'], 'cuando': 'Se asocia una cifra grande (como años de condena o edad) directamente al rostro de alguien.', 'cuando_no': 'No hay foto de la persona.'},
    'Objeto recortado flotando': {'campos': [], 'cuando': 'Se acompaña la frase con una pegatina flotante de avión, barril de petróleo o bomba.', 'cuando_no': 'La frase no habla de aviación, petróleo ni explosivos.'},
    'Bandera en círculo grande': {'campos': ['bandera', 'nombre del país'], 'cuando': 'Se introduce a un país clave con su bandera grande en el centro y su nombre.', 'cuando_no': 'No se menciona un país.'},
    'Flecha recta que señala': {'campos': [], 'cuando': 'Se quiere apuntar directamente con una flecha roja hacia un detalle del video.', 'cuando_no': 'No hay detalle visual que señalar.'},
    'Esquinas de enfoque': {'campos': [], 'cuando': 'Se encuadra al sujeto del video con cuatro esquinas de visor como si se le hiciera foco.', 'cuando_no': 'El plano de fondo es abstracto.'},
    'Zona con contorno brillante': {'campos': ['nombre de la región o zona'], 'cuando': 'Se destaca una región, selva, frontera o territorio con un contorno iluminado.', 'cuando_no': 'No se habla de una zona o territorio.'},
    'Reloj de arena': {'campos': ['tiempo (ej. 11 AÑOS)'], 'cuando': 'La voz habla de tiempo que se agota o de una larga espera acumulada.', 'cuando_no': 'No se menciona duración ni espera.'},
    'Reloj que gira': {'campos': [], 'cuando': 'Se transmite urgencia, paso acelerado de las horas o cuenta regresiva.', 'cuando_no': 'No hay referencia al paso del tiempo.'},
    'Empresa en tarjeta': {'campos': ['inicial', 'nombre de la empresa', 'detalle o licitación'], 'cuando': 'Se nombra una empresa, contratista o sociedad comercial involucrada en la trama.', 'cuando_no': 'No se menciona ninguna empresa o entidad.'},
    'Contador de figuras': {'campos': ['FIGURAS', 'actual', 'total'], 'cuando': 'Se lleva la cuenta de cuántos personajes o puntos de una serie van apareciendo (ej. 4/10).', 'cuando_no': 'No es un conteo numerado.'},
    'Cabecera de serie': {'campos': ['canal o sección', 'pregunta o tema del episodio'], 'cuando': 'Al inicio de un bloque para dejar fijo arriba el título de la investigación.', 'cuando_no': 'Ya hay otro elemento en la parte superior.'},
    'Porcentaje grande que sube': {'campos': ['porcentaje', 'qué representa'], 'cuando': 'La voz da un porcentaje clave y explica qué grupo o fenómeno abarca.', 'cuando_no': 'La frase no contiene un porcentaje.'},
    'Zoom golpe': {'campos': [], 'cuando': 'Transición de acercamiento rápido para dar énfasis en un corte.', 'cuando_no': 'Es una pieza de transición de fondo, no un elemento de texto.'},
    'El fondo se encoge a tarjeta': {'campos': [], 'cuando': 'Transición donde el fondo pasa a ser una tarjeta polaroid sobre el nuevo plano.', 'cuando_no': 'Es una transición de fondo, no un elemento de texto.'},
    'Tarjeta que vuela de lado': {'campos': [], 'cuando': 'Transición con fotografía que entra volando lateralmente.', 'cuando_no': 'Es una transición de fondo, no un elemento de texto.'},
    'Paneo con desenfoque': {'campos': [], 'cuando': 'Transición de barrido horizontal rápido entre dos escenas.', 'cuando_no': 'Es una transición de fondo, no un elemento de texto.'},
    'Glitch / desenfoque entre tarjetas': {'campos': [], 'cuando': 'Transición con distorsión cromática tipo interferencia.', 'cuando_no': 'Es una transición de fondo, no un elemento de texto.'},
    'Destello blanco en el corte': {'campos': [], 'cuando': 'Transición de flash fotográfico blanco entre dos planos.', 'cuando_no': 'Es una transición de fondo, no un elemento de texto.'},
    'Empuje lento': {'campos': [], 'cuando': 'Movimiento continuo de acercamiento suave sobre el fondo.', 'cuando_no': 'Es un movimiento de fondo, no un elemento de texto.'},
    'Cambio de hoja de papel': {'campos': [], 'cuando': 'Transición de página de expediente que pasa de derecha a izquierda.', 'cuando_no': 'Es una transición de fondo, no un elemento de texto.'},
}
FICHAS_TODAS = {**FICHAS_LIBRERIA, **tanda1.FICHAS, **tanda2.FICHAS, **tanda3.FICHAS, **tanda4.FICHAS, **tanda5.FICHAS, **tanda6.FICHAS, **tanda7.FICHAS, **tanda8.FICHAS, **tanda9.FICHAS, **tanda10.FICHAS, **tanda11.FICHAS, **tanda12.FICHAS}
ORIGEN_FORMAS = {**tanda2.ORIGEN_POR_PIEZA, **tanda3.ORIGEN_POR_PIEZA, **tanda4.ORIGEN_POR_PIEZA, **tanda5.ORIGEN_POR_PIEZA, **tanda6.ORIGEN_POR_PIEZA, **tanda7.ORIGEN_POR_PIEZA, **tanda8.ORIGEN_POR_PIEZA, **tanda9.ORIGEN_POR_PIEZA, **tanda10.ORIGEN_POR_PIEZA, **tanda11.ORIGEN_POR_PIEZA, **tanda12.ORIGEN_POR_PIEZA}

SALIDA = os.path.join(AQ, 'elementos.json')
GRUPOS = {'Personas': 'personas', 'Cifras': 'cifras', 'Tiempo': 'tiempo', 'Documentos': 'documentos',
          'Marcas': 'marcas', 'Objetos': 'objetos', 'Pantallas': 'pantallas', 'Texto': 'texto',
          'Diagramas': 'diagramas', 'Movimientos': 'movimientos'}


def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


def partir(nombre):
    """'Nombre con rayita (roja)' -> ('Nombre con rayita', 'roja')"""
    m = re.match(r'^(.*?)\s*\((.*)\)\s*(\d*)$', nombre)
    if m: return m.group(1).strip(), (m.group(2) + (' ' + m.group(3) if m.group(3) else '')).strip()
    m = re.match(r'^(.*?)\s+(\d+)$', nombre)
    if m: return m.group(1).strip(), m.group(2)
    return nombre.strip(), 'unica'


# Las fichas se buscan por el nombre base de la familia (sin «(detalle)»), igual que en partir().
FICHAS_TODAS = {partir(k)[0]: v for k, v in FICHAS_TODAS.items()}


def main():
    viejo = {}
    if os.path.exists(SALIDA):
        viejo = {f['id']: f for f in json.load(open(SALIDA, encoding='utf-8'))['elementos']}
    fams = {}
    for i, (cat, nombre, _, _) in enumerate(PIEZAS):
        base_n, forma = partir(nombre)
        fid = slug(base_n)
        f = fams.setdefault(fid, {'id': fid, 'grupo': GRUPOS.get(cat, slug(cat)), 'nombre': base_n, 'formas': []})
        f['formas'].append({'forma': forma, 'pieza': i, 'origen': ORIGEN_FORMAS.get(nombre, '')})
    elementos = []
    for fid, f in fams.items():
        v = viejo.get(fid, {})
        elementos.append({
            **f,
            'campos': FICHAS_TODAS.get(f['nombre'], {}).get('campos') or v.get('campos', FICHAS_TODAS.get(f['nombre'], {}).get('campos', [])),            # p. ej. [{"id": "nombre", "tipo": "texto", "max": 24}]
            'cuando': FICHAS_TODAS.get(f['nombre'], {}).get('cuando') or v.get('cuando', FICHAS_TODAS.get(f['nombre'], {}).get('cuando', '')),            # regla para el director, leyendo la frase
            'cuando_no': FICHAS_TODAS.get(f['nombre'], {}).get('cuando_no') or v.get('cuando_no', FICHAS_TODAS.get(f['nombre'], {}).get('cuando_no', '')),
            'tamano': v.get('tamano'),                # {"w":..,"h":..} aproximado, para saber en que hueco cabe
            'origen': FICHAS_TODAS.get(f['nombre'], {}).get('origen') or v.get('origen', 'libreria-202'),
            'listo': v.get('listo', False),           # True cuando la familia ya recibe contenido real
        })
    json.dump({'catalogo': 'cipher-elementos', 'version': 1, 'piezas': len(PIEZAS), 'familias': len(elementos),
               'elementos': elementos}, open(SALIDA, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'{len(PIEZAS)} piezas -> {len(elementos)} familias en elementos.json')


if __name__ == '__main__':
    main()
