#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");
const Y = require("./yadro");
const VERSION = Y.VERSION;
const MAGIC = Buffer.from("PONYATNY", "ascii");

if (process.platform === "win32") { try { require("child_process").execFileSync(path.join(process.env.SystemRoot || "C:\\Windows", "System32", "chcp.com"), ["65001"], { stdio: "ignore", windowsHide: true }); } catch (e) {} }

function isSea() { try { return require("node:sea").isSea(); } catch (e) { return false; } }

function readPayload(file) {
  let fd;
  try {
    fd = fs.openSync(file, "r");
    const size = fs.fstatSync(fd).size;
    if (size < 16) return null;
    const tail = Buffer.alloc(16);
    fs.readSync(fd, tail, 0, 16, size - 16);
    if (!tail.subarray(8).equals(MAGIC)) return null;
    const len = Number(tail.readBigUInt64LE(0));
    if (len <= 0 || len > size - 16) return null;
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - 16 - len);
    return { code: buf.toString("utf8"), baseSize: size - 16 - len };
  } catch (e) {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

function runPayload(code) {
  new Function("require", "process", "Buffer", code)(require, process, Buffer);
}

function out(s) { process.stdout.write(s + "\n"); }
function errOut(s) { process.stderr.write(s + "\n"); }

function resolver(baseFile) {
  return (p, from) => {
    const sm = String(p).match(/^(?:стд|std)\/([^\/\\]+?)(?:\.pon)?$/i);
    if (sm) { const STD = require("./std.js"); const name = sm[1].toLowerCase(); if (!Object.prototype.hasOwnProperty.call(STD, name)) return null; return { id: "стд:" + name, name: "стд/" + name + ".pon", source: STD[name] }; }
    const dir = path.dirname(from && fs.existsSync(from) ? from : baseFile);
    let full = path.resolve(dir, p);
    if (!/\.pon$/i.test(full)) full += ".pon";
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
    return { id: full, name: full, source: fs.readFileSync(full, "utf8") };
  };
}

function readSource(file) {
  if (!file) { errOut("Не указан файл программы. Пример: ponyatny запустить программа.pon"); process.exit(2); }
  if (!fs.existsSync(file)) { errOut("Файл «" + file + "» не найден."); process.exit(2); }
  return fs.readFileSync(file, "utf8");
}

function warnOut(w) {
  errOut("Предупреждение. " + (w.file ? "Файл «" + path.basename(w.file) + "», строка " : "Строка ") + w.line + (w.col ? ", столбец " + w.col : "") + ": " + w.text);
}

function compileFile(file, flags) {
  const src = readSource(file);
  try {
    return Y.compile(src, { file: path.resolve(file), resolve: resolver(path.resolve(file)), warn: warnOut, ascii: !!(flags && flags.ascii) });
  } catch (e) {
    if (e instanceof Y.CompileError) { errOut("Ошибка. " + e.message.replace(path.resolve(file), path.basename(file))); process.exit(1); }
    throw e;
  }
}

function parseFlags(args) {
  const flags = {}, rest = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "-o" || a === "--выход" || a === "--out") flags.out = args[++i];
    else if (a === "--в" || a === "--to" || a === "-в") flags.to = args[++i];
    else if (a === "--js") flags.js = true;
    else if (a === "--ascii" || a === "--латиница") flags.ascii = true;
    else if (a === "--основа" || a === "--base") flags.base = args[++i];
    else if (a === "--ios" || a === "--айос" || a === "--iphone") flags.ios = true;
    else if (a === "--id" || a === "--идентификатор") flags.id = args[++i];
    else if (a === "--название" || a === "--title") flags.title = args[++i];
    else if (a === "--нативно" || a === "--native" || a === "--натив") flags.native = true;
    else if (a === "--цель" || a === "--target") flags.target = args[++i];
    else rest.push(a);
  }
  return { flags, rest };
}

