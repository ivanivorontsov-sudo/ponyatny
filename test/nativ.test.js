// Нативная сборка (машинный код без Node.js): вывод должен совпадать с обычным запуском.
const test = require("node:test");
const assert = require("node:assert");
const cp = require("child_process");
const fs = require("fs");
const path = require("path");
const os = require("os");
const ROOT = path.join(__dirname, "..");
const CLI = path.join(ROOT, "src", "cli.js");
const linux = process.platform === "linux" && process.arch === "x64";
const has = (cmd) => cp.spawnSync("sh", ["-c", "command -v " + cmd], { encoding: "utf8" }).status === 0;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nativ-"));

function jsRun(file, input) {
  const r = cp.spawnSync(process.execPath, [CLI, "запустить", file], { cwd: path.dirname(file), input: input || "", encoding: "utf8", timeout: 30000 });
  return { out: r.stdout + r.stderr, code: r.status };
}
function build(file, target) {
  const out = path.join(tmp, path.basename(file, ".pon") + (target === "windows" ? ".exe" : ""));
  const r = cp.spawnSync(process.execPath, [CLI, "собрать", file, "--нативно", "--цель", target || "linux", "--выход", out], { encoding: "utf8", timeout: 60000 });
  assert.strictEqual(r.status, 0, "сборка " + file + ": " + r.stdout + r.stderr);
  return out;
}
function natRun(bin, cwd, input) {
  const r = cp.spawnSync(bin, [], { cwd, input: input || "", encoding: "utf8", timeout: 30000 });
  return { out: r.stdout + r.stderr, code: r.status };
}
const CALC_IN = ["2 + 2 * 2^10 - корень(144) + 5!", "синус(30) + косинус(60) + логарифм(8; 2)", "м+", "анс * пи + м", "рад", "синус(пи / 2)", "град", "м-", "мс", "история", "1 / 0", "лог(-1)", "2 ^ 3 ^ 2", "выход"].join("\n") + "\n";
const EXAMPLES = ["privet", "faktorial", "figury", "klass", "novoe", "ocenki", "perenos", "shutki", "shutki27", "slovar", "vse", "kvant", "kalkulyator"];

test("нативный калькулятор «Линейка 3000» печатает то же, что и обычный запуск", { skip: !linux && "нужен Linux x86-64" }, () => {
  const f = path.join(__dirname, "lineika-3000.pon");
  const bin = build(f);
  assert.deepStrictEqual(natRun(bin, __dirname, CALC_IN), jsRun(f, CALC_IN));
});

for (const ex of EXAMPLES) {
  test("пример " + ex + ".pon: нативно = JS", { skip: !linux && "нужен Linux x86-64" }, () => {
    const f = path.join(ROOT, "primery", ex + ".pon");
    const bin = build(f);
    assert.deepStrictEqual(natRun(bin, path.dirname(f)), jsRun(f));
  });
}

test("новые возможности 2.8 (JSON, регулярные выражения, async, ссылки, буферы) — нативно = JS", { skip: !linux && "нужен Linux x86-64" }, () => {
  const src = [
    "пусть д = из_json(«\\{\"а\": [1, 2.5, true], \"б\": null\\}»)",
    "пиши в_json(д), в_json(д, 2)",
    "пиши \"телефон 8-914-123-45-67\".найди_все(\"\\\\d+\")",
    "пиши \"мама мыла раму\".заменить_шаблон(\"м(\\\\w)\", \"[$1]\")",
    "пусть б = буфер(8)",
    "б.запиши(\"i32\", 0, -5).запиши(\"f32\", 4, 0.5)",
    "пиши б.читай(\"i32\", 0), б.читай(\"f32\", 4), б.размер(), буфер_ф32([1, 2]).список(\"f32\")",
    "пусть о = новый:",
    "    пусть x = 3",
    "конец",
    "пиши о.x",
    "асинхронная функция ответ(x)",
    "    верни 7 + x",
    "конец",
    "пиши ждать ответ(1)",
    "пусть y = 10",
    "пусть р = ссылка y",
  ].join("\n");
  const f = path.join(tmp, "nov28.pon");
  fs.writeFileSync(f, src);
  const j = jsRun(f);
  assert.strictEqual(j.code, 0, j.out);
  assert.deepStrictEqual(natRun(build(f), tmp), j);
});

