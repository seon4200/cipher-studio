/**
 * VIDEOS VIRALES DE YOUTUBE · el «diamante en bruto»: un video que crece mucho más que su canal.
 *
 * Usa la API oficial de YouTube (Data API v3) con YOUTUBE_API_KEY del .env. Es gratis con una
 * cuota diaria de 10.000 unidades; una consulta de este panel gasta 2 (videos.list + channels.list).
 * Sin clave, el panel explica cómo sacarla y no llama a nada.
 *
 * La vara es la del panel viejo, que John ya había aceptado:
 *   💎 diamante en bruto  → 8 h o menos y 8 veces o más las vistas medias del canal
 *   🔥 viral confirmado    → 6 veces o más
 *   📈 creciendo rápido    → 2,5 veces o más
 * Las vistas medias del canal = vistas totales / número de videos (la API no da más que eso).
 */
export type VideoViral = {
  id: string; titulo: string; canal: string; canalId: string; url: string; miniatura: string | null
  vistas: number; horas: number; mediaCanal: number | null; veces: number | null
  sello: 'diamante' | 'viral' | 'creciendo' | null; publicado: string
}

export function selloDe (horas: number, veces: number | null): VideoViral['sello'] {
  if (veces == null) return null
  if (horas <= 8 && veces >= 8) return 'diamante'
  if (veces >= 6) return 'viral'
  if (veces >= 2.5) return 'creciendo'
  return null
}

export async function videosEnTendencia (o: { apiKey?: string; region?: string; fetcher?: typeof fetch; ahora?: number } = {}): Promise<VideoViral[]> {
  const clave = o.apiKey ?? process.env.YOUTUBE_API_KEY
  if (!clave) throw Object.assign(new Error('Falta YOUTUBE_API_KEY en el .env de CIPHER'), { code: 'SIN_CLAVE' })
  const f = o.fetcher || fetch
  const region = o.region || 'MX'
  const pedir = async (url: string) => {
    const r = await f(url, { signal: AbortSignal.timeout(20_000) })
    const j: any = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error('YouTube respondió ' + r.status + ': ' + (j?.error?.message || ''))
    return j
  }
  const v = await pedir('https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&maxResults=50' +
    '&regionCode=' + encodeURIComponent(region) + '&key=' + encodeURIComponent(clave))
  const items: any[] = Array.isArray(v.items) ? v.items : []
  const canales = [...new Set(items.map(i => i?.snippet?.channelId).filter(Boolean))].slice(0, 50)
  const media = new Map<string, number>()
  if (canales.length) {
    const c = await pedir('https://www.googleapis.com/youtube/v3/channels?part=statistics&maxResults=50&id=' + canales.join(',') + '&key=' + encodeURIComponent(clave))
    for (const ch of (c.items || [])) {
      const vistas = Number(ch?.statistics?.viewCount), n = Number(ch?.statistics?.videoCount)
      if (vistas > 0 && n > 0) media.set(ch.id, vistas / n)
    }
  }
  const ahora = o.ahora ?? Date.now()
  return items.map(i => {
    const vistas = Number(i?.statistics?.viewCount || 0)
    const publicado = String(i?.snippet?.publishedAt || '')
    const horas = Math.max(0, (ahora - Date.parse(publicado)) / 3_600_000)
    const m = media.get(i?.snippet?.channelId) ?? null
    const veces = m ? +(vistas / m).toFixed(1) : null
    return {
      id: String(i.id), titulo: String(i?.snippet?.title || ''), canal: String(i?.snippet?.channelTitle || ''), canalId: String(i?.snippet?.channelId || ''),
      url: 'https://www.youtube.com/watch?v=' + encodeURIComponent(String(i.id)),
      miniatura: i?.snippet?.thumbnails?.high?.url || i?.snippet?.thumbnails?.medium?.url || null,
      vistas, horas: +horas.toFixed(1), mediaCanal: m ? Math.round(m) : null, veces, sello: selloDe(horas, veces), publicado
    }
  }).sort((a, b) => (b.veces ?? 0) - (a.veces ?? 0))
}
