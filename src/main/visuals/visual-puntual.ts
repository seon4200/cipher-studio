import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createTestConfig, renderOne, resolveLibrary } from './demo';
import { buscarEnFuentes } from './fuentes-imagen';

export interface OpcionesVisualPuntual {
  userDataPath: string;
  projectPath: string;
  vertical: boolean;
  duracion: number;
  titulo: string;
  /** Si true (ej. en Pantalla Dividida), omite el título superior de la plantilla para no duplicar la cabecera. */
  sinTitulo?: boolean;
  rotulos?: string[];
  consultasImagenes: string[];
  plantillasUsadas?: Set<string>;
}

export interface ResultadoVisualPuntual {
  ok: boolean;
  rutaVideo?: string;
  plantillaId?: string;
  descripcionPlantilla?: string;
  imagenesUsadas?: number;
  error?: string;
}

const DOMINIOS_MARCA_AGUA = /(shutterstock|gettyimages|istockphoto|alamy|depositphotos|123rf|dreamstime|vecteezy|watermark)/i;

async function descargarImagenParaHueco(
  consulta: string,
  dirImgs: string,
  vertical: boolean,
  rutasYaUsadas: Set<string>,
): Promise<string | null> {
  const q = String(consulta || '').trim();
  if (q.length < 2) return null;
  const intentos = [q];
  const corta = q.split(/\s+/).slice(0, 2).join(' ');
  if (corta && corta !== q) intentos.push(corta);

  for (const termino of intentos) {
    try {
      const cands = await buscarEnFuentes(termino, ['web', 'wikimedia', 'pexels'], { vertical, limite: 8 });
      for (const c of cands) {
        const urls = [c.url, ...(c.alternativas || [])].filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u));
        for (const u of urls) {
          if (DOMINIOS_MARCA_AGUA.test(u)) continue;
          const hash = createHash('sha1').update(u).digest('hex').slice(0, 12);
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 10_000);
          try {
            const res = await fetch(u, {
              signal: ctrl.signal,
              headers: { 'User-Agent': 'CIPHER-Studio/1.0 (+https://cipher.local)' },
            });
            if (!res.ok) continue;
            const ct = String(res.headers.get('content-type') || '').toLowerCase();
            if (!ct.includes('image/')) continue;
            const buf = Buffer.from(await res.arrayBuffer());
            if (buf.length < 15_000 || buf.length > 15_000_000) continue;
            const ext = ct.includes('png') ? '.png' : ct.includes('webp') ? '.webp' : '.jpg';
            const destino = path.join(dirImgs, `vis-${hash}${ext}`);
            if (rutasYaUsadas.has(destino.toLowerCase())) continue;
            await fs.writeFile(destino, buf);
            rutasYaUsadas.add(destino.toLowerCase());
            return destino;
          } catch {
            // probar siguiente candidata
          } finally {
            clearTimeout(timer);
          }
        }
      }
    } catch {
      // probar siguiente intento
    }
  }
  return null;
}

/**
 * Renderiza UNA plantilla real de Visuales (con huecos de imagen obligatorios, sin repetir)
 * rellenada con imágenes reales buscadas en internet (Brave / Wikimedia / Pexels),
 * lista para reemplazar un clip concreto de `Video v1` sin rehacer todo el montaje.
 */
export async function renderizarVisualPuntualConImagenes(
  o: OpcionesVisualPuntual,
): Promise<ResultadoVisualPuntual> {
  try {
    const library = await resolveLibrary(o.userDataPath);
    const formato = o.vertical ? '9:16' : '16:9';
    const usadas = o.plantillasUsadas ?? new Set<string>();

    const candidatas = ((library.templates || []) as any[]).filter((t) => {
      if (!t?.enabled || !t?.selectionEligible) return false;
      if (t.format?.aspectRatio !== formato || t.format?.fps !== 30) return false;
      const slots: any[] = Array.isArray(t.imageSlots) ? t.imageSlots : [];
      if (slots.length === 0) return false;
      const editables: string[] = Array.isArray(t.editableFields)
        ? t.editableFields.map((e: any) => String(e?.path || ''))
        : [];
      if (editables.includes('values')) return false;
      return true;
    });

    if (!candidatas.length) {
      return { ok: false, error: `No hay plantillas de Visuales con imágenes para formato ${formato}.` };
    }

    // Priorizar plantillas NO usadas todavía en esta tanda (para que nunca se repitan)
    const frescas = candidatas.filter((t) => !usadas.has(String(t.id)));
    const pool = frescas.length > 0 ? frescas : candidatas;

    const nConsultas = Math.max(1, (o.consultasImagenes || []).filter((q) => q.trim()).length);
    // Ordenar dando prioridad a plantillas con 1-2 huecos que encajen con nuestras consultas
    const ordenadas = [...pool].sort((a, b) => {
      const sa = (a.imageSlots || []).length;
      const sb = (b.imageSlots || []).length;
      const da = Math.abs(sa - Math.min(2, nConsultas));
      const db = Math.abs(sb - Math.min(2, nConsultas));
      if (da !== db) return da - db;
      return Math.random() - 0.5;
    });

    const elegida = ordenadas[0];
    const tplId = String(elegida.id);
    const huecos: any[] = Array.isArray(elegida.imageSlots) ? elegida.imageSlots : [];

    const dirBase = path.join(o.projectPath, 'visuales-puntuales');
    const dirImgs = path.join(dirBase, 'imagenes');
    await fs.mkdir(dirImgs, { recursive: true });

    const consultas = (o.consultasImagenes || []).map((c) => String(c || '').trim()).filter(Boolean);
    if (!consultas.length) consultas.push(o.titulo || 'editorial photo dark');

    const rutasUsadasEnEsta = new Set<string>();
    const externas: Array<{ slot: string; file: string }> = [];
    for (let i = 0; i < huecos.length; i++) {
      const h = huecos[i];
      const q = consultas[i % consultas.length];
      const archivo = await descargarImagenParaHueco(q, dirImgs, o.vertical, rutasUsadasEnEsta);
      if (archivo) {
        externas.push({ slot: String(h.path), file: archivo });
      }
    }

    if (externas.length === 0) {
      return { ok: false, error: `No encontré imágenes limpias para la plantilla ${tplId} (${consultas.join(', ')}).` };
    }

    const duracion = Math.max(1.0, Math.min(15.0, Math.round(Number(o.duracion || 3.2) * 1000) / 1000));
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const configPath = path.join(dirBase, `cfg-${tplId}-${stamp}.json`);
    const clipPath = path.join(dirBase, `visual-${tplId}-${stamp}.mp4`);
    const prevPath = path.join(dirBase, `visual-${tplId}-${stamp}.jpg`);

    const tituloLimpio = o.sinTitulo ? '' : (String(o.titulo || '').trim().slice(0, 60) || 'Dato clave');
    const rotulos = Array.isArray(o.rotulos) && o.rotulos.length > 0
      ? o.rotulos.map((r) => String(r || '').trim().slice(0, 36)).filter(Boolean)
      : undefined;

    const codigos = huecos.map(() => null);
    const info = await createTestConfig(
      library,
      tplId,
      configPath,
      [],
      tituloLimpio,
      codigos,
      externas,
      duracion,
      rotulos,
    );

    await renderOne(library, info, clipPath, prevPath);
    usadas.add(tplId);

    return {
      ok: true,
      rutaVideo: clipPath,
      plantillaId: tplId,
      descripcionPlantilla: String(elegida.description || tplId),
      imagenesUsadas: externas.length,
    };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e) };
  }
}