function help() {
  out("Понятный " + VERSION + " — язык программирования на русском.");
  out("");
  out("Команды:");
  out("  ponyatny запустить программа.pon        выполнить программу");
  out("  ponyatny собрать программа.pon [-o имя]  сделать программу .exe (на Windows) или исполняемый файл (на Linux)");
  out("  ponyatny собрать программа.pon --нативно [--цель windows|linux]");
  out("                                           настоящий машинный код x86-64 без Node.js (маленький .exe или ELF)");
  out("  ponyatny собрать программа.pon --ios     проект для iPhone и iPad (Xcode, подпись через переменные окружения)");
  out("  ponyatny компилировать программа.pon     получить программа.js (JavaScript для Node.js)");
  out("  ponyatny проверить программа.pon         только проверить ошибки");
  out("  ponyatny перевести файл --в язык         по желанию: перевести в python, javascript, csharp или понятный (из .py и .js)");
  out("                                           --латиница: русские имена переменных записать латиницей");
  out("  ponyatny компилировать … --ascii          имена в JavaScript только латиницей");
  out("  ponyatny версия");
  out("  ponyatny лицензии                       авторские права и лицензии сторонних компонентов");
  out("");
  out("Можно и коротко: ponyatny программа.pon");
}

function sameFile(a, b) {
  const ra = path.resolve(a), rb = path.resolve(b);
  if (ra === rb || (process.platform === "win32" && ra.toLowerCase() === rb.toLowerCase())) return true;
  try { const x = fs.statSync(ra), y = fs.statSync(rb); return x.ino === y.ino && x.dev === y.dev && x.ino !== 0; } catch (e) { return false; }
}

function safeTarget(target, protect) {
  if (!target) { errOut("Не указано имя выходного файла."); process.exit(2); }
  for (const [p, what] of protect) {
    if (p && sameFile(target, p)) { errOut("Ошибка. Выходной файл «" + target + "» совпадает с " + what + ". Укажи другое имя через -o."); process.exit(2); }
  }
  try { if (fs.existsSync(target) && fs.statSync(target).isDirectory()) { errOut("Ошибка. «" + target + "» — это папка, а не файл. Укажи имя файла через -o."); process.exit(2); } } catch (e) {}
  return target;
}

function nativeHost() {
  if (process.arch !== "x64") return null;
  return process.platform === "win32" ? "windows" : process.platform === "linux" ? "linux" : null;
}
function windowProgram(file) {
  if (!nativeHost()) return false;
  try {
    const full = path.resolve(file);
    const program = Y.frontend(readSource(file), { file: full, resolve: resolver(full), warn: () => {} });
    return require("./nativ/index.js").usesWindows(program);
  } catch (e) { return false; }
}
function runNative(file) {
  const os = require("os"), cp = require("child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ponyatny-"));
  const bin = path.join(dir, path.basename(file).replace(/\.pon$/i, "") + (nativeHost() === "windows" ? ".exe" : ""));
  cmdBuildNative(file, { target: nativeHost(), out: bin, quiet: true });
  const r = cp.spawnSync(bin, process.argv.slice(4), { stdio: "inherit", cwd: process.cwd() });
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  if (r.error) { errOut("Ошибка запуска окна: " + r.error.message); process.exit(1); }
  process.exit(r.status === null ? 1 : r.status);
}
function cmdRun(file) {
  if (windowProgram(file)) return runNative(file);
  const js = compileFile(file);
  runPayload(Y.standalone(js));
}

function cmdCompile(file, flags) {
  const js = Y.standalone(compileFile(file, flags));
  const target = safeTarget(flags.out || file.replace(/\.pon$/i, "") + ".js", [[file, "файлом программы"], [process.execPath, "самим компилятором"]]);
  fs.writeFileSync(target, "#!/usr/bin/env node\n" + js, "utf8");
  out("Готово: " + target);
}

