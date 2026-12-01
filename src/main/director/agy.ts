import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/**
 * EL PROGRAMA OFICIAL DE ANTIGRAVITY (`agy`), LANZADO DESDE CIPHER.
 *
 * POR QUE EL PROGRAMA Y NO LA SESION. John paga una suscripcion de Antigravity y quiere dirigir
 * con sus modelos (decision del 20-11-2026: solo Gemini 4 Carbon e Hydrogen). Las condiciones de
 * Antigravity castigan a los programas de terceros que reutilizan su inicio de sesion (OAuth) --
 * hay cuentas suspendidas por eso --, asi que aqui NO se toca ninguna credencial: se lanza el
 * binario de Google tal cual, como lo lanzaria un script, y es el quien habla con sus servidores.
 * Una sola cuenta, la de John, y nunca se rota de cuenta.
 *
 * LO QUE SE SABE DE `agy` (paginas oficiales leidas el 20-11-2026, docs/cli/headless y reference):
 *
 *  - EL ENCARGO VA POR LA ENTRADA, NO EN LA LINEA DE ORDENES. `--input-format stream-json` lee
 *    lineas `{"event":"user","message":{"content":"..."}}` y exige `--output-format stream-json`.
 *    Las instrucciones del director ya son ~15.000 caracteres; con el guion y la transcripcion del
 *    original una parte pasa de los 32.767 que admite Windows en una linea de ordenes (y de los
 *    8.191 si `agy` fuera un .cmd). Por la entrada no hay tope ni comillas que escapar.
 *  - HAY QUE CERRAR LA ENTRADA. Con ella abierta `agy` se queda esperando para siempre (informes
 *    de mayo a julio de 2026 en Windows); al cerrarla termina el turno y sale.
 *  - LA SALIDA SON LINEAS JSON: `init`, varios `step_update` y un `result` final con la forma del
 *    sobre de `--output-format json`: status (SUCCESS, ERROR, CANCELED, INTERRUPTED, INVALID,
 *    WAITING, RUNNING), response, error, conversation_id, usage y, con `--json-schema`,
 *    structured_output (el `response` lleva lo mismo escrito como texto).
 *  - EN WINDOWS, `agy` ESCRIBIA 0 BYTES CUANDO SU SALIDA ERA UNA TUBERIA (incidencia 76, de la
 *    1.0.0 a la 1.0.16; cerrada como arreglada el 12-07-2026). Si vuelve a pasar se dice por su
 *    nombre en vez de fingir un "JSON invalido".
 *  - SIN PANTALLA, LO QUE PEDIRIA PERMISO SE DENIEGA y la ejecucion sigue. `--mode accept-edits`
 *    aprueba solo cambios de ficheros DENTRO del espacio de trabajo (las ordenes siguen pidiendo
 *    permiso, asi que se deniegan), y aqui el espacio es una carpeta temporal vacia que se borra
 *    al acabar: el agente no ve ni puede tocar nada de John.
 *    No se usa `plan` (antepone /plan y responde con un esquema "para aprobar", no con la
 *    respuesta) ni el modo por defecto sin pantalla, que es `auto` (ejecuta ordenes sin preguntar).
 */

export interface UsoAgy {
  readonly input_tokens?: number;
  readonly output_tokens?: number;
  readonly thinking_tokens?: number;
  readonly cache_read_tokens?: number;
  readonly total_tokens?: number;
}

export interface ResultadoAgy {
  /** El `status` del sobre final; vacio si el sobre no llego. */
  readonly estado: string;
  readonly respuesta: string;
  readonly estructurada?: unknown;
  readonly error: string;
  readonly conversacion?: string;
  readonly uso?: UsoAgy;
  readonly ms: number;
  readonly codigoSalida: number | null;
  readonly bytesSalida: number;
  /** Lo que `agy` escribio por su salida de errores, recortado y sin direcciones de correo. */
  readonly avisos: string;
  readonly cortadoPorTiempo: boolean;
}

export interface FalloAgy {
  readonly codigo: 'CREDENTIALS' | 'USAGE_LIMIT' | 'MODEL_UNAVAILABLE' | 'PROVIDER_BUSY' | 'PLAN_RESPONSE' | 'DIRECTOR_ERROR';
  readonly mensaje: string;
  readonly reintentable: boolean;
  /** `agy` no acepto el molde de respuesta (`--json-schema`): se puede repetir sin el. */
  readonly porEsquema?: boolean;
}

