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

test("функции телефона в нативной сборке — понятная ошибка компиляции", { skip: !linux && "нужен Linux x86-64" }, () => {
  const f = path.join(tmp, "tel.pon");
  fs.writeFileSync(f, "уведомление(\"x\")\n");
  const r = cp.spawnSync(process.execPath, [CLI, "собрать", f, "--нативно", "--выход", path.join(tmp, "tel")], { encoding: "utf8" });
  assert.strictEqual(r.status, 1);
  assert.match(r.stdout + r.stderr, /Ошибка нативной сборки/);
});

const xvfb = linux && has("xvfb-run") && cp.spawnSync("sh", ["-c", "ldconfig -p 2>/dev/null | grep -q libSDL2-2.0.so.0 || ls /usr/lib/x86_64-linux-gnu/libSDL2-2.0.so.0"], { encoding: "utf8" }).status === 0;
function snapshot(file, viaRun) {
  const shot = path.join(tmp, path.basename(file, ".pon") + (viaRun ? "-run" : "") + ".bmp");
  const env = Object.assign({}, process.env, { PONYATNY_SNIMOK: shot });
  delete env.DISPLAY;
  const cmd = viaRun ? [process.execPath, CLI, "запустить", file] : [build(file)];
  const r = cp.spawnSync("xvfb-run", ["-a", "-s", "-screen 0 1024x768x24"].concat(cmd), { cwd: tmp, env, encoding: "utf8", timeout: 60000 });
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  const b = fs.readFileSync(shot);
  assert.strictEqual(b.toString("latin1", 0, 2), "BM");
  return { w: b.readInt32LE(18), h: Math.abs(b.readInt32LE(22)), out: r.stdout };
}

test("2D-окна нативно: игра и окно с кнопками рисуют кадр (Xvfb + SDL2)", { skip: !xvfb && "нужны xvfb-run и SDL2" }, () => {
  assert.deepStrictEqual(snapshot(path.join(ROOT, "primery", "lovec2d.pon")).w, 480);
  const s = snapshot(path.join(ROOT, "primery", "svetofor.pon"));
  assert.ok(s.w === 480 && s.h > 300, JSON.stringify(s));
});

test("«запустить» программу с окнами — прозрачно через нативную сборку", { skip: !xvfb && "нужны xvfb-run и SDL2" }, () => {
  const s = snapshot(path.join(ROOT, "primery", "okno.pon"), true);
  assert.match(s.out, /Введите два числа/);
  assert.strictEqual(s.w, 480);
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

test("стд/3д 3.0: физика Тело3Д, столкновения, камера третьего лица, glTF 2.0, МенеджерСцен — JS = нативно", { skip: !linux && "нужен Linux x86-64" }, () => {
  const gltf = JSON.stringify({
    asset: { version: "2.0" },
    buffers: [{ uri: "data:application/octet-stream;base64,AAAAAAAAAAAAAAAAAACAPwAAAAAAAAAAAAAAAAAAgD8AAAAAAAABAAIA", byteLength: 42 }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 36 },
      { buffer: 0, byteOffset: 36, byteLength: 6 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
      { bufferView: 1, componentType: 5123, count: 3, type: "SCALAR" },
    ],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
  });
  const src = [
    "подключи \"стд/3д\"",
    "пусть а = Тело3Д(1, [0, 0.5, 0], [1, 1, 1], [1, 1, 1])",
    "а.пол_y = 0.5",
    "пиши а.прыжок(10), а.на_земле",
    "а.обнови(0.1)",
    "пиши округли(а.позиция[1], 2), а.на_земле",
    "пусть б = Объект3Д(1, [0.4, 1.0, 0], [1, 0, 0], [1, 1, 1])",
    "пиши пересекаются_3д(а, б), пересекаются_сферы([0, 0, 0], 1, [1.5, 0, 0], 1)",
    "пусть к = Камера()",
    "камера_третьего_лица(к, [0, 0, 0], 5, 2, 0)",
    "пиши округли(к.позиция[2], 1)",
    "пусть м = МенеджерСцен()",
    "пусть шаг = 0",
    "м.добавь(\"старт\", функция(дт)", "    шаг += 1", "конец)",
    "м.обнови(0.016)",
    "пиши шаг, длина(пирамида_вершины()), длина(цилиндр_вершины(0.5, 1, 8))",
    "пусть гв = загрузи_gltf_текст(" + JSON.stringify(gltf).replace(/\{/g, "\\{") + ")",
    "пиши длина(гв), округли(гв[8], 1), округли(гв[17], 1)",
  ].join("\n");
  const f = path.join(tmp, "g3v30.pon");
  fs.writeFileSync(f, src);
  const j = jsRun(f);
  assert.strictEqual(j.code, 0, j.out);
  assert.deepStrictEqual(natRun(build(f), tmp), j);
});

test("3.0: «собрать» по умолчанию (без --нативно) собирает нативный ELF и PE без Node.js, включая 3D-игру igra3d.pon", { skip: !linux && "нужен Linux x86-64" }, () => {
  const f = path.join(ROOT, "primery", "igra3d.pon");
  const outL = path.join(tmp, "igra3d-def");
  const outW = path.join(tmp, "igra3d-def.exe");
  const r1 = cp.spawnSync(process.execPath, [CLI, "собрать", f, "-o", outL], { encoding: "utf8", timeout: 60000 });
  assert.strictEqual(r1.status, 0, r1.stdout + r1.stderr);
  assert.match(r1.stdout, /без Node\.js/);
  const r2 = cp.spawnSync(process.execPath, [CLI, "собрать", f, "--цель", "windows", "-o", outW], { encoding: "utf8", timeout: 60000 });
  assert.strictEqual(r2.status, 0, r2.stdout + r2.stderr);
  if (has("file")) {
    assert.match(cp.execFileSync("file", [outL], { encoding: "utf8" }), /ELF 64-bit LSB .*x86-64/);
    assert.match(cp.execFileSync("file", [outW], { encoding: "utf8" }), /PE32\+ executable .*x86-64/);
  }
});
