#!/usr/bin/env node
// GENERADO por scripts/empaquetar-validador.cjs. No editar: edite src/main/visuals/validar-tanda.ts y regenere.
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// scripts/instalar-tanda-cli.ts
var import_node_os2 = __toESM(require("node:os"));
var import_node_path6 = __toESM(require("node:path"));

// src/main/visuals/instalar-tanda.ts
var import_promises5 = __toESM(require("node:fs/promises"));
var import_node_path5 = __toESM(require("node:path"));
var import_node_os = __toESM(require("node:os"));
var import_node_crypto4 = require("node:crypto");
var import_node_child_process3 = require("node:child_process");

// src/main/visuals/validar-tanda.ts
var import_promises3 = __toESM(require("node:fs/promises"));
var import_node_fs = __toESM(require("node:fs"));
var import_node_path3 = __toESM(require("node:path"));
var import_node_crypto2 = require("node:crypto");
var import_node_child_process2 = require("node:child_process");
var import_node_module2 = require("node:module");

// src/main/visuals/demo.ts
var import_promises2 = __toESM(require("node:fs/promises"));
var import_node_path2 = __toESM(require("node:path"));
var import_node_child_process = require("node:child_process");
var import_node_crypto = require("node:crypto");
var import_node_perf_hooks = require("node:perf_hooks");
var import_node_zlib = require("node:zlib");

// src/main/visuals/contrato-motor.ts
var CONTRATOS = { "r-scenes": "R", "p-scenes": "P" };
var PAQUETE_SEGURO = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
var HISTORICOS = [
  ["p01-p10", "p-scenes"],
  ["p17-p35", "p-scenes"],
  ["r01-r28", "r-scenes"]
];
function nombreDelPaquete(impl) {
  const ruta = typeof impl.package === "string" && impl.package ? impl.package : typeof impl.engine === "string" ? impl.engine.split(/[\\/]/).slice(0, -1).join("/") : "";
  const nombre = ruta.split(/[\\/]/).filter(Boolean).pop() || "";
  return PAQUETE_SEGURO.test(nombre) ? nombre : null;
}
function contratoDeclarado(impl) {
  if (typeof impl.configContract === "string" && impl.configContract in CONTRATOS) return impl.configContract;
  const motor = typeof impl.engine === "string" ? impl.engine : "";
  return HISTORICOS.find(([carpeta]) => motor.includes(carpeta))?.[1] ?? null;
}
function familiaDeMotor(impl) {
  const contrato = impl ? contratoDeclarado(impl) : null;
  return contrato ? CONTRATOS[contrato] : null;
}
function contratoDeMotor(impl) {
  if (!impl) return "unknown";
  const contrato = contratoDeclarado(impl);
  const paquete = nombreDelPaquete(impl);
  if (contrato && paquete) return `${contrato}:${paquete}`;
  return `unknown:${typeof impl.engine === "string" ? impl.engine : ""}`;
}

// src/main/visuals/icono-png.ts
var import_promises = __toESM(require("node:fs/promises"));
var import_node_path = __toESM(require("node:path"));
var import_node_module = require("node:module");
var COLOR_POR_DEFECTO = "#39474e";
var LADO_PNG = 640;
var PROPORCION = 0.55;
var cache = /* @__PURE__ */ new Map();
async function herramientas(templateRoot) {
  if (cache.has(templateRoot)) return cache.get(templateRoot);
  let salida = null;
  try {
    const paquetes = await import_promises.default.readdir(import_node_path.default.join(templateRoot, "packages"));
    for (const p of paquetes) {
      const dir = import_node_path.default.join(templateRoot, "packages", p);
      const cat = import_node_path.default.join(dir, "iconos.json");
      const dib = import_node_path.default.join(dir, "dibujar-icono.js");
      if (!await import_promises.default.stat(cat).catch(() => null) || !await import_promises.default.stat(dib).catch(() => null)) continue;
      const requerir = (0, import_node_module.createRequire)(import_node_path.default.join(dir, "x.js"));
      const { dibujarIcono } = requerir(dib);
      const { createCanvas, Path2D } = requerir(import_node_path.default.join(templateRoot, "node_modules", "@napi-rs", "canvas"));
      if (typeof dibujarIcono !== "function" || typeof createCanvas !== "function" || !Path2D) continue;
      salida = {
        catalogo: JSON.parse(await import_promises.default.readFile(cat, "utf8")),
        dibujar: dibujarIcono,
        crearCanvas: createCanvas,
        Path2D
      };
      break;
    }
  } catch {
    salida = null;
  }
  cache.set(templateRoot, salida);
  return salida;
}
async function escribirIconoPng(o) {
  const nombre = String(o.nombre || "").trim();
  if (!nombre) return false;
  const h = await herramientas(o.templateRoot);
  if (!h) return false;
  if (await import_promises.default.stat(o.destino).catch(() => null)) return true;
  try {
    const lienzo = h.crearCanvas(LADO_PNG, LADO_PNG);
    const ctx = lienzo.getContext("2d");
    const lado = Math.round(LADO_PNG * PROPORCION);
    const pintado = h.dibujar(
      ctx,
      h.Path2D,
      h.catalogo,
      nombre,
      (LADO_PNG - lado) / 2,
      (LADO_PNG - lado) / 2,
      lado,
      { color: o.color || COLOR_POR_DEFECTO, grosor: 1.1 }
    );
    if (!pintado) return false;
    await import_promises.default.mkdir(import_node_path.default.dirname(o.destino), { recursive: true });
    await import_promises.default.writeFile(o.destino, lienzo.toBuffer("image/png"));
    return true;
  } catch {
    return false;
  }
}
var ORDEN_FUNCIONES = ["sujeto", "contrario", "meta", "opcion1", "opcion2", "opcion3"];
function iconosParaHuecos(cuantos, porFuncion) {
  if (!porFuncion || cuantos <= 0) return [];
  const vistos = /* @__PURE__ */ new Set();
  const salida = [];
  for (const f of ORDEN_FUNCIONES) {
    if (salida.length >= cuantos) break;
    const n = String(porFuncion[f] || "").trim();
    if (!n || vistos.has(n)) continue;
    vistos.add(n);
    salida.push(n);
  }
  return salida;
}

