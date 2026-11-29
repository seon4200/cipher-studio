import { spawn } from 'node:child_process';
import os from 'node:os';

/**
 * CLAUDE SIN API: EL COMANDO `claude` DE LA PC (paso 1 de la ruta sin ChatGPT).
 *
 * Por qué existe. El director y el verificador de Claude hablan con la API de pago
 * (`ANTHROPIC_API_KEY`). John no quiere pagar API. Este adaptador ejecuta el comando `claude`
 * (Claude Code) que ya tiene su sesion iniciada, en modo impresion (`-p`), y devuelve el texto.
 *
 * Flags verificados en la documentacion de Claude Code: `-p`, `--model` (alias o id completo),
 * `--effort` (low, medium, high, xhigh, max; los niveles dependen del modelo) y
 * `--output-format json`. En modo `-p` se omite el dialogo de confianza del espacio de trabajo.
 *
 * Decisiones:
 *  - El mensaje de sistema va DENTRO de la entrada estandar, no como argumento. Asi no hay
 *    comillas ni espacios que escapar en Windows.
 *  - Se ejecuta desde una carpeta temporal, para no leer la configuracion del proyecto.
 *  - Nada aqui llama a la red por su cuenta: todo pasa por el comando `claude`.
 *
 * NO conectado todavia al montaje. Conectarlo es el paso siguiente, tras medir cuantas llamadas
 * usa un video de prueba contra el limite del plan.
 */

export const MODELO_CLAUDE_CLI_POR_DEFECTO = 'claude-haiku-5-5';
export const ESFUERZOS_CLAUDE_CLI = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export type EsfuerzoClaudeCli = typeof ESFUERZOS_CLAUDE_CLI[number];

export interface ResultadoEjecucion { stdout: string; stderr: string; code: number | null }
export type EjecutorClaudeCli = (args: string[], entrada: string, signal?: AbortSignal) => Promise<ResultadoEjecucion>;

export class ErrorClaudeCli extends Error {
  constructor(public readonly code: 'CLI_NO_INSTALADO' | 'CLI_FALLO' | 'CLI_SIN_SESION' | 'CLI_SALIDA_INVALIDA', message: string) {
    super(message);
    this.name = 'ErrorClaudeCli';
  }
}

export interface OpcionesClaudeCli {
  modelo?: string;
  esfuerzo?: EsfuerzoClaudeCli;
  /** Mensaje de sistema: se antepone a la entrada estandar. */
  sistema?: string;
  signal?: AbortSignal;
  /** Solo para pruebas: reemplaza la ejecucion real del comando. */
  ejecutar?: EjecutorClaudeCli;
}

/** Los argumentos que se pasan a `claude`. Sin el texto del mensaje, que va por la entrada estandar. */
export function argumentosClaudeCli(modelo: string, esfuerzo: EsfuerzoClaudeCli): string[] {
  if (!(ESFUERZOS_CLAUDE_CLI as readonly string[]).includes(esfuerzo))
    throw new ErrorClaudeCli('CLI_FALLO', `Esfuerzo no válido: ${esfuerzo}`);
  if (!/^[A-Za-z0-9._-]+$/.test(modelo))
    throw new ErrorClaudeCli('CLI_FALLO', `Nombre de modelo no válido: ${modelo}`);
  return ['-p', '--model', modelo, '--effort', esfuerzo, '--output-format', 'json'];
}

/**
 * Lee la salida JSON de `claude -p --output-format json` y devuelve el texto de la respuesta.
 * Un error del modelo o una respuesta vacia se tratan como fallo, nunca como texto valido.
 */
export function leerSalidaClaudeCli(stdout: string): string {
  let datos: any;
  try { datos = JSON.parse(stdout); }
  catch { throw new ErrorClaudeCli('CLI_SALIDA_INVALIDA', 'Claude Code devolvió algo que no es JSON.'); }
  if (datos?.is_error || datos?.terminal_reason === 'api_error') {
    const texto = String(datos?.result ?? '');
    if (/log(ged)? ?in|sign ?in|auth|credential|session|iniciar/i.test(texto))
      throw new ErrorClaudeCli('CLI_SIN_SESION', 'Claude Code no tiene sesión iniciada en esta PC. Ábrelo y entra con tu cuenta.');
    throw new ErrorClaudeCli('CLI_FALLO', texto || 'Claude Code terminó con error.');
  }
  if (typeof datos?.result !== 'string' || !datos.result.trim())
    throw new ErrorClaudeCli('CLI_SALIDA_INVALIDA', 'Claude Code no devolvió texto.');
  return datos.result;
}

