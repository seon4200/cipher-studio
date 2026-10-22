import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * EL STOCK ESPERA LAS CONSULTAS DEL DIRECTOR, PERO NO A CIEGAS.
 *
 * El stock y el director arrancan A LA VEZ: el director tarda de 30 s a varios minutos en
 * escribir las consultas, y el stock las vigila en `project-state.json` para arrancar en cuanto
 * existan. Dos fallos vivian aqui, los dos vistos en pasadas reales:
 *
 *   · EL TOPE ERA MAS CORTO QUE EL DIRECTOR. Se esperaba 8 minutos, pero el plazo legitimo del
 *     director es 420 s + 4 s/escena POR INTENTO, con reintentos y escalera de modelos hasta un
 *     tope de 20 min. VISTO EN VIVO: "[stock +480s] el director no dejó consultas a tiempo; se
 *     omite" -- el stock se rendia mientras el director seguia trabajando legitimamente.
 *   · CUANDO EL DIRECTOR MORIA, EL STOCK SEGUIA ESPERANDO. El renderer se entera del final del
 *     director ANTES de esperar al stock; sin forma de avisarle, el stock (y la mezcla entera
 *     detras) se quedaba los 8 minutos mirando un fichero que ya no iba a cambiar.
 *
 * De ahi las dos piezas: el tope por defecto cubre el del director con margen, y
 * `desistirDeConsultas` deja que quien SABE que ya no habra consultas corte la espera al
 * instante, con su motivo en el parte.
 */

/** Tope del director (20 min en `orchestrator.ts`) mas margen de arranque y escritura. */
export const ESPERA_CONSULTAS_MS = 20 * 60_000 + 2 * 60_000;

/** Esperas que alguien pidio cortar, por carpeta de proyecto. */
const desistidas = new Set<string>();

/** Corta la espera de `esperarConsultas` para ese proyecto: el director termino y no las dejo. */
export function desistirDeConsultas(projectPath: string): void {
  desistidas.add(path.resolve(projectPath));
}

export async function esperarConsultas(projectPath: string, maximoMs: number,
  avisar?: (m: string) => void): Promise<boolean> {
  const clave = path.resolve(projectPath);
  desistidas.delete(clave);                        // una espera nueva no hereda un corte viejo
  const hasta = Date.now() + maximoMs;
  const arrancado = Date.now();
  let avisadoHace = 0;
  for (;;) {
    try {
      const st = JSON.parse(await fs.readFile(path.join(projectPath, 'project-state.json'), 'utf8'));
      const hay = (st.visualsSelections || []).some((x: any) =>
        (x?.searchQueries || []).length || (x?.imageSearch?.queries || []).length);
      if (hay) return true;
    } catch { /* el proyecto puede estar escribiendose: se reintenta */ }
    if (desistidas.delete(clave)) {
      avisar?.('stock: el director terminó sin dejar consultas; no hay nada que esperar');
      return false;
    }
    if (Date.now() >= hasta) return false;
    // La espera habla cada minuto: una espera muda de veinte minutos es indistinguible de un
    // cuelgue, y eso ya costo diagnosticos equivocados.
    const llevado = Date.now() - arrancado;
    if (llevado - avisadoHace >= 60_000 || !avisadoHace) {
      avisadoHace = llevado || 1;
      avisar?.('stock: esperando a que el director escriba las consultas… ('
        + Math.round(llevado / 60_000) + ' min de ' + Math.round(maximoMs / 60_000) + ' como mucho)');
    }
    await new Promise(r => setTimeout(r, 2000));
  }
}
