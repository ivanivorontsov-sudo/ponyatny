const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const own = read("LICENSE");
const text = [
  "Понятный — © 2026 Иван Воронцов. Все права защищены.",
  "",
  own,
  "",
  "==== Сторонние компоненты ====",
  "",
  "acorn (разбор JavaScript в переводчике) — MIT License:",
  read("licenses/acorn-LICENSE.txt"),
  "",
  "Node.js (среда выполнения внутри ponyatny.exe и внутри программ, собранных командой «собрать») — MIT License и лицензии встроенных библиотек:",
  read("licenses/node-LICENSE.txt"),
  "",
  "Стандартная библиотека «стд/куча», «стд/поиск», «стд/статистика», «стд/цвет», «стд/текст» — перевод модулей heapq, bisect, statistics, colorsys и textwrap из Python 3.12 на «Понятный» (изменения: перевод на другой язык, русские имена). © 2001–2024 Python Software Foundation; All Rights Reserved. PSF License Agreement for Python:",
  read("licenses/python-PSF-LICENSE.txt"),
  "",
  "«стд/плавность» — перевод Easing Equations Роберта Пеннера на «Понятный» — BSD License:",
  read("licenses/penner-easing-BSD.txt"),
  "",
  "«стд/вектор» — перевод основных методов Victor.js на «Понятный» — MIT License:",
  read("licenses/victor-LICENSE.txt"),
  "",
  "«стд/3д» — формулы матриц (перспектива, вид, повороты) по образцу gl-matrix — MIT License:",
  read("licenses/gl-matrix-LICENSE.txt"),
  "",
  "SDL2 — не входит в «Понятный»: нативные 3D-программы загружают системную библиотеку SDL2 (Linux) или SDL2.dll рядом с программой (Windows) — zlib License:",
  read("licenses/SDL2-zlib-LICENSE.txt"),
  "",
  "Шрифт окон нативной сборки — часть GNU Unifont 15.1.05 (335 знаков 8×16) — SIL Open Font License 1.1:",
  read("licenses/unifont-OFL.txt"),
  "",
  "SDL2_image — не входит в «Понятный»: если установлена в системе, нативные окна читают через неё PNG и JPG — zlib License (текст тот же, что у SDL2).",
  "",
  "Нативная сборка (--нативно) — собственный кодогенератор x86-64 и компоновщик ELF/PE. Готовые программы динамически подключают системную библиотеку C: glibc (LGPL 2.1+, Linux) или msvcrt.dll/kernel32.dll (Windows). Они не входят в программу и не копируются. OpenGL — системный драйвер (например, Mesa, лицензия MIT).",
].join("\n");
fs.writeFileSync(path.join(root, "src", "licenzii.js"), "module.exports = " + JSON.stringify(text) + ";\n");
