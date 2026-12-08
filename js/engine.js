/* =========================================================
   計算部分（候補者・CPUの指名・バンドの強さ・合宿・大会）
   数字を変えたいときは settings.js を書きかえてください
   ========================================================= */
var E = (function () {
  const C = SETTINGS;

  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sigmoid = (x) => 1 / (1 + Math.exp(-x));
  const gauss = () => { let s = 0; for (let i = 0; i < 6; i++) s += Math.random(); return (s - 3) * 1.41; };
  const invPhi = (p) => { p = clamp(p, 0.001, 0.999); return 4.91 * (Math.pow(p, 0.14) - Math.pow(1 - p, 0.14)); };
  function pickW(w) {
    let s = 0;
    for (const x of w) s += x;
    let r = Math.random() * s;
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return i; }
    return w.length - 1;
  }
  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  const gradeOf = (v) => C.grades.find((g) => v >= g[0]);
  // ランクをリールの色（0〜6）に：S=虹 A=金 B=赤 C=緑 D・E=青 F=白 G=灰
  const gradeTier = (v) => ({ S: 6, A: 5, B: 4, C: 3, D: 2, E: 2, F: 1, G: 0 })[gradeOf(v)[1]];
  const avg = (c) => c.vals.reduce((a, b) => a + b, 0) / 6;
  const randomName = () => pick(C.names.sei) + " " + pick(C.names.mei);
  const bandName = () => pick(C.bandWordsA) + " " + pick(C.bandWordsB);

  /* ---- 候補者を作る（その地方の人だけ） ---- */
  let uid = 0;
  function makeCand(region, part, star) {
    const K = C.cand, R = C.regions[region];
    const grade = pickW(K.gradeP);
    const q = K.base + gauss() * K.sd + R.level * K.regionMul + K.gradeAdj[grade] + (star ? K.starPlus : 0);
    const good = rnd(0, 5), bad = (good + rnd(1, 5)) % 6;
    const vals = [0, 1, 2, 3, 4, 5].map((i) => clamp(Math.round(q + gauss() * K.statSd + (i === good ? K.goodBad : i === bad ? -K.goodBad : 0)), K.min, K.max));
    const uni = pick(R.unis);
    const prof = pick(Math.random() < 0.5 ? C.profiles.byPart[part] : C.profiles.common).replace("{uni}", uni);
    const hidden = shuffle([0, 1, 2, 3, 4, 5]).slice(0, C.draft.hideCount);
    return { id: ++uid, name: randomName(), uni, grade, part, vals, good, bad, talent: pickW(C.talent.p), star: !!star, profile: prof, hidden, taken: -1, revealed: false };
  }
  function makePool(region) {
    const D = C.draft, pool = [];
    const nStar = rnd(D.stars[0], D.stars[1]);
    const starIdx = new Set(shuffle([...Array(C.parts.length * D.perPart).keys()]).slice(0, nStar));
    let k = 0;
    for (let p = 0; p < C.parts.length; p++) for (let i = 0; i < D.perPart; i++, k++) pool.push(makeCand(region, p, starIdx.has(k)));
    // 名前がかぶらないように
    const seen = new Set();
    pool.forEach((c) => { while (seen.has(c.name)) c.name = randomName(); seen.add(c.name); });
    return pool;
  }

  /* ---- バンドの強さ：メンバーを枠に当てはめて、いちばん強くなる組み合わせを探す ---- */
  function fit(slot, part) { let m = 0; for (const p of slot.parts) m = Math.max(m, C.partFit[p][part]); return m; }
  // 速い版（強さの数字だけ）：CPUの指名や分布づくりで何度も呼ぶ
  const FIT = {};
  function fitTable(size) {
    if (!FIT[size]) FIT[size] = C.slots[size].map((s) => C.parts.map((_, p) => s.w * fit(s, p)));
    return FIT[size];
  }
  const memoBuf = new Float64Array(8 * 256);
  function powerFast(sc, parts, size) {
    const F = fitTable(size), S = F.length, n = sc.length, M = 1 << n;
    // dp[s][mask]：s番目以降の枠で出せる最大値（下から埋める）
    for (let mask = 0; mask < M; mask++) memoBuf[S * 256 + mask] = 0;
    for (let s = S - 1; s >= 0; s--) {
      for (let mask = 0; mask < M; mask++) {
        let used = 0; for (let m = mask; m; m >>= 1) used += m & 1;
        let best = -1;
        if (n - used < S - s) best = memoBuf[(s + 1) * 256 + mask];
        for (let i = 0; i < n; i++) {
          if (mask & (1 << i)) continue;
          const v = memoBuf[(s + 1) * 256 + (mask | (1 << i))] + F[s][parts[i]] * sc[i];
          if (v > best) best = v;
        }
        memoBuf[s * 256 + mask] = best < 0 ? 0 : best;
      }
    }
    let W = 0; for (const s of C.slots[size]) W += s.w;
    return memoBuf[0] / W;
  }
  const powerOf = (members, size) => powerFast(members.map(avg), members.map((m) => m.part), size);
  function power(members, size) {
    const slots = C.slots[size], n = members.length, sc = members.map(avg);
    const memo = new Map();
    // f(枠の番号, 使ったメンバー) = 残りの枠で出せる最大値
    function f(s, mask) {
      if (s === slots.length) return { v: 0, a: [] };
      const key = s * 256 + mask;
      if (memo.has(key)) return memo.get(key);
      const used = popcount(mask), left = slots.length - s;
      let best = { v: -1, a: [] };
      // 枠を空けておく（メンバーが足りないとき）
      if (n - used < left) { const r = f(s + 1, mask); if (r.v > best.v) best = { v: r.v, a: [-1, ...r.a] }; }
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) continue;
        const r = f(s + 1, mask | (1 << i)), v = r.v + slots[s].w * sc[i] * fit(slots[s], members[i].part);
        if (v > best.v) best = { v, a: [i, ...r.a] };
      }
      memo.set(key, best);
      return best;
    }
    const r = f(0, 0), W = slots.reduce((a, s) => a + s.w, 0);
    return { P: r.v / W, assign: r.a };
  }
  function popcount(m) { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; }
  // 本職の枠に入っている人数（バランスの目安）
  function balance(members, size) {
    const { assign } = power(members, size), slots = C.slots[size];
    let ok = 0, off = [], empty = [];
    assign.forEach((i, s) => {
      if (i < 0) empty.push(slots[s].name);
      else if (fit(slots[s], members[i].part) >= 1) ok++;
      else off.push({ who: members[i], slot: slots[s].name });
    });
    return { ok, off, empty, assign };
  }

  /* ---- CPUの指名 ---- */
  function cpuChoose(team, pool, size, hard, exclude) {
    const D = C.draft, noise = hard ? C.hard.cpuNoise : D.cpuNoise;
    const slots = C.slots[size];
    let best = null, bv = -1e9;
    const sc = team.members.map(avg), parts = team.members.map((m) => m.part);
    const base = powerFast(sc, parts, size), need = needs(team, size);
    for (const c of pool) {
      if (c.taken >= 0 || (exclude && exclude.has(c.id))) continue;
      // 入れたときにバンドの強さがどれだけ上がるか（CPUは能力を少しぶれて見る）
      const gain = powerFast([...sc, avg(c) + gauss() * noise * 0.4], [...parts, c.part], size) - base;
      const v = gain * slots.length + avg(c) * 0.15 + (c.star ? D.cpuStarBonus : 0) + (need.includes(c.part) ? D.cpuNeedBonus : -D.cpuNoNeed) + gauss() * noise * 0.5;
      if (v > bv) { bv = v; best = c; }
    }
    return best;
  }
  // まだ本職がいないパート
  function needs(team, size) {
    const slots = C.slots[size], have = team.members.map((m) => m.part).slice();
    const out = [];
    for (const s of slots) {
      const k = have.findIndex((p) => s.parts.includes(p));
      if (k >= 0) have.splice(k, 1); else out.push(...s.parts);
    }
    return [...new Set(out)];
  }

  /* ---- くじ引きモード：足りないパートの中からランダムに1人 ---- */
  function randomChoose(team, pool, size) {
    const need = needs(team, size), free = pool.filter((c) => c.taken < 0);
    const ok = free.filter((c) => need.includes(c.part));
    return pick(ok.length ? ok : free);
  }
  // 封筒の中身（足りないパートから重ならないように n 人）
  function envelopes(team, pool, size, n) {
    const need = needs(team, size), free = shuffle(pool.filter((c) => c.taken < 0));
    const ok = free.filter((c) => need.includes(c.part)), rest = free.filter((c) => !need.includes(c.part));
    return [...ok, ...rest].slice(0, n);
  }

  /* ---- 1回のドラフト（CPUだけで進める。分布づくりに使う） ---- */
  function simDraft(region, size, hard, kuji) {
    const pool = makePool(region), n = C.draft.cpuTeams + 1;
    const teams = [...Array(n)].map(() => ({ members: [] }));
    if (kuji) {
      for (let r = 0; r < size; r++) for (let t = 0; t < n; t++) { const c = randomChoose(teams[t], pool, size); c.taken = t; teams[t].members.push(c); }
      return teams;
    }
    // 1巡目：同時入札 → 競合はくじ
    let open = [...Array(n).keys()];
    while (open.length) {
      const bids = new Map();
      for (const t of open) { const c = cpuChoose(teams[t], pool, size, hard); (bids.get(c) || bids.set(c, []).get(c)).push(t); }
      const lost = [];
      for (const [c, ts] of bids) { const w = pick(ts); c.taken = w; teams[w].members.push(c); ts.forEach((t) => t !== w && lost.push(t)); }
      open = lost;
    }
    const order = shuffle([...Array(n).keys()]);
    for (let r = 1; r < size; r++) {
      const seq = r % 2 ? order : [...order].reverse();
      for (const t of seq) { const c = cpuChoose(teams[t], pool, size, hard); c.taken = t; teams[t].members.push(c); }
    }
    return teams;
  }

  /* ---- 合宿：メンバー1人ずつリールを回す ---- */
  function trainMember(m, hard, freeze) {
    const T = C.train, mm = C.talent.grow[m.talent] * C.gradeGrow[m.grade] * (hard ? C.hard.growMul : 1) * (avg(m) >= 85 ? 0.6 : avg(m) >= 72 ? 0.8 : 1);
    const tier = freeze ? 6 : pickW(T.weights.map((w, k) => w * Math.pow(mm, k)));
    const gain = rnd(T.min[tier], T.max[tier]);
    return { tier, gain };
  }
  function applyGain(m, gain) {
    // 伸びは6つの能力に分ける（低い能力ほど伸びやすい）
    let left = gain, guard = 0;
    while (left > 0 && guard++ < 500) {
      const w = m.vals.map((v) => (v >= 100 ? 0 : 110 - v));
      if (w.every((x) => x === 0)) break;
      const i = pickW(w);
      m.vals[i]++; left--;
    }
  }
  function trainBand(members, hard) {
    const freeze = Math.random() < C.train.freezeP;
    const res = members.map((m) => trainMember(m, hard, freeze));
    return { res, freeze, best: Math.max(...res.map((r) => r.tier)) };
  }

  /* ---- 全国のバンドの強さの分布（起動時に作る） ---- */
  let TABLE = null, TABLE_K = null;
  function buildTable(nDraft = 160) {
    TABLE = makeTable(nDraft, false);
    TABLE_K = makeTable(nDraft, true); // くじ引きモードは、くじ引きで組んだバンドどうしで比べる
  }
  function makeTable(nDraft, kuji) {
    const stages = [[], [], [], []];
    const regW = C.regions.map((r) => r.n);
    for (let k = 0; k < nDraft; k++) {
      const region = pickW(regW), size = pick(C.sizes);
      const teams = simDraft(region, size, false, kuji);
      for (const t of teams) {
        const ms = t.members.map((m) => Object.assign({}, m, { vals: m.vals.slice() }));
        stages[0].push(powerOf(ms, size));
        for (let s = 1; s <= 3; s++) {
          trainBand(ms, false).res.forEach((r, i) => applyGain(ms[i], r.gain));
          stages[s].push(powerOf(ms, size));
        }
      }
    }
    stages.forEach((a) => a.sort((x, y) => x - y));
    return stages;
  }
  function percentile(P, stage, kuji) {
    const c = (kuji ? TABLE_K : TABLE)[clamp(stage, 0, 3)];
    let lo = 0, hi = c.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (c[m] < P) lo = m + 1; else hi = m; }
    return clamp(lo / c.length, 0.0005, 0.9995);
  }

  /* ---- 大会 ---- */
  function contest(band, key, stage) {
    const c = C.contests[key], R = C.regions[band.region];
    const P = powerOf(band.members, band.size), p = percentile(P, stage, band.kuji);
    const th = invPhi(p) + gauss() * C.contestNoise - (band.hard ? C.hard.contestPlus : 0);
    const opp = c.opp.slice();
    opp[1] += R.level * C.regionRound2;
    const pass = (k) => Math.random() < sigmoid(C.contestSlope * (th - opp[k]));
    const rounds = [];
    let pl = 0;
    for (let r = 0; r < 2; r++) {
      const win = pass(r);
      rounds.push({ n: r === 1 ? `${R.name} ${C.rounds[1]}` : C.rounds[r], win, txt: win ? "通過" : "敗退" });
      if (!win) {
        if (r === 1 && c.revival && Math.random() < C.revival.p) {
          const ok = Math.random() < C.revival.win;
          rounds.push({ n: C.revival.name, win: ok, txt: ok ? "復活" : "敗退", revival: true });
          if (ok) pl = 2;
        }
        break;
      }
      pl = r + 1;
    }
    if (pl === 2) {
      if (pass(2)) { pl = 3; if (pass(3)) pl = 4; }
      rounds.push({ n: C.rounds[2], win: pl >= 3, txt: pl === 4 ? "優勝" : pl === 3 ? "入賞" : "出場" });
    }
    return { c, rounds, pl, place: C.places[pl], pct: p };
  }

  /* ---- 結果の称号 ---- */
  function result(G) {
    const T = C.titles, b = G.best, best = Math.max(b.agp, b.aks, b.jaf);
    const won = ["agp", "aks", "jaf"].filter((k) => b[k] === 4);
    let tier, title, key;
    if (won.length >= 3) { tier = "ur"; title = T.triple; key = "triple"; }
    else if (won.length === 2) { tier = "ssr"; title = T.multi; key = "multi"; }
    else if (won.length === 1) { tier = "ssr"; title = T.champ.replace("{大会}", C.contests[won[0]].name); key = "champ_" + won[0]; }
    else if (best === 3) { tier = "sr"; title = T.prize; key = "prize"; }
    else if (best === 2) { tier = "r"; title = T.honsen; key = "honsen"; }
    else if (G.counts.kujiWin >= 2) { tier = "r"; title = T.kuji; key = "kuji"; }
    else if (best === 1) { tier = "n"; title = T.local.replace("{地方}", C.regions[G.region].name); key = "local"; }
    else { tier = "n"; title = T.none; key = "none"; }
    if (G.hard) title = C.hard.titlePrefix + title;
    return { tier, title, key };
  }

  return { rnd, pick, clamp, gauss, pickW, shuffle, gradeOf, gradeTier, avg, randomName, bandName, makePool, power, powerOf, balance, fit, needs, cpuChoose, randomChoose, envelopes, simDraft, trainBand, applyGain, buildTable, percentile, contest, result };
})();
if (typeof module !== "undefined") module.exports = E;
