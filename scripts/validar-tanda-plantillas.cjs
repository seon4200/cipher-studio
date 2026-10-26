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

// scripts/validar-tanda-cli.ts
var import_promises4 = __toESM(require("node:fs/promises"));
var import_node_path4 = __toESM(require("node:path"));

// src/main/visuals/validar-tanda.ts
var import_promises3 = __toESM(require("node:fs/promises"));
var import_node_fs = __toESM(require("node:fs"));
var import_node_path3 = __toESM(require("node:path"));
var import_node_os = __toESM(require("node:os"));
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
var HISTORICOS = [
  ["p01-p10", "p-scenes"],
  ["p17-p35", "p-scenes"],
  ["r01-r28", "r-scenes"]
];
function contratoDeclarado(impl) {
  if (typeof impl.configContract === "string" && impl.configContract in CONTRATOS) return impl.configContract;
  const motor = typeof impl.engine === "string" ? impl.engine : "";
  return HISTORICOS.find(([carpeta]) => motor.includes(carpeta))?.[1] ?? null;
}
function familiaDeMotor(impl) {
  const contrato = impl ? contratoDeclarado(impl) : null;
  return contrato ? CONTRATOS[contrato] : null;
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
async function validarEstatico(raiz, entradas, opciones2 = {}) {
  const h = [];
  const err = (id, codigo, mensaje) => h.push({ id, nivel: "error", codigo, mensaje });
  const aviso = (id, codigo, mensaje) => h.push({ id, nivel: "aviso", codigo, mensaje });
  const vistos = /* @__PURE__ */ new Set();
  const descripciones = /* @__PURE__ */ new Map();
  const idsDeLaTanda = new Set(entradas.map((t) => String(t?.id)));
  const catalogoAjeno = (opciones2.catalogo || []).filter((t) => !(opciones2.actualiza && idsDeLaTanda.has(String(t?.id))));
  for (const t of catalogoAjeno) if (t?.description) descripciones.set(String(t.description).trim().toLowerCase(), String(t.id));
  const idsCatalogo = new Set(catalogoAjeno.map((t) => String(t?.id)));
  const idsSustituidos = new Set((opciones2.catalogo || []).map((t) => String(t?.id)).filter((id) => idsDeLaTanda.has(id)));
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
      const esperadoFondo = (opciones2.fondoEstandar ?? FONDO_NEGRO_SHA256).toLowerCase();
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
async function validarConRender(raiz, entradas, opciones2) {
  const hallazgos = [];
  const resultados = [];
  const err = (id, codigo, mensaje) => hallazgos.push({ id, nivel: "error", codigo, mensaje });
  const aviso = (id, codigo, mensaje) => hallazgos.push({ id, nivel: "aviso", codigo, mensaje });
  await import_promises3.default.mkdir(opciones2.trabajo, { recursive: true });
  await import_promises3.default.mkdir(import_node_path3.default.join(opciones2.salida, "hojas"), { recursive: true });
  const fx = await crearFixtures(opciones2.canvasDir, import_node_path3.default.join(opciones2.trabajo, "fixtures"));
  const biblioteca = {
    libraryRoot: raiz,
    resourceRoot: raiz,
    templateRoot: raiz,
    pointer: {},
    assets: /* @__PURE__ */ new Map(),
    templates: entradas,
    ffmpegPath: opciones2.ffmpeg
  };
  process.env.NODE_PATH = [opciones2.canvasDir, process.env.NODE_PATH].filter(Boolean).join(import_node_path3.default.delimiter);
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
      const dir = import_node_path3.default.join(opciones2.trabajo, id, String(i));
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
        const v = await inspeccionarVideo(opciones2.ffmpeg, mp4);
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
      const hoja = import_node_path3.default.join(opciones2.salida, "hojas", `${id}.jpg`);
      const r = await ejecutar(opciones2.ffmpeg, [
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
  const n = Math.max(1, Math.min(opciones2.paralelo ?? 3, 8));
  await Promise.all(Array.from({ length: n }, async () => {
    while (cola.length) {
      const t = cola.shift();
      resultados.push(await procesar(t));
      opciones2.alProgreso?.(`render ${++hechas}/${entradas.length}: ${t.id}`);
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
function informeMarkdown(datos) {
  const errores = datos.hallazgos.filter((x) => x.nivel === "error");
  const avisos = datos.hallazgos.filter((x) => x.nivel === "aviso");
  const L = [];
  L.push(
    `# Validaci\xF3n de la tanda \`${import_node_path3.default.basename(datos.tanda)}\``,
    "",
    `Fecha: ${datos.fecha}`,
    "",
    `**${datos.ids.length} plantillas \xB7 ${errores.length} errores \xB7 ${avisos.length} avisos** \u2014 ${errores.length ? "\u274C NO ENTREGAR todav\xEDa" : "\u2705 sin errores"}`,
    ""
  );
  L.push("| plantilla | errores | avisos | render |", "|---|---|---|---|");
  for (const id of datos.ids) {
    const e = errores.filter((x) => x.id === id).length;
    const a = avisos.filter((x) => x.id === id).length;
    const r = datos.render?.find((x) => x.id === id);
    const rr = r ? r.escenarios.map((s) => s.ok ? "\u2714" : "\u2718").join(" ") : "\u2014";
    L.push(`| ${id} | ${e || "\xB7"} | ${a || "\xB7"} | ${rr} |`);
  }
  if (errores.length) {
    L.push("", "## Errores (hay que corregirlos)", "");
    for (const x of errores) L.push(`- **${x.id}** \`${x.codigo}\` \u2014 ${x.mensaje}`);
  }
  if (avisos.length) {
    L.push("", "## Avisos (revisar)", "");
    for (const x of avisos) L.push(`- **${x.id}** \`${x.codigo}\` \u2014 ${x.mensaje}`);
  }
  if (datos.render?.some((r) => r.hoja)) L.push(
    "",
    "## Hojas de contacto",
    "",
    "Una por plantilla en `hojas/<ID>.jpg`, con cuatro fotogramas: vac\xEDo 3 s \xB7 lleno 3 s \xB7 lleno 1,33 s \xB7 lleno 6 s.",
    "**M\xEDrelas**: ninguna medida detecta una imagen del ejemplo que sigue ah\xED, un r\xF3tulo que se sale de su caja o un marco roto en el hueco vac\xEDo."
  );
  return L.join("\n") + "\n";
}
var trabajoTemporal = () => import_node_path3.default.join(import_node_os.default.tmpdir(), "validar-tanda-" + Date.now());

// scripts/validar-tanda-cli.ts
var AYUDA = `
VALIDADOR DE TANDAS DE PLANTILLAS DE CIPHER

  node validar-tanda-plantillas.cjs <carpeta-de-la-tanda> [opciones]

La tanda tiene la forma de una versi\xF3n instalada, solo con lo nuevo:
  <tanda>/metadata/indice-plantillas.json
  <tanda>/presets/<ID>.json
  <tanda>/packages/<paquete>/...

Opciones:
  --canvas <carpeta>    node_modules que contiene @napi-rs/canvas ${CANVAS_EXACTO}
                        (por defecto: <tanda>/node_modules, <tanda>/../node_modules y NODE_PATH)
  --ffmpeg <ruta>       ejecutable de ffmpeg (por defecto: el del PATH)
  --catalogo <carpeta>  versi\xF3n ya instalada (detecta ids y descripciones repetidos)
  --solo R29,R30        valida solo esas plantillas
  --sin-render          solo las comprobaciones est\xE1ticas (segundos)
  --paralelo <n>        renders simult\xE1neos (3 por defecto, m\xE1x. 8)
  --salida <carpeta>    d\xF3nde dejar informe.md, informe.json y hojas/ (por defecto ./validacion-<tanda>)

C\xF3digo de salida: 0 sin errores \xB7 1 hay errores \xB7 2 uso o entorno incorrecto.
`;
function opciones(argv) {
  const o = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--sin-render") o.sinRender = true;
    else if (a === "--ayuda" || a === "-h" || a === "--help") o.ayuda = true;
    else if (a.startsWith("--")) o[a.slice(2)] = argv[++i] ?? "";
    else pos.push(a);
  }
  return { o, pos };
}
async function main() {
  const { o, pos } = opciones(process.argv.slice(2));
  if (o.ayuda || !pos[0]) {
    console.log(AYUDA);
    return o.ayuda ? 0 : 2;
  }
  const raiz = import_node_path4.default.resolve(pos[0]);
  if (!(await import_promises4.default.stat(raiz).catch(() => null))?.isDirectory()) {
    console.error("No existe la carpeta de la tanda: " + raiz);
    return 2;
  }
  let entradas;
  try {
    entradas = await cargarIndice(raiz);
  } catch (e) {
    console.error(e.message);
    return 2;
  }
  if (typeof o.solo === "string" && o.solo) {
    const quiero = new Set(o.solo.split(",").map((x) => x.trim()).filter(Boolean));
    entradas = entradas.filter((t) => quiero.has(String(t.id)));
    if (!entradas.length) {
      console.error("Ninguna plantilla coincide con --solo " + o.solo);
      return 2;
    }
  }
  let catalogo;
  if (typeof o.catalogo === "string" && o.catalogo) {
    try {
      catalogo = await cargarIndice(import_node_path4.default.resolve(o.catalogo));
    } catch (e) {
      console.error("--catalogo: " + e.message);
      return 2;
    }
  }
  const salida = import_node_path4.default.resolve(typeof o.salida === "string" && o.salida ? o.salida : "validacion-" + import_node_path4.default.basename(raiz));
  await import_promises4.default.mkdir(salida, { recursive: true });
  console.log(`
\u25B8 ${entradas.length} plantillas en ${raiz}`);
  console.log("\u25B8 Comprobaciones est\xE1ticas\u2026");
  const hallazgos = await validarEstatico(raiz, entradas, { catalogo });
  let render = null;
  if (!o.sinRender) {
    const ffmpeg = typeof o.ffmpeg === "string" && o.ffmpeg ? import_node_path4.default.resolve(o.ffmpeg) : "ffmpeg";
    const canvas = await localizarCanvas(raiz, typeof o.canvas === "string" ? o.canvas : void 0);
    if (!canvas.dir) {
      console.error(`
No encuentro @napi-rs/canvas ${CANVAS_EXACTO}. Busqu\xE9 en:
  ${canvas.probados.join("\n  ")}
Indica la carpeta node_modules que lo contiene con --canvas <carpeta>, o ejecuta con --sin-render.`);
      return 2;
    }
    if (!await ffmpegDisponible(ffmpeg)) {
      console.error("No puedo ejecutar ffmpeg" + (ffmpeg === "ffmpeg" ? " (\xBFest\xE1 en el PATH?)" : ": " + ffmpeg) + ". Usa --ffmpeg <ruta> o --sin-render.");
      return 2;
    }
    const estructurales = ["CONTRATO_NO_RECONOCIDO", "ARCHIVO_AUSENTE", "RUTA_INSEGURA", "PRESET_INVALIDO", "BASE_R_AUSENTE", "CAMPO_FALTA"];
    const bloqueadas = new Set(hallazgos.filter((h) => h.nivel === "error" && estructurales.includes(h.codigo)).map((h) => h.id));
    const aRenderizar = entradas.filter((t) => !bloqueadas.has(String(t.id)));
    if (bloqueadas.size) console.log(`\u25B8 Se omite el render de ${[...bloqueadas].join(", ")} (error estructural).`);
    console.log(`\u25B8 Renderizando ${aRenderizar.length} plantillas \xD7 4 casos con el c\xF3digo real de Cipher\u2026`);
    const r = await validarConRender(raiz, aRenderizar, {
      canvasDir: canvas.dir,
      ffmpeg,
      trabajo: trabajoTemporal(),
      salida,
      paralelo: typeof o.paralelo === "string" ? Number(o.paralelo) || 3 : 3,
      alProgreso: (m) => console.log("  " + m)
    });
    render = r.resultados;
    hallazgos.push(...r.hallazgos);
  }
  const ids = entradas.map((t) => String(t.id));
  const fecha = (/* @__PURE__ */ new Date()).toISOString();
  await import_promises4.default.writeFile(import_node_path4.default.join(salida, "informe.md"), informeMarkdown({ tanda: raiz, fecha, hallazgos, ids, render }), "utf8");
  await import_promises4.default.writeFile(import_node_path4.default.join(salida, "informe.json"), JSON.stringify({
    tanda: raiz,
    fecha,
    plantillas: ids.length,
    errores: hallazgos.filter((h) => h.nivel === "error").length,
    avisos: hallazgos.filter((h) => h.nivel === "aviso").length,
    hallazgos,
    render
  }, null, 2), "utf8");
  const errores = hallazgos.filter((h) => h.nivel === "error");
  const avisos = hallazgos.filter((h) => h.nivel === "aviso");
  console.log("");
  for (const id of ids) {
    const e = errores.filter((h) => h.id === id);
    const a = avisos.filter((h) => h.id === id);
    console.log(`  ${e.length ? "\u2718" : "\u2714"} ${id.padEnd(6)} ${e.length} errores \xB7 ${a.length} avisos`);
    for (const h of e) console.log(`      ERROR  ${h.codigo}  ${h.mensaje}`);
    for (const h of a) console.log(`      aviso  ${h.codigo}  ${h.mensaje}`);
  }
  console.log(`
${errores.length ? "\u2718 NO ENTREGAR" : "\u2714 SIN ERRORES"}: ${ids.length} plantillas \xB7 ${errores.length} errores \xB7 ${avisos.length} avisos`);
  console.log("Informe: " + import_node_path4.default.join(salida, "informe.md") + (render ? "\nMire las hojas de contacto en: " + import_node_path4.default.join(salida, "hojas") : ""));
  return errores.length ? 1 : 0;
}
main().then((code) => process.exit(code), (e) => {
  console.error(e);
  process.exit(2);
});
