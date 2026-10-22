import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

/**
 * VARIAS CUENTAS DE GEMINI, Y SE PASA SOLA A LA SIGUIENTE CUANDO UNA SE AGOTA.
 *
 * POR QUE EXISTE. El plan de John son 60 videos al dia, 1.800 al mes, y el nivel gratuito de
 * Gemini se agota mucho antes. Con una sola clave, el dia se para a medias: el director deja de
 * responder y el stock no puede verificar, asi que no es que salga peor, es que no sale.
 *
 * COMO SE USA. En el `.env`, una clave por cuenta:
 *
 *     GEMINI_API_KEY=...
 *     GEMINI_API_KEY_2=...
 *     GEMINI_API_KEY_3=...
 *
 * Tambien vale `GEMINI_API_KEYS` con varias separadas por comas. El orden es el de preferencia:
 * se gasta la primera hasta que dice basta.
 *
 * QUE CUENTA COMO "AGOTADA". Solo dos cosas, y las dos son de la CLAVE, no de la peticion:
 *   · el limite de uso (429, quota, resource exhausted) -- la cuenta no puede seguir ahora
 *   · la clave rechazada (401, 403, api key, permission) -- esa clave no sirve
 * Un modelo que no existe, un fallo de red o un JSON ilegible NO apartan la clave: cambiar de
 * cuenta no arreglaria ninguno de los tres, y gastaria claves buenas.
 *
 * EL APARTADO CADUCA. Un 429 de Gemini puede ser "has gastado el dia" o "vas muy rapido este
 * minuto", y por el mensaje no siempre se distinguen. Apartar para siempre una clave por ir
 * deprisa un minuto seria tirar una cuenta entera, asi que se aparta durante `DESCANSO_MS` y
 * vuelve a la rueda. Una clave invalida si se aparta del todo: esa no mejora esperando.
 *
 * NUNCA SE ESCRIBE UNA CLAVE. Ni en los avisos ni en los errores: se habla de "clave 2 de 3".
 */

/** Cuanto se aparta una clave que dijo que no puede mas. Vuelve sola pasado ese rato. */
const DESCANSO_MS = 15 * 60_000;

/** Por donde empieza la proxima llamada: el turno rota para no cargar siempre la misma cuenta. */
let siguienteClave = 0;

/** Fin del descanso por clave; `Infinity` cuando la clave no sirve y no va a servir. */
const apartadas = new Map<string, number>();

/**
 * EL APARTADO SOBREVIVE AL REINICIO.
 *
 * Sin esto, cerrar y abrir Cipher olvidaba que una cuenta estaba agotada y la primera peticion
 * del dia siguiente volvia a chocar contra ella. Con nueve cuentas eso son nueve choques antes de
 * acertar, cada uno con su espera.
 *
 * LO QUE SE GUARDA NO ES LA CLAVE, SINO SU HUELLA (sha256 recortado). Sirve para reconocerla
 * entre las demas y no sirve para nada mas: del fichero no se puede sacar ninguna clave.
 */
let ficheroRegistro: string | null = null;
let cargado = false;

/** Se llama una vez al arrancar. `null` vuelve al comportamiento de solo memoria. */
export function configurarRegistroClaves(fichero: string | null): void {
  ficheroRegistro = fichero;
  cargado = false;
}

const huellaDe = (clave: string) => createHash('sha256').update(clave).digest('hex').slice(0, 16);

function cargarRegistro(): void {
  if (cargado || !ficheroRegistro) return;
  cargado = true;
  try {
    const datos = JSON.parse(readFileSync(ficheroRegistro, 'utf8')) as Record<string, { hasta: number | null }>;
    for (const [huella, v] of Object.entries(datos || {})) {
      const hasta = v?.hasta === null ? Infinity : Number(v?.hasta);
      if (hasta === Infinity || (Number.isFinite(hasta) && hasta > Date.now())) apartadas.set('#' + huella, hasta);
    }
  } catch { /* no haberlo es lo normal la primera vez */ }
}

function guardarRegistro(claves: readonly string[]): void {
  if (!ficheroRegistro) return;
  try {
    const datos: Record<string, { hasta: number | null; desde: string }> = {};
    const ahora = new Date().toISOString();
    for (const c of claves) {
      const hasta = apartadas.get(c) ?? apartadas.get('#' + huellaDe(c));
      if (hasta !== undefined) datos[huellaDe(c)] = { hasta: hasta === Infinity ? null : hasta, desde: ahora };
    }
    writeFileSync(ficheroRegistro, JSON.stringify(datos, null, 2), 'utf8');
  } catch { /* que no se pueda escribir no puede tumbar una pasada */ }
}

