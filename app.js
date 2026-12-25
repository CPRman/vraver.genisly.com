(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const body = document.body;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);

  const PALETTES = {
    neon:  ["#00f0ff", "#ff2bd6", "#8b5cff", "#c6ff3d"],
    chill: ["#4dc9ff", "#7b8cff", "#9d7bff", "#b8f1ff"],
    hyper: ["#c6ff3d", "#ff2bd6", "#ff8a1f", "#00f0ff"],
  };
  const state = { mode: "sweep", palette: "neon", intensity: 0.7, beat: 0, bass: 0, mid: 0, treble: 0, audioLive: false };

  const sky = $("#sky"), lights = $("#lights");
  const sctx = sky.getContext("2d"), lctx = lights.getContext("2d");
  let W = 0, H = 0, DPR = 1;
  let stars = [], shooters = [], nextShoot = 2;
  const pointer = { x: -999, y: -999, active: false };
  let trail = [];

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    for (const c of [sky, lights]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    lctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    makeStars();
  }
  function makeStars() {
    const count = Math.round(Math.min(520, (W * H) / 2600));
    stars = [];
    for (let i = 0; i < count; i++) {
      const layer = Math.random();
      stars.push({
        x: Math.random() * W, y: Math.random() * H,
        z: layer < 0.6 ? 0.25 : layer < 0.9 ? 0.55 : 1,
        r: layer < 0.6 ? rand(0.3, 0.8) : layer < 0.9 ? rand(0.7, 1.3) : rand(1.2, 2.0),
        tw: rand(0.4, 2.2), ph: Math.random() * TAU,
        hue: Math.random() < 0.12 ? (Math.random() < 0.5 ? "#bfefff" : "#ffd6f6") : "#ffffff",
      });
    }
  }
  window.addEventListener("resize", resize);
  resize();

  /* ---------- Audio ---------- */
  const audio = $("#track");
  const player = $("#player");
  const playBtn = $("#playBtn"), muteBtn = $("#muteBtn"), enterBtn = $("#enterBtn");
  const cue = $("#cue"), pStatus = $("#pStatus");
  let actx = null, analyser = null, freq = null;
  let userPaused = false, started = false;

  function setupAnalyser() {
    if (actx || !(window.AudioContext || window.webkitAudioContext)) return;
    try {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      const src = actx.createMediaElementSource(audio);
      analyser = actx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.78;
      src.connect(analyser);
      analyser.connect(actx.destination);
      freq = new Uint8Array(analyser.frequencyBinCount);
    } catch (e) { analyser = null; }
  }

  function setUI() {
    const playing = !audio.paused && !audio.ended;
    player.dataset.state = playing ? "playing" : "paused";
    playBtn.setAttribute("aria-pressed", String(playing));
    playBtn.setAttribute("aria-label", playing ? "Pause music" : "Play music");
    body.classList.toggle("playing", playing);
    muteBtn.setAttribute("aria-pressed", String(audio.muted));
    muteBtn.setAttribute("aria-label", audio.muted ? "Unmute music" : "Mute music");
    if (playing) {
      cue.hidden = true;
      pStatus.textContent = audio.muted ? "Playing · muted" : "Now playing";
    } else {
      pStatus.textContent = started ? "Paused" : "Background track";
    }
  }

  async function play(fromGesture) {
    if (fromGesture) setupAnalyser();
    if (actx && actx.state === "suspended") { try { await actx.resume(); } catch (e) {} }
    try {
      await audio.play();
      started = true;
      cue.hidden = true;
    } catch (e) {
      if (!started) cue.hidden = false;
    }
    setUI();
  }

  play(false).then(() => { if (audio.paused) cue.hidden = false; });
  setTimeout(() => { if (audio.paused && !started) cue.hidden = false; }, 1200);

  function removeGesture() {
    window.removeEventListener("pointerdown", firstGesture);
    window.removeEventListener("keydown", firstGesture);
    window.removeEventListener("touchend", firstGesture);
  }
  function firstGesture(e) {
    if (e && e.target && e.target.closest && e.target.closest("#playBtn,#muteBtn,.seg,input,a")) return;
    if (!started && !userPaused && audio.paused) play(true);
    else if (actx && actx.state === "suspended") actx.resume();
    setTimeout(() => { if (started || !audio.paused) removeGesture(); }, 300);
  }
  window.addEventListener("pointerdown", firstGesture);
  window.addEventListener("keydown", firstGesture);
  window.addEventListener("touchend", firstGesture);

  playBtn.addEventListener("click", () => {
    if (audio.paused) { userPaused = false; play(true); }
    else { userPaused = true; audio.pause(); setUI(); }
  });
  enterBtn.addEventListener("click", () => { userPaused = false; if (audio.muted) audio.muted = false; play(true); });
  muteBtn.addEventListener("click", () => {
    audio.muted = !audio.muted;
    if (!audio.muted && audio.paused && !userPaused) play(true);
    setUI();
  });
  audio.addEventListener("play", setUI);
  audio.addEventListener("pause", setUI);
  audio.addEventListener("volumechange", setUI);

  let bassAvg = 0, beatCooldown = 0;
  function readAudio(dt, t) {
    const live = analyser && !audio.paused && actx && actx.state === "running";
    state.audioLive = !!live;
    if (live) {
      analyser.getByteFrequencyData(freq);
      const n = freq.length;
      const band = (a, b) => { let s = 0, c = 0; for (let i = Math.floor(a * n); i < Math.floor(b * n); i++) { s += freq[i]; c++; } return c ? s / c / 255 : 0; };
      const bass = band(0.0, 0.06), mid = band(0.06, 0.3), treble = band(0.3, 0.8);
      state.bass += (bass - state.bass) * 0.5;
      state.mid += (mid - state.mid) * 0.35;
      state.treble += (treble - state.treble) * 0.35;
      bassAvg = bassAvg * 0.92 + bass * 0.08;
      beatCooldown -= dt;
      if (bass > bassAvg * 1.22 && bass > 0.35 && beatCooldown <= 0) { state.beat = 1; beatCooldown = 0.16; }
      state.beat *= Math.pow(0.04, dt);
    } else {
      const ph = (t * 2.0) % 1;
      const pulse = Math.pow(1 - ph, 3);
      state.beat += (pulse - state.beat) * 0.25;
      state.bass += ((0.25 + pulse * 0.35) - state.bass) * 0.1;
      state.mid += ((0.25 + 0.15 * Math.sin(t * 1.3)) - state.mid) * 0.1;
      state.treble += ((0.2 + 0.1 * Math.sin(t * 2.7)) - state.treble) * 0.1;
    }
    body.style.setProperty("--beat", state.beat.toFixed(3));
  }

  /* ---------- EQ bars ---------- */
  const eq = $("#eq"), meter = $("#meter");
  const EQN = window.innerWidth < 480 ? 24 : 36;
  for (let i = 0; i < EQN; i++) eq.appendChild(document.createElement("i"));
  const eqBars = [...eq.children], meterBars = [...meter.children];

  function drawEq(t) {
    const live = state.audioLive && freq;
    eqBars.forEach((b, i) => {
      let v;
      if (live) { const idx = Math.floor(Math.pow(i / EQN, 1.6) * freq.length * 0.6) + 1; v = freq[idx] / 255; }
      else v = 0.15 + 0.25 * (0.5 + 0.5 * Math.sin(t * 3 + i * 0.55)) * (0.6 + state.beat);
      b.style.height = Math.max(8, v * 100) + "%";
    });
    meterBars.forEach((b, i) => {
      let v;
      if (live) { const idx = 2 + i * 14; v = freq[idx] / 255; }
      else v = 0.2 + 0.3 * (0.5 + 0.5 * Math.sin(t * 4 + i));
      b.style.height = Math.max(15, v * 100) + "%";
    });
  }

  /* ---------- Pointer trails ---------- */
  function addTrail(x, y) {
    trail.push({ x, y, life: 1 });
    if (trail.length > 40) trail.shift();
  }
  window.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true;
    if (!reduceMotion) addTrail(e.clientX, e.clientY);
  }, { passive: true });
  document.addEventListener("pointerleave", () => { pointer.active = false; });

  /* ---------- Drawing ---------- */
  function drawSky(t, dt) {
    sctx.clearRect(0, 0, W, H);
    const g = sctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#05030f"); g.addColorStop(0.55, "#07051a"); g.addColorStop(1, "#03020a");
    sctx.fillStyle = g; sctx.fillRect(0, 0, W, H);

    const neb = [
      [0.18, 0.22, 0.55, "139,92,255", 0.22],
      [0.82, 0.35, 0.5, "255,43,214", 0.13 + state.beat * 0.06],
      [0.5, 0.95, 0.7, "0,240,255", 0.10 + state.bass * 0.08],
    ];
    for (const [nx, ny, nr, col, a] of neb) {
      const cx = nx * W + Math.sin(t * 0.05 + nx * 9) * 20, cy = ny * H;
      const r = nr * Math.max(W, H);
      const rg = sctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      rg.addColorStop(0, "rgba(" + col + "," + a + ")"); rg.addColorStop(1, "rgba(" + col + ",0)");
      sctx.fillStyle = rg; sctx.fillRect(0, 0, W, H);
    }

    const drift = reduceMotion ? 0 : 1;
    const px = pointer.active ? (pointer.x / W - 0.5) : 0;
    const py = pointer.active ? (pointer.y / H - 0.5) : 0;
    for (const s of stars) {
      s.y += s.z * 4 * dt * drift;
      if (s.y > H + 2) { s.y = -2; s.x = Math.random() * W; }
      const tw = reduceMotion ? 0.8 : 0.55 + 0.45 * Math.sin(t * s.tw + s.ph);
      const a = Math.min(1, (0.35 + s.z * 0.6) * tw + state.treble * 0.25 * s.z);
      sctx.globalAlpha = a;
      sctx.fillStyle = s.hue;
      const x = s.x - px * 18 * s.z, y = s.y - py * 18 * s.z;
      sctx.beginPath(); sctx.arc(x, y, s.r, 0, TAU); sctx.fill();
      if (s.z === 1) {
        sctx.globalAlpha = a * 0.25;
        sctx.beginPath(); sctx.arc(x, y, s.r * 3, 0, TAU); sctx.fill();
      }
    }
    sctx.globalAlpha = 1;

    if (!reduceMotion) {
      nextShoot -= dt;
      if (nextShoot <= 0) {
        shooters.push({ x: rand(W * 0.1, W * 0.9), y: rand(0, H * 0.35), vx: rand(420, 700) * (Math.random() < 0.5 ? -1 : 1), vy: rand(180, 320), life: 1 });
        nextShoot = rand(3.5, 9);
      }
      for (let i = shooters.length - 1; i >= 0; i--) {
        const sh = shooters[i];
        sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.life -= dt * 0.9;
        if (sh.life <= 0) { shooters.splice(i, 1); continue; }
        const tx = sh.x - sh.vx * 0.12, ty = sh.y - sh.vy * 0.12;
        const lg = sctx.createLinearGradient(sh.x, sh.y, tx, ty);
        lg.addColorStop(0, "rgba(255,255,255," + (0.9 * sh.life) + ")"); lg.addColorStop(1, "rgba(255,255,255,0)");
        sctx.strokeStyle = lg; sctx.lineWidth = 1.6;
        sctx.beginPath(); sctx.moveTo(sh.x, sh.y); sctx.lineTo(tx, ty); sctx.stroke();
      }
    }
  }

  function beam(x1, y1, x2, y2, color, alpha, width) {
    const g = lctx.createLinearGradient(x1, y1, x2, y2);
    g.addColorStop(0, color); g.addColorStop(1, "rgba(0,0,0,0)");
    lctx.strokeStyle = g; lctx.globalAlpha = alpha; lctx.lineWidth = width;
    lctx.beginPath(); lctx.moveTo(x1, y1); lctx.lineTo(x2, y2); lctx.stroke();
    lctx.lineWidth = width * 3.2; lctx.globalAlpha = alpha * 0.18; lctx.stroke();
  }

  function drawLights(t, dt) {
    lctx.clearRect(0, 0, W, H);
    lctx.globalCompositeOperation = "lighter";
    const pal = PALETTES[state.palette];
    const inten = state.intensity;
    const energy = 0.55 + state.bass * 0.6 + state.beat * 0.5;
    const len = Math.hypot(W, H) * 1.2;
    const origins = [[W * 0.08, H + 10], [W * 0.92, H + 10], [W * 0.5, H + 30]];
    const tm = reduceMotion ? 0.2 : 1;

    if (state.mode !== "off" && inten > 0) {
      if (state.mode === "sweep") {
        origins.forEach((o, oi) => {
          for (let k = 0; k < 3; k++) {
            const speed = 0.35 + oi * 0.12 + k * 0.05;
            const base = -Math.PI / 2 + (oi === 0 ? 0.35 : oi === 1 ? -0.35 : 0);
            const ang = base + Math.sin(t * speed * tm + k * 1.3 + oi) * (0.55 + state.mid * 0.3);
            beam(o[0], o[1], o[0] + Math.cos(ang) * len, o[1] + Math.sin(ang) * len, pal[(k + oi) % pal.length], inten * 0.42 * energy, 1.6 + state.beat * 2);
          }
        });
      } else if (state.mode === "fan") {
        origins.forEach((o, oi) => {
          const n = 7;
          for (let k = 0; k < n; k++) {
            const spread = 0.9 + state.bass * 0.4;
            const rot = Math.sin(t * 0.5 * tm + oi * 2) * 0.25;
            const ang = -Math.PI / 2 + (k / (n - 1) - 0.5) * spread * 2 + rot + (oi === 0 ? 0.3 : oi === 1 ? -0.3 : 0);
            beam(o[0], o[1], o[0] + Math.cos(ang) * len, o[1] + Math.sin(ang) * len, pal[(k + oi) % pal.length], inten * 0.32 * energy, 1.4 + state.beat * 1.6);
          }
        });
      } else if (state.mode === "strobe") {
        origins.forEach((o, oi) => {
          for (let k = 0; k < 4; k++) {
            const ang = -Math.PI / 2 + (oi === 0 ? 0.45 : oi === 1 ? -0.45 : 0) + (k - 1.5) * 0.22 + Math.sin(t * 0.7 * tm + k) * 0.2;
            beam(o[0], o[1], o[0] + Math.cos(ang) * len, o[1] + Math.sin(ang) * len, pal[(k + oi) % pal.length], inten * 0.3 * energy, 1.5);
          }
        });
        if (!reduceMotion && state.beat > 0.55) {
          lctx.globalAlpha = inten * (state.beat - 0.55) * 0.28;
          lctx.fillStyle = pal[Math.floor(t * 4) % pal.length];
          lctx.fillRect(0, 0, W, H);
        }
      }
      const sg = lctx.createRadialGradient(W / 2, H, 0, W / 2, H, Math.max(W, H) * 0.55);
      sg.addColorStop(0, pal[1]); sg.addColorStop(1, "rgba(0,0,0,0)");
      lctx.globalAlpha = inten * (0.12 + state.beat * 0.18); lctx.fillStyle = sg; lctx.fillRect(0, 0, W, H);
    }

    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].life -= dt * 1.4;
      if (trail[i].life <= 0) trail.splice(i, 1);
    }
    if (trail.length > 1) {
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i];
        lctx.strokeStyle = pal[i % pal.length];
        lctx.globalAlpha = b.life * 0.7;
        lctx.lineWidth = 1 + b.life * 7;
        lctx.lineCap = "round";
        lctx.beginPath(); lctx.moveTo(a.x, a.y); lctx.lineTo(b.x, b.y); lctx.stroke();
      }
    }
    lctx.globalAlpha = 1;
    lctx.globalCompositeOperation = "source-over";
  }

  /* ---------- Controls ---------- */
  document.querySelectorAll(".seg button[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.mode = btn.dataset.mode; body.dataset.mode = state.mode;
      document.querySelectorAll(".seg button[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    });
  });
  document.querySelectorAll(".seg button[data-palette]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.palette = btn.dataset.palette; body.dataset.palette = state.palette;
      document.querySelectorAll(".seg button[data-palette]").forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
    });
  });
  const intensity = $("#intensity"), intensityOut = $("#intensityOut");
  intensity.addEventListener("input", () => {
    state.intensity = Number(intensity.value) / 100;
    intensityOut.textContent = intensity.value + "%";
  });

  /* ---------- Dancer video ---------- */
  const vid = $("#dancerVideo");
  if (vid) {
    vid.muted = true;
    if (reduceMotion) { vid.removeAttribute("autoplay"); vid.pause(); }
    else { const p = vid.play(); if (p && p.catch) p.catch(() => {}); }
  }

  /* ---------- Loop ---------- */
  let last = performance.now(), t = 0, eqTick = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    readAudio(dt, t);
    drawSky(t, dt);
    drawLights(t, dt);
    eqTick += dt;
    if (eqTick > 0.04) { drawEq(t); eqTick = 0; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
