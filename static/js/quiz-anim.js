// Animated point trajectories for the "Which action is shown?" quiz.
// Each panel plays its clip's tracked points at the original frame rate, with short fading trails
// colored by motion direction (same color wheel as the paper's Figure 1), then loops.
// Data: static/js/quiz-data.js. With reduced motion, each panel shows the full trajectories as a still image.
// Nothing moves until the visitor presses play on a panel; clicking a panel again pauses all three.
(function () {
  "use strict";

  var DATA = window.TRACTION_QUIZ;
  if (!DATA) return;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var TRAIL = 8;         // trail length in video frames (~0.7 s at 12 fps)
  var HOLD = 0.9;        // pause at the end of each clip before looping (s)
  var MIN_SPEED = 0.8;   // px/frame below which motion is treated as tracking jitter (no trail)
  var FULL_SPEED = 4.3;  // px/frame at which trails reach full opacity

  function decode(b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  // Direction -> hue: right = blue, up = magenta, left = yellow-orange, down = green.
  function hue(dx, dy) { var a = Math.atan2(-dy, dx) * 180 / Math.PI; return (230 + a + 360) % 360; }

  function Clip(media, d) {
    var self = this;
    this.d = d; this.T = d.frames; this.P = d.points;
    var raw = new Uint16Array(decode(d.xy).buffer), dep = decode(d.depth);
    // positions as floats, NaN where the point is not visible
    this.x = new Float32Array(this.T * this.P); this.y = new Float32Array(this.T * this.P);
    for (var i = 0; i < this.T * this.P; i++) {
      var qx = raw[2 * i], qy = raw[2 * i + 1];
      if (qx === 65535) { this.x[i] = NaN; this.y[i] = NaN; }
      else { this.x[i] = qx / d.scale - d.off; this.y[i] = qy / d.scale - d.off; }
    }
    this.dep = dep;

    this.canvas = document.createElement("canvas");
    this.canvas.setAttribute("role", "img");
    var img = media.querySelector("img");
    this.canvas.setAttribute("aria-label", img ? img.alt : "Point trajectories");
    media.insertBefore(this.canvas, media.firstChild);
    media.classList.add("is-live");
    // play / pause cover (a button, so it also works from the keyboard)
    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "quiz-play";
    this.button.innerHTML = '<span class="quiz-play-icon" aria-hidden="true"></span>';
    media.appendChild(this.button);
    this.ctx = this.canvas.getContext("2d");
    this.media = media; this.key = media.getAttribute("data-clip");
    this.t = 0;
    this.resize();
    window.addEventListener("resize", function () { self.resize(); self.draw(); });
  }

  Clip.prototype.resize = function () {
    var r = this.canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = r.width; this.H = r.height; this.dpr = dpr;
    this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.height * dpr);
    this.sx = r.width / this.d.w; this.sy = r.height / this.d.h;
  };

  Clip.prototype.at = function (f, p) { var i = f * this.P + p; return [this.x[i], this.y[i]]; };

  Clip.prototype.seg = function (ctx, x0, y0, x1, y1, alpha) {
    var dx = x1 - x0, dy = y1 - y0, sp = Math.sqrt(dx * dx + dy * dy);
    var a = alpha * Math.min(1, Math.max(0, (sp - MIN_SPEED) / (FULL_SPEED - MIN_SPEED)));
    if (a < 0.02) return;
    ctx.strokeStyle = "hsla(" + hue(dx, dy).toFixed(0) + ",82%,50%," + a.toFixed(3) + ")";
    ctx.beginPath(); ctx.moveTo(x0 * this.sx, y0 * this.sy); ctx.lineTo(x1 * this.sx, y1 * this.sy); ctx.stroke();
  };

  // Draw the clip at fractional frame tf. full = draw whole trajectories without fading (still image).
  Clip.prototype.draw = function (full) {
    var ctx = this.ctx, T = this.T, P = this.P;
    var tf = Math.min(this.t * this.d.fps, T - 1);
    var i0 = Math.floor(tf), fr = tf - i0;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.W, this.H);
    ctx.lineCap = "round"; ctx.lineWidth = 1.5;
    var startF = full ? 1 : Math.max(1, i0 - TRAIL + 1);
    for (var p = 0; p < P; p++) {
      for (var f = startF; f <= i0; f++) {
        var A = this.at(f - 1, p), B = this.at(f, p);
        if (A[0] !== A[0] || B[0] !== B[0]) continue; // NaN: not visible
        var age = full ? 0 : (tf - f) / TRAIL;
        this.seg(ctx, A[0], A[1], B[0], B[1], full ? 0.75 : Math.pow(Math.max(0, 1 - age), 1.3));
      }
      // partial segment towards the next frame, and the current point
      var C = this.at(i0, p), cx = C[0], cy = C[1];
      if (cx !== cx) continue;
      if (!full && i0 + 1 < T && fr > 0) {
        var N = this.at(i0 + 1, p);
        if (N[0] === N[0]) {
          var nx = cx + (N[0] - cx) * fr, ny = cy + (N[1] - cy) * fr;
          this.seg(ctx, cx, cy, nx, ny, 1);
          cx = nx; cy = ny;
        }
      }
      var dq = this.dep[i0 * P + p], dn = dq === 255 ? 0.4 : dq / 254;
      ctx.fillStyle = "rgba(35,45,70," + (0.3 + 0.35 * dn).toFixed(2) + ")";
      ctx.beginPath(); ctx.arc(cx * this.sx, cy * this.sy, 0.9 + 1.1 * dn, 0, 2 * Math.PI); ctx.fill();
    }
  };

  Clip.prototype.step = function (dt) {
    this.t += dt;
    if (this.t > this.T / this.d.fps + HOLD) this.t = 0;
  };

  // ---------------- Set up all panels ----------------
  var clips = [], running = false;
  document.querySelectorAll(".quiz-media[data-clip]").forEach(function (media) {
    var d = DATA[media.getAttribute("data-clip")];
    if (d) clips.push(new Clip(media, d));
  });
  if (!clips.length) return;

  // ---------------- Play / pause ----------------
  var panels = document.querySelector(".quiz-panels");
  var wanted = false, started = false, raf = 0, prev = 0, onScreen = true;

  function frame(ts) {
    if (!running) return;
    var dt = prev ? Math.min(0.05, (ts - prev) / 1000) : 0;
    prev = ts;
    clips.forEach(function (c) { c.step(dt); c.draw(false); });
    raf = requestAnimationFrame(frame);
  }
  function start() {
    if (running) return;
    running = true; prev = 0; raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false; cancelAnimationFrame(raf);
  }
  function sync() { if (wanted && onScreen && !document.hidden) start(); else stop(); }

  function setLabels() {
    clips.forEach(function (c) {
      c.button.setAttribute("aria-label", wanted ? "Pause the trajectory animations" : "Play the trajectory animations");
    });
    panels.classList.toggle("is-playing", wanted);
  }

  clips.forEach(function (c) {
    c.button.addEventListener("click", function () {
      wanted = !wanted;
      if (wanted && !started) {
        // first start: begin all clips from their first frame
        started = true;
        clips.forEach(function (k) { k.t = 0; });
      }
      if (!wanted) clips.forEach(function (k) { k.draw(false); });
      setLabels();
      sync();
    });
  });

  // Before the first start, show each clip's full trajectories as a still image under the cover.
  clips.forEach(function (c) { c.t = (c.T - 1) / c.d.fps; c.draw(true); c.t = 0; });
  setLabels();

  document.addEventListener("visibilitychange", sync);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (e) { onScreen = e[0].isIntersecting; sync(); }).observe(panels);
  }
  window.addEventListener("resize", function () {
    if (!started) clips.forEach(function (c) { var t = c.t; c.t = (c.T - 1) / c.d.fps; c.draw(true); c.t = t; });
  });
})();
