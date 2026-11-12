/**
 * SIN VENTANAS NEGRAS (09-11-2026). John: «siempre que Cipher descarga imágenes o vídeos se abre
 * la terminal; me gustaría que no se viera, para que no me interrumpa lo que estoy haciendo».
 *
 * En Windows, un programa de consola (yt-dlp, ffmpeg, python, node...) lanzado desde una app de
 * ventanas como Electron abre SU PROPIA consola (con Windows 11, una ventana de Windows Terminal)
 * salvo que se le pida `windowsHide: true`. Cipher lanza ~45 programas desde muchos sitios y solo
 * 11 lo pedían.
 *
 * TRES FALLOS SEGUIDOS ANTES DE QUE FUNCIONARA, por eso está hecho así:
 *  1. Poner `windowsHide` sitio a sitio deja fuera el siguiente que se añada → se pone POR DEFECTO
 *     en todo `child_process`.
 *  2. Con `import * as cp`, el main compilado recibe una COPIA CONGELADA del módulo y el cambio
 *     fallaba en silencio → se cambia el módulo REAL (`require('child_process')`) y se avisa si no.
 *  3. Los NIETOS seguían abriendo ventana (medido: ffmpeg lanzado por el dibujante de una plantilla
 *     de Visuales, que corre en otro `electron.exe` en modo Node). Un proceso lanzado oculto NO tiene
 *     consola, así que cada programa de consola que lance él abre la suya → la orden de ocultarse
 *     tiene que HEREDARSE:
 *       - a los hijos Node/Electron, con `NODE_OPTIONS=--require <este código>`;
 *       - a los hijos Python, con un `sitecustomize.py` (vía PYTHONPATH) que lanza sus subprocesos
 *         con CREATE_NO_WINDOW.
 *     Y como los hijos cargan el mismo código, lo heredan también los nietos, bisnietos...
 *
 * Quien quiera ver una consola a propósito puede seguir pidiendo `windowsHide: false`.
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

/** El código que se carga en el main y en cada hijo Node. JavaScript puro, sin dependencias. */
export const CODIGO_NODE = String.raw`'use strict';
// Generado por CIPHER (src/main/ocultar-consolas.ts). No editar a mano: se reescribe al arrancar.
(function () {
  if (process.platform !== 'win32') return;
  var cp = require('child_process');
  var util = require('util');
  var path = require('path');
  var MARCA = Symbol.for('cipher.consolasOcultas');
  var ENVUELTA = Symbol.for('cipher.consolaOculta.envuelta');
  if (cp[MARCA]) return;
  // Con barras normales: dentro de NODE_OPTIONS las barras invertidas se pierden al leerlo y el
  // hijo no arrancaba («Cannot find module C:UsersJOHNBE~1...», medido el 09-11-2026).
  var AQUI = __filename.replace(/\\/g, '/');
  var DIR = path.dirname(__filename);
  function base(cmd) { return path.basename(String(cmd || '').replace(/^"|"$/g, '')).toLowerCase(); }
  function esNode(cmd) { var b = base(cmd); return b === 'node' || b === 'node.exe' || b === 'electron' || b === 'electron.exe' || String(cmd) === process.execPath; }
  function esPython(cmd) { return /^(python|pythonw|py)(\d+(\.\d+)?)?(\.exe)?$/.test(base(cmd)); }
  function primeraPalabra(linea) { var m = /^\s*(?:"([^"]+)"|(\S+))/.exec(String(linea || '')); return m ? (m[1] || m[2]) : ''; }
  function conEntorno(env, node, python) {
    env = Object.assign({}, env || process.env);
    if (node) {
      var no = env.NODE_OPTIONS || '';
      if (no.indexOf(AQUI) < 0) env.NODE_OPTIONS = (no + ' --require "' + AQUI + '"').trim();
    }
    if (python) {
      var pp = env.PYTHONPATH || '';
      if (pp.split(path.delimiter).indexOf(DIR) < 0) env.PYTHONPATH = DIR + (pp ? path.delimiter + pp : '');
    }
    return env;
  }
  function opciones(o, cmd, forzarNode) {
    var r = (o && typeof o === 'object' && !Array.isArray(o)) ? Object.assign({}, o) : {};
    if (r.windowsHide === undefined) r.windowsHide = true;
    var node = forzarNode || esNode(cmd), python = esPython(cmd);
    if (node || python) r.env = conEntorno(r.env, node, python);
    return r;
  }
  // (cmd, args?, opciones?, cb?) -> las opciones en su sitio, con windowsHide y la herencia.
  function normalizar(args, conArgs, forzarNode) {
    var a = Array.prototype.slice.call(args);
    var cmd = conArgs ? a[0] : primeraPalabra(a[0]);
    var i = 1;
    if (conArgs && Array.isArray(a[1])) i = 2;
    else if (conArgs && (a[1] === undefined || a[1] === null) && a.length > 2) i = 2;
    if (typeof a[i] === 'function' || i >= a.length) a.splice(i, 0, opciones(undefined, cmd, forzarNode));
    else a[i] = opciones(a[i], cmd, forzarNode);
    return a;
  }
  function envolver(nombre, conArgs, forzarNode) {
    var original = cp[nombre];
    if (typeof original !== 'function') return;
    var nueva = function () { return original.apply(this, normalizar(arguments, conArgs, forzarNode)); };
    nueva[ENVUELTA] = true;
    var custom = original[util.promisify.custom];
    if (custom) nueva[util.promisify.custom] = function () { return custom.apply(original, normalizar(arguments, conArgs, forzarNode)); };
    try { cp[nombre] = nueva; } catch (e) { /* de solo lectura */ }
  }
  envolver('spawn', true); envolver('spawnSync', true);
  envolver('execFile', true); envolver('execFileSync', true);
  envolver('fork', true, true);
  envolver('exec', false); envolver('execSync', false);
  try { cp[MARCA] = true; } catch (e) { /* nada */ }
  if (!(cp.spawn && cp.spawn[ENVUELTA])) console.warn('[consolas] AVISO: no se pudo ocultar las consolas en ' + process.pid);
  module.exports = { normalizar: normalizar, esNode: esNode, esPython: esPython };
})();
`;

