/**
 * EL APARTADO DE SUBTITULOS. Vive en su propio fichero a proposito: main.tsx ya pasa de 8.000
 * lineas y esta pieza no tiene por que mezclarse con el resto.
 *
 * Son dos cosas separadas que se exportan desde aqui:
 *   - <CapaSubtitulos>  : lo que se ve ENCIMA del video. Un <canvas> a pantalla completa del
 *                         cuadro, que se dibuja con la MISMA funcion que usara la exportacion.
 *                         Arrastrarlo mueve el bloque entero, como en CapCut: no hay palabras
 *                         sueltas que se puedan mover por su cuenta, porque todo es un dibujo.
 *   - <PanelSubtitulos> : los mandos (estilo, color, posicion fina, de donde sale el texto).
 *
 * Por que un <canvas> y no texto HTML: porque asi el preview y el MP4 salen del mismo codigo.
 * Con HTML habria que mantener dos maquetaciones y se desincronizarian al primer ajuste.
 */

import React from 'react';
import {
  CONFIG_SUBTITULOS_POR_DEFECTO,
  ESTILOS_SUBTITULO,
  tamanoDeSubtitulos,
  TAMANO_MINIMO,
  TAMANO_MAXIMO,
  estiloEfectivo,
  subtitulosSoloSobreVideo,
  type ConfigSubtitulos,
  type EstiloSubtitulo,
  type SegmentoTranscrito,
} from '../../../shared/subtitulos-estilo';
import {
  agruparEnBloques,
  bloqueEn,
  elegirFuente,
  type BloqueSubtitulo,
  type FuenteDeTexto,
} from '../../../shared/subtitulos-bloques';
import { dibujarSubtitulo, type Ctx2D } from '../../../shared/dibujar-subtitulos';
import { sinSubtituloEn, tramosSinSubtitulo, type TramoSinSubtitulo } from '../../../shared/subtitulos-tramos';
export { tramosSinSubtitulo };
export type { TramoSinSubtitulo };
import { decidirAutomatico, aplicarAutomatico, type ClipDelMontaje, type DecisionAutomatica } from '../../../shared/subtitulos-auto';

export { decidirAutomatico, aplicarAutomatico };
export type { ClipDelMontaje, DecisionAutomatica };

export { CONFIG_SUBTITULOS_POR_DEFECTO };
export type { ConfigSubtitulos };

/** Prepara los bloques una sola vez por transcripcion: recortarlos en cada fotograma seria tonto. */
export function useBloquesSubtitulo(
  segmentosVoz: SegmentoTranscrito[] | undefined,
  segmentosOriginal: SegmentoTranscrito[] | undefined,
  estilo: EstiloSubtitulo,
): { bloques: BloqueSubtitulo[]; fuente: FuenteDeTexto } {
  return React.useMemo(() => {
    const fuente = elegirFuente(segmentosVoz, segmentosOriginal);
    const bloques = agruparEnBloques(fuente.segmentos, estilo.palabrasPorLinea, estilo.lineasALaVez);
    return { bloques, fuente };
  }, [segmentosVoz, segmentosOriginal, estilo.palabrasPorLinea, estilo.lineasALaVez]);
}

type CapaProps = {
  config: ConfigSubtitulos;
  onConfig: (c: ConfigSubtitulos) => void;
  bloques: BloqueSubtitulo[];
  tiempo: number;
  /**
   * El tiempo vivo, si quien llama lo tiene. `tiempo` solo se refresca 5 veces por segundo y la
   * aparicion palabra a palabra se veria a saltos de 200 ms; con la referencia se dibuja a 60.
   */
  tiempoRef?: { current: number };
  /** true mientras el apartado esta abierto: solo entonces se puede arrastrar. */
  editando: boolean;
  /**
   * Tramos del timeline donde no se pinta: visuales y Motion. Los mismos que calla el export,
   * para que el preview ensene lo que saldra. Ver `subtitulos-tramos.ts`.
   */
  ocultarEn?: TramoSinSubtitulo[];
};

/** A cuanto del centro se considera "centrado" y el bloque se engancha. En % del ancho. */
const IMAN_CENTRO = 1.5;

/**
 * EL CUADRO DE UBICACION. Aparece en cuanto se abre el apartado -- haya subtitulos o no, se
 * haya transcrito o no -- y es lo unico que hay que arrastrar. Antes solo se veia algo si en
 * ese segundo tocaba un subtitulo, asi que colocarlos era adivinar.
 *
 * Es del preview y NUNCA sale en el MP4: se dibuja en el canvas de la ventana, no en el de la
 * exportacion.
 */
