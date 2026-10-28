const fs = require("fs");
const D = "C:/graphify/_worktrees/cipher-visuales-20261014/plantillas/tanda-005";
const P = { blue: "#55b7ff", orange: "#ff955f", teal: "#41debc", gold: "#eebd44" };

const T = [
  { id:"R81", name:"El replanteo", family:"replanteo", acc:"orange",
    title:["Lo contaron","como un fracaso"],
    labels:["No lo consiguio en mil intentos","1000","Mil maneras que ya no hay que probar"],
    caption:"El mismo dato, leido al reves.",
    icons:{ sujeto:"user" }, images:["protagonista"] },

  { id:"R82", name:"Mas que A, es B", family:"redefinicion", acc:"teal",
    title:["Creiamos que era","una sola cosa"],
    labels:["Una tecnica","Una manera de pensar"],
    caption:"No era mentira: era insuficiente.",
    icons:{}, images:["fondo"] },

  { id:"R83", name:"Deja de X, empieza Y", family:"canje-imperativo", acc:"blue",
    title:["Cambia lo que","haces primero"],
    labels:["DEJA DE","EMPIEZA","Contar quien eres","Contar que esta en juego"],
    caption:"Lo unico que cambia es la orden.",
    icons:{}, images:["vieja","nueva"] },

  { id:"R84", name:"Lo que siempre vuelve", family:"recurrencia", acc:"gold",
    title:["Siempre hubo","algo igual"],
    labels:["Hace cien anos","Hace cincuenta","Hoy"],
    caption:"La misma marca, tramo tras tramo.",
    icons:{ marca:"flame" }, images:["ep1","ep2","ep3"] },

  { id:"R85", name:"El lugar senalado", family:"lugar-senalado", acc:"blue",
    title:["Todo empieza","en un sitio"],
    labels:["La cuenca del lago seco"],
    caption:"Donde ocurre, marcado en el campo.",
    icons:{ sitio:"map-pin" }, images:["lugar"] },

  { id:"R86", name:"La pantalla del aparato", family:"pantalla", acc:"teal",
    title:["Lo que ves","en la pantalla"],
    labels:["EL AVISO QUE SALE"],
    caption:"La interfaz, como sujeto.",
    icons:{ contenido:"layout-grid" }, images:["pantalla"] },

  { id:"R87", name:"El gesto sobre la pantalla", family:"gesto-pantalla", acc:"orange",
    title:["Un gesto","y nada mas"],
    labels:["PELLIZCAR PARA AMPLIAR"],
    caption:"Donde toca el dedo y hacia donde.",
    icons:{}, images:["pantalla"] },

  { id:"R88", name:"La rejilla con un cruce", family:"rejilla-cruce", acc:"blue",
    title:["Se cruzan","fila y columna"],
    labels:["EL PUNTO EXACTO"],
    caption:"Lo que importa es donde se cruzan.",
    icons:{ cruce:"crosshair" }, images:["cruce"] },

  { id:"R89", name:"Del caso al sistema", family:"caso-a-sistema", acc:"gold",
    title:["No era","un caso suelto"],
    labels:["UN CASO","EL SISTEMA ENTERO"],
    caption:"El plano se abre y aparece el conjunto.",
    icons:{ caso:"file" }, images:["caso","conjunto"] },

  { id:"R90", name:"Ya esta en todas partes", family:"ubicuidad", acc:"teal",
    title:["Dejo de ser","una novedad"],
    labels:["EN CASI TODAS","SOLO 2 SIN ELLO"],
    caption:"Lo raro ya es el que no lo lleva.",
    icons:{ cosa:"lock" }, images:["muestra"] },

  { id:"R91", name:"Lo cerrado que se abre", family:"acceso-abierto", acc:"teal",
    title:["La puerta","se abrio"],
    labels:["ANTES: HABIA QUE PAGAR","AHORA: ENTRA CUALQUIERA"],
    caption:"La condicion desaparece.",
    icons:{ quien:"user", fondo:"book-open" }, images:["detras"] },

  { id:"R92", name:"El precio que alcanza", family:"precio", acc:"gold",
    title:["Lo que llega","a valer"],
    labels:["MILLONES","LO QUE SE PAGA POR UNA SOLA"],
    caption:"La cifra la pone el rotulo.",
    icons:{ cosa:"cpu" }, images:["objeto"] },

  { id:"R93", name:"De la comodidad a la accion", family:"comodidad-accion", acc:"orange",
    title:["Pensarlo","no es hacerlo"],
    labels:["PENSARLO","HACERLO"],
    caption:"El umbral, y quien lo cruza.",
    icons:{ quien:"user" }, images:["quieto","enmarcha"] },

  { id:"R94", name:"El engano en pasos", family:"engano-pasos", acc:"orange",
    title:["Pidio algo","y se lo dieron"],
    labels:["PIDE EL CODIGO","LO DICTA","ENTRA EN LA CUENTA","Nunca dijo para que era"],
    caption:"Lo que no se dijo va aparte.",
    icons:{ p1:"phone", p2:"key", p3:"log-in" }, images:["pide","entrega","oculto"] },

  { id:"R95", name:"Lo que esta prohibido", family:"prohibicion", acc:"orange",
    title:["Esto no","puede ir"],
    labels:["NO VA EN LA BODEGA","Salvo autorizacion expresa"],
    caption:"La norma, y su excepcion si la hay.",
    icons:{ cosa:"battery" }, images:["objeto"] },

  { id:"R96", name:"El tramite resuelto", family:"tramite-resuelto", acc:"blue",
    title:["Alguien","lo decidio"],
    labels:["Queda resuelto"],
    caption:"El sello cierra el asunto.",
    icons:{ sujeto:"user" }, images:["sujeto"] },

  { id:"R97", name:"Varias cosas a la vez", family:"simultaneidad", acc:"teal",
    title:["Todo a la vez","no por turnos"],
    labels:["Transcribir","Ordenar capitulos","Revisar el conjunto"],
    caption:"Arrancan en el mismo instante.",
    icons:{ c1:"mic", c2:"list", c3:"search" }, images:["escena"] },

  { id:"R98", name:"La operacion que lo explica", family:"operacion", acc:"gold",
    title:["La cuenta","lo dice solo"],
    labels:["Cualquier cifra","CERO","CERO"],
    caption:"El motor dibuja el signo, no el numero.",
    icons:{ que:"users" }, images:["termino"] },

  { id:"R99", name:"El dato que no se publica", family:"dato-ausente", acc:"blue",
    title:["Se sabe","pero no se dice"],
    labels:["SUBE EN EUROPA","NO PUBLICAN LA CIFRA"],
    caption:"La casilla que falta, sin inventar nada.",
    icons:{}, images:["escena"] },

  { id:"R100", name:"El mismo patron en varios", family:"patron-repetido", acc:"teal",
    title:["El mismo dibujo","en los tres"],
    labels:["Pina","Girasol","Romanesco","El mismo patron en los tres"],
    caption:"Identico en cada uno, a proposito.",
    icons:{}, images:["e1","e2","e3"] },
];

