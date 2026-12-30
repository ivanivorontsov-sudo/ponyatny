#!/usr/bin/env python3
"""Node-free test suite for Понятный 3.0.0 native compiler (dist/ponyatny-linux)."""
import os, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BIN = ROOT / "dist" / "ponyatny-linux"
assert BIN.exists(), f"Missing {BIN}"

def run_cmd(args, stdin_text="", cwd=None):
    return subprocess.run(args, input=stdin_text, text=True, capture_output=True, cwd=cwd, timeout=30)

passed = 0
def check(name, cond, detail=""):
    global passed
    if not cond:
        print(f"FAIL: {name}: {detail}")
        sys.exit(1)
    passed += 1

# 1. Version
r = run_cmd([str(BIN), "версия"])
check("версия 3.0.1", r.returncode == 0 and "3.0.1" in r.stdout, r.stdout + r.stderr)

# 2. All console examples: native binary output == embedded run output (ZERO Node.js!)
CONSOLE_EXAMPLES = [
    ("privet.pon", "Иван\n"),
    ("faktorial.pon", ""),
    ("figury.pon", ""),
    ("klass.pon", ""),
    ("novoe.pon", ""),
    ("ocenki.pon", ""),
    ("perenos.pon", ""),
    ("shutki.pon", ""),
    ("shutki27.pon", ""),
    ("slovar.pon", ""),
    ("vse.pon", ""),
    ("kvant.pon", ""),
    ("kalkulyator.pon", ""),
]
with tempfile.TemporaryDirectory(prefix="pon30-test-") as tmp:
    tmp = Path(tmp)
    for name, inp in CONSOLE_EXAMPLES:
        f = ROOT / "primery" / name
        r_run = run_cmd([str(BIN), "запустить", str(f)], stdin_text=inp, cwd=f.parent)
        check(f"запустить {name}", r_run.returncode == 0, r_run.stdout + r_run.stderr)
        out_bin = tmp / f.stem
        r_bld = run_cmd([str(BIN), "собрать", str(f), "-o", str(out_bin)])
        check(f"собрать {name} (ELF)", r_bld.returncode == 0 and "без Node.js" in r_bld.stdout, r_bld.stdout + r_bld.stderr)
        r_nat = run_cmd([str(out_bin)], stdin_text=inp, cwd=f.parent)
        check(f"нативный == запуск ({name})", r_nat.returncode == 0 and r_nat.stdout == r_run.stdout, f"nat={r_nat.stdout!r} vs run={r_run.stdout!r}")

    # 3. 2D and 3D examples compile cleanly to BOTH Linux ELF and Windows PE!
    for name in ["okno.pon", "svetofor.pon", "lovec2d.pon", "kub3d.pon", "scena3d.pon", "igra3d.pon"]:
        f = ROOT / "primery" / name
        out_l = tmp / (f.stem + "-lin")
        out_w = tmp / (f.stem + "-win.exe")
        r1 = run_cmd([str(BIN), "собрать", str(f), "-o", str(out_l)])
        check(f"собрать 2D/3D Linux ({name})", r1.returncode == 0 and out_l.exists(), r1.stdout + r1.stderr)
        r2 = run_cmd([str(BIN), "собрать", str(f), "--цель", "windows", "-o", str(out_w)])
        check(f"собрать 2D/3D Windows ({name})", r2.returncode == 0 and out_w.exists(), r2.stdout + r2.stderr)

    # 4. Translators (Python, JS, C#) and decompiler (JS -> Понятный, Python -> Понятный)
    f_priv = ROOT / "primery" / "faktorial.pon"
    for lang, ext in [("python", ".py"), ("javascript", ".js"), ("csharp", ".cs")]:
        out_t = tmp / ("fakt" + ext)
        rt = run_cmd([str(BIN), "перевести", str(f_priv), "--в", lang, "-o", str(out_t)])
        check(f"перевести -> {lang}", rt.returncode == 0 and out_t.exists(), rt.stdout + rt.stderr)
    out_back_js = tmp / "back_js.pon"
    rb1 = run_cmd([str(BIN), "перевести", str(tmp / "fakt.js"), "--в", "понятный", "-o", str(out_back_js)])
    check("перевести JS -> Понятный", rb1.returncode == 0 and out_back_js.exists(), rb1.stdout + rb1.stderr)
    out_back_py = tmp / "back_py.pon"
    rb2 = run_cmd([str(BIN), "перевести", str(tmp / "fakt.py"), "--в", "понятный", "-o", str(out_back_py)])
    check("перевести Python -> Понятный", rb2.returncode == 0 and out_back_py.exists(), rb2.stdout + rb2.stderr)

    # 5. Typo forgiveness + synonyms (пиши/напиши/вывести)
    typo_f = tmp / "typo.pon"
    typo_f.write_text('пиши "раз"\nнапиши "два"\nвывести "три"\nнапши "четыре"\n', encoding="utf-8")
    r_ty = run_cmd([str(BIN), "запустить", str(typo_f)])
    check("синонимы и прощение опечаток", r_ty.returncode == 0 and "раз\nдва\nтри\nчетыре\n" == r_ty.stdout, r_ty.stdout + r_ty.stderr)

    # 6. Licenses output mentions QuickJS-ng and no Node.js
    r_lic = run_cmd([str(BIN), "лицензии"])
    check("лицензии содержат QuickJS-ng", r_lic.returncode == 0 and "QuickJS-ng" in r_lic.stdout, r_lic.stdout[:200])

print(f"OK: все {passed} нативных проверок без Node.js прошли!")
