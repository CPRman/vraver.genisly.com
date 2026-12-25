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
  ];
  let trackIndex = 0;

  const audio = $("#track");
  const player = $("#player");
  const playBtn = $("#playBtn"), muteBtn = $("#muteBtn"), enterBtn = $("#enterBtn");
  const prevBtn = $("#prevBtn"), nextBtn = $("#nextBtn");
  const cue = $("#cue"), pStatus = $("#pStatus"), pTitle = $("#pTitle");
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