/** Lo que carga Python antes de nada (vía PYTHONPATH): sus subprocesos, sin ventana. */
export const CODIGO_PY = String.raw`# Generado por CIPHER (src/main/ocultar-consolas.ts). No editar a mano: se reescribe al arrancar.
# Los subprocesos de Python se lanzan sin ventana de consola (CREATE_NO_WINDOW), salvo que pidan
# una consola nueva a propósito.
import os
if os.name == 'nt':
    try:
        import subprocess as _sp
        _SIN_VENTANA = 0x08000000
        _CONSOLA_NUEVA = 0x00000010
        _SEPARADO = 0x00000008
        _init_original = _sp.Popen.__init__
        def _init_oculto(self, *args, **kwargs):
            if len(args) < 13:
                fl = kwargs.get('creationflags', 0) or 0
                if not (fl & _CONSOLA_NUEVA or fl & _SEPARADO):
                    kwargs['creationflags'] = fl | _SIN_VENTANA
            _init_original(self, *args, **kwargs)
        _sp.Popen.__init__ = _init_oculto
    except Exception:
        pass
`;

/** Carpeta donde se dejan las dos piezas que heredan los hijos. Sin espacios no hace falta, pero se citan. */
export function carpetaPorDefecto(): string {
  return path.join(os.tmpdir(), 'cipher-consolas');
}

/** Escribe las dos piezas (solo si cambiaron) y aplica la de Node a ESTE proceso. */
export function instalarOcultarConsolas(dir: string = carpetaPorDefecto()): { dir: string; archivo: string } {
  fs.mkdirSync(dir, { recursive: true });
  const archivo = path.join(dir, 'ocultar-consolas.cjs');
  const py = path.join(dir, 'sitecustomize.py');
  const escribir = (ruta: string, texto: string) => {
    let actual = '';
    try { actual = fs.readFileSync(ruta, 'utf8'); } catch { /* no existe */ }
    if (actual !== texto) fs.writeFileSync(ruta, texto, 'utf8');
  };
  escribir(archivo, CODIGO_NODE);
  escribir(py, CODIGO_PY);
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  require(archivo);
  return { dir, archivo };
}

if (process.platform === 'win32') {
  try { instalarOcultarConsolas(); } catch (e: any) { console.warn('[consolas] AVISO: no se pudo instalar: ' + (e?.message || e)); }
}
