# Reglas de transicion de camara (P1), compartidas por el director a mano y el automatico.
# Entre escenas no hay cortes secos sino un movimiento de camara. Excepciones:
#  - capitulo nuevo (entrada 'negro') -> transicion propia del capitulo (cierre de ojo, papel, tinta)
#  - si la escena que llega es una tarjeta de frase dramatica -> corte seco (es un golpe)
DURA = {'barrido': 0.45, 'bajada': 0.8, 'entrar': 0.6, 'alejar': 0.7, 'papel': 0.65, 'quemado': 0.9,
        'iris': 0.7, 'tinta': 0.8, 'destello': 0.4}
CICLO = {'cine': ['barrido', 'bajada', 'entrar', 'alejar', 'quemado', 'barrido'],
         'pizarra': ['alejar', 'barrido', 'entrar', 'barrido'],
         'crema': ['papel', 'barrido'],
         'drama': ['entrar', 'bajada', 'barrido', 'quemado'],
         'corcho': ['entrar', 'alejar', 'barrido', 'entrar', 'alejar'],   # detective: la camara viaja por el tablero
         'expediente': ['papel', 'barrido', 'entrar', 'papel', 'alejar']}  # expediente: se pasa de hoja
A_CAPITULO = {'pizarra': 'iris', 'crema': 'papel', 'drama': 'tinta', 'cine': 'quemado', 'corcho': 'quemado', 'expediente': 'papel'}


def familia(piel):
    """expediente-azul, expediente-carton... son la misma piel con otra hoja."""
    return 'expediente' if str(piel).startswith('expediente') else piel


def foco_de(esc, W=1920, H=1080):
    for c in esc['capas']:
        if c['tipo'] in ('tarjeta', 'recorte'):
            return [c['x'], c['y'] - (c.get('ancho', 400) * 0.6 if c['tipo'] == 'recorte' else 0)]
    return [W // 2, H // 2]


def asignar_transiciones(E, W=1920, H=1080):
    # los destinos del «alejar» van en proporcion al cuadro: en horizontal son los de siempre (1500,320 y 420,760)
    capitulo, n_en_cap = E[0]['piel'], 0
    destinos = [[round(W * 1500 / 1920), round(H * 320 / 1080)], [round(W * 420 / 1920), round(H * 760 / 1080)]]
    for i in range(len(E) - 1):
        a, b = E[i], E[i + 1]
        es_capitulo = False
        if b.get('entrada') == 'negro':
            tipo = A_CAPITULO.get(familia(b['piel']), 'iris')
            capitulo, n_en_cap = b['piel'], 0
            b['entrada'] = 'corte'
            a['salida'] = 'corte'
            es_capitulo = True
        elif b['receta'].startswith('R17') and b['piel'] == 'drama':
            tipo = 'corte'
        elif a.get('salida') == 'destello' or b.get('entrada') == 'destello':
            tipo = 'destello'
            a['salida'] = 'corte'
            b['entrada'] = 'corte'
        else:
            ciclo = CICLO.get(familia(capitulo) if familia(capitulo) in CICLO else familia(b['piel']), CICLO['cine'])
            tipo = ciclo[n_en_cap % len(ciclo)]
            n_en_cap += 1
        tr = {'tipo': tipo, 'capitulo': es_capitulo}
        if tipo != 'corte':
            tr['dura'] = DURA[tipo]
        if tipo == 'entrar':
            tr['foco'] = foco_de(a, W, H)
        if tipo == 'alejar':
            tr['destino'] = destinos[i % 2]
        if tipo == 'papel':
            tr['color'] = [236, 228, 210] if b['piel'] == 'crema' or familia(b['piel']) == 'expediente' else [196, 30, 36]
        if tipo == 'barrido':
            tr['sentido'] = 'izq' if i % 3 else 'der'
        a['transicion'] = tr