function escena(t, conFoto) {
  const o = {
    id: t.id, name: t.name, family: t.family, duration: 3,
    title: t.title, accent: P[t.acc], labels: t.labels, caption: t.caption,
  };
  if (Object.keys(t.icons).length) o.icons = t.icons;
  // El config VACIO omite `images` del todo, igual que la tanda 004: asi se ve exactamente lo
  // que dibuja cada plantilla cuando la busqueda de imagenes vuelve sin nada.
  if (conFoto) {
    o.images = {}; o.fit = {};
    for (const k of t.images) { o.images[k] = "assets/muestra.jpg"; o.fit[k] = "cover"; }
  }
  return o;
}

const cascara = () => ({
  schemaVersion: 1, width: 1080, height: 1920, fps: 30,
  background: "assets/fondo-negro.png", palette: P, scenes: [],
});

for (const [paquete, desde, hasta] of [["r81-r90", 0, 10], ["r91-r100", 10, 20]]) {
  for (const [nombre, conFoto] of [["config-lleno", true], ["config-vacio", false]]) {
    const cfg = { ...cascara(), scenes: T.slice(desde, hasta).map(t => escena(t, conFoto)) };
    fs.writeFileSync(`${D}/packages/${paquete}/${nombre}.json`, JSON.stringify(cfg, null, 1));
  }
  // LA BASE QUE EXIGE CIPHER. Un paquete R TIENE que traer `config-marca-blanca.json`: es la
  // cascara (sin escenas) sobre la que `createTestConfig` monta cada escena al renderizar desde
  // la app. Sin ella el instalador se niega -- BASE_R_AUSENTE, las veinte -- y no instala nada.
  // Tiene que declarar `background: "assets/fondo-negro.png"` y ese fichero debe existir.
  fs.writeFileSync(`${D}/packages/${paquete}/config-marca-blanca.json`,
                   JSON.stringify(cascara(), null, 2));
  console.log(paquete, "->", hasta - desde, "escenas + base de marca blanca");
}
