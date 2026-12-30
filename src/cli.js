#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");
const Y = require("./yadro");
const VERSION = Y.VERSION;

if (process.platform === "win32") { try { require("child_process").execFileSync(path.join(process.env.SystemRoot || "C:\\Windows", "System32", "chcp.com"), ["65001"], { stdio: "ignore", windowsHide: true }); } catch (e) {} }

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
  out("Понятный " + VERSION + " — язык программирования на русском (без Node.js).");
  out("");
  out("Команды:");
  out("  ponyatny запустить программа.pon        выполнить программу (консоль, 2D и 3D без Node.js)");
  out("  ponyatny собрать программа.pon [-o имя] [--цель windows|linux]");
  out("                                           собрать нативный исполняемый файл x86-64 (.exe или ELF, без Node.js)");
  out("  ponyatny собрать программа.pon --ios     проект для iPhone и iPad (Xcode)");
  out("  ponyatny компилировать программа.pon     экспорт в программа.js (JavaScript)");
  out("  ponyatny проверить программа.pon         только проверить ошибки");
  out("  ponyatny перевести файл --в язык         перевести в python, javascript, csharp или понятный (из .py и .js)");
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

function runNative(file, extraArgs) {
  const os = require("os"), cp = require("child_process");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ponyatny-"));
  const bin = path.join(dir, path.basename(file).replace(/\.pon$/i, "") + (nativeHost() === "windows" ? ".exe" : ""));
  cmdBuildNative(file, { target: nativeHost(), out: bin, quiet: true });
  const r = cp.spawnSync(bin, extraArgs || [], { stdio: "inherit", cwd: process.cwd() });
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  if (r.error) { errOut("Ошибка запуска программы: " + r.error.message); process.exit(1); }
  process.exit(r.status === null ? 1 : r.status);
}

function runEmbedded(file, progArgs) {
  const js = compileFile(file);
  const ask = typeof globalThis._pon_host !== "undefined" && globalThis._pon_host.readLine
    ? (q) => { if (q) process.stdout.write(q + " "); return globalThis._pon_host.readLine(); }
    : (q) => Y.nodeAsk(fs, q);
  const R = Y.makeRuntime({
    write: (s) => process.stdout.write(s + "\n"),
    writeErr: (s) => process.stderr.write(s + "\n"),
    ask,
    fs,
    maxSteps: Infinity,
    args: progArgs || [],
    color: !!(process.stdout && process.stdout.isTTY),
  });
  try {
    new Function("__R", js)(R);
  } catch (e) {
    if (e && e.isExit) { process.exit(e.code || 0); }
    else if (R.featureCatch(e)) { process.exit(0); }
    else {
      const m = e && e.isPon ? e.message : R.explain(e);
      errOut("Ошибка. " + (R.L ? "Строка " + R.L + ": " : "") + m);
      process.exit(1);
    }
  }
}

function cmdRun(file, flags, progArgs) {
  if ((flags && flags.native && nativeHost()) || windowProgram(file)) return runNative(file, progArgs);
  return runEmbedded(file, progArgs);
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
  if (!flags.target && flags.base) flags.target = /\.exe$/i.test(flags.base) ? "windows" : "linux";
  return cmdBuildNative(file, flags);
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
  const { flags, rest } = parseFlags(argv);
  const [cmd, file] = rest;
  const c = (cmd || "").toLowerCase();
  if (!c || ["помощь", "help", "-h", "--help", "справка"].includes(c)) return help();
  if (["версия", "version", "-v", "--version"].includes(c)) return out("Понятный " + VERSION);
  if (["запустить", "run", "выполнить"].includes(c)) return cmdRun(file, flags, rest.slice(2));
  if (["собрать", "build"].includes(c)) return cmdBuild(file, flags);
  if (["компилировать", "compile", "скомпилировать"].includes(c)) return cmdCompile(file, flags);
  if (["проверить", "check"].includes(c)) return cmdCheck(file, flags);
  if (["лицензии", "лицензия", "licenses", "license"].includes(c)) return out(require("./licenzii.js"));
  if (["перевести", "translate"].includes(c)) return cmdTranslate(file, flags);
  if (/\.pon$/i.test(cmd) || fs.existsSync(cmd)) return cmdRun(cmd, flags, rest.slice(1));
  const hint = Y.suggest(cmd, ["запустить", "собрать", "компилировать", "проверить", "перевести", "версия", "помощь", "лицензии"]);
  errOut("Не знаю команду «" + cmd + "»." + hint + " Список команд: ponyatny помощь");
  process.exit(2);
}

main(process.argv.slice(2));
