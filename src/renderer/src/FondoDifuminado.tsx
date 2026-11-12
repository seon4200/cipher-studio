import { useEffect, useRef } from 'react'

/**
 * EL RELLENO DIFUMINADO DETRÁS DEL VÍDEO RECORTADO, EN LA VISTA PREVIA (11-11-2026).
 *
 * John: «cuando le recorte, que se rellene con un difuminado del mismo vídeo… que no quede parte negra,
 * se rellena automáticamente». El export ya lo sabía hacer (`background: 'blur'` en `ajustes-video.ts`:
 * el mismo fotograma ampliado un 20 % y desenfocado); aquí se enseña lo mismo en el reproductor, para
 * que lo que se ve sea lo que sale.
 *
 * Es un lienzo pequeño (96 px de ancho) que copia el fotograma del vídeo unas 12 veces por segundo y se
 * estira con desenfoque: barato, y de un fondo desenfocado no se nota la baja resolución. Va DETRÁS del
 * vídeo, así que solo asoma donde el recorte o el zoom dejan hueco.
 */
export default function FondoDifuminado ({ video, activo }: { video: React.RefObject<HTMLVideoElement | null>; activo: boolean }) {
  const lienzo = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    if (!activo) return
    let vivo = true
    const pintar = () => {
      const v = video.current, c = lienzo.current
      if (!vivo || !v || !c || v.readyState < 2 || !v.videoWidth) return
      const caja = c.parentElement?.getBoundingClientRect() // la caja de fuera mide lo que el cuadro
      const W = 96, H = Math.max(2, Math.round(W * (caja && caja.width ? caja.height / caja.width : 16 / 9)))
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
      // Igual que `object-cover`: se llena el cuadro recortando lo que sobra del vídeo.
      const rv = v.videoWidth / v.videoHeight, rc = W / H
      const sw = rv > rc ? v.videoHeight * rc : v.videoWidth
      const sh = rv > rc ? v.videoHeight : v.videoWidth / rc
      try { c.getContext('2d')?.drawImage(v, (v.videoWidth - sw) / 2, (v.videoHeight - sh) / 2, sw, sh, 0, 0, W, H) } catch (e) { /* fotograma aún no listo */ }
    }
    pintar()
    const t = window.setInterval(pintar, 80)
    return () => { vivo = false; window.clearInterval(t) }
  }, [activo, video])
  if (!activo) return null
  // La caja de fuera recorta lo que el 20 % de más y el desenfoque sacarían del cuadro.
  return (
    <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
      <canvas ref={lienzo}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', filter: 'blur(14px)', transform: 'scale(1.2)' }} />
    </div>
  )
}