// src/main/visuals/demo.ts
function pngTransparente(lado = 2) {
  const tabla = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    tabla[n] = c >>> 0;
  }
  const crc = (buf) => {
    let c = 4294967295;
    for (const b of buf) c = tabla[(c ^ b) & 255] ^ c >>> 8;
    return (c ^ 4294967295) >>> 0;
  };
  const trozo = (tipo, datos) => {
    const largo = Buffer.alloc(4);
    largo.writeUInt32BE(datos.length);
    const cuerpo = Buffer.concat([Buffer.from(tipo, "ascii"), datos]);
    const suma = Buffer.alloc(4);
    suma.writeUInt32BE(crc(cuerpo));
    return Buffer.concat([largo, cuerpo, suma]);
  };
  const cabecera = Buffer.alloc(13);
  cabecera.writeUInt32BE(lado, 0);
  cabecera.writeUInt32BE(lado, 4);
  cabecera[8] = 8;
  cabecera[9] = 6;
  const fila = Buffer.alloc(1 + lado * 4);
  const crudo = Buffer.concat(Array.from({ length: lado }, () => fila));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    trozo("IHDR", cabecera),
    trozo("IDAT", (0, import_node_zlib.deflateSync)(crudo)),
    trozo("IEND", Buffer.alloc(0))
  ]);
}
var readJson = async (file) => JSON.parse(await import_promises2.default.readFile(file, "utf8"));
var writeJson = async (file, value) => {
  const temp = `${file}.${(0, import_node_crypto.randomUUID)()}.tmp`;
  await import_promises2.default.writeFile(temp, JSON.stringify(value, null, 2), "utf8");
  await import_promises2.default.rename(temp, file);
};
var inside = (root, candidate) => {
  const relative = import_node_path2.default.relative(root, candidate);
  return !!relative && !relative.startsWith("..") && !import_node_path2.default.isAbsolute(relative);
};
var hashFile = async (file) => (0, import_node_crypto.createHash)("sha256").update(await import_promises2.default.readFile(file)).digest("hex");
function runCommand(binary, args, cwd, env, timeoutMs = 18e4) {
  const started = import_node_perf_hooks.performance.now();
  return new Promise((resolve, reject) => {
    const child = (0, import_node_child_process.spawn)(binary, args, { cwd, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (value) => {
      stdout = (stdout + value).slice(-64e3);
    });
    child.stderr.setEncoding("utf8").on("data", (value) => {
      stderr = (stderr + value).slice(-64e3);
    });
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      const durationMs = Math.round(import_node_perf_hooks.performance.now() - started);
      if (code === 0) resolve({ durationMs, stdout, stderr });
      else reject(new Error(`${import_node_path2.default.basename(binary)} termin\xF3 con c\xF3digo ${String(code)}: ${stderr.trim().slice(-1400) || stdout.trim().slice(-1400)}`));
    });
  });
}
async function resourcePathForCode(library, code, packageRoot) {
  const asset = library.assets.get(code);
  if (!asset || !["hero-core", "support"].includes(asset.category)) throw new Error(`El recurso local ${code} no existe en el cat\xE1logo activo.`);
  const file = import_node_path2.default.resolve(library.resourceRoot, asset.imagePath);
  if (!inside(library.resourceRoot, file)) throw new Error(`Ruta de recurso insegura: ${code}`);
  const actual = await hashFile(file);
  const expected = asset.integrity?.catalogRuntimeExpectedSha256;
  if (typeof expected !== "string" || actual !== expected.toLowerCase()) throw new Error(`El recurso ${code} no coincide con su hash de cat\xE1logo.`);
  return { asset, file, relativePath: import_node_path2.default.relative(packageRoot, file).replace(/\\/g, "/") };
}
function splitTitle(value) {
  const normalized = value.trim().replace(/\s+/g, " ");
  if (!normalized || normalized.length > 120) throw new Error("El texto de escena debe tener entre 1 y 120 caracteres.");
  const words = normalized.split(" ");
  let corte = 1;
  let mejor = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" ").length;
    const b = words.slice(i).join(" ").length;
    const desequilibrio = Math.abs(a - b);
    if (desequilibrio < mejor) {
      mejor = desequilibrio;
      corte = i;
    }
  }
  const first = words.slice(0, corte).join(" ");
  const rest = words.slice(corte).join(" ");
  return [first, rest || first];
}
function elegirRotulosPara(candidatos, cantidad, tope) {
  const vistos = /* @__PURE__ */ new Set();
  const norm = (t) => t.trim().replace(/\s+/g, " ");
  const unicos = candidatos.map(norm).filter((t) => {
    const k = t.toLowerCase();
    if (!t || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  const salida = unicos.filter((t) => t.length <= tope).slice(0, cantidad);
  if (salida.length < cantidad) {
    for (const t of unicos.filter((x) => x.length > tope)) {
      if (salida.length >= cantidad) break;
      let corto = t.slice(0, tope).replace(/\s+\S*$/, "").trim();
      while (/\s(y|e|o|u|de|del|la|el|los|las|un|una|en|con|para|a|al|por)$/i.test(corto))
        corto = corto.replace(/\s+\S+$/, "").trim();
      if (corto.length >= 4 && !salida.includes(corto)) salida.push(corto);
    }
  }
  return salida;
}
function limpiarTextoDelEjemplo(escena, pie) {
  if (typeof escena.formula === "string") escena.formula = "";
  if (typeof escena.body === "string") escena.body = pie;
}
function rellenarTextosFijos(texts, candidatos, tope = 24) {
  const esSimbolo2 = (v) => {
    const s = String(v ?? "").trim();
    return !!s && !/[\p{L}\p{N}]/u.test(s);
  };
  const claves = Object.keys(texts).filter((k) => !esSimbolo2(texts[k]));
  const elegidos = elegirRotulosPara(candidatos, claves.length, tope);
  for (let i = 0; i < claves.length; i++) {
    if (elegidos[i]) texts[claves[i]] = elegidos[i];
    else if (/^ETIQUETA\s*\d+$/i.test(String(texts[claves[i]])))
      texts[claves[i]] = "";
  }
}
function fijarEnHueco(escena, ruta, valor) {
  if (/^[A-Za-z_]\w*$/.test(ruta)) {
    if (!Object.prototype.hasOwnProperty.call(escena, ruta) || typeof escena[ruta] !== "string") return false;
    escena[ruta] = valor;
    return true;
  }
  const m = /^([A-Za-z_][\w]*)(?:\[(\d+)\]|\.([A-Za-z_][\w-]*))$/.exec(ruta);
  if (!m) return false;
  const [, contenedor, indice, clave] = m;
  const destino = escena[contenedor];
  if (indice !== void 0) {
    if (!Array.isArray(destino) || Number(indice) >= destino.length) return false;
    destino[Number(indice)] = valor;
    return true;
  }
  if (!destino || typeof destino !== "object" || Array.isArray(destino)) return false;
  if (!Object.prototype.hasOwnProperty.call(destino, clave)) return false;
  destino[clave] = valor;
  return true;
}
function sirveParaElHueco(hueco, esRecorte) {
  const kind = String(hueco.kind || "image");
  if (kind === "cutout") return esRecorte;
  return true;
}
async function esRecorteConAlfa(file) {
  try {
    const fh = await import_promises2.default.open(file, "r");
    try {
      const buf = Buffer.alloc(26);
      await fh.read(buf, 0, 26, 0);
      if (buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return false;
      return buf[25] === 6 || buf[25] === 4;
    } finally {
      await fh.close();
    }
  } catch {
    return false;
  }
}
function etiquetaDe(asset, maxChars = 14) {
  const tags = Array.isArray(asset.tags) ? asset.tags.filter((t) => typeof t === "string" && !!t.trim()).map((t) => t.trim().replace(/\s+/g, " ")) : [];
  const cabe = tags.find((t) => t.length <= maxChars);
  if (cabe) return cabe.toUpperCase();
  const crudo = tags[0] || String(asset.description || "").trim().replace(/\s+/g, " ");
  if (!crudo) return "";
  let corto = crudo.length <= maxChars ? crudo : crudo.slice(0, maxChars).replace(/\s+\S*$/, "");
  corto = corto.replace(/\s+(y|e|o|u|de|del|la|el|los|las|en|con|para|a|al)$/i, "").trim();
  return corto.toUpperCase();
}
var ORDEN_FUNCIONES2 = ["sujeto", "meta", "contrario", "opcion1", "opcion2", "opcion3"];
function emparejarIconos(ranuras, porFuncion) {
  const iconos = {};
  if (!porFuncion) return iconos;
  const gastados = /* @__PURE__ */ new Set();
  const pendientes = [];
  for (const r of ranuras) {
    const clave = typeof r.bindingKey === "string" ? r.bindingKey : "";
    if (!clave) continue;
    const nombre = porFuncion[String(r.funcion ?? "")] || porFuncion[String(r.respaldo ?? "")] || "";
    if (nombre) {
      iconos[clave] = nombre;
      gastados.add(nombre);
    } else pendientes.push(clave);
  }
  if (pendientes.length && !gastados.size) {
    const sobrantes = [...new Set(ORDEN_FUNCIONES2.map((f) => porFuncion[f]).filter((n) => !!n && !gastados.has(n)))];
    for (const clave of pendientes) {
      const nombre = sobrantes.shift();
      if (!nombre) break;
      iconos[clave] = nombre;
      gastados.add(nombre);
    }
  }
  return iconos;
}
async function createTestConfig(library, templateId, configPath, resourceCodes, tituloNarrado, imagenesElegidas, imagenesExternas, duracionSegundos, rotulos, extras) {
  const segundos = Number.isFinite(Number(duracionSegundos)) && Number(duracionSegundos) > 0 ? Math.min(15, Math.max(1, Number(duracionSegundos))) : 3;
  const template = library.templates.find((item) => item.id === templateId);
  if (!template?.implementation) throw new Error(`Plantilla ${templateId} no existe en el \xEDndice activo.`);
  const implementation = template.implementation;
  const packageRoot = import_node_path2.default.resolve(library.templateRoot, implementation.package);
  if (!inside(library.templateRoot, packageRoot)) throw new Error(`Paquete de plantilla inseguro: ${templateId}`);
  const presetPath = import_node_path2.default.resolve(library.templateRoot, implementation.preset);
  const preset = await readJson(presetPath);
  let config;
  if (familiaDeMotor(implementation) === "R") {
    const base = await readJson(import_node_path2.default.join(packageRoot, "config-marca-blanca.json"));
    const scene2 = structuredClone(preset.scenes?.[0]);
    if (!scene2) throw new Error(`El preset ${templateId} no contiene escena.`);
    scene2.duration = segundos;
    config = { ...base, scenes: [scene2] };
    const code = resourceCodes[0];
    if (code && scene2.images && Object.keys(scene2.images).length) {
      const imageKey = Object.keys(scene2.images)[0];
      const resolved = await resourcePathForCode(library, code, packageRoot);
      scene2.images[imageKey] = resolved.relativePath;
    }
  } else {
    config = structuredClone(preset);
    config.scenes = (preset.scenes || []).slice(0, 1).map((scene3) => ({
      ...scene3,
      start: 0,
      end: segundos,
      ...scene3.duration === void 0 ? {} : { duration: segundos }
    }));
    delete config.audio;
    if (!config.scenes.length) throw new Error(`El preset ${templateId} no contiene escena.`);
    const scene2 = config.scenes[0];
    const referencedCodes = [...new Set([...scene2.images || [], ...scene2.supports || []].filter((value) => typeof value === "string"))];
    for (const code of resourceCodes) {
      if (!referencedCodes.includes(code) || !config.assets?.[code]) continue;
      const resolved = await resourcePathForCode(library, code, packageRoot);
      config.assets[code] = resolved.relativePath;
    }
  }
  config.fps = 30;
  const scene = config.scenes[0];
  scene.title = tituloNarrado ? splitTitle(tituloNarrado) : Array.isArray(scene.title) && scene.title.length === 2 ? scene.title : splitTitle(String(scene.name || template.name));
  const candidatosRotulo = (rotulos || []).filter((t) => typeof t === "string" && t.trim());
  const campoLabelsBase = (Array.isArray(template.editableFields) ? template.editableFields : []).find((c) => c.path === "labels");
  const elegirRotulos = (cantidad, tope) => elegirRotulosPara(candidatosRotulo, cantidad, tope);
  if (Array.isArray(scene.labels) && scene.labels.length) {
    const tope = Number.isFinite(Number(campoLabelsBase?.maxCharsPerItem)) ? Number(campoLabelsBase.maxCharsPerItem) : 14;
    const elegidos = elegirRotulos(scene.labels.length, tope);
    scene.labels = scene.labels.map((previo, i) => elegidos[i] ?? (typeof previo === "string" ? "" : previo));
  }
  if (scene.texts && typeof scene.texts === "object" && !Array.isArray(scene.texts))
    rellenarTextosFijos(scene.texts, candidatosRotulo);
  if (typeof scene.caption === "string") scene.caption = String(extras?.caption || "").trim();
  if (typeof scene.credit === "string") scene.credit = String(extras?.credito || "").trim();
  if (typeof scene.creditUrl === "string") scene.creditUrl = String(extras?.creditoUrl || "").trim();
  limpiarTextoDelEjemplo(scene, String(extras?.caption || "").trim());
  const ranurasIcono = Array.isArray(template.iconSlots) ? template.iconSlots : [];
  const iconos = emparejarIconos(ranurasIcono, extras?.iconosPorFuncion);
  if (Object.keys(iconos).length) scene.icons = iconos;
  const huecos = Array.isArray(template.imageSlots) ? template.imageSlots : [];
  const colocadas = [];
  const rechazadas = [];
  const externas = [];
  const vacios = [];
  const campos = Array.isArray(template.editableFields) ? template.editableFields : [];
  const esR = familiaDeMotor(implementation) === "R";
  for (let i = 0; i < huecos.length && i < (imagenesElegidas?.length ?? 0); i++) {
    const ruta = typeof huecos[i].path === "string" ? String(huecos[i].path) : "";
    const code = imagenesElegidas[i];
    if (!code || !ruta || !library.assets.has(code)) continue;
    const resuelto = await resourcePathForCode(library, code, packageRoot);
    if (!sirveParaElHueco(huecos[i], await esRecorteConAlfa(resuelto.file))) {
      rechazadas.push({ slot: ruta, code, motivo: "el hueco pide " + String(huecos[i].kind) + " y el recurso no lo es" });
      continue;
    }
    const valor = esR ? resuelto.relativePath : code;
    if (!esR) config.assets = { ...config.assets || {}, [code]: resuelto.relativePath };
    if (!fijarEnHueco(scene, ruta, valor)) continue;
    colocadas.push({ slot: ruta, code });
    const campoLabels = campos.find((c) => c.path === "labels" && c.type === "string[]");
    if (campoLabels && Array.isArray(scene.labels) && i < scene.labels.length) {
      const tope = Number.isFinite(Number(campoLabels.maxCharsPerItem)) ? Number(campoLabels.maxCharsPerItem) : 14;
      const texto = etiquetaDe(library.assets.get(code), tope);
      if (texto && !String(scene.labels[i] || "").trim()) scene.labels[i] = texto;
    }
  }
  for (const externa of imagenesExternas || []) {
    const h = huecos.find((x) => String(x.path) === externa.slot);
    if (!h || colocadas.some((c) => c.slot === externa.slot)) continue;
    const destino = import_node_path2.default.join(packageRoot, "externas", import_node_path2.default.basename(externa.file));
    await import_promises2.default.mkdir(import_node_path2.default.dirname(destino), { recursive: true });
    await import_promises2.default.copyFile(externa.file, destino);
    const rel = import_node_path2.default.relative(packageRoot, destino).split(import_node_path2.default.sep).join("/");
    const codigoExterno = "ext-" + import_node_path2.default.basename(externa.file, import_node_path2.default.extname(externa.file)).slice(0, 12);
    const valorExterno = esR ? rel : codigoExterno;
    if (!esR) config.assets = { ...config.assets || {}, [codigoExterno]: rel };
    if (fijarEnHueco(scene, externa.slot, valorExterno)) {
      colocadas.push({ slot: externa.slot, code: codigoExterno });
      externas.push({ slot: externa.slot, file: destino });
    }
  }
  for (let i = 0; i < huecos.length; i++) {
    const ruta = typeof huecos[i].path === "string" ? String(huecos[i].path) : "";
    if (!colocadas.some((c) => c.slot === ruta)) {
      vacios.push({
        slot: ruta,
        role: huecos[i].role,
        kind: huecos[i].kind,
        required: !!huecos[i].required,
        fitModes: huecos[i].fitModes || null
      });
    }
  }
  const iconosEnHuecos = [];
  if (imagenesElegidas !== void 0 && vacios.length) {
    const nombres = iconosParaHuecos(vacios.length, extras?.iconosPorFuncion);
    const blanco = import_node_path2.default.join(packageRoot, "externas", "_vacio.png");
    await import_promises2.default.mkdir(import_node_path2.default.dirname(blanco), { recursive: true });
    await import_promises2.default.writeFile(blanco, pngTransparente());
    const relBlanco = import_node_path2.default.relative(packageRoot, blanco).split(import_node_path2.default.sep).join("/");
    if (!esR) config.assets = { ...config.assets || {}, _vacio: relBlanco };
    for (let i = 0; i < vacios.length; i++) {
      const v = vacios[i];
      if (!v.slot) continue;
      const nombre = nombres[i];
      if (nombre) {
        const fichero = import_node_path2.default.join(packageRoot, "externas", "icono-" + nombre + ".png");
        if (await escribirIconoPng({ templateRoot: library.templateRoot, destino: fichero, nombre })) {
          const rel = import_node_path2.default.relative(packageRoot, fichero).split(import_node_path2.default.sep).join("/");
          const codigo = "icono-" + nombre;
          if (!esR) config.assets = { ...config.assets || {}, [codigo]: rel };
          if (fijarEnHueco(scene, String(v.slot), esR ? rel : codigo)) {
            if (scene.fit && typeof scene.fit === "object") scene.fit[String(v.slot).split(".").pop()] = "contain";
            iconosEnHuecos.push({ slot: String(v.slot), icono: nombre });
            continue;
          }
        }
      }
      fijarEnHueco(scene, String(v.slot), esR ? relBlanco : "_vacio");
    }
  }
  const sourceCodes = [.../* @__PURE__ */ new Set([...resourceCodes, ...colocadas.map((c) => c.code)])].filter((code) => library.assets.has(code));
  const usedAssets = [];
  for (const code of sourceCodes) {
    const asset = library.assets.get(code);
    const inScene = (scene.images || []).includes?.(code) || Object.values(scene.images || {}).some((value) => value === code);
    const inSupport = (scene.supports || []).includes?.(code);
    const inPackageMap = config.assets?.[code] && String(config.assets[code]).includes("resources-");
    if (inScene || inSupport || inPackageMap || familiaDeMotor(implementation) === "R" && usedAssets.length === 0)
      usedAssets.push(asset);
  }
  await writeJson(configPath, config);
  return {
    template,
    implementation,
    packageRoot,
    configPath,
    config,
    usedAssets,
    colocadas,
    rechazadas,
    externas,
    vacios,
    huecos: huecos.length,
    iconos,
    ranurasIcono: ranurasIcono.length,
    // Que huecos de FOTO acabaron con un icono en vez de vacios: es la medida de cuanto trabaja
    // este suelo, y lo que hay que mirar para saber si la busqueda esta fallando demasiado.
    iconosEnHuecos
  };
}
async function renderOne(library, configInfo, outputPath, previewPath, progress) {
  const { renderer } = configInfo.implementation;
  const rendererPath = import_node_path2.default.resolve(library.templateRoot, renderer);
  if (!inside(library.templateRoot, rendererPath)) throw new Error("La ruta del renderer sale de la biblioteca.");
  const env = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: "1",
    PATH: `${import_node_path2.default.dirname(library.ffmpegPath)}${import_node_path2.default.delimiter}${process.env.PATH || ""}`
  };
  await import_promises2.default.mkdir(import_node_path2.default.dirname(outputPath), { recursive: true });
  progress?.("Canvas prepara la escena");
  const render = await runCommand(process.execPath, [rendererPath, configInfo.configPath, "video", outputPath], configInfo.packageRoot, env);
  const outputStat = await import_promises2.default.stat(outputPath);
  if (outputStat.size < 1024) throw new Error(`El motor ${configInfo.template.id} produjo un archivo vac\xEDo.`);
  progress?.("Canvas valida el video");
  const validationStarted = import_node_perf_hooks.performance.now();
  await runCommand(library.ffmpegPath, ["-v", "error", "-i", outputPath, "-f", "null", "-"], configInfo.packageRoot, env);
  const validationMs = Math.round(import_node_perf_hooks.performance.now() - validationStarted);
  const previewStarted = import_node_perf_hooks.performance.now();
  const segundosClip = Number(configInfo.config?.scenes?.[0]?.duration) || Number(configInfo.config?.scenes?.[0]?.end) || 3;
  const instante = Math.max(0.1, Math.min(segundosClip - 0.1, segundosClip * 0.78));
  await runCommand(library.ffmpegPath, [
    "-v",
    "error",
    "-y",
    "-ss",
    instante.toFixed(2),
    "-i",
    outputPath,
    "-frames:v",
    "1",
    "-q:v",
    "2",
    previewPath
  ], configInfo.packageRoot, env);
  const previewMs = Math.round(import_node_perf_hooks.performance.now() - previewStarted);
  return { renderMs: render.durationMs, validationMs, previewMs, outputHash: await hashFile(outputPath) };
}

// src/main/visuals/validar-tanda.ts
var CANVAS_EXACTO = "0.1.100";
var FONDO_NEGRO_SHA256 = "48c14c66fc50eb2602b3e7a9a1052b33b91db3201750916defb2c12c959c37c6";
var CLAVES_ESCRITAS = ["title", "labels", "texts", "caption", "credit", "creditUrl"];
var CLAVES_HEREDADAS = ["body", "formula"];
var CLAVES_ESTRUCTURALES = /* @__PURE__ */ new Set([
  "id",
  "start",
  "end",
  "duration",
  "images",
  "supports",
  "detailImage",
  "fit",
  "crop",
  "accent",
  "icons",
  ...CLAVES_ESCRITAS,
  ...CLAVES_HEREDADAS
]);
var KINDS = /* @__PURE__ */ new Set(["photo", "image", "cutout"]);
var FITS = /* @__PURE__ */ new Set(["contain", "cover"]);
var MARCADOR = /^ETIQUETA\s*\d+$/i;
var esSimbolo = (v) => {
  const s = String(v ?? "").trim();
  return !!s && !/[\p{L}\p{N}]/u.test(s);
};
var tieneLetras = (v) => new RegExp("\\p{L}", "u").test(v);
var pareceFrase = (v) => new RegExp("\\p{L}{2,}\\s+\\p{L}{2,}", "u").test(v);
var leerJson = async (file) => {
  try {
    return JSON.parse(await import_promises3.default.readFile(file, "utf8"));
  } catch {
    return null;
  }
};
var existe = async (file) => !!await import_promises3.default.stat(file).catch(() => null);
var sha256 = async (file) => (0, import_node_crypto2.createHash)("sha256").update(await import_promises3.default.readFile(file)).digest("hex");
var rutaSegura = (raiz, rel) => {
  if (typeof rel !== "string" || !rel || import_node_path3.default.isAbsolute(rel) || rel.split(/[\\/]/).some((p) => p === ".." || p === ".")) return null;
  const f = import_node_path3.default.resolve(raiz, rel);
  const r = import_node_path3.default.relative(raiz, f);
  return r && !r.startsWith("..") && !import_node_path3.default.isAbsolute(r) ? f : null;
};
var cadenas = (v, salida = []) => {
  if (typeof v === "string") salida.push(v);
  else if (Array.isArray(v)) v.forEach((x) => cadenas(x, salida));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => cadenas(x, salida));
  return salida;
};
async function cargarIndice(raiz) {
  const indice = await leerJson(import_node_path3.default.join(raiz, "metadata", "indice-plantillas.json"));
  if (!indice || !Array.isArray(indice.templates))
    throw new Error("No encuentro `metadata/indice-plantillas.json` con una lista `templates` en " + raiz);
  return indice.templates;
}
async function validarEstatico(raiz, entradas, opciones = {}) {
  const h = [];
  const err = (id, codigo, mensaje) => h.push({ id, nivel: "error", codigo, mensaje });
  const aviso = (id, codigo, mensaje) => h.push({ id, nivel: "aviso", codigo, mensaje });
  const vistos = /* @__PURE__ */ new Set();
  const descripciones = /* @__PURE__ */ new Map();
  const idsDeLaTanda = new Set(entradas.map((t) => String(t?.id)));
  const catalogoAjeno = (opciones.catalogo || []).filter((t) => !(opciones.actualiza && idsDeLaTanda.has(String(t?.id))));
  for (const t of catalogoAjeno) if (t?.description) descripciones.set(String(t.description).trim().toLowerCase(), String(t.id));
  const idsCatalogo = new Set(catalogoAjeno.map((t) => String(t?.id)));
  const idsSustituidos = new Set((opciones.catalogo || []).map((t) => String(t?.id)).filter((id) => idsDeLaTanda.has(id)));
  const cacheMotor = /* @__PURE__ */ new Map();
  const cacheHash = /* @__PURE__ */ new Map();
  for (const t of entradas) {
    const id = String(t?.id || "(sin id)");
    if (!t?.id || typeof t.id !== "string") {
      err(id, "CAMPO_FALTA", "Falta `id`.");
      continue;
    }
    if (vistos.has(id)) err(id, "ID_DUPLICADO", "El id aparece dos veces en esta tanda.");
    vistos.add(id);
    if (idsCatalogo.has(id)) err(id, "ID_YA_INSTALADO", "Ese id ya existe en el cat\xE1logo instalado; un id nuevo no puede reutilizarse.");
    else if (idsSustituidos.has(id)) aviso(id, "SUSTITUYE", "Sustituye a la plantilla instalada con ese mismo id.");
    for (const campo of ["name", "description"]) if (!String(t[campo] || "").trim()) err(id, "CAMPO_FALTA", `Falta \`${campo}\`.`);
    if (t.enabled !== true) aviso(id, "NO_HABILITADA", "`enabled` no es true: no se ofrecer\xE1.");
    if (t.selectionEligible !== true) aviso(id, "NO_ELEGIBLE", "`selectionEligible` no es true: Jev no la ver\xE1.");
    const f = t.format || {};
    if (f.width !== 1080 || f.height !== 1920 || f.fps !== 30 || f.aspectRatio !== "9:16")
      err(id, "FORMATO", 'El formato debe ser 1080\xD71920, 30 fps, aspectRatio "9:16" (el canal entero asume 30 fps).');
    const desc = String(t.description || "").trim();
    if (desc.length > 140) aviso(id, "DESCRIPCION_LARGA", `La descripci\xF3n tiene ${desc.length} caracteres; Jev la recibe en cada escena. M\xE1x. recomendado: 140.`);
    const clave = desc.toLowerCase();
    if (desc && descripciones.has(clave)) err(id, "DESCRIPCION_REPETIDA", `Id\xE9ntica a la de ${descripciones.get(clave)}: para Jev son la misma plantilla.`);
    else if (desc) descripciones.set(clave, id);
    const tags = Array.isArray(t.tags) ? t.tags.filter((x) => typeof x === "string" && x.trim()) : [];
    if (tags.length < 4) aviso(id, "TAGS_POCOS", `Tiene ${tags.length} tags. Jev solo ve \`description\` y \`tags\`: pon al menos 4 que distingan esta plantilla de sus vecinas.`);
    const impl = t.implementation;
    if (!impl || typeof impl !== "object") {
      err(id, "CAMPO_FALTA", "Falta `implementation`.");
      continue;
    }
    const familia = familiaDeMotor(impl);
    if (!familia) {
      err(id, "CONTRATO_NO_RECONOCIDO", '`implementation.configContract` debe ser "r-scenes" o "p-scenes" (y `package` un nombre seguro: letras, cifras, ".", "_", "-").');
      continue;
    }
    const archivos = {};
    for (const campo of ["engine", "renderer", "preset"]) {
      const f2 = rutaSegura(raiz, impl[campo]);
      if (!f2) {
        err(id, "RUTA_INSEGURA", `\`implementation.${campo}\` debe ser una ruta relativa sin ".." ni "." dentro de la tanda.`);
        archivos[campo] = null;
        continue;
      }
      if (!await existe(f2)) {
        err(id, "ARCHIVO_AUSENTE", `No existe \`${impl[campo]}\`.`);
        archivos[campo] = null;
        continue;
      }
      archivos[campo] = f2;
    }
    const paquete = rutaSegura(raiz, impl.package);
    if (!paquete || !await existe(paquete)) {
      err(id, "ARCHIVO_AUSENTE", `No existe el paquete \`${String(impl.package)}\`.`);
      continue;
    }
    if (archivos.engine && !import_node_path3.default.resolve(archivos.engine).startsWith(paquete + import_node_path3.default.sep))
      err(id, "MOTOR_FUERA_DEL_PAQUETE", "El motor debe estar dentro de `implementation.package`.");
    const pkg = await leerJson(import_node_path3.default.join(paquete, "package.json"));
    if (pkg?.dependencies?.["@napi-rs/canvas"] !== CANVAS_EXACTO)
      err(id, "PAQUETE_SIN_CANVAS", `\`${String(impl.package)}/package.json\` debe declarar exactamente "@napi-rs/canvas": "${CANVAS_EXACTO}" (sin ^ ni ~).`);
    if (archivos.engine) {
      const esperado = String(impl.engineSHA256 || "");
      if (!/^[a-f0-9]{64}$/i.test(esperado)) err(id, "HASH_MOTOR", "`implementation.engineSHA256` debe ser el sha256 (64 hex) del fichero del motor.");
      else {
        if (!cacheHash.has(archivos.engine)) cacheHash.set(archivos.engine, await sha256(archivos.engine));
        if (cacheHash.get(archivos.engine) !== esperado.toLowerCase())
          err(id, "HASH_MOTOR", `El sha256 del motor no coincide (declarado ${esperado.slice(0, 12)}\u2026, real ${cacheHash.get(archivos.engine).slice(0, 12)}\u2026). Recalc\xFAlalo tras cada cambio del motor.`);
      }
    }
    const baseR = familia === "R" ? await leerJson(import_node_path3.default.join(paquete, "config-marca-blanca.json")) : null;
    if (familia === "R" && !baseR)
      err(id, "BASE_R_AUSENTE", "Un paquete R debe traer `config-marca-blanca.json`: Cipher lo usa como base de cada escena (createTestConfig lo lee del paquete).");
    if (baseR) {
      const fondo = rutaSegura(paquete, baseR.background);
      const esperadoFondo = (opciones.fondoEstandar ?? FONDO_NEGRO_SHA256).toLowerCase();
      if (!fondo || !await existe(fondo))
        err(id, "FONDO_AUSENTE", '`config-marca-blanca.json` debe declarar `background: "assets/fondo-negro.png"` y ese fichero debe existir: es el fondo negro com\xFAn a todas las plantillas.');
      else {
        if (!cacheHash.has(fondo)) cacheHash.set(fondo, await sha256(fondo));
        if (cacheHash.get(fondo) !== esperadoFondo)
          err(id, "FONDO_DISTINTO", `El fondo no es el fondo negro com\xFAn (sha256 ${cacheHash.get(fondo).slice(0, 12)}\u2026, debe ser ${esperadoFondo.slice(0, 12)}\u2026). Copia \`assets/fondo-negro.png\` de r01-r28 sin modificarlo.`);
      }
    }
    const preset = archivos.preset ? await leerJson(archivos.preset) : null;
    const escena = preset?.scenes?.[0];
    if (!preset || !escena) {
      err(id, "PRESET_INVALIDO", "El preset no se puede leer o no tiene `scenes[0]`.");
      continue;
    }
    if (preset.audio) aviso(id, "PRESET_CON_AUDIO", "El preset trae `audio`: Cipher lo elimina porque la narraci\xF3n va aparte; qu\xEDtalo.");
    if (familia === "P" && (!preset.assets || typeof preset.assets !== "object"))
      err(id, "PRESET_INVALIDO", "Un preset P necesita el mapa `assets` (c\xF3digo -> ruta): sus escenas guardan c\xF3digos.");
    for (const a of [...new Set([...cadenas(preset), ...familia === "R" ? cadenas(await leerJson(import_node_path3.default.join(paquete, "config-marca-blanca.json"))) : []].filter((v) => v.startsWith("assets/")))]) {
      const f2 = rutaSegura(paquete, a);
      if (!f2 || !await existe(f2)) err(id, "ASSET_AUSENTE", `El preset usa \`${a}\` y no existe en el paquete.`);
    }
    const d = t.duration || {};
    if (familia === "R" && !(Array.isArray(d.supportedByFillerSeconds) && d.supportedByFillerSeconds[0] <= 1 && d.supportedByFillerSeconds[1] >= 15))
      aviso(id, "DURACION_NO_DECLARADA", "Declara `duration.supportedByFillerSeconds: [1, 15]` si la plantilla aguanta de 1 a 15 s (el render lo comprueba).");
    const editables = Array.isArray(t.editableFields) ? t.editableFields : [];
    const rutasEditables = new Set(editables.map((e) => String(e?.path || "").split(/[.[]/)[0]));
    if (!rutasEditables.has("title")) aviso(id, "TITLE_NO_DECLARADO", "`title` no est\xE1 en `editableFields`.");
    if (rutasEditables.has("values")) aviso(id, "VALORES_NO_OFRECIDA", "Declara `values` editable: Cipher NO ofrece plantillas con datos num\xE9ricos (nadie da cifras), as\xED que esta no se elegir\xE1 nunca.");
    const labelsDecl = editables.find((e) => e?.path === "labels");
    if (Array.isArray(escena.labels) && escena.labels.length && !labelsDecl)
      aviso(id, "LABELS_NO_DECLARADO", "La escena tiene `labels` pero no est\xE1n en `editableFields`.");
    if (labelsDecl && !Number.isFinite(Number(labelsDecl.maxCharsPerItem)))
      aviso(id, "LABELS_SIN_TOPE", "`labels` no declara `maxCharsPerItem`; Cipher asumir\xE1 14.");
    if (escena.texts && typeof escena.texts === "object" && !Array.isArray(escena.texts)) {
      for (const [k, v] of Object.entries(escena.texts)) {
        if (typeof v !== "string" || MARCADOR.test(v) || esSimbolo(v)) continue;
        err(id, "TEXTS_VALOR_REAL", `\`texts["${k}"]\` vale "${v}". El valor por defecto debe ser un marcador "ETIQUETA n" (Cipher lo rellena o lo vac\xEDa) o un s\xEDmbolo sin letras ni cifras ("\u2260", "?"). Una palabra real SOBREVIVE en pantalla cuando no hay r\xF3tulo.`);
      }
    }
    if (!cacheMotor.has(archivos.engine || "")) cacheMotor.set(archivos.engine || "", archivos.engine ? await import_promises3.default.readFile(archivos.engine, "utf8") : null);
    const motor = cacheMotor.get(archivos.engine || "") || "";
    for (const [k, v] of Object.entries(escena)) {
      if (CLAVES_ESTRUCTURALES.has(k)) continue;
      const textos = cadenas(v).filter(tieneLetras);
      if (!textos.length) continue;
      const leida = new RegExp(`\\.${k}(?![\\w$])|\\[['"]${k}['"]\\]`).test(motor);
      if (!leida) continue;
      const fijos = (Array.isArray(t.fixedElements) ? t.fixedElements.join(" ") : "").toLowerCase();
      if (textos.every((x) => fijos.includes(x.toLowerCase())))
        aviso(id, "TEXTO_FIJO", `\`${k}\` es texto fijo del dise\xF1o y est\xE1 declarado en \`fixedElements\`: saldr\xE1 igual en todos los v\xEDdeos.`);
      else if (textos.some(pareceFrase))
        err(id, "TEXTO_NO_ESCRITO", `El motor dibuja \`${k}\` (valor "${textos.find(pareceFrase).slice(0, 40)}") y Cipher solo escribe ${CLAVES_ESCRITAS.join(", ")}. Ese texto del ejemplo saldr\xE1 siempre en pantalla. Usa una de esas claves.`);
      else aviso(id, "CLAVE_LEIDA_NO_ESCRITA", `El motor lee \`${k}\` ("${textos[0].slice(0, 30)}") y Cipher no la escribe. Si es texto visible, mu\xE9velo a una de: ${CLAVES_ESCRITAS.join(", ")}.`);
    }
    const huecos = Array.isArray(t.imageSlots) ? t.imageSlots : [];
    const declaradas = /* @__PURE__ */ new Set();
    for (const s of huecos) {
      const ruta = String(s?.path || "");
      declaradas.add(ruta);
      if (!fijarEnHueco(structuredClone(escena), ruta, "__sonda__"))
        err(id, "HUECO_NO_ESCRIBIBLE", `El hueco \`${ruta}\` no se puede rellenar: debe ser \`images[n]\`, \`supports[n]\`, \`images.clave\` o un campo de texto como \`detailImage\`, y debe EXISTIR ya en el preset (Cipher no crea huecos).`);
      if (!KINDS.has(s?.kind)) err(id, "HUECO_KIND", `El hueco \`${ruta}\` tiene kind "${String(s?.kind)}"; use photo, image o cutout.`);
      else if (s.kind === "cutout") aviso(id, "HUECO_CUTOUT", `El hueco \`${ruta}\` es cutout: exige PNG con transparencia y los bancos casi nunca los dan. Prefiere photo o image.`);
      if (s?.fitModes === void 0) aviso(id, "HUECO_FIT_AUSENTE", `El hueco \`${ruta}\` no declara \`fitModes\` ("contain" y/o "cover").`);
      else if (!Array.isArray(s.fitModes) || !s.fitModes.length || s.fitModes.some((x) => !FITS.has(x)))
        err(id, "HUECO_FIT", `El hueco \`${ruta}\` tiene \`fitModes\` inv\xE1lido: use "contain" y/o "cover".`);
      if (typeof s?.required !== "boolean") aviso(id, "HUECO_REQUIRED", `El hueco \`${ruta}\` no declara \`required\` (true/false).`);
    }
    const presentes = [];
    if (escena.images && typeof escena.images === "object")
      Array.isArray(escena.images) ? escena.images.forEach((_, i) => presentes.push(`images[${i}]`)) : Object.keys(escena.images).forEach((k) => presentes.push(`images.${k}`));
    if (Array.isArray(escena.supports)) escena.supports.forEach((_, i) => presentes.push(`supports[${i}]`));
    if (typeof escena.detailImage === "string") presentes.push("detailImage");
    const sinHueco = presentes.filter((p) => !declaradas.has(p));
    if (sinHueco.length)
      err(id, "IMAGEN_SIN_HUECO", `El preset trae im\xE1genes en ${sinHueco.join(", ")} que no est\xE1n declaradas en \`imageSlots\`: no se pueden sustituir y saldr\xE1 siempre la del ejemplo. Decl\xE1ralas, o qu\xEDtalas del preset si el motor no las necesita.`);
  }
  return h;
}
var ESCENARIOS = [
  { nombre: "vac\xEDo 3 s", segundos: 3, lleno: false },
  { nombre: "lleno 3 s", segundos: 3, lleno: true },
  { nombre: "lleno 1,33 s", segundos: 1.33, lleno: true },
  { nombre: "lleno 6 s", segundos: 6, lleno: true }
];
function ejecutar(bin, args, env, timeoutMs = 12e4) {
  return new Promise((resolve, reject) => {
    const c = (0, import_node_child_process2.spawn)(bin, args, { env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let er = "";
    const timer = setTimeout(() => c.kill(), timeoutMs);
    c.stdout.setEncoding("utf8").on("data", (v) => {
      out = (out + v).slice(-6e4);
    });
    c.stderr.setEncoding("utf8").on("data", (v) => {
      er = (er + v).slice(-6e4);
    });
    c.once("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    c.once("close", (code) => {
      clearTimeout(timer);
      resolve({ code, out, err: er });
    });
  });
}
async function inspeccionarVideo(ffmpeg, mp4) {
  const r = await ejecutar(ffmpeg, ["-hide_banner", "-i", mp4, "-map", "0", "-f", "null", "-"], process.env);
  const frames = [...r.err.matchAll(/frame=\s*(\d+)/g)].pop();
  const tam = /Video:[^\n]*?(\d{3,5})x(\d{3,5})/.exec(r.err);
  const fps = /(\d+(?:\.\d+)?)\s*fps/.exec(r.err);
  return {
    frames: frames ? Number(frames[1]) : null,
    ancho: tam ? Number(tam[1]) : null,
    alto: tam ? Number(tam[2]) : null,
    fps: fps ? Number(fps[1]) : null,
    audio: /Stream #\d+:\d+[^\n]*Audio:/.test(r.err)
  };
}
async function crearFixtures(canvasDir, carpeta) {
  const { createCanvas } = (0, import_node_module2.createRequire)(import_node_path3.default.join(canvasDir, "x.js"))("@napi-rs/canvas");
  await import_promises3.default.mkdir(carpeta, { recursive: true });
  const foto = createCanvas(1200, 1500);
  const c = foto.getContext("2d");
  const g = c.createLinearGradient(0, 0, 1200, 1500);
  g.addColorStop(0, "#3a6ea5");
  g.addColorStop(1, "#e8a33d");
  c.fillStyle = g;
  c.fillRect(0, 0, 1200, 1500);
  for (let i = 0; i < 9; i++) {
    c.fillStyle = `hsla(${i * 40},70%,${35 + i * 4}%,0.7)`;
    c.beginPath();
    c.arc(150 + i * 110, 300 + i % 3 * 320, 130, 0, Math.PI * 2);
    c.fill();
  }
  const recorte = createCanvas(900, 1200);
  const r = recorte.getContext("2d");
  r.fillStyle = "#d94f70";
  r.beginPath();
  r.ellipse(450, 640, 360, 520, 0, 0, Math.PI * 2);
  r.fill();
  r.fillStyle = "#fff";
  r.beginPath();
  r.arc(450, 420, 120, 0, Math.PI * 2);
  r.fill();
  const fotoFile = import_node_path3.default.join(carpeta, "foto-prueba.jpg");
  const recFile = import_node_path3.default.join(carpeta, "recorte-prueba.png");
  await import_promises3.default.writeFile(fotoFile, foto.toBuffer("image/jpeg"));
  await import_promises3.default.writeFile(recFile, recorte.toBuffer("image/png"));
  return { foto: fotoFile, recorte: recFile };
}
var ROTULOS = ["EXPLICACI\xD3N COMPLETA", "MAGNITUDES 14C", "ENERG\xCDA ALTA", "TIERRA FIRME", "PLACAS ACTIVAS", "FRICCI\xD3N"];
var TITULO = "La placa tect\xF3nica se mueve muy despacio bajo el mar";
async function validarConRender(raiz, entradas, opciones) {
  const hallazgos = [];
  const resultados = [];
  const err = (id, codigo, mensaje) => hallazgos.push({ id, nivel: "error", codigo, mensaje });
  const aviso = (id, codigo, mensaje) => hallazgos.push({ id, nivel: "aviso", codigo, mensaje });
  await import_promises3.default.mkdir(opciones.trabajo, { recursive: true });
  await import_promises3.default.mkdir(import_node_path3.default.join(opciones.salida, "hojas"), { recursive: true });
  const fx = await crearFixtures(opciones.canvasDir, import_node_path3.default.join(opciones.trabajo, "fixtures"));
  const biblioteca = {
    libraryRoot: raiz,
    resourceRoot: raiz,
    templateRoot: raiz,
    pointer: {},
    assets: /* @__PURE__ */ new Map(),
    templates: entradas,
    ffmpegPath: opciones.ffmpeg
  };
  process.env.NODE_PATH = [opciones.canvasDir, process.env.NODE_PATH].filter(Boolean).join(import_node_path3.default.delimiter);
  const paquetes = [...new Set(entradas.map((t) => rutaSegura(raiz, t?.implementation?.package)).filter((p) => !!p))];
  const antes = /* @__PURE__ */ new Map();
  for (const p of paquetes) {
    const ext = import_node_path3.default.join(p, "externas");
    antes.set(p, import_node_fs.default.existsSync(ext) ? new Set(import_node_fs.default.readdirSync(ext)) : null);
  }
  const procesar = async (t) => {
    const id = String(t.id);
    const res = { id, escenarios: [], hoja: null };
    const previas = [];
    const huecos = Array.isArray(t.imageSlots) ? t.imageSlots : [];
    for (const [i, esc] of ESCENARIOS.entries()) {
      const dir = import_node_path3.default.join(opciones.trabajo, id, String(i));
      await import_promises3.default.mkdir(dir, { recursive: true });
      const mp4 = import_node_path3.default.join(dir, "c.mp4");
      const jpg = import_node_path3.default.join(dir, "p.jpg");
      const ini = Date.now();
      const out = { nombre: esc.nombre, ok: false, ms: 0, frames: null };
      try {
        const externas = esc.lleno ? huecos.map((s) => ({ slot: String(s.path), file: s.kind === "cutout" ? fx.recorte : fx.foto })) : [];
        const info = await createTestConfig(
          biblioteca,
          id,
          import_node_path3.default.join(dir, "cfg.json"),
          [],
          TITULO,
          // `imagenesElegidas` presente es lo que activa la neutralizacion de huecos vacios, igual que en produccion.
          huecos.map(() => null),
          externas,
          esc.segundos,
          esc.lleno ? ROTULOS : [],
          esc.lleno ? { caption: "Un pie de foto de prueba.", credito: "Foto: Autora de Prueba \xB7 Pexels", creditoUrl: "pexels.com/prueba" } : {}
        );
        await renderOne(biblioteca, info, mp4, jpg);
        const v = await inspeccionarVideo(opciones.ffmpeg, mp4);
        out.frames = v.frames;
        out.ok = true;
        const esperados = Math.round(esc.segundos * 30);
        if (v.frames === null) aviso(id, "RENDER_SIN_MEDIDA", `[${esc.nombre}] no pude contar los cuadros.`);
        else if (Math.abs(v.frames - esperados) > 1) {
          out.ok = false;
          err(id, "DURACION_INEXACTA", `[${esc.nombre}] salieron ${v.frames} cuadros y se ped\xEDan ${esperados}. La plantilla debe respetar la duraci\xF3n que pide Cipher (1\u201315 s).`);
        } else if (v.frames !== esperados) aviso(id, "DURACION_1_CUADRO", `[${esc.nombre}] ${v.frames} cuadros frente a ${esperados} esperados (1 de diferencia).`);
        if (v.ancho !== 1080 || v.alto !== 1920 || v.fps !== null && v.fps !== 30) {
          out.ok = false;
          err(id, "FORMATO_VIDEO", `[${esc.nombre}] el v\xEDdeo es ${v.ancho}\xD7${v.alto} a ${v.fps} fps; debe ser 1080\xD71920 a 30.`);
        }
        if (v.audio) {
          out.ok = false;
          err(id, "VIDEO_CON_AUDIO", `[${esc.nombre}] el clip trae pista de audio; Cipher pone la narraci\xF3n aparte.`);
        }
        previas.push(jpg);
      } catch (e) {
        out.error = String(e.message || e).slice(0, 600);
        err(id, "RENDER_FALLA", `[${esc.nombre}] ${out.error}`);
      }
      out.ms = Date.now() - ini;
      res.escenarios.push(out);
    }
    const lento = res.escenarios.find((e) => e.nombre === "lleno 3 s");
    if (lento && lento.ok && lento.ms > 4e4) aviso(id, "RENDER_LENTO", `Un clip de 3 s tard\xF3 ${(lento.ms / 1e3).toFixed(0)} s. Con 110 escenas por v\xEDdeo el coste se multiplica; las R actuales tardan ~4 s.`);
    if (previas.length) {
      const hoja = import_node_path3.default.join(opciones.salida, "hojas", `${id}.jpg`);
      const r = await ejecutar(opciones.ffmpeg, [
        "-v",
        "error",
        "-y",
        ...previas.flatMap((p) => ["-i", p]),
        "-filter_complex",
        previas.map((_, i) => `[${i}:v]scale=270:-1[s${i}]`).join(";") + ";" + previas.map((_, i) => `[s${i}]`).join("") + `hstack=${previas.length}[v]`,
        "-map",
        "[v]",
        "-frames:v",
        "1",
        "-q:v",
        "3",
        hoja
      ], process.env);
      if (r.code === 0) res.hoja = hoja;
    }
    return res;
  };
  const cola = [...entradas];
  let hechas = 0;
  const n = Math.max(1, Math.min(opciones.paralelo ?? 3, 8));
  await Promise.all(Array.from({ length: n }, async () => {
    while (cola.length) {
      const t = cola.shift();
      resultados.push(await procesar(t));
      opciones.alProgreso?.(`render ${++hechas}/${entradas.length}: ${t.id}`);
    }
  }));
  for (const p of paquetes) {
    const ext = import_node_path3.default.join(p, "externas");
    const previo = antes.get(p);
    if (!import_node_fs.default.existsSync(ext)) continue;
    for (const nombre of import_node_fs.default.readdirSync(ext)) if (!previo?.has(nombre)) import_node_fs.default.rmSync(import_node_path3.default.join(ext, nombre), { recursive: true, force: true });
    if (previo === null && !import_node_fs.default.readdirSync(ext).length) import_node_fs.default.rmdirSync(ext);
  }
  resultados.sort((a, b) => a.id.localeCompare(b.id));
  return { resultados, hallazgos };
}
async function localizarCanvas(raiz, explicito) {
  const candidatos = [
    explicito,
    import_node_path3.default.join(raiz, "node_modules"),
    import_node_path3.default.join(raiz, "..", "node_modules"),
    ...process.env.NODE_PATH ? process.env.NODE_PATH.split(import_node_path3.default.delimiter) : []
  ].filter((x) => !!x).map((x) => import_node_path3.default.resolve(x));
  for (const dir of candidatos) {
    const p = await leerJson(import_node_path3.default.join(dir, "@napi-rs", "canvas", "package.json"));
    if (p?.version === CANVAS_EXACTO) return { dir, version: p.version, probados: candidatos };
  }
  return { dir: null, version: null, probados: candidatos };
}
async function ffmpegDisponible(ffmpeg) {
  try {
    return (await ejecutar(ffmpeg, ["-version"], process.env, 15e3)).code === 0;
  } catch {
    return false;
  }
}

// src/main/visuals/readiness.ts
var import_promises4 = __toESM(require("node:fs/promises"));
var import_node_path4 = __toESM(require("node:path"));
var import_node_crypto3 = require("node:crypto");
var readJson2 = async (file) => {
  try {
    const value = JSON.parse(await import_promises4.default.readFile(file, "utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
};
var safeVersion = (value) => typeof value === "string" && /^[A-Za-z0-9._-]{1,80}$/.test(value) ? value : null;
var isInside = (root, candidate) => {
  const relative = import_node_path4.default.relative(root, candidate);
  return !!relative && !relative.startsWith("..") && !import_node_path4.default.isAbsolute(relative);
};
var fileHash = async (file) => (0, import_node_crypto3.createHash)("sha256").update(await import_promises4.default.readFile(file)).digest("hex");
async function getVisualsReadiness(options) {
  const libraryRoot = import_node_path4.default.join(options.userDataPath, "visuals-library");
  const pointer = await readJson2(import_node_path4.default.join(libraryRoot, "active-resources.json"));
  const version = safeVersion(pointer?.resourcesVersion);
  const resourceRelative = typeof pointer?.resourcesPath === "string" ? pointer.resourcesPath : "";
  const versionRoot = import_node_path4.default.resolve(libraryRoot, resourceRelative);
  const pointerIsSafe = !!version && isInside(libraryRoot, versionRoot) && import_node_path4.default.normalize(resourceRelative) === import_node_path4.default.join("versions", `resources-${version}`);
  const resourceIndexPath = import_node_path4.default.join(versionRoot, "metadata", "resource-index.json");
  const resourceIndex = pointerIsSafe ? await readJson2(resourceIndexPath) : null;
  const assets = Array.isArray(resourceIndex?.assets) ? resourceIndex.assets : [];
  const heroCore = assets.filter((asset) => asset?.category === "hero-core").length;
  const support = assets.filter((asset) => asset?.category === "support").length;
  let verifiedFiles = 0;
  let missingFiles = 0;
  if (pointerIsSafe && assets.length) {
    for (const asset of assets) {
      const rel = typeof asset?.imagePath === "string" ? asset.imagePath : "";
      if (!/^images\/(hero-core|support)\/[A-Za-z0-9_-]+\.png$/.test(rel)) {
        missingFiles++;
        continue;
      }
      const file = import_node_path4.default.resolve(versionRoot, rel);
      if (!isInside(versionRoot, file)) {
        missingFiles++;
        continue;
      }
      const expectedHash = asset?.integrity?.catalogRuntimeExpectedSha256 || asset?.integrity?.catalogRuntimeActualSha256;
      try {
        const stat = await import_promises4.default.stat(file);
        const actualHash = await fileHash(file);
        if (stat.isFile() && stat.size >= 24 && typeof expectedHash === "string" && actualHash === expectedHash.toLowerCase())
          verifiedFiles++;
        else missingFiles++;
      } catch {
        missingFiles++;
      }
    }
  } else if (assets.length) missingFiles = assets.length;
  const templateVersion = safeVersion(pointer?.templateVersion);
  const hasSeparateTemplateVersion = !!templateVersion;
  const templateRelative = typeof pointer?.templatePath === "string" && pointer.templatePath ? pointer.templatePath : resourceRelative;
  const templateRoot = import_node_path4.default.resolve(libraryRoot, templateRelative);
  const templatePointerIsSafe = hasSeparateTemplateVersion ? isInside(libraryRoot, templateRoot) && import_node_path4.default.normalize(templateRelative) === import_node_path4.default.join("versions", `templates-${templateVersion}`) : pointerIsSafe && templateRoot === versionRoot;
  const templateInstallReport = templatePointerIsSafe ? await readJson2(import_node_path4.default.join(templateRoot, "install-report.json")) : null;
  const templateIndex = templatePointerIsSafe ? await readJson2(import_node_path4.default.join(templateRoot, "metadata", "indice-plantillas.json")) : null;
  const templates = Array.isArray(templateIndex?.templates) ? templateIndex.templates : [];
  const missingFilesSet = /* @__PURE__ */ new Set();
  const missingPackagesSet = /* @__PURE__ */ new Set();
  let referencesVerifiedCount = 0;
  let renderReadyCount = 0;
  const safeFile = (root, relativePath) => {
    if (typeof relativePath !== "string" || !relativePath || import_node_path4.default.isAbsolute(relativePath) || relativePath.split(/[\\/]/).some((part) => part === ".." || part === ".")) return null;
    const file = import_node_path4.default.resolve(root, relativePath);
    return isInside(root, file) ? file : null;
  };
  const collectStrings = (value, output = []) => {
    if (typeof value === "string") output.push(value);
    else if (Array.isArray(value)) value.forEach((item) => collectStrings(item, output));
    else if (value && typeof value === "object") Object.values(value).forEach((item) => collectStrings(item, output));
    return output;
  };
  const contractTests = Array.isArray(templateInstallReport?.contractSmokeTests) ? templateInstallReport.contractSmokeTests.map((item) => ({
    contract: String(item?.contract || ""),
    passed: item?.passed === true,
    durationMs: Number.isFinite(item?.durationMs) ? Number(item.durationMs) : null,
    error: typeof item?.error === "string" ? item.error : null
  })) : [];
  const canvasRuntime = await readJson2(import_node_path4.default.join(templateRoot, "node_modules", "@napi-rs", "canvas", "package.json"));
  const canvasDependencyVersion = typeof canvasRuntime?.version === "string" ? canvasRuntime.version : null;
  const expectedContracts = new Set(templates.map((template) => contratoDeMotor(template?.implementation)));
  const passedContracts = new Set(contractTests.filter((item) => item.passed).map((item) => item.contract));
  const canvasDependencyReady = canvasDependencyVersion === "0.1.100";
  const reportedFfmpeg = typeof templateInstallReport?.ffmpegPath === "string" ? templateInstallReport.ffmpegPath : "";
  let ffmpegAvailable = false;
  if (reportedFfmpeg) {
    try {
      const stat = await import_promises4.default.stat(reportedFfmpeg);
      ffmpegAvailable = stat.isFile();
    } catch {
    }
  }
  for (const template of templates) {
    const implementation = template?.implementation;
    if (!implementation || typeof implementation !== "object") {
      missingFilesSet.add(`${template?.id || "unknown"}:implementation`);
      continue;
    }
    const packageName = typeof implementation.package === "string" ? implementation.package : "";
    const engineRel = typeof implementation.engine === "string" ? implementation.engine : "";
    const rendererRel = typeof implementation.renderer === "string" ? implementation.renderer : "";
    const presetRel = typeof implementation.preset === "string" ? implementation.preset : "";
    let ready = true;
    const checkedRefs = [];
    for (const rel of [engineRel, rendererRel, presetRel]) {
      const file = safeFile(templateRoot, rel);
      if (!file) {
        ready = false;
        missingFilesSet.add(rel || `${template?.id || "unknown"}:path`);
        continue;
      }
      try {
        await import_promises4.default.access(file);
        checkedRefs.push(rel);
      } catch {
        ready = false;
        missingFilesSet.add(rel);
      }
    }
    const packageRoot = safeFile(templateRoot, packageName);
    if (!packageRoot) {
      ready = false;
      missingFilesSet.add(`${template?.id || "unknown"}:package`);
    }
    if (ready && packageRoot) {
      const packageJsonPath = import_node_path4.default.join(packageRoot, "package.json");
      const packageJson = await readJson2(packageJsonPath);
      if (packageJson?.dependencies?.["@napi-rs/canvas"] !== "0.1.100") {
        ready = false;
        missingPackagesSet.add(`${packageName}:@napi-rs/canvas@0.1.100`);
      }
      const presetFile = safeFile(templateRoot, presetRel);
      const preset = presetFile ? await readJson2(presetFile) : null;
      if (!preset) {
        ready = false;
        missingFilesSet.add(presetRel);
      } else {
        for (const assetPath of [...new Set(collectStrings(preset).filter((value) => value.startsWith("assets/")))]) {
          const assetFile = safeFile(packageRoot, assetPath);
          if (!assetFile) {
            ready = false;
            missingFilesSet.add(`${packageName}/${assetPath}`);
            continue;
          }
          try {
            await import_promises4.default.access(assetFile);
          } catch {
            ready = false;
            missingFilesSet.add(`${packageName}/${assetPath}`);
          }
        }
      }
    }
    if (ready) {
      const engine = safeFile(templateRoot, engineRel);
      const expectedHash = implementation.engineSHA256;
      if (typeof expectedHash !== "string" || !/^[a-f0-9]{64}$/i.test(expectedHash) || await fileHash(engine) !== expectedHash.toLowerCase()) {
        ready = false;
        missingFilesSet.add(`${engineRel}:sha256`);
      }
    }
    if (ready) referencesVerifiedCount++;
    else if (packageName) missingPackagesSet.add(packageName);
    if (!ready && typeof implementation.sourceArchive === "string")
      missingPackagesSet.add(implementation.sourceArchive);
    const contract = contratoDeMotor(implementation);
    if (ready && canvasDependencyReady && ffmpegAvailable && passedContracts.has(contract)) renderReadyCount++;
  }
  const directorState = options.directorState;
  const connectedProfileCount = directorState?.profiles?.filter((profile) => profile.connected && profile.planUsageEnabled).length || 0;
  const chatgptConnected = !!directorState?.activeProfileId && !!directorState.profiles?.some((profile) => profile.id === directorState.activeProfileId && profile.connected && profile.planUsageEnabled);
  const environment = options.environment || process.env;
  const blockers = [];
  const jevKeyStored = !!(await import_promises4.default.stat(import_node_path4.default.join(options.userDataPath, "jev", "key.bin")).catch(() => null))?.isFile();
  if (!assets.length || missingFiles || verifiedFiles !== assets.length)
    blockers.push("La biblioteca persistente no tiene todos los recursos instalados y validados.");
  if (!templates.length || referencesVerifiedCount !== templates.length)
    blockers.push(`Hay referencias de plantillas sin validar (${referencesVerifiedCount}/${templates.length || 40}).`);
  if (!canvasDependencyReady) blockers.push("Falta la dependencia exacta @napi-rs/canvas@0.1.100 en la biblioteca persistente.");
  if (!ffmpegAvailable) blockers.push("No se encontr\xF3 un ejecutable FFmpeg v\xE1lido para los motores del paquete.");
  const requiredContractsPassed = expectedContracts.size > 0 && [...expectedContracts].every((contract) => passedContracts.has(contract));
  if (!requiredContractsPassed) blockers.push("Faltan renders de prueba correctos para uno o m\xE1s contratos de motor Canvas.");
  if (renderReadyCount !== templates.length)
    blockers.push(`Las plantillas no est\xE1n listas para render (${renderReadyCount}/${templates.length || 40}); se requieren referencias, dependencias y los tres renders de contrato.`);
  if (!jevKeyStored) blockers.push("TypeSafe Jev requiere una clave guardada con el mecanismo seguro.");
  blockers.push("Falta validar la llamada real de Jev y completar la integraci\xF3n de sus selecciones con el render.");
  if (!chatgptConnected)
    blockers.push("No hay una cuenta ChatGPT conectada y activa en Cipher para la direccion creativa.");
  const configuredProviders = [
    environment.PEXELS_API_KEY ? "Pexels (integrado solo para video)" : null,
    environment.PIXABAY_API_KEY ? "Pixabay (integrado solo para video)" : null,
    environment.COVERR_API_KEY ? "Coverr (integrado solo para video)" : null
  ].filter((value) => !!value);
  return {
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    readyForAutomaticRender: blockers.length === 0,
    library: {
      installed: !!assets.length && verifiedFiles === assets.length && missingFiles === 0,
      version,
      heroCore,
      support,
      verifiedFiles,
      missingFiles,
      path: pointerIsSafe ? versionRoot : null
    },
    templates: {
      catalogVersion: typeof templateIndex?.catalogVersion === "string" ? templateIndex.catalogVersion : null,
      version: templateVersion,
      path: templatePointerIsSafe ? templateRoot : null,
      metadataCount: templates.length,
      referencesVerifiedCount,
      renderReadyCount,
      canvasDependencyVersion,
      ffmpegAvailable,
      contractSmokeTests: contractTests,
      missingPackages: [...missingPackagesSet].sort(),
      missingFiles: [...missingFilesSet].sort()
    },
    providers: {
      chatgpt: { connected: chatgptConnected, connectedProfileCount },
      deepseek: { configured: !!environment.DEEPSEEK_API_KEY, model: "deepseek-chat" },
      jev: { identified: true, provider: "TypeSafe", model: "jev-latest", keyStored: jevKeyStored },
      externalImageSearch: { available: false, configuredProviders }
    },
    blockers
  };
}

// src/main/visuals/instalar-tanda.ts
var ErrorInstalacion = class extends Error {
  constructor(codigo, mensaje, detalle = []) {
    super(mensaje);
    this.codigo = codigo;
    this.detalle = detalle;
  }
};
var leerJson2 = async (f) => JSON.parse(await import_promises5.default.readFile(f, "utf8"));
var escribirJson = async (f, v) => {
  const tmp = f + "." + process.pid + ".tmp";
  await import_promises5.default.writeFile(tmp, JSON.stringify(v, null, 2) + "\n", "utf8");
  await import_promises5.default.rename(tmp, f);
};
var existe2 = async (f) => !!await import_promises5.default.stat(f).catch(() => null);
var versionSegura = (v) => typeof v === "string" && /^[A-Za-z0-9._-]{1,80}$/.test(v);
var sha2562 = async (f) => (0, import_node_crypto4.createHash)("sha256").update(await import_promises5.default.readFile(f)).digest("hex");
async function ficheros(raiz, rel = "") {
  const salida = [];
  for (const e of await import_promises5.default.readdir(import_node_path5.default.join(raiz, rel), { withFileTypes: true })) {
    const r = import_node_path5.default.join(rel, e.name);
    if (e.isDirectory()) salida.push(...await ficheros(raiz, r));
    else salida.push(r);
  }
  return salida;
}
async function siguienteVersion(libraryRoot, fecha = /* @__PURE__ */ new Date()) {
  const dia = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}-${String(fecha.getDate()).padStart(2, "0")}`;
  for (let n = 1; n < 1e3; n++) {
    const v = `${dia}.${n}`;
    if (!await existe2(import_node_path5.default.join(libraryRoot, "versions", `templates-${v}`))) return v;
  }
  throw new ErrorInstalacion("SIN_VERSION", "No encuentro un n\xFAmero de versi\xF3n libre para hoy.");
}
function cipherAbierta() {
  if (process.platform !== "win32") return false;
  try {
    const r = (0, import_node_child_process3.spawnSync)("tasklist", ["/FO", "CSV", "/NH"], { encoding: "utf8", windowsHide: true });
    return /"(cipher[^"]*|electron)\.exe"/i.test(r.stdout || "");
  } catch {
    return false;
  }
}
async function humoReal(ctx) {
  const { biblioteca, plantilla, carpeta, ffmpeg } = ctx;
  const id = String(plantilla.id);
  await import_promises5.default.mkdir(import_node_path5.default.join(carpeta, "clips"), { recursive: true });
  await import_promises5.default.mkdir(import_node_path5.default.join(carpeta, "previews"), { recursive: true });
  const salida = import_node_path5.default.join(carpeta, "clips", id + ".mp4");
  const preview = import_node_path5.default.join(carpeta, "previews", id + ".jpg");
  const ini = Date.now();
  try {
    const info = await createTestConfig(biblioteca, id, import_node_path5.default.join(carpeta, id + ".json"), [], void 0, void 0, void 0, 3);
    await renderOne(biblioteca, info, salida, preview);
    const v = await inspeccionarVideo(ffmpeg, salida);
    const ok = v.frames === 90 && v.ancho === 1080 && v.alto === 1920 && (v.fps === null || v.fps === 30) && !v.audio;
    return {
      passed: ok,
      durationMs: Date.now() - ini,
      width: v.ancho,
      height: v.alto,
      fps: v.fps,
      frames: v.frames,
      previewPath: preview,
      outputPath: salida,
      error: ok ? void 0 : `sali\xF3 ${v.frames} cuadros, ${v.ancho}x${v.alto}, audio=${v.audio}`
    };
  } catch (e) {
    return {
      passed: false,
      durationMs: Date.now() - ini,
      width: null,
      height: null,
      fps: null,
      frames: null,
      previewPath: preview,
      outputPath: salida,
      error: String(e.message).slice(0, 500)
    };
  }
}
async function instalarTanda(o) {
  const dicho = o.alProgreso || (() => {
  });
  const avisos = [];
  const libraryRoot = import_node_path5.default.join(o.userData, "visuals-library");
  const punteroFile = import_node_path5.default.join(libraryRoot, "active-resources.json");
  if (!await existe2(punteroFile)) throw new ErrorInstalacion("SIN_BIBLIOTECA", `No hay biblioteca de Visuales en ${libraryRoot}.`);
  const puntero = await leerJson2(punteroFile);
  if (!versionSegura(puntero.templateVersion)) throw new ErrorInstalacion("PUNTERO_INVALIDO", "El puntero no tiene una versi\xF3n de plantillas v\xE1lida.");
  const actualRel = import_node_path5.default.join("versions", `templates-${puntero.templateVersion}`);
  if (import_node_path5.default.normalize(String(puntero.templatePath || "")) !== actualRel)
    throw new ErrorInstalacion("PUNTERO_INVALIDO", `templatePath debe ser exactamente ${actualRel}.`);
  const actualRoot = import_node_path5.default.join(libraryRoot, actualRel);
  const indiceActual = await leerJson2(import_node_path5.default.join(actualRoot, "metadata", "indice-plantillas.json"));
  const informeActual = await leerJson2(import_node_path5.default.join(actualRoot, "install-report.json"));
  const nodeModules = import_node_path5.default.join(actualRoot, "node_modules");
  const canvas = await localizarCanvas(actualRoot, nodeModules);
  if (!canvas.dir) throw new ErrorInstalacion("SIN_CANVAS", `La versi\xF3n activa no tiene @napi-rs/canvas@${CANVAS_EXACTO}.`);
  const ffmpeg = o.ffmpeg || String(informeActual.ffmpegPath || "");
  const hayFfmpeg = o.dependencias?.ffmpegDisponible ?? ffmpegDisponible;
  if (!ffmpeg || !await hayFfmpeg(ffmpeg)) throw new ErrorInstalacion("SIN_FFMPEG", `No puedo ejecutar ffmpeg (${ffmpeg || "sin ruta"}).`);
  const tanda = import_node_path5.default.resolve(o.tanda);
  const nuevas = await cargarIndice(tanda);
  const idsInstalados = new Set(indiceActual.templates.map((t) => String(t.id)));
  const sustituidas = nuevas.filter((t) => idsInstalados.has(String(t.id))).map((t) => String(t.id));
  if (sustituidas.length && !o.actualiza)
    throw new ErrorInstalacion(
      "ID_YA_INSTALADO",
      `${sustituidas.length} plantillas de la tanda ya est\xE1n instaladas (${sustituidas.slice(0, 5).join(", ")}${sustituidas.length > 5 ? "\u2026" : ""}). Para sustituirlas hay que pedirlo expresamente con \`actualiza\` (--actualiza en la CLI).`
    );
  const anadidas = nuevas.filter((t) => !idsInstalados.has(String(t.id))).map((t) => String(t.id));
  const idsTanda = new Set(nuevas.map((t) => String(t.id)));
  const shaPorMotor = new Map(nuevas.map((t) => [String(t.implementation?.engine || ""), String(t.implementation?.engineSHA256 || "")]));
  const huerfanas = indiceActual.templates.filter((t) => {
    if (idsTanda.has(String(t.id))) return false;
    const impl = t.implementation || {};
    const shaNuevo = shaPorMotor.get(String(impl.engine || ""));
    return !!shaNuevo && shaNuevo !== String(impl.engineSHA256 || "");
  });
  if (huerfanas.length)
    throw new ErrorInstalacion(
      "MOTOR_COMPARTIDO",
      `La tanda cambia un motor que usan ${huerfanas.length} plantillas que NO trae. Como cada plantilla declara el hash de su motor y la puerta de Cipher es todo-o-nada, se quedar\xEDa sin Visuales. A\xF1ade esas plantillas a la tanda.`,
      huerfanas.map((t) => `${t.id} usa ${t.implementation.engine} y no est\xE1 en la tanda`)
    );
  dicho(`tanda: ${nuevas.length} plantillas (${anadidas.length} nuevas, ${sustituidas.length} que sustituyen); instaladas hoy: ${indiceActual.templates.length}`);
  dicho("validaci\xF3n est\xE1tica\u2026");
  const hallazgos = await validarEstatico(tanda, nuevas, { catalogo: indiceActual.templates, actualiza: o.actualiza });
  const errores = hallazgos.filter((h) => h.nivel === "error");
  if (errores.length) throw new ErrorInstalacion(
    "TANDA_NO_VALIDA",
    `La tanda tiene ${errores.length} errores; no se instala nada.`,
    errores.map((h) => `${h.id} ${h.codigo}: ${h.mensaje}`)
  );
  if (o.dependencias?.validarRender !== false) {
    dicho(`validaci\xF3n con render (${nuevas.length} plantillas \xD7 4 casos)\u2026`);
    const trabajoVal = await import_promises5.default.mkdtemp(import_node_path5.default.join(import_node_os.default.tmpdir(), "instalar-val-"));
    try {
      const r = await validarConRender(tanda, nuevas, {
        canvasDir: canvas.dir,
        ffmpeg,
        trabajo: trabajoVal,
        salida: import_node_path5.default.join(trabajoVal, "salida"),
        paralelo: o.paralelo ?? 3
      });
      const e2 = r.hallazgos.filter((h) => h.nivel === "error");
      if (e2.length) throw new ErrorInstalacion(
        "TANDA_NO_VALIDA",
        `El render de la tanda tiene ${e2.length} errores; no se instala nada.`,
        e2.map((h) => `${h.id} ${h.codigo}: ${h.mensaje}`)
      );
    } finally {
      await import_promises5.default.rm(trabajoVal, { recursive: true, force: true });
    }
  }
  const version = o.version ?? await siguienteVersion(libraryRoot);
  if (!versionSegura(version)) throw new ErrorInstalacion("VERSION_INVALIDA", `Versi\xF3n no v\xE1lida: ${version}`);
  const destino = import_node_path5.default.join(libraryRoot, "versions", `templates-${version}`);
  if (await existe2(destino)) throw new ErrorInstalacion("VERSION_EXISTE", `Ya existe ${destino}; una versi\xF3n instalada no se sobrescribe.`);
  const trabajo = import_node_path5.default.join(libraryRoot, "versions", `.instalando-templates-${version}`);
  await import_promises5.default.rm(trabajo, { recursive: true, force: true });
  dicho("copiando la versi\xF3n activa (sin las carpetas externas/)\u2026");
  await import_promises5.default.cp(actualRoot, trabajo, { recursive: true, filter: (src) => {
    const p = import_node_path5.default.relative(actualRoot, src).split(import_node_path5.default.sep);
    return !(p[0] === "packages" && p[2] === "externas" && p.length > 3);
  } });
  try {
    for (const dirPaquete of await import_promises5.default.readdir(import_node_path5.default.join(trabajo, "packages")))
      await import_promises5.default.mkdir(import_node_path5.default.join(trabajo, "packages", dirPaquete, "externas"), { recursive: true });
    dicho(o.actualiza ? "a\xF1adiendo la tanda (sustituyendo lo que ya estaba)\u2026" : "a\xF1adiendo la tanda\u2026");
    const ficherosTanda = [];
    const pisados = [];
    for (const rel of await ficheros(tanda)) {
      const p = rel.split(import_node_path5.default.sep);
      const esPaquete = p[0] === "packages" && p.length >= 3, esPreset = p[0] === "presets" && p.length === 2;
      if (!esPaquete && !esPreset) continue;
      if (esPaquete && p[2] === "externas") continue;
      const dest = import_node_path5.default.join(trabajo, rel);
      if (await existe2(dest)) {
        if (!o.actualiza) throw new ErrorInstalacion("CONFLICTO", `${rel} ya existe en la versi\xF3n activa: una tanda no pisa archivos instalados.`);
        pisados.push(rel.split(import_node_path5.default.sep).join("/"));
      }
      await import_promises5.default.mkdir(import_node_path5.default.dirname(dest), { recursive: true });
      await import_promises5.default.copyFile(import_node_path5.default.join(tanda, rel), dest);
      ficherosTanda.push({ path: rel.split(import_node_path5.default.sep).join("/"), sha256: await sha2562(dest), bytes: (await import_promises5.default.stat(dest)).size });
    }
    for (const t2 of nuevas) await import_promises5.default.mkdir(import_node_path5.default.join(trabajo, String(t2.implementation.package), "externas"), { recursive: true });
    const ahora = (/* @__PURE__ */ new Date()).toISOString();
    const nombreTanda = import_node_path5.default.basename(tanda);
    const porId = new Map(nuevas.map((t2) => [String(t2.id), t2]));
    const templates = [
      ...indiceActual.templates.map((t2) => porId.get(String(t2.id)) ?? t2),
      ...nuevas.filter((t2) => !idsInstalados.has(String(t2.id)))
    ];
    const indice = {
      ...indiceActual,
      catalogVersion: version,
      counts: { ...indiceActual.counts || {}, entries: templates.length },
      tandasInstaladas: [
        ...indiceActual.tandasInstaladas || [],
        {
          tanda: nombreTanda,
          ids: nuevas.map((t2) => t2.id),
          instaladaEn: ahora,
          version,
          ...sustituidas.length ? { sustituyeA: sustituidas } : {}
        }
      ],
      templates
    };
    await escribirJson(import_node_path5.default.join(trabajo, "metadata", "indice-plantillas.json"), indice);
    const jevFile = import_node_path5.default.join(trabajo, "metadata", "indice-jev.json");
    const jevActual = await existe2(jevFile) ? await leerJson2(jevFile) : { rules: indiceActual.selectionRules || [] };
    await escribirJson(jevFile, {
      ...jevActual,
      catalogVersion: version,
      templates: indice.templates.map((t2) => ({
        id: t2.id,
        name: t2.name,
        description: t2.description,
        motion: t2.motion,
        family: t2.family,
        imageSlots: t2.imageSlots,
        editableFields: t2.editableFields,
        fixedElements: t2.fixedElements,
        constraints: t2.constraints
      }))
    });
    const carpetaHumo = import_node_path5.default.join(libraryRoot, "test-projects", `instalacion-${version}`);
    await import_promises5.default.mkdir(carpetaHumo, { recursive: true });
    const biblioteca = {
      libraryRoot,
      resourceRoot: import_node_path5.default.resolve(libraryRoot, String(puntero.resourcesPath || "")),
      templateRoot: trabajo,
      pointer: puntero,
      assets: /* @__PURE__ */ new Map(),
      templates: indice.templates,
      ffmpegPath: ffmpeg
    };
    const representantes = /* @__PURE__ */ new Map();
    for (const t2 of indice.templates) {
      const c = contratoDeMotor(t2.implementation);
      if (!representantes.has(c)) representantes.set(c, t2);
    }
    const humo = o.dependencias?.humo ?? humoReal;
    const pruebas = [];
    for (const [contrato, t2] of representantes) {
      dicho(`prueba de contrato ${contrato} con ${t2.id}\u2026`);
      const r = await humo({ biblioteca, plantilla: t2, carpeta: carpetaHumo, ffmpeg });
      pruebas.push({
        contract: contrato,
        engine: t2.implementation.engine,
        renderer: t2.implementation.renderer,
        templateId: t2.id,
        passed: r.passed,
        durationMs: r.durationMs,
        durationSeconds: 3,
        width: r.width,
        height: r.height,
        fps: r.fps,
        frames: r.frames,
        engineSHA256: t2.implementation.engineSHA256,
        previewPath: r.previewPath,
        outputPath: r.outputPath,
        ...r.error ? { error: r.error } : {}
      });
    }
    const falladas = pruebas.filter((p) => !p.passed);
    if (falladas.length) throw new ErrorInstalacion(
      "PRUEBA_DE_CONTRATO",
      "Una prueba de contrato fall\xF3 en la carpeta instalada; no se activa nada.",
      falladas.map((p) => `${p.contract} (${p.templateId}): ${p.error}`)
    );
    await escribirJson(import_node_path5.default.join(trabajo, "install-report.json"), {
      ...informeActual,
      catalogVersion: version,
      templateCount: indice.templates.length,
      uniqueTemplateIds: new Set(indice.templates.map((t2) => t2.id)).size,
      referencesVerified: indice.templates.length,
      engineContracts: [...new Set(indice.templates.map((t2) => `${contratoDeMotor(t2.implementation).split(":")[0]}:${t2.implementation.engine}`))],
      importedAt: ahora,
      contractSmokeTests: pruebas,
      smokeTestProjectPath: carpetaHumo,
      staticValidation: "passed",
      renderSmokeTests: `passed: ${pruebas.length} engine/renderer contracts (${pruebas.map((p) => p.templateId).join("/")}); la tanda ${nombreTanda} se valid\xF3 plantilla por plantilla en 4 casos`,
      tandas: [...informeActual.tandas || [], { tanda: nombreTanda, ids: nuevas.map((t2) => t2.id), importedAt: ahora, files: ficherosTanda }],
      activated: false
    });
    await import_promises5.default.rename(trabajo, destino);
    dicho(`versi\xF3n ${version} creada`);
    const pruebasResumen = pruebas.map((p) => ({ contrato: p.contract, plantilla: p.templateId, ok: !!p.passed }));
    if (o.activar === false) {
      return {
        version,
        ruta: destino,
        plantillasNuevas: anadidas,
        plantillasSustituidas: sustituidas,
        ficherosPisados: pisados,
        total: indice.templates.length,
        activada: false,
        pruebasDeContrato: pruebasResumen,
        preparacion: null,
        avisos
      };
    }
    if (cipherAbierta()) avisos.push("Parece que Cipher est\xE1 abierta. Ci\xE9rrala y vuelve a abrirla para que lea la versi\xF3n nueva.");
    const anterior = import_node_path5.default.join(libraryRoot, "active-resources.previous.json");
    await escribirJson(anterior, { ...puntero, guardadoEn: ahora, motivo: `antes de activar templates-${version}` });
    await escribirJson(import_node_path5.default.join(libraryRoot, `active-resources.antes-de-${version}.json`), puntero);
    await escribirJson(punteroFile, {
      ...puntero,
      templateVersion: version,
      templatePath: import_node_path5.default.join("versions", `templates-${version}`).split(import_node_path5.default.sep).join("/"),
      templateStatus: "validated-contract-samples",
      activatedAt: ahora
    });
    const prep = await getVisualsReadiness({ userDataPath: o.userData });
    const t = prep.templates;
    if (t.metadataCount !== indice.templates.length || t.renderReadyCount !== t.metadataCount || t.missingFiles.length || t.missingPackages.length) {
      await escribirJson(punteroFile, puntero);
      throw new ErrorInstalacion(
        "PUERTA_DE_CIPHER",
        `La preparaci\xF3n de Cipher qued\xF3 en ${t.renderReadyCount}/${t.metadataCount}; se devolvi\xF3 el puntero a ${puntero.templateVersion}.`,
        [...t.missingFiles, ...t.missingPackages]
      );
    }
    const informe = await leerJson2(import_node_path5.default.join(destino, "install-report.json"));
    await escribirJson(import_node_path5.default.join(destino, "install-report.json"), { ...informe, activated: true });
    return {
      version,
      ruta: destino,
      plantillasNuevas: anadidas,
      plantillasSustituidas: sustituidas,
      ficherosPisados: pisados,
      total: indice.templates.length,
      activada: true,
      pruebasDeContrato: pruebasResumen,
      preparacion: { metadataCount: t.metadataCount, renderReadyCount: t.renderReadyCount },
      avisos
    };
  } catch (e) {
    if (!await existe2(destino)) await import_promises5.default.rm(trabajo, { recursive: true, force: true });
    throw e;
  }
}
async function revertirTanda(userData) {
  const libraryRoot = import_node_path5.default.join(userData, "visuals-library");
  const anterior = import_node_path5.default.join(libraryRoot, "active-resources.previous.json");
  if (!await existe2(anterior)) throw new ErrorInstalacion("SIN_COPIA", "No hay un puntero anterior guardado (active-resources.previous.json).");
  const guardado = await leerJson2(anterior);
  const actual = await leerJson2(import_node_path5.default.join(libraryRoot, "active-resources.json"));
  if (!versionSegura(guardado.templateVersion) || !await existe2(import_node_path5.default.join(libraryRoot, "versions", `templates-${guardado.templateVersion}`)))
    throw new ErrorInstalacion("SIN_VERSION", `La versi\xF3n anterior (${guardado.templateVersion}) ya no est\xE1 en disco.`);
  const { guardadoEn, motivo, ...limpio } = guardado;
  await escribirJson(import_node_path5.default.join(libraryRoot, "active-resources.json"), { ...limpio, activatedAt: (/* @__PURE__ */ new Date()).toISOString() });
  return { restaurada: guardado.templateVersion, desde: actual.templateVersion };
}

// scripts/instalar-tanda-cli.ts
var AYUDA = `
INSTALADOR DE TANDAS DE PLANTILLAS DE CIPHER

  node instalar-tanda-plantillas.cjs --tanda <carpeta> [opciones]     instala una tanda
  node instalar-tanda-plantillas.cjs --revertir [--userdata <carpeta>]  vuelve a la versi\xF3n anterior

Instala la tanda como una VERSI\xD3N NUEVA junto a las plantillas que ya hay y la activa. No se
sobrescribe nada: la versi\xF3n anterior queda intacta y --revertir devuelve el puntero.

Antes de tocar nada valida la tanda (est\xE1tica + render de 4 casos por plantilla) y se niega si hay
errores. Despu\xE9s comprueba con la propia puerta de preparaci\xF3n de Cipher que TODAS las plantillas
quedan listas, y si no devuelve el puntero al instante.

Opciones:
  --tanda <carpeta>     la tanda: metadata/indice-plantillas.json, presets/ y packages/
  --userdata <carpeta>  datos de Cipher (por defecto %APPDATA%\\cipher-studio)
  --version <v>         nombre de la versi\xF3n (por defecto AAAA-MM-DD.n)
  --sin-activar         deja la versi\xF3n creada y probada, pero NO cambia el puntero
  --actualiza           permite que la tanda SUSTITUYA plantillas ya instaladas (mismo id)
  --ffmpeg <ruta>       ffmpeg (por defecto el de la versi\xF3n activa)
  --paralelo <n>        renders simult\xE1neos en la validaci\xF3n (3)
  --revertir            devuelve el puntero a la versi\xF3n anterior

Por defecto una tanda solo A\xD1ADE: si trae un id que ya existe, la instalaci\xF3n se para, porque
pisar una plantilla instalada cambia v\xEDdeos que ya la usan. --actualiza es la forma de pedir ese
cambio a prop\xF3sito, y hay que escribirlo. No relaja nada m\xE1s: la versi\xF3n nueva se valida entera
igual, y si la puerta de Cipher no da listas TODAS las plantillas, el puntero vuelve solo.

Tras instalar: cierra y abre Cipher para que lea la versi\xF3n nueva.
C\xF3digo de salida: 0 bien \xB7 1 no se instal\xF3 (nada cambi\xF3) \xB7 2 uso incorrecto.
`;
function parsear(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (["--revertir", "--sin-activar", "--actualiza", "--ayuda", "-h", "--help"].includes(a)) o[a.replace(/^-+/, "")] = true;
    else if (a.startsWith("--")) o[a.slice(2)] = argv[++i] ?? "";
  }
  return o;
}
async function main() {
  const o = parsear(process.argv.slice(2));
  if (o.ayuda || o.h || o.help) {
    console.log(AYUDA);
    return 0;
  }
  const userData = import_node_path6.default.resolve(typeof o.userdata === "string" && o.userdata ? o.userdata : process.env.APPDATA ? import_node_path6.default.join(process.env.APPDATA, "cipher-studio") : import_node_path6.default.join(import_node_os2.default.homedir(), ".config", "cipher-studio"));
  try {
    if (o.revertir) {
      const r2 = await revertirTanda(userData);
      console.log(`
\u2714 Puntero devuelto: ${r2.desde} \u2192 ${r2.restaurada}
  Cierra y abre Cipher para que lea esa versi\xF3n.`);
      return 0;
    }
    if (typeof o.tanda !== "string" || !o.tanda) {
      console.log(AYUDA);
      return 2;
    }
    console.log(`
Biblioteca: ${import_node_path6.default.join(userData, "visuals-library")}`);
    const r = await instalarTanda({
      tanda: o.tanda,
      userData,
      version: typeof o.version === "string" ? o.version : void 0,
      activar: !o["sin-activar"],
      actualiza: !!o.actualiza,
      ffmpeg: typeof o.ffmpeg === "string" && o.ffmpeg ? o.ffmpeg : void 0,
      paralelo: typeof o.paralelo === "string" ? Number(o.paralelo) || 3 : 3,
      alProgreso: (m) => console.log("  \u25B8 " + m)
    });
    const lista = (ids) => ids.length > 4 ? `${ids[0]}\u2013${ids.at(-1)}` : ids.join(", ");
    console.log(`
\u2714 Instalada la versi\xF3n ${r.version}: ${r.total} plantillas en total.`);
    if (r.plantillasNuevas.length) console.log(`    ${r.plantillasNuevas.length} nuevas (${lista(r.plantillasNuevas)})`);
    if (r.plantillasSustituidas.length)
      console.log(`    ${r.plantillasSustituidas.length} SUSTITUIDAS (${lista(r.plantillasSustituidas)}), ${r.ficherosPisados.length} archivos reemplazados`);
    for (const p of r.pruebasDeContrato) console.log(`    ${p.ok ? "\u2714" : "\u2718"} contrato ${p.contrato} (${p.plantilla})`);
    if (r.activada) console.log(`  Puerta de Cipher: ${r.preparacion.renderReadyCount}/${r.preparacion.metadataCount} plantillas listas. VERSI\xD3N ACTIVA.`);
    else console.log("  NO activada (--sin-activar). Para activarla, vuelve a ejecutar sin esa opci\xF3n.");
    for (const a of r.avisos) console.log("  \u26A0 " + a);
    if (r.activada) console.log("\n  Cierra y abre Cipher para que lea la versi\xF3n nueva.\n  Para deshacerlo:  node instalar-tanda-plantillas.cjs --revertir");
    return 0;
  } catch (e) {
    if (e instanceof ErrorInstalacion) {
      console.error(`
\u2718 ${e.message}  [${e.codigo}]`);
      for (const d of e.detalle.slice(0, 40)) console.error("    " + d);
      console.error("\n  No se ha cambiado nada en la versi\xF3n activa.");
      return 1;
    }
    throw e;
  }
}
main().then((c) => process.exit(c), (e) => {
  console.error(e);
  process.exit(2);
});
