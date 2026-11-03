import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

/**
 * UN HUECO DE FOTO QUE SE QUEDA VACIO DIBUJA UN ICONO, NO UN MARCO VACIO.
 *
 * POR QUE EXISTE. Cuando el director marca una escena como `foto` y la busqueda no encuentra
 * ninguna imagen que concuerde con la frase, el hueco se rellenaba con `_vacio.png` -- un PNG
 * transparente -- y en pantalla quedaba una tarjeta vacia. MEDIDO en dos pasadas reales: 8 de 26
 * escenas marcadas `foto` acabaron asi en una, y 7 de 22 en otra. Es el peor resultado posible:
 * ni foto ni dibujo, un agujero.
 *
 * COMO SE RESUELVE SIN TOCAR NINGUN MOTOR. Los tres motores (r01-r28, r29-r48 y la familia P)
 * pintan el hueco con un `drawImage` corriente sobre una tarjeta clara. Asi que no hace falta que
 * sepan nada de iconos: basta con escribir el icono COMO IMAGEN y meterlo en el hueco igual que se
 * metia el PNG transparente. Vale para las 60 plantillas, no cambia ningun `engineSHA256` y no
 * obliga a reinstalar la biblioteca.
 *
 * El catalogo y el dibujante se leen de la BIBLIOTECA INSTALADA, no del repositorio: es el mismo
 * codigo que usan los motores, asi que un icono se ve igual lo dibuje quien lo dibuje.
 */

/** Gris azulado oscuro: las tres familias pintan la tarjeta del hueco en tonos claros. */
const COLOR_POR_DEFECTO = '#39474e';
/** Lado del PNG. Cuadrado a proposito: no se sabe la forma del hueco hasta que lo pinta el motor. */
const LADO_PNG = 640;
/**
 * Cuanto del PNG ocupa el icono.
 *
 * Cuadrado dentro de un hueco alargado: con `contain` se ve entero y con `cover` se recorta por
 * los lados, asi que el icono tiene que caber en el circulo interior para sobrevivir a los dos.
 *
 * MEDIDO renderizando los tres motores: a 0,42 el icono se perdia dentro de las tarjetas anchas
 * (R31 tiene una de 700x580). A 0,55 llena bien y sigue sobreviviendo al recorte de `cover`, que
 * en el hueco mas estrecho (265x342) se come un 11% por cada lado. La familia P no se entera: su
 * motor recorta solo el margen transparente antes de dibujar.
 */
const PROPORCION = 0.55;

type Dibujante = (ctx: any, Path2D: any, catalogo: any, nombre: string, x: number, y: number,
  lado: number, opciones?: Record<string, unknown>) => boolean;

interface Herramientas { catalogo: any; dibujar: Dibujante; crearCanvas: any; Path2D: any }

const cache = new Map<string, Herramientas | null>();

/**
 * Busca el catalogo, el dibujante y el canvas dentro de la biblioteca activa.
 *
 * El catalogo viaja DENTRO de un paquete de plantillas (lo copia el instalador), asi que se busca
 * en todos: hoy lo lleva r29-r48 y manana puede llevarlo otro. Si no aparece se devuelve null y
 * quien llama vuelve al PNG transparente de siempre: esto AÑADE una salida, no sustituye a nada.
 */
async function herramientas(templateRoot: string): Promise<Herramientas | null> {
  if (cache.has(templateRoot)) return cache.get(templateRoot)!;
  let salida: Herramientas | null = null;
  try {
    const paquetes = await fs.readdir(path.join(templateRoot, 'packages'));
    for (const p of paquetes) {
      const dir = path.join(templateRoot, 'packages', p);
      const cat = path.join(dir, 'iconos.json');
      const dib = path.join(dir, 'dibujar-icono.js');
      if (!(await fs.stat(cat).catch(() => null)) || !(await fs.stat(dib).catch(() => null))) continue;
      const requerir = createRequire(path.join(dir, 'x.js'));
      const { dibujarIcono } = requerir(dib);
      const { createCanvas, Path2D } = requerir(path.join(templateRoot, 'node_modules', '@napi-rs', 'canvas'));
      if (typeof dibujarIcono !== 'function' || typeof createCanvas !== 'function' || !Path2D) continue;
      salida = { catalogo: JSON.parse(await fs.readFile(cat, 'utf8')), dibujar: dibujarIcono,
        crearCanvas: createCanvas, Path2D };
      break;
    }
  } catch { salida = null; }
  cache.set(templateRoot, salida);
  return salida;
}

