'use strict';
/**
 * PRUEBA UNA POR UNA LAS CUENTAS DE GEMINI DEL `.env` Y DICE CUAL SIRVE.
 *
 *     node scripts/probar-claves-gemini.cjs
 *
 * POR QUE. Con varias cuentas, una que no sirve no se nota: la aplicacion pasa a la siguiente y
 * sigue, que es justo lo que se quiere, pero entonces nadie se entera de que esa cuenta esta
 * muerta hasta que se acaban las demas. Esto lo dice de golpe y en diez segundos.
 *
 * NUNCA IMPRIME UNA CLAVE. Cada cuenta se identifica por su POSICION y por una huella corta
 * (sha256 recortado), que sirve para distinguirlas entre si sin revelarlas.
 *
 * La llamada es la mas barata que se puede hacer: una pregunta de una palabra, respuesta de un
 * token. Gasta cuota, pero una cantidad despreciable.
 */
const path = require('node:path');
const fs = require('node:fs');
const { createHash } = require('node:crypto');

const RAIZ = path.join(__dirname, '..');
const MODELO = process.env.CIPHER_GEMINI_MODELO_VISION || 'gemini-3.5-flash-lite';

/** Lee el `.env` sin depender de la aplicacion: este script se usa cuando algo ya va mal. */
function cargarEnv() {
  const f = path.join(RAIZ, '.env');
  if (!fs.existsSync(f)) return;
  for (const linea of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)$/.exec(linea);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].trim();
  }
}

const huella = k => createHash('sha256').update(k).digest('hex').slice(0, 8);

/** El mismo vocabulario que usa Cipher, para que el diagnostico aqui valga alli. */
function diagnostico(error) {
  const estado = typeof error?.status === 'number' ? error.status
    : typeof error?.code === 'number' ? error.code : 0;
  const m = String(error?.message ?? '').toLowerCase();
  if (estado === 401 || estado === 403 || /api key|permission|invalid/.test(m))
    return { marca: '✘', texto: 'RECHAZADA (clave inválida o sin permiso)' };
  if (estado === 429 || /quota|rate limit|resource.?exhausted/.test(m))
    return { marca: '◐', texto: 'SIN CRÉDITO AHORA (límite alcanzado)' };
  if (estado === 404 || /not found|unsupported model/.test(m))
    return { marca: '?', texto: 'el modelo ' + MODELO + ' no está disponible para esta cuenta' };
  if (estado >= 500) return { marca: '~', texto: 'Gemini devolvió un error temporal (' + estado + ')' };
  return { marca: '?', texto: String(error?.message ?? error).slice(0, 110) };
}

(async () => {
  cargarEnv();
  const { clavesGemini } = await cargar();
  const claves = clavesGemini(process.env);
  if (!claves.length) { console.error('No hay ninguna GEMINI_API_KEY en el .env'); process.exitCode = 2; return; }

  const { GoogleGenAI } = require('@google/genai');
  console.log(`\nProbando ${claves.length} cuentas de Gemini con ${MODELO}…\n`);
  const resumen = { ok: 0, sinCredito: 0, rechazada: 0, otro: 0 };

  for (const [i, clave] of claves.entries()) {
    const etiqueta = `  ${String(i + 1).padStart(2)} de ${claves.length}  (${huella(clave)})`;
    const comenzado = Date.now();
    try {
      const cliente = new GoogleGenAI({ apiKey: clave });
      const r = await cliente.interactions.create({ model: MODELO,
        input: [{ type: 'text', text: 'Responde solo con la palabra: listo' }],
        generation_config: { thinking_level: 'low' } });
      const texto = String(r?.output_text ?? '').trim().slice(0, 30);
      console.log(`${etiqueta}  ✔ sirve   ${Date.now() - comenzado} ms   respondió: ${JSON.stringify(texto)}`);
      resumen.ok++;
    } catch (error) {
      const d = diagnostico(error);
      console.log(`${etiqueta}  ${d.marca} ${d.texto}`);
      if (d.marca === '◐') resumen.sinCredito++;
      else if (d.marca === '✘') resumen.rechazada++;
      else resumen.otro++;
    }
  }

  console.log(`\n  sirven: ${resumen.ok}   sin crédito: ${resumen.sinCredito}   `
    + `rechazadas: ${resumen.rechazada}   otros: ${resumen.otro}\n`);
  if (!resumen.ok) {
    console.log('  Ninguna cuenta responde. Cipher no podrá dirigir ni verificar con Gemini.\n');
    process.exitCode = 1;
  }
})().catch(e => { console.error(e); process.exitCode = 1; });

/** `gemini-claves.ts` es TypeScript: se empaqueta al vuelo para no duplicar aqui su lectura. */
async function cargar() {
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cipher-claves-'));
  require('esbuild').buildSync({ entryPoints: [path.join(RAIZ, 'src/main/gemini-claves.ts')],
    bundle: true, platform: 'node', format: 'cjs', external: ['electron'], outfile: path.join(dir, 'c.cjs') });
  const m = require(path.join(dir, 'c.cjs'));
  process.on('exit', () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} });
  return m;
}
