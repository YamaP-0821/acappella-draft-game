/* =========================================================
   画面・演出・音
   文言や確率は settings.js、見た目は css/ で変えられます
   ========================================================= */
(function () {
  const C = SETTINGS;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => document.querySelectorAll(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  let G = null, busy = false, sound = true, fast = false, tableReady = false;
  let region = 1, size = C.defaultSize, hardOn = false, kujiOn = false; // 最初は東北・6人
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms * (fast ? 0.35 : 1)));
  const retrig = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };
  // いま表示している台（ドラフト画面 #cab ／ 合宿画面 #cab2）
  let CAB = "#cab";
  const cabEl = () => $(CAB), lcdEl = () => $(CAB + " .lcd");

  /* =================== 音（すべてその場で合成） =================== */
  let ac = null, master = null;
  function AC() {
    if (!sound) return null;
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        const comp = ac.createDynamicsCompressor();
        master = ac.createGain();
        master.gain.value = 0.75;
        master.connect(comp);
        comp.connect(ac.destination);
      }
      if (ac.state === "suspended") ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  function tone(type, f0, f1, t, dur, vol) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(t, dur, vol, hp, bp) {
    const n = ac.createBufferSource(), b = ac.createBuffer(1, Math.max(1, (ac.sampleRate * dur) | 0), ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = bp ? "bandpass" : "highpass";
    f.frequency.value = hp;
    if (bp) f.Q.value = 8;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    n.buffer = b; n.connect(f); f.connect(g); g.connect(master);
    n.start(t);
  }
  function bell(f, t, dur, vol) {
    const c = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
    c.frequency.value = f; m.frequency.value = f * 3.51;
    mg.gain.setValueAtTime(f * 2.2, t);
    mg.gain.exponentialRampToValueAtTime(1, t + dur);
    m.connect(mg); mg.connect(c.frequency);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    c.connect(g); g.connect(master);
    c.start(t); m.start(t); c.stop(t + dur + 0.05); m.stop(t + dur + 0.05);
  }
  function voice(f, t, dur, vol) {
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), lp = ac.createBiquadFilter(), g = ac.createGain(), lf = ac.createOscillator(), lg = ac.createGain();
    o1.type = o2.type = "sawtooth";
    o1.frequency.value = f; o2.frequency.value = f * 1.005;
    lf.frequency.value = 5.3; lg.gain.value = f * 0.007;
    lf.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    lp.type = "lowpass"; lp.frequency.value = 1200; lp.Q.value = 4;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.08);
    g.gain.setValueAtTime(vol, t + dur - 0.3);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master);
    [o1, o2, lf].forEach((o) => { o.start(t); o.stop(t + dur + 0.05); });
  }
  const KIRA = [1568, 1760, 2093, 2349, 2637, 3136, 3520, 4186];
  const CH = [[261.6, 329.6, 392], [261.6, 329.6, 392], [261.6, 329.6, 392], [261.6, 329.6, 392, 587.3], [220, 261.6, 329.6, 392, 493.9], [130.8, 261.6, 329.6, 392, 493.9, 587.3], [98, 196, 293.7, 370, 440, 554.4, 659.3]];
  let jaraTimer = null;
  const S = {
    btn() { if (!AC()) return; const t = ac.currentTime; noise(t, 0.02, 0.25, 5000); bell(1568, t, 0.35, 0.12); bell(2349, t + 0.05, 0.45, 0.1); },
    kira(n = 12, len = 0.8, vol = 0.07) { if (!AC()) return; const t = ac.currentTime; for (let i = 0; i < n; i++) bell(KIRA[rnd(0, KIRA.length - 1)] * (Math.random() < 0.3 ? 2 : 1), t + Math.random() * len, 0.4, vol); },
    press() {
      if (!AC()) return; const t = ac.currentTime;
      for (let i = 0; i < 14; i++) noise(t + i * 0.025 + Math.random() * 0.01, 0.03, 0.18, 6500, true);
      tone("square", 300, 1800, t, 0.3, 0.08); bell(2093, t + 0.05, 0.5, 0.12); S.kira(10, 0.6);
    },
    jaraStart() { S.jaraStop(); if (!AC()) return; jaraTimer = setInterval(() => { if (!ac) return; const t = ac.currentTime; noise(t, 0.025, 0.07, 5000 + Math.random() * 3000, true); if (Math.random() < 0.25) bell(KIRA[rnd(0, 7)], t, 0.2, 0.025); }, 70); },
    jaraStop() { clearInterval(jaraTimer); jaraTimer = null; },
    stop(tier) { if (!AC()) return; const n = ac.currentTime; tone("sine", tier >= 4 ? 120 : 180, 45, n, 0.16, tier >= 4 ? 0.8 : 0.45); bell([0, 700, 880, 1047, 1319, 1568, 2093][tier] || 600, n, 0.25, 0.04 + tier * 0.015); },
    yokoku(lv) {
      if (!AC()) return; const t = ac.currentTime;
      if (lv <= 2) { tone("triangle", 880, 1320, t, 0.25, 0.25); S.kira(6, 0.3); }
      else if (lv <= 4) { tone("sawtooth", 150, 1600, t, 0.55, 0.22); tone("square", 1568, null, t + 0.5, 0.3, 0.15); S.kira(12, 0.7); }
      else { for (let i = 0; i < 6; i++) tone("sawtooth", i % 2 ? 700 : 1050, null, t + i * 0.11, 0.1, 0.18); tone("sawtooth", 80, 2400, t + 0.66, 0.7, 0.2); S.kira(24, 1.2, 0.08); }
    },
    reach(tier) {
      if (!AC()) return; const n = ac.currentTime;
      for (let i = 0; i < 4; i++) tone("square", 700, 2400, n + i * 0.18, 0.16, 0.09);
      for (let i = 0; i < 6; i++) tone("sawtooth", i % 2 ? 660 : 990, null, n + 0.7 + i * 0.12, 0.11, 0.1);
      if (tier >= 6) tone("sawtooth", 90, 2600, n + 0.2, 0.9, 0.22);
      S.kira(8, 1);
    },
    cut() { if (!AC()) return; const t = ac.currentTime; noise(t, 0.4, 0.3, 500); tone("square", 60, 40, t, 0.5, 0.4); bell(3136, t + 0.15, 0.8, 0.1); },
    party(tier) {
      if (!AC()) return; const t = ac.currentTime;
      const mel = tier >= 6 ? [523, 659, 784, 1047, 784, 1047, 1319, 1568, 2093] : [523, 659, 784, 1047, 1319];
      for (let i = 0; i < 4; i++) tone("square", 800, 2600, t + i * 0.12, 0.11, 0.07);
      mel.forEach((f, i) => { tone("square", f, null, t + 0.4 + i * 0.09, 0.12, 0.12); bell(f * 2, t + 0.4 + i * 0.09, 0.3, 0.05); });
      const t2 = t + 0.4 + mel.length * 0.09;
      CH[tier].forEach((f, i) => voice(f, t2 + (tier >= 6 ? i * 0.05 : 0), 1.8, 0.2 / CH[tier].length + 0.03));
      for (let i = 0; i < (tier >= 6 ? 34 : 18); i++) bell(2400 + Math.random() * 2400, t2 + 0.1 + i * 0.05, 0.25, 0.04);
      for (let i = 0; i < 12; i++) { const tt = t2 + i * 0.14; if (i % 4 === 0) tone("sine", 150, 45, tt, 0.14, 0.55); noise(tt, 0.05, i % 4 === 2 ? 0.3 : 0.08, i % 4 === 2 ? 1500 : 7000); }
      S.kira(tier >= 6 ? 40 : 20, 2.2, 0.06);
    },
    small(best) { if (!AC()) return; const t = ac.currentTime; CH[Math.max(1, best)].forEach((f) => voice(f, t, 0.9, 0.05)); if (best >= 3) S.kira(5, 0.4); },
    up() { if (!AC()) return; const t = ac.currentTime; tone("square", 1047, 1568, t, 0.12, 0.1); bell(2637, t + 0.05, 0.3, 0.07); },
    roll() { if (!AC()) return; const t = ac.currentTime; for (let i = 0; i < 20; i++) noise(t + i * 0.05, 0.04, 0.1 + i * 0.01, 900); },
    good() { if (!AC()) return; const t = ac.currentTime; [523, 659, 784, 1047].forEach((f, i) => { tone("square", f, null, t + i * 0.08, 0.14, 0.12); bell(f * 2, t + i * 0.08, 0.3, 0.05); }); S.kira(10, 0.8); },
    bad() { if (!AC()) return; const t = ac.currentTime; tone("sine", 420, 140, t, 0.8, 0.25); },
    die() { if (!AC()) return; const t = ac.currentTime; tone("sine", 800, 40, t, 0.5, 0.3); },
    tick() { if (!AC()) return; const t = ac.currentTime; noise(t, 0.02, 0.15, 4000, true); bell(1760, t, 0.12, 0.04); },
  };

  /* =================== 演出（ギラギラ） =================== */
  const GOLD = ["#fff6c2", "#f2c230", "#ffffff", "#ffb02e"];
  const RAINBOW = ["#ff5a5f", "#ffb02e", "#ffe14d", "#4fd18b", "#3d9bff", "#c06bff", "#ffffff"];
  const vib = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
  function flash(c) { const f = $("#ovFlash"); f.style.background = c; retrig(f, "go"); }
  async function strobe(cols, n = 6, ms = 70) {
    const f = $("#ovFlash");
    for (let i = 0; i < n; i++) { f.style.background = cols[i % cols.length]; f.classList.remove("go"); f.style.opacity = 0.75; await sleep(ms); f.style.opacity = 0; await sleep(ms * 0.6); }
    f.style.opacity = "";
  }
  // 液晶の中に文字を出す　c: 3以下＝緑／4＝赤／5＝金／6＝虹　mode: "" ふつう／"cut" カットイン／"step"／"small"
  let lcdTimer = null;
  function lcdShow(t, c = 5, mode = "", ms = 1300) {
    const fx = $(CAB + " .lcdfx"), tx = $(CAB + " .lcdT"), lcd = lcdEl();
    const col = c >= 6 ? "rb" : c >= 5 ? "gold" : c >= 4 ? "red" : "green";
    tx.textContent = t;
    tx.className = "mt lcdT " + (col === "gold" ? "" : col);
    fx.className = "lcdfx k-" + col + (mode ? " " + mode : "");
    fx.style.setProperty("--dur", ms + "ms");
    void fx.offsetWidth; fx.classList.add("go");
    lcd.classList.add("yk");
    clearTimeout(lcdTimer); lcdTimer = setTimeout(() => lcd.classList.remove("yk"), ms);
  }
  const word = (t, c = 5) => lcdShow(t, c, t.length > 7 ? "small" : "");
  function cutIn(c, t) { S.cut(); lcdShow(t, c, "cut", 1400); }
  function shake(big) { const cab = cabEl(); cab.classList.remove("shake", "shake-xl"); void cab.offsetWidth; cab.classList.add(big ? "shake-xl" : "shake"); }
  function rays(m) { $("#rays").className = m || ""; }
  function clearFx() {
    ["ovWord", "ovFlash", "ovEdge", "ovCut"].forEach((id) => { const el = document.getElementById(id); if (el) el.classList.remove("go"); });
    $$(".lcdfx").forEach((el) => el.classList.remove("go"));
    $$(".lcd").forEach((el) => el.classList.remove("yk", "blackout"));
    rays("");
  }
  /* 紙吹雪・星・コイン */
  const cv = $("#fx"), cx = cv.getContext("2d");
  let ps = [], raf = 0;
  function party(tier) {
    cv.width = innerWidth; cv.height = innerHeight;
    const cols = tier >= 6 ? RAINBOW : GOLD, W = cv.width, H = cv.height, n = tier >= 6 ? 240 : 140;
    for (let i = 0; i < n; i++) ps.push({ k: "c", x: Math.random() * W, y: -20 - Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4, r: 4 + Math.random() * 7, a: Math.random() * 6, c: cols[i % cols.length], life: 240 });
    for (let i = 0; i < (tier >= 6 ? 90 : 50); i++) {
      const ang = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 9;
      ps.push({ k: i % 3 ? "s" : "o", x: W / 2, y: H * 0.42, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 3, g: 0.18, r: 6 + Math.random() * 10, a: Math.random() * 6, c: cols[i % cols.length], life: 120 + Math.random() * 60 });
    }
    if (!raf) raf = requestAnimationFrame(loop);
  }
  function star(x, y, r, a) {
    cx.beginPath();
    for (let i = 0; i < 8; i++) { const rr = i % 2 ? r * 0.25 : r, t = (i * Math.PI) / 4 + a; cx.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr); }
    cx.closePath(); cx.fill();
  }
  function loop() {
    cx.clearRect(0, 0, cv.width, cv.height);
    ps = ps.filter((p) => p.life-- > 0 && p.y < cv.height + 30);
    for (const p of ps) {
      p.x += p.vx; p.y += p.vy; p.a += 0.15;
      if (p.g) { p.vy += p.g; p.vx *= 0.99; }
      cx.save(); cx.fillStyle = p.c;
      if (p.k === "c") { cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); }
      else if (p.k === "n") { cx.font = `900 ${p.r}px serif`; cx.shadowColor = p.c; cx.shadowBlur = 14; cx.fillText(p.ch, p.x, p.y + Math.sin(p.a) * 6); }
      else if (p.k === "s") { cx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(p.a * 2)); cx.shadowColor = "#fff"; cx.shadowBlur = 12; star(p.x, p.y, p.r, p.a * 0.3); }
      else { cx.translate(p.x, p.y); cx.scale(Math.abs(Math.cos(p.a)), 1); cx.fillStyle = "#f2c230"; cx.beginPath(); cx.arc(0, 0, p.r * 0.7, 0, 7); cx.fill(); cx.fillStyle = "#fff6c2"; cx.beginPath(); cx.arc(-p.r * 0.2, -p.r * 0.2, p.r * 0.25, 0, 7); cx.fill(); }
      cx.restore();
    }
    raf = ps.length ? requestAnimationFrame(loop) : 0;
    if (!raf) cx.clearRect(0, 0, cv.width, cv.height);
  }
  // 群予告：音符の群れが画面を横切る
  function swarm(n = 40, rb = false) {
    cv.width = innerWidth; cv.height = innerHeight;
    const cols = rb ? RAINBOW : ["#ffe27a", "#ffffff", "#ffd34d"];
    for (let i = 0; i < n; i++) ps.push({ k: "n", x: -40 - Math.random() * cv.width * 0.8, y: cv.height * (0.15 + Math.random() * 0.6), vx: 9 + Math.random() * 6, vy: (Math.random() - 0.5) * 1.2, r: 16 + Math.random() * 18, a: Math.random() * 6, c: cols[i % cols.length], life: 160, ch: ["♪", "♫", "♬"][i % 3] });
    if (!raf) raf = requestAnimationFrame(loop);
    if (AC()) { const t = ac.currentTime; for (let i = 0; i < 10; i++) bell(1568 + Math.random() * 1500, t + i * 0.06, 0.2, 0.05); }
  }
  const marq = (t) => { $(CAB === "#cab" ? "#marq" : "#marq2").textContent = t; };
  // 電飾
  function bulbs() {
    let h = "", k = 0;
    const put = (st) => { h += `<i style="${st};animation-delay:${(k++ * 0.045).toFixed(3)}s"></i>`; };
    for (let i = 0; i <= 14; i++) put(`left:${(i / 14) * 100}%;top:0`);
    for (let i = 1; i < 8; i++) put(`right:0;top:${(i / 8) * 100}%`);
    for (let i = 14; i >= 0; i--) put(`left:${(i / 14) * 100}%;bottom:0`);
    for (let i = 7; i >= 1; i--) put(`left:0;top:${(i / 8) * 100}%`);
    $$(".bulbs").forEach((b) => (b.innerHTML = h));
  }
  // 保留変化：期待度が高いときだけ、ときどき保留玉の色が変わる
  async function horyu(lv, el) {
    el = el || $(CAB === "#cab" ? "#horyu" : "#horyu2");
    if (!el) return;
    const target = lv >= 4 ? (Math.random() < 0.55 ? lv : 0) : lv === 3 ? (Math.random() < 0.25 ? 3 : 0) : Math.random() < 0.03 ? 2 : 0;
    el.className = "horyu";
    if (target < 2) return;
    for (let k = 2; k <= target; k++) {
      el.className = "horyu c" + k + " pop";
      if (AC()) { const t = ac.currentTime; tone("square", 600 + k * 220, 2400, t, 0.18, 0.1); bell(1568 + k * 200, t + 0.05, 0.4, 0.1); }
      vib(30); await sleep(380);
    }
  }
  async function stepUp(lv) {
    const steps = Math.max(0, lv - 1), col = [3, 3, 4, 4, 5, 6];
    for (let s = 1; s <= steps; s++) {
      lcdShow(`STEP ${s}`, col[s] || 6, "step", 520);
      if (AC()) { const t = ac.currentTime; tone("square", 440 * Math.pow(1.26, s), null, t, 0.16, 0.12); bell(1320 * Math.pow(1.12, s), t + 0.04, 0.3, 0.08); }
      if (s >= 3) strobe(s >= 5 ? RAINBOW : ["#ff2a2a", "#ffe066"], 2, 50);
      await sleep(430);
    }
  }
  async function pushButton(t) {
    const lcd = lcdEl();
    lcd.insertAdjacentHTML("beforeend", `<button type="button" class="pushbtn${t >= 6 ? " rb" : ""}" id="pushBtn"><span>PUSH!</span></button>`);
    const b = $("#pushBtn");
    S.yokoku(5); vib([60, 40, 60]);
    await new Promise((res) => { const to = setTimeout(res, fast ? 2000 : 5000); b.addEventListener("click", () => { clearTimeout(to); res(); }, { once: true }); });
    b.classList.add("pressed"); vib(200);
    if (AC()) { const n = ac.currentTime; tone("sawtooth", 80, 3000, n, 0.6, 0.25); noise(n, 0.4, 0.4, 600); }
    strobe(t >= 6 ? RAINBOW : GOLD, 6, 55); shake(true);
    await sleep(350); b.remove();
  }
  function yakumono() {
    const lcd = lcdEl();
    lcd.insertAdjacentHTML("beforeend", `<div class="yakumono" id="yaku"><svg viewBox="0 0 100 64" aria-hidden="true"><defs><linearGradient id="ykg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#f7c948"/><stop offset=".55" stop-color="#a86400"/><stop offset="1" stop-color="#ffd34d"/></linearGradient></defs><path d="M8 54 L4 16 L28 34 L50 6 L72 34 L96 16 L92 54 Z" fill="url(#ykg)" stroke="#3a1600" stroke-width="3" stroke-linejoin="round"/><rect x="8" y="50" width="84" height="10" rx="2" fill="url(#ykg)" stroke="#3a1600" stroke-width="3"/><circle cx="50" cy="38" r="6" fill="#e3262f"/><circle cx="28" cy="42" r="4" fill="#1e6bff"/><circle cx="72" cy="42" r="4" fill="#1e6bff"/></svg></div>`);
    if (AC()) { const n = ac.currentTime; tone("sine", 220, 40, n + 0.45, 0.5, 0.9); noise(n + 0.45, 0.3, 0.5, 200); }
    setTimeout(() => { shake(true); vib([100, 50, 200]); }, 450);
    setTimeout(() => { const y = $("#yaku"); if (y) y.remove(); }, 2200);
  }
  // 予告の強さ（ガセもある）
  function yokokuLv(b) {
    const r = Math.random();
    if (b === 6) return 6;
    if (b === 5) return r < 0.6 ? 5 : r < 0.75 ? 4 : 0;
    if (b === 4) return r < 0.35 ? 4 : r < 0.5 ? 3 : 0;
    if (b === 3) return r < 0.15 ? 3 : r < 0.25 ? 2 : 0;
    return r < 0.015 ? 4 : r < 0.05 ? 2 : 0;
  }

  /* =================== モーダル =================== */
  function modal(html) {
    return new Promise((res) => {
      $("#mbox").innerHTML = html; $("#modal").classList.add("on");
      $("#mbox").onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; $("#modal").classList.remove("on"); res(b.dataset.v); };
      const f = $("#mbox").querySelector("[data-v]"); if (f) f.focus();
    });
  }
  // ボタンを待たずに中身だけ出す（演出の途中用）
  function modalShow(html) { $("#mbox").innerHTML = html; $("#mbox").onclick = null; $("#modal").classList.add("on"); }
  const modalWait = () => new Promise((res) => { $("#mbox").onclick = (e) => { const b = e.target.closest("[data-v]"); if (!b) return; $("#modal").classList.remove("on"); res(b.dataset.v); }; });

  /* =================== 表示の部品 =================== */
  const P = (i) => C.parts[i];
  const ptag = (p) => `<span class="ptag" style="--pc:${P(p).color}">${esc(P(p).short)}</span>`;
  const gradeHTML = (v) => { const [, g, c] = E.gradeOf(v); return `<b style="color:${c}">${g}</b>`; };
  const avgGrade = (m) => E.gradeOf(Math.round(E.avg(m)));
  const gradeName = ["1年", "2年", "3年", "4年"];
  const shortName = (m) => m.name.split(" ")[0];
  const teamLabel = (t) => (t.me ? `${t.name}（あなた）` : t.name);
  function g6(c, showAll) {
    return `<div class="g6">${P(c.part).stats.map((n, i) => {
      const hide = !showAll && !c.revealed && c.hidden.includes(i);
      return `<span class="${hide ? "q" : ""}"><small>${esc(n.slice(0, 2))}</small>${hide ? "<b>？</b>" : gradeHTML(c.vals[i])}</span>`;
    }).join("")}</div>`;
  }
  const cell = (t, txt, c = "") => `<div class="cell t${t} ${c}">${esc(String(txt))}</div>`;
  const GRADE_CELLS = ["G", "F", "E", "D", "C", "B", "A", "S"];
  const randGradeCell = () => { const g = GRADE_CELLS[rnd(0, 7)], v = C.grades.find((x) => x[1] === g)[0]; return cell(E.gradeTier(v), g); };

  /* =================== ゲームの開始 =================== */
  function newGame() {
    const name = ($("#nm").value.trim() || E.randomName()).slice(0, 10);
    const R = C.regions[region], unis = E.shuffle(R.unis.slice());
    const myBand = ($("#bandName").value.trim() || E.bandName()).slice(0, 16);
    const used = new Set([myBand]);
    const teams = [{ me: true, name: myBand, uni: unis[0], members: [] }];
    for (let i = 0; i < C.draft.cpuTeams; i++) {
      let n; do { n = E.bandName(); } while (used.has(n));
      used.add(n);
      teams.push({ me: false, name: n, uni: unis[(i + 1) % unis.length], members: [] });
    }
    G = {
      name, region, size, hard: hardOn, kuji: kujiOn, pool: E.makePool(region), teams, order: [], round: 0, tab: -2, waiting: false, label: "",
      best: { agp: -1, aks: -1, jaf: -1 }, stage: 0, phase: 0, first: null,
      counts: { rbEnv: 0, kujiWin: 0, kujiLose: 0, kujiRevive: 0, freeze: 0, bloom: 0, revival: 0, revivalFail: 0, star: 0, sRank: 0 },
    };
    G.band = { members: teams[0].members, size, region, hard: hardOn, kuji: kujiOn };
  }
  async function start() {
    if (busy) return;
    if (!tableReady) { E.buildTable(); tableReady = true; }
    newGame();
    document.body.classList.toggle("hard", G.hard);
    $$(".hardbadge").forEach((b) => (b.hidden = !G.hard));
    $("#dlog").innerHTML = ""; $("#log").innerHTML = "";
    CAB = "#cab";
    show("draft");
    setNominee(null, "選択希望選手");
    paintDraft();
    marq(C.startText);
    S.good();
    busy = true;
    try { await (G.kuji ? runKujiDraft() : runDraft()); } finally { busy = false; }
  }

  /* =================== ドラフト画面の表示 =================== */
  const me = () => G.teams[0];
  function paintDraft() {
    const T = me();
    $("#yr").textContent = G.round ? `第${G.round}巡` : "ドラフト会議";
    $("#env").textContent = `${C.regions[G.region].name}／${G.size}人編成${G.kuji ? "／" + C.kujiMode.name : ""}／「${T.name}」`;
    $("#tot").textContent = Math.round(E.power(T.members, G.size).P * 10) / 10;
    const pos = G.order.indexOf(0);
    $("#rank").textContent = pos >= 0 ? `${pos + 1}番` : "-";
    $("#rankR").textContent = `${G.teams.length}バンド中`;
    $("#role").textContent = `${T.members.length} / ${G.size}人`;
    paintRail(); paintSlots(); paintCands(); paintTeams();
  }
  function paintRail() {
    let h = "";
    for (let r = 1; r <= G.size; r++) {
      const m = me().members[r - 1];
      h += `<div class="grp" style="flex:1"><div class="lamps"><i class="lamp${r === G.round && !m ? " now" : ""}"${m ? ` data-t="${E.gradeTier(Math.round(E.avg(m)))}"` : ""}></i></div><small>${r}巡</small></div>`;
    }
    $("#rail").innerHTML = h;
  }
  function paintSlots(anim) {
    const T = me(), slots = C.slots[G.size], { assign } = E.power(T.members, G.size);
    $("#myslots").innerHTML = slots.map((s, k) => {
      const i = assign[k], m = i >= 0 ? T.members[i] : null, off = m && E.fit(s, m.part) < 1;
      return `<div class="slot${m ? " on" : ""}${off ? " off" : ""}${anim && m === anim ? " pop" : ""}"><small>${esc(s.name)}</small><b>${m ? ptag(m.part) + " " + esc(m.name) : "―"}</b></div>`;
    }).join("");
  }
  function paintCands() {
    const need = E.needs(me(), G.size);
    const tabs = [{ v: -2, n: "足りないパート" }, { v: -1, n: "全員（指名済みも）" }, ...C.parts.map((p, i) => ({ v: i, n: p.name }))];
    $("#ptabs").innerHTML = tabs.map((t) => `<button type="button" class="tpl${t.v >= 0 && need.includes(t.v) ? " need" : ""}" data-t="${t.v}" aria-pressed="${G.tab === t.v}">${esc(t.n)}</button>`).join("");
    // 「全員」のときだけ指名済みの人も出す
    let list = G.pool.filter((c) => (G.tab === -1 || c.taken < 0) && (G.tab === -1 || (G.tab === -2 ? need.includes(c.part) : c.part === G.tab)));
    list = list.slice().sort((a, b) => (a.taken >= 0) - (b.taken >= 0) || b.star - a.star || a.part - b.part || E.avg(b) * 0 + a.id - b.id);
    $("#cands").innerHTML = list.map((c) => {
      const tk = c.taken >= 0 ? G.teams[c.taken] : null;
      return `<div class="cand${c.star ? " star" : ""}${tk ? " taken" : ""}">
        <div class="r1">${ptag(c.part)}<span class="who">${esc(c.name)}</span>${c.star ? '<span class="startag">目玉</span>' : ""}
        ${tk ? `<span class="by">→ ${esc(tk.me ? "あなた" : tk.name)}</span>` : `<button type="button" class="pickb" data-id="${c.id}"${G.waiting ? "" : " disabled"}>指名</button>`}</div>
        <div class="r2">${esc(c.uni)} ${gradeName[c.grade]}　素質：${c.revealed || !C.draft.hideTalent ? esc(C.talent.names[c.talent]) : "？"}</div>
        ${g6(c)}
        <div class="r3">「${esc(c.profile)}」</div></div>`;
    }).join("") || '<p class="note">この中には候補がいません</p>';
    const w = $("#waitNote");
    w.textContent = G.kuji ? `${C.kujiMode.name}モード：メンバーは封筒で決まる（候補者は見るだけ）` : G.waiting ? `あなたの番！ ${G.label}を選んでね` : G.round ? "他のバンドが指名中…" : "ドラフト会議の準備中…";
    w.classList.toggle("mine", G.waiting);
  }
  function paintTeams() {
    const ord = G.order.length ? G.order : G.teams.map((_, i) => i);
    $("#teams").innerHTML = ord.map((ti, k) => {
      const t = G.teams[ti];
      return `<div class="team${t.me ? " me" : ""}"><h4><span>${G.order.length ? k + 1 + ". " : ""}${esc(teamLabel(t))}</span><small>${esc(t.uni)}</small></h4><ul>${t.members.map((m) => `<li>${ptag(m.part)}${esc(m.name)}</li>`).join("") || "<li>まだいません</li>"}</ul></div>`;
    }).join("");
  }
  const dlog = (t, text) => $("#dlog").insertAdjacentHTML("afterbegin", `<li><span class="t">${esc(t)}</span>${esc(text)}</li>`);

  // 指名された人を液晶に出す
  function setNominee(c, label) {
    $("#nomLab").textContent = label || "選択希望選手";
    $("#nomName").textContent = c ? c.name : "？？？";
    $("#nomSub").innerHTML = c ? `${ptag(c.part)} ${esc(c.uni)} ${gradeName[c.grade]}${c.star ? ' <span class="startag">目玉</span>' : ""}` : "";
    $("#nomProf").textContent = c ? `「${c.profile}」` : "";
    const stats = c ? P(c.part).stats : P(0).stats;
    $("#nomReels").innerHTML = stats.map((n, i) => `<div class="reel"><div class="plate"><span class="nm">${esc(n)}</span></div><div class="win" id="sw${i}"><div class="strip">${c && (!c.hidden.includes(i) || c.revealed) ? cell(E.gradeTier(c.vals[i]), E.gradeOf(c.vals[i])[1]) : cell(0, "？")}</div></div></div>`).join("");
    $("#nomTal").innerHTML = c && (c.revealed || !C.draft.hideTalent) ? talentHTML(c.talent) : `<small>素質</small><b>？？？</b>`;
  }
  const TAL_COL = ["#d9e2f5", "#3d8bff", "#2fd47a", "#ff3b4a", "#ffd34d", "#ff5ec8"];
  const talentHTML = (t) => `<small>素質</small><span class="horyu c${t + 1}"></span><b style="color:${TAL_COL[t]}">${esc(C.talent.names[t])}</b>`;
  function spinStat(i) { const w = $("#sw" + i); let h = ""; for (let k = 0; k < 6; k++) h += randGradeCell(); w.querySelector(".strip").innerHTML = h + h; w.className = "win spin"; }
  function stopStat(c, i) { const w = $("#sw" + i), v = c.vals[i], t = E.gradeTier(v); w.className = "win"; w.querySelector(".strip").innerHTML = cell(t, E.gradeOf(v)[1], "land"); S.stop(t); }

  /* =================== 候補者を選ぶ（あなたの番） =================== */
  let resolver = null;
  function playerChoose(label) {
    G.waiting = true; G.label = label;
    paintCands();
    marq(`あなたの番！ ${label}を下の候補者から選んでね`);
    S.yokoku(2);
    return new Promise((res) => (resolver = res));
  }
  async function onPick(id) {
    if (!G || !G.waiting) return;
    const c = G.pool.find((x) => x.id === id);
    if (!c || c.taken >= 0) return;
    const v = await modal(`<p>${esc(G.label)}</p><h2>${esc(c.name)}</h2>
      <p>${ptag(c.part)} ${esc(c.uni)} ${gradeName[c.grade]}${c.star ? ' <span class="startag">目玉</span>' : ""}</p>${g6(c)}<p class="note">「${esc(c.profile)}」</p>
      <div class="row2"><button class="btn ghost" type="button" data-v="no">やめる</button><button class="btn" type="button" data-v="yes">指名する</button></div>`);
    if (v !== "yes" || !G.waiting) return;
    G.waiting = false;
    paintCands();
    const r = resolver; resolver = null; r && r(c);
  }

  /* =================== ドラフトの進行 =================== */
  function assign(ti, c) {
    const t = G.teams[ti];
    c.taken = ti; t.members.push(c);
    if (t.me) { c.revealed = true; if (!G.first) G.first = c; if (c.star) G.counts.star++; if (c.vals.some((v) => v >= 90)) G.counts.sRank++; }
  }
  const candText = (c) => `${c.name}（${P(c.part).name}・${c.uni}${gradeName[c.grade]}）`;
  async function runDraft() {
    await sleep(500);
    await orderRoulette();
    // ---- 1巡目：同時入札 ----
    G.round = 1; paintDraft();
    let open = G.teams.map((_, i) => i), rebid = false;
    while (open.length) {
      const label = rebid ? C.words.rebid : C.words.round1;
      const bids = new Map();
      for (const t of open) if (t !== 0) bids.set(t, E.cpuChoose(G.teams[t], G.pool, G.size, G.hard));
      if (open.includes(0)) {
        lcdShow(label, 5, "small", 1300); S.yokoku(3);
        setNominee(null, label);
        bids.set(0, await playerChoose(label));
      }
      // 発表
      const groups = new Map();
      for (const t of G.order) if (bids.has(t)) { const c = bids.get(t); (groups.get(c) || groups.set(c, []).get(c)).push(t); }
      await announce(label, bids, groups);
      const lost = [];
      // 自分の入っているくじを最後にする
      const entries = [...groups.entries()].sort((a, b) => a[1].includes(0) - b[1].includes(0));
      for (const [c, ts] of entries) {
        let w;
        if (ts.length === 1) w = ts[0];
        else if (ts.includes(0)) w = await lottery(c, ts);
        else { w = E.pick(ts); dlog(label, `${candText(c)}は${ts.length}バンドが競合。${G.teams[w].name}が交渉権`); }
        assign(w, c);
        ts.forEach((t) => t !== w && lost.push(t));
        if (w === 0) { await revealPick(c, label); }
        else if (ts.length === 1) dlog(label, `${G.teams[w].name} → ${candText(c)}`);
        paintDraft();
      }
      if (lost.includes(0)) { G.counts.kujiLose++; }
      open = lost; rebid = true;
    }
    // ---- 2巡目から：折り返し順 ----
    for (let r = 2; r <= G.size; r++) {
      G.round = r; paintDraft();
      const seq = r % 2 === 0 ? G.order : [...G.order].reverse();
      const label = `第${r}巡 選択希望選手`;
      lcdShow(`第${r}巡`, r === G.size ? 5 : 3, "", 1000); S.yokoku(2); await sleep(900);
      for (const t of seq) {
        if (t === 0) {
          setNominee(null, label);
          const c = await playerChoose(label);
          assign(0, c); paintDraft();
          await revealPick(c, label);
        } else {
          const c = E.cpuChoose(G.teams[t], G.pool, G.size, G.hard);
          assign(t, c); S.tick();
          marq(`第${r}巡　${G.teams[t].name}：${candText(c)}`);
          dlog(`第${r}巡`, `${G.teams[t].name} → ${candText(c)}`);
          paintDraft();
          await sleep(650);
        }
      }
    }
    await draftEnd();
  }

  /* =================== くじ引きモード =================== */
  async function runKujiDraft() {
    await sleep(500);
    await orderRoulette();
    for (let r = 1; r <= G.size; r++) {
      G.round = r; paintDraft();
      const seq = r % 2 === 1 ? G.order : [...G.order].reverse();
      const label = C.words.kujiRound.replace("{n}", r);
      lcdShow(`第${r}巡`, r === G.size ? 5 : 3, "", 1000); S.yokoku(2); await sleep(900);
      for (const t of seq) {
        if (t === 0) {
          setNominee(null, label);
          const c = await kujiPick(label);
          assign(0, c); paintDraft();
          await revealPick(c, label);
        } else {
          const c = E.randomChoose(G.teams[t], G.pool, G.size);
          assign(t, c); S.tick();
          marq(`第${r}巡　${G.teams[t].name}：${candText(c)}`);
          dlog(`第${r}巡`, `${G.teams[t].name}（くじ）→ ${candText(c)}`);
          paintDraft();
          await sleep(550);
        }
      }
    }
    await draftEnd();
  }
  // 封筒を1つ選ぶ。色は期待度（能力が高いほど金・虹になりやすい。ガセもある）
  async function kujiPick(label) {
    const K = C.kujiMode, opts = E.envelopes(me(), G.pool, G.size, K.envelopes);
    const col = opts.map((c) => { const q = E.avg(c) + E.gauss() * K.colorNoise; return q >= K.rbLine ? "c-rb" : q >= K.goldLine ? "c-gold" : ""; });
    marq(`あなたの番！ ${label}。封筒を1つ選んでね`);
    S.yokoku(col.includes("c-rb") ? 5 : col.includes("c-gold") ? 3 : 2);
    modalShow(`<p>${esc(label)}</p><h2>どの封筒にする？</h2><p class="kujinote">${esc(K.note)}（金・虹の封筒は期待度アップ）</p>
      <div class="kujis" id="envs">${opts.map((_, i) => `<button type="button" class="kuji ${col[i]}" data-k="${i}"><span>？</span></button>`).join("")}</div><div id="kujiEnd"></div>`);
    if (col.includes("c-rb")) { strobe(RAINBOW, 3, 60); }
    const k = await new Promise((res) => $("#envs").addEventListener("click", (e) => { const b = e.target.closest(".kuji"); if (b) res(+b.dataset.k); }));
    const envs = [...$$("#envs .kuji")];
    envs.forEach((b) => (b.disabled = true));
    envs[k].classList.add("mine"); envs[k].querySelector("span").textContent = "あなた";
    if (col[k] === "c-rb") G.counts.rbEnv++;
    S.roll(); await sleep(900);
    // ほかの封筒の中身を見せる（自分の封筒は、このあとの演出で発表）
    $("#kujiEnd").innerHTML = `<p class="kujinote">${esc(K.others)}</p><ul class="ordlist" id="envOthers"></ul>`;
    for (let i = 0; i < opts.length; i++) {
      if (i === k) continue;
      const c = opts[i], [, g, gc] = avgGrade(c);
      envs[i].classList.add("lose"); envs[i].querySelector("span").textContent = g;
      $("#envOthers").insertAdjacentHTML("beforeend", `<li>${ptag(c.part)}${esc(c.name)}${c.star ? ' <span class="startag">目玉</span>' : ""}<span class="bid" style="color:${gc}">総合 ${g}</span></li>`);
      S.tick(); await sleep(300);
    }
    $("#kujiEnd").insertAdjacentHTML("beforeend", `<button class="btn" type="button" data-v="1">自分の封筒を開ける</button>`);
    await modalWait();
    return opts[k];
  }

  // 指名順ルーレット
  async function orderRoulette() {
    G.order = E.shuffle(G.teams.map((_, i) => i));
    const mine = G.order.indexOf(0) + 1, n = G.teams.length;
    modalShow(`<p>${esc(C.words.order)}</p><h2>あなたの指名順は？</h2><div class="ordbox" id="ordbox"><span class="mt ordnum" id="ordnum" data-t="？">？</span></div>
      <p class="note">2巡目からはこの順番で指名する（3巡目は逆順）</p><button class="btn" type="button" id="ordBtn">ルーレットを回す</button>`);
    await new Promise((r) => $("#ordBtn").addEventListener("click", r, { once: true }));
    $("#ordBtn").disabled = true; $("#ordBtn").textContent = "回転中…";
    S.press(); S.jaraStart();
    const box = $("#ordbox"), num = $("#ordnum");
    box.classList.add("spin");
    let k = 0;
    const setN = (v) => { num.textContent = v; num.dataset.t = v; };
    for (let i = 0; i < 26; i++) { setN((k++ % n) + 1); S.tick(); await sleep(50 + i * 6); }
    if (mine === 1) { box.classList.add("reach"); S.reach(5); strobe(["#ff2a2a", "#ffffff"], 4, 60); for (let i = 0; i < 6; i++) { setN((k++ % n) + 1); await sleep(220); } box.classList.remove("reach"); }
    box.classList.remove("spin"); setN(mine);
    S.jaraStop(); S.stop(mine === 1 ? 5 : 3);
    if (mine === 1) { strobe(GOLD, 5); S.party(5); } else S.good();
    await sleep(500);
    $("#mbox").insertAdjacentHTML("beforeend", `<ul class="ordlist">${G.order.map((t, i) => `<li class="${t === 0 ? "me" : ""}"><b>${i + 1}</b>${esc(teamLabel(G.teams[t]))}<span class="bid">${esc(G.teams[t].uni)}</span></li>`).join("")}</ul><button class="btn" type="button" data-v="1">ドラフト開始！</button>`);
    $("#ordBtn").remove();
    await modalWait();
    dlog("指名順", G.order.map((t, i) => `${i + 1}.${G.teams[t].me ? "あなた" : G.teams[t].name}`).join("　"));
    paintDraft();
  }

  // 1巡目の発表（順番に名前が読み上げられる）
  async function announce(label, bids, groups) {
    const list = G.order.filter((t) => bids.has(t));
    modalShow(`<p>${esc(label)}</p><h2>指名発表</h2><ul class="ordlist">${list.map((t) => `<li class="${t === 0 ? "me" : ""}" id="an${t}"><b>${G.order.indexOf(t) + 1}</b>${esc(teamLabel(G.teams[t]))}<span class="bid">…</span></li>`).join("")}</ul><div id="anBtn"></div>`);
    S.roll(); await sleep(700);
    for (const t of list) {
      const c = bids.get(t), el = $("#an" + t + " .bid");
      el.innerHTML = `${ptag(c.part)} ${esc(c.name)}`;
      S.stop(c.star ? 4 : 2); if (c.star) flash("#ffe066");
      await sleep(t === 0 ? 700 : 480);
    }
    let mineConflict = false;
    for (const [c, ts] of groups) if (ts.length > 1) ts.forEach((t) => { $("#an" + t + " .bid").classList.add("cf"); if (t === 0) mineConflict = true; });
    const nConf = [...groups.values()].filter((ts) => ts.length > 1).length;
    if (nConf) { S.yokoku(mineConflict ? 5 : 3); strobe(["#ff2a2a", "#ffe066"], mineConflict ? 5 : 2, 60); }
    $("#anBtn").outerHTML = `${nConf ? `<p class="kujinote" style="color:#ff8a8a">${esc(C.words.conflict)} ${mineConflict ? "あなたの指名にほかのバンドが重なった！" : "ほかのバンドどうしで競合"}</p>` : '<p class="kujinote">競合なし！ 全員が単独指名</p>'}<button class="btn" type="button" data-v="1">${nConf ? "抽選へ" : "次へ"}</button>`;
    await modalWait();
  }

  // くじ引き（自分が入っている競合）
  async function lottery(c, ts) {
    let w = E.pick(ts);
    const n = ts.length, others = ts.filter((t) => t !== 0);
    lcdShow(C.words.conflict, 4, "", 1200); S.yokoku(4); shake();
    modalShow(`<p>${esc(C.words.conflict)} ${n}バンドが指名</p><h2>${esc(c.name)}</h2><p>${ptag(c.part)} ${esc(c.uni)} ${gradeName[c.grade]}</p>
      <p class="kujinote">封筒を1つ選んでね（当たりは1枚）</p><div class="kujis" id="envs">${ts.map((_, i) => `<button type="button" class="kuji" data-k="${i}"><span>？</span></button>`).join("")}</div><div id="kujiEnd"></div>`);
    const k = await new Promise((res) => $("#envs").addEventListener("click", (e) => { const b = e.target.closest(".kuji"); if (b) res(+b.dataset.k); }));
    const envs = [...$$("#envs .kuji")];
    envs.forEach((b) => (b.disabled = true));
    envs[k].classList.add("mine"); envs[k].querySelector("span").textContent = "あなた";
    // 残りの封筒をCPUが取る
    const owner = [];
    let oi = 0;
    envs.forEach((b, i) => { owner[i] = i === k ? 0 : others[oi++]; });
    for (let i = 0; i < envs.length; i++) if (i !== k) { envs[i].querySelector("span").textContent = G.teams[owner[i]].name.split(" ")[0]; S.tick(); await sleep(250); }
    S.roll(); await sleep(900);
    // 予告（自分が当たりのときほどアツい。ガセもある）
    const winMine = w === 0;
    const lv = winMine ? (Math.random() < 0.5 ? 5 : 4) : Math.random() < 0.2 ? 4 : 0;
    if (lv) { S.yokoku(lv); strobe(lv >= 5 ? GOLD : ["#ff2a2a", "#ffe066"], 3, 60); await sleep(500); }
    S.jaraStart(); await sleep(1100); S.jaraStop();
    const open = (winner) => envs.forEach((b, i) => { b.classList.remove("mine", "win", "lose"); b.classList.add(owner[i] === winner ? "win" : "lose"); });
    open(w);
    if (!winMine && Math.random() < C.draft.lotteryReviveP) {
      // 外れ…と見せて逆転
      S.bad(); $("#kujiEnd").innerHTML = `<p class="kujinote">${esc(C.words.lose)}</p>`; await sleep(1200);
      $("#mbox").classList.add("shake-xl"); S.die(); flash("#000"); await sleep(600); $("#mbox").classList.remove("shake-xl");
      S.reach(6); strobe(RAINBOW, 6, 60);
      $("#kujiEnd").innerHTML = `<p class="kujinote" style="color:#ffe27a">${esc(C.words.revive)}</p>`; await sleep(1300);
      w = 0; G.counts.kujiRevive++; open(0);
    }
    if (w === 0) {
      G.counts.kujiWin++;
      S.party(6); strobe(RAINBOW, 8); party(6); vib([200, 80, 200]);
      $("#kujiEnd").innerHTML = `<p class="kujinote" style="color:#7dffb0;font-size:20px">${esc(C.words.win)}</p><button class="btn" type="button" data-v="1">次へ</button>`;
      dlog("抽選", `${n}バンド競合の${candText(c)}、あなたが交渉権を獲得！`);
    } else {
      S.bad();
      $("#kujiEnd").innerHTML = `<p class="kujinote">${esc(C.words.lose)} ${esc(G.teams[w].name)}が交渉権</p><button class="btn ghost" type="button" data-v="1">外れ1位を選ぶ</button>`;
      dlog("抽選", `${candText(c)}は${G.teams[w].name}が交渉権。あなたは外れ…`);
    }
    await modalWait();
    if (w === 0) { word(C.words.win.replace(/！/g, ""), 6); rays("rb"); setTimeout(() => rays(""), 1800); }
    return w;
  }

  // 自分が指名した人の能力を明かす（パチンコ演出）
  async function revealPick(c, label) {
    const q = E.avg(c), qt = q >= 75 ? 6 : q >= 68 ? 5 : q >= 62 ? 4 : q >= 56 ? 3 : 2;
    const lv = yokokuLv(qt);
    setNominee(Object.assign({}, c, { revealed: false }), label);
    $("#nomName").textContent = "？？？"; $("#nomSub").innerHTML = ""; $("#nomProf").textContent = "";
    $("#nomTal").innerHTML = `<small>素質</small><b>？？？</b>`;
    window.scrollTo({ top: 0, behavior: fast ? "auto" : "smooth" });
    marq(`${label}、発表！`);
    await horyu(lv);
    S.press(); S.jaraStart(); rays("on"); cabEl().classList.add("spinning");
    const hid = C.draft.hideCount ? c.hidden.slice() : [];
    for (let i = 0; i < 6; i++) if (hid.includes(i)) spinStat(i);
    if (lv) {
      if (lv >= 5 && Math.random() < 0.5) swarm(lv >= 6 ? 70 : 40, lv >= 6);
      if (lv >= 4 && Math.random() < 0.5) await stepUp(lv);
      S.yokoku(lv); vib(lv >= 4 ? [50, 30, 50] : 30);
      if (lv >= 4) { rays(lv >= 6 ? "rb" : "hot"); strobe(lv >= 6 ? RAINBOW : ["#ff2a2a", "#ffe066"], 3, 60); }
      word(C.yokoku[lv], Math.min(6, lv + 1)); await sleep(900);
    } else await sleep(400);
    // 名前の発表
    $("#nomName").textContent = c.name;
    $("#nomSub").innerHTML = `${ptag(c.part)} ${esc(c.uni)} ${gradeName[c.grade]}${c.star ? ' <span class="startag">目玉</span>' : ""}`;
    $("#nomProf").textContent = `「${c.profile}」`;
    flash(c.star ? "#ffe066" : "#9cc8ff"); S.stop(3);
    await sleep(500);
    // 隠れていた能力：低い順に止める。B以上はリーチ
    const order = hid.sort((a, b) => c.vals[a] - c.vals[b]);
    let pushed = false, bestT = 0;
    for (const i of order) {
      const t = E.gradeTier(c.vals[i]), w = $("#sw" + i);
      bestT = Math.max(bestT, t);
      if (t >= 4) {
        cabEl().classList.add("hot"); w.classList.add("slow", "reach"); if (t >= 6) w.classList.add("r6");
        rays(t >= 6 ? "rb" : "hot"); S.reach(t); strobe(t >= 6 ? RAINBOW : ["#ff2a2a", "#ffffff"], 4, 60);
        if (t >= 5) cutIn(t, C.cutIn[t >= 6 ? 6 : 5]); else if (Math.random() < 0.3) cutIn(4, C.cutIn[4]);
        await sleep(600 + t * 120);
        if (t >= 5 && !pushed && Math.random() < (t >= 6 ? 0.8 : 0.45)) { pushed = true; await pushButton(t); }
        if (Math.random() < 0.15) await reviveStat(c, i);
        else { stopStat(c, i); if (t >= 5) { strobe(t >= 6 ? RAINBOW : GOLD, 5); shake(true); } }
        cabEl().classList.remove("hot");
      } else { stopStat(c, i); }
      await sleep(320);
    }
    S.jaraStop(); rays(""); cabEl().classList.remove("spinning");
    if (bestT >= 6) yakumono();
    if (bestT >= 5) { party(bestT); S.party(bestT); word(bestT >= 6 ? "S能力 判明！！" : "A能力 判明！", bestT); await sleep(1100); }
    // 素質
    if (C.draft.hideTalent) {
      lcdShow("素質は…", 3, "small", 900); S.roll(); await sleep(800);
      const tal = c.talent, el = $("#nomTal");
      el.innerHTML = `<small>素質</small><span class="horyu" id="talBall"></span><b>？？？</b>`;
      const ball = $("#talBall");
      for (let k = 1; k <= tal + 1; k++) { ball.className = "horyu c" + k + " pop"; if (AC()) { const t = ac.currentTime; tone("square", 600 + k * 200, 2200, t, 0.15, 0.08); } await sleep(320); }
      el.innerHTML = talentHTML(tal);
      if (tal >= 4) { strobe(tal >= 5 ? RAINBOW : GOLD, 6); party(tal >= 5 ? 6 : 5); S.party(tal >= 5 ? 6 : 5); word(C.talent.names[tal], tal >= 5 ? 6 : 5); await sleep(1300); }
      else if (tal >= 3) { S.good(); word(C.talent.names[tal], 4); await sleep(900); }
      else S.small(2);
    }
    c.revealed = true;
    paintSlots(c); paintCands();
    dlog(label, `あなた → ${candText(c)}　素質：${C.talent.names[c.talent]}`);
    marq(`${c.name}を指名！ バンド力 ${Math.round(E.power(me().members, G.size).P * 10) / 10}`);
    await sleep(500);
  }
  // 復活：低いランクで止めて見せてから、本当のランクへ
  async function reviveStat(c, i) {
    const t = E.gradeTier(c.vals[i]), w = $("#sw" + i), lcd = lcdEl();
    const fake = ["E", "F", "D"][rnd(0, 2)];
    w.className = "win"; w.querySelector(".strip").innerHTML = cell(E.gradeTier(C.grades.find((g) => g[1] === fake)[0]), fake, "land"); S.stop(1);
    rays(""); cabEl().classList.remove("hot");
    await sleep(650);
    w.classList.add("dying"); S.die(); lcd.classList.add("blackout"); await sleep(700);
    lcd.classList.remove("blackout");
    S.reach(t); lcdShow("復活！！", t, "", 1100);
    cabEl().classList.add("hot"); w.className = "win spin slow reach" + (t >= 6 ? " r6" : "");
    w.querySelector(".strip").innerHTML = [...Array(6)].map(randGradeCell).join("").repeat(2);
    await sleep(900);
    stopStat(c, i);
    strobe(t >= 6 ? RAINBOW : t >= 5 ? GOLD : ["#ff2a2a", "#ffffff"], t >= 5 ? 8 : 4); shake(true); rays(t >= 5 ? "rb" : "hot");
    await sleep(500);
  }

  // ドラフト終了
  async function draftEnd() {
    G.round = 0; paintDraft();
    const T = me(), bal = E.balance(T.members, G.size);
    const ps = G.teams.map((t, i) => ({ i, p: E.power(t.members, G.size).P })).sort((a, b) => b.p - a.p);
    const myRank = ps.findIndex((x) => x.i === 0) + 1, myP = E.power(T.members, G.size).P;
    if (bal.off.length === 0 && bal.empty.length === 0) G.counts.balance = 1;
    lcdShow(C.words.draftEnd, myRank === 1 ? 6 : 5, "small", 1400);
    if (myRank === 1) { party(6); S.party(6); strobe(RAINBOW, 6); } else { S.party(5); party(5); }
    await sleep(900);
    await modal(`<p>${esc(C.regions[G.region].name)}ドラフト会議</p><h2>${esc(C.words.draftEnd)}</h2>
      <p>あなたのバンド「${esc(T.name)}」のバンド力は <b style="color:#ffe27a">${Math.round(myP * 10) / 10}</b>（${G.teams.length}バンド中 ${myRank}位）</p>
      <ul class="ordlist">${ps.map((x, k) => `<li class="${x.i === 0 ? "me" : ""}"><b>${k + 1}</b>${esc(teamLabel(G.teams[x.i]))}<span class="bid">${Math.round(x.p * 10) / 10}</span></li>`).join("")}</ul>
      <p class="note">${bal.off.length || bal.empty.length ? "パート違い：" + bal.off.map((o) => `${o.who.name}（${P(o.who.part).name}→${o.slot}）`).join("、") : "全員が本職のパート！ バランスばっちり"}</p>
      <button class="btn" data-v="1" type="button">合宿へ</button>`);
    dlog("ドラフト終了", `バンド力 ${Math.round(myP * 10) / 10}（${G.teams.length}バンド中 ${myRank}位）`);
    startSeason();
  }

  /* =================== 合宿と大会 =================== */
  function startSeason() {
    CAB = "#cab2";
    G.phase = 0; G.stage = 0;
    const T = me();
    $("#log").innerHTML = "";
    log("ドラフト", `「${T.name}」結成。1位指名は${G.first ? G.first.name : "-"}`);
    buildReels(); paintPlay();
    show("play");
    marq(`${C.regions[G.region].name}ドラフトで組んだ「${T.name}」、始動！ まずは${C.timeline[0].name}。`);
    $("#spin").disabled = false;
  }
  const log = (t, text) => $("#log").insertAdjacentHTML("afterbegin", `<li><span class="t">${esc(t)}</span>${esc(text)}</li>`);
  function buildReels() {
    const ms = me().members;
    $("#reels").className = "reels" + (ms.length === 7 ? " mem7" : "");
    $("#reels").innerHTML = ms.map((m, i) => `<div class="reel"><div class="plate" id="pl${i}"><span class="nm">${ptag(m.part)} ${esc(shortName(m))}</span><span class="gr sm"></span><span class="v"></span></div><div class="win" id="w${i}"><div class="strip">${cell(0, "+?")}</div></div></div>`).join("");
    ms.forEach((_, i) => paintPlate(i, false));
  }
  function paintPlate(i, anim) {
    const m = me().members[i], v = Math.round(E.avg(m)), [, g, c] = E.gradeOf(v), pl = $("#pl" + i), gr = pl.querySelector(".gr"), old = gr.textContent;
    gr.textContent = g; gr.style.color = c; pl.querySelector(".v").textContent = v;
    if (anim && old && old !== g) { retrig(pl, "up"); S.up(); }
  }
  const pctTop = (p) => Math.max(0.1, +((1 - p) * 100).toFixed(1));
  function paintPlay() {
    const T = me(), ph = C.timeline[Math.min(G.phase, C.timeline.length - 1)], done = G.phase >= C.timeline.length;
    const Pw = E.power(T.members, G.size).P, p = E.percentile(Pw, G.stage, G.kuji);
    $("#yr2").textContent = done ? "シーズン終了" : ph.type === "train" ? ph.name : C.contests[ph.key].name;
    $("#env2").textContent = `${C.regions[G.region].name}／${G.size}人編成${G.kuji ? "／" + C.kujiMode.name : ""}／「${T.name}」`;
    $("#ttl").textContent = done ? "" : ph.type === "train" ? `${ph.name}（${ph.when}）の成長` : `${C.contests[ph.key].full}`;
    $("#tot2").textContent = Math.round(Pw * 10) / 10;
    $("#rank2").textContent = `上位${pctTop(p)}%`;
    $("#rankR2").textContent = G.kuji ? `${C.kujiMode.name}組` : `${C.regions[G.region].name}ドラフト組`;
    $("#role2").textContent = ph.type === "train" ? "合宿" : "大会";
    // 1年の流れのランプ
    $("#rail2").innerHTML = C.timeline.map((x, i) => `<div class="grp" style="flex:1"><div class="lamps"><i class="lamp${i === G.phase ? " now" : ""}"${G.lamps && G.lamps[i] != null ? ` data-t="${G.lamps[i]}"` : ""}></i></div><small>${esc(x.type === "train" ? x.when : C.contests[x.key].name)}</small></div>`).join("");
    paintGoal(); paintMems();
  }
  function paintMems() {
    const T = me(), bal = E.balance(T.members, G.size), slots = C.slots[G.size];
    const slotOf = {}; bal.assign.forEach((i, s) => { if (i >= 0) slotOf[i] = slots[s].name; });
    $("#mems").innerHTML = T.members.map((m, i) => {
      const [, g, c] = avgGrade(m);
      return `<div class="mem">${ptag(m.part)}<span class="who">${esc(m.name)}<small>${esc(m.uni)} ${gradeName[m.grade]}・${esc(slotOf[i] || "")}担当</small></span><span class="av" style="color:${c}">${g}</span>${g6(m, true)}<span class="tl">素質：${esc(C.talent.names[m.talent])}　「${esc(m.profile)}」</span></div>`;
    }).join("");
    $("#bal").innerHTML = bal.off.length ? bal.off.map((o) => `<li>⚠ ${esc(o.who.name)}は本来${esc(P(o.who.part).name)}。${esc(o.slot)}を担当中（力が少し落ちる）</li>`).join("") : "<li>✔ 全員が本職のパートを担当</li>";
  }
  function paintGoal() {
    $("#goal").innerHTML = ["agp", "aks", "jaf"].map((k) => {
      const v = G.best[k], won = v === 4;
      return `<span class="cup${won ? " won" : ""}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v3h3v2a5 5 0 0 1-5 5h-.3A5 5 0 0 1 13 15.8V18h3v3H8v-3h3v-2.2A5 5 0 0 1 8.3 13H8a5 5 0 0 1-5-5V6h3zM5 8a3 3 0 0 0 1 2.2V8zm14 0h-1v2.2A3 3 0 0 0 19 8z"/></svg><b>${esc(C.contests[k].name)}</b><small>${won ? "優勝" : v < 0 ? "まだ" : esc(C.places[v])}</small></span>`;
    }).join("");
  }
  const randCell = () => { const t = [0, 1, 1, 1, 2, 2, 3, 3, 4, 5, 6][rnd(0, 10)]; return cell(t, "+" + rnd(C.train.min[t], C.train.max[t])); };
  function startSpin(i) { const w = $("#w" + i); let h = ""; for (let k = 0; k < 6; k++) h += randCell(); w.querySelector(".strip").innerHTML = h + h; w.className = "win spin"; }
  function stopReel(i, t, g) { const w = $("#w" + i); w.className = "win"; w.querySelector(".strip").innerHTML = cell(t, "+" + g, "land"); S.stop(t); }
  async function reviveSeq(i, t, g, fromZero) {
    const fakeT = fromZero ? 0 : Math.max(1, t - 2 - Math.floor(Math.random() * 2));
    const fakeG = fromZero ? 0 : C.train.min[fakeT] + Math.floor(Math.random() * (C.train.max[fakeT] - C.train.min[fakeT] + 1));
    const w = $("#w" + i), lcd = lcdEl();
    stopReel(i, fakeT, fakeG); rays(""); cabEl().classList.remove("hot");
    await sleep(650);
    w.classList.add("dying"); S.die(); lcd.classList.add("blackout"); await sleep(700);
    lcd.classList.remove("blackout");
    S.reach(t); lcdShow(fromZero ? "＋0から復活！" : "復活！！", t, "", 1100);
    cabEl().classList.add("hot"); w.className = "win spin slow reach" + (t >= 6 ? " r6" : "");
    w.querySelector(".strip").innerHTML = [...Array(6)].map(randCell).join("").repeat(2);
    await sleep(900);
    stopReel(i, t, g); cabEl().classList.remove("hot");
    strobe(t >= 6 ? RAINBOW : t >= 5 ? GOLD : ["#ff2a2a", "#ffffff"], t >= 5 ? 8 : 4); shake(true); rays(t >= 5 ? "rb" : "hot");
    await sleep(500);
  }
  async function giji(count, n) {
    for (let k = 2; k <= count; k++) {
      await sleep(450);
      for (let i = 0; i < n; i++) { const w = $("#w" + i); w.className = "win"; w.querySelector(".strip").innerHTML = cell(0, "?", "land"); }
      S.stop(4); vib(40); await sleep(380);
      lcdShow(`擬似${k}`, k >= 3 ? 6 : 5, "", 900); strobe(k >= 3 ? RAINBOW : GOLD, 3, 60); shake(); S.yokoku(k >= 3 ? 6 : 4);
      for (let i = 0; i < n; i++) startSpin(i);
      await sleep(800);
    }
  }

  async function spinTurn() {
    if (busy || !G || G.phase >= C.timeline.length) return;
    const ph = C.timeline[G.phase];
    if (ph.type !== "train") return;
    busy = true; $("#spin").disabled = true; AC();
    const ms = me().members, n = ms.length;
    const before = E.power(ms, G.size).P;
    const o = E.trainBand(ms, G.hard), tiers = o.res.map((r) => r.tier), gains = o.res.map((r) => r.gain);
    const bloom = !o.freeze && tiers.every((t) => t >= 4);
    const revive = !o.freeze && Math.random() < 0.33 ? tiers.indexOf(6) : -1;
    const lv = o.freeze ? 0 : yokokuLv(o.best);
    await horyu(lv);
    S.press(); S.jaraStart(); rays("on"); cabEl().classList.add("spinning");
    for (let i = 0; i < n; i++) startSpin(i);
    if (o.freeze) {
      lcdEl().classList.add("blackout"); S.die(); await sleep(1300);
      lcdEl().classList.remove("blackout"); cabEl().classList.add("hot"); rays("rb"); S.yokoku(6); word("フリーズ", 6); await sleep(1200);
      for (let i = 0; i < n; i++) { stopReel(i, 6, gains[i]); await sleep(120); }
      strobe(RAINBOW, 10); shake(true); party(6); S.party(6); word("全員 虹！", 6); await sleep(1400);
      G.counts.freeze++;
    } else {
      if (lv) {
        if (lv >= 5 && Math.random() < 0.5) swarm(lv >= 6 ? 70 : 40, lv >= 6);
        if (lv >= 4 && Math.random() < 0.6) await stepUp(lv);
        S.yokoku(lv); vib(lv >= 4 ? [50, 30, 50] : 30);
        if (lv >= 4) { rays(lv >= 6 ? "rb" : "hot"); strobe(lv >= 6 ? RAINBOW : ["#ff2a2a", "#ffe066"], 3, 60); }
        word(C.yokoku[lv], Math.min(6, lv + 1)); await sleep(900);
      } else await sleep(500);
      if (o.best >= 5 && Math.random() < 0.25) await giji(o.best >= 6 || bloom ? 3 : 2, n);
      else if (o.best === 4 && Math.random() < 0.04) await giji(2, n);
      const idx = [...Array(n).keys()];
      const norm = idx.filter((i) => tiers[i] < 4);
      const reach = idx.filter((i) => tiers[i] >= 4).sort((a, b) => tiers[a] - tiers[b]);
      for (const i of norm) { stopReel(i, tiers[i], gains[i]); await sleep(200); }
      let pushed = false;
      for (const i of reach) {
        const t = tiers[i], w = $("#w" + i);
        cabEl().classList.add("hot"); w.classList.add("slow", "reach"); if (t >= 6) w.classList.add("r6");
        rays(t >= 6 ? "rb" : "hot"); S.reach(t); strobe(t >= 6 ? RAINBOW : ["#ff2a2a", "#ffffff"], 4, 60);
        if (t >= 5) cutIn(t, `${shortName(ms[i])}、覚醒`);
        vib(t >= 5 ? [80, 40, 80] : 40);
        await sleep(700 + t * 140);
        if (t >= 5 && !pushed && Math.random() < (t >= 6 ? 0.8 : 0.45)) { pushed = true; await pushButton(t); }
        if (i === revive) await reviveSeq(i, t, gains[i], true);
        else if (Math.random() < 0.15) await reviveSeq(i, t, gains[i], false);
        else { stopReel(i, t, gains[i]); if (t >= 5) { strobe(t >= 6 ? RAINBOW : GOLD, t >= 6 ? 8 : 5); shake(true); rays("rb"); } }
        cabEl().classList.remove("hot"); await sleep(250);
      }
      if (bloom) { word("全員覚醒", 6); strobe(RAINBOW, 8); shake(true); G.counts.bloom++; }
      if (o.best >= 6 && Math.random() < 0.6) yakumono();
      if (o.best >= 5) { vib(o.best >= 6 ? [200, 80, 200, 80, 400] : [150, 60, 150]); cabEl().classList.add("win"); party(o.best); S.party(o.best); word(o.best >= 6 ? "虹 大当たり！！" : "金 大当たり！", o.best); await sleep(1200); cabEl().classList.remove("win"); } else S.small(o.best);
    }
    S.jaraStop(); rays("");
    cabEl().classList.remove("hot", "spinning");
    o.res.forEach((r, i) => E.applyGain(ms[i], r.gain));
    G.stage++;
    G.lamps = G.lamps || [];
    G.lamps[G.phase] = o.best;
    for (let i = 0; i < n; i++) paintPlate(i, true);
    const after = E.power(ms, G.size).P, top = gains.indexOf(Math.max(...gains));
    log(ph.name, `バンド力 ${Math.round(before * 10) / 10} → ${Math.round(after * 10) / 10}（いちばん伸びたのは${ms[top].name} +${gains[top]}）`);
    marq(`${ph.name}でバンド力 +${Math.round((after - before) * 10) / 10}`);
    G.phase++;
    paintPlay();
    countUp(before, after);
    await sleep(700);
    // 次が大会なら、そのまま大会へ
    while (G.phase < C.timeline.length && C.timeline[G.phase].type === "contest") {
      await cup(C.timeline[G.phase].key);
      G.phase++;
      paintPlay();
    }
    busy = false;
    if (G.phase >= C.timeline.length) return finish();
    const nx = C.timeline[G.phase];
    $("#ttl").textContent = `${nx.name}（${nx.when}）の成長`;
    $("#spin").disabled = false;
  }
  function countUp(from, to) {
    const el = $("#tot2"), t0 = performance.now(), d = fast ? 250 : 700;
    (function f(nw) { const k = Math.min(1, (nw - t0) / d); el.textContent = (Math.round((from + (to - from) * (1 - Math.pow(1 - k, 3))) * 10) / 10).toFixed(1); if (k < 1) requestAnimationFrame(f); })(t0);
  }

  // 敗者復活ルーレット
  async function roulette(win) {
    const R = C.revival, sym = R.symbols, pickS = () => sym[Math.floor(Math.random() * sym.length)];
    strobe(["#ff2a2a", "#ffe066"], 4, 60); S.yokoku(4);
    $("#rds").insertAdjacentHTML("afterend", `<div class="roulette" id="rlt"><p class="rlt-t">${esc(R.name)}！ 目がそろえば本選出場</p>
      <div class="rws"><div class="rw" id="rw0">？</div><div class="rw" id="rw1">？</div><div class="rw" id="rw2">？</div></div>
      <button class="btn" type="button" id="rltBtn">ルーレットを回す</button></div>`);
    await new Promise((res) => $("#rltBtn").addEventListener("click", res, { once: true }));
    $("#rltBtn").disabled = true; $("#rltBtn").textContent = "回転中…";
    const a = pickS();
    let goal;
    if (win) goal = [a, a, a];
    else if (Math.random() < 0.65) { let m; do { m = pickS(); } while (m === a); goal = [a, m, a]; }
    else { let b2, c2; do { b2 = pickS(); c2 = pickS(); } while (b2 === a && c2 === a); goal = [a, b2, c2]; if (goal[0] === goal[2]) goal[2] = sym.find((s) => s !== a); }
    S.press(); S.jaraStart();
    const els = [0, 1, 2].map((i) => $("#rw" + i)), timers = els.map((el) => setInterval(() => { el.textContent = pickS(); }, 60));
    els.forEach((el) => el.classList.add("spin"));
    const stopAt = async (i, ms) => { await sleep(ms); clearInterval(timers[i]); els[i].classList.remove("spin"); els[i].textContent = goal[i]; els[i].classList.add("land"); S.stop(goal[0] === goal[2] && i === 2 ? 4 : 2); };
    await stopAt(0, 900);
    await stopAt(2, 500);
    if (goal[0] === goal[2]) {
      els[1].classList.add("reach"); clearInterval(timers[1]); timers[1] = setInterval(() => { els[1].textContent = pickS(); }, 160);
      S.reach(5); strobe(["#ff2a2a", "#ffffff"], 4, 60); $("#rlt .rlt-t").textContent = "リーチ！！";
      await sleep(1800); els[1].classList.remove("reach");
    }
    await stopAt(1, 300);
    S.jaraStop();
    if (win) { els.forEach((el) => el.classList.add("hit")); strobe(RAINBOW, 8); party(6); S.party(6); $("#rlt .rlt-t").textContent = "そろった！ 敗者復活！！"; }
    else { S.bad(); $("#rlt .rlt-t").textContent = "そろわず…敗者復活ならず"; }
    await sleep(1300);
    $("#rlt").remove();
  }
  async function cup(key) {
    const r = E.contest(G.band, key, G.stage);
    const wonBefore = ["agp", "aks", "jaf"].filter((k) => G.best[k] === 4).length;
    $("#mbox").innerHTML = `<p>${esc(r.c.full)}</p><h2>${esc(r.c.name)} 開幕</h2><ul class="rounds" id="rds"></ul>`;
    $("#mbox").onclick = null;
    $("#modal").classList.add("on"); S.roll(); S.kira(8, 0.6); await sleep(900);
    for (const rd of r.rounds) {
      $("#rds").insertAdjacentHTML("beforeend", `<li${rd.revival ? ' class="rv"' : ""}><span>${esc(rd.n)}</span><span id="cur" class="drum" style="font-size:18px">…</span></li>`);
      if (rd.revival) await roulette(rd.win); else { S.roll(); await sleep(900); }
      const c = $("#cur"); c.removeAttribute("id");
      const ok = rd.win || rd.txt === "出場";
      c.className = ok ? "w" : "l"; c.textContent = rd.txt + (ok ? "！" : "");
      ok ? S.good() : S.bad();
      if (rd.revival) G.counts[rd.win ? "revival" : "revivalFail"]++;
      if (rd.win && rd.n === C.rounds[2]) { strobe(rd.txt === "優勝" ? RAINBOW : GOLD, 5); shake(true); }
      await sleep(450);
    }
    const pl = r.pl;
    G.best[key] = Math.max(G.best[key], pl);
    G.lamps = G.lamps || [];
    G.lamps[G.phase] = [0, 2, 3, 5, 6][pl];
    if (pl >= 3) { rays("rb"); party(pl === 4 ? 6 : 5); S.party(pl === 4 ? 6 : 5); word(pl === 4 ? `${r.c.name} 優勝！！` : `${r.c.name} 入賞！`, pl === 4 ? 6 : 5); setTimeout(() => rays(""), 2500); }
    else if (pl === 2) { S.kira(16, 1); flash("#ffe066"); }
    await modal(`<p>${esc(r.c.full)}</p><h2>${esc(r.c.name)} ${esc(r.place)}${pl === 4 ? "！！" : pl >= 2 ? "！" : ""}</h2><ul class="rounds">${r.rounds.map((x) => `<li><span>${esc(x.n)}</span><span class="${x.win || x.txt === "出場" ? "w" : "l"}">${esc(x.txt)}</span></li>`).join("")}</ul><p class="note">大会の時点で全国のバンドの上位${pctTop(r.pct)}%</p><button class="btn" data-v="1" type="button">次へ</button>`);
    log(`${r.c.name}`, `${r.c.full}：${r.rounds.some((x) => x.revival && x.win) ? "敗者復活から" : ""}${r.place}`);
    paintGoal();
    const wonNow = ["agp", "aks", "jaf"].filter((k) => G.best[k] === 4).length;
    if (wonNow > wonBefore) {
      if (wonNow === 3) { strobe(RAINBOW, 14); rays("rb"); shake(true); party(6); S.party(6); word("三冠達成！！", 6); log("三冠", "AGP・アカスパ・JAFの三冠を達成！"); await sleep(1800); }
      else { S.kira(20, 1.2); log(r.c.name, `優勝！ 三冠まであと${3 - wonNow}大会`); }
    }
    marq(`${r.c.name}：${r.place}`);
  }

  /* =================== 結果 =================== */
  function finish() {
    const r = E.result(G), b = G.best, pl = (v) => (v < 0 ? "出場なし" : C.places[v]);
    const TN = { n: "灰", r: "青", sr: "金", ssr: "虹", ur: "黒虹" };
    const cn = C.contests, T = me(), Pw = E.power(T.members, G.size).P, top = pctTop(E.percentile(Pw, G.stage, G.kuji));
    const won = ["agp", "aks", "jaf"].filter((k) => b[k] === 4).length;
    $("#frame").className = "result fr-" + r.tier;
    $("#rc").innerHTML = `<div class="tier">${TN[r.tier]}カード</div><h2>${esc(r.title)}</h2><div style="color:var(--sub);font-weight:700">${esc(G.name)}／「${esc(T.name)}」／${esc(C.regions[G.region].name)}・${G.size}人${G.kuji ? "・" + esc(C.kujiMode.name) : ""}</div>
      <div class="stats"><div><small>バンド力</small><b>${Math.round(Pw * 10) / 10}</b></div><div><small>全国のバンドで</small><b>上位${top}%</b></div>
      <div><small>ゴール（3大会優勝）</small><b>${won} / 3</b></div><div><small>1位指名</small><b style="font-size:16px">${esc(G.first ? G.first.name : "-")}</b></div></div>
      <ul class="mlist">${T.members.map((m) => { const [, g, c] = avgGrade(m); return `<li>${ptag(m.part)}${esc(m.name)}<small>${gradeName[m.grade]}・${esc(C.talent.names[m.talent])}</small><b style="color:${c}">${g}</b></li>`; }).join("")}</ul>
      <table class="cts"><tr><td>${esc(cn.agp.name)}（夏）</td><td>${pl(b.agp)}</td></tr><tr><td>${esc(cn.aks.name)}（冬）</td><td>${pl(b.aks)}</td></tr><tr><td>${esc(cn.jaf.name)}（春）</td><td>${pl(b.jaf)}</td></tr>
      ${G.kuji ? `<tr><td>指名のしかた</td><td>${esc(C.kujiMode.name)}（虹の封筒 ${G.counts.rbEnv}回）</td></tr>` : `<tr><td>くじ（当たり／外れ）</td><td>${G.counts.kujiWin}／${G.counts.kujiLose}回</td></tr>`}</table>`;
    G.shareVars = {
      称号: r.title, 方式: G.kuji ? `🎲${C.kujiMode.name}` : "", カード: TN[r.tier], 名前: G.name, バンド: T.name, 地方: C.regions[G.region].name, 人数: G.size,
      メンバー: T.members.map((m) => `${P(m.part).short} ${m.name}（${avgGrade(m)[1]}）`).join("\n"),
      "1位指名": G.first ? `${G.first.name}（${P(G.first.part).name}）` : "-", バンド力: Math.round(Pw * 10) / 10, 上位: top,
      AGP: pl(b.agp), アカスパ: pl(b.aks), JAF: pl(b.jaf), ゴール: won, URL: location.href.split("#")[0], タグ: C.shareTag,
      煽り: C.shareHype[r.tier] || "", 絵文字: C.shareEmoji[r.tier] || "🎤",
    };
    renderShare(0);
    const zk = zukanRecord(r);
    $("#zkNew").innerHTML = zk.added.length
      ? `<b>図鑑に ${zk.added.length} 件追加！</b>（${zk.got} / ${zk.all}）<span>${zk.added.map((x) => esc(x)).join("・")}</span>`
      : `図鑑 ${zk.got} / ${zk.all}（新しい発見はなし）`;
    if (zk.unlocked) setTimeout(async () => { strobe(RAINBOW, 12); party(6); S.party(6); await modal(`<p>おめでとう！</p><h2>図鑑コンプリート！！</h2><p>すべての称号とできごとを集めました。${esc(C.hard.name)}でも挑戦してみよう。</p><button class="btn" data-v="1" type="button">閉じる</button>`); }, 1500);
    show("res");
    if (r.tier !== "n") { const t = r.tier === "r" ? 4 : r.tier === "sr" ? 5 : 6; S.party(Math.max(5, t)); if (t >= 5) { party(t); strobe(t >= 6 ? RAINBOW : GOLD, 6); rays(t >= 6 ? "rb" : "on"); } } else S.small(2);
  }

  /* =================== 図鑑（このブラウザに記録が残る） =================== */
  const ZK_KEY = "acadraft-zukan";
  function zkLoad() { try { return JSON.parse(localStorage.getItem(ZK_KEY)) || {}; } catch (e) { return {}; } }
  function zkSave(z) { try { localStorage.setItem(ZK_KEY, JSON.stringify(z)); } catch (e) {} }
  function zkCatalog() {
    const T = C.titles, cn = C.contests;
    return [
      { cat: "称号", items: [
        { id: "t_triple", name: T.triple, hint: "3大会すべてで優勝" },
        { id: "t_multi", name: T.multi, hint: "2つの大会で優勝" },
        { id: "t_champ_agp", name: T.champ.replace("{大会}", cn.agp.name), hint: cn.agp.name + "で優勝" },
        { id: "t_champ_aks", name: T.champ.replace("{大会}", cn.aks.name), hint: cn.aks.name + "で優勝" },
        { id: "t_champ_jaf", name: T.champ.replace("{大会}", cn.jaf.name), hint: cn.jaf.name + "で優勝" },
        { id: "t_prize", name: T.prize, hint: "本選で入賞" },
        { id: "t_honsen", name: T.honsen, hint: "本選に出場" },
        { id: "t_kuji", name: T.kuji, hint: "くじに強い…？" },
        { id: "t_local", name: T.local.replace("{地方}", "○○"), hint: "1次予選を突破" },
        { id: "t_none", name: T.none, hint: "どの大会も1次予選で…" },
      ] },
      { cat: "仲間にした素質", items: C.talent.names.map((n, i) => ({ id: "tal" + i, name: n, hint: "その素質の人を指名する" })) },
      { cat: "地方", items: C.regions.map((g, i) => ({ id: "reg" + i, name: g.name, hint: "この地方でドラフト", open: true })) },
      { cat: "編成", items: C.sizes.map((n) => ({ id: "size" + n, name: n + "人編成", hint: "この人数で遊ぶ", open: true })) },
      { cat: "できごと", items: [
        { id: "e_kujiWin", name: "競合を制した", hint: "1巡目のくじで当たり" },
        { id: "e_kujiLose", name: "外れ1位", hint: "1巡目のくじで…" },
        { id: "e_kujiRevive", name: "実はもう1枚", hint: "外れたはずのくじが…" },
        { id: "e_kujiMode", name: C.kujiMode.name + "ドラフト", hint: "指名のしかたを" + C.kujiMode.name + "にして遊ぶ" },
        { id: "e_rbEnv", name: "虹の封筒", hint: C.kujiMode.name + "で虹色の封筒を引く" },
        { id: "e_star", name: "目玉を獲得", hint: "金の枠の候補を指名" },
        { id: "e_sRank", name: "S能力の逸材", hint: "能力にSがある人を指名" },
        { id: "e_balance", name: "全員本職", hint: "パート違いなしでバンド完成" },
        { id: "e_freeze", name: "フリーズ", hint: "合宿で全員…？" },
        { id: "e_bloom", name: "全員覚醒", hint: "合宿で全員が赤以上" },
        { id: "e_revival", name: "敗者復活", hint: "2次予選で負けたあとに" },
        { id: "e_revivalFail", name: "敗者復活ならず", hint: "ルーレットがそろわない" },
        { id: "e_triple", name: "三冠達成", hint: "このゲームのゴール" },
      ] },
    ];
  }
  function zkHardCatalog() {
    const Pf = C.hard.titlePrefix;
    return { cat: C.hard.name, items: [
      { id: "h_play", name: "ハードに挑んだ", hint: "ハードモードで遊ぶ" },
      { id: "h_honsen", name: "ハードで本選", hint: "ハードで本選に出場" },
      { id: "h_champ", name: "ハードで優勝", hint: "ハードで大会に優勝" },
      { id: "h_triple", name: Pf + C.titles.triple, hint: "ハードで三冠" },
    ] };
  }
  function zkComplete() { const seen = zkLoad().seen || {}; return zkCatalog().every((g) => g.items.every((it) => seen[it.id])); }
  function zukanRecord(r) {
    const z = zkLoad(), seen = z.seen || {}, c = G.counts, add = [];
    const won = ["agp", "aks", "jaf"].filter((k) => G.best[k] === 4).length, hb = Math.max(G.best.agp, G.best.aks, G.best.jaf);
    const got = ["t_" + r.key, "reg" + G.region, "size" + G.size, ...me().members.map((m) => "tal" + m.talent)];
    if (c.kujiWin) got.push("e_kujiWin");
    if (c.kujiLose) got.push("e_kujiLose");
    if (c.kujiRevive) got.push("e_kujiRevive");
    if (G.kuji) got.push("e_kujiMode");
    if (c.rbEnv) got.push("e_rbEnv");
    if (c.star) got.push("e_star");
    if (c.sRank) got.push("e_sRank");
    if (c.balance) got.push("e_balance");
    if (c.freeze) got.push("e_freeze");
    if (c.bloom) got.push("e_bloom");
    if (c.revival) got.push("e_revival");
    if (c.revivalFail) got.push("e_revivalFail");
    if (won === 3) got.push("e_triple");
    if (G.hard) { got.push("h_play"); if (hb >= 2) got.push("h_honsen"); if (hb >= 4) got.push("h_champ"); if (won === 3) got.push("h_triple"); }
    const wasComplete = zkComplete(), names = {};
    zkCatalog().forEach((g) => g.items.forEach((it) => (names[it.id] = it.name)));
    zkHardCatalog().items.forEach((it) => (names[it.id] = it.name));
    got.forEach((id) => { if (names[id] && !seen[id]) { seen[id] = Date.now(); add.push(names[id]); } });
    z.seen = seen;
    z.plays = (z.plays || 0) + 1;
    z.bestPower = Math.max(z.bestPower || 0, Math.round(E.power(me().members, G.size).P * 10) / 10);
    z.triples = (z.triples || 0) + (won === 3 ? 1 : 0);
    z.wins = (z.wins || 0) + won;
    zkSave(z);
    const normal = zkCatalog().flatMap((g) => g.items.map((it) => it.id));
    return { added: [...new Set(add)], got: normal.filter((k) => seen[k]).length, all: normal.length, unlocked: !wasComplete && zkComplete() };
  }
  function openZukan() {
    if (busy && $("#modal").classList.contains("on")) return;
    const z = zkLoad(), seen = z.seen || {}, cats = zkCatalog();
    let all = 0, have = 0;
    const body = cats.map((g) => {
      const n = g.items.filter((it) => seen[it.id]).length;
      all += g.items.length; have += n;
      return `<div class="zk-cat"><h4>${esc(g.cat)} <small>${n} / ${g.items.length}</small></h4><div class="zk-grid">${g.items.map((it) => seen[it.id]
        ? `<div class="zk got"><b>${esc(it.name)}</b></div>`
        : `<div class="zk"><b>${it.open ? esc(it.name) : "？？？"}</b><small>${esc(it.hint)}</small></div>`).join("")}</div></div>`;
    }).join("");
    const pct = all ? Math.round((have / all) * 100) : 0;
    const hc = zkHardCatalog(), hn = hc.items.filter((it) => seen[it.id]).length;
    const hardBlock = `<div class="zk-cat hard"><h4>${esc(hc.cat)} <small>${hn} / ${hc.items.length}</small></h4><div class="zk-grid">${hc.items.map((it) => seen[it.id] ? `<div class="zk got"><b>${esc(it.name)}</b></div>` : `<div class="zk"><b>？？？</b><small>${esc(it.hint)}</small></div>`).join("")}</div></div>`;
    modal(`<p>アカペラドラフト</p><h2>図鑑</h2>
      <div class="zk-bar"><i style="width:${pct}%"></i><span>${have} / ${all}（${pct}%）</span></div>
      <div class="zk-rec"><span>遊んだ回数 <b>${z.plays || 0}</b></span><span>最高バンド力 <b>${z.bestPower || "-"}</b></span><span>優勝の合計 <b>${z.wins || 0}回</b></span><span>三冠 <b>${z.triples || 0}回</b></span></div>
      ${body}${hardBlock}<button class="btn" data-v="1" type="button">閉じる</button>`);
  }

  /* =================== シェア =================== */
  function fillTemplate(text) { return text.replace(/\{([^{}]+)\}/g, (m, k) => (G.shareVars[k] != null ? String(G.shareVars[k]) : m)); }
  function renderShare(sel) {
    $("#tpls").hidden = C.shareTemplates.length < 2;
    $("#tpls").innerHTML = C.shareTemplates.map((t, i) => `<button type="button" class="tpl" data-i="${i}" aria-pressed="${i === sel}">${esc(t.name)}</button>`).join("");
    $("#shareText").value = fillTemplate(C.shareTemplates[sel].text);
    updateShare();
  }
  function updateShare() {
    const t = $("#shareText").value;
    $("#xshare").href = "https://twitter.com/intent/tweet?text=" + encodeURIComponent(t);
    $("#lineshare").href = "https://line.me/R/share?text=" + encodeURIComponent(t);
    let n = 0;
    [...t.replace(/https?:\/\/\S+/g, () => { n += 23; return ""; })].forEach((ch) => (n += ch.codePointAt(0) < 0x1100 ? 1 : 2));
    const c = $("#shareCount");
    c.textContent = `Xの文字数：${n} / 280`;
    c.classList.toggle("over", n > 280);
  }
  function copyText(t) {
    const fb = () => { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) {} ta.remove(); return ok; };
    try { if (navigator.clipboard) return navigator.clipboard.writeText(t).then(() => true, () => fb()); } catch (e) {}
    return Promise.resolve(fb());
  }

  /* =================== タイトル画面 =================== */
  function show(n) { clearFx(); $$("section").forEach((s) => s.classList.toggle("on", s.id === "s-" + n)); window.scrollTo({ top: 0 }); }
  function renderWays() {
    $("#ways").innerHTML = `<button class="mode" type="button" data-k="0" aria-pressed="${!kujiOn}"><b>自分で指名</b><span>候補を見て選ぶ</span></button><button class="mode" type="button" data-k="1" aria-pressed="${kujiOn}"><b>${esc(C.kujiMode.name)}</b><span>${esc(C.kujiMode.desc)}</span></button>`;
  }
  function renderModes() {
    $("#modes").innerHTML = `<button class="mode" type="button" data-m="0" aria-pressed="${!hardOn}"><b>ノーマル</b></button><button class="mode hard" type="button" data-m="1" aria-pressed="${hardOn}"><b>${esc(C.hard.name)}</b></button>`;
  }
  function renderRegions() {
    $("#regions").innerHTML = C.regions.map((g, i) => `<button class="region" type="button" data-i="${i}" aria-pressed="${i === region}"><b>${esc(g.name)}</b><span>${g.n.toLocaleString()}人</span></button>`).join("");
    const lv = C.regions[region].level;
    $("#regionNote").textContent = `${C.regions[region].name}：` + (lv >= 0.2 ? "強豪ぞろい。候補は強いが、地域2次予選は厳しい" : lv <= -0.1 ? "穴場。候補はひかえめだが、地域2次予選は通りやすい" : "標準的なレベル");
  }
  function renderSizes() {
    $("#sizes").innerHTML = C.sizes.map((n) => `<button class="mode" type="button" data-s="${n}" aria-pressed="${n === size}"><b>${n}人</b><span>${n}巡指名</span></button>`).join("");
    $("#sizeNote").textContent = `${size}人：` + C.slots[size].map((s) => s.name).join("・");
  }

  /* =================== ボタン =================== */
  document.addEventListener("pointerdown", (e) => { const b = e.target.closest("button, a.btn"); if (b && b.id !== "spin" && !b.disabled) S.btn(); });
  $("#regions").addEventListener("click", (e) => { const b = e.target.closest(".region"); if (!b) return; region = +b.dataset.i; renderRegions(); });
  $("#sizes").addEventListener("click", (e) => { const b = e.target.closest(".mode"); if (!b) return; size = +b.dataset.s; renderSizes(); });
  $("#ways").addEventListener("click", (e) => { const b = e.target.closest(".mode"); if (!b) return; kujiOn = b.dataset.k === "1"; renderWays(); });
  $("#modes").addEventListener("click", (e) => { const b = e.target.closest(".mode"); if (!b) return; hardOn = b.dataset.m === "1"; renderModes(); });
  $("#go").addEventListener("click", start);
  $("#spin").addEventListener("click", spinTurn);
  $("#ptabs").addEventListener("click", (e) => { const b = e.target.closest(".tpl"); if (!b || !G) return; G.tab = +b.dataset.t; paintCands(); });
  $("#cands").addEventListener("click", (e) => { const b = e.target.closest(".pickb"); if (b && !b.disabled) onPick(+b.dataset.id); });
  $("#again").addEventListener("click", () => { G = null; document.body.classList.remove("hard"); renderModes(); show("start"); });
  $$(".zukan-open").forEach((b) => b.addEventListener("click", openZukan));
  function openRules() { if (!$("#modal").classList.contains("on")) modal($("#rulesTpl").innerHTML); }
  $$(".rules-open").forEach((b) => b.addEventListener("click", openRules));
  $("#tpls").addEventListener("click", (e) => { const b = e.target.closest(".tpl"); if (b) renderShare(+b.dataset.i); });
  $("#shareText").addEventListener("input", updateShare);
  $("#copy").addEventListener("click", (e) => { const b = e.currentTarget; copyText($("#shareText").value).then((ok) => { b.textContent = ok ? "コピーしました" : "コピーできませんでした"; setTimeout(() => (b.textContent = "コピー"), 1800); }); });
  $$(".snd-tg").forEach((x) => x.addEventListener("click", () => { sound = !sound; if (!sound) S.jaraStop(); $$(".snd-tg").forEach((y) => y.setAttribute("aria-pressed", sound)); }));
  $$(".fast-tg").forEach((x) => x.addEventListener("click", () => { fast = !fast; $$(".fast-tg").forEach((y) => y.setAttribute("aria-pressed", fast)); }));
  $("#goalText").textContent = C.goalText;
  bulbs();
  renderRegions(); renderSizes(); renderWays(); renderModes();
  // 全国のバンドの分布は、画面が出てから裏で作る
  setTimeout(() => { if (!tableReady) { E.buildTable(); tableReady = true; } }, 300);
  try { if (!localStorage.getItem("acadraft-rules")) { localStorage.setItem("acadraft-rules", "1"); setTimeout(openRules, 600); } } catch (e) {}
  // 動作確認用（ゲームには関係しません）
  window.__draft = { get G() { return G; }, setFast(v) { fast = v; }, setSound(v) { sound = v; } };
})();