/** Ejecucion real: lanza `claude` con la entrada por stdin y espera a que termine. */
export const ejecutarClaudeCliReal: EjecutorClaudeCli = (args, entrada, signal) => new Promise((resolve, reject) => {
  const hijo = spawn('claude', args, { cwd: os.tmpdir(), windowsHide: true, shell: process.platform === 'win32' });
  let stdout = '';
  let stderr = '';
  const parar = () => { hijo.kill(); reject(signal?.reason ?? new Error('Cancelado')); };
  if (signal?.aborted) return parar();
  signal?.addEventListener('abort', parar, { once: true });
  hijo.stdout.on('data', d => { stdout += d; });
  hijo.stderr.on('data', d => { stderr += d; });
  hijo.on('error', (error: NodeJS.ErrnoException) => {
    signal?.removeEventListener('abort', parar);
    if (error.code === 'ENOENT')
      reject(new ErrorClaudeCli('CLI_NO_INSTALADO', 'No encuentro el comando `claude`. Instala Claude Code en esta PC.'));
    else reject(error);
  });
  hijo.on('close', code => {
    signal?.removeEventListener('abort', parar);
    resolve({ stdout, stderr, code });
  });
  hijo.stdin.end(entrada, 'utf8');
});

/** Pide una respuesta de texto a Claude por el comando `claude` de la PC. */
export async function llamarClaudeCli(prompt: string, opciones: OpcionesClaudeCli = {}): Promise<string> {
  const args = argumentosClaudeCli(opciones.modelo ?? MODELO_CLAUDE_CLI_POR_DEFECTO, opciones.esfuerzo ?? 'medium');
  const entrada = opciones.sistema ? `${opciones.sistema}\n\n${prompt}` : prompt;
  const ejecutar = opciones.ejecutar ?? ejecutarClaudeCliReal;
  const r = await ejecutar(args, entrada, opciones.signal);
  if (r.code !== 0 && !r.stdout.trim())
    throw new ErrorClaudeCli('CLI_FALLO', (r.stderr || `Claude Code salió con código ${r.code}.`).trim().slice(0, 500));
  return leerSalidaClaudeCli(r.stdout);
}

/**
 * Un cliente con la misma forma que usa el director (`messages.stream(...).finalMessage()`), pero
 * que llama al comando `claude`. Así el director no cambia: solo cambia por dónde sale la llamada.
 * Activo con `CIPHER_CLAUDE_TRANSPORTE=cli` en el `.env`. El esfuerzo sale de `CIPHER_CLAUDE_ESFUERZO`.
 */
export function clienteClaudeCli(opciones: { ejecutar?: EjecutorClaudeCli } = {}) {
  return {
    stream(params: { model?: string; system?: string; messages: Array<{ content: unknown }> }, extra: { signal?: AbortSignal } = {}) {
      const prompt = params.messages.map(m => typeof m.content === 'string' ? m.content : JSON.stringify(m.content)).join('\n');
      const esfuerzo = (process.env.CIPHER_CLAUDE_ESFUERZO || 'medium') as EsfuerzoClaudeCli;
      const modelo = params.model || process.env.CIPHER_CLAUDE_MODELO_DIRECTOR || MODELO_CLAUDE_CLI_POR_DEFECTO;
      const pendiente = llamarClaudeCli(prompt, { modelo, esfuerzo, sistema: params.system, signal: extra.signal, ejecutar: opciones.ejecutar });
      return {
        async finalMessage() {
          const texto = await pendiente;
          return { id: undefined, model: modelo, stop_reason: 'end_turn', content: [{ type: 'text', text: texto }] };
        },
      };
    },
  };
}
