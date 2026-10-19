/**
 * A QUE FAMILIA DE MOTOR PERTENECE UNA PLANTILLA, Y CON QUE CONTRATO SE PRUEBA.
 *
 * Antes esto se decidia por el NOMBRE DE LA CARPETA: `engine.includes('r01-r28')`. Funcionaba
 * mientras solo hubiera tres paquetes, pero tenia una consecuencia mala: cualquier paquete nuevo
 * con otro nombre se leia como contrato "unknown", no podia pasar nunca su prueba y, como la
 * puerta de preparacion es todo-o-nada (`renderReadyCount === metadataCount`), se ofrecian CERO
 * plantillas -- las 40 de hoy incluidas.
 *
 * Ahora manda lo que el indice YA declara: `implementation.configContract` ("r-scenes" o
 * "p-scenes"), que dice como se configura la escena, y el nombre del paquete, que identifica la
 * prueba de contrato. Un paquete nuevo (`r29-r48`) entra con su propia prueba sin tocar codigo.
 *
 * COMPATIBILIDAD: si el indice no trae `configContract`, se sigue reconociendo por el nombre de
 * las tres carpetas historicas, y los nombres de contrato son los mismos que ya estan escritos
 * en los `install-report.json` instalados (`p-scenes:p01-p10`, `p-scenes:p17-p35`,
 * `r-scenes:r01-r28`).
 */
export type ImplementacionDeMotor = { engine?: unknown; package?: unknown; configContract?: unknown };
export type FamiliaDeMotor = 'R' | 'P';

const CONTRATOS: Record<string, FamiliaDeMotor> = { 'r-scenes': 'R', 'p-scenes': 'P' };
// Un nombre de paquete forma parte del nombre del contrato: solo caracteres seguros.
const PAQUETE_SEGURO = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const HISTORICOS: [string, string][] = [
  ['p01-p10', 'p-scenes'], ['p17-p35', 'p-scenes'], ['r01-r28', 'r-scenes']];

function nombreDelPaquete(impl: ImplementacionDeMotor): string | null {
  const ruta = typeof impl.package === 'string' && impl.package ? impl.package
    : typeof impl.engine === 'string' ? impl.engine.split(/[\\/]/).slice(0, -1).join('/') : '';
  const nombre = ruta.split(/[\\/]/).filter(Boolean).pop() || '';
  return PAQUETE_SEGURO.test(nombre) ? nombre : null;
}

function contratoDeclarado(impl: ImplementacionDeMotor): string | null {
  if (typeof impl.configContract === 'string' && impl.configContract in CONTRATOS) return impl.configContract;
  // Respaldo historico: indices sin `configContract`, reconocidos por la carpeta.
  const motor = typeof impl.engine === 'string' ? impl.engine : '';
  return HISTORICOS.find(([carpeta]) => motor.includes(carpeta))?.[1] ?? null;
}

/** 'R' (escena `duration`, rutas en `images.clave`), 'P' (escena `end`, codigos en `images[n]`) o null si no se reconoce. */
export function familiaDeMotor(impl: ImplementacionDeMotor | null | undefined): FamiliaDeMotor | null {
  const contrato = impl ? contratoDeclarado(impl) : null;
  return contrato ? CONTRATOS[contrato] : null;
}

/** El nombre bajo el que se registra su prueba de contrato en `install-report.json`. */
export function contratoDeMotor(impl: ImplementacionDeMotor | null | undefined): string {
  if (!impl) return 'unknown';
  const contrato = contratoDeclarado(impl);
  const paquete = nombreDelPaquete(impl);
  if (contrato && paquete) return `${contrato}:${paquete}`;
  return `unknown:${typeof impl.engine === 'string' ? impl.engine : ''}`;
}