function cmdBuildIos(file, flags) {
  const js = compileFile(file, flags);
  const title = flags.title || path.basename(file).replace(/\.pon$/i, "");
  const dir = flags.out || file.replace(/\.pon$/i, "") + "-ios";
  if (fs.existsSync(dir) && fs.readdirSync(dir).length && !fs.existsSync(path.join(dir, "project.yml"))) { errOut("Ошибка. Папка «" + dir + "» уже занята другими файлами. Укажи другую через -o."); process.exit(2); }
  let r;
  try { r = require("./ios.js").makeIosProject({ js, title, dir, Y, bundleId: flags.id }); }
  catch (e) { errOut("Ошибка. " + e.message); process.exit(2); }
  out("Готово: проект iOS «" + title + "» в папке " + dir + " (" + r.name + ", " + r.bundleId + ")");
  out("Собрать на Mac: " + path.join(dir, "sobrat-ios.sh") + " — без переменных подписи получится сборка для симулятора,");
  out("с IOS_TEAM_ID, IOS_CERT_P12_BASE64, IOS_CERT_PASSWORD и IOS_PROFILE_BASE64 — подписанный .ipa (см. docs/iOS.md).");
}

function cmdBuildNative(file, flags) {
  const src = readSource(file);
  const full = path.resolve(file);
  const target = String(flags.target || (process.platform === "win32" ? "windows" : "linux")).toLowerCase();
  const tmap = { windows: "windows", win: "windows", виндовс: "windows", linux: "linux", линукс: "linux" };
  if (!tmap[target]) { errOut("Ошибка. Неизвестная цель «" + target + "». Можно: --цель windows или --цель linux"); process.exit(2); }
  let program;
  try { program = Y.frontend(src, { file: full, resolve: resolver(full), warn: warnOut }); }
  catch (e) {
    if (e instanceof Y.CompileError) { errOut("Ошибка. " + e.message.replace(full, path.basename(file))); process.exit(1); }
    throw e;
  }
  const N = require("./nativ/index.js");
  let bin;
  try { bin = N.buildNative(program, { target: tmap[target] }); }
  catch (e) {
    if (e instanceof N.NativeError) {
      const where = e.line ? (e.file && e.file !== full ? "Файл «" + path.basename(e.file) + "», строка " : "Строка ") + e.line + ": " : "";
      errOut("Ошибка нативной сборки. " + where + e.pureMessage); process.exit(1);
    }
    errOut("Внутренняя ошибка нативной сборки: " + e.message); process.exit(3);
  }
  let out2 = flags.out || file.replace(/\.pon$/i, "");
  if (tmap[target] === "windows" && !/\.exe$/i.test(out2)) out2 += ".exe";
  if (tmap[target] === "linux" && !flags.out && !/\.pon$/i.test(file)) out2 += ".bin";
  safeTarget(out2, [[file, "файлом программы"], [process.execPath, "самим компилятором"]]);
  fs.writeFileSync(out2, bin);
  try { fs.chmodSync(out2, 0o755); } catch (e) {}
  if (!flags.quiet) out("Готово: " + out2 + " (машинный код x86-64, " + (tmap[target] === "windows" ? "Windows" : "Linux") + ", " + Math.max(1, Math.round(bin.length / 1024)) + " КБ, без Node.js)");
}

function cmdBuild(file, flags) {
  if (flags.ios) return cmdBuildIos(file, flags);
  if (flags.native) return cmdBuildNative(file, flags);
  if (windowProgram(file)) {
    out("В программе есть окна или 3D — собираю её в машинный код (как с --нативно), Node.js внутри не нужен.");
    if (!flags.target && flags.base) flags.target = /\.exe$/i.test(flags.base) ? "windows" : "linux";
    return cmdBuildNative(file, flags);
  }
  const js = Y.standalone(compileFile(file, flags));
  let base = flags.base;
  if (!base) {
    if (isSea()) base = process.execPath;
    else {
      const guess = path.join(__dirname, "..", "dist", process.platform === "win32" ? "ponyatny.exe" : "ponyatny-linux");
      if (fs.existsSync(guess)) base = guess;
    }
  }
  if (!base || !fs.existsSync(base)) { errOut("Не найден исполняемый файл компилятора, на основе которого собирается программа. Запусти собранный ponyatny.exe или укажи --основа путь."); process.exit(2); }
  const winBase = /\.exe$/i.test(base);
  let target = flags.out || file.replace(/\.pon$/i, "");
  if (winBase && !/\.exe$/i.test(target)) target += ".exe";
  if (!winBase && !flags.out && !/\.pon$/i.test(file)) target += ".bin";
  safeTarget(target, [[file, "файлом программы"], [base, "компилятором, на основе которого идёт сборка"], [process.execPath, "самим компилятором"]]);
  const own = readPayload(base);
  const baseBuf = fs.readFileSync(base);
  const body = own ? baseBuf.subarray(0, own.baseSize) : baseBuf;
  const payload = Buffer.from(js, "utf8");
  const tail = Buffer.alloc(16);
  tail.writeBigUInt64LE(BigInt(payload.length), 0);
  MAGIC.copy(tail, 8);
  fs.writeFileSync(target, Buffer.concat([body, payload, tail]));
  try { fs.chmodSync(target, 0o755); } catch (e) {}
  fs.writeFileSync(target + ".ЛИЦЕНЗИИ.txt", require("./licenzii.js"));
  out("Готово: " + target + " (" + Math.round((body.length + payload.length) / 1048576) + " МБ)");
}

