import type { DirectorDecision, DirectorInput, ImageSearchPlan, VisualProposal } from '../../shared/director';
import { BuildFailure } from '../build/media';

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Validate every scene before allowing any decision into the saved plan. */
export function validateDirectorProposal(input: DirectorInput, proposal: unknown): DirectorDecision[] {
  if (!record(proposal) || !Array.isArray(proposal.scenes) ||
      proposal.scenes.length !== input.scenes.length)
    throw new BuildFailure('PLAN_RESPONSE', 'La respuesta del director tiene escenas ausentes o duplicadas.', true);

  const expected = new Set(input.scenes.map(scene => scene.id));
  const decisions = new Map<string, DirectorDecision>();
  for (const item of proposal.scenes) {
    if (!record(item) || typeof item.id !== 'string' || !expected.has(item.id) || decisions.has(item.id))
      throw new BuildFailure('PLAN_RESPONSE', 'La respuesta del director tiene IDs ajenos, ausentes o duplicados.', true);
    // ── LO QUE SE PUEDE ARREGLAR SE ARREGLA; SOLO SE RECHAZA LO QUE NO ───────────────────
    //
    // Esta comprobacion era un unico `if` gigante que tiraba EL VIDEO ENTERO -- las 35 o 50
    // escenas -- en cuanto una sola fallaba, y el mensaje no decia ni cual ni por que: "El
    // director devolvio una busqueda o intervalo invalido". MEDIDO: dos videos grandes
    // seguidos bloqueados asi (50 escenas con Gemini, 35 con ChatGPT), sin manera de saber
    // que escena lo provoco.
    //
    // La mayoria de esas faltas son de forma y no cuestan nada: dos consultas repetidas, una
    // tercera consulta de mas, un `visualIntent` largo, un `keyword` que no coincide con la
    // primera consulta. Arreglarlas NO es inventar nada -- no se añade contenido que el
    // director no escribiera, solo se quita lo sobrante --, mientras que tirar el video si
    // cuesta la pasada entera.
    //
    // Sigue siendo fatal lo que no se puede deducir sin inventar: una escena SIN ninguna
    // consulta y sin intencion, o un `sourceStart` que no es un numero. Y entonces el error
    // dice QUE escena y QUE regla, para poder mirarlo.
    const visualIntent = (typeof item.visualIntent === 'string' ? item.visualIntent.trim() : '').slice(0, 240);
    const searchQueries = Array.isArray(item.searchQueries) ? item.searchQueries :
      (typeof item.keyword === 'string' ? [item.keyword] : []);
    const vistas = new Set<string>();
    const queries = searchQueries
      .map(query => typeof query === 'string' ? query.trim().slice(0, 100) : '')
      .filter(query => {
        // Repetida (el director a veces escribe la misma dos veces) o vacia: se cae sola.
        const clave = query.toLocaleLowerCase();
        if (!query || vistas.has(clave)) return false;
        vistas.add(clave);
        return true;
      })
      .slice(0, 2);                                  // una tercera consulta sobra, no estorba
    // `keyword` es historico y debe ir SIEMPRE con la primera consulta: antes se rechazaba la
    // escena cuando el director mandaba uno distinto, y es dato derivable, no una decision.
    const sourceStart = typeof item.sourceStart === 'number' ? item.sourceStart : NaN;
    // UNA ESCENA SIN CONSULTAS DE STOCK ES VALIDA, Y ES LO NORMAL EN UN DIAGRAMA.
    //
    // `searchQueries` busca VIDEO de stock. Cuando el director marca la escena como
    // `diagrama` -- una cualidad, un proceso interno, una cifra -- no hay video de stock que
    // valga, y la propia instruccion le dice que deje la lista vacia. El stock ya sabe
    // convivir con eso: la deja "SIN plano" con su motivo y sigue con las demas.
    //
    // VISTO EN PANTALLA: "El director falló en la escena 4: la escena no trae ninguna consulta
    // utilizable", y con ella se cayeron las otras treinta y cuatro. El unico que lo prohibia
    // era este validador.
    const falta = !visualIntent ? 'la escena no trae `visualIntent`'
      : !Number.isFinite(sourceStart)
        ? '`sourceStart` no es un número: ' + JSON.stringify(item.sourceStart)
      // EL -1 ES UNA RESPUESTA VALIDA: significa "esta escena no corresponde a ningun
      // momento del video original". Hace falta porque al reescribir el guion se añaden
      // cosas que el original no trataba, y emparejarlas a la fuerza pondria un clip del
      // momento equivocado. Cualquier otro negativo sigue siendo un error.
      : (sourceStart < 0 && sourceStart !== -1)
        ? '`sourceStart` es negativo y no es -1: ' + sourceStart
      : '';
    if (falta)
      throw new BuildFailure('PLAN_RESPONSE',
        'El director falló en la escena "' + item.id + '": ' + falta + '.', true);
    const rawVisual = record(item.visualProposal) ? item.visualProposal : null;
    const stringList = (value: unknown, minimum: number, maximum: number): string[] | null => {
      if (!Array.isArray(value) || value.length < minimum || value.length > maximum ||
          value.some(text => typeof text !== 'string' || !text.trim() || text.trim().length > 140)) return null;
      return value.map(text => (text as string).trim());
    };
    const essentialElements = rawVisual ? stringList(rawVisual.essentialElements, 1, 3) : null;
    const optionalDetails = rawVisual ? stringList(rawVisual.optionalDetails, 0, 4) : null;
    const visualProposal = rawVisual && typeof rawVisual.idea === 'string' &&
      typeof rawVisual.visibleTarget === 'string' && (rawVisual.relation === 'literal' || rawVisual.relation === 'metaphorical') &&
      typeof rawVisual.rationale === 'string' && essentialElements && optionalDetails ? {
        idea: rawVisual.idea.trim(), visibleTarget: rawVisual.visibleTarget.trim(),
        relation: rawVisual.relation as VisualProposal['relation'], rationale: rawVisual.rationale.trim(),
        essentialElements, optionalDetails,
      } : null;
    if (!visualProposal || !visualProposal.idea || visualProposal.idea.length > 240 ||
        !visualProposal.visibleTarget || visualProposal.visibleTarget.length > 180 ||
        !visualProposal.rationale || visualProposal.rationale.length > 240)
      throw new BuildFailure('PLAN_RESPONSE', 'Falta una propuesta visual válida con elementos esenciales y detalles opcionales.', true);
    // ── LO QUE SE VE EN PANTALLA, ESCRITO POR QUIEN DIRIGE ──────────────────────────────
    //
    // Hasta ahora el titulo del clip era `visualIntent`, que es una INSTRUCCION ("Abrir con una
    // accion dificil...") y se renderizaba tal cual, y los rotulos eran los del preset: una
    // escena sobre ciclismo britanico salia rotulada FIJO / MOVIL / SMARTPHONE porque la
    // plantilla venia de un ejemplo sobre telefonos.
    //
    // Son OPCIONALES a proposito: un plan guardado antes de este campo debe seguir cargando, y
    // si el director no los manda se cae a lo de antes en vez de romper el video entero.
    const tituloCrudo = typeof item.onScreenTitle === 'string' ? item.onScreenTitle.trim() : '';
    const onScreenTitle = tituloCrudo && tituloCrudo.length <= 90 ? tituloCrudo : '';
    const rotulosCrudos = Array.isArray(item.onScreenLabels) ? item.onScreenLabels : [];
    const onScreenLabels = rotulosCrudos
      .filter((t: unknown): t is string => typeof t === 'string' && !!t.trim() && t.trim().length <= 24)
      .map((t: string) => t.trim())
      .slice(0, 6);
    // El pie es opcional y se descarta, no se rechaza, si no cumple: un pie malo no vale un plan
    // entero rechazado, y vacio es una respuesta correcta.
    const pieCrudo = typeof item.onScreenCaption === 'string' ? item.onScreenCaption.trim() : '';
    const onScreenCaption = pieCrudo && pieCrudo.length <= 70 ? pieCrudo : '';
    // ── LA BUSQUEDA DE IMAGENES PRECISAS (opcional) ─────────────────────────────────────
    //
    // Se NORMALIZA en vez de rechazar: una consulta de mas, repetida o demasiado larga no vale un
    // plan entero devuelto (cada devolucion es otra llamada al director). Se recortan a cuatro,
    // se quitan repetidas y vacias, y si no queda ninguna el campo simplemente no existe y la
    // escena busca con `searchQueries` como antes.
    const rawSearch = record(item.imageSearch) ? item.imageSearch : null;
    let imageSearch: ImageSearchPlan | undefined;
    if (rawSearch) {
      const vistas = new Set<string>();
      const consultas = (Array.isArray(rawSearch.queries) ? rawSearch.queries : [])
        .map((q: unknown) => typeof q === 'string' ? q.trim().replace(/\s+/g, ' ') : '')
        .filter((q: string) => q && q.length <= 100 && !vistas.has(q.toLocaleLowerCase()) && !!vistas.add(q.toLocaleLowerCase()))
        // DOS CONSULTAS, NO CUATRO. Cada consulta extra es un peldaño completo: buscar, bajar ocho
        // miniaturas y una llamada de vision, unos 20 s. MEDIDO sobre 589 peldaños de siete pasadas
        // reales: el 1º acerto 27 veces de 222 y el 2º 23 de 195 (12% cada uno), pero el 3º solo 7
        // de 172 (4%). Y ese tercero es el GENERICO -- la instruccion lo pedia "mas comun" --, que
        // es justo de donde salia el relleno sin relacion con la frase. Se corta aqui ademas de en
        // la instruccion, porque la respuesta del modelo nunca se da por buena sin comprobarla.
        .slice(0, 2);
      const mustShow = typeof rawSearch.mustShow === 'string' ? rawSearch.mustShow.trim().slice(0, 240) : '';
      // 'diagrama' = de esto no existe foto (un proceso, una idea, una metáfora). Es una decisión
      // EXPLÍCITA del director: cualquier otro valor, o ninguno, se trata como 'foto', que es lo
      // que hacía el sistema antes de este campo.
      const kind = rawSearch.kind === 'diagrama' ? 'diagrama' as const : 'foto' as const;
      // Con 'diagrama' las consultas sobran y no se guardan: si quedaran, el buscador las usaría.
      if (kind === 'diagrama') imageSearch = { queries: [], mustShow, kind };
      else if (consultas.length) imageSearch = { queries: consultas, mustShow, kind };
    }
    // ── ICONOS: CUATRO FUNCIONES, NO RANURAS ──────────────────────────────────────────────
    //
    // El director responde ANTES de que Jev elija plantilla, asi que todavia no existen las
    // ranuras y no puede rellenarlas por nombre. Lo que si puede contestar mirando solo la frase
    // son cuatro funciones -- de que habla, que se le opone, hacia donde va, que alternativas
    // nombra -- y cada ranura de cada plantilla declara cual le toca. Asi no hace falta una
    // segunda llamada al modelo: a 1.800 videos al mes, esa llamada se nota.
    //
    // Aqui solo se comprueba la FORMA del nombre. Que exista en el catalogo lo comprueba quien
    // dibuja, y un nombre que no esta no deja un agujero: se pinta la figura de siempre.
    const nombreIcono = (v: unknown) => {
      const s = typeof v === 'string' ? v.trim().toLowerCase() : '';
      // Los nombres de lucide son `graduation-cap`: minusculas, guiones y nada mas.
      return /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(s) && s.length <= 40 ? s : '';
    };
    const rawIcons = record(item.icons) ? item.icons : null;
    const icons: Record<string, string> = {};
    if (rawIcons) {
      for (const funcion of ['sujeto', 'contrario', 'meta'] as const) {
        const n = nombreIcono(rawIcons[funcion]);
        if (n) icons[funcion] = n;
      }
      // Tres como mucho: R48 es la unica plantilla con alternativas y tiene tres tarjetas.
      const opciones = (Array.isArray(rawIcons.opciones) ? rawIcons.opciones : [])
        .map(nombreIcono).filter(Boolean).slice(0, 3);
      opciones.forEach((n: string, i: number) => { icons['opcion' + (i + 1)] = n; });
    }
    // Whitelist fields: provider-supplied timing, category, paths, etc. cannot alter the plan.
    decisions.set(item.id, { id: item.id, visualIntent, visualProposal, searchQueries: queries,
      ...(imageSearch ? { imageSearch } : {}),
      ...(Object.keys(icons).length ? { icons } : {}),
      keyword: queries[0] ?? '', sourceStart, onScreenTitle, onScreenLabels, onScreenCaption });
  }
  return input.scenes.map(scene => decisions.get(scene.id)!);
}
