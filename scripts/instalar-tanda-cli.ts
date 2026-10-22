import os from 'node:os';
import path from 'node:path';
import { instalarTanda, revertirTanda, ErrorInstalacion } from '../src/main/visuals/instalar-tanda.ts';

const AYUDA = `
INSTALADOR DE TANDAS DE PLANTILLAS DE CIPHER

  node instalar-tanda-plantillas.cjs --tanda <carpeta> [opciones]     instala una tanda
  node instalar-tanda-plantillas.cjs --revertir [--userdata <carpeta>]  vuelve a la versión anterior

Instala la tanda como una VERSIÓN NUEVA junto a las plantillas que ya hay y la activa. No se
sobrescribe nada: la versión anterior queda intacta y --revertir devuelve el puntero.

Antes de tocar nada valida la tanda (estática + render de 4 casos por plantilla) y se niega si hay
errores. Después comprueba con la propia puerta de preparación de Cipher que TODAS las plantillas
quedan listas, y si no devuelve el puntero al instante.

Opciones:
  --tanda <carpeta>     la tanda: metadata/indice-plantillas.json, presets/ y packages/
  --userdata <carpeta>  datos de Cipher (por defecto %APPDATA%\\cipher-studio)
  --version <v>         nombre de la versión (por defecto AAAA-MM-DD.n)
  --sin-activar         deja la versión creada y probada, pero NO cambia el puntero
  --actualiza           permite que la tanda SUSTITUYA plantillas ya instaladas (mismo id)
  --ffmpeg <ruta>       ffmpeg (por defecto el de la versión activa)
  --paralelo <n>        renders simultáneos en la validación (3)
  --revertir            devuelve el puntero a la versión anterior

Por defecto una tanda solo AÑADE: si trae un id que ya existe, la instalación se para, porque
pisar una plantilla instalada cambia vídeos que ya la usan. --actualiza es la forma de pedir ese
cambio a propósito, y hay que escribirlo. No relaja nada más: la versión nueva se valida entera
igual, y si la puerta de Cipher no da listas TODAS las plantillas, el puntero vuelve solo.

Tras instalar: cierra y abre Cipher para que lea la versión nueva.
Código de salida: 0 bien · 1 no se instaló (nada cambió) · 2 uso incorrecto.
`;

function parsear(argv: string[]) {
  const o: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--revertir', '--sin-activar', '--actualiza', '--ayuda', '-h', '--help'].includes(a)) o[a.replace(/^-+/, '')] = true;
    else if (a.startsWith('--')) o[a.slice(2)] = argv[++i] ?? '';
  }
  return o;
}

async function main() {
  const o = parsear(process.argv.slice(2));
  if (o.ayuda || o.h || o.help) { console.log(AYUDA); return 0; }
  const userData = path.resolve(typeof o.userdata === 'string' && o.userdata ? o.userdata
    : process.env.APPDATA ? path.join(process.env.APPDATA, 'cipher-studio') : path.join(os.homedir(), '.config', 'cipher-studio'));
  try {
    if (o.revertir) {
      const r = await revertirTanda(userData);
      console.log(`\n✔ Puntero devuelto: ${r.desde} → ${r.restaurada}\n  Cierra y abre Cipher para que lea esa versión.`);
      return 0;
    }
    if (typeof o.tanda !== 'string' || !o.tanda) { console.log(AYUDA); return 2; }
    console.log(`\nBiblioteca: ${path.join(userData, 'visuals-library')}`);
    const r = await instalarTanda({ tanda: o.tanda, userData, version: typeof o.version === 'string' ? o.version : undefined,
      activar: !o['sin-activar'], actualiza: !!o.actualiza,
      ffmpeg: typeof o.ffmpeg === 'string' && o.ffmpeg ? o.ffmpeg : undefined,
      paralelo: typeof o.paralelo === 'string' ? Number(o.paralelo) || 3 : 3, alProgreso: m => console.log('  ▸ ' + m) });
    const lista = (ids: readonly string[]) => ids.length > 4 ? `${ids[0]}–${ids.at(-1)}` : ids.join(', ');
    console.log(`\n✔ Instalada la versión ${r.version}: ${r.total} plantillas en total.`);
    if (r.plantillasNuevas.length) console.log(`    ${r.plantillasNuevas.length} nuevas (${lista(r.plantillasNuevas)})`);
    // Lo sustituido se dice SIEMPRE y con nombre: es lo que puede cambiar vídeos que ya existen.
    if (r.plantillasSustituidas.length)
      console.log(`    ${r.plantillasSustituidas.length} SUSTITUIDAS (${lista(r.plantillasSustituidas)}), ${r.ficherosPisados.length} archivos reemplazados`);
    for (const p of r.pruebasDeContrato) console.log(`    ${p.ok ? '✔' : '✘'} contrato ${p.contrato} (${p.plantilla})`);
    if (r.activada) console.log(`  Puerta de Cipher: ${r.preparacion!.renderReadyCount}/${r.preparacion!.metadataCount} plantillas listas. VERSIÓN ACTIVA.`);
    else console.log('  NO activada (--sin-activar). Para activarla, vuelve a ejecutar sin esa opción.');
    for (const a of r.avisos) console.log('  ⚠ ' + a);
    if (r.activada) console.log('\n  Cierra y abre Cipher para que lea la versión nueva.\n  Para deshacerlo:  node instalar-tanda-plantillas.cjs --revertir');
    return 0;
  } catch (e) {
    if (e instanceof ErrorInstalacion) {
      console.error(`\n✘ ${e.message}  [${e.codigo}]`);
      for (const d of e.detalle.slice(0, 40)) console.error('    ' + d);
      console.error('\n  No se ha cambiado nada en la versión activa.');
      return 1;
    }
    throw e;
  }
}

main().then(c => process.exit(c), e => { console.error(e); process.exit(2); });