function cmdCheck(file, flags) {
  compileFile(file, flags);
  out("Ошибок нет: " + file);
}

function cmdTranslate(file, flags) {
  const src = readSource(file);
  const to = String(flags.to || "").toLowerCase();
  if (!to) { errOut("Укажи язык: --в python, --в javascript, --в csharp или --в понятный"); process.exit(2); }
  let res, ext;
  try {
    if (["понятный", "ponyatny", "pon"].includes(to)) {
      const from = /\.py$/i.test(file) ? "python" : /\.(m?js|cjs)$/i.test(file) ? "javascript" : null;
      if (!from) { errOut("Переводить в «Понятный» можно файлы .py и .js"); process.exit(2); }
      res = require("./perevod-v").translateToPon(src, from);
      ext = ".pon";
    } else {
      res = require("./perevod-iz").translate(src, to, { file: path.resolve(file), resolve: resolver(path.resolve(file)), latin: !!flags.ascii });
      ext = { python: ".py", py: ".py", javascript: ".js", js: ".js", csharp: ".cs", "c#": ".cs", cs: ".cs" }[to] || ".txt";
    }
  } catch (e) {
    errOut("Ошибка. " + e.message);
    process.exit(1);
  }
  const target = safeTarget(flags.out || file.replace(/\.[^.\\/]+$/, "") + (ext === path.extname(file) ? ".перевод" : "") + ext, [[file, "исходным файлом"]]);
  fs.writeFileSync(target, res.code, "utf8");
  out("Готово: " + target);
  if (res.notes.length) {
    out("Примечания (" + res.notes.length + ") — эти места переведены не точно, проверьте их:");
    for (const n of res.notes) out("  " + (n.line ? "строка " + n.line + ": " : "") + n.text);
  }
}

function main(argv) {
  if (isSea()) {
    const own = readPayload(process.execPath);
    if (own) { runPayload(own.code); return; }
  }
  const { flags, rest } = parseFlags(argv);
  const [cmd, file] = rest;
  const c = (cmd || "").toLowerCase();
  if (!c || ["помощь", "help", "-h", "--help", "справка"].includes(c)) return help();
  if (["версия", "version", "-v", "--version"].includes(c)) return out("Понятный " + VERSION);
  if (["запустить", "run", "выполнить"].includes(c)) return cmdRun(file);
  if (["собрать", "build"].includes(c)) return cmdBuild(file, flags);
  if (["компилировать", "compile", "скомпилировать"].includes(c)) return cmdCompile(file, flags);
  if (["проверить", "check"].includes(c)) return cmdCheck(file, flags);
  if (["лицензии", "лицензия", "licenses", "license"].includes(c)) return out(require("./licenzii.js"));
  if (["перевести", "translate"].includes(c)) return cmdTranslate(file, flags);
  if (/\.pon$/i.test(cmd) || fs.existsSync(cmd)) return cmdRun(cmd);
  const hint = Y.suggest(cmd, ["запустить", "собрать", "компилировать", "проверить", "перевести", "версия", "помощь", "лицензии"]);
  errOut("Не знаю команду «" + cmd + "»." + hint + " Список команд: ponyatny помощь");
  process.exit(2);
}

main(process.argv.slice(2));
