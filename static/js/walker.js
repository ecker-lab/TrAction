// Header animation: a real recorded person (motion capture), shown only as tracked points with
// fading trajectories. The person stands, walks across the header once, stops, and the trails fade;
// the standing figure then stays in place and the animation stops.
// Motion data: static/js/walker-data.js (CMU Graphics Lab Motion Capture Database).
(function () {
  "use strict";

  var canvas = document.getElementById("walker");
  var D = window.TRACTION_WALK;
  if (!canvas || !canvas.getContext || !D) return;
  var ctx = canvas.getContext("2d");
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------------- Settings ----------------
  var TRAIL_SECONDS = 3.0;   // how long a trail stays visible
  var STAND_BEFORE = 1.0;    // extra seconds standing before the clip starts moving
  var STAND_AFTER = 3.4;     // seconds standing after the stop, while the trails fade
  var FADE = 0.7;            // fade-in of the figure (s)
  var NEAR = [15, 41, 92];   // navy (side facing the viewer)
  var FAR = [120, 165, 225]; // light blue (side facing away)

  var N = D.points, FR = D.frames, FPS = D.fps, raw = D.data;
  var CLIP = FR / FPS, TOTAL = STAND_BEFORE + CLIP + STAND_AFTER;

  var W = 0, H = 0, dpr = 1, scale = 1, groundY = 0, originX = 0;
  function resize() {
    var rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = rect.width; H = rect.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    // fit the figure height to the canvas and the whole walk to the width
    scale = Math.min(H * 0.86, (W - 24) / (D.travel + 0.45));
    groundY = H - 4;
    originX = (W - D.travel * scale) / 2 - 0.05 * scale;
  }

  // ---------------- Playback ----------------
  var trails = [], t = 0, frameShown = -1;
  for (var i = 0; i < N; i++) trails.push([]);

  function frameAt(time) {
    var f = Math.floor((time - STAND_BEFORE) * FPS);
    return f < 0 ? 0 : f >= FR ? FR - 1 : f;
  }

  function pushFrame(f, time) {
    var base = f * N * 3;
    for (var k = 0; k < N; k++) {
      var o = base + k * 3;
      trails[k].push({ x: originX + raw[o] / 1000 * scale, y: groundY - raw[o + 1] / 1000 * scale, d: raw[o + 2] / 9, t: time });
    }
  }

  function restart() {
    t = 0; frameShown = -1;
    trails.forEach(function (tr) { tr.length = 0; });
  }

  var finished = false;

  function step(dt) {
    t += dt;
    if (t >= TOTAL) { t = TOTAL; finished = true; }
    var f = frameAt(t);
    // add every recorded frame we passed (keeps trails smooth at any frame rate)
    if (frameShown < 0) { pushFrame(f, t); frameShown = f; }
    while (frameShown < f) { frameShown++; pushFrame(frameShown, STAND_BEFORE + frameShown / FPS); }
    for (var k = 0; k < N; k++) {
      var tr = trails[k], cut = 0;
      while (cut < tr.length - 1 && t - tr[cut].t > TRAIL_SECONDS) cut++;
      if (cut) tr.splice(0, cut);
    }
  }

  function envelope() {
    var a = Math.min(1, t / FADE);
    return a * a * (3 - 2 * a);
  }

  function color(d, alpha) {
    return "rgba(" + Math.round(FAR[0] + (NEAR[0] - FAR[0]) * d) + "," + Math.round(FAR[1] + (NEAR[1] - FAR[1]) * d) + "," +
      Math.round(FAR[2] + (NEAR[2] - FAR[2]) * d) + "," + alpha.toFixed(3) + ")";
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = "butt"; ctx.lineJoin = "round";
    var env = envelope();
    for (var k = 0; k < N; k++) {
      var tr = trails[k];
      for (var j = 1; j < tr.length; j++) {
        var a = tr[j - 1], b = tr[j];
        if (a.x === b.x && a.y === b.y) continue;
        var age = (t - b.t) / TRAIL_SECONDS;
        var alpha = env * (0.25 + 0.4 * b.d) * Math.pow(Math.max(0, 1 - age), 1.5);
        if (alpha < 0.01) continue;
        ctx.strokeStyle = color(b.d, alpha);
        ctx.lineWidth = 1 + 0.7 * b.d;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      var last = tr[tr.length - 1];
      if (last) {
        ctx.fillStyle = color(last.d, env * (0.55 + 0.45 * last.d));
        ctx.beginPath(); ctx.arc(last.x, last.y, 1.6 + 0.9 * last.d, 0, 2 * Math.PI); ctx.fill();
      }
    }
  }

  // ---------------- Run loop ----------------
  var running = false, rafId = 0, prevTs = 0, onScreen = true;
  function frame(ts) {
    if (!running) return;
    var dt = prevTs ? Math.min(0.05, (ts - prevTs) / 1000) : 1 / 60;
    prevTs = ts; step(dt); draw();
    if (finished) { stop(); return; }   // play once, then leave the standing figure
    rafId = requestAnimationFrame(frame);
  }
  function start() { if (running || reduceMotion || finished) return; running = true; prevTs = 0; rafId = requestAnimationFrame(frame); }
  function stop() { running = false; cancelAnimationFrame(rafId); }
  function sync() { if (onScreen && !document.hidden) start(); else stop(); }

  resize(); restart();
  if (reduceMotion) {
    // one still frame mid-walk, with its trails
    var stillAt = STAND_BEFORE + CLIP * 0.55;
    while (t < stillAt) step(1 / 60);
  }
  draw();

  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      var w = W; resize();
      if (Math.abs(W - w) > 1) {
        var wasDone = finished, keep = t;
        restart(); finished = false;
        if (wasDone || reduceMotion) { while (t < keep) step(1 / 60); }  // redraw the same moment at the new size
      }
      draw();
    }, 150);
  });
  document.addEventListener("visibilitychange", sync);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) { onScreen = entries[0].isIntersecting; sync(); }).observe(canvas);
  }
  sync();
})();
