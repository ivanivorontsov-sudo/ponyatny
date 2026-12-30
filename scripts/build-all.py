#!/usr/bin/env python3
"""
Node-free build script for Понятный 3.0.1:
- Generates src/std.js, src/nativ/rt-sborka.js, src/licenzii.js
- Updates public/ (web playground) without Node.js/npm/terser
- Bundles compiler into build/ponyatny_core_embed.h
- Compiles native dist/ponyatny-linux and dist/ponyatny.exe using gcc + QuickJS-ng (MIT)
"""
import json, os, shutil, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
DIST = ROOT / "dist"
QJS = ROOT / "third_party" / "quickjs-ng"

RT_FILES = ["core", "ops", "obj", "methods", "builtins", "extras", "json", "regex", "ffi", "g3", "shrift", "g2", "os"]

def gen_std():
    d = ROOT / "src" / "biblioteka"
    m = {}
    for f in sorted(d.glob("*.pon")):
        m[f.stem] = f.read_text(encoding="utf-8")
    (ROOT / "src" / "std.js").write_text("module.exports = " + json.dumps(m, ensure_ascii=False) + ";\n", encoding="utf-8")
    print("стд:", ", ".join(m.keys()))
    return m

def gen_rt():
    d = ROOT / "src" / "nativ" / "rt"
    m = {name: (d / f"{name}.niz").read_text(encoding="utf-8") for name in RT_FILES}
    (ROOT / "src" / "nativ" / "rt-sborka.js").write_text("module.exports = " + json.dumps(m, ensure_ascii=False) + ";\n", encoding="utf-8")
    print(f"rt-sborka.js: {len(RT_FILES)} файлов среды выполнения")
    return m

def gen_licenzii():
    def rd(rel): return (ROOT / rel).read_text(encoding="utf-8")
    parts = [
        "Понятный 3.0 — © 2026 Иван Воронцов. Все права защищены.",
        "",
        rd("LICENSE"),
        "",
        "==== Сторонние компоненты ====",
        "",
        "QuickJS-ng (встроенный движок компилятора ponyatny-linux и ponyatny.exe, без Node.js) — MIT License:",
        rd("licenses/quickjs-ng-MIT.txt"),
        "",
        "acorn (разбор JavaScript в переводчике и песочнице) — MIT License:",
        rd("licenses/acorn-LICENSE.txt"),
        "",
        "Стандартная библиотека «стд/куча», «стд/поиск», «стд/статистика», «стд/цвет», «стд/текст» — перевод модулей heapq, bisect, statistics, colorsys и textwrap из Python 3.12 на «Понятный» — PSF License 2.0:",
        rd("licenses/python-PSF-LICENSE.txt"),
        "",
        "«стд/плавность» — перевод Easing Equations Роберта Пеннера — BSD 3-Clause License:",
        rd("licenses/penner-easing-BSD.txt"),
        "",
        "«стд/вектор» — перевод основных методов Victor.js — MIT License:",
        rd("licenses/victor-LICENSE.txt"),
        "",
        "«стд/3д» — формулы матриц по образцу gl-matrix — MIT License:",
        rd("licenses/gl-matrix-LICENSE.txt"),
        "",
        "SDL2 — не входит в «Понятный»: нативные 2D/3D-программы загружают системную libSDL2-2.0.so.0 (Linux) или SDL2.dll (Windows) — zlib License:",
        rd("licenses/SDL2-zlib-LICENSE.txt"),
        "",
        "Шрифт окон нативной сборки — часть GNU Unifont 15.1.05 (335 знаков 8×16) — SIL Open Font License 1.1:",
        rd("licenses/unifont-OFL.txt"),
        "",
        "Шрифт песочницы — JetBrains Mono 2.304 — SIL Open Font License 1.1:",
        rd("licenses/JetBrainsMono-OFL.txt"),
        "",
        "Нативная сборка (по умолчанию в 3.0) — собственный кодогенератор x86-64 и компоновщик ELF/PE. Готовые программы динамически подключают системную библиотеку C: glibc (LGPL 2.1+, Linux) или msvcrt.dll/kernel32.dll (Windows). Node.js не используется.",
    ]
    text = "\n".join(parts)
    (ROOT / "src" / "licenzii.js").write_text("module.exports = " + json.dumps(text, ensure_ascii=False) + ";\n", encoding="utf-8")
    print("licenzii.js обновлён")

def build_web(std_map):
    pub = ROOT / "public"
    (pub / "primery").mkdir(parents=True, exist_ok=True)
    (pub / "std.js").write_text("window.PonyatnyStd=" + json.dumps(std_map, ensure_ascii=False) + ";", encoding="utf-8")
    for name in ["yadro.js", "grafika.js", "grafika3d.js", "perevod-iz.js", "perevod-v.js"]:
        shutil.copy2(ROOT / "src" / name, pub / name)
    for f in (ROOT / "primery").glob("*.pon"):
        shutil.copy2(f, pub / "primery" / f.name)
    shutil.copy2(ROOT / "licenses" / "acorn-LICENSE.txt", pub / "acorn-LICENSE.txt")
    (pub / ".nojekyll").touch()
    print("public/ собран без Node.js")

