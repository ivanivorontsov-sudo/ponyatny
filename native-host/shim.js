(function () {
  "use strict";
  const H = globalThis._pon_host;
  const isWin = H.platform === "win32";
  const SEP = isWin ? "\\" : "/";

  function normPath(p) {
    p = String(p || "");
    if (isWin) p = p.replace(/\//g, "\\");
    const isAbs = isWin ? (/^[a-zA-Z]:\\/.test(p) || p.startsWith("\\\\")) : p.startsWith("/");
    let prefix = "";
    if (isWin && /^[a-zA-Z]:\\/.test(p)) { prefix = p.slice(0, 3); p = p.slice(3); }
    else if (isAbs) { prefix = SEP; p = p.slice(1); }
    const parts = p.split(isWin ? /[\\/]+/ : /\/+/);
    const out = [];
    for (const part of parts) {
      if (!part || part === ".") continue;
      if (part === "..") { if (out.length && out[out.length - 1] !== "..") out.pop(); else if (!isAbs) out.push(".."); }
      else out.push(part);
    }
    return prefix + out.join(SEP) || (isAbs ? prefix : ".");
  }

  const path = {
    sep: SEP,
    join(...args) { return normPath(args.filter((a) => a != null && a !== "").join(SEP)); },
    resolve(...args) {
      let cur = H.cwd();
      for (const a of args) {
        if (!a) continue;
        const s = String(a);
        const abs = isWin ? (/^[a-zA-Z]:[\\/]/.test(s) || s.startsWith("\\\\")) : s.startsWith("/");
        cur = abs ? s : cur + SEP + s;
      }
      return normPath(cur);
    },
    dirname(p) {
      p = normPath(p);
      const i = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
      if (i < 0) return ".";
      if (i === 0) return SEP;
      if (isWin && i === 2 && p[1] === ":") return p.slice(0, 3);
      return p.slice(0, i);
    },
    basename(p, ext) {
      p = String(p || "").replace(/[\\/]+$/, "");
      const i = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
      let b = i >= 0 ? p.slice(i + 1) : p;
      if (ext && b.endsWith(ext)) b = b.slice(0, b.length - ext.length);
      return b;
    },
    extname(p) {
      const b = path.basename(p);
      const i = b.lastIndexOf(".");
      return i > 0 ? b.slice(i) : "";
    },
  };

  const fs = {
    existsSync(p) { return H.stat(String(p)) !== null; },
    statSync(p) {
      const s = H.stat(String(p));
      if (!s) throw new Error("ENOENT: " + p);
      return { isFile: () => !!s.isFile, isDirectory: () => !!s.isDir, size: s.size, ino: s.ino, dev: s.dev };
    },
    readFileSync(p, enc) {
      if (enc) return H.readFileUtf8(String(p));
      const s = H.readFileUtf8(String(p));
      return s;
    },
    writeFileSync(p, data, enc) {
      if (data instanceof Uint8Array) H.writeFileBytes(String(p), data);
      else H.writeFileUtf8(String(p), String(data));
    },
    appendFileSync(p, data) { H.appendFileUtf8(String(p), String(data)); },
    readdirSync(p) { return H.readdir(String(p)); },
    mkdirSync(p) { H.mkdirp(String(p)); },
    rmSync(p) { H.rmrf(String(p)); },
    unlinkSync(p) { H.rmrf(String(p)); },
    chmodSync(p, mode) { H.chmod(String(p), mode); },
    mkdtempSync(prefix) { return H.mkdtemp(String(prefix)); },
  };

  const os = { tmpdir: () => H.tmpdir() };
  const child_process = {
    spawnSync(cmd, args) { return H.spawnSync(String(cmd), args || []); },
    execFileSync(cmd, args) { const r = H.spawnSync(String(cmd), args || []); if (r.status !== 0) throw new Error("exec failed"); return ""; },
  };

  const envProxy = new Proxy({}, { get: (_, k) => H.env(String(k)) });
  globalThis.process = {
    platform: H.platform,
    arch: H.arch,
    execPath: H.execPath,
    argv: [H.execPath, "<ponyatny>"].concat(H.argv.slice(1)),
    cwd: () => H.cwd(),
    env: envProxy,
    stdout: { write: (s) => H.stdoutWrite(String(s)), isTTY: !!H.isTTY },
    stderr: { write: (s) => H.stderrWrite(String(s)), isTTY: false },
    exit: (code) => H.exit(code || 0),
    exitCode: 0,
  };

  const BUILTINS_MOD = { fs, path, os, child_process };
  const MOD_CACHE = {};
  function resolveModId(fromDir, req) {
    if (BUILTINS_MOD[req]) return req;
    if (req === "acorn") return "acorn";
    let p = req;
    if (p.startsWith("./") || p.startsWith("../")) {
      const base = fromDir ? fromDir.split("/") : [];
      for (const part of p.split("/")) {
        if (part === "." || !part) continue;
        if (part === "..") base.pop();
        else base.push(part);
      }
      p = base.join("/");
    }
    if (!p.endsWith(".js") && globalThis.__PON_MODULES[p + ".js"]) p += ".js";
    return p;
  }

  function makeRequire(fromId) {
    const dir = fromId.includes("/") ? fromId.slice(0, fromId.lastIndexOf("/")) : "";
    return function require(req) {
      const id = resolveModId(dir, req);
      if (BUILTINS_MOD[id]) return BUILTINS_MOD[id];
      if (MOD_CACHE[id]) return MOD_CACHE[id].exports;
      const fn = globalThis.__PON_MODULES[id];
      if (!fn) throw new Error("Module not found: " + req + " (resolved: " + id + ")");
      const mod = { exports: {} };
      MOD_CACHE[id] = mod;
      const modDir = id.includes("/") ? id.slice(0, id.lastIndexOf("/")) : "";
      fn(makeRequire(id), mod, mod.exports, "/" + id, "/" + modDir);
      return mod.exports;
    };
  }

  globalThis.__pon_run_cli = function () {
    makeRequire("cli.js")("./cli.js");
  };
})();
