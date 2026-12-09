(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PonyatnyGrafika3D = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const RU = "йцукенгшщзхъфывапролджэячсмитьбю", EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.";
  const CODES = { Space: "пробел", Enter: "ввод", Escape: "выход", Backspace: "стереть", Tab: "таб", ArrowRight: "вправо", ArrowLeft: "влево", ArrowDown: "вниз", ArrowUp: "вверх", ShiftLeft: "шифт", ShiftRight: "шифт", ControlLeft: "контрол", ControlRight: "контрол" };
  const KNOWN = new Set(Object.values(CODES));
  const codeName = (c) => (CODES[c] ? CODES[c] : /^Key[A-Z]$/.test(c) ? c.slice(3).toLowerCase() : /^Digit[0-9]$/.test(c) ? c.slice(5) : null);
  function create(doc, hooks) {
    hooks = hooks || {};
    const win = doc.defaultView;
    let R0 = null, cv = null, gl = null, frameFn = null, raf = 0, last = 0, stopped = false, t0 = 0;
    const keys = new Set();
    const mouse = { x: 0, y: 0, b: false, dx: 0, dy: 0 };
    const progs = [null], meshes = [null], texs = [null], locs = new Map();
    const fail = (m) => { if (R0 && R0.fail) R0.fail(m); throw new Error(m); };
    const num = (v, what) => { if (typeof v !== "number" || !Number.isFinite(v)) fail("«" + what + "» должно быть числом"); return v; };
    const list = (v, what) => { if (!Array.isArray(v)) fail("«" + what + "» должно быть списком"); return v; };
    const need = () => { if (!gl) fail("сначала откройте окно: г3_окно(ширина, высота, заголовок) или окно_3д(…)"); };
    const prog = (id) => { const p = progs[id]; if (!p) fail("нет такой шейдерной программы"); return p; };
    function stop() { stopped = true; frameFn = null; if (raf) win.cancelAnimationFrame(raf); raf = 0; }
    function run(f, args) {
      if (stopped) return null;
      try { return R0.callback(f, args); }
      catch (e) {
        stop();
        if (e && e.isExit) { if (hooks.exit) hooks.exit(); return null; }
        if (hooks.error) hooks.error(R0.errorText(e)); else win.console.error(e);
        return null;
      }
    }
    function tick(t) {
      raf = 0;
      if (stopped || !frameFn) return;
      const dt = last ? Math.min(0.1, (t - last) / 1000) : 1 / 60; last = t;
      run(frameFn, [dt]);
      mouse.dx = 0; mouse.dy = 0;
      if (!stopped && frameFn) raf = win.requestAnimationFrame(tick);
      else if (!stopped && hooks.exit) hooks.exit();
    }
    function compile(type, src, kind) {
      src = String(src).replace(/^\s*#version\s+330(\s+core)?[^\n]*/, "#version 300 es\nprecision highp float;\nprecision highp int;");
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) fail(kind + " шейдер не скомпилировался: " + gl.getShaderInfoLog(s));
      return s;
    }
    function texUpload(w, h, px) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      texs.push(t); return texs.length - 1;
    }
    const loc = (p, name) => { if (typeof name !== "string") fail("имя униформы должно быть строкой"); const k = p + "\u0000" + name; if (!locs.has(k)) locs.set(k, gl.getUniformLocation(prog(p), name)); return locs.get(k); };
    const F = {
      "г3_окно": (w, h, title) => {
        if (gl) fail("окно уже открыто");
        num(w, "ширина"); num(h, "высота");
        cv = doc.createElement("canvas"); cv.width = w; cv.height = h; cv.tabIndex = 0;
        cv.style.cssText = "display:block;max-width:100%;outline:none;background:#000;border-radius:8px";
        cv.title = title == null ? "Понятный 3D" : String(title);
        doc.body.appendChild(cv);
        gl = cv.getContext("webgl2", { preserveDrawingBuffer: true, antialias: true });
        if (!gl) fail("браузер не поддерживает WebGL2 — 3D здесь не запустится");
        gl.enable(gl.DEPTH_TEST); gl.viewport(0, 0, w, h);
        win.addEventListener("keydown", (e) => { const n = codeName(e.code); if (n) { keys.add(n); if (n === "пробел" || n.length > 2) e.preventDefault(); } if (n === "выход") stop(); });
        win.addEventListener("keyup", (e) => { const n = codeName(e.code); if (n) keys.delete(n); });
        cv.addEventListener("mousemove", (e) => { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * cv.width / r.width; mouse.y = (e.clientY - r.top) * cv.height / r.height; mouse.dx += e.movementX || 0; mouse.dy += e.movementY || 0; });
        cv.addEventListener("mousedown", (e) => { mouse.b = true; cv.focus(); e.preventDefault(); });
        win.addEventListener("mouseup", () => { mouse.b = false; });
        t0 = win.performance.now();
        if (hooks.opened) hooks.opened();
        return null;
      },
      "г3_шейдер": (vs, fs) => {
        need();
        const p = gl.createProgram();
        gl.attachShader(p, compile(gl.VERTEX_SHADER, vs, "вершинный")); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs, "фрагментный"));
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) fail("шейдеры не связались: " + gl.getProgramInfoLog(p));
        progs.push(p); return progs.length - 1;
      },
      "г3_меш": (verts, layout, idx) => {
        need(); list(verts, "вершины"); list(layout, "раскладка");
        const stride = layout.reduce((a, b) => a + num(b, "размер атрибута"), 0);
        if (!layout.length || layout.length > 8) fail("раскладка вершины — список размеров атрибутов, например [3, 3, 2]");
        if (verts.length % stride) fail("в списке вершин " + verts.length + " чисел — это не кратно размеру вершины " + stride);
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        const vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
        let off = 0;
        layout.forEach((sz, i) => { gl.vertexAttribPointer(i, sz, gl.FLOAT, false, stride * 4, off * 4); gl.enableVertexAttribArray(i); off += sz; });
        let count = verts.length / stride, indexed = false;
        if (idx != null) { list(idx, "индексы"); const e = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, e); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW); count = idx.length; indexed = true; }
        gl.bindVertexArray(null);
        meshes.push({ vao, count, indexed }); return meshes.length - 1;
      },
      "г3_рисовать": (id, mode) => {
        need(); const m = meshes[id]; if (!m) fail("нет такого меша");
        const md = mode === "линии" ? gl.LINES : gl.TRIANGLES;
        gl.bindVertexArray(m.vao);
        if (m.indexed) gl.drawElements(md, m.count, gl.UNSIGNED_INT, 0); else gl.drawArrays(md, 0, m.count);
        gl.bindVertexArray(null); return null;
      },
      "г3_использовать": (p) => { need(); gl.useProgram(prog(p)); return null; },
      "г3_униформа": (p, name, v) => {
        need(); const l = loc(p, name); gl.useProgram(prog(p));
        if (typeof v === "number") { gl.uniform1f(l, v); return null; }
        list(v, "значение униформы"); const a = v.map((x) => num(x, "значение униформы"));
        if (a.length === 2) gl.uniform2fv(l, a); else if (a.length === 3) gl.uniform3fv(l, a); else if (a.length === 4) gl.uniform4fv(l, a);
        else if (a.length === 16) gl.uniformMatrix4fv(l, false, a);
        else fail("униформа: число, вектор из 2–4 чисел или матрица из 16 чисел");
        return null;
      },
      "г3_униформа_целое": (p, name, v) => { need(); const l = loc(p, name); gl.useProgram(prog(p)); gl.uniform1i(l, Math.trunc(num(v, "значение"))); return null; },
      "г3_текстура": (w, h, px) => {
        need(); num(w, "ширина"); num(h, "высота"); list(px, "пиксели");
        if (px.length !== w * h * 4) fail("в списке пикселей должно быть ширина × высота × 4 = " + w * h * 4 + " чисел (R, G, B, A от 0 до 255), а их " + px.length);
        return texUpload(w, h, new Uint8Array(px));
      },
      "г3_текстура_файл": (url) => {
        need(); if (typeof url !== "string") fail("путь к картинке должен быть строкой");
        const id = texUpload(1, 1, new Uint8Array([255, 255, 255, 255])); const t = texs[id];
        const img = new win.Image(); img.crossOrigin = "anonymous";
        img.onload = () => { gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); };
        img.onerror = () => { if (hooks.error) hooks.error("не удалось загрузить картинку «" + url + "»"); };
        img.src = url; return id;
      },
      "г3_текстура_слот": (t, s) => { need(); s = s === undefined ? 0 : Math.trunc(num(s, "слот")); gl.activeTexture(gl.TEXTURE0 + s); gl.bindTexture(gl.TEXTURE_2D, texs[t] || null); return null; },
      "г3_очистить": (r, g, b) => { need(); gl.clearColor(r === undefined ? 0 : num(r, "красный"), g === undefined ? 0 : num(g, "зелёный"), b === undefined ? 0 : num(b, "синий"), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); return null; },
      "г3_режим": (m, on) => {
        need(); const cap = { "глубина": gl.DEPTH_TEST, "отсечение": gl.CULL_FACE, "прозрачность": gl.BLEND }[m];
        if (!cap) fail("режим: «глубина», «отсечение» или «прозрачность»");
        if (cap === gl.BLEND) gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        if (on) gl.enable(cap); else gl.disable(cap); return null;
      },
      "г3_цикл": (f) => { need(); if (typeof f !== "function") fail("«г3_цикл» ждёт функцию кадра: функция(дт) … конец"); frameFn = f; last = 0; if (!raf) raf = win.requestAnimationFrame(tick); return null; },
      "г3_стоп": () => { frameFn = null; return null; },
      "г3_клавиша": (n) => {
        need(); if (typeof n !== "string") fail("название клавиши должно быть строкой");
        let k = n.toLowerCase(); const i = RU.indexOf(k); if (k.length === 1 && i >= 0) k = EN[i];
        if (!(k.length === 1 && /[a-z0-9]/.test(k)) && !KNOWN.has(k)) fail("неизвестная клавиша «" + n + "»");
        return keys.has(k);
      },
      "г3_мышь": () => { need(); return [Math.round(mouse.x), Math.round(mouse.y), mouse.b, mouse.dx, mouse.dy]; },
      "г3_захват_мыши": (on) => { need(); try { if (on) cv.requestPointerLock(); else doc.exitPointerLock(); } catch (e) { /* браузер может не разрешить */ } return null; },
      "г3_размер": () => { need(); return [cv.width, cv.height]; },
      "г3_время": () => { need(); return (win.performance.now() - t0) / 1000; },
      "г3_снимок": () => { need(); return cv.toDataURL("image/png"); },
    };
    return {
      call(name, a, R) { R0 = R; const f = F[name]; if (!f) fail("нет 3D-функции «" + name + "»"); return f(...a); },
      busy() { return !!frameFn && !stopped; },
      opened() { return !!cv; },
      stop,
    };
  }
  return { create };
});