/** Las claves del entorno, en orden de preferencia y sin repetir. */
export function clavesGemini(entorno: NodeJS.ProcessEnv = process.env): string[] {
  const crudas: string[] = [];
  const unica = entorno.GEMINI_API_KEY;
  if (unica) crudas.push(unica);
  // `GEMINI_API_KEY_2`, `_3`, … hasta que falte uno: un hueco en la numeracion es un despiste,
  // y seguir leyendo mas alla haria que una clave numerada muy arriba pareciera no existir.
  for (let i = 2; ; i++) {
    const v = entorno['GEMINI_API_KEY_' + i];
    if (!v) break;
    crudas.push(v);
  }
  for (const v of String(entorno.GEMINI_API_KEYS || '').split(',')) crudas.push(v);
  const vistas = new Set<string>();
  const salida: string[] = [];
  for (const c of crudas) {
    const k = c.trim();
    if (!k || vistas.has(k)) continue;
    vistas.add(k);
    salida.push(k);
  }
  return salida;
}

/** ¿Esta clave puede usarse ahora mismo? */
function disponible(clave: string, ahora: number): boolean {
  // La clave entera cuando el apartado es de esta sesion; su huella cuando viene del fichero.
  const hasta = apartadas.get(clave) ?? apartadas.get('#' + huellaDe(clave));
  if (hasta === undefined) return true;
  if (hasta === Infinity || hasta > ahora) return false;
  apartadas.delete(clave);                       // se le paso el descanso: vuelve a la rueda
  apartadas.delete('#' + huellaDe(clave));
  return true;
}

/** Codigos que significan "el problema es la CLAVE", no la peticion. */
export function culpaDeLaClave(codigo: string): boolean {
  return codigo === 'USAGE_LIMIT' || codigo === 'CREDENTIALS' || codigo === 'AUTH_FAILED';
}

/**
 * Llama a `tarea` con una clave disponible y, si esa clave se agota, repite con la siguiente.
 *
 * `codigoDe` traduce el error del proveedor al vocabulario de Cipher (`USAGE_LIMIT`,
 * `AUTH_FAILED`, …). Si el error no es culpa de la clave se propaga tal cual: reintentar con otra
 * cuenta no arregla un modelo inexistente ni un corte de red.
 *
 * Si se acaban las claves se lanza el ULTIMO error, no uno inventado: asi el mensaje que ve el
 * usuario sigue siendo el que dio Gemini.
 */