def build_embed_header():
    BUILD.mkdir(parents=True, exist_ok=True)
    modules = {
        "yadro.js": ROOT / "src" / "yadro.js",
        "std.js": ROOT / "src" / "std.js",
        "licenzii.js": ROOT / "src" / "licenzii.js",
        "perevod-iz.js": ROOT / "src" / "perevod-iz.js",
        "perevod-v.js": ROOT / "src" / "perevod-v.js",
        "ios.js": ROOT / "src" / "ios.js",
        "cli.js": ROOT / "src" / "cli.js",
        "nativ/asm.js": ROOT / "src" / "nativ" / "asm.js",
        "nativ/vstroennye.js": ROOT / "src" / "nativ" / "vstroennye.js",
        "nativ/kodogen.js": ROOT / "src" / "nativ" / "kodogen.js",
        "nativ/niz.js": ROOT / "src" / "nativ" / "niz.js",
        "nativ/obraz.js": ROOT / "src" / "nativ" / "obraz.js",
        "nativ/rt-sborka.js": ROOT / "src" / "nativ" / "rt-sborka.js",
        "nativ/index.js": ROOT / "src" / "nativ" / "index.js",
        "acorn": ROOT / "public" / "acorn.js",
    }
    chunks = ["globalThis.__PON_MODULES = {};\n"]
    for mod_id, path in modules.items():
        code = path.read_text(encoding="utf-8")
        if code.startswith("#!"):
            code = code.split("\n", 1)[1] if "\n" in code else ""
        chunks.append(f"globalThis.__PON_MODULES[{json.dumps(mod_id)}] = function(require, module, exports, __filename, __dirname) {{\n{code}\n}};\n")
    chunks.append((ROOT / "native-host" / "shim.js").read_text(encoding="utf-8"))
    chunks.append("\nglobalThis.__pon_run_cli();\n")
    bundle = "".join(chunks).encode("utf-8")
    (BUILD / "ponyatny-core.js").write_bytes(bundle)

    lines = [
        "#pragma once",
        "#include <stddef.h>",
        f"static const size_t PON_CORE_JS_LEN = {len(bundle)};",
        "static const unsigned char PON_CORE_JS[] = {",
    ]
    for i in range(0, len(bundle), 24):
        lines.append("  " + ",".join(str(b) for b in bundle[i:i+24]) + ",")
    lines.append("  0")
    lines.append("};")
    (BUILD / "ponyatny_core_embed.h").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"ponyatny_core_embed.h: {len(bundle) // 1024} КБ")

def compile_target(target):
    DIST.mkdir(parents=True, exist_ok=True)
    obj_dir = BUILD / f"obj-{target}"
    obj_dir.mkdir(parents=True, exist_ok=True)
    qjs_srcs = ["quickjs.c", "dtoa.c", "libregexp.c", "libunicode.c"]
    if target == "linux":
        cc = "gcc"
        strip_cmd = "strip"
        cflags = ["-O2", "-std=c11", "-D_GNU_SOURCE"]
        ldflags = ["-lm", "-lpthread"]
        out = DIST / "ponyatny-linux"
    elif target == "windows":
        cc = "x86_64-w64-mingw32-gcc"
        strip_cmd = "x86_64-w64-mingw32-strip"
        cflags = ["-O2", "-std=c11", "-D_GNU_SOURCE", "-DWIN32_LEAN_AND_MEAN"]
        ldflags = ["-lm", "-lwinpthread", "-static"]
        out = DIST / "ponyatny.exe"
    else:
        raise ValueError(target)

    objs = []
    for s in qjs_srcs:
        src = QJS / s
        obj = obj_dir / (s + ".o")
        if not obj.exists() or obj.stat().st_mtime < src.stat().st_mtime:
            print(f"[{target}] compiling {s}...")
            subprocess.check_call([cc, *cflags, f"-I{QJS}", "-c", str(src), "-o", str(obj)])
        objs.append(str(obj))

    print(f"[{target}] linking {out.name}...")
    subprocess.check_call([
        cc, *cflags, f"-I{QJS}", f"-I{BUILD}",
        str(ROOT / "native-host" / "ponyatny_host.c"),
        *objs, *ldflags, "-o", str(out)
    ])
    if shutil.which(strip_cmd):
        subprocess.check_call([strip_cmd, str(out)])
    size_kb = out.stat().st_size // 1024
    print(f"Готово: {out} ({size_kb} КБ, без Node.js)")

def main():
    args = sys.argv[1:]
    std_map = gen_std()
    gen_rt()
    gen_licenzii()
    build_web(std_map)
    if "--web-only" in args:
        return
    build_embed_header()
    targets = [t for t in args if t in ("linux", "windows")]
    if not targets:
        targets = ["linux"]
        if shutil.which("x86_64-w64-mingw32-gcc"):
            targets.append("windows")
    for t in targets:
        compile_target(t)

if __name__ == "__main__":
    main()