function dibujarCuadroDeUbicacion(
  ctx: CanvasRenderingContext2D,
  lienzo: { ancho: number; alto: number },
  config: ConfigSubtitulos,
  estilo: EstiloSubtitulo,
  hayTexto: boolean,
): void {
  const escala = lienzo.ancho / 1080;
  // El cuadro mide lo que mide un subtitulo de dos lineas: lo que se coloca es lo que se vera.
  const alto = estilo.cuerpo * escala * estilo.interlinea * 2 + estilo.cuerpo * escala * 0.5;
  const ancho = lienzo.ancho * 0.82;
  const cx = (lienzo.ancho * config.x) / 100;
  const cy = (lienzo.alto * config.y) / 100;
  const x = cx - ancho / 2;
  const y = cy - alto / 2 - estilo.cuerpo * escala * 0.25;
  const centrado = Math.abs(config.x - 50) < IMAN_CENTRO;

  ctx.save();
  ctx.lineWidth = Math.max(1.5, lienzo.ancho / 300);

  // La vertical del centro del cuadro: verde cuando el bloque esta centrado.
  ctx.setLineDash(centrado ? [] : [6, 6]);
  ctx.strokeStyle = centrado ? 'rgba(52, 211, 153, 0.95)' : 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = Math.max(1, lienzo.ancho / 540);
  ctx.beginPath();
  ctx.moveTo(lienzo.ancho / 2, 0);
  ctx.lineTo(lienzo.ancho / 2, lienzo.alto);
  ctx.stroke();

  // La horizontal de la mitad del video.
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.moveTo(0, lienzo.alto / 2);
  ctx.lineTo(lienzo.ancho, lienzo.alto / 2);
  ctx.stroke();

  // El cuadro.
  ctx.setLineDash([9, 7]);
  ctx.lineWidth = Math.max(1.5, lienzo.ancho / 300);
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.95)';
  ctx.fillStyle = 'rgba(79, 70, 229, 0.10)';
  ctx.beginPath();
  ctx.rect(x, y, ancho, alto);
  ctx.fill();
  ctx.stroke();

  // El rotulo. Dentro cuando el cuadro esta vacio; encima cuando hay subtitulo, para no taparlo.
  const cuerpo = Math.max(11, Math.round(lienzo.ancho / 32));
  ctx.setLineDash([]);
  ctx.font = `700 ${cuerpo}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (!hayTexto) {
    ctx.fillStyle = 'rgba(224, 231, 255, 0.92)';
    ctx.fillText('Ubicación de títulos', cx, cy - cuerpo * 0.2);
    ctx.font = `500 ${Math.round(cuerpo * 0.78)}px system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(199, 210, 254, 0.7)';
    ctx.fillText('arrástralo donde quieras', cx, cy + cuerpo * 0.95);
  }

  // La cifra de la altura, siempre: es el dato para repetir la misma posicion en otro video.
  const etiqueta = `altura ${Math.round(config.y)} %${centrado ? ' · centrado' : ''}`;
  const pequeno = Math.max(10, Math.round(lienzo.ancho / 38));
  ctx.font = `600 ${pequeno}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  const anchoEt = ctx.measureText(etiqueta).width;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
  ctx.fillRect(x, y - pequeno - 10, anchoEt + 12, pequeno + 8);
  ctx.fillStyle = centrado ? 'rgba(52, 211, 153, 1)' : 'rgba(226, 232, 240, 1)';
  ctx.fillText(etiqueta, x + 6, y - 6);
  ctx.restore();
}

export function CapaSubtitulos({ config, onConfig, bloques, tiempo, tiempoRef, editando, ocultarEn }: CapaProps): React.JSX.Element | null {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const arrastre = React.useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);
  const medida = React.useRef({ ancho: 0, alto: 0 });

  // EL TAMAÑO SE LEE EN CADA FOTOGRAMA, no se guarda en un estado.
  //
  // Antes se medía una vez con un ResizeObserver y se guardaba en `useState`. Eso fallaba de dos
  // maneras distintas y las dos le costaron a John un cuadro vacío: si el efecto corría cuando
  // todavía no había <canvas> (subtítulos apagados), el lienzo nacía a 300x150 y no se volvía a
  // medir; y si corría mientras el preview estaba en mitad de su transición de tamaño, medía 0 y
  // se quedaba en 0. Leyendo `clientWidth` dentro del bucle no hay forma de quedarse con una
  // medida vieja: si el cuadro cambia de tamaño, el fotograma siguiente ya lo sabe.
  React.useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const estilo = estiloEfectivo(config);

    const pintar = (t: number) => {
      const dpr = window.devicePixelRatio || 1;
      const ancho = Math.round(canvas.clientWidth * dpr);
      const alto = Math.round(canvas.clientHeight * dpr);
      if (!ancho || !alto) return;
      if (medida.current.ancho !== ancho || medida.current.alto !== alto) {
        canvas.width = ancho;
        canvas.height = alto;
        medida.current = { ancho, alto };
      }
      ctx.clearRect(0, 0, ancho, alto);
      const lienzo = { ancho, alto };
      const bloque = config.activo && !sinSubtituloEn(ocultarEn, t) ? bloqueEn(bloques, t) : null;
      const hayTexto = dibujarSubtitulo(ctx as unknown as Ctx2D, lienzo, config, bloque, t);
      if (editando) dibujarCuadroDeUbicacion(ctx, lienzo, config, estilo, hayTexto);
    };

    // Siempre en bucle: así se repinta con el reloj, al cambiar el tamaño de la ventana y al
    // mover el cuadro, sin depender de que alguien avise.
    let vivo = true;
    let ultimo = -1;
    let anchoAnterior = -1;
    const bucle = () => {
      if (!vivo) return;
      const t = tiempoRef ? tiempoRef.current : tiempo;
      if (t !== ultimo || canvas.clientWidth !== anchoAnterior) {
        ultimo = t;
        anchoAnterior = canvas.clientWidth;
        pintar(t);
      }
      requestAnimationFrame(bucle);
    };
    pintar(tiempoRef ? tiempoRef.current : tiempo);
    bucle();
    return () => { vivo = false; };
  }, [config, bloques, tiempo, tiempoRef, editando, ocultarEn]);

  if (!config.activo && !editando) return null;

  const alArrastrar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!editando) return;
    (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
    arrastre.current = { x: e.clientX, y: e.clientY, cx: config.x, cy: config.y };
  };
  const alMover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const a = arrastre.current;
    const caja = ref.current;
    if (!a || !caja || !caja.clientWidth) return;
    // El bloque entero se mueve de una pieza: solo hay dos numeros que tocar.
    // Y mover a mano apaga lo automatico: donde John lo pone, se queda.
    let x = a.cx + ((e.clientX - a.x) / caja.clientWidth) * 100;
    const y = a.cy + ((e.clientY - a.y) / caja.clientHeight) * 100;
    // IMAN AL CENTRO: centrar a pulso un bloque es imposible, siempre queda a 49,3 o a 50,7 y
    // se nota. Cerca del centro se engancha exacto, y la guia se pone verde para avisar.
    if (Math.abs(x - 50) < IMAN_CENTRO) x = 50;
    onConfig({ ...config, x: Math.max(8, Math.min(92, x)), y: Math.max(8, Math.min(94, y)), auto: false });
  };
  const alSoltar = () => {
    arrastre.current = null;
  };

  return (
    <canvas
      ref={ref}
      onPointerDown={alArrastrar}
      onPointerMove={alMover}
      onPointerUp={alSoltar}
      onPointerCancel={alSoltar}
      className="absolute inset-0 z-20 h-full w-full"
      style={{ pointerEvents: editando ? 'auto' : 'none', cursor: editando ? 'move' : 'default', touchAction: 'none' }}
    />
  );
}

type PanelProps = {
  config: ConfigSubtitulos;
  onConfig: (c: ConfigSubtitulos) => void;
  fuente: FuenteDeTexto;
  totalBloques: number;
  onCerrar: () => void;
  /** Lanza Whisper sobre el vídeo de la biblioteca. Para los vídeos traídos de fuera. */
  onTranscribir?: () => void;
  transcribiendo?: boolean;
  /** Hay un vídeo que transcribir. Sin él, el botón no tendría sobre qué trabajar. */
  hayVideo?: boolean;
};

/**
 * EL PANEL, EN LO MINIMO. John lo dijo claro el 07-11: aqui solo tiene que haber crear los
 * subtitulos y elegir entre Blanco y Rojo. Todo lo demas -- la altura, el centrado, encenderlos,
 * de donde sale el texto -- lo decide el programa solo, y colocarlos se hace arrastrando el
 * cuadro sobre el video, no con deslizadores.
 */
export function PanelSubtitulos({
  config, onConfig, fuente, totalBloques, onCerrar, onTranscribir, transcribiendo, hayVideo,
}: PanelProps): React.JSX.Element {
  const sinTexto = fuente.origen === 'ninguna';

  return (
    <div className="absolute right-3 top-3 z-40 w-56 rounded-lg border border-slate-700 bg-[#1c1c1e]/95 p-3 text-[11px] text-slate-200 shadow-xl backdrop-blur">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="font-bold tracking-wide text-slate-100">SUBTÍTULOS</span>
        <button onClick={onCerrar} className="text-slate-400 transition-colors hover:text-slate-100" title="Cerrar">
          ✕
        </button>
      </div>

      {sinTexto ? (
        <button
          onClick={onTranscribir}
          disabled={!hayVideo || !onTranscribir || transcribiendo}
          className={`mb-2.5 w-full rounded px-2 py-2 font-semibold transition-colors ${
            !hayVideo || transcribiendo
              ? 'cursor-not-allowed bg-[#2a2a2c] text-slate-500'
              : 'cursor-pointer bg-indigo-600 text-white hover:bg-indigo-500'
          }`}
        >
          {transcribiendo
            ? 'Creando subtítulos…'
            : hayVideo
              ? 'Crear subtítulos'
              : 'Pon un vídeo primero'}
        </button>
      ) : (
        <div className="mb-2.5 rounded bg-[#2a2a2c] px-2 py-1.5 text-slate-400">
          <span className="font-semibold text-emerald-300">Subtítulos listos</span> · {totalBloques} bloques
        </div>
      )}

      {/* ENCENDER Y APAGAR A MANO (14-11-2026). Desde el 07-11 no habia interruptor: si habia texto,
          habia subtitulos. John pidio poder quitarlos y ponerlos el. Apagarlos aqui manda sobre lo
          automatico (`apagados`); encenderlos devuelve el mando al programa. No toca el estilo, el
          tamaño ni la posicion: al volver a encenderlos salen como estaban. */}
      <label className="mb-2.5 flex cursor-pointer items-center justify-between rounded bg-[#2a2a2c] px-2 py-1.5">
        <span className="font-semibold text-slate-200">Mostrar subtítulos</span>
        <input
          type="checkbox"
          className="h-3.5 w-3.5 accent-indigo-500"
          checked={config.apagados !== true}
          onChange={(e) => onConfig({ ...config, apagados: !e.target.checked, activo: e.target.checked })}
        />
      </label>

      <div className="mb-1 text-slate-400">Estilo</div>
      <div className="mb-2.5 flex gap-1.5">
        {Object.values(ESTILOS_SUBTITULO).map((e) => (
          <button
            key={e.id}
            onClick={() => onConfig({ ...config, estiloId: e.id, auto: false })}
            className={`flex-1 rounded border px-2 py-1.5 font-semibold transition-colors ${
              config.estiloId === e.id
                ? 'border-indigo-500 bg-indigo-500/15 text-indigo-200'
                : 'border-slate-700 bg-[#2a2a2c] text-slate-300 hover:border-slate-600'
            }`}
          >
            {e.nombre}
          </button>
        ))}
      </div>

      {/* EL TAMAÑO, A MANO (13-11-2026): John veia la letra muy grande y no habia donde cambiarla;
          pidio poder agrandarla y achicarla el. Una barra, con los botones de menos y mas para ir de
          punto en punto. No apaga lo automatico: el estilo y la altura se siguen eligiendo solos. */}
      <div className="mb-1 flex items-center justify-between text-slate-400">
        <span>Tamaño de la letra</span>
        <span className="font-mono text-slate-300">{tamanoDeSubtitulos(config)} %</span>
      </div>
      <div className="mb-2.5 flex items-center gap-1.5">
        <button
          title="Más pequeña"
          onClick={() => onConfig({ ...config, tamano: Math.max(TAMANO_MINIMO, tamanoDeSubtitulos(config) - 2) })}
          className="rounded border border-slate-700 bg-[#2a2a2c] px-2 py-0.5 font-semibold text-slate-300 hover:border-slate-600"
        >
          A−
        </button>
        <input
          type="range"
          min={TAMANO_MINIMO}
          max={TAMANO_MAXIMO}
          step={1}
          value={tamanoDeSubtitulos(config)}
          onChange={(e) => onConfig({ ...config, tamano: Number(e.target.value) })}
          className="h-1 flex-1 cursor-pointer accent-indigo-500"
        />
        <button
          title="Más grande"
          onClick={() => onConfig({ ...config, tamano: Math.min(TAMANO_MAXIMO, tamanoDeSubtitulos(config) + 2) })}
          className="rounded border border-slate-700 bg-[#2a2a2c] px-2 py-0.5 text-[13px] font-semibold text-slate-300 hover:border-slate-600"
        >
          A+
        </button>
      </div>

      {/* Las dos opciones que pidio John el 09-11: encima de visuales y Motion sobran (ya traen su
          rotulo). Marcada por defecto. No apaga lo automatico: es un si/no aparte, y la altura
          automatica se recalcula sola con ella. */}
      <label className="mb-2.5 flex cursor-pointer items-start gap-2 leading-snug text-slate-300">
        <input
          type="checkbox"
          className="mt-0.5 accent-indigo-500"
          checked={subtitulosSoloSobreVideo(config)}
          onChange={(e) => onConfig({ ...config, soloSobreVideo: e.target.checked })}
        />
        <span>
          Solo sobre original y stock
          <span className="block text-slate-500">No salen encima de visuales ni de Motion.</span>
        </span>
      </label>

      <div className="leading-snug text-slate-500">
        Arrastra el cuadro sobre el vídeo para colocarlos.
      </div>
    </div>
  );
}
