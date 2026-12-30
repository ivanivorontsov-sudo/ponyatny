"use strict";
// Нативная сборка: Понятный → «Низ» → машинный код x86-64 → ELF (Linux) или PE (Windows).
// Ни C, ни gcc не нужны: кодогенератор и сборщики файлов написаны здесь же, на JS.
const { translate, NativeError } = require("./kodogen");
const { compileNiz, NizError } = require("./niz");
const { writeElf, writePe } = require("./obraz");

const RT_FILES = ["core", "ops", "obj", "methods", "builtins", "extras", "json", "regex", "ffi", "g3", "shrift", "g2", "os"];
let RT = null;
function runtimeSources() {
  if (RT) return RT;
  if (typeof globalThis !== "undefined" && globalThis.__PON_RT) { RT = globalThis.__PON_RT; return RT; }
  try {
    const fs = require("fs"), path = require("path");
    const dir = path.join(__dirname, "rt");
    if (fs.existsSync(path.join(dir, "core.niz"))) {
      RT = {};
      for (const f of RT_FILES) RT[f] = fs.readFileSync(path.join(dir, f + ".niz"), "utf8");
      return RT;
    }
  } catch (e) {}
  RT = require("./rt-sborka.js");
  return RT;
}

function buildNative(program, opts) {
  opts = opts || {};
  const plat = (typeof globalThis !== "undefined" && globalThis._pon_host && globalThis._pon_host.platform) || (typeof process !== "undefined" && process.platform) || "linux";
  const target = opts.target || (plat === "win32" ? "windows" : "linux");
  if (target !== "linux" && target !== "windows") throw new NativeError("неизвестная цель «" + target + "»: можно windows или linux");
  const niz = translate(program, opts);
  if (opts.dumpNiz) opts.dumpNiz(niz);
  const rt = runtimeSources();
  const sources = RT_FILES.map((f) => ({ src: rt[f], file: "rt/" + f + ".niz" })).concat([{ src: niz, file: "программа.niz" }]);
  const img = compileNiz(sources, { platform: target });
  return target === "windows" ? writePe(img, { gui: !!opts.gui }) : writeElf(img);
}

const WINDOW_FNS = new Set(["окно", "залей", "прямоугольник", "круг", "линия", "рисуй_текст", "картинка", "каждый_кадр", "клавиша", "мышь", "при_клике", "при_клавише", "стоп_игра", "кнопка", "надпись", "поле_ввода", "значение_поля", "задай_текст", "пищи", "ширина_экрана", "высота_экрана"]);
function usesWindows(program) {
  const seen = new Set();
  const walk = (n) => {
    if (!n || typeof n !== "object" || seen.has(n)) return false;
    seen.add(n);
    if (n.k === "name" && n.ref === "builtin" && typeof n.name === "string" && (WINDOW_FNS.has(n.name) || n.name.startsWith("г3_"))) return true;
    for (const k in n) { const v = n[k]; if (v && typeof v === "object" && walk(v)) return true; }
    return false;
  };
  return walk(program);
}
module.exports = { usesWindows, buildNative, translate, NativeError, NizError, RT_FILES };