export async function conClaveGemini<T>(o: {
  codigoDe: (error: unknown) => string;
  tarea: (apiKey: string) => Promise<T>;
  avisar?: (mensaje: string) => void;
  entorno?: NodeJS.ProcessEnv;
  /**
   * Claves a usar EN LUGAR de las del entorno.
   *
   * Quien pasa un cliente ya construido -- las pruebas -- o una clave concreta no quiere que se
   * le cambie por otra a mitad: ahi no hay nada que rotar. Con una sola clave esto se comporta
   * igual que antes de que existiera este modulo.
   */
  clavesFijas?: string[];
}): Promise<T> {
  cargarRegistro();
  // Una clave FIJA no toca el estado compartido: ni consulta el registro de apartadas, ni escribe
  // en el, ni mueve el turno del grupo. Quien la pasa quiere ESA clave, cada vez -- y antes de
  // esto, un fallo de credenciales con una fija la marcaba "rechazada para siempre" en el registro
  // de las del entorno, y su llamada reseteaba la rotacion del grupo a la primera cuenta.
  const fijas = !!o.clavesFijas;
  const todas = o.clavesFijas ?? clavesGemini(o.entorno);
  if (!todas.length) throw Object.assign(new Error('Falta GEMINI_API_KEY en el entorno.'), { code: 'AUTH_FAILED' });
  const ahora = Date.now();
  const usables = fijas ? [...todas] : todas.filter(c => disponible(c, ahora));
  // ── CUANDO NO QUEDA NINGUNA DISPONIBLE ────────────────────────────────────────────────────
  //
  // Antes se probaba "la primera de todas", sin mirar COMO estaba apartada. MEDIDO en una
  // simulacion real con 5 claves rechazadas (401) y las vivas en pausa por 429: esa primera era
  // una rechazada, el 401 salia en 0,3 s, se escapaba como AUTH_FAILED y `verificadorSeguro` lo
  // trata como fatal: mataba el pase de stock ENTERO con una escena ya cubierta. En la pantalla,
  // "se omite el stock" y "Faltan 49,5 segundos".
  //
  // Una clave RECHAZADA no mejora nunca: no se vuelve a probar. Una EN PAUSA si: se elige la que
  // antes salga de su descanso -- es mejor intentarlo y que Gemini decida, que rendirse. Y si las
  // nueve estan rechazadas, se dice con todas sus letras, porque eso ya no lo arregla reintentar.
  const enPausa = todas
    .map(c => ({ c, hasta: apartadas.get(c) ?? apartadas.get('#' + huellaDe(c)) }))
    .filter(x => x.hasta !== undefined && x.hasta !== Infinity)
    .sort((x, y) => (x.hasta as number) - (y.hasta as number));
  if (!usables.length && !enPausa.length)
    throw Object.assign(new Error('Las ' + todas.length + ' cuentas de Gemini están rechazadas (401). '
      + 'Revisa en Google AI Studio si las claves siguen activas; reintentar no lo arregla.'), { code: 'AUTH_FAILED' });
  const libres = usables.length ? usables : [enPausa[0].c];

  // ── SE EMPIEZA POR UNA DISTINTA CADA VEZ ─────────────────────────────────────────────────
  //
  // Antes toda llamada empezaba por la MISMA clave, y solo se pasaba a la siguiente cuando esa
  // se agotaba. El limite de Gemini es POR CUENTA, asi que eso concentraba el trafico entero en
  // la primera: con nueve cuentas, el freno del verificador se reparte entre nueve (1.200 ms / 9
  // = 133 ms) dando por hecho que la carga va repartida, pero iba toda a una. Esa cuenta recibia
  // una peticion cada 133 ms cuando aguanta una cada 1.200.
  //
  // El resultado era un 429 tras otro, y cada uno duerme 2 s, 4 s y 6 s antes de rendirse. Con
  // los visuales y el stock a la vez -- dos verificadores, cada uno con su propio reloj -- la
  // presion se duplicaba sobre esa misma cuenta. MEDIDO: el pase de stock hizo 8 clips en 2 min
  // corriendo solo, y 2 clips en 7 min corriendo junto a los visuales.
  //
  // Con el turno rotatorio cada cuenta recibe una de cada nueve llamadas, que es justo el ritmo
  // para el que esta calculado el freno.
  const cola = libres.map((_, i) => libres[(siguienteClave + i) % libres.length]);
  if (!fijas) siguienteClave = (siguienteClave + 1) % libres.length;

  let ultimo: unknown;
  for (let i = 0; i < cola.length; i++) {
    try {
      return await o.tarea(cola[i]);
    } catch (error) {
      ultimo = error;
      const codigo = o.codigoDe(error);
      if (!culpaDeLaClave(codigo)) throw error;
      if (!fijas) {
        // La clave invalida no mejora esperando; la agotada, puede que si.
        apartadas.set(cola[i], codigo === 'USAGE_LIMIT' ? Date.now() + DESCANSO_MS : Infinity);
        guardarRegistro(todas);                  // la marca tiene que sobrevivir al reinicio
      }
      const queda = cola.length - i - 1;
      const motivo = codigo === 'USAGE_LIMIT' ? 'agotó su límite' : 'fue rechazada';
      o.avisar?.(queda
        ? `Gemini: la clave ${i + 1} de ${todas.length} ${motivo}; se pasa a la siguiente.`
        : `Gemini: la clave ${i + 1} de ${todas.length} ${motivo} y no quedan más disponibles.`);
    }
  }
  throw ultimo;
}

/** Para las pruebas: deja el registro de claves apartadas como estaba al arrancar. */
export function olvidarApartadas(): void {
  apartadas.clear();
  cargado = false;
  siguienteClave = 0;
}

/** El estado de cada cuenta, para enseñarlo o registrarlo. Nunca lleva la clave, solo su huella. */
export function estadoClaves(entorno: NodeJS.ProcessEnv = process.env): {
  posicion: number; huella: string; estado: 'disponible' | 'en pausa' | 'rechazada'; hasta: string | null;
}[] {
  cargarRegistro();
  const ahora = Date.now();
  return clavesGemini(entorno).map((c, i) => {
    const hasta = apartadas.get(c) ?? apartadas.get('#' + huellaDe(c));
    if (hasta === undefined || (hasta !== Infinity && hasta <= ahora))
      return { posicion: i + 1, huella: huellaDe(c).slice(0, 8), estado: 'disponible' as const, hasta: null };
    if (hasta === Infinity)
      return { posicion: i + 1, huella: huellaDe(c).slice(0, 8), estado: 'rechazada' as const, hasta: null };
    return { posicion: i + 1, huella: huellaDe(c).slice(0, 8), estado: 'en pausa' as const,
      hasta: new Date(hasta).toISOString() };
  });
}
