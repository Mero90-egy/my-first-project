/* app.js - film studio over her poster: camera, scenes, dialogue, preview, storage */
(function () {
  var KEY = "amz.film.v1";
  var IMG = { w: 1080, h: 1080 };
  var CHARS = {
    mom:     { label: "ماما",           ax: 0.42, ay: 0.06 },
    girl:    { label: "البنت",          ax: 0.19, ay: 0.245 },
    boy:     { label: "الولد",          ax: 0.12, ay: 0.49 },
    glasses: { label: "الولد بالنضارة", ax: 0.85, ay: 0.32 },
    baby:    { label: "البيبي",         ax: 0.89, ay: 0.62 }
  };
  var FRAMES = {
    wide:    { label: "واسع",            x: 0.50, y: 0.50, z: 1.00 },
    family:  { label: "الكل",            x: 0.50, y: 0.40, z: 1.30 },
    mom:     { label: "ماما",            x: 0.42, y: 0.30, z: 1.70 },
    girl:    { label: "البنت",           x: 0.19, y: 0.34, z: 1.80 },
    boy:     { label: "الولد",           x: 0.12, y: 0.60, z: 1.85 },
    glasses: { label: "الولد بالنضارة",  x: 0.85, y: 0.42, z: 1.80 },
    baby:    { label: "البيبي",          x: 0.89, y: 0.69, z: 1.85 },
    mug:     { label: "الكوباية",        x: 0.20, y: 0.85, z: 1.95 },
    title:   { label: "العنوان",         x: 0.78, y: 0.16, z: 1.80 }
  };
  var MOVES = {
    in:    { label: "زوم جوّه" },
    out:   { label: "زوم برّا" },
    right: { label: "مشية يمين" },
    left:  { label: "مشية شمال" },
    up:    { label: "مشية فوق" },
    still: { label: "ثابت" }
  };
  var uid = function (p) { return (p || "s") + Math.random().toString(36).slice(2, 8); };

  function seed() {
    var L = [
      { who: "mom",     line: "صباح الخير... هو أنا هعرف أفطر النهارده؟ ☕", cam: "mom",     move: "in",    dur: 4200 },
      { who: "girl",    line: "ماماااا! فين الشراب بتاعي؟ 🧦",              cam: "girl",    move: "in",    dur: 4000 },
      { who: "boy",     line: "ماما! أنا جعان! 🍕",                          cam: "boy",     move: "right", dur: 3800 },
      { who: "glasses", line: "ماما! التليفون بيرن! 📱",                     cam: "glasses", move: "in",    dur: 3800 },
      { who: "baby",    line: "ماما! هو أنا مينفعش ألعب دلوقتي؟ 🧸",          cam: "baby",    move: "left",  dur: 4000 },
      { who: "mom",     line: "أنا مش أم... أنا خدمة عملاء البيت! 😂",        cam: "family",  move: "in",    dur: 5200 }
    ];
    return { v: 2, title: "أم في الزحمة", scenes: L.map(function (x) {
      return { id: uid(), who: x.who, line: x.line, cam: x.cam, move: x.move, dur: x.dur };
    }) };
  }

  var S = { p: null, i: 0, playing: false, timers: [], saveT: null };
  var cam = { raf: 0, t0: 0, ox: 0, oy: 0, s: 1, W: 0, H: 0 };
  var $ = function (id) { return document.getElementById(id); };
  var cur = function () { return S.p.scenes[S.i]; };
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- storage ---------- */
  function save(now) {
    clearTimeout(S.saveT);
    var write = function () {
      try { localStorage.setItem(KEY, JSON.stringify(S.p)); flash("اتحفظ"); } catch (e) { flash("مش قادر أحفظ"); }
    };
    if (now) write(); else S.saveT = setTimeout(write, 500);
  }
  function load() {
    try { var raw = localStorage.getItem(KEY); if (!raw) return null;
      var p = JSON.parse(raw); if (p && p.scenes && p.scenes.length) return p; } catch (e) { }
    return null;
  }
  function flash(msg) {
    var t = $("toast"); if (!t) return;
    t.textContent = msg; t.classList.add("on");
    clearTimeout(flash.t); flash.t = setTimeout(function () { t.classList.remove("on"); }, 1400);
  }

  /* ---------- camera ---------- */
  function measure() {
    var f = $("frame");
    cam.W = f.clientWidth; cam.H = f.clientHeight;
    cam.play = document.body.classList.contains("playing") || document.body.classList.contains("viewer");
  }
  function applyCam(cx, cy, z) {
    var base = cam.play ? cam.W / IMG.w : Math.max(cam.W / IMG.w, cam.H / IMG.h);
    var s = base * Math.max(1, z);
    if (cam.play) s = Math.max(s, 0.62 * cam.H / IMG.h);
    var ox = cam.W / 2 - cx * IMG.w * s;
    var oy = cam.H / 2 - cy * IMG.h * s;
    ox = (IMG.w * s <= cam.W) ? (cam.W - IMG.w * s) / 2 : Math.min(0, Math.max(cam.W - IMG.w * s, ox));
    oy = (IMG.h * s <= cam.H) ? (cam.H - IMG.h * s) / 2 : Math.min(0, Math.max(cam.H - IMG.h * s, oy));
    cam.ox = ox; cam.oy = oy; cam.s = s;
    $("art").style.transform = "translate(" + ox.toFixed(2) + "px," + oy.toFixed(2) + "px) scale(" + s.toFixed(4) + ")";
    placeBubble();
  }
  function cameraAt(now) {
    var sc = cur(), f = FRAMES[sc.cam] || FRAMES.wide, mv = sc.move || "in";
    var dur = Math.max(2000, sc.dur || 4000);
    var p = (now - cam.t0) / dur;
    if (!S.playing) { var q = p % 2; p = q > 1 ? 2 - q : q; } else p = Math.min(1, p);
    var e = reduced ? 1 : (0.5 - 0.5 * Math.cos(Math.PI * p));
    var cx = f.x, cy = f.y, z = f.z;
    if (mv === "in") z = f.z * (1 - 0.09 * (1 - e));
    else if (mv === "out") z = f.z * (1 - 0.09 * e);
    else if (mv === "right") cx = f.x + 0.05 * (1 - e);
    else if (mv === "left") cx = f.x - 0.05 * (1 - e);
    else if (mv === "up") cy = f.y + 0.045 * (1 - e);
    if (mv !== "still" && !reduced) {
      cx += Math.sin(now / 1700) * 0.0035;
      cy += Math.cos(now / 2100) * 0.0022;
    }
    applyCam(cx, cy, z);
  }
  function loop(now) {
    cameraAt(now);
    cam.raf = requestAnimationFrame(loop);
  }
  function startCam() { cancelAnimationFrame(cam.raf); cam.t0 = performance.now(); if (!reduced) loop(cam.t0); else cameraAt(cam.t0); }
  function sceneChanged() { cam.t0 = performance.now(); measure(); if (reduced) cameraAt(cam.t0); }

  /* ---------- bubble ---------- */
  var lastLine = null;
  function placeBubble() {
    var b = $("bubble"), sc = cur(), ch = CHARS[sc.who];
    if (!ch || !sc.line) { b.style.opacity = 0; if (lastLine !== "") { b.textContent = ""; lastLine = ""; } return; }
    if (lastLine !== sc.line) { b.textContent = sc.line; lastLine = sc.line; }
    b.style.opacity = 1;
    var sx = cam.ox + ch.ax * IMG.w * cam.s;
    var sy = cam.oy + ch.ay * IMG.h * cam.s;
    if (sx < -20 || sx > cam.W + 20 || sy < -20 || sy > cam.H + 20) { b.style.opacity = 0; return; }
    var bw = Math.round(Math.min(270, Math.max(150, cam.W * 0.56)));
    if (b.style.width !== bw + "px") b.style.width = bw + "px";
    var bh = b.offsetHeight || 56;
    b.classList.remove("below", "sideR", "sideL");

    if (sy - 12 - bh >= 6) {                       /* room above the head: classic tail-down bubble */
      var x = Math.round(Math.max(6, Math.min(cam.W - bw - 6, sx - bw / 2)));
      var tx = Math.round(Math.max(20, Math.min(bw - 20, sx - x)));
      b.style.setProperty("--tx", tx + "px");
      b.style.left = x + "px";
      b.style.top = (sy - 12) + "px";
      return;
    }

    /* no room above (close-up): sit beside the head with a sideways tail */
    var roomR = cam.W - 6 - (sx + 18), roomL = (sx - 18) - 6;
    var side = roomR >= roomL ? "R" : "L";
    var bwSide = Math.min(bw, Math.max(roomR, roomL));
    if (bwSide >= 130) {
      if (b.style.width !== bwSide + "px") b.style.width = bwSide + "px";
      bh = b.offsetHeight || 56;
      var cy = Math.max(bh / 2 + 6, Math.min(cam.H - bh / 2 - 6, sy - bh * 0.1));
      var xSide = side === "R" ? sx + 18 : sx - 18 - bwSide;
      var ty = Math.max(16, Math.min(bh - 16, sy - (cy - bh / 2)));
      b.style.setProperty("--ty", ty + "px");
      b.style.left = Math.round(xSide) + "px";
      b.style.top = Math.round(cy) + "px";
      b.classList.add(side === "R" ? "sideR" : "sideL");
      return;
    }

    /* last resort: pin inside the frame */
    var below = cam.H - sy > bh + 24;
    var xp = Math.round(Math.max(6, Math.min(cam.W - bw - 6, sx - bw / 2)));
    var txp = Math.round(Math.max(20, Math.min(bw - 20, sx - xp)));
    b.style.setProperty("--tx", txp + "px");
    b.style.left = xp + "px";
    b.style.top = (below ? sy + 12 : bh + 10) + "px";
    if (below) b.classList.add("below");
  }

  /* ---------- panels ---------- */
  function renderStrip() {
    var h = "";
    S.p.scenes.forEach(function (s, i) { h += '<button class="chip' + (i === S.i ? " on" : "") + '" data-i="' + i + '">' + (i + 1) + '</button>'; });
    h += '<button class="chip add" id="btnAddScene" title="مشهد جديد">+</button>';
    $("strip").innerHTML = h;
  }
  function renderPanels() {
    var sc = cur(), fh = "", mh = "", wh = "";
    Object.keys(FRAMES).forEach(function (k) {
      fh += '<button class="opt' + (sc.cam === k ? " on" : "") + '" data-cam="' + k + '">' + FRAMES[k].label + '</button>';
    });
    Object.keys(MOVES).forEach(function (k) {
      mh += '<button class="opt' + (sc.move === k ? " on" : "") + '" data-move="' + k + '">' + MOVES[k].label + '</button>';
    });
    wh += '<button class="opt' + (!sc.who ? " on" : "") + '" data-who="">مفيش كلام</button>';
    Object.keys(CHARS).forEach(function (k) {
      wh += '<button class="opt' + (sc.who === k ? " on" : "") + '" data-who="' + k + '">' + CHARS[k].label + '</button>';
    });
    $("frameBar").innerHTML = fh;
    $("moveBar").innerHTML = mh;
    $("whoBar").innerHTML = wh;
    $("lineInput").value = sc.line || "";
    $("durInput").value = sc.dur || 4000;
    $("durVal").textContent = ((sc.dur || 4000) / 1000).toFixed(1) + " ث";
    $("sceneNo").textContent = (S.i + 1) + " / " + S.p.scenes.length;
  }
  function renderAll() { renderStrip(); renderPanels(); sceneChanged(); }

  /* ---------- editing ---------- */
  function pick(i) { stop(); S.i = Math.max(0, Math.min(S.p.scenes.length - 1, i)); renderAll(); save(); }
  function addScene() {
    var src = cur();
    S.p.scenes.splice(S.i + 1, 0, { id: uid(), who: src.who, line: "", cam: src.cam, move: src.move, dur: 4000 });
    S.i++; renderAll(); save();
  }
  function delScene() {
    if (S.p.scenes.length < 2) { flash("لازم مشهد واحد على الأقل"); return; }
    S.p.scenes.splice(S.i, 1); S.i = Math.min(S.i, S.p.scenes.length - 1); renderAll(); save();
  }
  function moveScene(d) {
    var j = S.i + d; if (j < 0 || j >= S.p.scenes.length) return;
    var t = S.p.scenes[S.i]; S.p.scenes[S.i] = S.p.scenes[j]; S.p.scenes[j] = t;
    S.i = j; renderAll(); save();
  }

  /* ---------- preview ---------- */
  function stop() {
    S.playing = false;
    S.timers.forEach(function (t) { clearTimeout(t); clearInterval(t); }); S.timers = [];
    document.body.classList.remove("playing");
    $("btnPlay").textContent = "▶ شغّل الفيلم";
    measure(); cameraAt(performance.now());
  }
  function play() {
    stop(); S.playing = true;
    document.body.classList.add("playing");
    $("btnPlay").textContent = "⏸ وقف";
    measure();
    var back = S.i;
    var step = function (n) {
      if (!S.playing) return;
      if (n >= S.p.scenes.length) {
        if (document.body.classList.contains("viewer")) { step(0); return; }
        S.i = back; stop(); renderAll(); return;
      }
      S.i = n; renderPanels(); renderStrip(); sceneChanged();
      var sc = cur();
      typeLine(sc.line || "");
      S.timers.push(setTimeout(function () { step(n + 1); }, Math.max(1500, sc.dur || 4000)));
    };
    step(0);
  }
  function typeLine(text) {
    var el = $("subtitle"); el.textContent = "";
    if (!text) return;
    var i = 0;
    var iv = setInterval(function () { el.textContent = text.slice(0, ++i); if (i >= text.length) clearInterval(iv); }, 34);
    S.timers.push(iv);
  }

  /* ---------- import / export / share ---------- */
  function exportJson() {
    var blob = new Blob([JSON.stringify(S.p, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "am-fel-zahma-film.json";
    document.body.appendChild(a); a.click(); a.remove(); flash("اتصدّر");
  }
  function importJson(file) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var p = JSON.parse(r.result);
        if (!p.scenes || !p.scenes.length) throw new Error("bad");
        S.p = p; S.i = 0; renderAll(); save(true); flash("اتفتح");
      } catch (e) { flash("الملف مش مفهوم"); }
    };
    r.readAsText(file);
  }
  function b64(str) {
    var bytes = new TextEncoder().encode(str), bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function unb64(b) {
    var bin = atob(b), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function share() {
    var url = location.href.split("#")[0] + "#p=" + b64(JSON.stringify(S.p));
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { flash("اتنسخ الرابط"); }, function () { fb(url); });
    } else fb(url);
    function fb(u) { $("shareOut").value = u; $("shareOut").classList.add("on"); $("shareOut").select(); flash("انسخي الرابط من تحت"); }
  }

  /* ---------- wiring ---------- */
  function wire() {
    $("strip").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.id === "btnAddScene") return addScene();
      pick(Number(b.dataset.i));
    });
    $("frameBar").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      cur().cam = b.dataset.cam;
      if (CHARS[b.dataset.cam]) cur().who = b.dataset.cam;
      renderPanels(); sceneChanged(); placeBubble(); save();
    });
    $("moveBar").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      cur().move = b.dataset.move; renderPanels(); sceneChanged(); save();
    });
    $("whoBar").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      cur().who = b.dataset.who; renderPanels(); placeBubble(); save();
    });
    $("lineInput").addEventListener("input", function () {
      cur().line = this.value;
      if (!cur().who && this.value) cur().who = "mom";
      renderPanels(); placeBubble(); save();
    });
    $("durInput").addEventListener("input", function () {
      cur().dur = Number(this.value);
      $("durVal").textContent = (cur().dur / 1000).toFixed(1) + " ث";
      save();
    });
    $("btnDelScene").onclick = delScene;
    $("btnLeft").onclick = function () { moveScene(-1); };
    $("btnRight").onclick = function () { moveScene(1); };
    $("btnPlay").onclick = function () { S.playing ? stop() : play(); };
    $("btnExport").onclick = exportJson;
    $("btnShare").onclick = share;
    $("btnImport").onclick = function () { $("file").click(); };
    $("file").onchange = function () { if (this.files[0]) importJson(this.files[0]); };
    $("btnSave").onclick = function () { save(true); };
    document.querySelectorAll(".tab").forEach(function (t) {
      t.onclick = function () {
        document.querySelectorAll(".tab").forEach(function (x) { x.classList.toggle("on", x === t); });
        document.querySelectorAll(".pane").forEach(function (p) { p.classList.toggle("on", p.id === "pane-" + t.dataset.tab); });
      };
    });
    window.addEventListener("resize", function () { measure(); cameraAt(performance.now()); });
    var t = document.querySelector(".topbar");
    if (t) document.documentElement.style.setProperty("--hh", t.offsetHeight + "px");
  }

  function fromHashProject() {
    var m = /#p=(.+)$/.exec(location.hash || "");
    if (!m) return null;
    try { var p = JSON.parse(unb64(m[1])); return (p && p.scenes && p.scenes.length) ? p : null; } catch (e) { return null; }
  }
  function boot() {
    var fromHash = fromHashProject();
    var stored = fromHash ? true : !!load();
    S.p = fromHash || load() || seed();
    if (!S.p.scenes[S.i]) S.i = 0;
    if (!stored) save(true);
    wire(); measure(); renderAll(); startCam();
    if (fromHash) { document.body.classList.add("viewer"); measure(); play(); }
  }
  document.addEventListener("DOMContentLoaded", boot);
  window.addEventListener("hashchange", function () {
    var p = fromHashProject(); if (!p) return;
    S.p = p; S.i = 0; document.body.classList.add("viewer"); renderAll(); play();
  });
})();