/**
 * Escribe `nombre` como PNG cuadrado y transparente en `destino`, y dice si lo consiguio.
 *
 * Devuelve false cuando el nombre no esta en el catalogo, cuando la biblioteca no trae los iconos
 * o cuando algo falla al dibujar. En los tres casos quien llama debe seguir con lo de antes: un
 * hueco vacio es malo, pero romper el render de la escena entera es peor.
 *
 * El fichero se reutiliza si ya existe: el mismo icono sale en varias escenas del mismo video.
 */
export async function escribirIconoPng(o: {
  templateRoot: string; destino: string; nombre: string; color?: string;
}): Promise<boolean> {
  const nombre = String(o.nombre || '').trim();
  if (!nombre) return false;
  const h = await herramientas(o.templateRoot);
  if (!h) return false;
  if (await fs.stat(o.destino).catch(() => null)) return true;
  try {
    const lienzo = h.crearCanvas(LADO_PNG, LADO_PNG);
    const ctx = lienzo.getContext('2d');
    const lado = Math.round(LADO_PNG * PROPORCION);
    // `grosor` va en unidades del icono y se escala con el dibujo. Para un icono de 270 px el 2 de
    // lucide daria un trazo de 22 px, que a este tamaño se ve como un garabato grueso.
    const pintado = h.dibujar(ctx, h.Path2D, h.catalogo, nombre,
      (LADO_PNG - lado) / 2, (LADO_PNG - lado) / 2, lado,
      { color: o.color || COLOR_POR_DEFECTO, grosor: 1.1 });
    if (!pintado) return false;
    await fs.mkdir(path.dirname(o.destino), { recursive: true });
    await fs.writeFile(o.destino, lienzo.toBuffer('image/png'));
    return true;
  } catch { return false; }
}

/**
 * LOS NOMBRES QUE EL CATALOGO SABE DIBUJAR, para poder RECHAZAR los que no.
 *
 * `escribirIconoPng` ya devuelve false ante un nombre que no existe, y quien llama se queda con
 * el hueco vacio. Eso basta cuando el nombre lo escribio el director en su respuesta grande. No
 * basta cuando se PIDE un icono a proposito -- la red de la fase 4 --, porque ahi hay que poder
 * decir cuantos de los pedidos valieron, y un nombre inventado tiene que caer antes de escribirse
 * en el acta.
 *
 * MEDIDO el 02-11-2026 sobre 2064 nombres de 1987 escenas reales: el director acierta el 99,0 %,
 * y los 21 que falla son de dos clases -- palabras que no son objetos (`one`, `two`, `three`,
 * `four`, `five`, `road`) y nombres que suenan a lucide pero no lo son (`smartphones`,
 * `smartphone-check`, `mail-stack`, `pinecone`, `needle`, `spiral`, `nose`, `bacteria`).
 *
 * Devuelve el conjunto VACIO si la biblioteca no trae iconos, y entonces quien llama no puede
 * validar: es su decision si eso significa aceptar a ciegas o no pedir nada. Reusa la cache de
 * `herramientas`, asi que llamarla no cuesta una lectura de disco mas.
 */
export async function nombresDeIconos(templateRoot: string): Promise<ReadonlySet<string>> {
  const h = await herramientas(templateRoot);
  if (!h) return new Set<string>();
  const cat = h.catalogo || {};
  const nombres = new Set<string>();
  for (const n of Object.keys(cat.iconos || {})) nombres.add(n);
  // Los alias son nombres viejos de lucide que el dibujante resuelve solo (`alert-circle` ->
  // `circle-alert`), asi que valen igual: hay 205 y rechazarlos seria rechazar un acierto.
  for (const [a, destino] of Object.entries(cat.alias || {}))
    if (typeof destino === 'string' && (cat.iconos || {})[destino]) nombres.add(a);
  return nombres;
}

/**
 * EN QUE ORDEN SE GASTAN LOS ICONOS DEL DIRECTOR EN LOS HUECOS VACIOS.
 *
 * Una plantilla con hueco de foto no declara ranuras de icono -- ahi quien habla del tema es la
 * foto --, asi que no hay `funcion` que emparejar. Se usan los del director por orden de
 * importancia: primero de lo que habla la frase, luego lo que se le opone, y asi.
 *
 * Sin repetir: dos huecos con el mismo dibujo se leen como un fallo de montaje.
 */
export const ORDEN_FUNCIONES = ['sujeto', 'contrario', 'meta', 'opcion1', 'opcion2', 'opcion3'] as const;

export function iconosParaHuecos(cuantos: number, porFuncion?: Readonly<Record<string, string>>): string[] {
  if (!porFuncion || cuantos <= 0) return [];
  const vistos = new Set<string>();
  const salida: string[] = [];
  for (const f of ORDEN_FUNCIONES) {
    if (salida.length >= cuantos) break;
    const n = String(porFuncion[f] || '').trim();
    if (!n || vistos.has(n)) continue;
    vistos.add(n);
    salida.push(n);
  }
  return salida;
}
