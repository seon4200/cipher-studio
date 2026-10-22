import type { VerificacionImagenesInput, VerificacionImagenesResult } from '../../shared/image-verification';

type Verificador = (i: VerificacionImagenesInput) => Promise<VerificacionImagenesResult>;

/**
 * UN VERIFICADOR PRINCIPAL CON OTRO DE RESERVA.
 *
 * POR QUE EXISTE. El 22-10-2026 Google rechazo 5 de las 9 claves de Gemini y estrangulo las
 * vivas a 20-100 s por llamada: el stock entero dependia del humor de un solo proveedor. John
 * eligio "automatico con reserva": si hay DEEPSEEK_API_KEY el stock verifica con DeepSeek, y si
 * DeepSeek falla se sigue con Gemini solo, sin tocar nada en la interfaz.
 *
 * COMO DECIDE. Un fallo DEFINITIVO del principal -- clave rechazada o sin saldo (AUTH_FAILED,
 * USAGE_LIMIT) -- lo marca caido para el resto de la pasada: reintentarlo seria pagar un fallo
 * por llamada para nada. Un fallo PASAJERO (plazo vencido, red, respuesta ilegible) manda SOLO
 * esa llamada a la reserva y la siguiente vuelve a intentar el principal, que suele volver.
 *
 * Sin reserva, el error del principal se propaga tal cual: decidir que hacer con el es de
 * `verificadorSeguro`, no de aqui.
 */
export function verificadorConReserva(o: {
  principal: Verificador;
  reserva?: Verificador;
  /** Para contar en voz alta el cambio de verificador. Nunca lleva claves. */
  avisar?: (mensaje: string) => void;
  nombrePrincipal?: string;
  nombreReserva?: string;
}): Verificador {
  const nombreP = o.nombrePrincipal ?? 'el verificador principal';
  const nombreR = o.nombreReserva ?? 'el de reserva';
  let caido: string | null = null;
  let avisadoPasajero = false;
  return async input => {
    if (!caido) {
      try {
        return await o.principal(input);
      } catch (e) {
        if (!o.reserva) throw e;
        const codigo = String((e as { code?: unknown })?.code || '');
        const motivo = String((e as Error)?.message || e).slice(0, 120);
        // Sin prefijo "stock:": desde el 22-10-2026 este envoltorio sirve también a los
        // VISUALES, y cada llamador ya pone su contexto en su propio parte.
        if (codigo === 'AUTH_FAILED' || codigo === 'USAGE_LIMIT') {
          caido = motivo;
          o.avisar?.(`${nombreP} se cayó (${motivo}); se sigue verificando con ${nombreR}.`);
        } else if (!avisadoPasajero) {
          avisadoPasajero = true;
          o.avisar?.(`${nombreP} falló una llamada (${codigo || 'sin código'}); esa se mira con ${nombreR}.`);
        }
      }
    }
    return o.reserva!(input);
  };
}
