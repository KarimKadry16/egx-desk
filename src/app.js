/**
 * EGX Desk page. Moved from the mockup without changing any formula.
 * All figures and dated texts come in through D (see demo/data.json).
 * Package 2 splits this file into typed modules.
 */
const MON = {
  Jan: 'January',
  Feb: 'February',
  Mar: 'March',
  Apr: 'April',
  Jun: 'June',
  Jul: 'July',
  Aug: 'August',
  Sep: 'September',
  Oct: 'October',
  Nov: 'November',
  Dec: 'December',
};
const longDay = (d) => d.replace(/[A-Z][a-z]{2}/, (m) => MON[m] ?? m);
export function createApp(D) {
  const { STOCKS, DAILY, ALL, YIELD2, RATE, DEFAULT, INDEX, NEWS, BRIEF, META } = D;
  /* ---------- STATE ---------- */
  const load = (k, d) => {
      try {
        return JSON.parse(localStorage.getItem('egx.' + k)) ?? d;
      } catch (e) {
        return d;
      }
    },
    save = (k, v) => {
      try {
        localStorage.setItem('egx.' + k, JSON.stringify(v));
      } catch (e) {}
    };
  let read = load('read', '30'),
    watch = load('watch', DEFAULT),
    mine = load('mine', {}),
    asked = load('asked', D.ASKED),
    filter = 'All';
  const A0 = { r0: 24, r1: 16, gt: 7, mos: 25, up: 25 };
  let A = { ...A0, ...load('assume', {}) };
  const T0 = { g: 15, y: 5 };
  let TH = { ...T0, ...load('type', {}) };
  const GI = { Growth: '#cc8200', Income: '#3987e5', Both: '#d55181' };
  /* Growth: forecast growth at or above the line. Income: yield at or above the line. Otherwise the company leans to the side it is closer to. */
  function kind(c) {
    if (!c) return null;
    const g = c.g != null && c.g >= TH.g,
      y = c.y != null && c.y >= TH.y;
    if (g && y) return { k: 'Both' };
    if (g) return { k: 'Growth' };
    if (y) return { k: 'Income' };
    const a = Math.max(c.g ?? 0, 0) / TH.g,
      b = (c.y ?? 0) / TH.y;
    if (a === 0 && b === 0) return null;
    return { k: a >= b ? 'Growth' : 'Income', lean: 1 };
  }
  const kindOf = (t) => kind(ALL.find((c) => c.t === t)),
    kindText = (t) => {
      const k = kindOf(t);
      return k ? (k.lean ? 'leans ' + k.k.toLowerCase() : k.k === 'Both' ? 'Growth and income' : k.k) : '–';
    };
  const PL0 = {
    amt: 50000,
    gp: 50,
    n: 3,
    rg: 'm',
    ri: 'm',
    size: 10,
    sec: 1,
    avoid: 1,
    goal: 50,
    dep: 20,
    fall: 30,
    pick: [],
    w: {},
  };
  let PL = { ...PL0, ...load('plan', {}) };
  const F0 = { pe: 12, roe: 20, dy: 0, de: 1 };
  let F = { ...F0, ...load('filter', {}) };
  let hold = load('hold', D.HOLD);
  const COL = ['#cc8200', '#9085e9', '#199e70', '#3987e5', '#d55181'];
  const $ = (s) => document.querySelector(s),
    esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';'),
    get = (t) => STOCKS[t] || mine[t];
  const f = (x, n = 2) =>
      x == null || !isFinite(x)
        ? '–'
        : x.toLocaleString('en-GB', { minimumFractionDigits: n, maximumFractionDigits: n }),
    pc = (x) => (x >= 0.05 ? '+' : '') + f(Math.abs(x) < 0.05 ? 0 : x, 1) + '%';

  /* ---------- VALUATION: discounted owner earnings, or book value + excess return for banks ---------- */
  function value(s, o = {}) {
    const a = { ...A, ...o },
      r0 = a.r0 / 100,
      r1 = Math.min(a.r1, a.r0) / 100,
      gt = Math.min(a.gt / 100, r1 - 0.02),
      g = s.g + (o.dg || 0),
      rows = [];
    let d = 1,
      v = 0;
    if (s.bank) {
      let b = s.bv;
      v = b;
      for (let y = 1; y <= 10; y++) {
        const r = r0 + ((r1 - r0) * (y - 1)) / 9,
          q = s.roe / 100 + ((0.2 - s.roe / 100) * (y - 1)) / 9 + (o.dg || 0) / 2;
        d *= 1 + r;
        const e = (q - r) * b;
        v += e / d;
        rows.push([y, q, e, r, e / d]);
        b *= 1 + q * 0.66;
      }
      return { v: v + ((0.2 + (o.dg || 0) / 2 - r1) * b) / (r1 - gt) / d, rows };
    }
    if (!(s.b > 0)) return { v: null, rows };
    let c = s.b;
    for (let y = 1; y <= 10; y++) {
      const q = y < 6 ? g : g + ((gt - g) * (y - 5)) / 5,
        r = r0 + ((r1 - r0) * (y - 1)) / 9;
      c *= 1 + q;
      d *= 1 + r;
      v += c / d;
      rows.push([y, q, c, r, c / d]);
    }
    return { v: v + (c * (1 + gt)) / (r1 - gt) / d, rows };
  }
  const clamp = (x) => (x == null || !isFinite(x) ? null : Math.max(0, Math.min(100, Math.round(x))));
  function scores(s) {
    const pe = s.p / s.eps,
      o = {
        value: s.eps > 0 ? clamp(100 - (pe - 4) * 6) : null,
        growth: s.grow == null ? null : clamp(40 + s.grow * 0.8),
        quality: s.roe ? clamp(s.roe * 2.2) : null,
        safety: s.de == null ? null : clamp(100 - s.de * 45),
        ret: s.dps == null ? null : clamp((s.dps / s.p) * 700 - (s.dps > s.eps ? 30 : 0)),
      };
    const k = Object.values(o).filter((x) => x != null);
    o.n = k.length;
    o.all = k.length > 2 ? Math.round(k.reduce((a, b) => a + b) / k.length) : null;
    return o;
  }
  const tone = (x) => (x == null ? 'var(--dim)' : x >= 70 ? 'var(--good)' : x >= 40 ? 'var(--mid)' : 'var(--low)'),
    sc = (x) => `<td class="sc" style="color:${tone(x)}">${x ?? '–'}</td>`;

  /* The signal only compares the price with the limits the owner sets. It is not a recommendation. */
  function signal(s, v = value(s).v) {
    if (!v) return ['No model value', 'var(--dim)'];
    const lo = v * (1 - A.mos / 100),
      hi = v * (1 + A.up / 100);
    return s.p <= lo
      ? ['At or below my lower limit', 'var(--good)', lo, hi]
      : s.p >= hi
        ? ['At or above my upper limit', 'var(--low)', lo, hi]
        : ['Between my limits', 'var(--mid)', lo, hi];
  }
  const slide = (k, l, a, b, at, v) =>
    `<label>${l}: <b class="num" style="color:var(--ink)">${v}${k === 'pe' || k === 'de' ? '' : '%'}</b><input type="range" min="${a}" max="${b}" step="${k === 'de' ? 0.1 : 1}" value="${v}" data-${at}="${k}"></label>`;
  const limits = () =>
    `<div class="sl">${slide('mos', 'Lower limit, below model value', 0, 50, 'a', A.mos)}${slide('up', 'Upper limit, above model value', 0, 80, 'a', A.up)}</div>`;
  /* ---------- SUPPORT AND RESISTANCE ---------- */
  function levels(t) {
    const d = DAILY[t];
    if (!d) return null;
    const R = d.r,
      n = R.length,
      [, H, L, C] = R[n - 1],
      P = (H + L + C) / 3;
    // one-day spikes: a high more than 10% above that day's close is not used as a turning point
    const spike = (i) => R[i][1] > R[i][3] * 1.1,
      pts = [];
    for (let i = 1; i < n; i++) {
      const w = [i - 2, i - 1, i + 1, i + 2].filter((j) => j >= 0 && j < n);
      if (w.every((j) => R[i][2] <= R[j][2])) pts.push(R[i][2]);
      if (!spike(i) && w.every((j) => spike(j) || R[i][1] >= R[j][1])) pts.push(R[i][1]);
    }
    pts.sort((a, b) => a - b);
    const cl = [];
    for (const x of pts) {
      const c = cl.at(-1);
      if (c && x / c[0] - 1 < 0.01) c.push(x);
      else cl.push([x]);
    }
    const lv = cl.map((c) => {
      let v = c.reduce((a, b) => a + b) / c.length;
      if (v > C && v / C - 1 < 0.003) v = C;
      return {
        v,
        n: R.filter((q, i) => Math.abs(q[2] / v - 1) <= 0.005 || (!spike(i) && Math.abs(q[1] / v - 1) <= 0.005)).length,
      };
    });
    const S = lv
        .filter((x) => x.v <= C)
        .reverse()
        .slice(0, 2),
      Q = lv.filter((x) => x.v > C).slice(0, 2);
    if (S.length < 2 && d.w[0] < (S.at(-1)?.v ?? C)) S.push({ v: d.w[0], y: 1 });
    if (Q.length < 2 && d.w[1] > (Q.at(-1)?.v ?? C)) Q.push({ v: d.w[1], y: 1 });
    const ch = (k) => (C / R[n - 1 - k][3] - 1) * 100;
    return {
      C,
      H,
      L,
      S,
      R: Q,
      p: { R2: P + H - L, R1: 2 * P - L, P, S1: 2 * P - H, S2: P - H + L },
      day: ch(1),
      five: ch(5),
      all: ch(n - 1),
      spike: R.some((_, i) => spike(i)),
    };
  }
  function bars(t) {
    const el = document.getElementById('b-' + t),
      k = levels(t);
    if (!el || !k) return;
    const R = DAILY[t].r,
      draw = () => {
        const W = el.clientWidth,
          H = 280,
          l = 8,
          r = 112,
          tp = 16,
          b = 28;
        if (!W) return;
        const near = [
            ...k.R.filter((x) => !x.y).map((x, i) => ['Resistance ' + (i + 1), x.v, '#f08a7a']),
            ...k.S.filter((x) => !x.y).map((x, i) => ['Support ' + (i + 1), x.v, '#5fd0a5']),
          ],
          v = R.flatMap((q) => [q[1] > q[3] * 1.1 ? q[3] : q[1], q[2]]).concat(near.map((x) => x[1]));
        let lo = Math.min(...v),
          hi = Math.max(...v);
        const m = (hi - lo) * 0.06;
        lo -= m;
        hi += m;
        const x = (i) => l + 10 + (i * (W - l - r - 20)) / (R.length - 1),
          y = (q) => tp + ((hi - Math.min(q, hi)) * (H - tp - b)) / (hi - lo);
        const lab = [...near, ['Close', k.C, '#f6f2ec']].map((z) => [...z, y(z[1])]).sort((a, b) => a[3] - b[3]);
        for (let i = 1; i < lab.length; i++) lab[i][3] = Math.max(lab[i][3], lab[i - 1][3] + 30);
        for (let i = lab.length - 1, q = H - b; i >= 0; i--) {
          lab[i][3] = Math.min(lab[i][3], q);
          q = lab[i][3] - 30;
        }
        el.setAttribute('viewBox', `0 0 ${W} ${H}`);
        const st = W < 520 ? 6 : 4;
        el.innerHTML =
          near
            .map(
              (z) =>
                `<line x1="${l}" x2="${W - r}" y1="${y(z[1])}" y2="${y(z[1])}" stroke="${z[2]}" stroke-width="1.5" stroke-dasharray="6 5"/>`,
            )
            .join('') +
          R.map(
            (q, i) =>
              `<line x1="${x(i)}" x2="${x(i)}" y1="${y(q[1])}" y2="${y(q[2])}" stroke="#e08f10" stroke-width="2"/><line x1="${x(i)}" x2="${x(i) + 6}" y1="${y(q[3])}" y2="${y(q[3])}" stroke="#ffd38a" stroke-width="2.5"/><rect x="${x(i) - 8}" y="0" width="16" height="${H - b}" fill="transparent" data-tip="${q[0]}: high ${f(q[1])}, low ${f(q[2])}, close ${f(q[3])}"/>` +
              ((R.length - 1 - i) % st
                ? ''
                : `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" font-size="13" fill="#b3aaa0">${q[0]}</text>`),
          ).join('') +
          lab
            .map(
              (z) =>
                `<text x="${W - r + 8}" y="${z[3] - 2}" font-size="13" fill="#b3aaa0">${z[0]}</text><text x="${W - r + 8}" y="${z[3] + 13}" font-size="14" font-weight="700" fill="${z[2]}">${f(z[1])}</text>`,
            )
            .join('');
      };
    draw();
    ro.observe(el);
    el._draw = draw;
  }
  /* ---------- PORTFOLIO PLANNER ---------- */
  const badDiv = (t) => {
    const s = STOCKS[t];
    return s && s.dps != null && (s.dps > s.eps || s.dps > (s.fcf ?? 1e9));
  };
  function planList() {
    const ok = ALL.map((c) => ({ ...c, q: kind(c) })).filter(
        (c) => c.p && c.q && !c.q.lean && c.m >= PL.size && !(PL.avoid && badDiv(c.t)),
      ),
      by = (k) => (a, b) => (k === 'pe' ? (a.pe ?? 1e9) - (b.pe ?? 1e9) : (b[k] ?? -1e9) - (a[k] ?? -1e9));
    return {
      G: ok.filter((c) => c.q.k !== 'Income').sort(by(PL.rg)),
      I: ok.filter((c) => c.q.k !== 'Growth').sort(by(PL.ri)),
    };
  }
  function planFill() {
    const L = planList(),
      out = [];
    for (const G of ['I', 'G']) {
      const secs = new Set();
      let n = 0;
      for (const c of L[G]) {
        if (n >= PL.n) break;
        if (out.some((x) => x.t === c.t) || (PL.sec && secs.has(c.sec))) continue;
        secs.add(c.sec);
        out.push({ t: c.t, G });
        n++;
      }
    }
    PL.pick = out;
    PL.w = {};
  }
  /* One-year cases per company. Weak: no profit growth, price falls by the set percentage, half the dividend. Middle: half the forecast growth, full dividend. Strong: full forecast growth, capped at 40%. */
  function cases(c) {
    const g = c.g ?? 0,
      y = (c.y ?? 0) / 100,
      neg = Math.min(g, 0) / 100;
    return {
      weak: [(1 + neg) * (1 - PL.fall / 100) - 1, y / 2],
      mid: [g > 0 ? g / 200 : neg, y],
      strong: [g > 0 ? Math.min(g, 40) / 100 : neg, y],
    };
  }
  function plan(ch, nG, nI) {
    const rows = ch
        .map((c) => {
          const base = c.G === 'G' ? PL.gp / nG : (100 - PL.gp) / nI,
            w = PL.w[c.t] ?? base,
            n = Math.floor((PL.amt * w) / 100 / c.p + 1e-9);
          return { ...c, w, n, v: n * c.p, k: cases(c) };
        })
        .sort((a, b) => (a.G === b.G ? b.w - a.w : a.G === 'G' ? -1 : 1)),
      tot = rows.reduce((a, x) => a + x.w, 0),
      inv = rows.reduce((a, x) => a + x.v, 0),
      cash = PL.amt - inv,
      res = (k) => {
        const pr = rows.reduce((a, x) => a + x.v * x.k[k][0], 0),
          dv = rows.reduce((a, x) => a + x.v * x.k[k][1], 0);
        return { pr, dv, end: PL.amt + pr + dv, pc: PL.amt ? ((pr + dv) / PL.amt) * 100 : 0 };
      },
      R = { weak: res('weak'), mid: res('mid'), strong: res('strong') },
      dep = PL.amt * (1 + PL.dep / 100),
      goal = PL.amt * (1 + PL.goal / 100),
      mx = Math.max(goal, dep, R.strong.end, PL.amt) * 1.02 || 1;
    const bar = (l, sub, v, c) =>
        `<div class="out"><span>${l}<br><span class="small dim">${sub}</span></span><div class="t"><i style="width:${Math.max(0, (v / mx) * 100)}%;background:${c}"></i><u style="left:${(PL.amt / mx) * 100}%" data-tip="Amount invested: EGP ${f(PL.amt, 0)}"></u></div><span class="num"><b>EGP ${f(v, 0)}</b><span class="small" style="color:${v >= PL.amt ? 'var(--good)' : 'var(--low)'}">${pc((v / PL.amt - 1) * 100)}</span></span></div>`,
      ds = (k) => `price ${R[k].pr < 0 ? '-' : '+'}${f(Math.abs(R[k].pr), 0)}, dividends +${f(R[k].dv, 0)}`;
    const gt =
      PL.goal <= R.mid.pc
        ? 'within the middle case'
        : PL.goal <= R.strong.pc
          ? 'above the middle case, and needs forecasts to come close to true'
          : 'above even the strong case. It would need prices to rise much faster than profits, or a lot of luck';
    const miss = [
      [PL.gp > 0 && !nG, 'growth'],
      [PL.gp < 100 && !nI, 'income'],
    ]
      .filter((x) => x[0])
      .map((x) => x[1]);
    return `<section class="sec"><h2>3. Split of EGP ${f(PL.amt, 0)}</h2><div class="panel"><div class="scroll"><table class="pl"><thead><tr><th class="name">Company</th><th>Share, %</th><th>Price</th><th>Shares</th><th>Cost, EGP</th><th>Weak</th><th>Middle</th><th>Strong</th></tr></thead><tbody>${rows
      .map(
        (x) =>
          `<tr><td class="name"><button class="lk" data-an="${x.t}">${x.t}</button><br><span class="small dim" style="white-space:normal">${x.G === 'G' ? 'Growth' : 'Income'}, ${x.sec.toLowerCase()}</span></td><td><input type="number" min="0" max="100" step="0.5" id="w-${x.t}" data-w="${x.t}" aria-label="Share of ${x.t} in percent" value="${Math.round(x.w * 10) / 10}"></td><td>${f(x.p)}</td><td>${f(x.n, 0)}</td><td>${f(x.v, 0)}</td>${[
            'weak',
            'mid',
            'strong',
          ]
            .map((k) => {
              const z = (x.k[k][0] + x.k[k][1]) * 100;
              return `<td style="color:${z < 0 ? 'var(--low)' : 'var(--good)'}">${pc(z)}</td>`;
            })
            .join('')}</tr>`,
      )
      .join('')}</tbody></table></div>
 <p class="small" style="margin:14px 0 0">Total ${f(tot, 1)}%. ${Math.abs(tot - 100) > 0.35 ? `<b style="color:var(--low)">The shares should add up to 100%.</b> ` : ''}${miss.length ? `<b style="color:var(--low)">No ${miss.join(' or ')} company chosen, so that money stays in cash.</b> ` : ''}${cash < -1 ? `This costs EGP ${f(-cash, 0)} more than you have.` : `Only whole shares are bought; EGP ${f(Math.max(cash, 0), 0)} stays in cash.`}${PL.gp && rows.some((x) => x.w > 25) ? ' At least one company holds more than a quarter of the money, so its result decides much of the outcome.' : ''} <button class="lk" id="plequal">Split equally again</button></p></div></section>
 ${
   tot > 100.35
     ? '<section class="sec"><h2>4. Possible value after one year</h2><p>Bring the shares down to 100% to see the results.</p></section>'
     : `<section class="sec"><h2>4. Possible value after one year</h2><div class="panel">${bar('Weak case', ds('weak'), R.weak.end, '#8c6a4a')}${bar('Middle case', ds('mid'), R.mid.end, '#cc8200')}${bar('Strong case', ds('strong'), R.strong.end, '#f5a02c')}${bar('Deposit', 'at ' + PL.dep + '% interest', dep, '#3987e5')}<p class="small dim">The white line marks the amount you put in.</p><p style="margin-top:14px"><b>My hoped gain of ${f(PL.goal, 0)}%</b> (EGP ${f(goal, 0)}) is ${gt}.</p>${R.mid.end < dep ? `<p>In the middle case the deposit ends higher, and without the risk of loss in EGP.</p>` : `<p>In the middle case the shares end higher than the deposit, but with the risk shown in the weak case.</p>`}
 <div class="sl"><label>Price fall in the weak case: <b class="num" style="color:var(--ink)">${PL.fall}%</b><input id="pl-fall" type="range" min="10" max="60" step="5" value="${PL.fall}" data-pl="fall"></label><label>Deposit interest to compare, %<input id="pl-dep" type="number" min="0" max="50" step="0.5" value="${PL.dep}" data-pl="dep"></label></div></div></section>
 <section class="sec"><h2>How the three cases are calculated</h2><p><b>Weak:</b> profits do not grow, prices fall by ${PL.fall}% and half the dividend is paid. <b>Middle:</b> half of the forecast profit growth arrives and the full dividend is paid. <b>Strong:</b> the full forecast arrives, counted up to 40%.</p><p>In the middle and strong cases the price moves in step with profit, so the P/E stays the same. Real prices do not follow profits this closely in a single year. The cases are examples, not limits: losses can be larger than in the weak case.</p><p>Not included: trading fees, tax and changes in the value of the pound. The deposit rate is only a starting value; your bank will offer a different rate.</p></section>`
 }`;
  }
  function scatter() {
    const el = document.getElementById('gi');
    if (!el) return;
    const P = ALL.filter((c) => c.g != null && c.y != null).map((c) => ({ ...c, q: kind(c) })),
      draw = () => {
        const W = el.clientWidth,
          H = 400,
          l = 44,
          r = 14,
          t = 22,
          b = 44;
        if (!W) return;
        const x = (v) => l + ((v + 22) * (W - l - r)) / 100,
          y = (v) => t + ((16 - v) * (H - t - b)) / 16,
          T = (X, Y, s, a = 'middle', c = '#b3aaa0', o = '') =>
            `<text x="${X}" y="${Y}" text-anchor="${a}" font-size="13" fill="${c}" ${o}>${s}</text>`;
        el.setAttribute('viewBox', `0 0 ${W} ${H}`);
        let h =
          [0, 5, 10, 15]
            .map(
              (v) =>
                `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" stroke="#2a2321"/>` +
                T(l - 8, y(v) + 4, v + '%', 'end'),
            )
            .join('') +
          [-20, 0, 20, 40, 60].map((v) => T(x(v), H - 24, v + '%')).join('') +
          T(W - r, H - 5, 'Forecast profit growth a year', 'end') +
          T(4, 13, 'Dividend yield', 'start');
        h +=
          `<line x1="${x(TH.g)}" x2="${x(TH.g)}" y1="${t}" y2="${H - b}" stroke="#8c7a66" stroke-dasharray="5 5"/><line x1="${l}" x2="${W - r}" y1="${y(TH.y)}" y2="${y(TH.y)}" stroke="#8c7a66" stroke-dasharray="5 5"/>` +
          T(x(TH.g) - 8, t + 14, 'Income', 'end', '#f6f2ec', 'font-weight="700"') +
          T(W - r - 4, t + 14, 'Both', 'end', '#f6f2ec', 'font-weight="700"') +
          T(W - r - 4, H - b - 12, 'Growth', 'end', '#f6f2ec', 'font-weight="700"');
        h += P.map(
          (c) =>
            `<circle cx="${x(c.g)}" cy="${y(c.y)}" r="6" ${c.q && !c.q.lean ? `fill="${GI[c.q.k]}" stroke="#141113" stroke-width="2"` : `fill="#141113" stroke="${c.q ? GI[c.q.k] : '#8c847b'}" stroke-width="2"`}/>`,
        ).join('');
        const box = P.map((c) => [x(c.g) - 6, y(c.y) - 6, x(c.g) + 6, y(c.y) + 6]),
          pr = (c) => (watch.includes(c.t) ? 100 : 0) + Math.abs(c.g - 15) + c.y * 3;
        for (const c of [...P].sort((a, b) => pr(b) - pr(a))) {
          const w = c.t.length * 8.4,
            X = x(c.g),
            Y = y(c.y);
          for (const [a, e, an, tx] of [
            [X + 9, Y - 8, 'start', X + 9],
            [X - 9 - w, Y - 8, 'end', X - 9],
            [X - w / 2, Y - 23, 'middle', X],
            [X - w / 2, Y + 8, 'middle', X],
          ]) {
            const q = [a, e, a + w, e + 15];
            if (
              q[0] < l ||
              q[2] > W - r ||
              q[1] < t + 18 ||
              q[3] > H - b ||
              box.some((o) => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1])
            )
              continue;
            box.push(q);
            h += T(
              tx,
              e + 12,
              c.t,
              an,
              watch.includes(c.t) ? '#f6f2ec' : '#b3aaa0',
              watch.includes(c.t) ? 'font-weight="700"' : '',
            );
            break;
          }
        }
        h += P.map(
          (c) =>
            `<circle cx="${x(c.g)}" cy="${y(c.y)}" r="12" fill="transparent" data-tip="${c.n}: growth ${f(c.g, 1)}%, yield ${f(c.y, 1)}%"/>`,
        ).join('');
        el.innerHTML = h;
      };
    draw();
    ro.observe(el);
    el._draw = draw;
  }
  function levelBox(t) {
    const k = levels(t);
    if (!k)
      return `<section class="sec"><h3 style="margin:0 0 6px">Support and resistance</h3><p class="dim">Not available: no daily high and low prices for this stock yet.</p></section>`;
    const at = (x, w) =>
        x ? `${w} EGP ${f(x.v)} (${pc((x.v / k.C - 1) * 100)})` : `no ${w.split(' ').pop()} level found`,
      row = (n, x) =>
        x
          ? `<tr><td class="name">${n}</td><td>${f(x.v)}</td><td>${pc((x.v / k.C - 1) * 100)}</td><td>${x.y ? '52-week ' + (n[0] === 'R' ? 'high' : 'low') : x.n + (x.n === 1 ? ' day' : ' days')}</td></tr>`
          : '';
    return `<section class="sec"><h3 style="margin:0 0 6px">Support and resistance</h3><p>Nearest ${at(k.S[0], 'support')}, nearest ${at(k.R[0], 'resistance')}. Performance: ${pc(k.day)} on the last day, ${pc(k.five)} over 5 listed days, ${pc(k.all)} since ${longDay(DAILY[t].r[0][0])}.</p>
 <svg class="chart" style="height:280px" id="b-${esc(t)}" role="img" aria-label="${esc(t)} daily price ranges with support and resistance levels"></svg><p class="small dim">Each bar runs from the day’s low to its high; the tick marks the close.${
   k.spike
     ? ` A one-day price spike on ${DAILY[t].r
         .filter((q) => q[1] > q[3] * 1.1)
         .map((q) => longDay(q[0]))
         .join(' and ')} is cut off and not used.`
     : ''
 }</p>
 ${
   read === '30'
     ? ''
     : `<div class="two"><section class="panel"><h3 style="margin-top:0">Levels from recent turning points</h3><div class="scroll"><table><thead><tr><th class="name">Level</th><th>EGP</th><th>From close</th><th>Touched on</th></tr></thead>${row('Resistance 2', k.R[1])}${row('Resistance 1', k.R[0])}${row('Support 1', k.S[0])}${row('Support 2', k.S[1])}</table></div></section>
 <section class="panel"><h3 style="margin-top:0">Levels for the next trading day</h3><div class="scroll"><table><thead><tr><th class="name">Level</th><th>EGP</th><th>From close</th></tr></thead>${[
   ['Resistance 2', 'R2'],
   ['Resistance 1', 'R1'],
   ['Pivot point', 'P'],
   ['Support 1', 'S1'],
   ['Support 2', 'S2'],
 ]
   .map(([n, q]) => `<tr><td class="name">${n}</td><td>${f(k.p[q])}</td><td>${pc((k.p[q] / k.C - 1) * 100)}</td></tr>`)
   .join('')}</table></div></section></div>`
 }
 ${read === 'full' ? `<p>A support is a price where falls have recently stopped; a resistance is a price where rises have stopped. The first table groups turning points of the listed days that lie within 1% of each other and counts the days that came within 0.5% of the level. More touches mean more traders have reacted there.</p><p>The second table uses the standard pivot formula on the last day’s high (${f(k.H)}), low (${f(k.L)}) and close (${f(k.C)}). It is only meant for the next session. Levels often break, above all after company news or an interest rate decision, and they say nothing about what the company is worth.</p>` : ''}</section>`;
  }
  /* ---------- PIECES ---------- */
  const READS = [
      ['30', '30 seconds'],
      ['3', '3 minutes'],
      ['full', 'Full article'],
    ],
    VIEWS = [
      ['overview', 'Overview'],
      ['news', 'News'],
      ['analyse', 'Analyse stocks'],
      ['watchlist', 'Watchlist'],
      ['groups', 'Growth and income'],
      ['ideas', 'Find stocks'],
      ['planner', 'Portfolio planner'],
      ['summary', 'Summary table'],
    ];
  const readBtns = () =>
      READS.map(([k, l]) => `<button data-read="${k}" aria-pressed="${read === k}">${l}</button>`).join(''),
    seg = () => `<div class="seg" aria-label="Reading length">${readBtns()}</div>`;
  const srcs = (l) =>
    `<p class="small dim">Sources: ${l.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>`).join(', ')}</p>`;
  function line(id, pts, fair, dp) {
    const el = document.getElementById(id);
    if (!el || !pts || pts.length < 2) return;
    const draw = () => {
      const W = el.clientWidth,
        H = 270,
        l = 8,
        r = 64,
        t = 22,
        b = 30;
      if (!W) return;
      let v = pts.map((p) => p[1]);
      if (fair) v = v.concat(fair);
      let lo = Math.min(...v),
        hi = Math.max(...v);
      const m = (hi - lo) * 0.12 || 1;
      lo -= m;
      hi += m;
      const T = pts.map((p) =>
          Date.parse((/ \d\d$/.test(p[0]) ? p[0] : p[0] + ' 26').replace(/ (\d\d)$/, ' 20$1') + ' UTC'),
        ),
        x = (i) => l + 14 + ((T[i] - T[0]) * (W - l - r - 28)) / (T.at(-1) - T[0]),
        y = (q) => t + ((hi - q) * (H - t - b)) / (hi - lo),
        n = dp ?? 2;
      el.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const lab = new Set([pts.length - 1]);
      let edge = x(pts.length - 1);
      for (let i = pts.length - 2; i >= 0; i--)
        if (edge - x(i) > 82) {
          lab.add(i);
          edge = x(i);
        }
      el.innerHTML =
        [0, 1, 2, 3]
          .map((i) => {
            const q = lo + ((hi - lo) * i) / 3;
            return `<line x1="${l}" x2="${W - r}" y1="${y(q)}" y2="${y(q)}" stroke="#2a2321"/><text x="${W - r + 8}" y="${y(q) + 4}" fill="#b3aaa0" font-size="13">${f(q, n > 1 && hi < 1000 ? 1 : 0)}</text>`;
          })
          .join('') +
        (fair
          ? `<line x1="${l}" x2="${W - r}" y1="${y(fair)}" y2="${y(fair)}" stroke="#5fd0a5" stroke-width="2" stroke-dasharray="6 5"/><text x="${l + 4}" y="${y(fair) - 7}" fill="#f6f2ec" font-size="13">Model value ${f(fair)}</text>`
          : '') +
        `<polyline points="${pts.map((p, i) => x(i) + ',' + y(p[1])).join(' ')}" fill="none" stroke="#e08f10" stroke-width="2"/>` +
        pts
          .map(
            (p, i) =>
              `<circle cx="${x(i)}" cy="${y(p[1])}" r="5" fill="#e08f10" stroke="#141113" stroke-width="2"/><rect x="${x(i) - 22}" y="0" width="44" height="${H}" fill="transparent" data-tip="${esc(p[0])}: ${f(p[1], n)}"/>` +
              (!lab.has(i)
                ? ''
                : `<text x="${x(i)}" y="${H - 8}" fill="#b3aaa0" font-size="13" text-anchor="${i ? 'middle' : 'start'}">${esc(p[0])}</text>`),
          )
          .join('');
    };
    draw();
    ro.observe(el);
    el._draw = draw;
  }
  const ro = globalThis.ResizeObserver && new ResizeObserver((es) => es.forEach((e) => e.target._draw?.()));

  function ring() {
    const k = watch.filter((t) => get(t) && hold[t]?.[0] > 0),
      rows = k.map((t) => ({ t, v: hold[t][0] * get(t).p, c: hold[t][0] * hold[t][1] })),
      V = rows.reduce((a, r) => a + r.v, 0),
      C = rows.reduce((a, r) => a + r.c, 0);
    rows.sort((a, b) => b.v - a.v);
    const show = rows.slice(0, 5),
      rest = rows.slice(5);
    if (rest.length)
      show.push({ t: 'Other', v: rest.reduce((a, r) => a + r.v, 0), c: rest.reduce((a, r) => a + r.c, 0) });
    const colour = (t) => (t === 'Other' ? '#8c847b' : COL[((watch.indexOf(t) % 5) + 5) % 5]);
    const taken = new Set();
    show.forEach((r) => {
      let c = colour(r.t);
      if (taken.has(c)) c = COL.find((q) => !taken.has(q)) || c;
      taken.add(c);
      r.col = c;
    });
    const R = 88,
      L = 2 * Math.PI * R;
    let off = 0;
    const arcs = show
      .map((r) => {
        const w = (r.v / V) * L,
          g = show.length > 1 ? 3 : 0,
          o = off;
        off += w;
        return `<circle cx="115" cy="115" r="${R}" fill="none" stroke="${r.col}" stroke-width="26" stroke-dasharray="${Math.max(w - g, 1)} ${L}" stroke-dashoffset="${-o}" transform="rotate(-90 115 115)" data-tip="${esc(r.t)}: ${f((r.v / V) * 100, 1)}% of value, ${r.c ? pc((r.v / r.c - 1) * 100) : '–'}"/>`;
      })
      .join('');
    const gain = C ? (V / C - 1) * 100 : 0;
    return `<div class="ringbox"><svg viewBox="0 0 230 230" role="img" aria-label="Portfolio return ${C ? pc(gain) : 'not available'}"><circle cx="115" cy="115" r="${R}" fill="none" stroke="#221d1c" stroke-width="26"/>${V ? arcs : ''}<text x="115" y="113" text-anchor="middle" font-size="30" font-weight="800" fill="#f6f2ec">${C ? pc(gain) : '–'}</text><text x="115" y="138" text-anchor="middle" font-size="14" fill="#b3aaa0">${C ? (V >= C ? '+' : '-') + 'EGP ' + f(Math.abs(V - C), 0) : 'Add holdings'}</text></svg>
 <table class="leg"><thead><tr><th class="name">Holding</th><th>Share</th><th>Return</th></tr></thead><tbody>${show.map((r) => `<tr><td class="name"><span class="sw" style="background:${r.col}"></span>${esc(r.t)}</td><td>${f((r.v / V) * 100, 0)}%</td><td style="color:${r.v >= r.c ? 'var(--good)' : 'var(--low)'}">${r.c ? pc((r.v / r.c - 1) * 100) : '–'}</td></tr>`).join('')}</tbody></table></div>`;
  }

  const Views = {
    overview() {
      const s = watch.filter(get);
      return `<div class="hero"><svg viewBox="0 0 1000 330" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#1a0805"/><stop offset=".55" stop-color="#8c2f07"/><stop offset="1" stop-color="#f0861a"/></linearGradient><radialGradient id="sun"><stop stop-color="#fff0b8"/><stop offset=".25" stop-color="#ffc24a"/><stop offset="1" stop-color="#ff7a00" stop-opacity="0"/></radialGradient><linearGradient id="au" x2="0" y2="1"><stop stop-color="#ffe49a"/><stop offset=".5" stop-color="#dc921d"/><stop offset="1" stop-color="#6b3606"/></linearGradient><linearGradient id="au2" x2="0" y2="1"><stop stop-color="#b96a12"/><stop offset="1" stop-color="#3a1b04"/></linearGradient></defs><rect width="1000" height="330" fill="url(#sky)"/><circle cx="640" cy="150" r="230" fill="url(#sun)"/>
 <g fill="#2a0d04" opacity=".5"><path d="M0 70q180-34 380 4t620-20v18q-300 40-560 22T0 92zM240 128q220-22 420 4t340-8v12q-260 22-420 12t-340 2z"/></g>
 ${[...Array(15)]
   .map((_, i) => {
     const h = [1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 4, 3, 2, 1][i] * 27;
     return `<rect x="${430 + i * 28}" y="${300 - h}" width="24" height="${h}" fill="url(#au)"/><path d="M${454 + i * 28} ${300 - h}l5-5v${h}l-5 5z" fill="#5a2c05"/><path d="M${430 + i * 28} ${300 - h}l5-5h24l-5 5z" fill="#fff0bb"/>`;
   })
   .join('')}
 ${[...Array(9)]
   .map((_, i) => {
     const h = [1, 2, 3, 4, 5, 4, 3, 2, 1][i] * 24;
     return `<rect x="${790 + i * 22}" y="${300 - h}" width="19" height="${h}" fill="url(#au2)"/>`;
   })
   .join(
     '',
   )}<path d="M0 300q300-24 520-6t480-4v40H0z" fill="#1c0b04"/></svg><div class="shade"></div><div><span class="kick">Market brief, ${META.date}</span><h1>${BRIEF.a[0]}</h1></div></div>${seg()}
 <p>${BRIEF.a[1]}</p>${read !== '30' ? BRIEF.b.map((x) => `<h3 class="kick">${x[0]}</h3><p>${x[1]}</p>`).join('') : ''}${read === 'full' ? BRIEF.c.map((x) => `<h3 class="kick">${x[0]}</h3><p>${x[1]}</p>`).join('') + srcs(BRIEF.l) : ''}
 <div class="two"><section class="panel"><h2>Portfolio</h2><p class="small dim">Sample holdings, valued at the latest price found. Returns exclude dividends.</p>${ring()}<details id="hd"><summary>Enter my holdings</summary><table><thead><tr><th class="name">Stock</th><th>Shares</th><th>Average cost, EGP</th></tr></thead>${s.map((t) => `<tr><td class="name">${esc(t)}</td>${[0, 1].map((i) => `<td><input type="number" min="0" step="any" data-h="${esc(t)}" data-i="${i}" aria-label="${esc(t)} ${i ? 'average cost' : 'shares'}" value="${hold[t]?.[i] ?? ''}"></td>`).join('')}</tr>`).join('')}</table></details></section>
 <section class="panel"><h2>${META.indexTitle}</h2><p class="small dim">${META.indexNote}</p><svg class="chart" id="ix" role="img" aria-label="${META.indexTitle}, closing values"></svg><p class="small dim" style="margin:8px 0 0">${META.indexLevels}</p></section></div>
 <section class="sec"><h2>Latest news</h2>${NEWS.slice(0, 3)
   .map(
     (n) =>
       `<div class="art"><span class="kick small">${n.t.join(', ')}</span> <span class="small dim">${n.d}</span><h3 style="margin:2px 0 6px;color:var(--ink);font-size:18px">${n.h}</h3><p>${n.a}</p></div>`,
   )
   .join('')}<p style="margin-top:16px"><a href="#news">All news</a></p></section>`;
    },
    news() {
      const ts = ['All', 'Market', ...watch],
        l = NEWS.filter((n) => filter === 'All' || n.t.includes(filter));
      return `<div class="top"><h1>News</h1><p class="dim">${META.newsNote}</p></div>${seg()}<div class="tags">${ts.map((t) => `<button data-f="${esc(t)}" ${t === filter ? 'class="go"' : ''} aria-pressed="${t === filter}">${esc(t)}</button>`).join('')}</div>${l.map((n) => `<article class="art"><span class="kick small">${n.t.join(', ')}</span> <span class="small dim">${n.d}</span><h2>${n.h}</h2><p>${n.a}</p>${read !== '30' ? n.b.map((p) => `<p>${p}</p>`).join('') : ''}${read === 'full' ? n.c.map((x) => `<h3>${x[0]}</h3><p>${x[1]}</p>`).join('') : ''}${srcs(n.l)}</article>`).join('') || `<p style="margin-top:24px">No news for ${esc(filter)} in this run.</p>`}`;
    },
    analyse() {
      return `<div class="top"><h1>Analyse stocks</h1><p class="dim">Enter one or more tickers. The analysis covers fair value, dividend source, P/E and the price chart.</p></div>${seg()}<form id="ask" class="row"><input id="q" style="flex:1 1 220px" placeholder="For example ${META.example}" aria-label="Tickers" autocomplete="off"><button class="go">Analyse</button></form><p id="msg" class="small dim" style="margin-top:10px">This demo holds data for ${Object.keys(STOCKS).join(', ')}. For any other ticker you can enter the figures yourself.</p>${asked.map((t) => (get(t) ? stock(t) : manual(t))).join('')}`;
    },
    watchlist() {
      return `<div class="top"><h1>Watchlist</h1><p class="dim">Sample companies. Replace them with your own list.</p></div>${seg()}<form id="add" class="row"><input id="nt" style="flex:1 1 180px" maxlength="8" placeholder="Ticker, for example ${META.exampleAdd}" aria-label="Ticker to add" autocomplete="off"><button class="go">Add company</button><button type="button" id="cp">Copy watchlist.json</button></form><p id="msg" class="small dim" role="status" style="margin-top:10px">Changes are saved in this browser.</p>${watch.map((t) => (get(t) ? stock(t, 1) : manual(t, 1))).join('') || '<p>Your watchlist is empty.</p>'}`;
    },
    summary() {
      const all = [...new Set([...watch, ...asked])],
        k = all
          .filter(get)
          .map((t) => ({ t, s: get(t), v: value(get(t)).v, c: scores(get(t)) }))
          .sort((a, b) => (b.c.all ?? -1) - (a.c.all ?? -1)),
        wait = all.filter((t) => !get(t));
      const nm = (x) => `<td class="name"><a href="#s-${esc(x.t)}">${esc(x.t)}</a></td>`;
      return `<div class="top"><h1>Summary table</h1><p class="dim">All watchlist and analysed stocks, sorted by score.</p></div><section class="panel scroll"><table><thead><tr><th class="name">Stock</th><th style="text-align:left">Type</th><th>P/E</th><th>Forward P/E</th><th>Value</th><th>Growth</th><th>Quality</th><th>Safety</th><th>Capital return</th><th>Score</th></tr></thead><tbody>${k.map((x) => `<tr>${nm(x)}<td style="text-align:left">${kindText(x.t)}</td><td>${f(x.s.p / x.s.eps, 1)}</td><td>${x.s.feps ? f(x.s.p / x.s.feps, 1) : '–'}</td>${sc(x.c.value)}${sc(x.c.growth)}${sc(x.c.quality)}${sc(x.c.safety)}${sc(x.c.ret)}<td class="sc" style="color:${tone(x.c.all)}">${x.c.all ?? '–'}${x.c.all != null && x.c.n < 4 ? '*' : ''}<span class="pill"><i style="width:${x.c.all || 0}%;background:${tone(x.c.all)}"></i></span></td></tr>`).join('')}</tbody></table></section>
 <section class="sec"><h2>Signals and ratings</h2><div class="panel">${limits()}<div class="scroll" style="margin-top:14px"><table><thead><tr><th class="name">Stock</th><th>Price against value</th><th style="text-align:left">Signal from my limits</th><th style="text-align:left">Analyst rating</th><th>Average target</th><th>Target against price</th></tr></thead><tbody>${k
   .map((x) => {
     const g = signal(x.s, x.v),
       a = RATE[x.t];
     return `<tr>${nm(x)}<td>${x.v ? pc((x.s.p / x.v - 1) * 100) : '–'}</td><td style="text-align:left;color:${g[1]};font-weight:700">${g[0]}</td><td style="text-align:left">${a ? a[0] + ' (' + a[2] + ')' : '–'}</td><td>${a ? f(a[1]) : '–'}</td><td>${a ? pc((a[1] / x.s.p - 1) * 100) : '–'}</td></tr>`;
   })
   .join(
     '',
   )}</tbody></table></div><p class="small dim" style="margin:12px 0 0">The limits are sample settings until you change them. The signal compares two numbers and knows nothing about your situation. The number of analysts is in brackets.</p></div></section>
 <section class="sec"><h2>Support and resistance</h2><div class="panel scroll"><table><thead><tr><th class="name">Stock</th><th>Close, ${META.day}</th><th>Day</th><th>Support 2</th><th>Support 1</th><th>Resistance 1</th><th>Resistance 2</th><th>Pivot, next day</th></tr></thead><tbody>${k
   .map((x) => {
     const q = levels(x.t);
     return q
       ? `<tr>${nm(x)}<td>${f(q.C)}</td><td style="color:${q.day < 0 ? 'var(--low)' : 'var(--good)'}">${pc(q.day)}</td>${[q.S[1], q.S[0], q.R[0], q.R[1]].map((z) => `<td>${z ? f(z.v) + (z.y ? '*' : '') : '–'}</td>`).join('')}<td>${f(q.p.P)}</td></tr>`
       : `<tr>${nm(x)}<td colspan="7" class="dim" style="text-align:left">No daily prices yet</td></tr>`;
   })
   .join(
     '',
   )}</tbody></table><p class="small dim" style="margin:12px 0 0">Levels come from turning points between ${longDay(META.firstDay)} and ${longDay(META.day)}. A star marks a 52-week high or low, used when no recent turning point exists.</p></div></section>
 <section class="sec"><h2>Value and dividend</h2><div class="panel scroll"><table><thead><tr><th class="name">Stock</th><th>Price, EGP</th><th>Price date</th><th>Model value</th><th>Price against value</th><th>Dividend yield</th><th style="text-align:left">Dividend source</th></tr></thead><tbody>${k.map((x) => `<tr>${nm(x)}<td>${f(x.s.p)}</td><td>${esc(x.s.d)}</td><td>${f(x.v)}</td><td>${x.v ? pc((x.s.p / x.v - 1) * 100) : '–'}</td><td>${x.s.dps != null ? f((x.s.dps / x.s.p) * 100, 1) + '%' : '–'}</td><td style="text-align:left;white-space:normal;min-width:190px">${esc(x.s.src)}</td></tr>`).join('')}</tbody></table></div>${wait.length ? `<p class="small dim">Waiting for data: ${wait.map(esc).join(', ')}</p>` : ''}</section>
 <div class="note">Scores run from 0 to 100 and use draft formulas. A dash means the figure was not found. A star means that only three of the five measures were available, so the score is less reliable. A score is a sorting aid, not a buy or sell recommendation.</div>`;
    },
    groups() {
      const L = ALL.map((c) => ({ ...c, q: kind(c) })),
        pick = (k, lean) =>
          L.filter((c) => c.q && c.q.k === k && !!c.q.lean === lean).sort((a, b) =>
            k === 'Income' ? (b.y ?? 0) - (a.y ?? 0) : (b.g ?? -99) - (a.g ?? -99),
          ),
        G = pick('Growth', false),
        I = pick('Income', false),
        B = pick('Both', false),
        open = L.filter((c) => !c.q);
      const nt = (c) =>
        (YIELD2[c.t] && c.y < TH.y && YIELD2[c.t] >= TH.y
          ? ` Another source shows a ${f(YIELD2[c.t], 1)}% yield.`
          : '') +
        (STOCKS[c.t] &&
        c.q?.k === 'Income' &&
        (STOCKS[c.t].dps > STOCKS[c.t].eps || STOCKS[c.t].dps > (STOCKS[c.t].fcf ?? 1e9))
          ? ` Dividend above ${STOCKS[c.t].dps > STOCKS[c.t].eps ? 'earnings' : 'free cash flow'}.`
          : '');
      const tb = (l) =>
        l.length
          ? `<div class="scroll"><table class="gi"><thead><tr><th class="name">Company</th><th>Growth</th><th>Yield</th><th>P/E</th></tr></thead><tbody>${l.map((c) => `<tr><td class="name"><button class="lk" data-an="${c.t}">${c.t}</button>${watch.includes(c.t) ? ' <span class="small dim">on watchlist</span>' : ''}<br><span class="small dim" style="white-space:normal">${c.n}, ${c.sec.toLowerCase()}.${nt(c)}</span></td><td>${c.g == null ? '–' : f(c.g, 1) + '%'}</td><td>${c.y == null ? '–' : f(c.y, 1) + '%'}</td><td>${f(c.pe, 1)}</td></tr>`).join('')}</tbody></table></div>`
          : '<p class="dim">None at these settings.</p>';
      const col = (k, a, t) =>
        `<section class="panel"><h2><span class="sw" style="background:${GI[k]}"></span>${k}: ${a.length}</h2><p class="small dim">${t}</p>${tb(a)}${pick(k, true).length ? `<h3 style="margin-top:22px">Below the line, but leans to ${k.toLowerCase()}</h3>${tb(pick(k, true))}` : ''}</section>`;
      const pv = watch
          .filter((t) => get(t) && hold[t]?.[0] > 0)
          .map((t) => ({ k: kindOf(t), v: hold[t][0] * get(t).p })),
        V = pv.reduce((a, x) => a + x.v, 0),
        sh = (k) => f((pv.filter((x) => x.k && x.k.k === k).reduce((a, x) => a + x.v, 0) / V) * 100, 0);
      return `<div class="top"><h1>Growth and income</h1><p class="dim">${ALL.length} ${META.companies}, divided by where the return mainly comes from: rising profits or paid dividends.</p></div>
 <section class="panel"><div class="sl">${slide('g', 'Growth: forecast profit growth a year, at least', 5, 40, 'th', TH.g)}${slide('y', 'Income: dividend yield, at least', 1, 15, 'th', TH.y)}</div><svg class="chart" style="height:400px;margin-top:10px" id="gi" role="img" aria-label="Scatter chart of forecast profit growth and dividend yield by company"></svg><p class="small dim" style="margin:0">Only companies with both figures are drawn. A hollow dot is below both lines and only leans to that group. Labels show the watchlist and the outer points; point at a dot for the rest.</p></section>
 ${V ? `<p style="margin-top:18px">Sample portfolio by value: ${sh('Growth')}% growth, ${sh('Income')}% income, ${sh('Both')}% both.</p>` : ''}
 <section class="panel" style="margin-top:18px"><h2><span class="sw" style="background:${GI.Both}"></span>Both: ${B.length}</h2><p class="small dim">Growth and dividend are both above the line.</p>${tb(B)}</section>
 <div class="two" style="align-items:start">${col('Growth', G, 'Return expected mainly from rising profits and share price. Little or no dividend.')}${col('Income', I, 'Return comes mainly from dividends. Profits grow slowly, shrink or have no forecast.')}</div>
 ${open.length ? `<p class="small dim">Not divided, because growth and dividend figures are missing or not positive: ${open.map((c) => c.n + ' (' + c.t + ')').join(', ')}.</p>` : ''}
 <section class="sec"><h2>How to read the two groups</h2>${META.groupsHow.map((p) => `<p>${p}</p>`).join('')}</section>
 <div class="note">${META.groupsNote}</div>`;
    },
    planner() {
      const L = planList(),
        ch = PL.pick.map((x) => ({ ...ALL.find((c) => c.t === x.t), G: x.G })).filter((c) => c.p),
        nG = ch.filter((c) => c.G === 'G').length,
        nI = ch.length - nG;
      const list = (G, title, sub) =>
        `<section class="panel"><h2>${title}: EGP ${f((PL.amt * (G === 'G' ? PL.gp : 100 - PL.gp)) / 100, 0)}</h2><p class="small dim">${sub}</p><div class="pick small dim" style="min-height:30px;color:var(--dim)"><span></span><span>Company</span><span>Growth</span><span>Yield</span></div>${
          [
            ...new Map(
              [
                ...L[G].slice(0, 10),
                ...PL.pick
                  .filter((x) => x.G === G)
                  .map((x) => ALL.find((c) => c.t === x.t))
                  .filter(Boolean),
              ].map((c) => [c.t, c]),
            ).values(),
          ]
            .map((c) => {
              const on = PL.pick.some((x) => x.t === c.t && x.G === G),
                other = PL.pick.some((x) => x.t === c.t && x.G !== G);
              return `<label class="pick"><input type="checkbox" id="pk-${G}-${c.t}" data-pk="${c.t}" data-g="${G}" ${on ? 'checked' : ''} ${other ? 'disabled' : ''}><span>${c.n} <span class="small dim">${c.t}${other ? ', used in the other group' : ''}</span></span><span>${c.g == null ? '–' : f(c.g, 0) + '%'}</span><span>${c.y == null ? '–' : f(c.y, 1) + '%'}</span></label>`;
            })
            .join('') || '<p class="dim">No company passes these rules.</p>'
        }</section>`;
      const sel = (id, v, o) =>
        `<select id="${id}" data-pl="${id.slice(3)}">${o.map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
      return `<div class="top"><h1>Portfolio planner</h1><p class="dim">Enter an amount and a mix. Your rules sort the companies, you choose, and the planner calculates the split and three possible results after one year.</p></div>
 <section class="panel"><div class="sl"><label>Amount to invest, EGP<input id="pl-amt" data-pl="amt" type="number" min="0" step="1000" value="${PL.amt}"></label><label>Growth <b class="num" style="color:var(--ink)">${PL.gp}%</b>, income <em class="num" style="color:var(--ink);font-style:normal;font-weight:700">${100 - PL.gp}%</em><input id="pl-gp" data-pl="gp" type="range" min="0" max="100" step="5" value="${PL.gp}"></label><label>Gain I hope for in one year, %<input id="pl-goal" data-pl="goal" type="number" min="0" max="500" value="${PL.goal}"></label></div></section>
 <section class="sec"><h2>1. My selection rules</h2><div class="panel"><div class="sl"><label>Sort growth companies by${sel(
   'pl-rg',
   PL.rg,
   [
     ['m', 'Largest company'],
     ['g', 'Highest forecast growth'],
     ['pe', 'Lowest P/E'],
   ],
 )}</label><label>Sort income companies by${sel('pl-ri', PL.ri, [
   ['m', 'Largest company'],
   ['y', 'Highest dividend yield'],
   ['pe', 'Lowest P/E'],
 ])}</label><label>Companies per group<input id="pl-n" data-pl="n" type="number" min="1" max="8" value="${PL.n}"></label><label>Smallest company size, EGP billion<input id="pl-size" data-pl="size" type="number" min="0" max="200" value="${PL.size}"></label></div>
 <label class="chk"><input id="pl-sec" data-pl="sec" type="checkbox" ${PL.sec ? 'checked' : ''}>When filling, take only one company per sector in each group</label><label class="chk"><input id="pl-avoid" data-pl="avoid" type="checkbox" ${PL.avoid ? 'checked' : ''}>Leave out dividends known to exceed earnings or free cash flow</label><div class="row" style="margin-top:8px"><button class="go" id="plfill">Fill with the top matches</button><button id="plclear">Clear</button></div></div></section>
 <section class="sec"><h2>2. My companies</h2><div class="two" style="margin-top:0;align-items:start">${list('G', 'Growth', 'Companies in the groups Growth and Both.')}${list('I', 'Income', 'Companies in the groups Income and Both.')}</div></section>
 ${ch.length ? plan(ch, nG, nI) : '<section class="sec"><h2>3. Split and possible results</h2><p>Tick companies above, or fill the lists with the top matches of your rules.</p></section>'}
 <div class="note">This is a calculator, not investment advice. The planner does not know your income, debts, tax or how much loss you can bear. The companies follow only from the rules on this page. Speak to a licensed adviser before you invest.</div>`;
    },
    ideas() {
      const c = [
        ['pe', (s) => s.p / s.eps, (x) => x <= F.pe, (x) => f(x, 1)],
        ['roe', (s) => s.roe, (x) => x >= F.roe, (x) => f(x, 0) + '%'],
        ['dy', (s) => (s.dps == null ? null : (s.dps / s.p) * 100), (x) => x >= F.dy, (x) => f(x, 1) + '%'],
        ['de', (s) => s.de, (x) => x <= F.de, (x) => f(x, 2)],
      ];
      const l = Object.keys(STOCKS)
        .filter((t) => !watch.includes(t))
        .map((t) => {
          const s = STOCKS[t],
            q = c.map(([k, g, ok, sh]) => {
              const x = g(s);
              return x == null ? { h: '–', m: null } : { h: sh(x), m: ok(x) };
            });
          return { t, s, q, n: q.filter((x) => x.m).length, miss: q.filter((x) => x.m === null).length };
        })
        .sort((a, b) => b.n - a.n || a.t.localeCompare(b.t));
      return `<div class="top"><h1>Find stocks</h1><p class="dim">Set what you look for. The table shows which companies outside your watchlist match.</p></div><section class="panel"><div class="sl">${slide('pe', 'Highest P/E', 4, 40, 'fl', F.pe)}${slide('roe', 'Lowest return on equity', 0, 40, 'fl', F.roe)}${slide('dy', 'Lowest dividend yield', 0, 12, 'fl', F.dy)}${slide('de', 'Highest debt to equity', 0, 2, 'fl', F.de)}</div></section>
 <section class="panel scroll" style="margin-top:18px"><table><thead><tr><th class="name">Stock</th><th>Filters met</th><th>P/E</th><th>Return on equity</th><th>Dividend yield</th><th>Debt to equity</th><th style="text-align:left">Analyst rating</th><th></th></tr></thead><tbody>${l.map((x) => `<tr><td class="name"><b>${x.t}</b><br><span class="small dim" style="white-space:normal">${esc(x.s.n)}</span></td><td>${x.n} of 4</td>${x.q.map((z) => `<td style="color:${z.m === null ? 'var(--dim)' : z.m ? 'var(--good)' : 'var(--low)'}">${z.m === null ? '' : z.m ? '✓ ' : '✗ '}${z.h}</td>`).join('')}<td style="text-align:left">${RATE[x.t] ? RATE[x.t][0] : '–'}</td><td><button data-an="${x.t}">Analyse</button></td></tr>`).join('')}</tbody></table>${l.length ? '' : '<p>All companies with data are on your watchlist.</p>'}</section>
 <section class="sec"><h2>What to check first</h2>${l.map((x) => `<div class="art" style="padding:14px 0"><b>${x.t}, ${esc(x.s.n)}</b><p style="margin:4px 0 0">${esc(x.s.risk)}</p></div>`).join('')}</section>
 <div class="note">This is a filter over the few companies this demo has data for, not over the whole exchange, and not a list of recommendations. A dash means the figure was not found and does not count as met. Bank debt is not comparable, so it stays blank. ${META.priceNote}</div>`;
    },
  };

  function stock(t, inList) {
    const s = get(t),
      m = value(s),
      v = m.v,
      gap = v ? (s.p / v - 1) * 100 : null,
      pe = s.p / s.eps,
      cov = [
        ['of earnings', s.eps],
        ['of free cash flow', s.fcf],
        ['of operating cash', s.ocf],
      ].filter((x) => x[1] != null);
    return `<article class="art" id="a-${esc(t)}"><div class="row" style="justify-content:space-between"><div><span class="kick small">${esc(t)}, ${esc(s.sec)}${kindOf(t) ? ', ' + kindText(t).toLowerCase() : ''}</span><h2 style="font-size:26px">${esc(s.n)}</h2></div><div class="row">${inList ? `<button data-rm="${esc(t)}">Remove</button>` : (watch.includes(t) ? '' : `<button data-addw="${esc(t)}">Add to watchlist</button>`) + `<button data-close="${esc(t)}">Close</button>`}</div></div>
 <p style="font-size:18px">${v ? `The price is ${Math.abs(gap) < 3 ? 'close to' : f(Math.abs(gap), 0) + '% ' + (gap > 0 ? 'above' : 'below')} the model value of EGP ${f(v)}.` : 'No model value, because owner earnings are missing or negative.'} The dividend source is: ${esc(s.src.toLowerCase())}.</p>
 <div class="facts num"><div><span>Price, ${esc(s.d)}</span><b>${f(s.p)}</b></div><div><span>Model value</span><b style="color:var(--gold)">${f(v)}</b></div><div><span>With ${A.mos}% safety margin</span><b>${f(v ? v * (1 - A.mos / 100) : null)}</b></div><div><span>P/E</span><b>${f(pe, 1)}</b></div><div><span>Dividend yield</span><b>${s.dps != null ? f((s.dps / s.p) * 100, 1) + '%' : '–'}</b></div></div>
 ${sigbox(t, s, v)}
 ${levelBox(t)}
 ${s.s && (read !== '30' || !DAILY[t]) ? `<h3 style="margin-top:26px">Longer price history and model value</h3><svg class="chart" id="c-${esc(t)}" role="img" aria-label="${esc(t)} closing prices and model value"></svg><p class="small dim">Single closing prices, joined by straight lines and not adjusted for share issues.${META.tradingView ? ` <a href="https://www.tradingview.com/symbols/EGX-${esc(t)}/" target="_blank" rel="noopener">Open the live chart on TradingView</a>` : ''}</p>` : ''}${LIVE ? `<div class="tv" data-tv="${esc(t)}"></div>` : ''}
 ${
   read === '30'
     ? ''
     : `<div class="two"><section class="panel"><h3 style="margin-top:0">Where the dividend comes from</h3><p><b>${esc(s.src)}.</b> ${esc(s.why)}</p>${
         cov.length && s.dps > 0
           ? `<p class="small dim">Dividend of EGP ${f(s.dps)} a share as a part…</p>` +
             cov
               .map(([l, x]) => {
                 const q = x > 0 ? (s.dps / x) * 100 : null;
                 return `<div class="bar"><span>${l}</span><div class="trk"><i style="width:${q == null ? 0 : Math.min(q, 100)}%"></i></div><em>${q == null ? 'negative' : f(q, 0) + '%'}</em></div>`;
               })
               .join('')
           : ''
       }</section>
 <section class="panel"><h3 style="margin-top:0">P/E against the list</h3>${[...new Set([t, ...watch])]
   .filter(get)
   .map((u) => [u, get(u).p / get(u).eps])
   .filter((x) => x[1] > 0)
   .sort((a, b) => a[1] - b[1])
   .map(
     ([u, x]) =>
       `<div class="bar" style="grid-template-columns:60px minmax(0,1fr) 46px"><span>${esc(u)}</span><div class="trk"><i style="width:${Math.min((x / 20) * 100, 100)}%;${u === t ? '' : 'background:#5b4c3c'}"></i></div><em>${f(x, 1)}</em></div>`,
   )
   .join(
     '',
   )}<p class="small dim">Price divided by the last earnings per share${s.eps ? ', here EGP ' + f(s.eps) : ''}. A P/E of ${f(pe, 1)} equals an earnings yield of ${f(100 / pe, 1)}%.</p></section></div><h3>Main risk</h3><p>${esc(s.risk)}</p>`
 }
 ${read === 'full' ? full(t, s, m) : ''}${s.links ? srcs(s.links) : ''}<p class="small dim">Information, not investment advice. Growth and return assumptions are samples.</p></article>`;
  }
  function sigbox(t, s, v) {
    const g = signal(s, v),
      a = RATE[t];
    return `<div class="two"><section class="panel"><h3 style="margin-top:0">Signal from my limits</h3><p style="font-size:20px;font-weight:700;margin:0 0 6px;color:${g[1]}">${g[0]}</p>${g[2] ? `<p class="small dim" style="margin:0">Lower limit EGP ${f(g[2])}, upper limit EGP ${f(g[3])}. <a href="#summary">Change my limits</a></p>` : ''}</section>
 <section class="panel"><h3 style="margin-top:0">Published analyst rating</h3>${a ? `<p style="font-size:20px;font-weight:700;margin:0 0 6px">${a[0]}</p><p class="small dim" style="margin:0">${a[2]} analysts, read for ${a[3]}. Average target EGP ${f(a[1])}, ${pc((a[1] / s.p - 1) * 100)} against the price shown.</p>` : '<p class="dim" style="margin:0">No rating found.</p>'}</section></div>`;
  }
  function full(t, s, m) {
    const lab = s.bank ? ['Return on equity', 'Excess profit'] : ['Growth', 'Owner earnings'];
    return `<section class="panel" style="margin:20px 0"><h3 style="margin-top:0">How the model value is built</h3><p>${esc(s.basis)}</p><p>Ten years are forecast. ${s.bank ? '' : `Growth starts at ${f(s.g * 100, 0)}% a year for five years and then slows to ${A.gt}%. `}The required return starts at ${A.r0}% and falls to ${A.r1}%, on the assumption that Egyptian interest rates come down over the decade.</p>
 <div class="sl">${[
   ['r0', 'Required return today', 16, 34],
   ['r1', 'Required return in 10 years', 12, 24],
   ['gt', 'Growth after year 10', 2, 10],
   ['mos', 'Safety margin (my lower limit)', 0, 50],
 ]
   .map(
     ([k, l, a, b]) =>
       `<label>${l}: <b class="num" style="color:var(--ink)">${A[k]}%</b><input type="range" min="${a}" max="${b}" value="${A[k]}" data-a="${k}"></label>`,
   )
   .join('')}</div>
 <h3>If the assumptions are wrong</h3><div class="scroll"><table><thead><tr><th class="name">Required return today</th>${[-5, 0, 5].map((d) => `<th>${s.bank ? 'Return on equity' : 'Growth'} ${d ? (d > 0 ? '+' : '') + (s.bank ? d / 2 : d) + ' pts' : 'as set'}</th>`).join('')}</tr></thead>${[-3, 0, 3].map((d) => `<tr><td class="name">${A.r0 + d}%</td>${[-0.05, 0, 0.05].map((g) => `<td ${d || g ? '' : 'style="color:var(--gold);font-weight:700"'}>${f(value(s, { r0: A.r0 + d, dg: g }).v)}</td>`).join('')}</tr>`).join('')}</table></div>
 <details><summary>Year by year</summary><div class="scroll"><table><thead><tr><th class="name">Year</th><th>${lab[0]}</th><th>${lab[1]}, EGP</th><th>Required return</th><th>Worth today, EGP</th></tr></thead>${m.rows.map((r) => `<tr><td class="name">${r[0]}</td><td>${f(r[1] * 100, 1)}%</td><td>${f(r[2])}</td><td>${f(r[3] * 100, 1)}%</td><td>${f(r[4])}</td></tr>`).join('')}</table></div></details></section>`;
  }
  const FIELDS = [
    ['p', 'Price', 1],
    ['eps', 'Earnings per share', 1],
    ['fcf', 'Free cash flow per share', 1],
    ['ocf', 'Operating cash flow per share'],
    ['dps', 'Dividend per share', 1],
    ['roe', 'Return on equity, %'],
    ['de', 'Debt to equity'],
    ['g', 'Growth years 1-5, %', 1],
  ];
  function manual(t, inList) {
    return `<article class="art"><div class="row" style="justify-content:space-between"><h2>${esc(t)}</h2><button ${inList ? 'data-rm' : 'data-close'}="${esc(t)}">${inList ? 'Remove' : 'Close'}</button></div><p>No data for this ticker yet. The finished dashboard fills it on the next agent run. To see the analysis now, enter the figures in EGP.</p><form class="man" data-t="${esc(t)}"><div class="sl">${FIELDS.map(([k, l, r]) => `<label>${l}${r ? '' : ' (optional)'}<input type="number" step="any" name="${k}" ${r ? 'required' : ''}></label>`).join('')}</div><p style="margin-top:14px"><button class="go">Calculate</button></p></form></article>`;
  }

  /* ---------- RENDER AND EVENTS ---------- */
  const LIVE =
    META.tradingView && /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(globalThis.location?.hostname ?? '');
  function render(keep) {
    const y = scrollY;
    let h = location.hash.slice(1) || 'overview',
      jump = '';
    if (h.startsWith('s-')) {
      jump = h.slice(2);
      h = watch.includes(jump) ? 'watchlist' : 'analyse';
    }
    if (!Views[h]) h = 'overview';
    $('#links').innerHTML = VIEWS.map(
      ([k, l]) =>
        `<a href="#${k}" ${k === h ? 'aria-current="page"' : ''}>${l}</a>${k === h && k !== 'summary' && k !== 'ideas' && k !== 'groups' && k !== 'planner' ? `<div class="sub">${readBtns()}</div>` : ''}`,
    ).join('');
    $('#wl').innerHTML = watch.map((t) => `<a href="#s-${esc(t)}" class="small">${esc(get(t)?.n || t)}</a>`).join('');
    const op = [...document.querySelectorAll('#view details')].map((d) => d.open);
    $('#view').innerHTML = Views[h]();
    if (keep) document.querySelectorAll('#view details').forEach((d, i) => (d.open = !!op[i]));
    line('ix', INDEX, null, 0);
    scatter();
    for (const t of new Set([...watch, ...asked])) {
      const s = get(t);
      if (s?.s) line('c-' + t, s.s, value(s).v);
      bars(t);
    }
    if (LIVE)
      document.querySelectorAll('[data-tv]').forEach((d) => {
        const c = document.createElement('script');
        c.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js';
        c.async = true;
        c.textContent = JSON.stringify({
          symbol: 'EGX:' + d.dataset.tv,
          interval: 'D',
          theme: 'dark',
          autosize: true,
          timezone: 'Africa/Cairo',
          locale: 'en',
        });
        d.innerHTML = '<div class="tradingview-widget-container__widget" style="height:100%"></div>';
        d.append(c);
      });
    // On small screens the menu scrolls sideways: keep the current tab in sight
    const links = $('#links'),
      current = links.querySelector('[aria-current]');
    links.scrollLeft = current.offsetLeft - (links.clientWidth - current.offsetWidth) / 2;
    // Wide tables can also be scrolled with the keyboard
    document.querySelectorAll('.scroll').forEach((d) => {
      if (d.scrollWidth > d.clientWidth) d.tabIndex = 0;
    });
    if (keep) scrollTo(0, y);
    else if (jump) document.getElementById('a-' + jump)?.scrollIntoView();
    else scrollTo(0, 0);
  }
  const norm = (s) =>
      s
        .toUpperCase()
        .split(/[\s,;]+/)
        .filter(Boolean),
    ok = (t) => /^[A-Z0-9]{2,8}$/.test(t),
    say = (m) => {
      $('#msg').textContent = m;
    };
  function mount() {
    addEventListener('hashchange', () => render());
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      if (d.read) {
        read = d.read;
        save('read', read);
        render(1);
      } else if (d.f) {
        filter = d.f;
        render(1);
      } else if (d.rm) {
        watch = watch.filter((t) => t !== d.rm);
        save('watch', watch);
        render(1);
        say(d.rm + ' removed. Add it again with its ticker.');
      } else if (b.id === 'plfill') {
        planFill();
        save('plan', PL);
        render(1);
      } else if (b.id === 'plclear') {
        PL.pick = [];
        PL.w = {};
        save('plan', PL);
        render(1);
      } else if (b.id === 'plequal') {
        PL.w = {};
        save('plan', PL);
        render(1);
      } else if (d.an) {
        asked = [...new Set([d.an, ...asked])];
        save('asked', asked);
        location.hash = 's-' + d.an;
      } else if (d.close) {
        asked = asked.filter((t) => t !== d.close);
        save('asked', asked);
        render(1);
      } else if (d.addw) {
        watch.push(d.addw);
        save('watch', watch);
        render(1);
      } else if (b.id === 'cp') {
        const j = JSON.stringify({ updated: new Date().toLocaleDateString('sv'), tickers: watch }, null, 2);
        navigator.clipboard?.writeText(j).then(
          () => say('Copied. Paste it into data/watchlist.json in your repository.'),
          () => say(j),
        );
      }
    });
    document.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = e.target.id;
      if (id === 'ask') {
        const n = norm($('#q').value),
          bad = n.filter((t) => !ok(t)),
          g = n.filter(ok);
        if (!g.length) return say(bad.length ? 'Not a valid ticker: ' + bad.join(', ') : 'Enter a ticker first.');
        asked = [...new Set([...g, ...asked])];
        save('asked', asked);
        render(1);
        if (bad.length) say('Not a valid ticker: ' + bad.join(', '));
      } else if (id === 'add') {
        const t = norm($('#nt').value)[0] || '';
        if (!ok(t)) return say('Enter a ticker with 2 to 8 letters or digits.');
        if (watch.includes(t)) return say(t + ' is already on the list.');
        watch.unshift(t);
        save('watch', watch);
        render(1);
        say(t + ' added.');
      } else if (e.target.matches('.man')) {
        const t = e.target.dataset.t,
          o = {
            n: t,
            sec: 'your figures',
            d: 'entered by you',
            basis: 'Uses the free cash flow per share you entered.',
            risk: 'Not assessed. The agent adds this after reading the filings.',
          };
        for (const [k] of FIELDS) {
          const v = e.target.elements[k].value;
          if (v !== '') o[k] = +v;
        }
        o.g /= 100;
        o.b = o.fcf;
        o.src = !o.dps
          ? 'No dividend'
          : o.fcf >= o.dps
            ? 'Operational'
            : o.ocf >= o.dps
              ? 'Operational, but not covered after investment'
              : 'Not covered by cash flow';
        o.why = !o.dps
          ? 'The company pays no dividend.'
          : o.fcf >= o.dps
            ? 'Free cash flow covers the dividend.'
            : 'Free cash flow does not cover the dividend. Asset sales, debt or reserves may have filled the gap; the filings show which.';
        mine[t] = o;
        save('mine', mine);
        render(1);
      }
    });
    document.addEventListener('input', (e) => {
      if (e.target.id === 'pl-gp') {
        const l = e.target.parentElement;
        l.querySelector('b').textContent = e.target.value + '%';
        l.querySelector('em').textContent = 100 - e.target.value + '%';
        return;
      }
      if (e.target.id === 'pl-fall') {
        e.target.parentElement.querySelector('b').textContent = e.target.value + '%';
        return;
      }
      const d = e.target.dataset,
        k = d.a || d.fl || d.th;
      if (k)
        e.target.parentElement.querySelector('b').textContent = e.target.value + (k === 'pe' || k === 'de' ? '' : '%');
    });
    document.addEventListener('change', (e) => {
      const d = e.target.dataset,
        el = e.target;
      if (d.pl || d.pk || d.w) {
        const id = el.id;
        if (d.pl) {
          const k = d.pl;
          PL[k] =
            el.type === 'checkbox'
              ? +el.checked
              : /^r[gi]$/.test(k)
                ? el.value
                : Math.max(+el.min || 0, Math.min(el.max === '' ? 1e12 : +el.max, +el.value || 0));
          if (k === 'n') PL.n = Math.round(PL.n);
          if (k === 'gp') PL.w = {};
        } else if (d.pk) {
          PL.pick = PL.pick.filter((x) => x.t !== d.pk);
          if (el.checked) PL.pick.push({ t: d.pk, G: d.g });
          PL.w = {};
        } else PL.w[d.w] = Math.max(0, Math.min(100, +el.value || 0));
        save('plan', PL);
        render(1);
        document.getElementById(id)?.focus({ preventScroll: true });
        return;
      }
      if (d.a) {
        A[d.a] = +e.target.value;
        save('assume', A);
        const t = e.target.closest('article')?.id;
        render(1);
        document.querySelector(`${t ? '#' + CSS.escape(t) + ' ' : ''}[data-a="${d.a}"]`)?.focus();
        return;
      }
      if (d.th) {
        TH[d.th] = +e.target.value;
        save('type', TH);
        render(1);
        document.querySelector(`[data-th="${d.th}"]`)?.focus();
        return;
      }
      if (d.fl) {
        F[d.fl] = +e.target.value;
        save('filter', F);
        render(1);
        document.querySelector(`[data-fl="${d.fl}"]`)?.focus();
        return;
      }
      if (d.h) {
        (hold[d.h] ??= [0, 0])[d.i] = Math.max(0, +e.target.value || 0);
        save('hold', hold);
        render(1);
        document.querySelector(`[data-h="${d.h}"][data-i="${d.i}"]`)?.focus();
      }
    });
    document.addEventListener('pointermove', (e) => {
      const t = e.target.closest?.('[data-tip]'),
        p = $('#tip');
      if (!t) {
        p.style.display = 'none';
        return;
      }
      p.textContent = t.dataset.tip;
      p.style.display = 'block';
      p.style.left = Math.min(e.clientX + 12, innerWidth - p.offsetWidth - 8) + 'px';
      p.style.top = e.clientY - 42 + 'px';
    });
    render();
  }
  return { mount, value, scores, signal, levels, kind, cases, planList, planFill, plan, ring, getPlan: () => PL };
}