test("FFI: вызов функции из системной библиотеки и обратный вызов (qsort)", { skip: !linux && "нужен Linux x86-64" }, () => {
  const src = [
    "пусть м = библиотека([\"libm.so.6\", \"msvcrt.dll\"])",
    "пусть кос = внешняя_функция(м, \"cos\", \"f64(f64)\")",
    "пиши кос(0)",
    "пусть ц = библиотека([\"libc.so.6\", \"msvcrt.dll\"])",
    "пусть qsort = внешняя_функция(ц, \"qsort\", \"v(ptr, u64, u64, ptr)\")",
    "функция сравни(а, б)",
    "    верни по_адресу(а, 4).читай(\"i32\", 0) - по_адресу(б, 4).читай(\"i32\", 0)",
    "конец",
    "пусть б = буфер_ц32([5, 3, 9, 1, -2])",
    "qsort(б, 5, 4, обратный_вызов(сравни, \"i32(ptr, ptr)\"))",
    "пиши б.список(\"i32\")",
  ].join("\n");
  const f = path.join(tmp, "ffi.pon");
  fs.writeFileSync(f, src);
  assert.strictEqual(natRun(build(f), tmp).out, "1\n[-2, 1, 3, 5, 9]\n");
  assert.match(jsRun(f).out, /только в нативной сборке/);
});

test("файлы: ELF для Linux и PE для Windows", { skip: !has("file") && "нет утилиты file" }, () => {
  const f = path.join(ROOT, "primery", "privet.pon");
  assert.match(cp.execFileSync("file", [build(f, "linux")], { encoding: "utf8" }), /ELF 64-bit LSB .*x86-64/);
  assert.match(cp.execFileSync("file", [build(f, "windows")], { encoding: "utf8" }), /PE32\+ executable .*x86-64/);
});

test("Windows-сборка калькулятора под wine печатает то же", { skip: (!linux || !has("wine") || !process.env.PONYATNY_WINE) && "wine-проверка включается переменной PONYATNY_WINE=1" }, () => {
  const f = path.join(__dirname, "lineika-3000.pon");
  const r = cp.spawnSync("wine", [build(f, "windows")], { cwd: __dirname, input: CALC_IN, encoding: "utf8", timeout: 120000 });
  assert.strictEqual(r.stdout.replace(/\r\n/g, "\n"), jsRun(f, CALC_IN).out);
});

test("неподдерживаемое в нативной сборке — понятная ошибка компиляции", { skip: !linux && "нужен Linux x86-64" }, () => {
  const f = path.join(tmp, "gui.pon");
  fs.writeFileSync(f, "окно(200, 100, \"x\")\n");
  const r = cp.spawnSync(process.execPath, [CLI, "собрать", f, "--нативно", "--выход", path.join(tmp, "gui")], { encoding: "utf8" });
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout + r.stderr, /Ошибка нативной сборки/);
});

test("3D-функции без окна в обычном запуске дают понятную ошибку", () => {
  const f = path.join(tmp, "g3.pon");
  fs.writeFileSync(f, "г3_окно(100, 100)\n");
  assert.match(jsRun(f).out, /3D работает в песочнице/);
});

test("стд/3д: матрицы и загрузчик .obj считаются одинаково в JS и нативно", { skip: !linux && "нужен Linux x86-64" }, () => {
  const src = [
    "подключи \"стд/3д\"",
    "пиши мат_умножь(мат_сдвиг(1, 2, 3), мат_масштаб(2))",
    "пиши мат_вид([0, 0, 5], [0, 0, 0])",
    "пиши округли(мат_перспектива(60, 1.5, 0.1, 100)[0], 4)",
    "пусть о = загрузи_obj_текст(\"v 0 0 0\\nv 1 0 0\\nv 0 1 0\\nf 1 2 3\")",
    "пиши длина(о), о",
    "пиши длина(куб_вершины()), в3_крест([1, 0, 0], [0, 1, 0])",
  ].join("\n");
  const f = path.join(tmp, "m3.pon");
  fs.writeFileSync(f, src);
  const j = jsRun(f);
  assert.strictEqual(j.code, 0, j.out);
  assert.deepStrictEqual(natRun(build(f), tmp), j);
});