export const INSTALAR_AGY = 'irm https://antigravity.google/cli/install.ps1 | iex';

/** Donde puede estar `agy`, por orden: lo que diga CIPHER_AGY, la carpeta del instalador y el PATH. */
export function buscarAgy(entorno: NodeJS.ProcessEnv = process.env): string | null {
  const candidatos: string[] = [];
  if (entorno.CIPHER_AGY) candidatos.push(entorno.CIPHER_AGY);
  const nombres = process.platform === 'win32' ? ['agy.exe', 'agy.cmd', 'agy.bat'] : ['agy'];
  // La carpeta que dice la pagina de instalacion: C:\Users\<usuario>\AppData\Local\agy\bin.
  const local = entorno.LOCALAPPDATA || (entorno.USERPROFILE ? path.join(entorno.USERPROFILE, 'AppData', 'Local') : '');
  if (local) for (const n of nombres) candidatos.push(path.join(local, 'agy', 'bin', n));
  if (process.platform !== 'win32' && entorno.HOME) candidatos.push(path.join(entorno.HOME, '.local', 'bin', 'agy'));
  // El PATH se mira el ultimo: CIPHER puede haberse abierto ANTES de instalar `agy`, y entonces su
  // PATH no lo tiene aunque el de una terminal nueva si.
  for (const dir of String(entorno.PATH ?? entorno.Path ?? '').split(path.delimiter)) {
    const limpio = dir.trim().replace(/^"|"$/g, '');
    if (limpio) for (const n of nombres) candidatos.push(path.join(limpio, n));
  }
  for (const c of candidatos) {
    try { if (fs.statSync(c).isFile()) return c; } catch { /* el siguiente */ }
  }
  return null;
}

/** Quita colores de terminal y direcciones de correo, y recorta. Lo que se guarda o se enseña, nunca mas. */
export function limpiarAvisos(texto: string, tope = 600): string {
  return String(texto || '')
    .replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '')
    .replace(/\u001b\][^\u0007]*\u0007/g, '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[correo]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, tope);
}

function comillas(s: string): string {
  return /[\s"&|<>^()]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function lanzar(binario: string, args: readonly string[], cwd: string, entrada: 'pipe' | 'ignore'): ChildProcess {
  // Un .cmd no arranca desde Node sin pasar por la consola, y por la consola una ruta con espacios
  // ("C:\Users\John Benites\...") se parte en dos si no va entre comillas.
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(binario))
    return spawn(comillas(binario), args.map(comillas), { cwd, shell: true, windowsHide: true, stdio: [entrada, 'pipe', 'pipe'] });
  return spawn(binario, [...args], { cwd, shell: false, windowsHide: true, stdio: [entrada, 'pipe', 'pipe'] });
}

