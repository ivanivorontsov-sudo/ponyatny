# Сторонние компоненты

| Компонент | Где используется | Лицензия |
|---|---|---|
| acorn | разбор JavaScript в переводчике и песочнице | MIT, `licenses/acorn-LICENSE.txt` |
| QuickJS-ng 0.19.0 (Fabrice Bellard, Charlie Gordon, Ben Noordhuis, Saúl Ibarra Corretgé) | встроенный движок автономного компилятора `ponyatny-linux` и `ponyatny.exe` (вместо Node.js, размер ~2,1 МБ) | MIT, `licenses/quickjs-ng-MIT.txt` |
| Python 3.12: heapq, bisect, statistics, colorsys, textwrap | переведены на «Понятный» и встроены в компилятор как `стд/куча`, `стд/поиск`, `стд/статистика`, `стд/цвет`, `стд/текст` | PSF License 2.0, © Python Software Foundation, `licenses/python-PSF-LICENSE.txt` |
| Easing Equations (Robert Penner) | переведены на «Понятный»: `стд/плавность` | BSD 3-Clause, `licenses/penner-easing-BSD.txt` |
| Victor.js (Max Kueng, George Crabtree) | основные методы переведены на «Понятный»: `стд/вектор` | MIT, `licenses/victor-LICENSE.txt` |
| gl-matrix (Brandon Jones, Colin MacKenzie IV) | формулы матриц (перспектива, вид, повороты) переведены на «Понятный»: `стд/3д` | MIT, `licenses/gl-matrix-LICENSE.txt` |
| SDL2 (Sam Lantinga и др.) | нативные 3D-программы загружают системную `libSDL2-2.0.so.0` или `SDL2.dll` рядом с программой; в «Понятный» и релизы не входит | zlib, `licenses/SDL2-zlib-LICENSE.txt` |
| GNU Unifont 15.1.05 (Roman Czyborra, Paul Hardy и др.) | 335 глифов 8×16 (латиница, кириллица, знаки) встроены в `src/nativ/rt/shrift.niz` — шрифт окон нативной сборки | SIL OFL 1.1, `licenses/unifont-OFL.txt` |
| JetBrains Mono 2.304 (The JetBrains Mono Project Authors) | встроен в страницу песочницы (`public/index.html`, data:URI) — шрифт редактора, вывода и текста в окнах песочницы (`рисуй_текст`); исходный файл `fonts/JetBrainsMono-Regular.woff2` | SIL OFL 1.1, `licenses/JetBrainsMono-OFL.txt` |
| SDL2_image | PNG и JPG в нативных окнах; загружается из системы, если есть; не входит | zlib, `licenses/SDL2-zlib-LICENSE.txt` |
| OpenGL-драйвер системы (например, Mesa) | нативное 3D; функции загружаются через `SDL_GL_GetProcAddress` | MIT (Mesa); в «Понятный» не входит |
| glibc (Linux), msvcrt.dll и kernel32.dll (Windows) | нативные программы подключают системную библиотеку C динамически; она не копируется в программу | LGPL 2.1+ (glibc) / компоненты Windows |

Квантовый симулятор `стд/квант`, `стд/игра`, графика (`src/grafika.js`) и iOS-оболочка (`src/ios.js`) написаны для «Понятного» с нуля; формулы вентилей и алгоритмов — стандартные из учебной литературы (Nielsen, Chuang). Для сборки под iOS на Mac используются Xcode (Apple) и XcodeGen (MIT, устанавливается отдельно через Homebrew и в проект не входит).

Нативный компилятор (`src/nativ/`) написан для «Понятного» с нуля: перевод в язык «Низ», кодогенератор и ассемблер x86-64, сборка ELF и PE, среда выполнения (NaN-упаковка значений, сборщик мусора, JSON, регулярные выражения, FFI, 3D). Сторонний код в него не входит. Справочные программы на C в `docs` и тестах нет; они не нужны ни для сборки, ни для работы. WebGL-слой песочницы (`src/grafika3d.js`) тоже написан с нуля; three.js и twgl не используются.
