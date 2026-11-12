/**
 * QUÉ VENTANA TIENE QUÉ PROYECTO (fase 1 de «varios vídeos a la vez»).
 *
 * Cipher recordaba UN proyecto para toda la app (`activeProjectPath` en `index.ts`): abrir otro
 * en cualquier sitio cancelaba el montaje del anterior y borraba su caché, y el guardado solo
 * aceptaba ese. Con dos ventanas, abrir un proyecto en la B mataría el vídeo de la A. Aquí cada
 * ventana lleva el suyo.
 *
 * Se apunta por el `id` del `webContents` de la ventana, que es lo que trae cada petición (IPC)
 * y que NO cambia al recargar la página (Ctrl+R): el proyecto sigue apuntado, igual que hoy.
 * La ventana oculta de los gráficos no se registra: no es una ventana de Cipher.
 *
 * Sin Electron dentro, para poder probarlo con `node --test` (tests/ventanas.cjs).
 */
import path from 'node:path';

/** El mismo proyecto aunque la ruta llegue con otras mayúsculas o barras (Windows no distingue). */
export const mismaCarpeta = (a: string, b: string): boolean => {
  const ra = path.resolve(a), rb = path.resolve(b);
  return process.platform === 'win32' ? ra.toLowerCase() === rb.toLowerCase() : ra === rb;
};

export type ResultadoFijar = { ok: true; anterior: string | null } | { ok: false; otraVentana: number };

export function crearRegistro<V>() {
  const ventanas = new Map<number, { ventana: V; proyecto: string | null }>();

  return {
    /** Una ventana nueva de Cipher, sin proyecto. */
    registrar(id: number, ventana: V): void { ventanas.set(id, { ventana, proyecto: null }); },
    /** La ventana se cierra: devuelve el proyecto que tenía, para limpiar sus temporales. */
    quitar(id: number): string | null {
      const v = ventanas.get(id);
      ventanas.delete(id);
      return v ? v.proyecto : null;
    },
    esDeCipher(id: number): boolean { return ventanas.has(id); },
    ventana(id: number): V | null { return ventanas.get(id)?.ventana ?? null; },
    proyectoDe(id: number): string | null { return ventanas.get(id)?.proyecto ?? null; },
    /**
     * Esta ventana abre `ruta` (o ninguno, con `null`). Un proyecto solo puede estar en UNA ventana:
     * si lo tiene otra, no se cambia nada y se dice cuál, para darle el foco. Si no, devuelve el
     * proyecto que tenía antes, que es el que hay que limpiar.
     */
    fijarProyecto(id: number, ruta: string | null): ResultadoFijar {
      const v = ventanas.get(id);
      if (!v) throw new Error('Esa ventana no es de Cipher.');
      if (ruta) for (const [otra, w] of ventanas)
        if (otra !== id && w.proyecto && mismaCarpeta(w.proyecto, ruta)) return { ok: false, otraVentana: otra };
      const anterior = v.proyecto;
      v.proyecto = ruta;
      return { ok: true, anterior };
    },
    /** Si alguna ventana tiene abierto `ruta`, se olvida (el proyecto se borró). Devuelve cuántas. */
    olvidarProyecto(ruta: string): number {
      let n = 0;
      for (const w of ventanas.values()) if (w.proyecto && mismaCarpeta(w.proyecto, ruta)) { w.proyecto = null; n++; }
      return n;
    },
    /** La ventana que tiene abierto `ruta`, o `null`. */
    ventanaConProyecto(ruta: string): number | null {
      for (const [id, w] of ventanas) if (w.proyecto && mismaCarpeta(w.proyecto, ruta)) return id;
      return null;
    },
    /** Las OTRAS ventanas que tienen un proyecto abierto (para no dejar «borrar todos»). */
    otrasConProyecto(id: number): number[] {
      return [...ventanas].filter(([otra, w]) => otra !== id && !!w.proyecto).map(([otra]) => otra);
    },
    /**
     * La primera ventana que se abrió y sigue viva (para darle el foco desde fuera). Se salta los
     * huecos sin ventana (`ventana` nula): ver SIN_VENTANA en `index.ts`.
     */
    primera(): V | null {
      for (const v of ventanas.values()) if (v.ventana) return v.ventana;
      return null;
    },
    cuantas(): number { return ventanas.size; },
    /** Las ventanas de verdad (sin los huecos sin ventana), en el orden en que se abrieron. */
    ids(): number[] { return [...ventanas].filter(([, w]) => !!w.ventana).map(([id]) => id); },
  };
}