/** En Windows `kill()` solo para al proceso de arriba; `agy` puede tener hijos colgando de el. */
function parar(hijo: ChildProcess): void {
  if (hijo.exitCode !== null || hijo.pid === undefined) return;
  if (process.platform === 'win32') {
    try { spawn('taskkill', ['/pid', String(hijo.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' }).on('error', () => {}); }
    catch { /* se intenta con kill() */ }
  }
  try { hijo.kill(); } catch { /* ya no estaba */ }
}

/**
 * UNA PREGUNTA A `agy`, EN UNA CARPETA VACIA QUE SE BORRA AL ACABAR.
 *
 * Nunca lanza por lo que conteste `agy`: devuelve lo que paso y `falloDeAgy` lo traduce. Solo
 * lanza si el programa no se puede ni arrancar (ruta mala, permiso del sistema).
 */
export async function preguntarAgy(o: {
  binario: string;
  /** Para las pruebas: argumentos antes de los de `agy` (el guion de un `agy` falso). */
  argsPrevios?: readonly string[];
  modelo: string;
  prompt: string;
  /** Molde de la respuesta (JSON Schema). Se escribe en un fichero FUERA del espacio de trabajo. */
  esquema?: unknown;
  plazoMs: number;
  signal?: AbortSignal;
  _reintentoModelo?: boolean;
}): Promise<ResultadoAgy> {
  const raiz = await fsp.mkdtemp(path.join(os.tmpdir(), 'cipher-agy-'));
  const espacio = path.join(raiz, 'espacio');
  await fsp.mkdir(espacio);
  const minutos = Math.max(1, Math.ceil(o.plazoMs / 60_000));
  const args = [...(o.argsPrevios ?? []), '--input-format', 'stream-json', '--output-format', 'stream-json',
    '--model', o.modelo, '--mode', 'accept-edits', '--sandbox', '--disable-slash-commands',
    '--print-timeout', minutos + 'm'];
  if (o.esquema !== undefined) {
    const fichero = path.join(raiz, 'molde.json');
    await fsp.writeFile(fichero, JSON.stringify(o.esquema), 'utf8');
    args.push('--json-schema', fichero);
  }
  const inicio = Date.now();
  let resultado: ResultadoAgy;
  try {
    resultado = await new Promise<ResultadoAgy>((resolver, rechazar) => {
      let hijo: ChildProcess;
      try { hijo = lanzar(o.binario, args, espacio, 'pipe'); }
      catch (e) { rechazar(e); return; }
      let resto = '', bytes = 0, avisos = '', fin: any = null, conversacion: string | undefined;
      let cortado = false, hecho = false, gracia = false, codigo: number | null = null;
      const relojes: ReturnType<typeof setTimeout>[] = [];
      const leerLinea = (linea: string) => {
        const t = linea.trim();
        if (!t) return;
        let ev: any;
        try { ev = JSON.parse(t); } catch { return; }
        if (!ev || typeof ev !== 'object') return;
        if (typeof ev.conversation_id === 'string' && !conversacion) conversacion = ev.conversation_id;
        if (ev.event === 'result' && ev.result && typeof ev.result === 'object') fin = ev.result;
        // Si saliera el sobre de `--output-format json` en vez del flujo: misma forma, sin `event`.
        else if (ev.event === undefined && typeof ev.status === 'string') fin = ev;
        // CON EL SOBRE EN LA MANO NO SE ESPERA A QUE SE CIERRE TODO. Si algun hijo de `agy` se
        // queda vivo con la salida abierta, 'close' no llegaria nunca.
        if (fin && !gracia) { gracia = true; relojes.push(setTimeout(() => { parar(hijo); terminar(); }, 15_000)); }
      };
      const terminar = () => {
        if (hecho) return;
        hecho = true;
        relojes.forEach(clearTimeout);
        o.signal?.removeEventListener('abort', alAbortar);
        if (resto) { leerLinea(resto); resto = ''; }
        resolver({
          estado: typeof fin?.status === 'string' ? fin.status : '',
          respuesta: typeof fin?.response === 'string' ? fin.response : '',
          estructurada: fin?.structured_output ?? undefined,
          error: typeof fin?.error === 'string' ? fin.error : fin?.error ? JSON.stringify(fin.error) : '',
          conversacion: typeof fin?.conversation_id === 'string' ? fin.conversation_id : conversacion,
          uso: fin?.usage && typeof fin.usage === 'object' ? fin.usage : undefined,
          ms: Date.now() - inicio, codigoSalida: codigo, bytesSalida: bytes,
          avisos: limpiarAvisos(avisos), cortadoPorTiempo: cortado,
        });
      };
      const alAbortar = () => parar(hijo);
      o.signal?.addEventListener('abort', alAbortar, { once: true });
      // `--print-timeout` es el plazo de `agy`; este es el de ultimo recurso, por si el no lo cumple
      // (hay informes de que en modo sin pantalla a veces lo ignora).
      relojes.push(setTimeout(() => { cortado = true; parar(hijo); }, o.plazoMs + 30_000));
      hijo.stdout!.setEncoding('utf8');
      hijo.stdout!.on('data', (trozo: string) => {
        bytes += Buffer.byteLength(trozo);
        resto += trozo;
        let i: number;
        while ((i = resto.indexOf('\n')) >= 0) { leerLinea(resto.slice(0, i)); resto = resto.slice(i + 1); }
      });
      hijo.stderr!.setEncoding('utf8');
      hijo.stderr!.on('data', (t: string) => { if (avisos.length < 16_000) avisos += t; });
      hijo.on('error', e => { if (hecho) return; hecho = true; relojes.forEach(clearTimeout); o.signal?.removeEventListener('abort', alAbortar); rechazar(e); });
      hijo.on('exit', c => { codigo = c; relojes.push(setTimeout(terminar, 3_000)); });
      hijo.on('close', c => { if (codigo === null) codigo = c; terminar(); });
      hijo.stdin!.on('error', () => { /* si `agy` sale antes de leer, ya lo dira su salida */ });
      hijo.stdin!.end(JSON.stringify({ event: 'user', message: { content: o.prompt } }) + '\n', 'utf8');
    });
  } finally {
    await fsp.rm(raiz, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }).catch(() => {});
  }
  // Si el modelo guardado en un proyecto viejo no existe en la cuenta activa de `agy`,
  // reintentar automáticamente con un modelo válido de la cuenta (`gemini-4-hydrogen-medium`).
  if (!o._reintentoModelo && !o.argsPrevios?.length && resultado.estado !== 'SUCCESS') {
    const txt = (resultado.error + ' ' + resultado.avisos).toLowerCase();
    if (/invalid model|not recognized|not (found|available|supported)|available models/.test(txt)) {
      const respaldo = o.modelo === 'gemini-4-hydrogen-medium' ? 'gemini-3.8-flash-medium' : 'gemini-4-hydrogen-medium';
      return preguntarAgy({ ...o, modelo: respaldo, _reintentoModelo: true });
    }
  }
  return resultado;
}

/** Lo que salio mal, dicho para John; null si `agy` contesto bien. */
export function falloDeAgy(r: ResultadoAgy, nombreModelo: string): FalloAgy | null {
  if (r.estado === 'SUCCESS' && (r.respuesta.trim() || r.estructurada !== undefined)) return null;
  const texto = (r.error + ' ' + r.avisos).toLowerCase();
  if (r.cortadoPorTiempo)
    return { codigo: 'PROVIDER_BUSY', mensaje: `Antigravity no respondió a tiempo con ${nombreModelo}.`, reintentable: true };
  if (/authenticat|not signed in|sign.?in required|log.?in required|not logged in|unauthori[sz]ed/.test(texto))
    return { codigo: 'CREDENTIALS', reintentable: false,
      mensaje: 'Antigravity pide entrar con tu cuenta: abre una terminal, escribe agy, entra y vuelve a intentarlo.' };
  if (/resource.?exhausted|quota|rate.?limit|too many requests|\b429\b|usage limit|limit reached/.test(texto))
    return { codigo: 'USAGE_LIMIT', reintentable: true,
      mensaje: `Se acabó por ahora el cupo de ${nombreModelo} en tu suscripción de Antigravity. Espera un rato o elige el otro modelo.` };
  if (/invalid model|unknown model|model.{0,40}not (found|available|supported)|available models/.test(texto))
    return { codigo: 'MODEL_UNAVAILABLE', reintentable: false,
      mensaje: `Antigravity no ofrece ${nombreModelo} en tu cuenta. Elige el otro modelo.` };
  if (r.estado !== 'SUCCESS' && /schema/.test(texto))
    return { codigo: 'PLAN_RESPONSE', reintentable: true, porEsquema: true, mensaje: 'Antigravity no aceptó el molde de la respuesta.' };
  if (r.estado === 'SUCCESS')
    return { codigo: 'PLAN_RESPONSE', reintentable: true, mensaje: 'Antigravity terminó sin escribir la propuesta.' };
  if (!r.estado) {
    if (r.bytesSalida === 0 && r.codigoSalida === 0)
      return { codigo: 'DIRECTOR_ERROR', reintentable: false,
        mensaje: 'agy terminó sin escribir nada. Suele ser una versión vieja: vuelve a instalarlo con el mismo comando y prueba otra vez.' };
    return { codigo: 'DIRECTOR_ERROR', reintentable: true,
      mensaje: 'agy terminó sin dar la propuesta' + (r.codigoSalida !== null ? ` (código ${r.codigoSalida})` : '')
        + (r.avisos ? ': ' + r.avisos.slice(0, 160) : '.') };
  }
  if (/\b5\d\d\b|unavailable|overloaded|high demand|internal error|try again/.test(texto))
    return { codigo: 'PROVIDER_BUSY', reintentable: true, mensaje: 'Los servidores de Antigravity devolvieron un error temporal.' };
  return { codigo: 'DIRECTOR_ERROR', reintentable: r.estado !== 'INVALID',
    mensaje: `Antigravity terminó con estado ${r.estado}` + (r.error ? ': ' + limpiarAvisos(r.error, 160) : '.') };
}

/** `agy --version`, sin modelo ni cupo de por medio. */
export async function versionDeAgy(binario: string, argsPrevios: readonly string[] = []): Promise<string> {
  const espacio = await fsp.mkdtemp(path.join(os.tmpdir(), 'cipher-agy-v-'));
  try {
    return await new Promise<string>((resolver) => {
      let salida = '';
      let hijo: ChildProcess;
      try { hijo = lanzar(binario, [...argsPrevios, '--version'], espacio, 'ignore'); }
      catch { resolver(''); return; }
      const reloj = setTimeout(() => { parar(hijo); resolver(''); }, 20_000);
      hijo.stdout!.setEncoding('utf8');
      hijo.stdout!.on('data', (t: string) => { if (salida.length < 2000) salida += t; });
      hijo.stderr!.on('data', () => {});
      hijo.on('error', () => { clearTimeout(reloj); resolver(''); });
      hijo.on('close', () => {
        clearTimeout(reloj);
        resolver(limpiarAvisos(salida.split(/\r?\n/).find(l => l.trim()) || '', 80));
      });
    });
  } finally {
    await fsp.rm(espacio, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }).catch(() => {});
  }
}

export interface EstadoAgy {
  readonly encontrado: boolean;
  readonly binario?: string;
  readonly version?: string;
  /** Solo si se pidio probar: una pregunta de una palabra con el modelo elegido. */
  readonly probado?: boolean;
  readonly ok?: boolean;
  readonly ms?: number;
  readonly motivo?: string;
  readonly uso?: UsoAgy;
}

/** Anota una linea en el registro de llamadas. Nunca el encargo ni la respuesta: solo como fue. */
export async function anotarAgy(registro: string | undefined, linea: Record<string, unknown>): Promise<void> {
  if (!registro) return;
  try { await fsp.appendFile(registro, JSON.stringify({ cuando: new Date().toISOString(), ...linea }) + '\n', 'utf8'); }
  catch { /* el registro ayuda a medir; no puede tumbar la direccion */ }
}

/**
 * ¿ESTA `agy`, Y RESPONDE?
 *
 * Sin `probar` solo lo busca y pregunta su version, que no gasta cupo. Con `probar` le hace una
 * pregunta de una palabra con el modelo elegido, por EL MISMO camino que el director: si esto
 * responde, el director tambien puede; y si no, el motivo es el mismo que daria el director.
 */
export async function comprobarAgy(o: { modelo: string; nombreModelo?: string; probar?: boolean; binario?: string;
  argsPrevios?: readonly string[]; registro?: string; entorno?: NodeJS.ProcessEnv }): Promise<EstadoAgy> {
  const binario = o.binario ?? buscarAgy(o.entorno);
  if (!binario) return { encontrado: false,
    motivo: `No encuentro agy, el programa de Antigravity. Instálalo en PowerShell con: ${INSTALAR_AGY} y después escribe agy una vez para entrar con tu cuenta.` };
  const version = await versionDeAgy(binario, o.argsPrevios);
  if (!o.probar) return { encontrado: true, binario, version };
  const nombre = o.nombreModelo || o.modelo;
  const r = await preguntarAgy({ binario, argsPrevios: o.argsPrevios, modelo: o.modelo,
    prompt: 'Responde exactamente con la palabra: listo. Nada más. No uses herramientas.', plazoMs: 3 * 60_000 });
  const f = falloDeAgy(r, nombre);
  await anotarAgy(o.registro, { que: 'prueba', modelo: o.modelo, version, ms: r.ms, estado: r.estado,
    codigoSalida: r.codigoSalida, bytesSalida: r.bytesSalida, uso: r.uso, fallo: f?.codigo, avisos: r.avisos.slice(0, 300) });
  if (f) return { encontrado: true, binario, version, probado: true, ok: false, ms: r.ms, motivo: f.mensaje, uso: r.uso };
  return { encontrado: true, binario, version, probado: true, ok: true, ms: r.ms, uso: r.uso };
}
