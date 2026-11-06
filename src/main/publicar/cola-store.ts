import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

/**
 * LA COLA GUARDADA EN DISCO.
 *
 * Hasta ahora la lista de lo que ibas a publicar vivía solo en la pantalla: al cerrar CIPHER
 * se perdía. Con veinte piezas preparadas eso duele, así que se guarda en la carpeta de datos
 * de usuario y se recupera al abrir el apartado.
 *
 * Aquí NO hay secretos: rutas de archivos y textos de posts. Los tokens siguen en su almacén
 * cifrado aparte, y en este fichero no entra ninguno — por eso es un JSON normal.
 */

export interface ArchivoGuardado {
  ruta: string;
  nombre: string;
  bytes: number;
  texto?: string;
  clave?: string;
  titulo?: string;
}

export interface ColaGuardada {
  version: 1;
  imagenes: ArchivoGuardado[];
  videos: ArchivoGuardado[];
  textoImagen: string;
  destino: string | null;
  cuandoImagen: 'ahora' | 'programar';
  cuandoVideo: 'ahora' | 'programar';
  fechaImagen: string;
  horaImagen: string;
  fechaVideo: string;
  horaVideo: string;
  cadaMinutos: number;
  titulosAuto: boolean;
  guardadaEn: string;
}

const LIMITE_BYTES = 2 * 1024 * 1024;

function ruta(userDataPath: string): string {
  return path.join(userDataPath, 'publicar', 'cola.json');
}

function limpiarArchivos(valor: unknown): ArchivoGuardado[] {
  if (!Array.isArray(valor)) return [];
  const salida: ArchivoGuardado[] = [];
  for (const a of valor.slice(0, 50)) {
    if (!a || typeof a.ruta !== 'string' || !a.ruta) continue;
    salida.push({
      ruta: a.ruta,
      nombre: typeof a.nombre === 'string' ? a.nombre : path.basename(a.ruta),
      bytes: Number.isFinite(Number(a.bytes)) ? Number(a.bytes) : 0,
      texto: typeof a.texto === 'string' ? a.texto : undefined,
      clave: typeof a.clave === 'string' ? a.clave : undefined,
      titulo: typeof a.titulo === 'string' ? a.titulo : undefined,
    });
  }
  return salida;
}

export async function guardarCola(userDataPath: string, cola: ColaGuardada): Promise<void> {
  const texto = JSON.stringify({ ...cola, version: 1, guardadaEn: new Date().toISOString() });
  if (texto.length > LIMITE_BYTES) throw new Error('La cola guardada es absurdamente grande.');

  const destino = ruta(userDataPath);
  await fs.mkdir(path.dirname(destino), { recursive: true });
  // Escritura atómica: si CIPHER se cierra a mitad, el fichero viejo sigue entero en vez de
  // quedarse a medias y no poder leerse.
  const temporal = destino + '.' + randomUUID() + '.tmp';
  try {
    await fs.writeFile(temporal, texto, { mode: 0o600, encoding: 'utf8' });
    await fs.rename(temporal, destino);
  } finally {
    await fs.rm(temporal, { force: true });
  }
}

/**
 * Lo guardado, quitando los archivos que ya no están en el disco.
 *
 * Que un archivo desaparezca es normal: se mueve, se borra, se limpia la carpeta. Lo que NO
 * vale es resucitar una cola con rutas muertas y que el envío falle una a una; se quitan y se
 * dice CUÁNTAS faltaban, que es distinto de quitarlas en silencio.
 */
export async function leerCola(userDataPath: string): Promise<{ cola: ColaGuardada | null; faltan: number }> {
  let crudo: string;
  try {
    crudo = await fs.readFile(ruta(userDataPath), 'utf8');
  } catch {
    return { cola: null, faltan: 0 };
  }

  let datos: any;
  try { datos = JSON.parse(crudo); } catch {
    return { cola: null, faltan: 0 };
  }
  if (!datos || datos.version !== 1) return { cola: null, faltan: 0 };

  const existe = async (a: ArchivoGuardado) => {
    try { return (await fs.stat(a.ruta)).isFile(); } catch { return false; }
  };

  const imagenesCrudas = limpiarArchivos(datos.imagenes);
  const videosCrudos = limpiarArchivos(datos.videos);
  const imagenes: ArchivoGuardado[] = [];
  const videos: ArchivoGuardado[] = [];
  let faltan = 0;

  for (const a of imagenesCrudas) { if (await existe(a)) imagenes.push(a); else faltan++; }
  for (const a of videosCrudos) { if (await existe(a)) videos.push(a); else faltan++; }

  return {
    cola: {
      version: 1,
      imagenes,
      videos,
      textoImagen: typeof datos.textoImagen === 'string' ? datos.textoImagen : '',
      destino: typeof datos.destino === 'string' ? datos.destino : null,
      cuandoImagen: datos.cuandoImagen === 'ahora' ? 'ahora' : 'programar',
      cuandoVideo: datos.cuandoVideo === 'ahora' ? 'ahora' : 'programar',
      fechaImagen: typeof datos.fechaImagen === 'string' ? datos.fechaImagen : '',
      horaImagen: typeof datos.horaImagen === 'string' ? datos.horaImagen : '',
      fechaVideo: typeof datos.fechaVideo === 'string' ? datos.fechaVideo : '',
      horaVideo: typeof datos.horaVideo === 'string' ? datos.horaVideo : '',
      cadaMinutos: Number.isFinite(Number(datos.cadaMinutos)) ? Number(datos.cadaMinutos) : 60,
      titulosAuto: datos.titulosAuto !== false,
      guardadaEn: typeof datos.guardadaEn === 'string' ? datos.guardadaEn : '',
    },
    faltan,
  };
}

export async function borrarCola(userDataPath: string): Promise<void> {
  await fs.rm(ruta(userDataPath), { force: true });
}
