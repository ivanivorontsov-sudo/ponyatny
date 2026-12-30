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
    let R0 = null, wrap = null, cv = null, hud = null, hctx = null, gl = null, frameFn = null, raf = 0, last = 0, stopped = false, t0 = 0, actx = null;
    const keys = new Set();
    const mouse = { x: 0, y: 0, b: false, dx: 0, dy: 0, clicked: false };
    const touches = new Map();
    const joy = { on: false, active: false, id: null, dx: 0, dy: 0, cx: 76, cy: 0, r: 46 };
    const progs = [null], meshes = [null], texs = [null], locs = new Map();
    const fail = (m) => { if (R0 && R0.fail) R0.fail(m); throw new Error(m); };
    const num = (v, what) => { if (typeof v !== "number" || !Number.isFinite(v)) fail("«" + what + "» должно быть числом"); return v; };
    const list = (v, what) => { if (!Array.isArray(v)) fail("«" + what + "» должно быть списком"); return v; };
    const need = () => { if (!gl) fail("сначала откройте окно: г3_окно(ширина, высота, заголовок) или окно_3д(…)"); };
    const prog = (id) => { const p = progs[id]; if (!p) fail("нет такой шейдерной программы"); return p; };
    const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / (r.width || 1), y: (e.clientY - r.top) * cv.height / (r.height || 1) }; };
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
    function drawJoystick() {
      if (!joy.on || !hctx) return;
      joy.cy = cv.height - 76;
      hctx.save();
      hctx.beginPath(); hctx.arc(joy.cx, joy.cy, joy.r, 0, Math.PI * 2);
      hctx.fillStyle = "rgba(255,255,255,0.14)"; hctx.fill();
      hctx.lineWidth = 2; hctx.strokeStyle = "rgba(255,255,255,0.45)"; hctx.stroke();
      hctx.beginPath(); hctx.arc(joy.cx + joy.dx * joy.r * 0.72, joy.cy + joy.dy * joy.r * 0.72, 20, 0, Math.PI * 2);
      hctx.fillStyle = joy.active ? "rgba(96,165,250,0.85)" : "rgba(255,255,255,0.55)"; hctx.fill();
      hctx.restore();
    }
    function tick(t) {
      raf = 0;
      if (stopped || !frameFn) return;
      const dt = last ? Math.min(0.1, (t - last) / 1000) : 1 / 60; last = t;
      run(frameFn, [dt]);
      drawJoystick();
      mouse.dx = 0; mouse.dy = 0; mouse.clicked = false;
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
    function updateJoy(p) {
      const ox = p.x - joy.cx, oy = p.y - (cv.height - 76);
      const d = Math.hypot(ox, oy) || 1, m = Math.min(d, joy.r) / joy.r;
      joy.dx = (ox / d) * m; joy.dy = (oy / d) * m;
    }
    const F = {
      "г3_окно": (w, h, title) => {
        if (gl) fail("окно уже открыто");
        num(w, "ширина"); num(h, "высота");
        wrap = doc.createElement("div");
        wrap.style.cssText = "position:relative;display:inline-block;max-width:100%;line-height:0;touch-action:none;user-select:none";
        cv = doc.createElement("canvas"); cv.width = w; cv.height = h; cv.tabIndex = 0;
        cv.style.cssText = "display:block;max-width:100%;outline:none;background:#000;border-radius:8px;touch-action:none";
        cv.title = title == null ? "Понятный 3D" : String(title);
        hud = doc.createElement("canvas"); hud.width = w; hud.height = h;
        hud.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;border-radius:8px";
        hctx = hud.getContext("2d");
        wrap.appendChild(cv); wrap.appendChild(hud);
        doc.body.appendChild(wrap);
        gl = cv.getContext("webgl2", { preserveDrawingBuffer: true, antialias: true });
        if (!gl) fail("браузер не поддерживает WebGL2 — 3D здесь не запустится");
        gl.enable(gl.DEPTH_TEST); gl.viewport(0, 0, w, h);
        win.addEventListener("keydown", (e) => { const n = codeName(e.code); if (n) { keys.add(n); if (n === "пробел" || n.length > 2) e.preventDefault(); } if (n === "выход") stop(); });
        win.addEventListener("keyup", (e) => { const n = codeName(e.code); if (n) keys.delete(n); });
        cv.addEventListener("mousemove", (e) => {
          const p = pt(e); mouse.x = p.x; mouse.y = p.y; mouse.dx += e.movementX || 0; mouse.dy += e.movementY || 0;
          if (joy.active && joy.id === "mouse") updateJoy(p);
        });
        cv.addEventListener("mousedown", (e) => {
          const p = pt(e); mouse.x = p.x; mouse.y = p.y; mouse.b = true; mouse.clicked = true; cv.focus(); e.preventDefault();
          if (joy.on && Math.hypot(p.x - joy.cx, p.y - (cv.height - 76)) <= joy.r * 1.45) { joy.active = true; joy.id = "mouse"; updateJoy(p); }
        });
        win.addEventListener("mouseup", () => { mouse.b = false; if (joy.id === "mouse") { joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0; } });
        cv.addEventListener("touchstart", (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
            const p = pt(t); touches.set(t.identifier, p);
            mouse.x = p.x; mouse.y = p.y; mouse.b = true; mouse.clicked = true;
            if (joy.on && !joy.active && Math.hypot(p.x - joy.cx, p.y - (cv.height - 76)) <= joy.r * 1.7) { joy.active = true; joy.id = t.identifier; updateJoy(p); }
          }
        }, { passive: false });
        cv.addEventListener("touchmove", (e) => {
          e.preventDefault();
          for (const t of e.changedTouches) {
            const p = pt(t); touches.set(t.identifier, p);
            if (joy.active && joy.id === t.identifier) updateJoy(p);
          }
        }, { passive: false });
        const endTouch = (e) => {
          for (const t of e.changedTouches) {
            touches.delete(t.identifier);
            if (joy.active && joy.id === t.identifier) { joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0; }
          }
          if (!touches.size) mouse.b = false;
        };
        cv.addEventListener("touchend", endTouch);
        cv.addEventListener("touchcancel", endTouch);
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
      "г3_очистить": (r, g, b) => {
        need();
        gl.clearColor(r === undefined ? 0 : num(r, "красный"), g === undefined ? 0 : num(g, "зелёный"), b === undefined ? 0 : num(b, "синий"), 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        if (hctx) hctx.clearRect(0, 0, hud.width, hud.height);
        return null;
      },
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
      "г3_захват_мыши": (on) => { need(); try { if (on) cv.requestPointerLock(); else doc.exitPointerLock(); } catch (e) {} return null; },
      "г3_размер": () => { need(); return [cv.width, cv.height]; },
      "г3_время": () => { need(); return (win.performance.now() - t0) / 1000; },
      "г3_снимок": () => { need(); return cv.toDataURL("image/png"); },
      "г3_текст": (text, x, y, color, size) => {
        need(); if (!hctx) return null;
        const sz = size === undefined ? 18 : num(size, "размер");
        hctx.save();
        hctx.font = "600 " + sz + "px 'JetBrains Mono', ui-monospace, monospace";
        hctx.textBaseline = "top";
        hctx.fillStyle = "rgba(0,0,0,0.55)";
        hctx.fillText(String(text), num(x, "x") + 1, num(y, "y") + 1);
        hctx.fillStyle = color == null ? "#ffffff" : String(color);
        hctx.fillText(String(text), x, y);
        hctx.restore();
        return null;
      },
      "г3_панель": (x, y, w, h, color) => {
        need(); if (!hctx) return null;
        hctx.save();
        hctx.fillStyle = color == null ? "rgba(15,23,42,0.72)" : String(color);
        hctx.fillRect(num(x, "x"), num(y, "y"), num(w, "ш"), num(h, "в"));
        hctx.restore();
        return null;
      },
      "г3_джойстик": (on) => {
        need();
        if (on !== undefined) joy.on = !!on; else joy.on = true;
        let dx = joy.dx, dy = joy.dy;
        if (!joy.active) {
          if (keys.has("a") || keys.has("влево")) dx -= 1;
          if (keys.has("d") || keys.has("вправо")) dx += 1;
          if (keys.has("w") || keys.has("вверх")) dy -= 1;
          if (keys.has("s") || keys.has("вниз")) dy += 1;
        }
        return [dx, dy];
      },
      "г3_кнопка": (id, label, x, y, w, h) => {
        need();
        const bx = num(x, "x"), by = num(y, "y"), bw = w === undefined ? 120 : num(w, "ш"), bh = h === undefined ? 44 : num(h, "в");
        let pressed = false;
        if (mouse.b && mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + bh) pressed = true;
        for (const p of touches.values()) if (p.x >= bx && p.x <= bx + bw && p.y >= by && p.y <= by + bh) pressed = true;
        if (hctx) {
          hctx.save();
          hctx.fillStyle = pressed ? "rgba(59,130,246,0.9)" : "rgba(30,41,59,0.82)";
          hctx.strokeStyle = "rgba(148,163,184,0.85)";
          hctx.lineWidth = 2;
          hctx.fillRect(bx, by, bw, bh); hctx.strokeRect(bx, by, bw, bh);
          hctx.fillStyle = "#ffffff";
          hctx.font = "600 15px 'JetBrains Mono', ui-monospace, monospace";
          hctx.textAlign = "center"; hctx.textBaseline = "middle";
          hctx.fillText(String(label == null ? id : label), bx + bw / 2, by + bh / 2);
          hctx.restore();
        }
        return pressed;
      },
      "г3_тач": () => { need(); const res = []; for (const [id, p] of touches) res.push([Math.round(p.x), Math.round(p.y), id]); return res; },
      "г3_звук": (freq, ms, kind) => {
        try {
          const AC = win.AudioContext || win.webkitAudioContext;
          if (!AC) return null;
          if (!actx) actx = new AC();
          const o = actx.createOscillator(), g = actx.createGain();
          o.type = kind ? String(kind) : "triangle";
          o.frequency.value = Math.max(40, Math.min(8000, num(freq, "частота")));
          const dur = (ms === undefined ? 120 : num(ms, "мс")) / 1000;
          g.gain.setValueAtTime(0.14, actx.currentTime);
          g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + Math.max(0.02, dur));
          o.connect(g); g.connect(actx.destination);
          o.start(); o.stop(actx.currentTime + Math.max(0.02, dur));
        } catch (e) {}
        return null;
      },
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
