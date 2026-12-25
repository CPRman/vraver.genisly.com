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
  const state = { mode: "sweep", lastMode: "sweep", palette: "neon", intensity: 0.7, beat: 0, bass: 0, mid: 0, treble: 0, audioLive: false, drop: 0, rave: false };

  const sky = $("#sky"), lights = $("#lights");
  const sctx = sky.getContext("2d"), lctx = lights.getContext("2d");
  let W = 0, H = 0, DPR = 1;
  let stars = [], shooters = [], nextShoot = 2;
  const pointer = { x: -999, y: -999, active: false };
  let trail = [];
  let sparks = [];
  let waves = [];
  let bursts = [];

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

  /* ---------- Playlist ---------- */
  const PLAYLIST = [
    { src: "audio/get-down-on-the-floor-now.mp3", title: "CiViLX — Get Down On The Floor Now" },
    { src: "audio/carbon.mp3", title: "CiViLX — Carbon" },
    { src: "audio/drama.mp3", title: "CiViLX — Drama" },
    { src: "audio/bass-in-yo-face.mp3", title: "CiViLX — Bass In Yo Face" },
    { src: "audio/winged-things.mp3", title: "CiViLX — Winged Things" },
  ];
  let trackIndex = 0;

  const audio = $("#track");
  const player = $("#player");
  const playBtn = $("#playBtn"), muteBtn = $("#muteBtn"), enterBtn = $("#enterBtn");
  const prevBtn = $("#prevBtn"), nextBtn = $("#nextBtn");
  const cue = $("#cue"), pStatus = $("#pStatus"), pTitle = $("#pTitle");
  let actx = null, analyser = null, freq = null;
  let userPaused = false, started = false;

  let mediaConnected = false;
  // Creates the shared AudioContext without touching the music element, so FX pads can unlock audio too.
  function ensureCtx() {
    if (actx || !(window.AudioContext || window.webkitAudioContext)) return actx;
    try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; }
    return actx;
  }
  function setupAnalyser() {
    if (!(window.AudioContext || window.webkitAudioContext)) return;
    ensureCtx();
    if (!actx || mediaConnected) return;
    try {
      const src = actx.createMediaElementSource(audio);
      analyser = actx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.78;
      src.connect(analyser);
      analyser.connect(actx.destination);
      freq = new Uint8Array(analyser.frequencyBinCount);
      mediaConnected = true;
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
    const n = (trackIndex + 1) + "/" + PLAYLIST.length;
    if (playing) {
      cue.hidden = true;
      pStatus.textContent = (audio.muted ? "Playing · muted" : "Now playing") + " · " + n;
    } else {
      pStatus.textContent = (started ? "Paused" : "Background track") + " · " + n;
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

  function loadTrack(i, autoplay) {
    trackIndex = (i + PLAYLIST.length) % PLAYLIST.length;
    const tr = PLAYLIST[trackIndex];
    audio.src = tr.src;
    audio.load();
    pTitle.textContent = tr.title;
    // Preload the next track quietly for smooth auto-advance.
    const nxt = PLAYLIST[(trackIndex + 1) % PLAYLIST.length];
    if (!loadTrack.cache) loadTrack.cache = {};
    if (!loadTrack.cache[nxt.src]) { const a = new Audio(); a.preload = "auto"; a.src = nxt.src; loadTrack.cache[nxt.src] = a; }
    if (autoplay) play(true); else setUI();
    renderCrate();
  }

  play(false).then(() => { if (audio.paused) cue.hidden = false; });
  setTimeout(() => { if (audio.paused && !started) cue.hidden = false; }, 1200);
  setUI();

  const CONTROL_SEL = "button,input,a,select,textarea,label,.seg,.player";
  function removeGesture() {
    window.removeEventListener("pointerdown", firstGesture);
    window.removeEventListener("keydown", firstGesture);
    window.removeEventListener("touchend", firstGesture);
  }
  function firstGesture(e) {
    if (e && e.type === "keydown" && (e.key === "Tab" || e.key === "Shift")) return;
    if (e && e.target && e.target.closest && e.target.closest(CONTROL_SEL)) return;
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
  nextBtn.addEventListener("click", () => { userPaused = false; loadTrack(trackIndex + 1, true); });
  prevBtn.addEventListener("click", () => {
    userPaused = false;
    if (audio.currentTime > 4) { audio.currentTime = 0; play(true); }
    else loadTrack(trackIndex - 1, true);
  });
  audio.addEventListener("ended", () => { loadTrack(trackIndex + 1, true); });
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
    state.drop *= Math.pow(0.25, dt);
    body.style.setProperty("--beat", Math.min(1, state.beat + state.drop).toFixed(3));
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
      b.style.height = Math.max(8, Math.min(100, v * 100 + state.drop * 40)) + "%";
    });
    meterBars.forEach((b, i) => {
      let v;
      if (live) { const idx = 2 + i * 14; v = freq[idx] / 255; }
      else v = 0.2 + 0.3 * (0.5 + 0.5 * Math.sin(t * 4 + i));
      b.style.height = Math.max(15, v * 100) + "%";
    });
  }

  /* ---------- Glowstick / LED glove trails ---------- */
  const pointers = new Map();
  function spark(x, y, n, speed) {
    if (reduceMotion) return;
    const pal = PALETTES[state.palette];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = rand(speed * 0.3, speed);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, decay: rand(0.8, 1.8), r: rand(0.8, 2.2), c: pal[Math.floor(Math.random() * pal.length)] });
    }
    if (sparks.length > 400) sparks.splice(0, sparks.length - 400);
  }
  window.addEventListener("pointermove", (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true;
    const prev = pointers.get(e.pointerId);
    const pts = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    let lx = prev ? prev.x : e.clientX, ly = prev ? prev.y : e.clientY;
    for (const p of (pts.length ? pts : [e])) {
      const d = Math.hypot(p.clientX - lx, p.clientY - ly);
      trail.push({ x: p.clientX, y: p.clientY, life: 1, id: e.pointerId, brk: !prev && p === pts[0] });
      if (d > 6) spark(p.clientX, p.clientY, Math.min(3, Math.floor(d / 12) + 1), 60 + Math.min(160, d * 4));
      lx = p.clientX; ly = p.clientY;
    }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (trail.length > 260) trail.splice(0, trail.length - 260);
  }, { passive: true });
  window.addEventListener("pointerdown", (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    trail.push({ x: e.clientX, y: e.clientY, life: 1, id: e.pointerId, brk: true });
    spark(e.clientX, e.clientY, 8, 140);
  }, { passive: true });
  const endPointer = (e) => { pointers.delete(e.pointerId); };
  window.addEventListener("pointerup", endPointer, { passive: true });
  window.addEventListener("pointercancel", endPointer, { passive: true });
  document.addEventListener("pointerleave", () => { pointer.active = false; });

  /* ---------- DROP ---------- */
  function fireDrop(btn) {
    state.drop = 1;
    const pal = PALETTES[state.palette];
    const cx = W / 2, cy = H * 0.52;
    waves.push({ x: cx, y: cy, r: 10, life: 1 });
    waves.push({ x: cx, y: cy, r: 10, life: 0.7, delay: 0.12 });
    const n = reduceMotion ? 24 : 90;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand(-0.05, 0.05);
      const v = rand(260, 820);
      bursts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: pal[i % pal.length], len: rand(20, 70) });
    }
    spark(cx, cy, 40, 380);
    if (btn) { btn.classList.add("hit"); setTimeout(() => btn.classList.remove("hit"), 160); }
  }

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
    lctx.strokeStyle = g; lctx.globalAlpha = Math.min(1, alpha); lctx.lineWidth = width;
    lctx.beginPath(); lctx.moveTo(x1, y1); lctx.lineTo(x2, y2); lctx.stroke();
    lctx.lineWidth = width * 3.2; lctx.globalAlpha = Math.min(1, alpha * 0.18); lctx.stroke();
  }

  function drawLights(t, dt) {
    lctx.clearRect(0, 0, W, H);
    lctx.globalCompositeOperation = "lighter";
    const pal = PALETTES[state.palette];
    const inten = state.intensity;
    const surge = 1 + state.drop * 1.6;
    const energy = (0.55 + state.bass * 0.6 + state.beat * 0.5) * surge;
    const len = Math.hypot(W, H) * 1.2;
    const origins = [[W * 0.08, H + 10], [W * 0.92, H + 10], [W * 0.5, H + 30]];
    const tm = reduceMotion ? 0.2 : 1;
    const raveBoost = state.rave ? 1.15 : 1;

    if (state.mode !== "off" && inten > 0) {
      if (state.mode === "sweep") {
        origins.forEach((o, oi) => {
          for (let k = 0; k < 3; k++) {
            const speed = (0.35 + oi * 0.12 + k * 0.05) * (1 + state.drop * 2);
            const base = -Math.PI / 2 + (oi === 0 ? 0.35 : oi === 1 ? -0.35 : 0);
            const ang = base + Math.sin(t * speed * tm + k * 1.3 + oi) * (0.55 + state.mid * 0.3);
            beam(o[0], o[1], o[0] + Math.cos(ang) * len, o[1] + Math.sin(ang) * len, pal[(k + oi) % pal.length], inten * 0.42 * energy * raveBoost, 1.6 + state.beat * 2 + state.drop * 3);
          }
        });
      } else if (state.mode === "vortex") {
        // Rotating cones of light from the lower corners and center, spiralling outward.
        origins.forEach((o, oi) => {
          const n = 5;
          const dir = oi === 1 ? -1 : 1;
          const spin = t * (0.9 + state.mid * 0.8 + state.drop * 3) * tm * dir + oi * 1.7;
          for (let k = 0; k < n; k++) {
            const a = spin + (k / n) * TAU;
            const ang = -Math.PI / 2 + Math.sin(a) * 0.95;
            const wob = Math.cos(a) * 0.25;
            beam(o[0], o[1], o[0] + Math.cos(ang + wob * 0.3) * len, o[1] + Math.sin(ang) * len, pal[(k + oi) % pal.length], inten * (0.22 + 0.16 * (0.5 + 0.5 * Math.cos(a))) * energy * raveBoost, 1.5 + state.beat * 1.8 + state.drop * 2.5);
          }
        });
      } else if (state.mode === "strobe") {
        origins.forEach((o, oi) => {
          for (let k = 0; k < 4; k++) {
            const ang = -Math.PI / 2 + (oi === 0 ? 0.45 : oi === 1 ? -0.45 : 0) + (k - 1.5) * 0.22 + Math.sin(t * 0.7 * tm + k) * 0.2;
            beam(o[0], o[1], o[0] + Math.cos(ang) * len, o[1] + Math.sin(ang) * len, pal[(k + oi) % pal.length], inten * 0.3 * energy, 1.5);
          }
        });
        if (!reduceMotion && (state.beat > 0.55 || state.drop > 0.3)) {
          lctx.globalAlpha = Math.min(0.22, inten * (Math.max(0, state.beat - 0.55) * 0.28 + state.drop * 0.18));
          lctx.fillStyle = pal[Math.floor(t * 4) % pal.length];
          lctx.fillRect(0, 0, W, H);
        }
      } else if (state.mode === "prism") {
        // Beams split from a single point above center into a fanned spectrum that slowly rotates.
        const ox = W / 2, oy = -20;
        const n = W < 600 ? 9 : 13;
        const rot = Math.sin(t * 0.25 * tm) * 0.35;
        const spread = 1.5 + state.bass * 0.5 + state.drop * 0.6;
        for (let k = 0; k < n; k++) {
          const ang = Math.PI / 2 + (k / (n - 1) - 0.5) * spread + rot;
          beam(ox, oy, ox + Math.cos(ang) * len, oy + Math.sin(ang) * len, pal[k % pal.length], inten * 0.34 * energy * raveBoost, 1.4 + state.beat * 1.5 + state.drop * 3);
        }
        // Counter fan from the floor
        for (let k = 0; k < 5; k++) {
          const ang = -Math.PI / 2 + (k - 2) * 0.28 - rot;
          beam(W / 2, H + 20, W / 2 + Math.cos(ang) * len, H + 20 + Math.sin(ang) * len, pal[(k + 1) % pal.length], inten * 0.22 * energy, 1.2 + state.drop * 2);
        }
      }
      const sg = lctx.createRadialGradient(W / 2, H, 0, W / 2, H, Math.max(W, H) * 0.55);
      sg.addColorStop(0, pal[1]); sg.addColorStop(1, "rgba(0,0,0,0)");
      lctx.globalAlpha = Math.min(0.6, inten * (0.12 + state.beat * 0.18 + state.drop * 0.3)); lctx.fillStyle = sg; lctx.fillRect(0, 0, W, H);
    }

    // Drop shockwaves + starburst
    for (let i = waves.length - 1; i >= 0; i--) {
      const w = waves[i];
      if (w.delay > 0) { w.delay -= dt; continue; }
      w.r += dt * Math.max(W, H) * 1.1;
      w.life -= dt * 0.9;
      if (w.life <= 0) { waves.splice(i, 1); continue; }
      lctx.strokeStyle = pal[i % pal.length];
      lctx.globalAlpha = w.life * 0.8;
      lctx.lineWidth = 2 + w.life * 10;
      lctx.beginPath(); lctx.arc(w.x, w.y, w.r, 0, TAU); lctx.stroke();
      lctx.strokeStyle = "#ffffff"; lctx.globalAlpha = w.life * 0.35; lctx.lineWidth = 1.5;
      lctx.beginPath(); lctx.arc(w.x, w.y, w.r * 0.96, 0, TAU); lctx.stroke();
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.985; b.vy *= 0.985;
      b.life -= dt * 0.8;
      if (b.life <= 0) { bursts.splice(i, 1); continue; }
      const sp = Math.hypot(b.vx, b.vy) || 1;
      lctx.strokeStyle = b.c; lctx.globalAlpha = b.life;
      lctx.lineWidth = 2;
      lctx.beginPath(); lctx.moveTo(b.x, b.y); lctx.lineTo(b.x - (b.vx / sp) * b.len * b.life, b.y - (b.vy / sp) * b.len * b.life); lctx.stroke();
    }
    if (state.drop > 0.05 && !reduceMotion) {
      const fg = lctx.createRadialGradient(W / 2, H * 0.52, 0, W / 2, H * 0.52, Math.max(W, H) * 0.6);
      fg.addColorStop(0, "#ffffff"); fg.addColorStop(0.25, pal[0]); fg.addColorStop(1, "rgba(0,0,0,0)");
      lctx.globalAlpha = Math.min(0.28, state.drop * 0.28); lctx.fillStyle = fg; lctx.fillRect(0, 0, W, H);
    }

    // Glowstick trails: wide soft glow + bright core
    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].life -= dt * 0.75;
      if (trail[i].life <= 0) trail.splice(i, 1);
    }
    lctx.lineCap = "round"; lctx.lineJoin = "round";
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1], b = trail[i];
        if (b.brk || a.id !== b.id) continue;
        const life = b.life;
        lctx.strokeStyle = pass === 0 ? pal[i % pal.length] : "#ffffff";
        lctx.globalAlpha = pass === 0 ? life * 0.35 : life * life * 0.85;
        lctx.lineWidth = pass === 0 ? 6 + life * 22 : 1.5 + life * 5;
        lctx.beginPath(); lctx.moveTo(a.x, a.y); lctx.lineTo(b.x, b.y); lctx.stroke();
      }
    }

    // Star sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.96; s.vy *= 0.96;
      s.life -= dt * s.decay;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      lctx.fillStyle = s.c; lctx.globalAlpha = s.life;
      const r = s.r * (0.5 + s.life);
      lctx.beginPath(); lctx.arc(s.x, s.y, r, 0, TAU); lctx.fill();
      lctx.globalAlpha = s.life * 0.6;
      lctx.strokeStyle = s.c; lctx.lineWidth = 0.8;
      lctx.beginPath(); lctx.moveTo(s.x - r * 3, s.y); lctx.lineTo(s.x + r * 3, s.y); lctx.moveTo(s.x, s.y - r * 3); lctx.lineTo(s.x, s.y + r * 3); lctx.stroke();
    }

    lctx.globalAlpha = 1;
    lctx.globalCompositeOperation = "source-over";
  }

  /* ---------- Controls ---------- */
  const modeButtons = document.querySelectorAll(".seg button[data-mode]");
  const lasersOff = $("#lasersOff");
  function setMode(m) {
    if (m !== "off") state.lastMode = m;
    state.mode = m; body.dataset.mode = m;
    modeButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    lasersOff.setAttribute("aria-pressed", String(m === "off"));
    lasersOff.textContent = m === "off" ? "Lasers on" : "Lasers off";
  }
  modeButtons.forEach((btn) => btn.addEventListener("click", () => setMode(btn.dataset.mode)));
  lasersOff.addEventListener("click", () => setMode(state.mode === "off" ? state.lastMode : "off"));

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

  $("#dropBtn").addEventListener("click", (e) => fireDrop(e.currentTarget));
  $("#raveDropBtn").addEventListener("click", (e) => fireDrop(e.currentTarget));

  /* ---------- Rave Mode ---------- */
  const raveHud = $("#raveHud");
  const raveToggle = $("#raveToggle");
  const markScroll = () => document.body.classList.toggle("scrolled", window.scrollY > 40);
  window.addEventListener("scroll", markScroll, { passive: true });
  markScroll();
  let scrollBefore = 0;
  function setRave(on) {
    state.rave = on;
    if (on) scrollBefore = window.scrollY;
    body.classList.toggle("rave", on);
    raveHud.hidden = !on;
    raveToggle.setAttribute("aria-pressed", String(on));
    if (on) {
      window.scrollTo(0, 0);
      document.documentElement.style.overflow = "hidden";
      if (audio.paused && !userPaused) play(true);
      const vid = $("#dancerVideo");
      if (vid && vid.paused && !reduceMotion) { const p = vid.play(); if (p && p.catch) p.catch(() => {}); }
    } else {
      document.documentElement.style.overflow = "";
      window.scrollTo(0, scrollBefore);
    }
  }
  raveToggle.addEventListener("click", () => setRave(!state.rave));
  $("#heroRaveBtn").addEventListener("click", () => setRave(true));
  $("#deckRaveBtn").addEventListener("click", () => setRave(true));
  $("#exitRave").addEventListener("click", () => setRave(false));
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && state.rave) setRave(false);
    if ((e.key === "d" || e.key === "D") && !e.metaKey && !e.ctrlKey && !(e.target && /input|textarea/i.test(e.target.tagName))) fireDrop(null);
  });

  /* ---------- Dancer video ---------- */
  const vid = $("#dancerVideo");
  if (vid) {
    vid.muted = true;
    if (reduceMotion) { vid.removeAttribute("autoplay"); vid.pause(); }
    else { const p = vid.play(); if (p && p.catch) p.catch(() => {}); }
  }


  /* ---------- v3: Spectrum halo around the silhouette ---------- */
  const halo = $("#halo");
  const hctx = halo ? halo.getContext("2d") : null;
  let haloW = 0, haloH = 0, haloVisible = true;
  function sizeHalo() {
    if (!halo) return;
    const r = halo.getBoundingClientRect();
    const d = Math.min(window.devicePixelRatio || 1, 2);
    haloW = r.width; haloH = r.height;
    halo.width = Math.max(1, Math.round(r.width * d));
    halo.height = Math.max(1, Math.round(r.height * d));
    hctx.setTransform(d, 0, 0, d, 0, 0);
  }
  if (halo) {
    sizeHalo();
    window.addEventListener("resize", sizeHalo);
    if ("IntersectionObserver" in window) new IntersectionObserver((es) => { haloVisible = es[0].isIntersecting; if (haloVisible) sizeHalo(); }).observe(halo);
  }
  const HALO_N = 72;
  const haloVals = new Float32Array(HALO_N);
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }
  function drawHalo(t) {
    if (!hctx || !haloVisible || !haloW) return;
    const pal = PALETTES[state.palette];
    const live = state.audioLive && freq;
    hctx.clearRect(0, 0, haloW, haloH);
    const cx = haloW / 2, cy = haloH * 0.5;
    // Keep the outer bar tips inside the canvas so the ring never gets clipped
    // (on narrow screens in Rave Mode the halo canvas can run past the viewport).
    let base = Math.min(haloW * 0.36, haloH * 0.3);
    base = Math.min(base, (haloW / 2 - 6) / 1.5, (haloH / 2 - 6) / (1.5 * 1.18));
    const kick = Math.min(1.2, state.beat + state.drop * 0.8 + (fxFlash.sub || 0));
    hctx.globalCompositeOperation = "lighter";

    // Bass-kick aura
    const auraR = base * (1.25 + kick * 0.35);
    const ag = hctx.createRadialGradient(cx, cy, base * 0.3, cx, cy, auraR);
    ag.addColorStop(0, hexA(pal[1], 0.10 + kick * 0.28 + state.bass * 0.12));
    ag.addColorStop(0.55, hexA(pal[2], 0.06 + kick * 0.14));
    ag.addColorStop(1, "rgba(0,0,0,0)");
    hctx.fillStyle = ag;
    hctx.fillRect(0, 0, haloW, haloH);

    // Inner ring that swells on kicks
    hctx.strokeStyle = hexA(pal[0], 0.35 + kick * 0.5);
    hctx.lineWidth = 1.2 + kick * 2.2;
    hctx.beginPath(); hctx.ellipse(cx, cy, base * (0.98 + kick * 0.05), base * (0.98 + kick * 0.05) * 1.18, 0, 0, TAU); hctx.stroke();

    // Radial spectrum bars (mirrored left/right)
    const rot = reduceMotion ? 0 : t * 0.08;
    for (let i = 0; i < HALO_N; i++) {
      const m = i < HALO_N / 2 ? i : HALO_N - i;
      const f = m / (HALO_N / 2);
      let v;
      if (live) {
        const idx = 1 + Math.floor(Math.pow(f, 1.5) * freq.length * 0.55);
        v = freq[idx] / 255;
      } else {
        v = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(t * 2.2 + f * 7)) * (0.5 + state.beat) + 0.12 * (0.5 + 0.5 * Math.sin(t * 3.7 - f * 11));
      }
      v = Math.min(1, v + state.drop * 0.5 + (fxFlash.riser || 0) * 0.4);
      haloVals[i] += (v - haloVals[i]) * (v > haloVals[i] ? 0.55 : 0.18);
      const val = haloVals[i];
      const a = (i / HALO_N) * TAU - Math.PI / 2 + rot;
      const rx = base, ry = base * 1.18;
      const len = base * (0.04 + val * 0.42);
      const x1 = cx + Math.cos(a) * rx, y1 = cy + Math.sin(a) * ry;
      const x2 = cx + Math.cos(a) * (rx + len), y2 = cy + Math.sin(a) * (ry + len * 1.18);
      const c = pal[Math.floor(f * pal.length) % pal.length];
      hctx.strokeStyle = hexA(c, 0.25);
      hctx.lineWidth = 7;
      hctx.beginPath(); hctx.moveTo(x1, y1); hctx.lineTo(x2, y2); hctx.stroke();
      hctx.strokeStyle = hexA(c, 0.55 + val * 0.45);
      hctx.lineWidth = 2.2;
      hctx.beginPath(); hctx.moveTo(x1, y1); hctx.lineTo(x2, y2); hctx.stroke();
    }
    hctx.globalCompositeOperation = "source-over";
  }

  /* ---------- v3: Live FX pads (synthesized) ---------- */
  const fxFlash = { sub: 0, riser: 0 };
  let fxBus = null, noiseBuf = null;
  const flares = [];
  const flashes = [];
  function fxReady() {
    ensureCtx();
    if (!actx) return null;
    if (actx.state !== "running") { const p = actx.resume(); if (p && p.catch) p.catch(() => {}); }
    if (!fxBus) {
      fxBus = actx.createGain();
      fxBus.gain.value = 0.9;
      const comp = actx.createDynamicsCompressor();
      fxBus.connect(comp);
      comp.connect(actx.destination);
    }
    if (!noiseBuf) {
      noiseBuf = actx.createBuffer(1, actx.sampleRate * 3, actx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return actx;
  }
  function envGain(t0, peak, attack, dur) {
    const g = actx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    g.connect(fxBus);
    return g;
  }
  function fxSub() {
    const t0 = actx.currentTime + 0.01;
    const o = actx.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(160, t0);
    o.frequency.exponentialRampToValueAtTime(32, t0 + 1.3);
    const o2 = actx.createOscillator();
    o2.type = "triangle";
    o2.frequency.setValueAtTime(320, t0);
    o2.frequency.exponentialRampToValueAtTime(64, t0 + 0.5);
    const g = envGain(t0, 0.9, 0.012, 1.8);
    const g2 = actx.createGain(); g2.gain.value = 0.18;
    o.connect(g); o2.connect(g2); g2.connect(g);
    o.start(t0); o2.start(t0); o.stop(t0 + 1.9); o2.stop(t0 + 1.9);
    fxFlash.sub = 1;
    waves.push({ x: W / 2, y: H * 0.52, r: 10, life: 1 });
    waves.push({ x: W / 2, y: H * 0.52, r: 10, life: 0.8, delay: 0.18 });
  }
  function fxZap() {
    const pal = PALETTES[state.palette];
    for (let k = 0; k < 3; k++) {
      const t0 = actx.currentTime + 0.01 + k * 0.09;
      const o = actx.createOscillator();
      o.type = k === 1 ? "square" : "sawtooth";
      o.frequency.setValueAtTime(2600 - k * 300, t0);
      o.frequency.exponentialRampToValueAtTime(180, t0 + 0.22);
      const f = actx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 5000;
      const g = envGain(t0, 0.22, 0.004, 0.24);
      o.connect(f); f.connect(g);
      o.start(t0); o.stop(t0 + 0.26);
    }
    const x = rand(W * 0.15, W * 0.85);
    flares.push({ x, y: H + 10, a: -Math.PI / 2 + rand(-0.5, 0.5), life: 1, c: pal[Math.floor(Math.random() * pal.length)] });
    flares.push({ x: rand(0, W), y: H + 10, a: -Math.PI / 2 + rand(-0.6, 0.6), life: 0.8, c: "#ffffff" });
  }
  function fxRiser() {
    const t0 = actx.currentTime + 0.01, dur = 2.6;
    const n = actx.createBufferSource(); n.buffer = noiseBuf;
    const bp = actx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 2.2;
    bp.frequency.setValueAtTime(300, t0);
    bp.frequency.exponentialRampToValueAtTime(7000, t0 + dur);
    const g = actx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.5, t0 + dur * 0.92);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.25);
    n.connect(bp); bp.connect(g); g.connect(fxBus);
    n.start(t0); n.stop(t0 + dur + 0.3);
    const o = actx.createOscillator(); o.type = "sawtooth";
    o.frequency.setValueAtTime(110, t0);
    o.frequency.exponentialRampToValueAtTime(880, t0 + dur);
    const lp = actx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400;
    const og = actx.createGain();
    og.gain.setValueAtTime(0.0001, t0);
    og.gain.exponentialRampToValueAtTime(0.12, t0 + dur * 0.9);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + dur + 0.2);
    o.connect(lp); lp.connect(og); og.connect(fxBus);
    o.start(t0); o.stop(t0 + dur + 0.25);
    fxFlash.riser = 1;
    riserUntil = performance.now() + dur * 1000;
  }
  function fxStab() {
    const pal = PALETTES[state.palette];
    const t0 = actx.currentTime + 0.01;
    const roots = [45, 48, 50, 53];
    const root = roots[Math.floor(Math.random() * roots.length)];
    const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
    // minor 9th: root, minor third, fifth, minor seventh, ninth
    [0, 3, 7, 10, 14].forEach((iv, i) => {
      [-7, 7].forEach((det) => {
        const o = actx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = midi(root + 12 + iv);
        o.detune.value = det;
        const lp = actx.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 4;
        lp.frequency.setValueAtTime(5200, t0);
        lp.frequency.exponentialRampToValueAtTime(700, t0 + 0.55);
        const g = envGain(t0, 0.075, 0.008, 0.7);
        o.connect(lp); lp.connect(g);
        o.start(t0); o.stop(t0 + 0.75);
      });
    });
    flashes.push({ life: 1, c: pal[Math.floor(Math.random() * 2)] });
    spark(W / 2, H * 0.4, 30, 300);
  }
  let riserUntil = 0;
  const FX = { sub: fxSub, zap: fxZap, riser: fxRiser, stab: fxStab };
  document.querySelectorAll(".fx-pad").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!fxReady()) return;
      try { FX[btn.dataset.fx](); } catch (e) {}
      btn.classList.add("hit"); setTimeout(() => btn.classList.remove("hit"), 180);
    });
  });
  function drawFx(dt) {
    const pal = PALETTES[state.palette];
    fxFlash.sub *= Math.pow(0.2, dt);
    if (performance.now() < riserUntil) fxFlash.riser = Math.min(1, fxFlash.riser + dt * 0.45);
    else fxFlash.riser *= Math.pow(0.1, dt);
    lctx.globalCompositeOperation = "lighter";
    if (fxFlash.riser > 0.02) {
      // Starfield surge: stars streak outward from the center.
      const k = fxFlash.riser;
      const cx = W / 2, cy = H * 0.45;
      for (let i = 0; i < stars.length; i += 2) {
        const s = stars[i];
        const dx = s.x - cx, dy = s.y - cy;
        const d = Math.hypot(dx, dy) || 1;
        const L = (20 + d * 0.25) * k;
        lctx.strokeStyle = i % 4 === 0 ? pal[0] : "#ffffff";
        lctx.globalAlpha = 0.55 * k * (0.4 + s.z);
        lctx.lineWidth = 1 + s.z;
        lctx.beginPath(); lctx.moveTo(s.x, s.y); lctx.lineTo(s.x + (dx / d) * L, s.y + (dy / d) * L); lctx.stroke();
      }
    }
    for (let i = flares.length - 1; i >= 0; i--) {
      const f = flares[i];
      f.life -= dt * 2.2;
      if (f.life <= 0) { flares.splice(i, 1); continue; }
      const len = Math.hypot(W, H) * 1.3;
      beam(f.x, f.y, f.x + Math.cos(f.a) * len, f.y + Math.sin(f.a) * len, f.c, f.life * 0.95, 3 + f.life * 5);
      const g = lctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 160);
      g.addColorStop(0, f.c); g.addColorStop(1, "rgba(0,0,0,0)");
      lctx.globalAlpha = f.life * 0.6; lctx.fillStyle = g; lctx.fillRect(f.x - 160, f.y - 160, 320, 320);
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.life -= dt * 2.4;
      if (f.life <= 0) { flashes.splice(i, 1); continue; }
      const g = lctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.3, f.c); g.addColorStop(1, pal[2]);
      lctx.globalAlpha = (reduceMotion ? 0.1 : 0.26) * f.life * f.life; lctx.fillStyle = g; lctx.fillRect(0, 0, W, H);
    }
    lctx.globalAlpha = 1;
    lctx.globalCompositeOperation = "source-over";
  }

  /* ---------- v3: Crate / tracklist ---------- */
  const crate = $("#crate"), crateBtn = $("#crateBtn"), crateList = $("#crateList");
  function renderCrate() {
    if (!crateList) return;
    if (!crateList.children.length) {
      PLAYLIST.forEach((tr, i) => {
        const li = document.createElement("li");
        const b = document.createElement("button");
        b.type = "button";
        b.innerHTML = '<span class="c-n"></span><span class="c-t"></span><span class="c-s"></span>';
        b.querySelector(".c-n").textContent = String(i + 1).padStart(2, "0");
        b.querySelector(".c-t").textContent = tr.title;
        b.addEventListener("click", () => {
          userPaused = false;
          if (i !== trackIndex) loadTrack(i, true); else play(true);
          setCrate(false);
        });
        li.appendChild(b);
        crateList.appendChild(li);
      });
    }
    [...crateList.querySelectorAll("button")].forEach((b, i) => {
      const cur = i === trackIndex;
      b.setAttribute("aria-current", String(cur));
      b.querySelector(".c-s").textContent = cur ? (audio.paused ? "Selected" : "Playing") : "";
    });
  }
  function setCrate(open) {
    crate.hidden = !open;
    crateBtn.setAttribute("aria-expanded", String(open));
    crateBtn.setAttribute("aria-label", open ? "Hide tracklist" : "Show tracklist");
    if (open) renderCrate();
  }
  crateBtn.addEventListener("click", () => setCrate(crate.hidden));
  document.addEventListener("pointerdown", (e) => {
    if (!crate.hidden && !crate.contains(e.target) && !crateBtn.contains(e.target)) setCrate(false);
  });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && !crate.hidden) setCrate(false); });
  audio.addEventListener("play", renderCrate);
  audio.addEventListener("pause", renderCrate);
  renderCrate();

  /* ---------- v3: Kandi Forge ---------- */
  const kCanvas = $("#kandiCanvas");
  if (kCanvas) {
    const kx = kCanvas.getContext("2d");
    const BEADS = {
      cyber:    { beads: ["#00f0ff", "#ff2bd6", "#8b5cff", "#00f0ff", "#ff2bd6"], letter: "#f6f3ff", ink: "#120a2a", glow: "#ff2bd6" },
      uv:       { beads: ["#c6ff3d", "#8b5cff", "#39ff14", "#c6ff3d", "#b14dff"], letter: "#f4ffd6", ink: "#14102a", glow: "#c6ff3d" },
      candy:    { beads: ["#ff4fa3", "#ffd23d", "#3dffb0", "#4dc9ff", "#b06bff", "#ff8a5c"], letter: "#ffffff", ink: "#2a0f3a", glow: "#ff4fa3" },
      midnight: { beads: ["#1d2f8f", "#4b3bd6", "#23306e", "#6a4cff", "#16205a"], letter: "#dfe6ff", ink: "#070a22", glow: "#6a8cff" },
    };
    const kState = { word: "PLUR", beads: "cyber", rot: -Math.PI / 2 };
    const wordInput = $("#kandiWord"), kCount = $("#kandiCount"), kStatus = $("#kandiStatus");
    const beadBtns = document.querySelectorAll("[data-beads]");
    const clean = (s) => (s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
    function syncKandiUI() {
      kCount.textContent = kState.word.length + "/10";
      beadBtns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.beads === kState.beads)));
      document.querySelectorAll("#kandiPresets button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.word === kState.word)));
    }
    function shade(hex, amt) {
      const n = parseInt(hex.slice(1), 16);
      const f = (v) => Math.max(0, Math.min(255, Math.round(amt >= 0 ? v + (255 - v) * amt : v * (1 + amt))));
      return "rgb(" + f((n >> 16) & 255) + "," + f((n >> 8) & 255) + "," + f(n & 255) + ")";
    }
    function drawBracelet(ctx, S, t, forSave) {
      const P = BEADS[kState.beads];
      const word = kState.word;
      ctx.clearRect(0, 0, S, S);
      if (forSave) {
        const bg = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.72);
        bg.addColorStop(0, "#120a2e"); bg.addColorStop(1, "#04030c");
        ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
        let seed = 7;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        for (let i = 0; i < 220; i++) {
          ctx.globalAlpha = 0.25 + rnd() * 0.7;
          ctx.fillStyle = "#ffffff";
          ctx.beginPath(); ctx.arc(rnd() * S, rnd() * S, rnd() * 1.8 + 0.3, 0, TAU); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      const pulse = forSave ? 0 : Math.min(1, state.beat + state.drop * 0.6);
      const cx = S / 2, cy = S / 2;
      const letters = word.split("");
      const total = Math.max(18, letters.length * 2 + 4);
      const R = S * 0.33 * (1 + pulse * 0.025);
      const beadR = Math.min(S * 0.052, (TAU * R / total) * 0.56);
      const rot = forSave ? -Math.PI / 2 : kState.rot;

      // outer glow halo
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const hg = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.45);
      hg.addColorStop(0, "rgba(0,0,0,0)");
      hg.addColorStop(0.55, hexA(P.glow, 0.10 + pulse * 0.16));
      hg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = hg; ctx.fillRect(0, 0, S, S);
      ctx.restore();

      // elastic cord
      ctx.strokeStyle = "rgba(255,255,255,0.18)"; ctx.lineWidth = Math.max(2, beadR * 0.22);
      ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.stroke();

      // letter positions spread evenly around the ring
      const letterAt = {};
      letters.forEach((ch, i) => { letterAt[Math.round(i * total / letters.length) % total] = ch; });

      const order = [];
      for (let i = 0; i < total; i++) order.push(i);
      // draw back (top) first isn't needed for flat ring; draw all
      order.forEach((i) => {
        const a = rot + (i / total) * TAU;
        const x = cx + Math.cos(a) * R, y = cy + Math.sin(a) * R;
        const isLetter = letterAt[i] !== undefined;
        const col = isLetter ? "#f4f1ff" : P.beads[i % P.beads.length];
        ctx.save();
        ctx.shadowColor = isLetter ? "#ffffff" : col;
        ctx.shadowBlur = beadR * (isLetter ? 1.1 : 0.9 + pulse * 0.9);
        // pony bead: cylinder seen from above -> rounded square-ish ring with hole
        const g = ctx.createRadialGradient(x - beadR * 0.35, y - beadR * 0.4, beadR * 0.1, x, y, beadR * 1.05);
        g.addColorStop(0, shade(col, 0.75));
        g.addColorStop(0.35, shade(col, 0.15));
        g.addColorStop(0.8, col);
        g.addColorStop(1, shade(col, -0.55));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, beadR, 0, TAU); ctx.fill();
        ctx.restore();
        // rim
        ctx.strokeStyle = "rgba(255,255,255,0.28)"; ctx.lineWidth = Math.max(1, beadR * 0.06);
        ctx.beginPath(); ctx.arc(x, y, beadR * 0.97, 0, TAU); ctx.stroke();
        // hole
        ctx.fillStyle = isLetter ? "rgba(40,30,70,0.55)" : "rgba(5,3,15,0.75)";
        ctx.beginPath(); ctx.arc(x, y, beadR * 0.3, 0, TAU); ctx.fill();
        // specular highlight
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.beginPath(); ctx.ellipse(x - beadR * 0.38, y - beadR * 0.42, beadR * 0.26, beadR * 0.14, -0.7, 0, TAU); ctx.fill();
        if (isLetter) {
          // letter bead: a flat white cube bead laid over, rotated tangent to the ring
          ctx.save();
          ctx.translate(x, y);
          // keep letter beads upright so the word stays readable
          const s = beadR * 1.75;
          ctx.shadowColor = P.glow; ctx.shadowBlur = beadR * (1.2 + pulse);
          const lg = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
          lg.addColorStop(0, "#ffffff"); lg.addColorStop(1, "#d9d2f5");
          ctx.fillStyle = lg;
          const rr = s * 0.2;
          ctx.beginPath();
          ctx.moveTo(-s / 2 + rr, -s / 2); ctx.arcTo(s / 2, -s / 2, s / 2, s / 2, rr); ctx.arcTo(s / 2, s / 2, -s / 2, s / 2, rr);
          ctx.arcTo(-s / 2, s / 2, -s / 2, -s / 2, rr); ctx.arcTo(-s / 2, -s / 2, s / 2, -s / 2, rr); ctx.closePath();
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = "#1a0f33";
          ctx.font = "900 " + Math.round(s * 0.66) + "px Orbitron, 'Space Grotesk', sans-serif";
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(letterAt[i], 0, s * 0.04);
          ctx.restore();
        }
      });

      // center label
      ctx.save();
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.shadowColor = P.glow; ctx.shadowBlur = S * 0.03 * (1 + pulse);
      ctx.fillStyle = "#ffffff";
      const fs = Math.round(S * (word.length > 7 ? 0.075 : 0.1));
      ctx.font = "900 " + fs + "px Orbitron, 'Space Grotesk', sans-serif";
      ctx.fillText(word || "KANDI", cx, cy - S * 0.01);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(220,214,255,0.7)";
      ctx.font = "600 " + Math.round(S * 0.026) + "px 'JetBrains Mono', monospace";
      ctx.fillText("KANDI FORGE // VIRTUAL RAVER", cx, cy + S * 0.075);
      ctx.restore();
    }
    let kVisible = true, kLast = 0;
    if ("IntersectionObserver" in window) new IntersectionObserver((es) => { kVisible = es[0].isIntersecting; }).observe(kCanvas);
    window.kandiTick = (t) => {
      if (!kVisible) return;
      if (!reduceMotion) kState.rot += 0.0022;
      drawBracelet(kx, kCanvas.width, t, false);
    };
    wordInput.addEventListener("input", () => {
      const v = clean(wordInput.value);
      if (wordInput.value !== v) wordInput.value = v;
      kState.word = v;
      syncKandiUI();
    });
    document.querySelectorAll("#kandiPresets button").forEach((b) => b.addEventListener("click", () => {
      kState.word = b.dataset.word; wordInput.value = kState.word; syncKandiUI();
    }));
    beadBtns.forEach((b) => b.addEventListener("click", () => { kState.beads = b.dataset.beads; syncKandiUI(); }));
    $("#kandiRandom").addEventListener("click", () => {
      const words = ["PLUR", "2169", "RAVER", "NEON", "CIVILX", "KANDI", "GLOW", "RAVE", "BASS", "LASER"];
      const pals = Object.keys(BEADS);
      let w = words[Math.floor(Math.random() * words.length)];
      if (Math.random() < 0.35) {
        const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        const n = 3 + Math.floor(Math.random() * 5);
        w = Array.from({ length: n }, () => chars[Math.floor(Math.random() * 26)]).join("");
      }
      kState.word = w; wordInput.value = w;
      kState.beads = pals[Math.floor(Math.random() * pals.length)];
      syncKandiUI();
      kStatus.textContent = "";
    });
    $("#kandiSave").addEventListener("click", () => {
      const S = 1400;
      const out = document.createElement("canvas");
      out.width = S; out.height = S;
      const draw = () => {
        drawBracelet(out.getContext("2d"), S, 0, true);
        out.toBlob((blob) => {
          if (!blob) { kStatus.textContent = "Could not save"; return; }
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "kandi-" + (kState.word || "bracelet").toLowerCase() + ".png";
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          kStatus.textContent = "Saved " + a.download;
        }, "image/png");
      };
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw, draw); else draw();
    });
    syncKandiUI();
    drawBracelet(kx, kCanvas.width, 0, false);
  }

  /* ---------- Loop ---------- */
  let last = performance.now(), t = 0, eqTick = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    readAudio(dt, t);
    drawSky(t, dt);
    drawLights(t, dt);
    drawFx(dt);
    drawHalo(t);
    if (window.kandiTick) window.kandiTick(t);
    eqTick += dt;
    if (eqTick > 0.04) { drawEq(t); eqTick = 0; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
