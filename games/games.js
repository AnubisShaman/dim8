// =====================================================================
//  ІГРИ — окремий файл, вантажиться лише коли відкрили ігри. Збирає tools/games/build.py з tools/games/src.
//  Прогрес живе на телефоні одразу, копія й рейтинг — на сервері (cloud/src/games.js), спільні для 10 і 8 будинку.
// =====================================================================
const GK = {
  zm: { n: 'Гірлянда', d: 'Збирайте по три вогники', u: ['зірка', 'зірки', 'зірок'], bt: 'зірок', i: 0, lv: 1 },
  tet: { n: 'Тетріс', d: 'Рівні, 40 ліній або без кінця', u: ['очко', 'очки', 'очок'], bt: 'очок', i: 1, lv: 1 },
  sol: { n: 'Косинка', d: 'Кожен розклад точно складається', u: ['розклад', 'розклади', 'розкладів'], bt: 'розкладів складено', i: 2 },
  ms: { n: 'Сапер', d: 'Поля без вгадування', u: ['зірка', 'зірки', 'зірок'], bt: 'зірок', i: 3, lv: 1 },
  ttt: { n: 'Хрестики-нулики', d: 'Двадцять суперників або вдвох', u: ['перемога', 'перемоги', 'перемог'], bt: 'суперників', i: 4 },
  alias: { n: 'Еліас', d: '2–4 команди', i: 5, pty: 1 },
  spy: { n: 'Шпигун', d: '3–12 гравців', i: 6, pty: 1 }
};
const GK_SOLO = ['zm', 'tet', 'sol', 'ms', 'ttt'], GK_PTY = ['alias', 'spy'];
const GKM = {};   // ігри реєструють себе тут: { mount(el), key(e), help, leave() }
function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor((rnd || Math.random)() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// випадковість із зерном: однакова для всіх сусідів (виклик дня, номери розкладів)
function gkRnd(seed) { let h = 2166136261; for (const c of String(seed)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h >>>= 0; return () => { h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gkDay(t) { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Kiev' }).format(t ? new Date(t) : new Date()); } catch (e) { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); } }
const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const gkClamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- прогрес ----------
// gp(g): lv — відкритий рівень, st — зірки рядком '3120', b — рекорд для рейтингу, sk — майстерність −4…8, ls — поразок поспіль
let GP = null;
function gkInit() {
  if (GP) return GP;
  GP = gLoad('gp');
  if (!GP) {   // перше відкриття нових ігор: забираємо старі рекорди
    GP = {}; const z = gLoad('zmrun'), t = gLoad('ttt');
    if (z && z.lv > 1) { gp('zm').lv = Math.min(20, z.lv); gp('zm').st = '1'.repeat(gp('zm').lv - 1); gp('zm').b = gp('zm').lv - 1; }
    gp('tet').b = gLoad('tetbest') || 0; if (gLoad('solbest')) gp('sol').b = 1; if (gLoad('mswins')) gp('ms').sk = Math.min(2, gLoad('mswins') / 4); if (t && t.you > 5) gp('ttt').sk = 1;
    gkSave();
  }
  return GP;
}
function gp(g) { if (!GP) gkInit(); return GP[g] || (GP[g] = { lv: 1, st: '', b: 0, sk: 0, ls: 0, n: 0, w: 0 }); }
function gkSave() { GP.t = Date.now(); gSave('gp', GP); }
function gkStars(g) { let s = 0; for (const c of gp(g).st) s += +c; return s; }
function gkStar(g, lv, n) { const p = gp(g); let s = p.st; while (s.length < lv) s += '0'; if (+s[lv - 1] < n) s = s.slice(0, lv - 1) + n + s.slice(lv); p.st = s; }
// прогрес із сервера: беремо найкраще з двох телефонів
function gkMerge(o) {
  if (!o) return; let ch = 0;
  GK_SOLO.forEach(g => {
    const a = gp(g), b = o[g]; if (!b) return; const was = JSON.stringify(a);
    if ((b.n || 0) > a.n) { a.sk = b.sk || 0; a.ls = b.ls || 0; a.n = b.n; a.w = Math.max(a.w, b.w || 0); ['dn', 'mr'].forEach(k => { if (b[k]) a[k] = b[k]; }); }
    a.lv = Math.max(a.lv, b.lv || 1); a.b = Math.max(a.b, b.b || 0);
    String(b.st || '').split('').forEach((c, i) => { if (+c) gkStar(g, i + 1, +c); });
    if (JSON.stringify(a) !== was) ch = 1;
  });
  if (ch) gkSave();
}

// ---------- складність сама підлаштовується ----------
// q: −1 — одразу програв, −.4 — майже вдалось, .3 — ледь виграв, .7 — впевнено, 1 — надто легко
function gkSkill(g, q, w) {
  const p = gp(g); p.ls = w ? 0 : p.ls + 1;
  p.sk = +gkClamp(p.sk + q * .6 - (p.ls >= 2 ? .5 : 0), -4, 8).toFixed(2);
}
function gkSkTxt(sk) { return sk <= -2 ? 'легше' : sk < 1.5 ? 'звичайна' : sk < 3.5 ? 'підвищена' : 'майстер'; }

// ---------- сервер: черга результатів, що не губиться без інтернету ----------
const GKB = { b: gLoad('gmb'), t: 0, wait: 0 };
function gkNet() { return !isGuest() && !!(D && D.me && (D.me.state === 'accepted' || D.me.isAdmin)); }
function gkApi(d) { return api('gm', d); }
function gkBoard(b) { if (!b || !b.me) return; GKB.b = b; GKB.t = Date.now(); gSave('gmb', b); gSave('gmbt', GKB.t); }
function gkPull(cb) {
  if (!gkNet()) return;
  if (Date.now() - GKB.t < 45e3) return;
  GKB.t = Date.now();
  const first = !GKB.got; gkApi({ op: 'get' }).then(r => { if (first) { gkMerge(r.p); GKB.got = 1; } gkBoard(r); cb && cb(); gkFlush(); }).catch(() => { GKB.t = 0; });
}
function gkFlush() {
  const q = gLoad('gq') || []; if (!q.length || !gkNet() || GKB.wait) return Promise.resolve(null);
  GKB.wait = 1; const L = q.slice(0, 40), p = {}; GK_SOLO.forEach(g => { p[g] = gp(g); });
  return gkApi({ op: 'res', L: L, p: p }).then(r => { gSave('gq', (gLoad('gq') || []).slice(L.length)); gkBoard(r); return r; }).catch(() => null).then(r => { GKB.wait = 0; return r; });
}
// кінець партії. r: { w, s, st, lv, sec, q, m, c, cs }. Повертає обіцянку з місцем у рейтингу (або null)
function gkEnd(g, r) {
  const p = gp(g), lvm = r.m === undefined || r.m === 'lv'; p.n++; if (r.w) p.w++;
  if (!r.c) {
    if (r.q !== undefined) gkSkill(g, r.q, r.w);
    if (GK[g].lv && lvm && r.w) { gkStar(g, r.lv, r.st || 1); if (r.lv === p.lv) p.lv++; }
  }
  if (g === 'zm' || g === 'ms') p.b = gkStars(g); else if (g === 'sol' && r.w) p.b++; else if (g === 'tet' && r.m === 'inf') p.b = Math.max(p.b, r.s || 0); else if (g === 'ttt' && r.w && !r.c) p.b = Math.max(p.b, r.lv || 0);
  gkSave();
  return gkPush({ g: g, w: r.w ? 1 : 0, s: r.s || 0, st: r.st || 0, lv: r.lv || 0, sec: Math.round(r.sec || 0), b: p.b, m: r.m || '', c: r.c || '', cs: r.cs || 0 });
}
function gkPush(o) {
  if (!gkNet()) { try { awCheck(); } catch (e) {} return Promise.resolve(null); }
  gSave('gq', (gLoad('gq') || []).concat(o).slice(-120));
  return gkFlush().then(r => { try { awCheck(); } catch (e) {} return r; });
}
// час у грі рахуємо, лише коли гра справді на екрані; для компанії — одразу шлемо в статистику
const GKT = { g: '', s: 0, tot: 0 };
setInterval(() => {
  const on = route === 'game' && !document.hidden ? ui.game : '';
  if (GKT.g && route !== 'game') { const m = GKM[GKT.g], g = GKT.g; GKT.g = ''; if (m && m.leave) m.leave(); if (GK[g] && GK[g].pty && GKT.s >= 30) gkPush({ g: g, sec: GKT.s }); gkFlush(); }
  if (!on) return;
  if (GKT.g !== on) { GKT.g = on; GKT.s = 0; }
  GKT.s++; GKT.tot++;
  if (GKT.tot === 2700) toast('Ви граєте вже 45 хвилин. Може, перерва?');
}, 1000);
document.addEventListener('visibilitychange', () => { const m = route === 'game' && GKM[ui.game]; if (document.hidden && m && m.hide) m.hide(); });
addEventListener('keydown', e => { const m = route === 'game' && GKM[ui.game]; if (m && m.key && !document.querySelector('.gkov.on')) m.key(e); });

// ---------- звуки ігор: скляні дзвіночки (вимикаються там само, де звуки натискань) ----------
function gkSnd(kind, k) {
  if (!SND.on) return; const ac = actx(); if (!ac) return; if (ac.state === 'suspended') acGo(ac);
  const t0 = ac.currentTime + .005, tone = (f, v, d, at, to, type) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0 + at); if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + at + d); g.gain.setValueAtTime(0, t0 + at); g.gain.linearRampToValueAtTime(v, t0 + at + .005); g.gain.exponentialRampToValueAtTime(.0001, t0 + at + d); o.connect(g); g.connect(ac.destination); o.start(t0 + at); o.stop(t0 + at + d + .02); };
  const P = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24], nt = i => 659.25 * Math.pow(2, P[gkClamp(i, 0, P.length - 1)] / 12);
  if (kind === 'shot') tone(420, .05, .09, 0, 190);
  else if (kind === 'hit') tone(1250, .03, .05, 0, 900);
  else if (kind === 'tick') tone(880, .03, .05, 0, 700);
  else if (kind === 'drop') tone(190, .09, .1, 0, 80, 'triangle');
  else if (kind === 'flip') tone(520, .025, .06, 0, 780);
  else if (kind === 'pop') for (let i = 0; i < 3; i++) { tone(nt(k + i), .05, .28, i * .05); tone(nt(k + i) * 2.76, .012, .12, i * .05); }
  else if (kind === 'ice') [1760, 1480, 1318, 1108].forEach((f, i) => tone(f, .035, .4, i * .07));
  else if (kind === 'back') tone(260, .06, .55, 0, 780, 'triangle');
  else if (kind === 'boom') { tone(150, .22, .5, 0, 38); tone(90, .1, .35, .02, 30, 'triangle'); [1320, 1760, 2217].forEach((f, i) => tone(f, .025, .3, .05 + i * .05)); }
  else if (kind === 'full') [988, 1318, 1976].forEach((f, i) => tone(f, .04, .35, i * .08));
  else if (kind === 'gift') [784, 988, 1175, 1568].forEach((f, i) => tone(f, .045, .3, i * .06));
  else if (kind === 'warn') { tone(220, .08, .16, 0); tone(220, .08, .16, .24); }
  else if (kind === 'win') [523, 659, 784, 1047, 1318].forEach((f, i) => tone(f, .06, .5, i * .09));
  else if (kind === 'star') tone(nt(4 + k * 2), .06, .4, 0);
  else if (kind === 'lose') [523, 440, 349, 262].forEach((f, i) => tone(f, .06, .4, i * .14, f * .97, 'triangle'));
  acIdle();
}
function gkParty(n) { try { xburst(innerWidth / 2, innerHeight * .36, n || 40); } catch (e) {} }

// ---------- картка поверх гри: старт, пауза, підсумок (одна на всі ігри) ----------
function gkOv(o) {
  const el = document.getElementById('gkov'); if (!el) return;
  if (!o) { el.className = 'gkov'; el.innerHTML = ''; return; }
  el.innerHTML = '<div class="gkc" role="dialog" aria-modal="true">' + (o.st !== undefined ? '<div class="gkst" aria-label="Зірок: ' + o.st + ' з 3">' + [1, 2, 3].map(i => '<i class="' + (i <= o.st ? 'on' : '') + '" style="--d:' + (i * .16) + 's">' + GK_STAR + '</i>').join('') + '</div>' : o.ic !== undefined ? gkPic(o.ic, 'big') : '') +
    '<h3>' + o.t + '</h3>' + (o.big ? '<strong>' + o.big + '</strong>' : '') + (o.s ? '<p>' + o.s + '</p>' : '') + (o.html || '') +
    (o.rows ? '<div class="gkr">' + o.rows.map(r => '<div><b>' + r[0] + '</b><span>' + r[1] + '</span></div>').join('') + '</div>' : '') +
    '<div class="gkx" id="gkx" aria-live="polite"></div><div class="gkb">' + o.b.map((b, i) => '<button class="btn ' + (i ? 'ghost' : 'yellow') + '" onclick="' + b[1] + '">' + b[0] + '</button>').join('') + '</div></div>';
  el.className = 'gkov on'; if (o.st) for (let i = 1; i <= o.st; i++) setTimeout(() => { if (el.classList.contains('on')) gkSnd('star', i); }, 160 * i);
  const f = el.querySelector('.gkb .btn'); if (f) try { f.focus({ preventScroll: true }); } catch (e) {}
}
const GK_STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.600l2.900 6.100 6.600.9-4.800 4.600 1.200 6.600L12 17.600l-5.900 3.200 1.200-6.600L2.500 9.600l6.600-.9z" fill="currentColor" stroke="currentColor" stroke-width="1.400" stroke-linejoin="round"/></svg>';
function gkLights(n) { return n + ' ' + plural(n, 'вогник', 'вогники', 'вогників'); }
// рядок про вогники й місце — зʼявляється, щойно відповість сервер
function gkGain(pr, g, c) {
  pr.then(r => {
    const e = document.getElementById('gkx'); if (!e) return; if (!r || !r.me) { if (!isGuest() && navigator.onLine === false) e.innerHTML = '<span>Без інтернету: результат додамо пізніше</span>'; return; }
    const up = r.was && r.me.n && r.me.n < r.was ? r.was - r.me.n : 0, h = [];
    if (c && r.ch && r.ch.me) h.push('Виклик дня: <b>' + r.ch.me.n + ' місце</b> з ' + r.ch.n);
    if (r.got) h.push('<b>+' + gkLights(r.got) + '</b>' + (r.me.n ? ' · ' + r.me.n + ' місце за тиждень' + (up ? ' (піднялись на ' + up + ')' : '') : ''));
    else if (r.capped) h.push('Сьогодні з цієї гри вже максимум вогників. Спробуйте іншу');
    if (!c && r.got && r.me.up) h.push('До наступного місця ' + gkLights(r.me.up));
    e.innerHTML = h.map(x => '<span>' + x + '</span>').join('');
  });
}

// ---------- екран гри ----------
function gkGame() {
  const g = GK[ui.game] ? ui.game : 'zm'; ui.game = g; gkInit();
  setTimeout(() => { const el = document.getElementById('gm'); if (el && !el.dataset.g) { el.dataset.g = g; GKM[g].mount(el); } }, 0);
  return '<div class="row gkh"><button class="iconbtn" aria-label="Назад" onclick="back()">' + ic('back', '#23262B', 20) + '</button><div class="h2" role="heading" aria-level="2">' + GK[g].n + '</div>' +
    (GKM[g].help ? '<button class="iconbtn" aria-label="Як грати" onclick="gkHelp()"><b>?</b></button>' : '<span></span>') + '</div>' +
    '<div class="gbar" id="gbar"></div><div id="gm" class="gk-' + g + '"></div><div class="gmsg" id="gmsg" aria-live="polite"></div><div class="gkov" id="gkov"></div>';
}
function gkOpen(g, arg) { ui.game = g; ui.garg = arg || null; go('game'); }
function gkArg() { const a = ui.garg; ui.garg = null; return a || {}; }
function gkHelp() { const m = GKM[ui.game]; if (m.hide) m.hide(); fsInit(); document.getElementById('fshBody').innerHTML = '<div class="h2" id="fshT">Як грати</div><div class="gkhelp">' + m.help.map(x => '<div><b>' + x[0] + '</b><span>' + x[1] + '</span></div>').join('') + '</div>'; haptic('soft'); fsOpen(); }
function gMsg(t) { const m = document.getElementById('gmsg'); if (m) m.innerHTML = t || ''; clearTimeout(gMsg.t); }
function gkSay(t, ms) { gMsg(t); gMsg.t = setTimeout(() => gMsg(''), ms || 2200); }
function gkBar(h) { const b = document.getElementById('gbar'); if (b) b.innerHTML = h || ''; }
function gWin(t) { gMsg(t); haptic('ok'); gkParty(50); }

// ---------- карта рівнів: пройдений рівень — вогник загорівся ----------
function gkMap(g, chs, per, fn) {
  const p = gp(g), el = document.getElementById('gm'); gMsg(''); gkOv(null);
  gkBar('<button onclick="' + fn + '(0)">До гри</button><span class="sc">' + gkStars(g) + '<span>' + plural(gkStars(g), 'зірка', 'зірки', 'зірок') + '</span></span>');
  const cN = Math.max(chs.length, Math.ceil(p.lv / per)); let H = '';
  for (let c = 0; c < cN; c++) {
    const a = c * per + 1, open = p.lv >= a, nm = chs[c % chs.length]; let s = 0; for (let i = 0; i < per; i++) s += +(p.st[a - 1 + i] || 0);
    H += '<section class="gkm' + (open ? '' : ' lk') + '"><div class="gkmh"><b>' + nm[0] + (c >= chs.length ? ' ' + (Math.floor(c / chs.length) + 1) : '') + '</b><span>' + (open ? s + ' з ' + per * 3 : nm[1]) + '</span></div><div class="gkmw">' +
      '<svg viewBox="0 0 100 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 5 Q25 15 50 5 T100 5 M0 27 Q25 37 50 27 T100 27"/></svg>' +
      Array.from({ length: per }, (_, i) => { const n = a + i, st = +(p.st[n - 1] || 0), cur = n === p.lv, ok = n <= p.lv; return '<button style="--y:' + (Math.sin((i % 5 + .5) / 5 * Math.PI * 2) * 7).toFixed(1) + 'px;--c:' + GK_COL[i % 6] + '" class="' + (st ? 'on' : cur ? 'cur' : '') + '"' + (ok ? '' : ' disabled') + ' onclick="' + fn + '(' + n + ')" aria-label="Рівень ' + n + (st ? ', зірок ' + st : ok ? '' : ', закрито') + '"><i>' + n + '</i><em>' + (st ? '★'.repeat(st) : '') + '</em></button>'; }).join('') + '</div></section>';
  }
  el.innerHTML = '<div class="gkmap">' + H + '</div>';
  const cur = el.querySelector('.cur'); if (cur) cur.scrollIntoView({ block: 'center' });
}
const GK_COL = ['#FF3B4E', '#FFC93C', '#2FDC6A', '#3D8BFF', '#B657FF', '#FF8A2A'];

// ---------- виклик дня: однакові умови для всіх сусідів ----------
const GK_CH = ['ms', 'zm', 'ms', 'sol', 'tet', 'zm', 'sol'];   // нд…сб; та сама таблиця на сервері (cloud/src/games.js)
function gkCh() { const d = gkDay(); return { day: d, g: GK_CH[new Date(d + 'T00:00:00Z').getUTCDay()] }; }
const GK_CHT = { zm: 'Одна гірлянда для всіх: хто набере більше очок', ms: 'Одне поле для всіх: хто швидше', sol: 'Один розклад для всіх: хто за менше ходів', tet: 'Дві хвилини, однакові фігури: хто більше очок' };
function gkChVal(g, v) { return g === 'ms' ? mmss((1e6 - v) / 10) : g === 'sol' ? Math.round((1e6 - v) / 1000) + ' ' + plural(Math.round((1e6 - v) / 1000), 'хід', 'ходи', 'ходів') : fmtMoney(v); }
// =====================================================================
//  «ГІРЛЯНДА» (жанр Zuma): вогники котяться дротом до розетки, ліхтарик стріляє вогниками.
//  Логіка (zmNewState/zmStep/zmFire…) не торкається екрана — її проганяє бот tools/games/sim-zm.js.
// =====================================================================
const ZM_COL = ['#FF3B4E', '#FFC93C', '#2FDC6A', '#3D8BFF', '#B657FF', '#FF8A2A', '#FFF3CF'];   // 6 — біла лампочка-вибух
const ZM_GL = { ice: ['❄', '#7CC4FF'], boom: ['✦', '#FFD54A'], back: ['↺', '#8CFFC1'], aim: ['➤', '#FFFFFF'], hue: ['◉', '#FFB3F4'] };
const ZM_MARK = ['●', '▲', '■', '◆', '★', '✚', ''];   // позначки для тих, хто плутає кольори
// доріжки. r — форма спіралі; p — точки дроту (частки поля), pad — де стоять ліхтарики, dir — куди дивляться лампочки
const ZM_T = [
  { n: 'Спіраль', r: () => 1 },
  { n: 'Вікно', r: t => Math.pow(Math.pow(Math.cos(t), 4) + Math.pow(Math.sin(t), 4), -.25) * .94 },
  { n: 'Сніжинка', r: t => 1 - .06 * (1 + Math.cos(6 * t)) },
  { n: 'Ромб', r: t => 1 - .075 * (1 - Math.cos(4 * t)) },
  { n: 'Серце', r: t => .9 + .13 * Math.cos(2 * t) * 0 + .11 * Math.abs(Math.cos(t)) - .2 * Math.exp(-Math.pow(Math.atan2(Math.sin(t + Math.PI / 2), Math.cos(t + Math.PI / 2)) / .42, 2)) + .1 * Math.exp(-Math.pow(Math.atan2(Math.sin(t - Math.PI / 2), Math.cos(t - Math.PI / 2)) / .4, 2)) },
  { n: 'Зірка', r: t => 1 - .075 * (1 + Math.cos(5 * (t + Math.PI / 2) + Math.PI)) },
  { n: 'Змійка', p: [[[-.04, .05], [.5, .05], [.86, .05], [.95, .11], [.86, .17], [.5, .17], [.14, .17], [.05, .235], [.14, .30], [.5, .30], [.86, .30], [.95, .365], [.86, .43], [.5, .43], [.16, .43], [.06, .50], [.09, .60]]], pad: [[.52, .80]], dir: [[0, 1]] },
  { n: 'Хвиля', p: [[[-.04, .09], [.14, .05], [.32, .09], [.5, .05], [.68, .09], [.86, .05], [.96, .12], [.86, .20], [.68, .23], [.5, .19], [.32, .23], [.14, .19], [.04, .26], [.14, .34], [.32, .37], [.5, .33], [.68, .37], [.86, .33], [.95, .42], [.93, .58]]], pad: [[.5, .76]], dir: [[0, 1]] },
  { n: 'Арка', p: [[[.07, 1.02], [.07, .8], [.07, .5], [.12, .26], [.28, .10], [.5, .06], [.72, .10], [.88, .26], [.93, .5], [.93, .72], [.84, .83], [.745, .72], [.74, .5], [.69, .34], [.5, .26], [.31, .34], [.26, .5], [.255, .68]]], pad: [[.5, .68]], dir: ['in'] },
  { n: 'Ялинка', p: [[[.5, -.03], [.42, .05], [.38, .09], [.5, .11], [.66, .13], [.74, .18], [.6, .225], [.36, .245], [.2, .29], [.26, .345], [.5, .355], [.78, .37], [.9, .43], [.74, .485], [.46, .49], [.18, .50], [.06, .56], [.1, .64]]], pad: [[.52, .82]], dir: [[0, 1]] },
  { n: 'Вісімка', p: [[[.5, -.03], [.3, .03], [.12, .12], [.07, .25], [.16, .385], [.5, .5], [.84, .615], [.93, .74], [.86, .88], [.5, .945], [.14, .88], [.07, .74], [.16, .615], [.5, .5], [.84, .385], [.93, .25], [.86, .12], [.66, .065]]], pad: [[.5, .255], [.5, .745]], dir: ['8'], x: 1 },
  { n: 'Дві гірлянди', p: [[[.44, -.03], [.28, .03], [.10, .07], [.05, .2], [.05, .5], [.05, .8], [.11, .91], [.2, .8], [.215, .5], [.23, .25]], [[.56, -.03], [.72, .03], [.9, .07], [.95, .2], [.95, .5], [.95, .8], [.89, .91], [.8, .8], [.785, .5], [.77, .25]]], pad: [[.5, .5]], dir: [[1, 0], [-1, 0]], low: .835 }
];
// розділи карти: назва, що нового, доріжки десяти рівнів (t — з тунелями); останній — щиток
const ZM_CH = [
  ['Двір', 'Перші вогники', [0, 1, 3, 0, 2, 1, 4, 3, 2, 0]],
  ['Набережна', 'Дріт уздовж води', [6, 7, 6, 0, 9, 7, 6, 4, 9, 7]],
  ['Дах', 'Тунелі ховають вогники', ['8', '5t', '3t', '8', '1t', '5t', '8', '2t', '4t', '8']],
  ['Два ліхтарі', 'Перестрибуйте між ліхтарями', [10, 1, 10, 7, 10, 5, 10, 8, 10, 10]],
  ['Блекаут', 'Погаслі лампочки', [0, 6, 2, 5, 8, 4, 7, 10, 1, 3]],
  ['Новорічна ніч', 'Дві гірлянди одразу', [11, 7, 11, '5t', 11, 10, 8, 11, '1t', 11]]
];
let ZM = null;
// ---------- рівень: що за доріжка, скільки й які вогники, швидкість ----------
// n — номер, sk — майстерність гравця (−4…8), help — поразок поспіль
function zmSpec(n, sk, help) {
  const c = Math.floor((n - 1) / 10), k = (n - 1) % 10, ch = ZM_CH[c % ZM_CH.length], tk = String(ch[2][k]), lap = Math.floor(c / ZM_CH.length), e = Math.min(n, 60) + lap * 4;
  const boss = k === 9, two = tk === '11', hard = e / 60;                                      // 0…1+
  const nc = gkClamp((n <= 3 ? 3 : n <= 25 ? 4 : n <= 50 ? 5 : lap ? 5 : 5) + (k === 7 && n > 15 && !{ 7: 1, 9: 1, 11: 1 }[parseInt(tk, 10)] ? 1 : 0) - (sk <= -2 ? 1 : 0), 3, 6);
  const slow = { 7: .88, 9: .68, 11: .74 }[parseInt(tk, 10)] || 1.08;   // важчі доріжки — повільніше
  const ease = slow * gkClamp(1 + sk * (sk > 0 ? .11 : .07) - Math.min(3, help || 0) * .06, .6, 1.9);
  return {
    n: n, ch: c % ZM_CH.length, k: k, t: parseInt(tk, 10), tun: /t/.test(tk) || lap > 1, boss: boss, nc: nc, two: two,
    cnt: Math.round((n === 1 ? 26 : n < 4 ? 36 : 44 + 34 * Math.min(1, hard) + (k % 3) * 5 + (boss ? 12 : 0) + lap * 6) * (sk < -1 ? .88 : 1)),
    v: (n === 1 ? 15 : 17 + 9.5 * (1 - Math.exp(-e / 22)) + (k % 4 === 3 ? 1.5 : 0)) * ease,
    run: .36 - .04 * Math.min(1, hard),                                                        // ймовірність такого ж кольору поспіль
    p: { ice: n > 1 ? .03 : .05, boom: n > 2 ? .026 : 0, back: n > 4 ? .02 : 0, aim: n > 10 ? .016 : 0, hue: n > 20 ? .012 : 0 },
    dark: c % ZM_CH.length === 4 ? .10 + k * .008 : lap ? .07 : c % ZM_CH.length === 5 && k > 4 ? .06 : 0,
    hp: boss ? 4 + Math.round(c % ZM_CH.length * .6) + lap : 0, gift: n > 3, sk: sk, help: help || 0, par: 0
  };
}
// ---------- геометрія ----------
function zmField(W, H) { return { W: W, H: H, k: 1 }; }
function zmTrack(P, dir, hand) {
  const N = P.length - 1, len = [0]; for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  return { pts: P, len: len, N: N, L: len[N], pe: P[N], dir: dir, ch: [], left: 0, rush: len[N] * .2, tun: [], hid: false };
}
function zmGeo(Z) {
  const T = ZM_T[Z.sp.t], W = Z.W, H = Z.H;
  Z.pads = (T.pad || [[.5, .5]]).map(p => ({ x: p[0] * W, y: p[1] * H + (T.pad ? 0 : 8) })); Z.pad = 0; Z.cx = Z.pads[0].x; Z.cy = Z.pads[0].y;
  if (T.r) {
    const turns = 1.8, kIn = .34, rx = (W / 2 - 6) * .76, ry = (H / 2 - 26) * .76, sp = Math.min(rx, ry) * (1 - kIn) / turns;
    Z.D = gkClamp(sp / 2.25, 14, 30); Z.baseR = Math.min(Math.min(rx, ry) * kIn * .78, Z.D * 1.9);
    const dir = Z.sp.n % 2 ? 1 : -1, N = 1500, a0 = Math.PI / 2 - dir * turns * Math.PI * 2, P = [];   // розетка — завжди внизу під центром, там найбільше місця
    for (let i = 0; i <= N; i++) { const t = i / N, th = a0 + dir * t * turns * Math.PI * 2, q = (1 - (1 - kIn) * t) * T.r(th); P.push([Z.cx + Math.cos(th) * rx * q, Z.cy + Math.sin(th) * ry * q]); }
    Z.tr = [zmTrack(P, 'out')];
  } else {
    Z.D = gkClamp(Math.min(W * .0615, H * .0425), 13, 27); Z.baseR = Z.D * (Z.sp.t === 11 ? 1.35 : 1.75);
    Z.tr = T.p.map((C, i) => zmTrack(zmSpline(C.map(p => [p[0] * W, p[1] * H])), T.dir[i]));
  }
  Z.off = Z.D * 81 / 62;   // від дроту до центру скла (модель лампочки)
  if (T.x) { const t = Z.tr[0], X = zmCross(t); if (X) t.tun = X.map(s => [s - Z.D * 1.8, s + Z.D * 1.8]); }
  if (T.low) Z.tr.forEach(t => { let a = -1, b = 0; for (let i = 0; i <= t.N; i++) if (t.pts[i][1] > H * T.low) { if (a < 0) a = t.len[i]; b = t.len[i]; } t.tun.push([a, b]); });   // крутий розворот ховаємо в трубу
  if (Z.sp.tun) Z.tr.forEach(t => { [[.34, .41], [.66, .72]].forEach(a => t.tun.push([t.L * a[0], t.L * a[1]])); });
  Z.spots = zmSpots(Z); Z.L0 = Z.tr[0].L;
}
// плавна крива через точки (Catmull–Rom), рівномірно по довжині
function zmSpline(C) {
  const R = [], g = i => C[gkClamp(i, 0, C.length - 1)];
  for (let i = 0; i < C.length - 1; i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), n = Math.max(8, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 1.5)); for (let k = 0; k < n; k++) { const t = k / n, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); R.push([f(0), f(1)]); } }
  R.push(C[C.length - 1]); return R;
}
// де дріт перетинає сам себе: довжини двох проходів
function zmCross(t) { let b = null, m = 1e9; for (let i = 0; i < t.N; i += 6) for (let j = i + 200; j < t.N; j += 6) { const d = Math.hypot(t.pts[i][0] - t.pts[j][0], t.pts[i][1] - t.pts[j][1]); if (d < m) { m = d; b = [t.len[i], t.len[j]]; } } return m < 12 ? b : null; }
function zmPos(t, s) {
  const len = t.len; if (s <= 0) return t.pts[0]; if (s >= t.L) return t.pe;
  let lo = 0, hi = t.N; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (len[m] < s) lo = m; else hi = m; }
  const k = (s - len[lo]) / (len[hi] - len[lo] || 1), a = t.pts[lo], b = t.pts[hi]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}
// лампочка на дроті: точка патрона p, напрям n, центр скла x,y
function zmVis(t, s) {
  const Z = ZM, p = zmPos(t, s); let nx, ny;
  if (t.dir === 'out' || t.dir === 'in') { nx = p[0] - Z.pads[0].x; ny = p[1] - Z.pads[0].y; if (t.dir === 'in') { nx = -nx; ny = -ny; } const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; }
  else if (t.dir === '8') { const k = gkClamp((p[1] / Z.H - .36) / .28, 0, 1), q = Z.pads[0], w = Z.pads[1], ax = q.x + (w.x - q.x) * k, ay = q.y + (w.y - q.y) * k; nx = ax - p[0]; ny = ay - p[1]; const l = Math.hypot(nx, ny), f = Math.min(1, l / (Z.D * 2)); if (l < 1) { nx = 0; ny = 0; } else { nx = nx / l * f; ny = ny / l * f; } if (f < 1) { const b = 1 - f; ny += b; const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m; } }
  else { nx = t.dir[0]; ny = t.dir[1]; }
  return { p: p, nx: nx, ny: ny, x: p[0] + nx * Z.off, y: p[1] + ny * Z.off };
}
function zmHid(t, s) { for (const a of t.tun) if (s > a[0] && s < a[1]) return true; return false; }
// вільні місця для подарунка: поза дротом і ліхтарями
function zmSpots(Z) {
  const R = [], D = Z.D; ZM = ZM || Z; const old = ZM; ZM = Z;
  const B = []; Z.tr.forEach(t => { for (let s = 0; s < t.L; s += D * .6) { const v = zmVis(t, s); B.push([v.x, v.y], v.p); } });
  for (let x = D * 1.4; x < Z.W - D * 1.2; x += D * .7) for (let y = D * 1.4; y < Z.H - D * 1.6; y += D * .7) { let m = 1e9; for (const b of B) { const d = Math.hypot(b[0] - x, b[1] - y); if (d < m) m = d; } for (const p of Z.pads) m = Math.min(m, Math.hypot(p.x - x, p.y - y) - Z.baseR); R.push([m, x, y]); }
  ZM = old; R.sort((a, b) => b[0] - a[0]); return R.filter(r => r[0] > D * .95).slice(0, 24).concat(R.slice(0, 3)).map(r => [r[1], r[2]]);
}
// ---------- новий рівень ----------
function zmNewState(W, H, sp, seed) {
  const Z = { W: W, H: H, sp: sp, lv: sp.n, rnd: seed ? gkRnd(seed) : Math.random, aim: -Math.PI / 2, play: 0, t: 0, score: 0, combo: 1, ser: 0, maxc: 1, cnt: 0, gaps: 0, front: 0, worst: 0, slow: 0, back: 0, prec: 0, pow: 0, over: 0, win: 0, warn: 0, cool: 0, surge: 12, run: 0,
    shots: [], fx: [], sh: [], ring: [], pop: [], banner: null, gift: null, giftT: 12, ev: [] };
  const was = ZM; ZM = Z; zmGeo(Z);
  const n = Z.tr.length; Z.tr.forEach((t, i) => { t.left = Math.round(sp.cnt / n * (n > 1 ? .62 : 1)); t.q = zmQueue(Z, t.left); if (sp.boss && !i) { t.boss = 1; } });
  Z.total = Z.tr.reduce((a, t) => a + t.left, 0); Z.par = Z.total * 1.15;
  Z.cur = Z.rnd() * Math.min(3, sp.nc) | 0; Z.next = Z.rnd() * sp.nc | 0; if (sp.help >= 2) Z.cur = 6;   // після двох поразок — біла лампочка на старті
  ZM = was; return Z;
}
// черга вогників складаємо наперед: у виклику дня вона однакова для всіх
function zmQueue(Z, n) {
  const sp = Z.sp, Q = []; let pc = -1, run = 0;
  for (let i = 0; i < n; i++) { let c; if (pc >= 0 && run < 3 && Z.rnd() < sp.run) c = pc; else { do c = Z.rnd() * sp.nc | 0; while (c === pc && run >= 3); } run = c === pc ? run + 1 : 1; pc = c; let p = '', r = Z.rnd(); for (const k in sp.p) { if (r < sp.p[k]) { p = k; break; } r -= sp.p[k]; } Q.push([c, p, sp.dark && !p && i > 4 && Z.rnd() < sp.dark ? 1 : 0]); }
  return Q;
}
function zmEv(k, a) { ZM.ev.push([k, a]); }
function zmChains(f) { ZM.tr.forEach(t => t.ch.forEach(b => f(b, t))); }
// які кольори ще є на полі
function zmColors() { const s = {}; zmChains((b, t) => { if (b.c >= 0 && !b.dk && b.s > 0 && b.s < t.L) s[b.c] = (s[b.c] || 0) + 1; }); return s; }
// наступна лампочка: лише з кольорів на полі; коли притиснуло або гравець слабший — частіше та, що зараз потрібна
function zmPick() {
  const Z = ZM, S = zmColors(), K = Object.keys(S).map(Number); if (!K.length) return Z.rnd() * Z.sp.nc | 0;
  const mercy = gkClamp(.16 - Z.sp.sk * .035 + Z.sp.help * .05 + Math.max(0, Z.front - .55) * .7, .04, .6);
  if (Z.rnd() < mercy) { const P = {}; Z.tr.forEach(t => { const C = t.ch; for (let i = C.length - 1; i > 0 && i > C.length - 26; i--) if (C[i].c >= 0 && !C[i].dk && C[i].c === C[i - 1].c && !C[i - 1].dk) P[C[i].c] = 1; }); const q = Object.keys(P).map(Number); if (q.length) return q[Z.rnd() * q.length | 0]; }
  return K[Z.rnd() * K.length | 0];
}
function zmSwap() { const Z = ZM; if (Z.over || Z.win || Z.play !== 1) return; const t = Z.cur; Z.cur = Z.next; Z.next = t; Z.swapT = 1; zmEv('swap'); }
function zmHop(i) { const Z = ZM; if (Z.over || Z.win || Z.play !== 1 || i === Z.pad) return; Z.pad = i; Z.cx = Z.pads[i].x; Z.cy = Z.pads[i].y; Z.hopT = 1; zmEv('hop'); }
function zmFire() {
  const Z = ZM; if (Z.over || Z.win || Z.play !== 1 || Z.cool > 0 || Z.shots.length > 2) return false;
  const a = Z.aim, sp = Z.prec > 0 ? 1500 : 900, r0 = Z.baseR * .6, ca = Math.cos(a), sa = Math.sin(a);
  const s = { x: Z.cx + ca * r0, y: Z.cy + sa * r0, vx: ca * sp, vy: sa * sp, c: Z.cur, d: r0, x0: [], gp: 0 };
  // де постріл перетне дріт: пролетіли між вогниками — «крізь розрив»
  Z.tr.forEach(t => { let was = 0; for (let i = 0; i < t.N; i += 3) { const p = t.pts[i], dx = p[0] + 0 - Z.cx, dy = p[1] - Z.cy, side = dx * sa - dy * ca, al = dx * ca + dy * sa; if (i && side * was < 0 && al > r0 && Math.abs(side) < 40) s.x0.push([al, t, t.len[i]]); was = side; } });
  Z.shots.push(s); Z.cool = Z.prec > 0 ? .1 : .17;
  Z.cur = Z.next; Z.next = zmPick(); const S = zmColors(); if (Object.keys(S).length && Z.cur !== 6 && !S[Z.cur]) Z.cur = zmPick();
  Z.kick = 1; zmEv('shot'); return true;
}
// заряд: кожна згоріла лампочка наповнює кільце навколо ліхтаря; повне — біла лампочка-вибух
const ZM_POW = 32;
function zmPow(n) {
  const Z = ZM; Z.pow = Math.min(ZM_POW, Z.pow + n);
  if (Z.pow < ZM_POW || Z.cur === 6 || Z.next === 6 || Z.over || Z.win) return;
  Z.pow = 0; Z.next = Z.cur; Z.cur = 6; Z.swapT = 1; zmSay('Біла лампочка!'); zmEv('full');
}
function zmSay(t) { ZM.banner = { t: 0, txt: t }; }
function zmAdd(n, x, y, txt) { const Z = ZM; n = Math.round(n * (1 + Math.max(0, Z.sp.sk) * .06)); Z.score += n; Z.pop.push({ x: x, y: y - 12, l: 1, txt: '+' + n + (txt || '') }); zmEv('score'); return n; }
// прибрати лампочки a..z з ланцюжка t
function zmKill(t, a, z, big, col) {
  const Z = ZM, C = t.ch, vs = [], P = {}; a = Math.max(0, a); z = Math.min(C.length - 1, z);
  // погаслі поруч — загоряються
  for (const k of [a - 1, z + 1]) { const b = C[k]; if (b && b.dk) { b.dk = 0; b.lit = 1; } }
  const hitB = [a - 1, z + 1].map(k => C[k]).find(b => b && b.hp);
  const gone = []; for (let k = a; k <= z; k++) { const b = C[k]; if (b.hp) continue; if (b.p) P[b.p] = b; const v = zmVis(t, b.s); vs.push(v); zmBurst(v.x, v.y, b.dk ? 6 : b.c, big ? 7 : 5); gone.push(b); }
  const n = gone.length; if (!n) return; t.ch = C.filter(b => gone.indexOf(b) < 0);
  const m = vs[vs.length >> 1]; Z.cnt += n; Z.maxc = Math.max(Z.maxc, Z.combo);
  const gp = Z.gapN || 0; Z.gapN = 0;
  zmAdd(n * 10 * Z.combo + gp * 100 + (Z.ser > 2 ? Math.min(10, Z.ser) * 10 : 0), m.x, m.y, Z.combo > 1 ? ' ×' + Z.combo : gp ? ' крізь розрив' : '');
  if (gp) Z.gaps += gp;
  Z.ring.push({ x: m.x, y: m.y, l: .5, c: col, big: big ? 1 : 0 }); if (big) Z.shake = 1;
  if (P.ice) Z.slow = 5; if (P.back) Z.back = 1.25; if (P.aim) Z.prec = 8;
  if (P.hue) { const c = P.hue.c; Z.tr.forEach(q => { for (let i = q.ch.length - 1; i >= 0; i--) { const b = q.ch[i]; if (b.c === c && !b.hp && b.s > 0 && b.s < q.L) { const v = zmVis(q, b.s); zmBurst(v.x, v.y, c, 3); q.ch.splice(i, 1); Z.cnt++; Z.score += 10; } } }); }
  if (hitB || (big && C.some((b, k) => b.hp && k >= a - 1 && k <= z + 1))) zmBossHit(t, hitB || C.find(b => b.hp), big ? 2 : 1);
  const S = P.hue ? 'Колір згас усюди!' : P.back ? 'Відкотили!' : P.ice ? 'Пригальмували!' : P.aim ? 'Точний приціл!' : big ? 'Бабах!' : Z.combo > 1 ? (Z.combo > 3 ? 'Феєрверк ×' : 'Комбо ×') + Z.combo : gp ? 'Крізь розрив!' : Z.ser === 5 || Z.ser === 10 || Z.ser === 20 ? 'Серія ' + Z.ser : '';
  if (S) zmSay(S);
  zmEv(big || P.hue ? 'boom' : 'pop', Z.combo - 1 + Math.max(0, n - 3)); if (P.back) zmEv('back'); else if (P.ice) zmEv('ice'); else if (P.aim) zmEv('full');
}
// щиток: стоїть попереду ланцюжка; гасимо вогники впритул до нього — він розряджається
function zmBossHit(t, b, d) {
  const Z = ZM; if (!b || !b.hp) return; b.hp -= d; b.hit = 1; b.s = Math.max(Z.D * 3, b.s - Z.D * 3); const v = zmVis(t, b.s); zmBurst(v.x, v.y, 1, 9);
  if (b.hp > 0) { zmSay('Щиток: ще ' + b.hp); zmEv('boss'); return; }
  const C = t.ch, i = C.indexOf(b); C.splice(i, 1); t.boss = 2; Z.shake = 1; Z.ring.push({ x: v.x, y: v.y, l: .5, c: '#FFC93C', big: 1 }); zmAdd(500, v.x, v.y); zmSay('Щиток розряджено!'); zmEv('boom');
  Z.back = 1.6; Z.tr.forEach(q => { q.left = Math.min(q.left, 10); q.q.length = q.left; });
}
// ---------- один крок гри ----------
function zmStep(dt) {
  const Z = ZM, D = Z.D; Z.t += Z.over || Z.win ? 0 : dt;
  if (Z.slow > 0) Z.slow = Math.max(0, Z.slow - dt); if (Z.prec > 0) Z.prec = Math.max(0, Z.prec - dt); if (Z.cool > 0) Z.cool -= dt;
  const bk = Z.back > 0 && !Z.over; if (bk) Z.back -= dt;
  // щиток час від часу дає стрибок напруги: попереджаємо й підштовхуємо ланцюжок
  let surge = 1; if (Z.tr.some(t => t.boss === 1 && t.ch.length)) { Z.surge -= dt; if (Z.surge < 1.2 && !Z.sw) { Z.sw = 1; zmSay('Стрибок напруги!'); zmEv('warn'); } if (Z.surge < 0) surge = 2.1; if (Z.surge < -1.4) { Z.surge = 13 + Z.rnd() * 3; Z.sw = 0; } }
  let front = 0;
  for (const t of Z.tr) {
    const C = t.ch;
    if (bk) C.forEach(b => { b.s -= 190 * dt; });
    else if (C.length) {
      const f = C[C.length - 1].s, k = f / t.L, pace = Z.over ? 700 : f < t.rush ? 190 : Z.sp.v * (D / 22) * (k > .82 ? .55 : k > .62 ? .8 : 1) * (Z.slow ? .3 : 1) * surge;
      C[0].s += pace * dt;
      for (let i = 1; i < C.length; i++) { const need = C[i - 1].s + D * (C[i].hp || C[i - 1].hp ? 1.55 : 1); if (C[i].s < need) C[i].s = need; }
      // притягування: однаковий колір по краях розриву — передня частина відкочується назад
      for (let i = 1; i < C.length; i++) {
        const gap = C[i].s - C[i - 1].s, st = D * (C[i].hp || C[i - 1].hp ? 1.55 : 1);
        if (gap > st + .5 && !Z.over && C[i].c >= 0 && !C[i].dk && !C[i - 1].dk && C[i].c === C[i - 1].c) {
          const mv = Math.min(gap - st, 440 * dt); let j = i; do { C[j].s -= mv; j++; } while (j < C.length && C[j].s - C[j - 1].s <= D * 1.6 + mv);
          if (C[i].s - C[i - 1].s <= st + .5) { C[i].s = C[i - 1].s + st; Z.combo++; zmMatch(t, i); }
          break;
        }
      }
    }
    // нові вогники заходять з котушки
    while (t.left > 0 && (!t.ch.length || t.ch[0].s > 0)) {
      const q = t.q.shift() || [0, '', 0]; t.ch.unshift({ c: q[0], s: t.ch.length ? t.ch[0].s - D : 0, o: 0, p: q[1], dk: q[2] }); t.left--;
      if (t.boss === 1 && t.ch.length === 1) t.ch.push({ c: -1, s: D * 1.55, o: 0, p: '', hp: Z.sp.hp, mx: Z.sp.hp });
    }
    t.ch.forEach(b => { if (b.o) { b.o *= Math.exp(-dt * 16); if (Math.abs(b.o) < .3) b.o = 0; } if (b.lit) b.lit = Math.max(0, b.lit - dt * 2.5); if (b.hit) b.hit = Math.max(0, b.hit - dt * 3); });
    for (const b of t.ch.slice()) if (b.in !== undefined) { b.in += dt * 7; if (b.in >= 1) { delete b.in; const i = t.ch.indexOf(b); if (i >= 0 && !zmMatch(t, i)) { Z.combo = 1; Z.ser = 0; Z.gapN = 0; } } }
    // погаслі: біля розетки загоряються самі; якщо лишились лише вони — теж (глухого кута не буде)
    const live = t.ch.some(b => b.c >= 0 && !b.dk); t.ch.forEach(b => { if (b.dk && (b.s > t.L * .78 || (!live && !t.left))) { b.dk = 0; b.lit = 1; } });
    if (!t.left && t.ch.length === 1 && t.ch[0].hp) zmBossHit(t, t.ch[0], 99);
    const f = t.ch.length ? t.ch[t.ch.length - 1].s / t.L : 0; front = Math.max(front, f);
    if (!Z.over && f >= 1) { Z.over = 1; zmEv('lose'); }
    if (Z.over) for (let i = t.ch.length - 1; i >= 0; i--) if (t.ch[i].s >= t.L) { const v = zmVis(t, t.ch[i].s); zmBurst(v.x, v.y, Math.max(0, t.ch[i].c), 3); t.ch.splice(i, 1); }
  }
  Z.front = front; if (!Z.over) Z.worst = Math.max(Z.worst, front);
  if (!Z.over && front > .85 && !Z.warn) { Z.warn = 1; zmEv('warn'); } if (front < .78) Z.warn = 0;
  // подарунок: зʼявляється на вільному місці на 7 секунд
  if (Z.sp.gift && !Z.over && !Z.win) { Z.giftT -= dt; if (!Z.gift && Z.giftT < 0 && Z.spots.length) { const s = Z.spots[Z.rnd() * Z.spots.length | 0]; Z.gift = { x: s[0], y: s[1], l: 7 }; } if (Z.gift && (Z.gift.l -= dt) < 0) { Z.gift = null; Z.giftT = 14 + Z.rnd() * 8; } }
  // постріли
  for (let q = Z.shots.length - 1; q >= 0; q--) {
    const s = Z.shots[q], steps = 4, hit = D * D * 1.1; let done = 0;
    for (let k = 0; k < steps && !done; k++) {
      s.x += s.vx * dt / steps; s.y += s.vy * dt / steps; s.d += Math.hypot(s.vx, s.vy) * dt / steps;
      if (s.x < -D * 2 || s.y < -D * 2 || s.x > Z.W + D * 2 || s.y > Z.H + D * 2) { done = 1; Z.combo = 1; Z.ser = 0; break; }
      if (Z.gift && Math.hypot(Z.gift.x - s.x, Z.gift.y - s.y) < D * 1.15) { const g = Z.gift; Z.gift = null; Z.giftT = 16; done = 1; zmAdd(150 + Z.lv * 5, g.x, g.y); zmBurst(g.x, g.y, s.c, 9); Z.ring.push({ x: g.x, y: g.y, l: .5, c: '#FFD75A', big: 1 }); zmEv('gift'); if (Z.rnd() < .5) { Z.slow = 4; zmSay('Подарунок: гальма!'); } else { zmSay('Подарунок: заряд!'); zmPow(16); } break; }
      for (const t of Z.tr) { for (let i = 0; i < t.ch.length && !done; i++) {
        const b = t.ch[i]; if (b.s < 0 || zmHid(t, b.s)) continue; const v = zmVis(t, b.s), r = b.hp ? 1.9 : 1;
        if ((v.x - s.x) ** 2 + (v.y - s.y) ** 2 < hit * r) { done = 1; if (s.c === 6) { Z.ser++; zmKill(t, i - 3, i + 3, 1, ZM_COL[6]); } else { Z.gapN = s.gp; zmInsert(t, i, s); zmEv('hit'); } }
      } if (done) break; }
      if (!done) for (let i = s.x0.length - 1; i >= 0; i--) if (s.d > s.x0[i][0] + D) { const X = s.x0[i], C = X[1].ch; s.x0.splice(i, 1); if (!zmHid(X[1], X[2]) && C.length > 1 && C[0].s < X[2] - D && C[C.length - 1].s > X[2] + D) s.gp++; }
    }
    if (done) Z.shots.splice(q, 1);
  }
  // ефекти
  Z.fx = Z.fx.filter(f => (f.l -= dt) > 0); Z.fx.forEach(f => { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= .95; f.vy = f.vy * .95 + 60 * dt; });
  Z.sh = Z.sh.filter(f => (f.l -= dt) > 0); Z.sh.forEach(f => { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 420 * dt; f.r += f.vr * dt; });
  Z.ring = Z.ring.filter(f => (f.l -= dt) > 0); Z.pop = Z.pop.filter(p => (p.l -= dt) > 0);
  if (Z.banner) { Z.banner.t += dt; if (Z.banner.t > 1.6) Z.banner = null; }
  if (!Z.over && !Z.win && Z.tr.every(t => !t.left && !t.ch.length)) { Z.win = 1; Z.shots = []; Z.gift = null; const tb = Math.max(0, Math.round((Z.par - Z.t) * 8)); Z.tb = tb; Z.score += Math.round((tb + 200 + Z.lv * 10) * (1 + Math.max(0, Z.sp.sk) * .06)); zmEv('win'); }
}
function zmInsert(t, i, s) {
  const Z = ZM, C = t.ch, D = Z.D, b = C[i], w = b.hp ? 1.55 : 1, pf = zmVis(t, b.s + D / 2), pb = zmVis(t, b.s - D / 2);
  const fr = !b.hp && (pf.x - s.x) ** 2 + (pf.y - s.y) ** 2 < (pb.x - s.x) ** 2 + (pb.y - s.y) ** 2, idx = fr ? i + 1 : i;   // у щиток — стаємо позаду нього
  const nb = { c: s.c, s: fr ? b.s + D * w : b.s, o: 0, p: '', in: 0, fx: s.x, fy: s.y, lit: 1 };
  C.splice(idx, 0, nb);
  for (let j = idx + 1; j < C.length; j++) { const st = D * (C[j].hp || C[j - 1].hp ? 1.55 : 1); if (C[j].s >= C[j - 1].s + st) break; const old = C[j].s; C[j].s = C[j - 1].s + st; C[j].o += old - C[j].s; }
}
function zmMatch(t, i) {
  const Z = ZM, C = t.ch, D = Z.D; if (i < 0 || i >= C.length || C[i].c < 0 || C[i].dk) return false;
  const c = C[i].c, ok = b => b.c === c && !b.dk; let a = i, z = i;
  while (a > 0 && ok(C[a - 1]) && C[a].s - C[a - 1].s <= D + 1) a--;
  while (z < C.length - 1 && ok(C[z + 1]) && C[z + 1].s - C[z].s <= D + 1) z++;
  if (z - a + 1 < 3) return false;
  let boom = 0; for (let k = a; k <= z; k++) if (C[k].p === 'boom') boom = 1;
  if (boom) { a = Math.max(0, a - 3); z = Math.min(C.length - 1, z + 3); }
  if (Z.combo === 1) Z.ser++;
  const n = z - a + 1; zmKill(t, a, z, boom, ZM_COL[c]); zmPow(n); return true;
}
function zmBurst(x, y, c, n) {
  const Z = ZM, col = ZM_COL[c] || ZM_COL[6]; if (Z.dry) return;
  if (Z.sh.length < 120) for (let k = 0; k < (n || 5); k++) { const a = Math.random() * 6.28, v = 70 + Math.random() * 170; Z.sh.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: Math.random() * 6, vr: (Math.random() - .5) * 18, l: .7 + Math.random() * .4, c: col, z: 2 + Math.random() * 3 }); }
  if (Z.fx.length < 130) for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28, v = 90 + Math.random() * 200; Z.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: .4 + Math.random() * .35, c: col }); }
}
// зірки: пройшли · без небезпеки · ще й комбо
function zmStarsOf(Z) { return 1 + (Z.worst < .7 ? 1 : 0) + (Z.worst < .7 && (Z.maxc >= (Z.lv > 10 ? 3 : 2) || Z.gaps >= 2) ? 1 : 0); }
// наскільки легко далось — для підлаштування складності
function zmQual(Z) { return Z.win ? (Z.worst < .42 ? 1 : Z.worst < .55 ? .6 : Z.worst < .68 ? .2 : Z.worst < .82 ? 0 : -.1) : Z.cnt > Z.total * .6 ? -.45 : -1; }
// ---------- Гірлянда: картинка, дотик, звук ----------
// 3D-моделі з Blender (tools/zm): лампочки 6 кольорів + розетка + котушка (img/zm.webp, клітинки 160 px), латунна підставка (img/zmbase.webp)
const ZM_IMG = {}, ZM_BB = { x: 80, hold: 136, tip: 9, glass: 55, w: 62 };
const ZM_CALM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches);
function zmImg(k, src) { if (!ZM_IMG[k]) { const i = new Image(); i.src = src; ZM_IMG[k] = i; } return ZM_IMG[k]; }
GKM.zm = {
  help: [['Ціль', 'Не дайте вогникам докотитися до розетки. Три й більше однакових поруч згорають'], ['Постріл', 'Ведіть пальцем по полю й відпустіть. Пунктир показує, куди влучить лампочка'], ['Інша лампочка', 'Торкніться ліхтаря в центрі, щоб поміняти поточну з наступною'],
    ['❄ гальмує, ↺ відкочує', 'Особливі вогники спрацьовують, коли згорають у групі. Ще є ✦ вибух, ➤ точний приціл і ◉ — гасить свій колір усюди'], ['Біла лампочка', 'Кільце навколо ліхтаря заповнюється, коли вогники згорають. Повне кільце дає лампочку-вибух'], ['Погаслі лампочки', 'Сірі не мають кольору. Загоряться, коли поруч щось згорить'], ['Щиток', 'Стоїть попереду гірлянди на кожному десятому рівні. Гасіть вогники впритул до нього'], ['Зірки', 'Одна — за прохід. Друга — якщо гірлянда не підійшла близько до розетки. Третя — ще й за комбо або два постріли крізь розрив']],
  mount: zmMount, hide: () => { if (ZM && ZM.play === 1) zmPause(); }, leave: () => { zmKeep(); if (ZM) cancelAnimationFrame(ZM.raf); },
  key: e => { const Z = ZM; if (!Z || Z.play !== 1) return; const k = e.key; if (k === ' ') { e.preventDefault(); zmFire(); } else if (k === 'ArrowLeft') Z.aim -= .07; else if (k === 'ArrowRight') Z.aim += .07; else if (k === 'ArrowDown' || k === 'x') zmSwap(); else if (k === 'p') zmPause(); }
};
function zmMount(el) {
  const arg = gkArg(), W = Math.max(280, Math.min(el.clientWidth || 340, 460)), H = Math.max(330, Math.min(Math.round(W * 1.7), innerHeight - 170)), dpr = Math.min(2, devicePixelRatio || 1);
  ZMV.W = W; ZMV.H = H; ZMV.dpr = dpr;
  el.innerHTML = '<div class="zmw" style="width:' + W + 'px;height:' + H + 'px"><canvas id="zmc" width="' + Math.round(W * dpr) + '" height="' + Math.round(H * dpr) + '" aria-label="Поле гри"></canvas></div>';
  const cv = ZMV.cv = document.getElementById('zmc'); ZMV.g = cv.getContext('2d');
  const sh = zmImg('sheet', 'img/zm.webp'), bs = zmImg('base', 'img/zmbase.webp');
  [sh, bs].forEach(i => { if (!i.complete) i.addEventListener('load', () => { if (ZM && ZMV.cv === cv) { zmSprites(); zmBg(); } }, { once: true }); });
  zmTouch(cv);
  const c = gkCh(), keep = gLoad('zmkeep');
  if (arg.ch && c.g === 'zm') { ZMV.ch = c.day; zmSet(24); zmStart(); }
  else if (keep && keep.v === 2 && !arg.lv) { ZMV.ch = ''; zmRestore(keep); zmPause(); }
  else { ZMV.ch = ''; zmSet(arg.lv || gp('zm').lv); zmStart(); }
  cancelAnimationFrame(ZMV.raf); ZMV.raf = requestAnimationFrame(zmLoop);
}
const ZMV = { ch: '', raf: 0, last: 0 };
function zmTouch(cv) {
  const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * ZMV.W / r.width, (e.clientY - r.top) * ZMV.H / r.height]; };
  let down = null; const padAt = (x, y) => ZM.pads.findIndex((p, i) => Math.hypot(x - p.x, y - p.y) <= (i === ZM.pad ? ZM.baseR * .8 : ZM.baseR * 1.15));
  const aim = (x, y) => { if (Math.hypot(x - ZM.cx, y - ZM.cy) > ZM.baseR * .8) ZM.aim = Math.atan2(y - ZM.cy, x - ZM.cx); };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); const [x, y] = pt(e); down = padAt(x, y) < 0 ? [x, y, -1] : [x, y, padAt(x, y)]; if (down[2] < 0) aim(x, y); });
  cv.addEventListener('pointermove', e => { if (!down && e.pointerType !== 'mouse') return; const [x, y] = pt(e); if (!down || Math.hypot(x - down[0], y - down[1]) > 8) { if (!(down && down[2] >= 0 && padAt(x, y) === down[2])) aim(x, y); } });
  cv.addEventListener('pointerup', e => { if (!down) return; const [x, y] = pt(e), i = padAt(x, y), d = down; down = null; if (d[2] >= 0 && i === d[2]) { if (i === ZM.pad) zmSwap(); else zmHop(i); } else { aim(x, y); zmFire(); } });
  cv.addEventListener('pointercancel', () => { down = null; });
  cv.addEventListener('touchmove', e => e.preventDefault(), { passive: false });   // тягнути по полю — не прокручує й не закриває
}
function zmSet(lv) {
  const p = gp('zm'), ch = ZMV.ch; ZM = zmNewState(ZMV.W, ZMV.H, zmSpec(lv, ch ? 0 : p.sk, ch ? 0 : p.ls), ch ? 'zm' + ch : ''); ZM.cv = ZMV.cv; gSave('zmkeep', null); zmSprites(); zmBg(); zmHud();
}
// недограна партія: зберігаємо стан, щоб продовжити після закриття застосунку
function zmKeep() {
  const Z = ZM; if (!Z || !Z.play || Z.over || Z.win || ZMV.ch || Z.t < 3) return;
  const o = { v: 2, lv: Z.lv, sk: Z.sp.sk, help: Z.sp.help, H: Z.H, W: Z.W, tr: Z.tr.map(t => ({ b: t.boss || 0, l: t.left, q: t.q, L: t.L, c: t.ch.map(b => [b.c, Math.round(b.s * 10) / 10, b.p || '', b.dk ? 1 : 0, b.hp || 0]) })) };
  ['t', 'score', 'combo', 'ser', 'maxc', 'cnt', 'gaps', 'worst', 'pow', 'cur', 'next', 'total', 'par', 'pad'].forEach(k => { o[k] = Z[k]; }); gSave('zmkeep', o);
}
function zmRestore(o) {
  ZM = zmNewState(ZMV.W, ZMV.H, zmSpec(o.lv, o.sk, o.help), ''); const Z = ZM; Z.cv = ZMV.cv;
  ['t', 'score', 'combo', 'ser', 'maxc', 'cnt', 'gaps', 'worst', 'pow', 'cur', 'next', 'total', 'par'].forEach(k => { Z[k] = o[k]; });
  Z.tr.forEach((t, i) => { const a = o.tr[i], k = t.L / a.L; t.left = a.l; t.q = a.q; t.boss = a.b; t.ch = a.c.map(b => ({ c: b[0], s: b[1] * k, o: 0, p: b[2], dk: b[3], hp: b[4], mx: Z.sp.hp })); for (let j = t.ch.length - 2; j >= 0; j--) if (t.ch[j + 1].s - t.ch[j].s < Z.D * 1.05) t.ch[j].s = t.ch[j + 1].s - Z.D; });
  if (o.pad) zmHopTo(o.pad); Z.play = 1; zmSprites(); zmBg(); zmHud();
}
function zmHopTo(i) { const Z = ZM; if (!Z.pads[i]) return; Z.pad = i; Z.cx = Z.pads[i].x; Z.cy = Z.pads[i].y; }
// ---------- картки: старт, пауза, підсумок ----------
function zmStart() {
  const Z = ZM, sp = Z.sp, ch = ZM_CH[sp.ch], c = ZMV.ch; zmBar();
  const nw = c ? '' : ({ 1: 'Три однакові вогники поруч — і вони згорають', 5: 'Новий вогник ↺ відкочує гірлянду назад', 11: 'Набережна: стріляйте знизу вгору', 21: 'Дах: у тунелі вогники не дістати', 31: 'Два ліхтарі: торкніться другого — перестрибнете', 41: 'Блекаут: погаслі загоряться, коли поруч щось згорить', 51: 'Дві гірлянди: стежте за обома' }[sp.n] || (sp.boss ? 'Щиток: гасіть вогники впритул до нього' : ''));
  gkOv({ ic: 0, t: c ? 'Виклик дня' : 'Рівень ' + sp.n, s: c ? GK_CHT.zm : '«' + ch[0] + '» · ' + ZM_T[sp.t].n.toLowerCase() + (nw ? '<br>' + nw : ''), html: c ? '' : zmGoal(), b: [['Грати', 'zmGo()']].concat(c ? [] : [['Карта рівнів', 'zmMap()']]) });
}
function zmGoal() { const p = gp('zm'), sk = p.sk; return '<div class="gkgoal"><span>★ пройти</span><span>★★ не підпускати до розетки</span><span>★★★ ще й комбо ×' + (ZM.lv > 10 ? 3 : 2) + '</span></div>' + (p.ls >= 2 ? '<p class="gkn">Трохи допоможемо: починаєте з білої лампочки</p>' : sk >= 1.5 ? '<p class="gkn">Складність ' + gkSkTxt(sk) + ': очок більше на ' + Math.round(sk * 6) + '%</p>' : ''); }
function zmGo() { const Z = ZM; if (!Z) return; Z.play = 1; ZMV.last = 0; gkOv(null); if (Z.t < .1) zmSay(ZMV.ch ? 'Виклик дня' : 'Рівень ' + Z.lv); gMsg(''); }
function zmPause() {
  const Z = ZM; if (!Z || !Z.play || Z.over || Z.win) return; Z.play = 2; zmKeep();
  gkOv({ t: 'Пауза', s: (ZMV.ch ? 'Виклик дня' : 'Рівень ' + Z.lv + ' · ' + ZM_CH[Z.sp.ch][0]) + '<br>' + fmtMoney(Z.score) + ' ' + plural(Z.score, 'очко', 'очки', 'очок'), html: '<button class="gktg" aria-pressed="' + !!gLoad('zmmark') + '" onclick="zmMark(this)">Позначки на лампочках<i></i></button>', b: [['Продовжити', 'zmGo()'], ['Спочатку', 'zmAgain()']].concat(ZMV.ch ? [] : [['Карта рівнів', 'zmMap()']]) });
}
function zmMark(b) { const on = !gLoad('zmmark'); gSave('zmmark', on); b.setAttribute('aria-pressed', on); zmSprites(); haptic('sel'); }
function zmAgain() { zmSet(ZM.lv); zmGo(); }
function zmMap(n) { if (n === undefined) { const Z = ZM; if (Z && Z.play && !Z.over && !Z.win) zmKeep(); cancelAnimationFrame(ZMV.raf); gkMap('zm', ZM_CH, 10, 'zmMap'); return; } const el = document.getElementById('gm'); ui.garg = n ? { lv: n } : null; zmMount(el); }
function zmBar() { gkBar('<button onclick="zmPause()">Пауза</button>' + (ZMV.ch ? '' : '<button onclick="zmPause();zmMap()">Рівні</button>') + '<span class="sc" id="zmsc"></span>'); zmHud(); }
function zmHud() { const e = document.getElementById('zmsc'); if (e && ZM) e.innerHTML = fmtMoney(ZM.score) + '<span>' + (ZMV.ch ? 'виклик дня' : 'рівень ' + ZM.lv) + '</span>'; }
function zmDone() {
  const Z = ZM, c = ZMV.ch, st = Z.win ? zmStarsOf(Z) : 0, p = gp('zm'), was = +(p.st[Z.lv - 1] || 0), q = zmQual(Z); gSave('zmkeep', null);
  const pr = gkEnd('zm', { w: Z.win, s: Z.score, st: st, lv: Z.lv, sec: Z.t, q: q, c: c, cs: c ? Z.score : 0 });
  const rows = [['×' + Z.maxc, 'комбо'], [Z.cnt, plural(Z.cnt, 'вогник', 'вогники', 'вогників')], [mmss(Z.t), 'час']];
  if (Z.win) {
    gkParty(40); haptic('ok');
    gkOv({ st: st, t: c ? 'Виклик пройдено' : 'Рівень ' + Z.lv + ' пройдено', big: fmtMoney(Z.score), s: st < 3 && !c ? (Z.worst >= .7 ? 'Друга зірка: не підпускайте гірлянду до розетки' : 'Третя зірка: комбо ×' + (Z.lv > 10 ? 3 : 2) + ' або два постріли крізь розрив') : !c && was < 3 && st === 3 ? 'Усі три зірки' : '', rows: rows, b: c ? [['Ще раз', 'zmAgain()'], ['До ігор', 'back()']] : [['Далі', 'zmNext()'], ['Ще раз', 'zmAgain()']] });
  } else {
    haptic('err'); const skip = !c && p.ls >= 4 && Z.lv === p.lv;
    gkOv({ t: Z.cnt > Z.total * .6 ? 'Майже вдалося' : 'Гірлянда дісталась розетки', big: fmtMoney(Z.score), s: c ? 'Спробуйте ще: зараховуємо найкращий результат' : p.ls >= 2 ? 'Наступна спроба буде трохи легшою' : '', rows: rows, b: [['Ще раз', 'zmAgain()']].concat(skip ? [['Пропустити рівень', 'zmSkip()']] : c ? [['До ігор', 'back()']] : [['Карта рівнів', 'zmMap()']]) });
  }
  gkGain(pr, 'zm', c);
}
function zmNext() { zmSet(ZM.lv + 1); zmStart(); }
function zmSkip() { const p = gp('zm'); p.lv++; p.ls = 0; gkSave(); zmSet(p.lv); zmStart(); }
// події логіки → звук, вібро, рахунок
function zmEvents() {
  const E = ZM.ev; if (!E.length) return; ZM.ev = [];
  for (const [k, a] of E) { if (k === 'score') zmHud(); else if (k === 'swap' || k === 'hop') { haptic('sel'); gkSnd('tick'); } else if (k === 'boss') { gkSnd('boom'); haptic('mid'); } else { gkSnd(k, a); if (k === 'shot') haptic('soft'); else if (k === 'pop') haptic(a > 0 ? 'ok' : 'mid'); else if (k === 'boom' || k === 'full' || k === 'gift') haptic('ok'); else if (k === 'warn' || k === 'lose') haptic('err'); } }
}
function zmLoop(t) {
  const Z = ZM; if (!Z || !ZMV.cv || !ZMV.cv.isConnected) { cancelAnimationFrame(ZMV.raf); return; }
  ZMV.raf = requestAnimationFrame(zmLoop); if (document.hidden) { ZMV.last = 0; return; }
  if (Z.play === 1 && ZMV.last && t - ZMV.last > 1500) zmPause();
  const dt = Math.min(.034, ZMV.last ? (t - ZMV.last) / 1000 : .016); ZMV.last = t; Z.a = (Z.a || 0) + dt;
  if (Z.play === 1) { zmStep(dt); zmEvents(); if ((Z.over || Z.win) && !Z.end) { Z.end = 1; setTimeout(() => { if (ZM === Z) zmDone(); }, Z.win ? 700 : 1000); } }
  else if (Z.still && Z.play !== 1 && !Z.over) return;   // пауза: один кадр — і не гріємо телефон
  Z.still = Z.play !== 1; zmDraw();
}
// ---------- спрайти під поточний розмір (малюємо один раз — телефон не гріється) ----------
function zmCan(w, h) { const s = document.createElement('canvas'); s.width = Math.ceil(w); s.height = Math.ceil(h || w); return s; }
function zmShade(c, k) { const n = parseInt(c.slice(1), 16), f = x => Math.round(x * (k || .45)); return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')'; }
function zmSprites() {
  const Z = ZM, dpr = ZMV.dpr, D = Z.D, sh = ZM_IMG.sheet, ok = sh && sh.complete && sh.naturalWidth, mark = gLoad('zmmark'), k = D / ZM_BB.w;
  Z.cell = 160 * k; Z.img = !!ok; Z.still = 0;
  const bulb = (i, grey) => {
    const z = Math.ceil(Z.cell * dpr), s = zmCan(z), q = s.getContext('2d'), c = ZM_COL[i] || '#8890a0';
    if (ok) { const src = i === 6 ? 1 : i; q.drawImage(sh, src * 160, 0, 160, 160, 0, 0, z, z); if (i === 6 || grey) { q.globalCompositeOperation = 'saturation'; q.fillStyle = '#888'; q.fillRect(0, 0, z, z); if (grey) { q.globalCompositeOperation = 'multiply'; q.fillStyle = '#A9B1C8'; q.fillRect(0, 0, z, z); } q.globalCompositeOperation = 'destination-in'; q.drawImage(sh, src * 160, 0, 160, 160, 0, 0, z, z); q.globalCompositeOperation = 'source-over'; } }
    else { const m = z / 2, r = D / 2 * dpr, y = z * ZM_BB.glass / 160, gr = q.createRadialGradient(m - r * .3, y - r * .4, r * .1, m, y, r); gr.addColorStop(0, '#fff'); gr.addColorStop(.3, grey ? '#777' : c); gr.addColorStop(1, grey ? '#333' : zmShade(c)); q.fillStyle = gr; q.beginPath(); q.arc(m, y, r, 0, 6.29); q.fill(); }
    if (mark && !grey && ZM_MARK[i]) { q.font = '900 ' + Math.round(D * .62 * dpr) + 'px system-ui,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = 'rgba(0,0,0,.72)'; q.fillText(ZM_MARK[i], z / 2, z * ZM_BB.glass / 160 + D * .03 * dpr); }
    return s;
  };
  Z.spr = ZM_COL.map((c, i) => bulb(i)); Z.sprD = bulb(0, 1);
  Z.halo = ZM_COL.map(c => { const z = Math.ceil(D * 3.2 * dpr), s = zmCan(z), q = s.getContext('2d'), m = z / 2, gr = q.createRadialGradient(m, m, 0, m, m, m); gr.addColorStop(0, c + '80'); gr.addColorStop(.35, c + '30'); gr.addColorStop(1, c + '00'); q.fillStyle = gr; q.fillRect(0, 0, z, z); return s; });
  Z.gl = {}; Object.keys(ZM_GL).forEach(n => { const s = zmCan(D * 1.7 * dpr), z = s.width, q = s.getContext('2d'); q.font = '900 ' + Math.round(D * .78 * dpr) + 'px system-ui,sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillStyle = '#fff'; q.shadowColor = ZM_GL[n][1]; q.shadowBlur = 8 * dpr; q.fillText(ZM_GL[n][0], z / 2, z / 2); q.fillText(ZM_GL[n][0], z / 2, z / 2); Z.gl[n] = s; });
  const one = (sx, size) => { const s = zmCan(size * dpr); if (ok) s.getContext('2d').drawImage(sh, sx, 0, 160, 160, 0, 0, s.width, s.width); return s; };
  Z.sock = one(6 * 160, D * 2.3); Z.spool = one(7 * 160, D * 3);
  const b = ZM_IMG.base; Z.base = zmCan(Z.baseR * 2 * dpr);
  if (b && b.complete && b.naturalWidth) Z.base.getContext('2d').drawImage(b, 0, 0, Z.base.width, Z.base.height); else { const q = Z.base.getContext('2d'), m = Z.base.width / 2; q.fillStyle = '#1A1E38'; q.beginPath(); q.arc(m, m, m - 2, 0, 6.29); q.fill(); q.strokeStyle = '#E8B84A'; q.lineWidth = 4 * dpr; q.stroke(); }
  // щиток
  { const s = Z.box = zmCan(D * 2.5 * dpr), q = s.getContext('2d'), z = s.width, u = z / 50; q.shadowColor = 'rgba(0,0,0,.5)'; q.shadowBlur = 4 * u; zmRR(q, 7 * u, 5 * u, 36 * u, 40 * u, 7 * u); const gr = q.createLinearGradient(0, 0, z, z); gr.addColorStop(0, '#E8ECF4'); gr.addColorStop(.5, '#AEB7C8'); gr.addColorStop(1, '#6F7A90'); q.fillStyle = gr; q.fill(); q.shadowBlur = 0; zmRR(q, 11 * u, 9 * u, 28 * u, 32 * u, 4 * u); q.fillStyle = '#2A3146'; q.fill(); q.fillStyle = '#FFC93C'; q.beginPath(); [[27, 12], [17, 27], [24, 27], [21, 38], [33, 22], [26, 22], [30, 12]].forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](p[0] * u, p[1] * u)); q.fill(); }
  // подарунок
  { const s = Z.gft = zmCan(D * 2 * dpr), q = s.getContext('2d'), u = s.width / 40; q.shadowColor = '#FFD75A'; q.shadowBlur = 7 * u; zmRR(q, 8 * u, 14 * u, 24 * u, 20 * u, 3 * u); q.fillStyle = '#D8343C'; q.fill(); q.shadowBlur = 0; zmRR(q, 6 * u, 11 * u, 28 * u, 7 * u, 2 * u); q.fillStyle = '#F04A50'; q.fill(); q.fillStyle = '#FFD75A'; q.fillRect(17.500 * u, 11 * u, 5 * u, 23 * u); q.strokeStyle = '#FFD75A'; q.lineWidth = 2.600 * u; q.beginPath(); q.ellipse(15 * u, 8.500 * u, 4.600 * u, 2.900 * u, .5, 0, 6.29); q.stroke(); q.beginPath(); q.ellipse(25 * u, 8.500 * u, 4.600 * u, 2.900 * u, -.5, 0, 6.29); q.stroke(); }
}
function zmRR(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function zmPath(b, t, dy, a, z) { dy = dy || 0; b.beginPath(); let on = 0; const P = t.pts; for (let i = 0; i <= t.N; i += 3) { if (a !== undefined && (t.len[i] < a || t.len[i] > z)) continue; b[on ? 'lineTo' : 'moveTo'](P[i][0], P[i][1] + dy); on = 1; } if (a === undefined) b.lineTo(t.pe[0], t.pe[1] + dy); }
// тло розділу: небо, наш будинок із вікнами, вода / дахи / ліхтарі / сніг — тихо, щоб вогники читались
const ZM_SKY = [['#243063', '#141938', '#0A0D1F'], ['#1D3F66', '#112544', '#081222'], ['#3A2C5E', '#1C1838', '#0B0A1C'], ['#4A3350', '#211C3A', '#0C0B1D'], ['#10131F', '#0A0C15', '#05060B'], ['#1F4058', '#13233F', '#090F20']];
function zmBg() {
  const Z = ZM, W = Z.W, H = Z.H, dpr = ZMV.dpr, D = Z.D, c = ZMV.ch ? 5 : Z.sp.ch, bg = Z.bg = zmCan(ZMV.cv.width, ZMV.cv.height), b = bg.getContext('2d'), R = gkRnd('bg' + Z.lv), S = ZM_SKY[c]; b.setTransform(dpr, 0, 0, dpr, 0, 0); Z.still = 0;
  let gr = b.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, S[2]); gr.addColorStop(.55, S[1]); gr.addColorStop(1, S[0]); b.fillStyle = gr; b.fillRect(0, 0, W, H);
  for (let i = 0; i < (c === 4 ? 90 : 46); i++) { b.fillStyle = 'rgba(255,255,255,' + (.1 + R() * .4).toFixed(2) + ')'; b.beginPath(); b.arc(R() * W, R() * H * .8, R() * 1.1 + .3, 0, 6.29); b.fill(); }
  const base = c === 1 ? H * .9 : H, win = c === 4 ? .04 : .3;
  [[0, .30, .20], [.24, .42, .15], [.62, .44, .17], [.8, .24, .22]].forEach((h, i) => { const x = h[0] * W, w = h[1] * W * .8, y = base - H * h[2] * (.8 + R() * .5); b.fillStyle = 'rgba(6,8,20,.5)'; b.fillRect(x, y, w, H - y); for (let yy = y + 8; yy < base - 6; yy += 10) for (let xx = x + 6; xx < x + w - 6; xx += 9) if (R() < win) { b.fillStyle = 'rgba(255,' + (190 + R() * 40 | 0) + ',110,' + (.1 + R() * .22).toFixed(2) + ')'; b.fillRect(xx, yy, 3.600, 4.600); } });
  if (c === 1) { gr = b.createLinearGradient(0, base, 0, H); gr.addColorStop(0, '#163A5C'); gr.addColorStop(1, '#0A1C33'); b.fillStyle = gr; b.fillRect(0, base, W, H - base); for (let i = 0; i < 34; i++) { b.fillStyle = 'rgba(255,205,130,' + (.08 + R() * .2).toFixed(2) + ')'; b.fillRect(R() * W, base + R() * (H - base), 6 + R() * 18, 1.200); } }
  if (c === 2 || c === 0) { const mx = W * (c ? .84 : .9), my = H * .07; gr = b.createRadialGradient(mx, my, 2, mx, my, 60); gr.addColorStop(0, 'rgba(255,244,214,.5)'); gr.addColorStop(.2, 'rgba(255,240,200,.16)'); gr.addColorStop(1, 'rgba(255,240,200,0)'); b.fillStyle = gr; b.fillRect(0, 0, W, 140); }
  if (c === 3) Z.pads.forEach(p => { gr = b.createRadialGradient(p.x, p.y, 4, p.x, p.y, Z.baseR * 3.400); gr.addColorStop(0, 'rgba(255,196,110,.30)'); gr.addColorStop(1, 'rgba(255,196,110,0)'); b.fillStyle = gr; b.fillRect(0, 0, W, H); });
  if (c === 5) for (let i = 0; i < 60; i++) { b.fillStyle = 'rgba(255,255,255,' + (.1 + R() * .3).toFixed(2) + ')'; b.beginPath(); b.arc(R() * W, R() * H, .8 + R() * 1.800, 0, 6.29); b.fill(); }
  if (c !== 4) for (let i = 0; i < 12; i++) { const x = R() * W, y = R() * H, r = 14 + R() * 32, q = b.createRadialGradient(x, y, 0, x, y, r), k = ZM_COL[i % 6]; q.addColorStop(0, k + '20'); q.addColorStop(1, k + '00'); b.fillStyle = q; b.beginPath(); b.arc(x, y, r, 0, 6.29); b.fill(); }
  gr = b.createRadialGradient(Z.pads[0].x, Z.pads[0].y, H * .1, W / 2, H / 2, H * .75); gr.addColorStop(0, 'rgba(8,10,24,.28)'); gr.addColorStop(1, 'rgba(8,10,24,0)'); b.fillStyle = gr; b.fillRect(0, 0, W, H);
  b.lineCap = 'round'; b.lineJoin = 'round';
  Z.tr.forEach((t, ti) => {
    b.strokeStyle = 'rgba(0,0,0,.4)'; b.lineWidth = 7; zmPath(b, t, 1.5); b.stroke(); b.strokeStyle = ti ? '#3A2A12' : '#0E3A22'; b.lineWidth = 3.600; zmPath(b, t); b.stroke(); b.strokeStyle = ti ? '#C9973F' : '#3C9A62'; b.lineWidth = 1.300; b.setLineDash([5, 4]); zmPath(b, t); b.stroke(); b.setLineDash([]);
    if (Z.img) { const s = D * 3, p = t.pts[0]; b.drawImage(Z.spool, gkClamp(p[0], s * .3, W - s * .3) - s / 2, gkClamp(p[1], s * .2, H - s * .2) - s / 2, s, s); }
  });
  // тунелі — окремим шаром поверх вогників
  const tl = Z.tl = Z.tr.some(t => t.tun.length) ? zmCan(bg.width, bg.height) : null;
  if (tl) { const q = tl.getContext('2d'); q.setTransform(dpr, 0, 0, dpr, 0, 0); q.lineCap = 'butt'; Z.tr.forEach(t => t.tun.forEach(a => { const P = []; for (let s = a[0]; s <= a[1]; s += 4) { const v = zmVis(t, s); P.push([(v.p[0] * .32 + v.x * .68), (v.p[1] * .32 + v.y * .68)]); } const ln = (w, c, o) => { q.lineWidth = w; q.strokeStyle = c; q.beginPath(); P.forEach((p, i) => q[i ? 'lineTo' : 'moveTo'](p[0], p[1] + (o || 0))); q.stroke(); }; ln(D * 2.150, 'rgba(0,0,0,.35)', 2); ln(D * 2.050, '#3B4460'); ln(D * 1.750, '#4D5878'); ln(D * .9, '#5F6C90', -D * .2); q.setLineDash([2, D * .55]); ln(D * 2.050, 'rgba(12,16,32,.35)'); q.setLineDash([]); })); }
}
// лампочка (спрайт клітинки): патрон у (x,y), кінчик дивиться в напрямку (nx,ny)
function zmBulb(g, spr, x, y, nx, ny, sc, al) { const Z = ZM, d = ZMV.dpr, k = Z.cell * sc; g.setTransform(-ny * d, nx * d, -nx * d, -ny * d, x * d, y * d); if (al !== undefined) g.globalAlpha = al; g.drawImage(spr, -k * ZM_BB.x / 160, -k * ZM_BB.hold / 160, k, k); }
function zmDraw() {
  const Z = ZM, g = ZMV.g, D = Z.D, d = ZMV.dpr, A = Z.a || 0, hs = D * 3.2;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(Z.bg, 0, 0); g.setTransform(d, 0, 0, d, 0, 0);
  if (Z.slow) { g.fillStyle = 'rgba(120,190,255,' + (.10 * Math.min(1, Z.slow)).toFixed(3) + ')'; g.fillRect(0, 0, Z.W, Z.H); }
  const VV = [];
  for (const t of Z.tr) {
    const C = t.ch, f = C.length ? C[C.length - 1].s / t.L : 0, dz = Math.max(0, (f - .7) / .3); t.dz = dz;
    if (dz > 0) { g.fillStyle = 'rgba(255,60,80,' + (.18 + .35 * dz * (.6 + .4 * Math.sin(A * 10))).toFixed(2) + ')'; g.beginPath(); g.arc(t.pe[0], t.pe[1], D * 1.6, 0, 6.29); g.fill(); }
    if (Z.img) { const s = D * 2.3; g.drawImage(Z.sock, t.pe[0] - s / 2, t.pe[1] - s / 2, s, s); } else { g.fillStyle = '#E9ECF2'; g.beginPath(); g.arc(t.pe[0], t.pe[1], D * .7, 0, 6.29); g.fill(); }
    const V = []; for (const b of C) { if (b.s < 0 || zmHid(t, b.s)) { V.push(null); continue; } let v = zmVis(t, b.s + (b.o || 0)); if (b.in !== undefined) { const k = b.in; v = { p: [b.fx + (v.p[0] - b.fx) * k, b.fy + (v.p[1] - b.fy) * k], nx: v.nx, ny: v.ny, x: b.fx + (v.x - b.fx) * k, y: b.fy + (v.y - b.fy) * k }; } V.push(v); } VV.push(V);
  }
  // ореоли
  g.globalCompositeOperation = 'lighter';
  Z.tr.forEach((t, ti) => { const C = t.ch, V = VV[ti]; for (let i = 0; i < C.length; i++) { const v = V[i], b = C[i]; if (!v || b.dk || b.hp) continue; g.globalAlpha = gkClamp(.5 + .28 * Math.sin(A * 2.6 + i * 1.3) + (b.lit || 0) * .8 + (t.dz > 0 && C.length - i < 6 ? .4 * Math.sin(A * 14) : 0), 0, 1); g.drawImage(Z.halo[b.c], v.x - hs / 2, v.y - hs / 2, hs, hs); } });
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  Z.tr.forEach((t, ti) => { const C = t.ch, V = VV[ti]; for (let i = 0; i < C.length; i++) {
    const v = V[i], b = C[i]; if (!v) continue; const sc = Math.min(1, b.s / D + .25) * (1 + (b.lit || 0) * .15);
    if (b.hp) { const q = D * 2.5 * (1 + (b.hit || 0) * .12), x = (v.x + v.p[0]) / 2, y = (v.y + v.p[1]) / 2; g.setTransform(d, 0, 0, d, 0, 0); g.drawImage(Z.box, x - q / 2, y - q / 2, q, q); g.fillStyle = '#FF5A4F'; g.beginPath(); g.arc(x + q * .3, y - q * .32, D * .42, 0, 6.29); g.fill(); g.fillStyle = '#fff'; g.font = '800 ' + Math.round(D * .58) + 'px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.hp, x + q * .3, y - q * .31); g.textBaseline = 'alphabetic'; continue; }
    zmBulb(g, b.dk ? Z.sprD : Z.spr[b.c], v.p[0], v.p[1], v.nx, v.ny, sc);
    if (b.p) { g.setTransform(d, 0, 0, d, 0, 0); const q = D * 1.7; g.drawImage(Z.gl[b.p], v.x - q / 2, v.y - q / 2, q, q); }
  } });
  g.globalAlpha = 1; if (Z.tl) { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(Z.tl, 0, 0); } g.setTransform(d, 0, 0, d, 0, 0);
  if (Z.gift) { const q = D * 2 * (1 + .06 * Math.sin(A * 6)) * Math.min(1, Z.gift.l * 2, (7 - Z.gift.l) * 4 + .2); g.globalAlpha = Z.gift.l < 2 ? .6 + .4 * Math.sin(A * 12) : 1; g.drawImage(Z.gft, Z.gift.x - q / 2, Z.gift.y - q / 2, q, q); g.globalAlpha = 1; }
  // приціл: пунктир до першої лампочки на шляху
  const a = Z.aim, ca = Math.cos(a), sa = Math.sin(a), all = [].concat(...VV);
  if (!Z.over && !Z.win && Z.play) {
    let hx = 0, hy = 0, hitT = 0; const r0 = Z.baseR * .9, hit2 = D * D * .9, pr = Z.prec > 0;
    for (let t = r0; t < Z.W + Z.H; t += 6) { const x = Z.cx + ca * t, y = Z.cy + sa * t; if (x < 0 || y < 0 || x > Z.W || y > Z.H) { hx = x; hy = y; break; } let f = 0; for (const v of all) if (v && (v.x - x) ** 2 + (v.y - y) ** 2 < hit2) { f = 1; break; } if (f) { hx = x; hy = y; hitT = 1; break; } }
    g.strokeStyle = ZM_COL[Z.cur] + (pr ? 'D0' : '80'); g.lineWidth = pr ? 2.6 : 2; if (!pr) { g.setLineDash([2, 7]); g.lineDashOffset = -A * 30; } g.beginPath(); g.moveTo(Z.cx + ca * r0, Z.cy + sa * r0); g.lineTo(hx, hy); g.stroke(); g.setLineDash([]);
    if (hitT) { g.strokeStyle = ZM_COL[Z.cur]; g.globalAlpha = .8; g.lineWidth = 2; g.beginPath(); g.arc(hx, hy, D * .45, 0, 6.29); g.stroke(); g.globalAlpha = 1; }
  }
  // скельця, іскри, кільця
  if (Z.sh.length) { for (const f of Z.sh) { const c = Math.cos(f.r), s = Math.sin(f.r); g.globalAlpha = Math.min(1, f.l * 1.8); g.fillStyle = f.c; g.setTransform(c * d, s * d, -s * d, c * d, f.x * d, f.y * d); g.beginPath(); g.moveTo(0, -f.z); g.lineTo(f.z * .8, f.z * .7); g.lineTo(-f.z * .7, f.z * .5); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(-.5, -f.z * .6, 1, f.z * .7); } g.setTransform(d, 0, 0, d, 0, 0); g.globalAlpha = 1; }
  if (Z.fx.length || Z.ring.length) {
    g.globalCompositeOperation = 'lighter';
    for (const f of Z.fx) { g.globalAlpha = Math.min(1, f.l * 2.2); g.fillStyle = f.c; g.beginPath(); g.arc(f.x, f.y, 2, 0, 6.29); g.fill(); }
    for (const f of Z.ring) { const k = 1 - f.l / .5; g.globalAlpha = f.l * 2; g.strokeStyle = f.c; g.lineWidth = 3 * (1 - k) + 1; g.beginPath(); g.arc(f.x, f.y, D * (.6 + k * (f.big ? 4.5 : 2.4)), 0, 6.29); g.stroke(); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  for (const s of Z.shots) { const l = Math.hypot(s.vx, s.vy), nx = s.vx / l, ny = s.vy / l; g.globalCompositeOperation = 'lighter'; g.drawImage(Z.halo[s.c], s.x - hs / 2, s.y - hs / 2, hs, hs); g.globalCompositeOperation = 'source-over'; zmBulb(g, Z.spr[s.c], s.x - nx * Z.off, s.y - ny * Z.off, nx, ny, 1); g.setTransform(d, 0, 0, d, 0, 0); }
  // ліхтарі: активний тримає лампочку, другий чекає
  Z.kick = (Z.kick || 0) * .85; Z.swapT = (Z.swapT || 0) * .85; Z.hopT = (Z.hopT || 0) * .88;
  if (Z.shake) { Z.shake = Z.shake < .06 ? 0 : Z.shake * .86; ZMV.cv.style.transform = Z.shake && !ZM_CALM ? 'translate(' + (Math.sin(A * 70) * 5 * Z.shake).toFixed(1) + 'px,' + (Math.cos(A * 83) * 4 * Z.shake).toFixed(1) + 'px)' : ''; }
  const R = Z.baseR; Z.pads.forEach((p, i) => { if (i === Z.pad) return; g.globalAlpha = .62; g.drawImage(Z.base, p.x - R * .86, p.y - R * .86, R * 1.72, R * 1.72); g.globalAlpha = .5 + .4 * Math.sin(A * 3); g.strokeStyle = '#FFE9A8'; g.lineWidth = 2; g.setLineDash([4, 6]); g.beginPath(); g.arc(p.x, p.y, R * .98, 0, 6.29); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; });
  g.drawImage(Z.base, Z.cx - R, Z.cy - R, R * 2, R * 2);
  const pw = Z.cur === 6 || Z.next === 6 ? 1 : Z.pow / ZM_POW; g.lineCap = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.arc(Z.cx, Z.cy, R + 4, 0, 6.284); g.stroke();
  if (pw > 0) { g.strokeStyle = '#FFE9A8'; g.globalAlpha = pw === 1 ? .7 + .3 * Math.sin(A * 6) : .9; g.beginPath(); g.arc(Z.cx, Z.cy, R + 4, -Math.PI / 2, -Math.PI / 2 + 6.283 * pw); g.stroke(); g.globalAlpha = 1; } g.lineCap = 'butt';
  const back = R * .35 * (1 - Z.kick * .6); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .9; g.drawImage(Z.halo[Z.cur], Z.cx + ca * (back + Z.off) - hs / 2, Z.cy + sa * (back + Z.off) - hs / 2, hs, hs); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  zmBulb(g, Z.spr[Z.next], Z.cx - ca * R * .2, Z.cy - sa * R * .2, -ca, -sa, .55 + Z.swapT * .3); zmBulb(g, Z.spr[Z.cur], Z.cx + ca * back * .2, Z.cy + sa * back * .2, ca, sa, 1.05); g.setTransform(d, 0, 0, d, 0, 0);
  // підписи
  g.textAlign = 'center'; g.font = '800 15px system-ui,-apple-system,sans-serif'; g.lineWidth = 3; g.strokeStyle = 'rgba(6,8,20,.75)';
  for (const p of Z.pop) { g.globalAlpha = Math.min(1, p.l * 1.5); const x = gkClamp(p.x, 46, Z.W - 46), y = Math.max(18, p.y - (1 - p.l) * 28); g.strokeText(p.txt, x, y); g.fillStyle = '#FFE58A'; g.fillText(p.txt, x, y); } g.globalAlpha = 1;
  if (Z.banner) { const t = Z.banner.t, y = Z.pads[0].y > Z.H * .6 ? Z.H - 14 : Z.H * .5 + (Z.pads.length > 1 ? 0 : Z.baseR + 34); g.globalAlpha = t < .2 ? t / .2 : t > 1.2 ? Math.max(0, (1.6 - t) / .4) : 1; g.font = '900 ' + Math.round(20 + 5 * Math.min(1, t * 5)) + 'px system-ui,-apple-system,sans-serif'; g.lineWidth = 5; g.strokeText(Z.banner.txt, Z.W / 2, y); g.fillStyle = '#fff'; g.fillText(Z.banner.txt, Z.W / 2, y); g.globalAlpha = 1; }
  // скільки вогників ще зайде
  const L = Z.tr.reduce((s, t) => s + t.left, 0), k = Z.total ? 1 - L / Z.total : 1; g.fillStyle = 'rgba(255,255,255,.14)'; zmRR(g, 12, Z.H - 9, Z.W - 24, 4, 2); g.fill(); g.fillStyle = Z.warn ? '#FF6B6B' : '#FFE08A'; zmRR(g, 12, Z.H - 9, Math.max(4, (Z.W - 24) * k), 4, 2); g.fill();
}
// =====================================================================
//  ТЕТРІС: рівні («розбери завал»), 40 ліній, без кінця; виклик дня — дві хвилини однакових фігур
// =====================================================================
const TP = {
  I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], O: [[1, 1], [1, 1]],
  T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]], S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]], Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
  J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]], L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]]
};
const TC = { I: '#3BC9DB', O: '#FCC419', T: '#9775FA', S: '#51CF66', Z: '#FF6B6B', J: '#4C6EF5', L: '#FF922B', G: '#7C869A' };
// SRS: зсуви при обертанні (x вправо, y вгору)
const KJ = { '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]] };
const KI = { '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]], '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]], '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]] };
const rotM = (m, d) => { const n = m.length, o = m.map(r => r.slice()); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) o[y][x] = d > 0 ? m[n - 1 - x][y] : m[x][n - 1 - y]; return o; };
const TET_CH = [['Підвал', 'Невисокі завали'], ['Двір', 'Завали вищі'], ['Паркінг', 'Фігури падають швидше'], ['Дах', 'Рвані завали'], ['Висотка', 'Для майстрів']];
let TET = null, tetRaf = 0;
// рівень n: висота завалу, швидкість, скільки фігур на зірки
function tetLv(n, sk) {
  const rows = Math.min(11, 3 + Math.floor(n * .17) + (n % 5 === 0 ? 1 : 0)), holes = n > 20 ? 2 : 1;
  return { n: n, rows: rows, holes: holes, lvl: Math.max(1, Math.round(1 + n * .17 + sk * .5)), twist: gkClamp(.25 + n * .012 + sk * .03, .15, .95), par3: Math.round(rows * 4 + 8), par2: Math.round(rows * 7 + 14) };
}
// mode: 'lv' рівень, 'inf' без кінця, '40' — сорок ліній, 'ch' — виклик дня
function tetNew(mode, n) {
  const p = gp('tet'), c = mode === 'ch' ? gkCh().day : '', rnd = c ? gkRnd('tet' + c) : Math.random, L = mode === 'lv' ? tetLv(n || p.lv, p.sk) : null;
  TET = { mode: mode, L: L, ch: c, g: Array(22).fill(0).map(() => Array(10).fill(0)), bag: [], next: [], hold: null, held: false, cur: null, sc: 0, lines: 0, lvl: L ? L.lvl : mode === 'inf' ? gkClamp(1 + Math.floor(Math.max(0, p.sk) * .8), 1, 6) : c ? 3 : 2, lb: 0, pcs: 0, over: 0, pause: false, acc: 0, lock: 0, resets: 0, clearing: null, t: 0, cmb: -1, b2b: 0, maxc: 0, tets: 0, garb: L ? L.rows : 0 };
  Object.defineProperty(TET, 'rnd', { value: rnd, enumerable: false });
  if (L) { const S = gkRnd('tetlv' + L.n); let h = Math.floor(S() * 10); for (let r = 0; r < L.rows; r++) { const y = 21 - r, row = Array(10).fill('G'); if (r && S() < L.twist) h = (h + 1 + Math.floor(S() * 8)) % 10; row[h] = 0; for (let k = 1; k < L.holes && r % 2; k++) row[(h + 3 * k + Math.floor(S() * 3)) % 10] = 0; TET.g[y] = row; } }
  for (let i = 0; i < 4; i++) TET.next.push(tetBag()); tetSpawn(); tetKeep();
}
function tetBag() { if (!TET.bag.length) TET.bag = shuffle(['I', 'O', 'T', 'S', 'Z', 'J', 'L'], TET.rnd || Math.random); return TET.bag.pop(); }
function tetSpawn(k) {
  k = k || TET.next.shift(); if (TET.next.length < 4) TET.next.push(tetBag());
  const m = TP[k].map(r => r.slice()); TET.cur = { k: k, m: m, r: 0, x: Math.floor((10 - m.length) / 2), y: k === 'I' ? 1 : 2 }; TET.lock = 0; TET.resets = 0; TET.acc = 0;
  if (tetHit(TET.cur.m, TET.cur.x, TET.cur.y)) tetOver(0);
}
function tetHit(m, X, Y) { for (let y = 0; y < m.length; y++) for (let x = 0; x < m.length; x++) if (m[y][x]) { const gx = X + x, gy = Y + y; if (gx < 0 || gx >= 10 || gy >= 22 || (gy >= 0 && TET.g[gy][gx])) return true; } return false; }
function tetGround() { const c = TET.cur; return tetHit(c.m, c.x, c.y + 1); }
function tetTouch() { if (tetGround() && TET.resets < 15) { TET.lock = 0; TET.resets++; } }
function tetMove(dx) { const c = TET.cur; if (!tetActive()) return; if (!tetHit(c.m, c.x + dx, c.y)) { c.x += dx; tetTouch(); haptic('sel'); } }
function tetRot(d) {
  const c = TET.cur; if (!tetActive() || c.k === 'O') return;
  const nr = (c.r + (d > 0 ? 1 : 3)) % 4, m = rotM(c.m, d), K = (c.k === 'I' ? KI : KJ)['' + c.r + nr];
  for (const [kx, ky] of K) if (!tetHit(m, c.x + kx, c.y - ky)) { c.m = m; c.x += kx; c.y -= ky; c.r = nr; tetTouch(); haptic('sel'); gkSnd('tick'); return; }
}
function tetSoft() { const c = TET.cur; if (!tetActive()) return; if (!tetHit(c.m, c.x, c.y + 1)) { c.y++; TET.sc += 1; TET.acc = 0; } }
function tetHard() { const c = TET.cur; if (!tetActive()) return; let n = 0; while (!tetHit(c.m, c.x, c.y + 1)) { c.y++; n++; } TET.sc += n * 2; gkSnd('drop'); tetLock(); }
function tetHold() { if (!tetActive() || TET.held) return; const k = TET.cur.k; if (TET.hold) { const h = TET.hold; TET.hold = k; tetSpawn(h); } else { TET.hold = k; tetSpawn(); } TET.held = true; haptic('soft'); }
function tetActive() { return TET && !TET.over && !TET.pause && !TET.clearing && TET.on; }
function tetLock() {
  const c = TET.cur; TET.pcs++;
  for (let y = 0; y < c.m.length; y++) for (let x = 0; x < c.m.length; x++) if (c.m[y][x] && c.y + y >= 0) TET.g[c.y + y][c.x + x] = c.k;
  const full = []; TET.g.forEach((row, i) => { if (row.every(Boolean)) full.push(i); }); TET.held = false;
  if (full.length) { TET.clearing = { rows: full, t: 0 }; haptic(full.length >= 4 ? 'ok' : 'mid'); }
  else { TET.cmb = -1; haptic('soft'); tetSpawn(); tetKeep(); }
}
function tetClearDone() {
  const T = TET, n = T.clearing.rows.length; T.clearing.rows.forEach(y => { if (T.g[y].indexOf('G') >= 0) T.garb--; });
  T.g = T.g.filter((r, i) => T.clearing.rows.indexOf(i) < 0); while (T.g.length < 22) T.g.unshift(Array(10).fill(0));
  const empty = T.g.every(r => !r.some(Boolean)); T.cmb++; T.maxc = Math.max(T.maxc, T.cmb); if (n === 4) T.tets++;
  let add = [0, 100, 300, 500, 800][n] * T.lvl; if (n === 4 && T.b2b) add = add * 1.5; T.b2b = n === 4 ? 1 : 0; add += T.cmb > 0 ? 50 * T.cmb * T.lvl : 0; if (empty) add += 1000 * T.lvl;
  T.sc += Math.round(add); T.lines += n; T.clearing = null; gkSnd(n === 4 ? 'full' : 'pop', Math.max(0, T.cmb) + n - 1);
  tetToast(empty ? 'Чисте поле!' : n === 4 ? 'Тетріс!' : T.cmb > 1 ? 'Комбо ×' + T.cmb : '');
  // без кінця: рівень росте кожні 10 ліній; якщо поле майже порожнє — раніше, якщо високо — трохи пізніше
  if (T.mode === 'inf' || T.mode === 'ch') { const h = 22 - T.g.findIndex(r => r.some(Boolean)), need = T.mode === 'ch' ? 10 : h <= 5 ? 8 : h >= 13 ? 12 : 10; T.lb += n; if (T.lb >= need) { T.lb = 0; T.lvl++; tetToast('Швидкість ' + T.lvl); } }
  if (T.mode === 'lv' && T.garb <= 0) return tetOver(1);
  if (T.mode === '40' && T.lines >= 40) return tetOver(1);
  tetSpawn(); tetKeep(); tetSide();
}
function tetToast(t) { if (t) gkSay(t, 1500); }
function tetSpeed() { return Math.max(60, 850 * Math.pow(.86, TET.lvl - 1)); }
// підсумок партії
function tetOver(w) {
  const T = TET; if (T.over) return; T.over = w ? 2 : 1; gSave('tetkeep', null); if (T.mode === 'ch') w = 1;
  haptic(w ? 'ok' : 'err'); gkSnd(w ? 'win' : 'lose'); const L = T.L, st = T.mode === 'lv' && w ? (T.pcs <= L.par3 ? 3 : T.pcs <= L.par2 ? 2 : 1) : 0, p = gp('tet'), was = p.b, bt = gLoad('tet40');
  let q; if (T.mode === 'lv') q = w ? (T.pcs <= L.par3 ? .7 : T.pcs <= L.par2 ? .35 : .05) : T.garb <= L.rows / 2 ? -.45 : -.9; else if (T.mode === 'inf') q = T.lines >= 60 ? .7 : T.lines >= 30 ? .3 : T.lines >= 12 ? 0 : -.4;
  const rec40 = T.mode === '40' && w && (!bt || T.t < bt); if (rec40) gSave('tet40', Math.round(T.t * 10) / 10);
  const pr = gkEnd('tet', { w: w ? 1 : 0, s: T.sc, st: st, lv: L ? L.n : 0, sec: T.t, q: T.ch || T.mode === '40' ? undefined : q, m: T.mode, c: T.ch, cs: T.ch ? Math.max(1, T.sc) : 0 });
  const rows = [[T.lines, plural(T.lines, 'лінія', 'лінії', 'ліній')], [T.pcs, plural(T.pcs, 'фігура', 'фігури', 'фігур')], [mmss(T.t), 'час']];
  setTimeout(() => {
    if (TET !== T || route !== 'game') return; if (w) gkParty(40);
    if (T.mode === 'lv') gkOv(w ? { st: st, t: 'Завал розібрано', big: fmtMoney(T.sc), s: st < 3 ? 'Для ' + (st < 2 ? 'другої зірки — до ' + L.par2 : 'третьої зірки — до ' + L.par3) + ' фігур' : '', rows: rows, b: [['Далі', 'tetGo(\'lv\',' + (L.n + 1) + ')'], ['Ще раз', 'tetGo(\'lv\',' + L.n + ')']] }
      : { t: 'Завал виріс', s: 'Лишилося розібрати ' + T.garb + ' ' + plural(T.garb, 'ряд', 'ряди', 'рядів') + (p.ls >= 2 ? '<br>Наступна спроба буде трохи повільнішою' : ''), rows: rows, b: [['Ще раз', 'tetGo(\'lv\',' + L.n + ')'], p.ls >= 4 && L.n === p.lv ? ['Пропустити рівень', 'tetSkip()'] : ['Карта рівнів', 'tetMap()']] });
    else gkOv({ t: T.ch ? 'Виклик дня' : T.mode === '40' ? (w ? '40 ліній за ' + mmss(T.t) : 'Не дотягнули: ' + T.lines + ' з 40') : T.sc > was && was ? 'Новий рекорд' : 'Гру закінчено', big: T.mode === '40' ? (rec40 && bt ? 'Рекорд!' : '') : fmtMoney(T.sc), s: T.mode === '40' ? (bt || rec40 ? 'Найкраще: ' + mmss(rec40 ? T.t : bt) : '') : T.ch ? '' : 'Рекорд ' + fmtMoney(p.b), rows: rows, b: [['Ще раз', 'tetGo(\'' + T.mode + '\')'], ['Інший режим', 'tetMenu()']] });
    gkGain(pr, 'tet', T.ch);
  }, 500);
}
function tetSkip() { const p = gp('tet'); p.lv++; p.ls = 0; gkSave(); tetGo('lv', p.lv); }
// недограна партія переживає закриття застосунку
function tetKeep() { const T = TET; if (!T || T.over || T.mode === 'ch' || (!T.pcs && !T.sc)) return; gSave('tetkeep', T); }
function tetDraw(cv) {
  const T = TET, ctx = cv.getContext('2d'), c = cv._c, dpr = cv._dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.drawImage(tetGrid(c, dpr), 0, 0, c * 10, c * 20);
  for (let y = 2; y < 22; y++) for (let x = 0; x < 10; x++) { const k = T.g[y][x]; if (k) ctx.drawImage(tetCell(k, c, dpr), x * c, (y - 2) * c, c, c); }
  if (T.clearing) { const k = T.clearing.t / .22; ctx.fillStyle = 'rgba(255,255,255,' + Math.max(0, 1 - k * .6).toFixed(2) + ')'; T.clearing.rows.forEach(y => { if (y >= 2) { const w = c * 10 * (1 - k); ctx.fillRect((c * 10 - w) / 2, (y - 2) * c + c * .5 * k, w, c * (1 - k)); } }); }
  else if (!T.over) {
    const p = T.cur; let gy = p.y; while (!tetHit(p.m, p.x, gy + 1)) gy++;
    ctx.strokeStyle = TC[p.k]; ctx.fillStyle = TC[p.k]; ctx.lineWidth = 2;
    for (let y = 0; y < p.m.length; y++) for (let x = 0; x < p.m.length; x++) if (p.m[y][x] && gy + y >= 2) { zmRR(ctx, (p.x + x) * c + 2.5, (gy + y - 2) * c + 2.5, c - 5, c - 5, c * .18); ctx.globalAlpha = .6; ctx.stroke(); ctx.globalAlpha = .14; ctx.fill(); }
    ctx.globalAlpha = tetGround() ? 1 - Math.min(.35, T.lock / .48 * .35) : 1;
    for (let y = 0; y < p.m.length; y++) for (let x = 0; x < p.m.length; x++) if (p.m[y][x] && p.y + y >= 2) ctx.drawImage(tetCell(p.k, c, dpr), (p.x + x) * c, (p.y + y - 2) * c, c, c); ctx.globalAlpha = 1;
  }
}
const TETC = {};
function tetCell(k, c, dpr) {
  const id = k + c + dpr; if (TETC[id]) return TETC[id];
  const s = zmCan(c * dpr), x = s.getContext('2d'), p = Math.max(1, c * .05), r = Math.max(2, c * .2), g = x.createLinearGradient(0, 0, 0, c), sh = (h, q) => { const n = parseInt(h.slice(1), 16), f = v => gkClamp(Math.round(v + q), 0, 255); return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')'; }; x.scale(dpr, dpr);
  g.addColorStop(0, sh(TC[k], 46)); g.addColorStop(.5, TC[k]); g.addColorStop(1, sh(TC[k], -38)); x.fillStyle = g; zmRR(x, p, p, c - 2 * p, c - 2 * p, r); x.fill();
  if (k === 'G') { x.strokeStyle = 'rgba(20,24,34,.35)'; x.lineWidth = Math.max(1, c * .06); x.beginPath(); x.moveTo(c * .28, c * .3); x.lineTo(c * .5, c * .52); x.lineTo(c * .42, c * .74); x.moveTo(c * .5, c * .52); x.lineTo(c * .72, c * .44); x.stroke(); } else { x.fillStyle = 'rgba(255,255,255,.38)'; zmRR(x, p + c * .14, p + c * .1, c * .5, c * .13, c * .065); x.fill(); }
  return TETC[id] = s;
}
function tetGrid(c, dpr) {
  const cs = getComputedStyle(document.documentElement), bg = cs.getPropertyValue('--soft').trim() || '#20242B', ln = cs.getPropertyValue('--line').trim() || '#2A2E36', id = 'grid' + c + bg + ln; if (TETC[id]) return TETC[id];
  const s = zmCan(c * 10 * dpr, c * 20 * dpr), x = s.getContext('2d'); x.scale(dpr, dpr); x.fillStyle = bg; x.fillRect(0, 0, c * 10, c * 20); x.strokeStyle = ln; x.globalAlpha = .6;
  for (let i = 1; i < 10; i++) { x.beginPath(); x.moveTo(i * c + .5, 0); x.lineTo(i * c + .5, c * 20); x.stroke(); } for (let i = 1; i < 20; i++) { x.beginPath(); x.moveTo(0, i * c + .5); x.lineTo(c * 10, i * c + .5); x.stroke(); } return TETC[id] = s;
}
function tetMini(id, k) {
  const cv = document.getElementById(id); if (!cv || (cv.dataset.k === String(k) + TET.held && cv.width > 1)) return; cv.dataset.k = String(k) + TET.held;
  const dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth || 60, H = cv.clientHeight || 40; cv.width = W * dpr; cv.height = H * dpr;
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); if (!k) return;
  const cells = []; TP[k].forEach((r, y) => r.forEach((v, x) => { if (v) cells.push([x, y]); })); const X = cells.map(q => q[0]), Y = cells.map(q => q[1]), mx = Math.min(...X), my = Math.min(...Y), c = Math.floor(Math.min(W / 4.4, H / 2.6)), ox = (W - (Math.max(...X) - mx + 1) * c) / 2, oy = (H - (Math.max(...Y) - my + 1) * c) / 2;
  ctx.globalAlpha = id === 'thold' && TET.held ? .4 : 1; cells.forEach(([x, y]) => ctx.drawImage(tetCell(k, c, dpr), ox + (x - mx) * c, oy + (y - my) * c, c, c));
}
function tetSide() {
  const T = TET; if (!T) return; const set = (id, v) => { const e = document.getElementById(id); if (e && e.textContent !== String(v)) e.textContent = v; };
  set('tsc', fmtMoney(T.sc)); set('tlv', T.lvl); set('tln', T.mode === 'lv' ? Math.max(0, T.garb) : T.mode === '40' ? Math.max(0, 40 - T.lines) : T.lines); set('ttm', T.mode === 'ch' ? mmss(Math.max(0, 120 - T.t)) : mmss(T.t));
  tetMini('thold', T.hold); [0, 1, 2].forEach(i => tetMini('tn' + i, T.next[i]));
}
function tetLoop(t) {
  const cv = document.getElementById('tcv'), T = TET; if (!cv || route !== 'game') { tetRaf = 0; return; }
  tetRaf = requestAnimationFrame(tetLoop); if (document.hidden) { T.last = 0; return; } const dt = Math.min(.1, T.last ? (t - T.last) / 1000 : 0); T.last = t;
  if (!T.on || T.pause || T.over) { if (T.drawn === T.over) return; T.drawn = T.over; tetDraw(cv); return; } T.drawn = -1;
  if (T.clearing) { T.clearing.t += dt; if (T.clearing.t > .22) tetClearDone(); }
  else {
    T.t += dt; T.acc += dt * 1000; if (T.mode === 'ch' && T.t >= 120) return tetOver(1);
    if (tetGround()) { T.lock += dt; if (T.lock > .48) { gkSnd('drop'); tetLock(); } } else if (T.acc >= tetSpeed()) { T.acc = 0; T.cur.y++; }
  }
  tetDraw(cv); if (!T.sd || t - T.sd > 150) { T.sd = t; tetSide(); }
}
GKM.tet = {
  help: [['Поле', 'Торкання повертає фігуру, рух пальцем веде її, різкий рух униз — скидає, вгору — кладе в запас'], ['Рівні', 'Внизу лежить завал. Зберіть усі його ряди. Чим менше фігур, тим більше зірок'], ['40 ліній', 'Хто швидше збере сорок ліній'], ['Без кінця', 'Швидкість росте кожні десять ліній, а якщо поле майже порожнє — раніше'], ['Очки', 'Чотири ряди разом — тетріс. Кілька зборів поспіль дають комбо']],
  mount: tetMount, hide: () => tetPause(true), leave: () => { tetKeep(); },
  key: e => { if (!TET) return; const m = { ArrowLeft: () => tetMove(-1), ArrowRight: () => tetMove(1), ArrowDown: () => tetSoft(), ArrowUp: () => tetRot(1), z: () => tetRot(-1), x: () => tetRot(1), ' ': () => tetHard(), c: () => tetHold(), p: () => tetPause() }[e.key]; if (m) { e.preventDefault(); m(); } }
};
function tetMount() {
  const a = gkArg(), k = gLoad('tetkeep'), c = gkCh();
  if (a.ch && c.g === 'tet') return tetGo('ch'); if (a.lv) return tetGo('lv', a.lv);
  if (k && k.cur && k.g) { TET = k; TET.last = 0; TET.on = 1; TET.pause = false; tetUi(); tetPause(true); } else tetMenu();
}
function tetMenu() {
  const p = gp('tet'), b40 = gLoad('tet40'); if (!TET || TET.over || !document.getElementById('tcv')) { tetNew('inf'); TET.on = 0; tetUi(); }
  gkOv({ ic: 1, t: 'Тетріс', html: '<div class="gkmd"><button onclick="tetGo(\'inf\')"><b>Без кінця</b><span>' + (p.b ? 'Рекорд ' + fmtMoney(p.b) : 'Грайте на рекорд') + '</span></button><button onclick="tetGo(\'40\')"><b>40 ліній</b><span>' + (b40 ? 'Найкраще ' + mmss(b40) : 'На швидкість') + '</span></button></div>', s: 'Рівень ' + p.lv + ': розберіть завал. Зірок ' + gkStars('tet'), b: [['Грати рівень ' + p.lv, 'tetGo(\'lv\')'], ['Карта рівнів', 'tetMap()']] });
}
function tetMap(n) { if (n === undefined) { tetKeep(); gkMap('tet', TET_CH, 10, 'tetMap'); return; } n ? tetGo('lv', n) : tetMenu(); }
function tetGo(m, n) { gSave('tetkeep', null); tetNew(m, n); TET.on = 1; tetUi(); gkOv(null); gkSay(m === 'lv' ? 'Рівень ' + TET.L.n + ': розберіть ' + TET.L.rows + ' ' + plural(TET.L.rows, 'ряд', 'ряди', 'рядів') : m === 'ch' ? 'Дві хвилини. Однакові фігури для всіх' : m === '40' ? 'Зберіть сорок ліній' : 'Швидкість росте кожні десять ліній', 2600); }
function tetPause(on) { const T = TET; if (!T || T.over || !T.on) return; T.pause = on == null ? !T.pause : on; T.last = 0; if (T.pause) { tetKeep(); gkOv({ t: 'Пауза', s: T.mode === 'lv' ? 'Рівень ' + T.L.n : T.mode === 'inf' ? 'Без кінця · ' + fmtMoney(T.sc) : '', b: [['Продовжити', 'tetPause(false)'], ['Спочатку', 'tetGo(\'' + T.mode + '\'' + (T.L ? ',' + T.L.n : '') + ')'], ['Інший режим', 'tetQuit()']] }); } else gkOv(null); }
function tetQuit() { TET.over = 1; gSave('tetkeep', null); tetMenu(); }
function tetUi() {
  const el = document.getElementById('gm'), T = TET, W = el.clientWidth, side = Math.max(74, Math.round(W * .23)), availH = Math.max(280, innerHeight - 318), c = Math.floor(Math.min((W - side - 10) / 10, availH / 20)), dpr = Math.min(2, devicePixelRatio || 1), h = k => 'style="height:' + Math.round(c * k) + 'px"';
  gkBar('<button onclick="tetPause(true)">Пауза</button>' + (T.ch ? '' : '<button onclick="tetPause(true);tetMap()">Рівні</button>') + '<span class="sc">' + (T.mode === 'lv' ? 'Рівень ' + T.L.n : T.mode === 'ch' ? 'Виклик дня' : T.mode === '40' ? '40 ліній' : 'Без кінця') + '<span>' + (T.mode === 'inf' ? 'рекорд ' + fmtMoney(gp('tet').b) : T.mode === 'lv' ? '★★★ до ' + T.L.par3 + ' фігур' : '') + '</span></span>');
  el.innerHTML = '<div class="tet"><div class="bd" id="tbd" style="width:' + c * 10 + 'px;height:' + c * 20 + 'px"><canvas id="tcv" width="' + c * 10 * dpr + '" height="' + c * 20 * dpr + '" style="width:' + c * 10 + 'px;height:' + c * 20 + 'px"></canvas></div>' +
    '<div class="sd"><button class="bx hold" onclick="tetHold()" aria-label="Запас"><b>Запас</b><canvas id="thold" ' + h(2.1) + '></canvas></button><div class="bx"><b>Далі</b><canvas id="tn0" ' + h(2.1) + '></canvas><canvas id="tn1" ' + h(1.6) + '></canvas><canvas id="tn2" ' + h(1.4) + '></canvas></div>' +
    '<div class="bx"><b>Очки</b><span class="v" id="tsc">0</span></div><div class="bx two"><div><b>' + (T.mode === 'lv' ? 'Завал' : T.mode === '40' ? 'Лишилось' : 'Лінії') + '</b><span class="v" id="tln">0</span></div><div><b>Час</b><span class="v" id="ttm">0:00</span></div></div><div class="bx"><b>Швидкість</b><span class="v" id="tlv">1</span></div></div></div>' +
    '<div class="tpad"><button data-a="l" aria-label="Ліворуч">' + TET_IC('M15 5l-7 7 7 7') + '</button><button data-a="r" aria-label="Праворуч">' + TET_IC('M9 5l7 7-7 7') + '</button><button data-a="d" aria-label="Вниз">' + TET_IC('M5 9l7 7 7-7') + '</button><button data-a="h" aria-label="Скинути вниз">' + TET_IC('M5 5l7 7 7-7M5 12l7 7 7-7') + '</button><button class="y" data-a="rr" aria-label="Повернути">' + TET_IC('M20 11a8 8 0 1 0-2.300 6.200M20 4v7h-7') + '</button></div>';
  const cv = document.getElementById('tcv'); cv._c = c; cv._dpr = dpr; T.drawn = -2;
  const act = { l: () => tetMove(-1), r: () => tetMove(1), d: () => tetSoft(), rr: () => tetRot(1), h: () => tetHard() };
  el.querySelectorAll('.tpad button').forEach(b => { let t1, t2; const a = b.dataset.a, rep = a === 'l' || a === 'r' || a === 'd'; b.addEventListener('pointerdown', e => { e.preventDefault(); act[a](); if (rep) t1 = setTimeout(() => { t2 = setInterval(act[a], a === 'd' ? 36 : 48); }, 165); }); const stop = () => { clearTimeout(t1); clearInterval(t2); }; ['pointerup', 'pointerleave', 'pointercancel'].forEach(x => b.addEventListener(x, stop)); });
  // жести на полі
  const bd = document.getElementById('tbd'); let sx = null, sy, lx, ly, st, moved;
  bd.addEventListener('pointerdown', e => { sx = lx = e.clientX; sy = ly = e.clientY; st = performance.now(); moved = false; try { bd.setPointerCapture(e.pointerId); } catch (x) {} });
  bd.addEventListener('pointermove', e => { if (sx == null || !tetActive()) return; while (e.clientX - lx > c) { tetMove(1); lx += c; moved = true; } while (lx - e.clientX > c) { tetMove(-1); lx -= c; moved = true; } if (performance.now() - st > 180) while (e.clientY - ly > c) { tetSoft(); ly += c; moved = true; } });
  bd.addEventListener('pointerup', e => { if (sx == null) return; const dy = e.clientY - sy, dx = Math.abs(e.clientX - sx), dt = performance.now() - st; sx = null; if (dy > 46 && dt < 240 && dy > dx) tetHard(); else if (dy < -46 && dt < 280 && -dy > dx) tetHold(); else if (!moved && dx < 12 && Math.abs(dy) < 12) tetRot(1); });
  T.last = 0; if (!tetRaf) tetRaf = requestAnimationFrame(tetLoop); tetSide();
}
function TET_IC(d) { return '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; }
// перевірені розклади Косинки (tools/games/deals.js) — не правити вручну
const SOL_DEALS = {"a":[6,7,8,11,13,18,21,32,34,37,38,40,42,43,45,49,51,53,61,71,72,85,86,87,109,118,121,123,134,142,156,157,162,167,168,174,175,176,178,183,185,190,191,192,194,208,225,229,234,235,236,237,245,246,247,253,261,263,267,277,279,283,291,293,295,299,306,310,314,318,320,323,336,344,351,363,368,369,373,375,385,386,395,406,409,416,420,421,427,429,430,431,433,434,442,443,446,452,458,464,467,469,479,488,494,496,498,511,515,517,519,522,527,531,533,534,536,539,543,548],"b":[1,3,9,10,14,20,22,24,25,30,33,44,55,62,65,70,79,93,94,98,100,101,102,107,115,125,130,131,138,139,147,151,152,158,160,161,165,169,170,171,186,195,200,202,212,214,215,216,217,223,224,231,232,239,257,259,262,265,270,276,280,286,287,288,297,300,301,303,304,307,319,324,328,335,337,340,345,346,347,349,353,360,371,393,394,404,412,415,419,424,432,441,444,448,449,453,456,462,466,468,475,476,480,486,487,490,491,497,500,510,513,520,523,524,526,529,532,538,541,547],"c":[4,5,15,26,27,28,35,54,57,58,59,63,64,66,74,76,77,83,84,90,91,95,104,106,111,113,114,120,124,132,135,137,143,144,146,149,154,159,163,164,172,173,177,179,198,210,226,227,228,230,233,238,240,241,244,248,249,252,254,255,264,269,272,275,278,282,284,292,294,302,308,311,312,313,315,326,327,330,333,341,354,357,359,361,366,370,372,376,377,380,387,392,397,403,405,407,411,414,418,439,445,447,450,457,460,470,477,483,484,493,502,504,505,518,521,528,530,537,544,545],"t":[2000,2002,2004,2005,2007,2008,2009,2015,2017,2019,2022,2024,2025,2026,2028,2031,2032,2033,2036,2038,2039,2042,2043,2047,2050,2053,2055,2056,2059,2062,2063,2064,2067,2068,2069,2070,2071,2072,2074,2077,2078,2079,2080,2081,2082,2083,2085,2091,2093,2095,2096,2099,2101,2102,2105,2107,2108,2109,2111,2112,2113,2115,2119,2120,2123,2124,2125,2128,2129,2130,2131,2133,2134,2137,2139,2144,2146,2150,2152,2153,2154,2155,2156,2157,2159,2160,2165,2166,2167,2168,2171,2172,2173,2174,2176,2177,2178,2180,2182,2184,2185,2186,2187,2188,2189,2194,2198,2200,2201,2203]};
// =====================================================================
//  КОСИНКА: роздаємо лише розклади, які точно складаються (SOL_DEALS — перевірив tools/games/deals.js)
// =====================================================================
const SU = ['♠', '♥', '♦', '♣'], RK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
let SOL = null;
const red = c => c.s === 1 || c.s === 2;
function solDeal(seed) { const d = []; for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) d.push({ s: s, r: r, up: false }); shuffle(d, gkRnd('sol' + seed)); const t = []; for (let c = 0; c < 7; c++) { t.push([]); for (let k = 0; k <= c; k++) t[c].push(d.pop()); t[c][c].up = true; } return { stock: d, waste: [], f: [[], [], [], []], t: t }; }
// який розклад дати: слабшому — простіший, сильному — складніший; нещодавні не повторюємо
function solPick(three) { const p = gp('sol'), L = three ? SOL_DEALS.t : p.sk < -.5 ? SOL_DEALS.a : p.sk < 3 ? SOL_DEALS.b : SOL_DEALS.c, used = gLoad('solu') || [], F = L.filter(x => used.indexOf(x) < 0), s = (F.length ? F : L)[Math.floor(Math.random() * (F.length || L.length))]; gSave('solu', used.concat(s).slice(-80)); return s; }
function solNew(o) {
  o = o || {}; const th = o.c ? 0 : o.n !== undefined ? o.th : gLoad('sol3') ? 1 : 0; let n = o.n; if (o.c) { const r = gkRnd('solch' + o.c); n = SOL_DEALS.b[Math.floor(r() * SOL_DEALS.b.length)]; } else if (n === undefined) n = solPick(th);
  SOL = Object.assign(solDeal(n), { n: n, th: th, c: o.c || '', hist: [], moves: 0, t0: 0, hint: 0, won: false, v: 2 }); solKeep();
}
function solKeep() { if (!SOL || SOL.won) return; const o = Object.assign({}, SOL); o.hist = SOL.hist.slice(-25); gSave('sol', o); }
function solSnap() { SOL.hist.push(JSON.stringify([SOL.stock, SOL.waste, SOL.f, SOL.t])); if (SOL.hist.length > 120) SOL.hist.shift(); }
function solUndo() { if (!SOL.hist.length || SOL.won) return; const o = JSON.parse(SOL.hist.pop()); [SOL.stock, SOL.waste, SOL.f, SOL.t] = o; SOL.moves++; haptic('sel'); gkSnd('tick'); solKeep(); solDraw(); }
function canF(c) { for (let i = 0; i < 4; i++) { const f = SOL.f[i], top = f[f.length - 1]; if (top && top.s === c.s && top.r === c.r - 1) return i; } return c.r === 1 ? SOL.f.findIndex(f => !f.length) : -1; }
function canT(c, col) { const t = SOL.t[col], top = t[t.length - 1]; return top ? (top.up && red(top) !== red(c) && top.r === c.r + 1) : c.r === 13; }
function solFlip() { SOL.t.forEach(col => { const top = col[col.length - 1]; if (top && !top.up) { top.up = true; gkSnd('flip'); } }); }
function solSrc(k) { const [z, a, b] = k.split(',').map((x, i) => i ? +x : x); if (z === 'w') return SOL.waste.length ? { z, src: SOL.waste, seq: [SOL.waste[SOL.waste.length - 1]] } : null; if (z === 'f') { const f = SOL.f[a]; return f.length ? { z, a, src: f, seq: [f[f.length - 1]] } : null; } if (z === 't') { const c = SOL.t[a]; return c[b] && c[b].up ? { z, a, b, src: c, seq: c.slice(b) } : null; } return null; }
function solStock() { if (SOL.won) return; if (!SOL.stock.length && !SOL.waste.length) return; solSnap(); if (SOL.stock.length) { for (let i = 0; i < (SOL.th ? 3 : 1) && SOL.stock.length; i++) { const c = SOL.stock.pop(); c.up = true; SOL.waste.push(c); } } else { SOL.stock = SOL.waste.reverse().map(c => (c.up = false, c)); SOL.waste = []; } haptic('sel'); gkSnd('flip'); solAfter(); }
function solMove(S, to, i) { solSnap(); S.src.splice(S.src.length - S.seq.length, S.seq.length); (to === 'f' ? SOL.f[i] : SOL.t[i]).push(...S.seq); haptic('soft'); gkSnd(to === 'f' ? 'pop' : 'hit', to === 'f' ? Math.min(8, S.seq[0].r >> 1) : 0); solAfter(); }
// торкання карти: найкращий хід (база → стовпчик)
function solTap(k) {
  if (SOL.won) return; if (k[0] === 's') return solStock(); const S = solSrc(k); if (!S) return; const c = S.seq[0];
  if (S.seq.length === 1 && S.z !== 'f') { const i = canF(c); if (i >= 0) return solMove(S, 'f', i); }
  for (const i of [0, 1, 2, 3, 4, 5, 6].filter(i => !(S.z === 't' && i === S.a)).sort((x, y) => (SOL.t[y].length ? 1 : 0) - (SOL.t[x].length ? 1 : 0))) { if (!SOL.t[i].length && S.z === 't' && S.b === 0) continue; if (canT(c, i)) return solMove(S, 't', i); }
  haptic('err'); solNudge(k);
}
function solNudge(k) { const el = document.querySelector('.cd[data-k="' + k + '"]'); if (el && el.animate) el.animate([{ transform: 'none' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], 260); }
function solAfter() {
  SOL.moves++; solFlip();
  if (SOL.f.every(f => f.length === 13)) { SOL.won = true; gSave('sol', null); solDraw(); return solDone(); }
  solKeep(); solDraw();
}
// корисні ходи — для підказки й щоб чесно сказати «ходів більше немає»
function solHints() {
  const H = [], T = SOL.t, W = SOL.waste[SOL.waste.length - 1], top = i => T[i][T[i].length - 1];
  for (let i = 0; i < 7; i++) if (top(i) && canF(top(i)) >= 0) H.push(['t,' + i + ',' + (T[i].length - 1), 9]);
  if (W && canF(W) >= 0) H.push(['w,0,0', 8]);
  for (let i = 0; i < 7; i++) { const b = T[i].findIndex(c => c.up); if (b < 0) continue; for (let j = 0; j < 7; j++) if (i !== j && canT(T[i][b], j) && !(b === 0 && !T[j].length)) { H.push(['t,' + i + ',' + b, b ? 7 : 5]); break; } }
  if (W) for (let j = 0; j < 7; j++) if (canT(W, j)) { H.push(['w,0,0', 6]); break; }
  return H.sort((a, b) => b[1] - a[1]);
}
function solHint() {
  const H = solHints(); SOL.hint++; if (H.length) { const q = document.querySelector('.cd[data-k="' + H[0][0] + '"]'); if (q) { q.classList.add('hl'); setTimeout(() => q.classList.remove('hl'), 1600); } haptic('sel'); return; }
  if (solDeckUse()) { const s = document.querySelector('.stk'); if (s) { s.classList.add('hl'); setTimeout(() => s.classList.remove('hl'), 1600); } gkSay('Гортайте колоду: там є потрібна карта'); } else solStuck();
}
function solDeckUse() { const A = SOL.stock.concat(SOL.waste); return A.some(c => canF(c) >= 0 || [0, 1, 2, 3, 4, 5, 6].some(j => canT(c, j))); }
function solStuck() { gkOv({ t: 'Ходів не видно', s: 'Поверніться на кілька ходів назад: цей розклад точно складається', b: [['Назад на 5 ходів', 'gkOv(null);for(let i=0;i<5;i++)solUndo()'], ['Почати розклад спочатку', 'solAgain()'], ['Інший розклад', 'solGive()']] }); }
function solAgain() { gkOv(null); const o = { n: SOL.n, th: SOL.th, c: SOL.c }; solNew(o); solDraw(); }
// новий розклад замість недограного — чесна невдача, складність трохи спадає
function solGive() { const S = SOL; if (S && !S.won && S.moves > 25 && !S.c) gkEnd('sol', { w: 0, sec: S.t0, q: -.35, s: S.moves }); gkOv(null); gMsg(''); solNew(); solDraw(); }
function solDone() {
  const S = SOL, st = S.hint ? (S.moves <= 175 ? 2 : 1) : S.moves <= (S.th ? 155 : 135) ? 3 : S.moves <= 175 ? 2 : 1, bt = gLoad('solbest'), rec = !bt || S.moves < bt; if (rec) gSave('solbest', S.moves);
  const pr = gkEnd('sol', { w: 1, st: st, sec: S.t0, s: S.moves, q: S.c ? undefined : st === 3 ? .7 : st === 2 ? .45 : .25, c: S.c, cs: S.c ? Math.max(1, 1e6 - S.moves * 1000 - Math.min(999, Math.round(S.t0))) : 0 });
  gkSnd('win'); haptic('ok'); solFall();
  setTimeout(() => { if (SOL !== S || route !== 'game') return; gkParty(50); gkOv({ st: S.c ? undefined : st, t: S.c ? 'Виклик пройдено' : rec && bt ? 'Найкоротша партія' : 'Розклад складено', big: S.moves + ' ' + plural(S.moves, 'хід', 'ходи', 'ходів'), s: S.c ? '' : S.hint ? 'З підказками — до двох зірок' : st < 3 ? 'Для ' + (st < 2 ? 'другої зірки — до 175 ходів' : 'третьої — до ' + (S.th ? 155 : 135) + ' ходів') : '', rows: [[mmss(S.t0), 'час'], [gp('sol').b, 'складено'], [bt || S.moves, 'рекорд ходів']], b: S.c ? [['Ще раз', 'solAgain()'], ['До ігор', 'back()']] : [['Новий розклад', 'gkOv(null);solNew();solDraw()'], ['До ігор', 'back()']] }); gkGain(pr, 'sol', S.c); }, 1100);
}
function solFall() { if (ZM_CALM) return; document.querySelectorAll('#gm .cd').forEach((n, i) => { if (n.animate) n.animate([{ transform: 'none' }, { transform: 'translateY(-26px)' }, { transform: 'none' }], { duration: 520, delay: i * 70, easing: 'cubic-bezier(.3,.7,.3,1)' }); }); }
function solAuto() { const step = () => { if (!SOL || SOL.won || route !== 'game') return; const H = solHints().filter(h => h[1] >= 8); if (H.length) { solTap(H[0][0]); setTimeout(step, 70); } else if (SOL.stock.length || SOL.waste.length) { solStock(); setTimeout(step, 50); } }; step(); }
function solCanAuto() { return !SOL.won && SOL.t.every(col => col.every(c => c.up)) && SOL.f.some(f => f.length) && (!SOL.th || !SOL.stock.length); }
function cardHtml(c, x, y, w, h, k, fs) {
  const p = ' style="left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px;--fs:' + fs + 'px" data-k="' + k + '" data-id="' + c.s + '-' + c.r + '"';
  return c.up ? '<div class="cd' + (red(c) ? ' red' : '') + '"' + p + '><span class="rk">' + RK[c.r] + '</span><span class="su">' + SU[c.s] + '</span><span class="bg">' + SU[c.s] + '</span></div>' : '<div class="cd dn"' + p + '></div>';
}
function solDraw(noAn) {
  const el = document.getElementById('gm'); if (!el) return; const S = SOL, W = el.clientWidth, gap = 5, w = Math.floor((W - gap * 6) / 7), h = Math.round(w * 1.42), fs = Math.max(12, Math.round(w * .34)), X = i => i * (w + gap), box = (x, y) => 'left:' + x + 'px;top:' + y + 'px;width:' + w + 'px;height:' + h + 'px';
  let H = '<button class="slot stk" style="' + box(0, 0) + '" data-k="s" aria-label="Колода, карт ' + S.stock.length + '">' + (S.stock.length ? '' : '↻') + '</button>';
  if (S.stock.length) H += '<div class="cd dn stk" style="' + box(0, 0) + '" data-k="s"><em>' + S.stock.length + '</em></div>';
  H += '<div class="slot" style="' + box(X(1), 0) + '"></div>'; const sh = S.waste.slice(S.th ? -3 : -2), of = S.th ? Math.round(w * .34) : 0; sh.forEach((c, i) => { H += cardHtml(c, X(1) + i * of, 0, w, h, i === sh.length - 1 ? 'w,0,0' : '-', fs); });
  for (let i = 0; i < 4; i++) { const f = S.f[i]; H += '<div class="slot" style="' + box(X(3 + i), 0) + '">A</div>'; if (f.length > 1) H += cardHtml(f[f.length - 2], X(3 + i), 0, w, h, '-', fs); if (f.length) H += cardHtml(f[f.length - 1], X(3 + i), 0, w, h, 'f,' + i + ',0', fs); }
  const y0 = h + 14, maxH = Math.max(innerHeight - 250 - y0, h * 3); let tall = y0 + h; SOL.X = { w, h, gap, y0 };
  S.t.forEach((col, ci) => {
    H += '<div class="slot" style="' + box(X(ci), y0) + '">K</div>'; const ups = col.filter(c => c.up).length, dn = col.length - ups; let u = Math.round(h * .31), d = Math.round(h * .13); const need = dn * d + Math.max(0, ups - 1) * u + h; if (need > maxH && ups > 1) u = Math.max(Math.round(h * .19), Math.floor((maxH - h - dn * d) / (ups - 1)));
    let y = y0; col.forEach((c, i) => { H += cardHtml(c, X(ci), y, w, h, 't,' + ci + ',' + i, fs); tall = Math.max(tall, y + h); y += c.up ? u : d; });
  });
  const was = {}; el.querySelectorAll('.cd[data-id]').forEach(n => { const q = n._d || [0, 0]; was[n.dataset.id] = [n.offsetLeft + q[0], n.offsetTop + q[1], n.classList.contains('dn')]; });
  el.innerHTML = '<div class="sol" style="height:' + (tall + 8) + 'px">' + H + '</div><div class="gmt"><button onclick="solUndo()"' + (S.hist.length && !S.won ? '' : ' disabled') + '>' + SOL_UN + '<span>Назад</span></button><button onclick="solHint()"' + (S.won ? ' disabled' : '') + '>' + MS_LT + '<span>Підказка</span></button>' + (solCanAuto() ? '<button class="on" onclick="solAuto()"><span>Завершити</span></button>' : '') + '</div>';
  if (!noAn && !ZM_CALM) el.querySelectorAll('.cd[data-id]').forEach(n => { const b = was[n.dataset.id]; if (!b || !n.animate) return; const dx = b[0] - n.offsetLeft, dy = b[1] - n.offsetTop, flip = b[2] && !n.classList.contains('dn'); if (dx || dy) { n.style.zIndex = 5; n.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 210, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => { n.style.zIndex = ''; }; } else if (flip) n.animate([{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 200, easing: 'ease-out' }); });
  gkBar((S.c ? '<button onclick="solAgain()">Спочатку</button>' : '<button onclick="solMenu()">Новий</button>') + '<span class="sc">' + S.moves + ' ' + plural(S.moves, 'хід', 'ходи', 'ходів') + '<span>' + (S.c ? 'виклик дня' : '№ ' + S.n + (S.th ? ' · по 3' : '')) + ' · <i id="solt">' + mmss(S.t0) + '</i></span></span>');
}
const SOL_UN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5L3.500 9.500 8 14"/><path d="M4 9.500h10a6 6 0 0 1 0 12h-3"/></svg>';
function solMenu() { const th = gLoad('sol3') ? 1 : 0; gkOv({ ic: 2, t: 'Новий розклад', s: 'Кожен розклад точно складається', html: '<div class="gkseg" role="group" aria-label="Скільки карт відкривати">' + [[0, 'По одній карті'], [1, 'По три карти']].map(x => '<button aria-pressed="' + (x[0] === th) + '" onclick="gSave(\'sol3\',' + x[0] + ');solMenu()">' + x[1] + '</button>').join('') + '</div>', b: [['Роздати', 'solGive()'], ['Цей спочатку', 'solAgain()'], ['Повернутися', 'gkOv(null)']] }); }
setInterval(() => { if (SOL && !SOL.won && SOL.moves && route === 'game' && ui.game === 'sol' && !document.hidden && !document.querySelector('.gkov.on')) { SOL.t0++; const e = document.getElementById('solt'); if (e) e.textContent = mmss(SOL.t0); if (SOL.t0 % 15 === 0) solKeep(); } }, 1000);
// перетягування карт (торкання теж працює)
function solDrag(el) {
  let D = null;
  el.addEventListener('pointerdown', e => { const c = e.target.closest('[data-k]'); if (!c || e.button) return; const k = c.dataset.k; D = { k: k, x: e.clientX, y: e.clientY, on: 0 }; const S = k[0] === 's' || k === '-' ? null : solSrc(k); if (S && !SOL.won) { D.S = S; D.E = S.seq.map(q => el.querySelector('.cd[data-id="' + q.s + '-' + q.r + '"]')); } });
  addEventListener('pointermove', e => { if (!D || !D.S || !D.E[0] || !D.E[0].isConnected) return; const dx = e.clientX - D.x, dy = e.clientY - D.y; if (!D.on && Math.hypot(dx, dy) < 7) return; if (!D.on) { D.on = 1; haptic('sel'); D.E.forEach((n, i) => { n.style.zIndex = 50 + i; n.classList.add('lift'); }); } D.dx = dx; D.dy = dy; D.E.forEach(n => { n.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; n._d = [dx, dy]; }); });
  const up = e => {
    if (!D) return; const d = D; D = null; if (!d.on) { if (e.type === 'pointerup' && d.k !== '-' && e.target.closest && el.contains(e.target)) solTap(d.k); return; }
    const X = SOL.X, n = d.E[0], cx = n.offsetLeft + d.dx + X.w / 2, cy = n.offsetTop + d.dy + X.h / 2, col = gkClamp(Math.floor(cx / (X.w + X.gap)), 0, 6), c = d.S.seq[0]; let ok = 0;
    if (cy < X.y0 - 4 && col >= 2 && d.S.seq.length === 1 && d.S.z !== 'f') { const i = canF(c); if (i >= 0) { ok = 1; solMove(d.S, 'f', i); } }
    else { const C = [col, cx % (X.w + X.gap) > X.w / 2 ? col + 1 : col - 1].filter(i => i >= 0 && i < 7 && !(d.S.z === 't' && d.S.a === i)); for (const i of C) if (canT(c, i)) { ok = 1; solMove(d.S, 't', i); break; } }
    if (!ok) { haptic('warn'); solDraw(); }
  };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
  el.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.k) solTap(e.target.dataset.k); });
}
GKM.sol = {
  help: [['Ціль', 'Зібрати чотири масті від туза до короля вгорі праворуч'], ['Хід', 'Торкніться карти — вона сама стане на місце. Або перетягніть, куди хочете'], ['Стовпчики', 'Кладіть на одиницю нижче й іншого кольору. На порожнє місце — лише короля'], ['Розклади', 'Усі перевірені: кожен можна скласти. Не виходить — поверніться назад'], ['Зірки', 'Менше ходів — більше зірок. Підказка знімає третю']],
  mount: el => { const a = gkArg(), c = gkCh(), k = gLoad('sol'); if (!el._drag) { el._drag = 1; solDrag(el); } if (a.ch && c.g === 'sol') solNew({ c: c.day }); else if (k && k.v === 2 && !k.c && k.t) SOL = k; else solNew(); solDraw(1); if (SOL.moves) gkSay('Продовжуємо з того самого місця'); },
  hide: solKeep, leave: solKeep
};
// =====================================================================
//  САПЕР: поле завжди розвʼязується логікою, без вгадування (перевіряє msSolve під час створення)
// =====================================================================
const MS_CH = [['Подвірʼя', 'Маленькі поля'], ['Сквер', 'Поля більші'], ['Паркінг', 'Мін густіше'], ['Будмайданчик', 'Великі поля'], ['Полігон', 'Для майстрів']];
let MS = null;
function msLv(n, sk) {
  const t = n <= 4 ? [8, 8, 7] : n <= 10 ? [8, 10, 11] : n <= 18 ? [9, 11, 15] : n <= 28 ? [9, 13, 20] : n <= 40 ? [10, 14, 26] : [10, 15, 30];
  const d = gkClamp((t[2] + (n % 5) * .6) * (1 + sk * .045), 5, t[0] * t[1] * .215); return { n: n, w: t[0], h: t[1], m: Math.round(d) };
}
function msAround(i, w, h) { const r = Math.floor(i / w), c = i % w, o = []; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const R = r + y, C = c + x; if ((x || y) && R >= 0 && R < h && C >= 0 && C < w) o.push(R * w + C); } return o; }
// розвʼязувач: прості правила + порівняння сусідніх чисел + лічильник мін. Повертає { ok, safe, mine }
function msSolve(M, w, h, mines, open, nb) {
  const N = w * h, O = open.slice(), F = new Uint8Array(N), num = i => M.n[i]; let left = mines;
  const op = i => { const st = [i]; while (st.length) { const k = st.pop(); if (O[k] || F[k]) continue; O[k] = 1; if (!M.m[k] && !num(k)) nb[k].forEach(j => { if (!O[j]) st.push(j); }); } };
  for (;;) {
    let ch = 0; const S = [];
    for (let i = 0; i < N; i++) if (O[i] && num(i) && !M.m[i]) { const u = []; let f = 0; for (const j of nb[i]) if (F[j]) f++; else if (!O[j]) u.push(j); if (!u.length) continue; const r = num(i) - f; if (r === 0) { u.forEach(op); ch = 1; } else if (r === u.length) { u.forEach(j => { if (!F[j]) { F[j] = 1; left--; } }); ch = 1; } else S.push([u, r]); }
    if (ch) continue;
    for (let a = 0; a < S.length && !ch; a++) for (let b = 0; b < S.length; b++) { if (a === b) continue; const A = S[a], B = S[b]; if (Math.abs(A[0][0] - B[0][0]) > w * 4) continue; const only = B[0].filter(x => A[0].indexOf(x) < 0); if (!only.length || only.length === B[0].length) continue; const com = B[0].length - only.length, d = B[1] - A[1]; if (com === A[0].length && d === 0) { only.forEach(op); ch = 1; break; } if (d === only.length) { only.forEach(j => { if (!F[j]) { F[j] = 1; left--; } }); ch = 1; break; } }
    if (ch) continue;
    const un = []; for (let i = 0; i < N; i++) if (!O[i] && !F[i]) un.push(i); if (!un.length) return true; if (left === 0) { un.forEach(op); return true; } if (left === un.length) return true;
    return false;
  }
}
function msGen(L, first, rnd) {
  const N = L.w * L.h, nb = Array.from({ length: N }, (_, i) => msAround(i, L.w, L.h)), safe = new Set([first].concat(nb[first])), pool = []; for (let i = 0; i < N; i++) if (!safe.has(i)) pool.push(i);
  const t0 = Date.now(); let m = L.m, M;
  for (let k = 0; ; k++) {
    const P = shuffle(pool.slice(), rnd).slice(0, m); M = { m: new Uint8Array(N), n: new Uint8Array(N) }; P.forEach(i => { M.m[i] = 1; }); for (let i = 0; i < N; i++) M.n[i] = nb[i].reduce((s, j) => s + M.m[j], 0);
    const o = new Uint8Array(N), st = [first]; while (st.length) { const q = st.pop(); if (o[q]) continue; o[q] = 1; if (!M.n[q]) nb[q].forEach(j => { if (!o[j]) st.push(j); }); }
    if (msSolve(M, L.w, L.h, m, o, nb)) break; if (k && k % 120 === 0) m--;   // занадто густо — на одну міну менше (однаково для всіх у виклику дня)
  }
  return { M: M, nb: nb, mines: m, ms: Date.now() - t0 };
}
// 3BV — скільки «розумних» натискань потребує поле; від нього рахуємо час на зірки
function ms3bv(G, w, h) { const N = w * h, s = new Uint8Array(N); let k = 0; for (let i = 0; i < N; i++) if (!G.M.m[i] && !G.M.n[i] && !s[i]) { k++; const st = [i]; while (st.length) { const q = st.pop(); if (s[q]) continue; s[q] = 1; if (!G.M.n[q]) G.nb[q].forEach(j => st.push(j)); } } for (let i = 0; i < N; i++) if (!G.M.m[i] && !s[i]) k++; return k; }
function msNew(n, c) {
  const p = gp('ms'), L = c ? { n: 0, w: 9, h: 12, m: 20 } : msLv(n || p.lv, p.sk);
  MS = { L: L, c: c || '', o: Array(L.w * L.h).fill(0), f: Array(L.w * L.h).fill(0), t: 0, on: 0, over: 0, flag: 0, hint: 0, sh: !c && p.ls >= 2 ? 1 : 0, mines: L.m };
  if (c) msStart(L.w * 5 + 4);   // у виклику дня перша клітинка вже відкрита — умови однакові
}
function msStart(i) { const S = MS, G = msGen(S.L, i, S.c ? gkRnd('ms' + S.c) : Math.random); S.M = { m: Array.from(G.M.m), n: Array.from(G.M.n) }; S.nb = G.nb; S.mines = G.mines; const b = ms3bv(G, S.L.w, S.L.h); S.t3 = Math.round(b * 1.9 + 12); S.t2 = Math.round(b * 3.6 + 25); S.on = 1; msOpen(i); }
function msOpen(i) { const S = MS, st = [i]; while (st.length) { const k = st.pop(); if (S.o[k] || S.f[k]) continue; S.o[k] = 1; if (!S.M.n[k] && !S.M.m[k]) S.nb[k].forEach(j => { if (!S.o[j]) st.push(j); }); } }
function msTap(i, flag) {
  const S = MS; if (S.over || S.pz) return;
  if (!S.on) { if (flag) return; msStart(i); gkSnd('flip'); haptic('soft'); return msAfter(); }
  if (S.o[i]) {   // відкрита цифра: прапорців досить — відкриваємо решту сусідів
    const N = S.nb[i], f = N.filter(j => S.f[j]).length, u = N.filter(j => !S.o[j] && !S.f[j]); if (!S.M.n[i] || !u.length) return;
    if (f === S.M.n[i]) { const bad = u.find(j => S.M.m[j]); if (bad !== undefined) return msBoom(bad); u.forEach(msOpen); gkSnd('flip'); haptic('mid'); return msAfter(); }
    if (u.length + f === S.M.n[i]) { u.forEach(j => { S.f[j] = 1; }); haptic('sel'); return msAfter(); } haptic('warn'); return;
  }
  if (flag || S.flag) { S.f[i] = S.f[i] ? 0 : 1; haptic('sel'); gkSnd('tick'); return msAfter(); }
  if (S.f[i]) return; if (S.M.m[i]) return msBoom(i);
  msOpen(i); haptic('soft'); gkSnd('flip'); msAfter();
}
function msBoom(i) {
  const S = MS; if (S.sh) { S.sh = 0; S.f[i] = 1; haptic('warn'); gkSnd('back'); gkSay('Щит урятував: тут міна'); return msAfter(); }
  S.boom = i; S.over = 1; haptic('err'); gkSnd('boom'); msDone(0);
}
function msAfter() { const S = MS; if (S.on && S.o.every((o, k) => o || S.M.m[k])) { S.over = 2; msDone(1); } else msKeep(); msDraw(); }
function msKeep() { const S = MS; if (S && S.on && !S.over && !S.c) { const o = Object.assign({}, S); delete o.nb; gSave('mskeep', o); } }
function msHint() {
  const S = MS; if (!S.on || S.over) return gkSay('Спершу відкрийте будь-яку клітинку');
  // підказуємо те, що можна вивести логікою: спершу безпечну клітинку біля відкритих
  let pick = -1; for (let i = 0; i < S.o.length && pick < 0; i++) if (!S.o[i] && !S.M.m[i] && !S.f[i] && S.nb[i].some(j => S.o[j])) { const A = S.nb[i].filter(j => S.o[j]); if (A.some(j => S.nb[j].filter(k => S.M.m[k]).every(k => S.nb[j].indexOf(k) >= 0) && S.nb[j].filter(k => !S.o[k] && !S.M.m[k]).length <= 2)) pick = i; }
  if (pick < 0) pick = S.o.findIndex((o, i) => !o && !S.M.m[i] && !S.f[i] && S.nb[i].some(j => S.o[j])); const wrong = S.f.findIndex((f, i) => f && !S.M.m[i]);
  S.hint++; if (wrong >= 0) { S.f[wrong] = 0; gkSay('Тут міни немає, прапорець прибрали'); pick = wrong; } else gkSay('Ця клітинка безпечна'); msOpen(pick); haptic('ok'); msAfter(); const e = document.querySelector('.gms [data-i="' + pick + '"]'); if (e) e.classList.add('hl');
}
function msDone(w) {
  const S = MS; gSave('mskeep', null); const L = S.L, p = gp('ms'), st = w ? (S.hint ? 1 : S.t <= S.t3 ? 3 : S.t <= S.t2 ? 2 : 1) : 0, opn = S.o.filter(Boolean).length / (L.w * L.h - S.mines);
  const q = w ? (S.hint ? 0 : S.t <= S.t3 ? .8 : S.t <= S.t2 ? .4 : .1) : opn > .6 ? -.3 : -.7, pr = w || opn > .15 ? gkEnd('ms', { w: w, st: st, lv: L.n, sec: S.t, q: q, c: w ? S.c : '', cs: w && S.c ? Math.max(1, Math.round(1e6 - S.t * 10 - S.hint * 300)) : 0, m: S.c ? 'ch' : 'lv' }) : Promise.resolve(null);
  if (w) { gkSnd('win'); haptic('ok'); }
  setTimeout(() => { if (MS !== S || route !== 'game') return; if (w) gkParty(40);
    const rows = [[mmss(S.t), 'час'], [S.mines, plural(S.mines, 'міна', 'міни', 'мін')], [S.hint, 'підказок']];
    gkOv(w ? { st: S.c ? undefined : st, t: S.c ? 'Виклик пройдено' : 'Поле чисте', s: S.c ? (S.hint ? 'Кожна підказка додає 30 секунд' : '') : S.hint && st < 3 ? 'З підказкою — одна зірка' : st < 3 ? 'Для ' + (st < 2 ? 'другої зірки — до ' + mmss(S.t2) : 'третьої зірки — до ' + mmss(S.t3)) : '', rows: rows, b: S.c ? [['Ще раз', 'msGo(0,1)'], ['До ігор', 'back()']] : [['Далі', 'msGo(' + (L.n + 1) + ')'], ['Ще раз', 'msGo(' + L.n + ')']] }
      : { t: 'Бум!', s: 'Відкрито ' + Math.round(opn * 100) + '% поля' + (!S.c && p.ls >= 2 ? '<br>У наступній спробі буде щит: одна помилка пробачається' : ''), rows: rows, b: [['Ще раз', 'msGo(' + L.n + (S.c ? ',1' : '') + ')']].concat(S.c ? [['До ігор', 'back()']] : p.ls >= 4 && L.n === p.lv ? [['Пропустити рівень', 'msSkip()']] : [['Карта рівнів', 'msMap()']]) });
    gkGain(pr, 'ms', w ? S.c : '');
  }, w ? 500 : 1100); msDraw();
}
function msSkip() { const p = gp('ms'); p.lv++; p.ls = 0; gkSave(); msGo(p.lv); }
function msGo(n, c) { gkOv(null); gMsg(''); msNew(n, c ? gkCh().day : ''); gSave('mskeep', null); msUi(); }
function msMap(n) { if (n === undefined) { msKeep(); gkMap('ms', MS_CH, 10, 'msMap'); return; } n ? msGo(n) : MS && !MS.over && MS.on ? msUi() : msGo(gp('ms').lv); }
GKM.ms = {
  help: [['Ціль', 'Відкрийте всі клітинки без мін. Цифра показує, скільки мін поруч'], ['Прапорець', 'Утримуйте клітинку або ввімкніть режим прапорців'], ['Швидке відкриття', 'Торкніться цифри, коли всі її міни позначені, — решта сусідів відкриється'], ['Без вгадування', 'Кожне поле перевірене: його можна пройти самою логікою'], ['Зірки', 'За швидкість. З підказкою — одна зірка']],
  mount: () => { const a = gkArg(), k = gLoad('mskeep'); if (a.ch && gkCh().g === 'ms') return msGo(0, 1); if (a.lv) return msGo(a.lv); if (k && k.on && k.M) { MS = k; MS.nb = MS.o.map((_, i) => msAround(i, k.L.w, k.L.h)); msUi(); gkSay('Продовжуємо з того самого місця'); } else msGo(gp('ms').lv); },
  hide: msKeep, leave: msKeep
};
setInterval(() => { const S = MS; if (!S || route !== 'game' || ui.game !== 'ms' || document.hidden || !S.on || S.over || document.querySelector('.gkov.on, .gkmap') || !document.querySelector('.gms')) return; S.t++; const e = document.getElementById('mst'); if (e) e.textContent = mmss(S.t); if (S.t % 10 === 0) msKeep(); }, 1000);
function msUi() {
  const S = MS, L = S.L, el = document.getElementById('gm'), W = el.clientWidth, H = innerHeight - 236, c = Math.floor(Math.min((W - 12) / L.w, H / L.h, 44));
  el.innerHTML = '<div class="gms" style="grid-template-columns:repeat(' + L.w + ',' + c + 'px);--c:' + c + 'px">' + S.o.map((_, i) => '<button data-i="' + i + '"></button>').join('') + '</div><div class="gmt"><button id="msfl" onclick="MS.flag=MS.flag?0:1;haptic(\'sel\');msDraw()">' + MS_FL + '<span>Прапорці</span></button><button onclick="msHint()">' + MS_LT + '<span>Підказка</span></button></div>';
  const B = el.firstChild; let t = null, lp = 0, sx, sy;
  B.addEventListener('pointerdown', e => { const b = e.target.closest('[data-i]'); if (!b) return; lp = 0; sx = e.clientX; sy = e.clientY; clearTimeout(t); t = setTimeout(() => { lp = 1; msTap(+b.dataset.i, 1); }, 320); });
  B.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - sx, e.clientY - sy) > 14) clearTimeout(t); });
  B.addEventListener('pointerup', () => clearTimeout(t)); B.addEventListener('pointercancel', () => { clearTimeout(t); lp = 1; });
  B.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b && !lp) msTap(+b.dataset.i); lp = 0; }); B.addEventListener('contextmenu', e => e.preventDefault());
  msDraw(); if (!S.on) gkSay('Почніть із будь-якої клітинки', 4000);
}
const MS_FL = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 21V4" stroke="currentColor" stroke-width="2.400" stroke-linecap="round"/><path d="M7 4.500h11l-3 4 3 4H7z" fill="#E5484D"/></svg>', MS_MN = '<svg viewBox="0 0 24 24" aria-hidden="true"><g stroke="currentColor" stroke-width="2.200" stroke-linecap="round"><path d="M12 3v18M3 12h18M5.600 5.600l12.800 12.800M18.400 5.600L5.600 18.400"/></g><circle cx="12" cy="12" r="6" fill="currentColor"/><circle cx="10" cy="10" r="1.700" fill="#fff" opacity=".8"/></svg>', MS_LT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.500 10.900c.6.5.9 1.100.9 1.800h5.200c0-.7.3-1.300.9-1.800A6 6 0 0 0 12 3z"/></svg>';
function msDraw() {
  const S = MS, B = document.querySelectorAll('.gms button'); if (!B.length) return;
  S.o.forEach((o, i) => { const m = S.M && S.M.m[i], n = S.M ? S.M.n[i] : 0, sh = S.over && m && !S.f[i], k = o ? 'o' + (n ? ' c' + n : '') : S.boom === i ? 'bm' : sh ? (S.over === 2 ? 'f' : 'mn') : S.f[i] ? (S.over === 1 && !m ? 'f wr' : 'f') : '', h = o ? (n || '') : S.boom === i || (sh && S.over === 1) ? MS_MN : S.f[i] || sh ? MS_FL : ''; if (B[i].className !== k) B[i].className = k; if (B[i]._h !== h) { B[i]._h = h; B[i].innerHTML = h; B[i].setAttribute('aria-label', (Math.floor(i / S.L.w) + 1) + ' ряд, ' + (i % S.L.w + 1) + ': ' + (o ? (n ? 'поруч мін ' + n : 'порожньо') : S.f[i] ? 'прапорець' : 'закрито')); } });
  const f = document.getElementById('msfl'); if (f) { f.className = S.flag ? 'on' : ''; f.setAttribute('aria-pressed', !!S.flag); }
  gkBar((S.c ? '' : '<button onclick="msMap()">Рівні</button>') + '<button onclick="msGo(' + S.L.n + (S.c ? ',1' : '') + ')">Спочатку</button>' + (S.sh ? '<span class="gksh">Щит</span>' : '') + '<span class="sc"><i id="mst">' + mmss(S.t) + '</i><span>' + (S.c ? 'виклик · ' : 'рівень ' + S.L.n + ' · ') + 'мін ' + Math.max(0, S.mines - S.f.filter(Boolean).length) + '</span></span>');
}
// =====================================================================
//  ХРЕСТИКИ-НУЛИКИ: двадцять суперників. 3×3 → чотири в ряд на 6×6 → пʼять у ряд на 9×9. Або вдвох на одному телефоні
// =====================================================================
const TT_R = [['Мурчик', '🐱'], ['Барні', '🐶'], ['Соля', '🎒'], ['Голуб з даху', '🕊️'], ['Курʼєр Вася', '🛵'], ['Бариста Ліна', '☕'], ['Сусід із дрилем', '🛠️'], ['Тренер Макс', '🏋️'], ['Ліфтер Степан', '🛗'], ['Консьєржка Галина', '🔑'],
  ['Електрик Юра', '⚡'], ['Садівниця Оля', '🌿'], ['Перукар Марко', '✂️'], ['Програміст Ілля', '💻'], ['Лікарка Ніна', '🩺'], ['Капітан', '⛵'], ['Математик Ада', '📐'], ['Архітектор', '📏'], ['Шахіст Арон', '♟️'], ['Домовик', '🏠']];
let TT = null;
function ttLv(n, sk) { const s = n <= 4 ? 3 : n <= 10 ? 6 : 9, k = n <= 4 ? 3 : n <= 10 ? 4 : 5, a = n <= 4 ? .22 + n * .09 : n <= 10 ? .25 + (n - 5) * .09 : .32 + Math.min(1, (n - 11) / 9) * .6; return { n: n, s: s, k: k, str: gkClamp(a + sk * .05, .05, 1) }; }
function ttLine(b, s, k, i) { const v = b[i], r = Math.floor(i / s), c = i % s; for (const [dy, dx] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { const L = [i]; for (const d of [1, -1]) for (let q = 1; q < s; q++) { const y = r + dy * q * d, x = c + dx * q * d; if (y < 0 || x < 0 || y >= s || x >= s || b[y * s + x] !== v) break; L.push(y * s + x); } if (L.length >= k) return L; } return null; }
// наскільки хід у клітинку i корисний для v: рахуємо всі відрізки довжиною k, де ще можна зібрати ряд
const TT_W = [1, 12, 130, 1500, 20000, 1e6];
function ttVal(b, s, k, i, v) {
  const r = Math.floor(i / s), c = i % s; let t = 0;
  for (const [dy, dx] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { let open = 0; for (let o = 0; o < k; o++) { let n = 0, ok = 1; for (let q = 0; q < k; q++) { const y = r + dy * (q - o), x = c + dx * (q - o); if (y < 0 || x < 0 || y >= s || x >= s) { ok = 0; break; } const w = y * s + x; if (w === i) continue; if (b[w] === v) n++; else if (b[w]) { ok = 0; break; } } if (ok) { if (n === k - 1) return 1e6; t += TT_W[n + (5 - k)] * (n ? 1 : .3); if (n === k - 2) open++; } } if (open > 1) t += TT_W[3] * 4; }
  return t;
}
function ttMini(b, me) { for (let i = 0; i < 9; i++) if (b[i] && ttLine(b, 3, 3, i)) return b[i] === 'o' ? 10 : -10; if (b.every(Boolean)) return 0; const S = []; b.forEach((v, i) => { if (!v) { b[i] = me; S.push(ttMini(b, me === 'o' ? 'x' : 'o')); b[i] = ''; } }); return me === 'o' ? Math.max(...S) : Math.min(...S); }
// хід суперника: сила str (0…1) — як часто бачить загрози й наскільки точно обирає
function ttThink(b, s, k, str) {
  const free = []; b.forEach((v, i) => { if (!v) free.push(i); }); if (!free.length) return -1;
  if (s === 3) { if (Math.random() > str + .12) { const w = free.find(i => ttVal(b, 3, 3, i, 'o') >= 1e6); if (w !== undefined && Math.random() < .7) return w; return free[Math.floor(Math.random() * free.length)]; } let best = -99, P = []; free.forEach(i => { b[i] = 'o'; const v = ttMini(b, 'x'); b[i] = ''; if (v > best) { best = v; P = [i]; } else if (v === best) P.push(i); }); return P[Math.floor(Math.random() * P.length)]; }
  if (free.length === b.length) { const m = s >> 1; return m * s + m; }
  const near = free.filter(i => { const r = Math.floor(i / s), c = i % s; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const R = r + y, C = c + x; if (R >= 0 && C >= 0 && R < s && C < s && b[R * s + C]) return true; } return false; });
  const see = Math.random() < .45 + str * .6, noise = (1 - str) * .9, sc = (B, i, v) => ttVal(B, s, k, i, v), o = v => v === 'o' ? 'x' : 'o';
  let L = near.map(i => { const a = sc(b, i, 'o'), d = sc(b, i, 'x'); return [a >= 1e6 ? 1e9 : (a * 1.08 + (see || d < TT_W[3] ? d : d * .02)) * (1 - Math.random() * noise), i]; }).sort((a, b) => b[0] - a[0]);
  if (L[0][0] >= 1e9 || str < .55) return L[0][1];
  // сильні дивляться на хід уперед: чим відповість людина
  return L.slice(0, 7).map(([v, i]) => { b[i] = 'o'; let w = 0, t = 0, n = 0; for (const j of near) if (j !== i && !b[j]) { w = Math.max(w, sc(b, j, 'x')); const q = sc(b, j, 'o'); if (q >= 1e6) n++; t = Math.max(t, Math.min(q, 2e4)); } b[i] = ''; return [v + (n > 1 && w < 1e6 ? 5e5 : 0) + t * .35 - w * .6, i]; }).sort((a, b) => b[0] - a[0])[0][1];
}
function ttNew(n, duo) { const p = gp('ttt'), L = duo ? { n: 0, s: duo, k: duo === 3 ? 3 : duo === 6 ? 4 : 5, str: 0 } : ttLv(n || p.lv, p.sk), f = gLoad('ttf') ? 0 : 1; gSave('ttf', f); TT = { L: L, duo: duo ? 1 : 0, b: Array(L.s * L.s).fill(''), turn: 'x', me: 'x', H: [], t: 0, un: 1, over: 0, line: [] }; if (!duo && !f) ttBot(); gkOv(null); ttDraw(); gkSay(duo ? 'Ходить ✕' : f ? 'Ви починаєте. Потрібно ' + L.k + ' в ряд' : TT_R[(L.n - 1) % 20][0] + ' починає. Потрібно ' + L.k + ' в ряд', 3000); }
function ttPut(i, v) { const T = TT; T.b[i] = v; T.H.push(i); T.last = i; const L = ttLine(T.b, T.L.s, T.L.k, i); if (L) { T.line = L; T.over = v; } else if (T.b.every(Boolean)) T.over = '='; }
function ttBot() { const T = TT, i = ttThink(T.b, T.L.s, T.L.k, T.L.str); if (i >= 0) ttPut(i, 'o'); }
function ttTap(i) {
  const T = TT; if (T.over || T.b[i] || T.wait) return; if (T.duo) { ttPut(i, T.turn); T.turn = T.turn === 'x' ? 'o' : 'x'; haptic('sel'); gkSnd('tick'); ttDraw(); if (T.over) ttDone(); else gkSay('Ходить ' + (T.turn === 'x' ? '✕' : '○'), 9e5); return; }
  ttPut(i, 'x'); haptic('sel'); gkSnd('tick'); ttDraw(); if (T.over) return ttDone(); T.wait = 1;
  setTimeout(() => { if (TT !== T) return; T.wait = 0; ttBot(); gkSnd('hit'); haptic('soft'); ttDraw(); if (T.over) ttDone(); }, 260 + Math.random() * 240);
}
function ttUndo() { const T = TT; if (T.over || T.wait || T.H.length < 2 || (!T.duo && !T.un)) return; for (let k = 0; k < (T.duo ? 1 : 2); k++) T.b[T.H.pop()] = ''; T.last = T.H[T.H.length - 1]; if (T.duo) T.turn = T.turn === 'x' ? 'o' : 'x'; else T.un--; haptic('sel'); ttDraw(); }
function ttDone() {
  const T = TT, L = T.L, w = T.over === 'x', r = TT_R[(L.n - 1) % 20] || [], p = gp('ttt'); if (T.duo) { gkSnd('win'); haptic('ok'); setTimeout(() => { if (TT === T && route === 'game') gkOv({ ic: 4, t: T.over === '=' ? 'Нічия' : 'Перемогли ' + (T.over === 'x' ? 'хрестики' : 'нулики'), b: [['Ще раз', 'ttNew(0,' + L.s + ')'], ['Суперники', 'ttMenu()']] }); }, 900); return; }
  const was = p.lv; let pr = Promise.resolve(null); gkSnd(w ? 'win' : T.over === '=' ? 'back' : 'lose'); haptic(w ? 'ok' : 'warn');
  if (T.over === '=') pr = gkPush({ g: 'ttt', w: 0, lv: L.n, sec: T.t, b: p.b }); else { pr = gkEnd('ttt', { w: w ? 1 : 0, lv: L.n, sec: T.t, q: w ? (T.H.length < L.s * L.k * .7 ? .8 : .45) : -.6 }); if (w && L.n === p.lv) { p.lv++; gkSave(); } }
  setTimeout(() => { if (TT !== T || route !== 'game') return; const nx = TT_R[L.n % 20]; if (w) gkParty(36);
    gkOv(w ? { t: 'Перемога', html: ttFace(r), s: r[0] + ' тисне вам руку' + (was === L.n ? '<br>Далі — ' + nx[0] : ''), b: [['Далі', 'ttNew(' + (L.n + 1) + ')'], ['Ще раз', 'ttNew(' + L.n + ')']] }
      : { t: T.over === '=' ? 'Нічия' : r[0] + ' виграє', html: ttFace(r), s: T.over === '=' ? 'Щоб пройти далі, потрібна перемога' : p.ls >= 2 ? 'Наступного разу буде трохи поступливішим' : 'Зверніть увагу на ' + (L.s > 3 ? 'відкриті з двох боків ряди' : 'кути й центр'), b: [['Реванш', 'ttNew(' + L.n + ')'], p.ls >= 4 && L.n === p.lv ? ['Пропустити', 'gp(\'ttt\').lv++;gp(\'ttt\').ls=0;gkSave();ttNew()'] : ['Суперники', 'ttMenu()']] }); gkGain(pr, 'ttt'); }, 1000);
}
function ttFace(r) { return '<div class="gtf" aria-hidden="true">' + r[1] + '</div>'; }
function ttDraw() {
  const el = document.getElementById('gm'), T = TT, L = T.L; if (!el) return; const B = el.querySelector('.gtt'); if (!B || B.dataset.s !== String(L.s)) { const W = el.clientWidth, c = Math.floor(Math.min((W - (L.s - 1) * (L.s > 3 ? 3 : 8)) / L.s, (innerHeight - 250) / L.s, 112)); el.innerHTML = '<div class="gtt s' + L.s + '" data-s="' + L.s + '" style="grid-template-columns:repeat(' + L.s + ',' + c + 'px);--c:' + c + 'px">' + T.b.map((_, i) => '<button onclick="ttTap(' + i + ')"></button>').join('') + '</div><div class="gmt" id="ttm"></div>'; }
  el.querySelectorAll('.gtt button').forEach((n, i) => { const v = T.b[i], k = (v || '') + (T.line.indexOf(i) >= 0 ? ' w' : T.last === i ? ' l' : ''); if (n.className !== k) n.className = k; if (n._v !== v) { n._v = v; n.innerHTML = v === 'x' ? TT_X : v === 'o' ? TT_O : ''; n.setAttribute('aria-label', 'Клітинка ' + (i + 1) + (v ? ', ' + (v === 'x' ? 'хрестик' : 'нулик') : '')); } });
  const r = TT_R[(L.n - 1) % 20]; gkBar('<button onclick="ttMenu()">' + (T.duo ? 'Меню' : 'Суперники') + '</button><span class="sc">' + (T.duo ? 'Гра вдвох' : r[1] + ' ' + r[0]) + '<span>' + (T.duo ? '' : L.n + ' з 20 · ') + L.k + ' в ряд</span></span>');
  document.getElementById('ttm').innerHTML = '<button onclick="ttUndo()"' + (T.over || T.H.length < 2 || (!T.duo && !T.un) ? ' disabled' : '') + '>' + SOL_UN + '<span>Повернути хід' + (T.duo ? '' : T.un ? ' (1)' : '') + '</span></button><button onclick="ttNew(' + (T.duo ? '0,' + L.s : L.n) + ')"><span>Спочатку</span></button>';
}
const TT_X = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M10 10L30 30M30 10L10 30" pathLength="1" stroke="currentColor" stroke-width="6" stroke-linecap="round" fill="none"/></svg>', TT_O = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="11" pathLength="1" stroke="currentColor" stroke-width="6" stroke-linecap="round" fill="none"/></svg>';
function ttMenu() {
  const p = gp('ttt'); gMsg(''); gkOv({ ic: 4, t: 'Суперники', html: '<div class="gtr">' + TT_R.map((r, i) => { const n = i + 1, ok = n <= p.lv; return '<button class="' + (n < p.lv ? 'on' : n === p.lv ? 'cur' : '') + '"' + (ok ? '' : ' disabled') + ' onclick="ttNew(' + n + ')" aria-label="' + (ok ? r[0] : 'Закрито') + '"><i>' + (ok ? r[1] : n) + '</i></button>'; }).join('') + '</div><p class="gkn">Удвох на одному телефоні</p><div class="gkseg">' + [[3, '3×3'], [6, '6×6'], [9, '9×9']].map(x => '<button onclick="ttNew(0,' + x[0] + ')">' + x[1] + '</button>').join('') + '</div>', b: [[p.lv > 20 ? 'Реванш із Домовиком' : 'Грати: ' + TT_R[Math.min(19, p.lv - 1)][0], 'ttNew(' + Math.min(p.lv, 999) + ')']].concat(TT && !TT.over ? [['Повернутися', 'gkOv(null)']] : []) });
}
setInterval(() => { if (TT && !TT.over && route === 'game' && ui.game === 'ttt' && !document.hidden) TT.t++; }, 1000);
GKM.ttt = {
  help: [['Ціль', 'Зберіть свої позначки в ряд: три на малому полі, чотири на 6×6, пʼять на 9×9'], ['Суперники', 'Кожен наступний сильніший. Щоб пройти далі, переможіть'], ['Сила суперника', 'Трохи підлаштовується під вас'], ['Повернути хід', 'Один раз за партію'], ['Удвох', 'Грайте на одному телефоні по черзі']],
  mount: () => { gkArg(); if (TT && !TT.over) ttDraw(); else { ttNew(); } }
};
// =====================================================================
//  ІГРИ ДЛЯ КОМПАНІЇ: Еліас і Шпигун — один телефон по колу
// =====================================================================
const W_ALIAS = ('кавун яблуко банан вишня полуниця морква картопля цибуля часник борщ вареники сало хліб сир молоко ковбаса торт морозиво шоколад кава чай сік ' +
  'кіт собака кінь корова свиня коза вівця курка півень качка гуска лисиця вовк ведмідь заєць білка їжак миша жаба риба акула кит дельфін пінгвін слон жираф лев тигр мавпа крокодил змія черепаха метелик бджола павук комар ' +
  'стіл стілець ліжко шафа диван дзеркало подушка ковдра лампа телевізор холодильник пралька праска пилосос чайник сковорідка каструля ложка виделка ніж тарілка чашка відро віник ' +
  'телефон комп\'ютер ноутбук планшет навушники зарядка батарейка павербанк генератор ліхтарик свічка годинник будильник камера фотоапарат мікрофон гітара скрипка барабан піаніно ' +
  'автобус тролейбус трамвай метро таксі велосипед самокат мотоцикл літак гелікоптер корабель човен потяг ракета світлофор міст тунель дорога ліфт сходи під\'їзд балкон дах вікно двері ключ замок домофон ' +
  'лікар вчитель кухар пожежник поліцейський водій пілот космонавт художник співак актор футболіст програміст будівельник перукар продавець листоноша фермер ' +
  'футбол баскетбол теніс шахи шашки лижі ковзани сноуборд басейн стадіон медаль кубок суддя ' +
  'зима весна літо осінь сніг дощ веселка блискавка грім туман вітер сонце місяць зірка хмара море річка озеро гора ліс поле пустеля острів вулкан печера водоспад ' +
  'Різдво ялинка подарунок кутя колядка вертеп Великдень писанка вишиванка бандура калина соняшник пшениця ' +
  'парасолька окуляри капелюх шапка шарф рукавиці куртка пальто светр джинси сукня спідниця краватка черевики кросівки тапочки рюкзак гаманець валіза ' +
  'книжка зошит олівець ручка ґумка лінійка рюкзак глобус карта школа університет бібліотека музей театр кінотеатр цирк зоопарк лікарня аптека пошта банк магазин ринок кафе ресторан парк пляж ' +
  'дракон русалка відьма привид робот інопланетянин супергерой принцеса лицар пірат скарб корона чарівник казка мультфільм серіал новини реклама селфі лайк').split(' ').filter(Boolean);
const W_LIFE0 = ['спати', 'плавати', 'танцювати', 'бігати', 'стрибати на скакалці', 'плакати', 'сміятися', 'їсти суп', 'чистити зуби', 'митися в душі', 'читати книжку', 'грати на гітарі', 'фотографувати', 'дзвонити по телефону',
  'кататися на велосипеді', 'рибалити', 'ловити метелика', 'кидати сніжки', 'ліпити сніговика', 'пекти пиріг', 'пити гарячу каву', 'варити борщ', 'мити посуд', 'прасувати', 'пилососити', 'забивати цвях', 'фарбувати стіну',
  'садити квіти', 'їхати в ліфті', 'шукати ключі', 'заряджати телефон', 'чекати на автобус', 'кіт', 'собака', 'курка', 'жаба', 'мавпа', 'слон', 'кенгуру', 'пінгвін', 'змія', 'краб', 'комар', 'павук', 'ведмідь', 'зайчик',
  'гітара', 'піаніно', 'барабан', 'парасолька', 'ножиці', 'праска', 'телевізор', 'годинник', 'дзеркало', 'ліхтарик', 'футбол', 'теніс', 'бокс', 'плавання', 'лижі'];
const W_LIFE = ['застрягти в ліфті', 'вмикати генератор', 'раптово зникло світло', 'повітряна тривога', 'сусід свердлить', 'зустріч ОСББ', 'черга за водою', 'фехтування', 'серфінг', 'йога', 'балет', 'диригент', 'фокусник',
  'жонглер', 'клоун', 'мім', 'стоматолог', 'перукар', 'офіціант', 'бармен', 'зубний біль', 'гикавка', 'морська хвороба', 'перше побачення', 'весілля', 'день народження', 'новосілля', 'похід у гори', 'ставити намет',
  'вогнище', 'шашлик', 'робити селфі', 'відеодзвінок', 'забув пароль від Wi-Fi', 'колядувати', 'наряджати ялинку', 'феєрверк', 'чистити мандарин', 'загубив пульт', 'спізнився на потяг', 'тиснява в метро', 'йти по льоду',
  'розбудити кота', 'кіт скинув чашку', 'бджола в кімнаті', 'миша на кухні', 'пральна машина танцює', 'носити валізу сходами', 'дивитися фільм жахів', 'перемога в лотереї', 'королева', 'пірат', 'робот', 'зомбі', 'русалка'];
const W_HARD = ('совість дружба свобода гордість заздрість терпіння натхнення мрія таємниця вдача випадковість обіцянка компроміс ввічливість ностальгія інтуїція гумор іронія характер авторитет репутація традиція звичка досвід мудрість ' +
  'бюджет відсоток знижка дефіцит інфляція договір гарантія кредит податок аудит кворум протокол статут голосування повноваження більшість субсидія тариф лічильник енергозбереження ' +
  'алгоритм пароль хмара вірус оновлення підписка спам сповіщення штрихкод нейромережа посилання резервна_копія режим_польоту ' +
  'гравітація атом інерція еволюція фотосинтез магніт орбіта телескоп мікроскоп експеримент гіпотеза рівняння перспектива пропорція симетрія горизонт екватор меридіан клімат ' +
  'метафора рима епілог псевдонім антракт дебют прелюдія дует акорд ритм натюрморт ескіз афіша прем\'єра репетиція ' +
  'чемність_сусіда черга_в_ліфт тиша_після_десятої спільний_двір генеральне_прибирання запасні_ключі загублений_пульт понеділок дедлайн відпустка відрядження ремонт переїзд новосілля ювілей').split(' ').map(w => w.replace(/_/g, ' '));
const W_SPY = ['Ліфт', 'Під\'їзд у блекаут', 'Укриття', 'Збори ОСББ', 'Кафе', 'Супермаркет', 'Аптека', 'Лікарня', 'Школа', 'Університет', 'Поліція', 'Пошта', 'Банк', 'Кінотеатр', 'Театр', 'Цирк', 'Зоопарк', 'Музей',
  'Стадіон', 'Спортзал', 'Басейн', 'Пляж', 'Гори', 'Ліс', 'Кемпінг', 'Потяг', 'Літак', 'Корабель', 'Метро', 'Таксі', 'Аеропорт', 'Вокзал', 'Перукарня', 'Ресторан', 'Весілля', 'День народження', 'Новорічна вечірка',
  'Космічна станція', 'Підводний човен', 'Піратський корабель', 'Замок', 'Ферма', 'Риболовля', 'Будівництво', 'Автомийка', 'Нічний клуб', 'Бібліотека', 'Ринок', 'Зимовий курорт', 'Дача'];
let PS = {};
function beep(f, d) { try { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const ac = beep.ac || (beep.ac = new A()); acGo(ac); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f || 880; g.gain.setValueAtTime(.12, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + (d || .18)); o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + (d || .18)); } catch (e) {} }
function pEl() { return document.getElementById('gm'); }
function pBar(h) { const b = document.getElementById('gbar'); if (b) b.innerHTML = h || ''; }
function pTimer(sec, onTick, onEnd) {
  clearInterval(PS.tm); PS.left = sec; PS.end = Date.now() + sec * 1000;
  PS.tm = setInterval(() => {
    if (!pEl() || route !== 'game') { clearInterval(PS.tm); return; }
    const l = Math.max(0, Math.ceil((PS.end - Date.now()) / 1000));
    if (l !== PS.left) { PS.left = l; if (l <= 5 && l > 0) { beep(660, .08); haptic('sel'); } onTick && onTick(l); }
    if (l <= 0) { clearInterval(PS.tm); beep(440, .5); haptic('warn'); onEnd && onEnd(); }
  }, 200);
}
function pick(arr, used) { const free = arr.filter(w => !used.has(w)); const src = free.length ? free : (used.clear(), arr); const w = src[Math.floor(Math.random() * src.length)]; used.add(w); return w; }
function segH(name, opts, cur) { return '<div class="pseg">' + opts.map(o => '<button class="' + (String(o[0]) === String(cur) ? 'on' : '') + '" onclick="' + name + '(' + JSON.stringify(o[0]).replace(/"/g, '&quot;') + ')">' + o[1] + '</button>').join('') + '</div>'; }

// ---------- ЕЛІАС ----------
const AL = { cfg: (gLoad('alcfg') || { teams: 2, time: 60, goal: 30, pen: 1, lvl: 'easy' }), st: null, used: new Set() };
function alMount() { if (AL.st && AL.st.phase === 'play' && !(PS.end > Date.now())) AL.st.phase = 'turn'; AL.st ? alDraw() : alSetup(); }
function alSet(k, v) { AL.cfg[k] = v; gSave('alcfg', AL.cfg); alSetup(); }
function alSetup() {
  const c = AL.cfg; pBar('');
  pEl().innerHTML = '<div class="pset"><div class="pcard pg-al" style="min-height:150px"><div class="w">Еліас</div><div class="sub">Пояснюйте слова своїй команді, не називаючи їх. Хто вгадає більше — виграє.</div></div>' +
    '<div class="rw"><b>Слова</b>' + segH('alL', [['easy', 'прості'], ['life', 'побут'], ['hard', 'складні'], ['mix', 'усі']], c.lvl || 'easy') + '</div>' +
    '<div class="rw"><b>Команд</b>' + segH('alT', [[2, '2'], [3, '3'], [4, '4']], c.teams) + '</div>' +
    '<div class="rw"><b>Час ходу</b>' + segH('alTi', [[30, '30с'], [60, '60с'], [90, '90с']], c.time) + '</div>' +
    '<div class="rw"><b>До перемоги</b>' + segH('alG', [[20, '20'], [30, '30'], [50, '50']], c.goal) + '</div>' +
    '<div class="rw"><b>Штраф за пропуск</b>' + segH('alP', [[1, 'так'], [0, 'ні']], c.pen) + '</div>' +
    '<button class="pbig y" onclick="alStart()">Почати гру</button></div>';
}
function alL(v) { alSet('lvl', v); }
function alWord() { const l = AL.cfg.lvl || 'easy', A = { easy: W_ALIAS, life: W_LIFE0.concat(W_LIFE), hard: W_HARD }; return pick(l === 'mix' ? A.easy.concat(A.life, A.hard) : A[l] || A.easy, AL.used); }
function alT(v) { alSet('teams', v); } function alTi(v) { alSet('time', v); } function alG(v) { alSet('goal', v); } function alP(v) { alSet('pen', v); }
const TEAM_N = ['Котики', 'Їжаки', 'Совенята', 'Бобри'];
function alStart() { AL.st = { sc: Array(AL.cfg.teams).fill(0), turn: 0, moves: 0, phase: 'turn', words: [] }; alDraw(); }
function alTeams() { return '<div class="pteams">' + AL.st.sc.map((v, i) => '<div class="pteam' + (i === AL.st.turn ? ' cur' : '') + '"><span>' + TEAM_N[i] + '</span><span class="n">' + v + '</span></div>').join('') + '</div>'; }
function alDraw() {
  const S = AL.st, el = pEl(); if (!el) return;
  pBar('<button onclick="AL.st=null;clearInterval(PS.tm);alSetup()">Нова гра</button><span class="sc">' + AL.cfg.goal + '<span>очок до перемоги</span></span>');
  if (S.phase === 'turn') el.innerHTML = '<div class="pty">' + alTeams() + '<div class="pcard pg-al in"><div class="h">Хід команди</div><div class="w">' + TEAM_N[S.turn] + '</div><div class="sub">Хтось один пояснює, решта команди вгадує. ' + AL.cfg.time + ' секунд.</div></div><button class="pbig y" onclick="alGo()">Поїхали!</button></div>';
  else if (S.phase === 'play') {
    el.innerHTML = '<div class="pty"><div class="ptm"><span class="t" id="ptt">' + PS.left + '</span></div><div class="pcard pg-al in" id="pc"><div class="h">' + TEAM_N[S.turn] + ' · ' + S.words.filter(w => w[1]).length + ' вгадано</div><div class="w">' + esc(S.word) + '</div></div>' +
      '<div class="pbt"><button class="n" onclick="alAns(0)">✕ Пропуск</button><button class="y" onclick="alAns(1)">✓ Вгадали</button></div><div class="pnote">Свайп вгору — вгадали, вниз — пропуск</div></div>';
    const pc = document.getElementById('pc'); let y0 = null;
    pc.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
    pc.addEventListener('touchend', e => { if (y0 == null) return; const dy = e.changedTouches[0].clientY - y0; y0 = null; if (dy < -60) alAns(1); else if (dy > 60) alAns(0); });
  } else if (S.phase === 'last') el.innerHTML = '<div class="pty"><div class="pcard pg-al in"><div class="h">Час вийшов · останнє слово</div><div class="w">' + esc(S.word) + '</div><div class="sub">Встигли вгадати?</div></div><div class="pbt"><button class="n" onclick="alLast(0)">Ні</button><button class="y" onclick="alLast(1)">Так</button></div></div>';
  else if (S.phase === 'sum') {
    const pts = S.words.reduce((t, w) => t + (w[1] ? 1 : (AL.cfg.pen ? -1 : 0)), 0);
    el.innerHTML = '<div class="pty"><div class="pcard pg-al" style="min-height:120px"><div class="h">' + TEAM_N[S.turn] + '</div><div class="w">' + (pts > 0 ? '+' : '') + pts + '</div><div class="sub">Торкніться слова, щоб виправити</div></div>' +
      '<div class="pwl">' + (S.words.length ? S.words.map((w, i) => '<button onclick="AL.st.words[' + i + '][1]=!AL.st.words[' + i + '][1];alDraw()"><span>' + esc(w[0]) + '</span><i class="' + (w[1] ? 'y">✓' : 'n">✕') + '</i></button>').join('') : '<div class="pnote" style="padding:12px">Жодного слова</div>') + '</div>' +
      '<button class="pbig y" onclick="alNext(' + pts + ')">Зарахувати ' + (pts > 0 ? '+' : '') + pts + '</button></div>';
  } else if (S.phase === 'win') {
    const mx = Math.max(...S.sc), w = S.sc.indexOf(mx);
    el.innerHTML = '<div class="pty"><div class="pcard pg-al in"><div class="h">Перемога!</div><div class="w">' + TEAM_N[w] + '</div><div class="sub">' + mx + ' очок</div></div>' + alTeams() + '<button class="pbig y" onclick="alStart()">Ще раз</button></div>';
  }
}
function alGo() { const S = AL.st; S.words = []; S.word = alWord(); S.phase = 'play'; haptic('mid'); beep(880, .12);
  pTimer(AL.cfg.time, l => { const t = document.getElementById('ptt'); if (t) { t.textContent = l; t.classList.toggle('lo', l <= 10); } }, () => { S.phase = 'last'; alDraw(); }); PS.left = AL.cfg.time; alDraw(); }
function alAns(ok) { const S = AL.st; if (S.phase !== 'play') return; S.words.push([S.word, !!ok]); haptic(ok ? 'soft' : 'sel'); S.word = alWord();
  const pc = document.getElementById('pc'); if (pc) { pc.querySelector('.w').textContent = S.word; pc.querySelector('.h').textContent = TEAM_N[S.turn] + ' · ' + S.words.filter(w => w[1]).length + ' вгадано'; pc.className = 'pcard pg-al ' + (ok ? 'ok' : 'no'); } }
function alLast(ok) { const S = AL.st; S.words.push([S.word, !!ok]); S.phase = 'sum'; alDraw(); }
function alNext(pts) {
  const S = AL.st; S.sc[S.turn] = Math.max(0, S.sc[S.turn] + pts); S.moves++;
  const n = S.sc.length, roundDone = S.moves % n === 0;
  if (roundDone && Math.max(...S.sc) >= AL.cfg.goal && S.sc.filter(v => v === Math.max(...S.sc)).length === 1) { S.phase = 'win'; gWin('Перемога команди ' + TEAM_N[S.sc.indexOf(Math.max(...S.sc))] + '!'); alDraw(); return; }
  S.turn = (S.turn + 1) % n; S.phase = 'turn'; alDraw();
}

// ---------- ШПИГУН ----------
const SP_ASK = ['Як часто ви тут буваєте?', 'Що тут найгучніше?', 'Чим тут пахне?', 'У що ви тут одягнені?', 'Чи можна прийти сюди з дитиною?', 'Скільки тут зазвичай людей?', 'Що ви тут робите руками?', 'Тут зазвичай холодно чи тепло?', 'Скільки коштує сюди потрапити?', 'Що буде, якщо тут зникне світло?'];
const SP = { cfg: (gLoad('spcfg') || { n: 5, spies: 1, min: 6 }), st: null };
function spMount() { SP.st ? spDraw() : spSetup(); }
function spSet(k, v) { SP.cfg[k] = v; if (SP.cfg.spies >= SP.cfg.n - 1) SP.cfg.spies = 1; gSave('spcfg', SP.cfg); spSetup(); }
function spN(v) { spSet('n', v); } function spS(v) { spSet('spies', v); } function spM(v) { spSet('min', v); }
function spSetup() {
  const c = SP.cfg; pBar('');
  pEl().innerHTML = '<div class="pset"><div class="pcard pg-sp" style="min-height:150px"><div class="w">Шпигун</div><div class="sub">Усі знають місце, крім шпигуна. Ставте одне одному питання і знайдіть його — а шпигун має вгадати місце.</div></div>' +
    '<div class="rw"><b>Гравців</b><div style="display:flex;align-items:center;gap:10px"><button class="iconbtn" style="width:36px;height:36px" onclick="spN(Math.max(3,SP.cfg.n-1))">−</button><b style="min-width:22px;text-align:center;font-size:18px">' + c.n + '</b><button class="iconbtn" style="width:36px;height:36px" onclick="spN(Math.min(12,SP.cfg.n+1))">+</button></div></div>' +
    '<div class="rw"><b>Шпигунів</b>' + segH('spS', [[1, '1'], [2, '2']], c.spies) + '</div>' +
    '<div class="rw"><b>Час обговорення</b>' + segH('spM', [[4, '4 хв'], [6, '6 хв'], [8, '8 хв']], c.min) + '</div>' +
    '<button class="pbig y" onclick="spStart()">Роздати ролі</button></div>';
}
function spStart() {
  const n = SP.cfg.n, sp = new Set(); while (sp.size < SP.cfg.spies) sp.add(Math.floor(Math.random() * n));
  SP.st = { loc: W_SPY[Math.floor(Math.random() * W_SPY.length)], spies: sp, i: 0, show: false, phase: 'deal', first: 1 + Math.floor(Math.random() * n), ask: SP_ASK[Math.floor(Math.random() * SP_ASK.length)] }; spDraw();
}
function spDraw() {
  const S = SP.st, el = pEl(); if (!el) return;
  pBar('<button onclick="clearInterval(PS.tm);SP.st=null;spSetup()">Нова гра</button><span class="sc">' + SP.cfg.n + '<span>гравців</span></span>');
  if (S.phase === 'deal') {
    if (!S.show) el.innerHTML = '<div class="pty"><div class="pcard pg-sp in"><div class="h">Гравець ' + (S.i + 1) + ' з ' + SP.cfg.n + '</div><div class="w">🕶️</div><div class="sub">Візьміть телефон так, щоб ніхто не бачив</div></div><button class="pbig y" onclick="SP.st.show=true;haptic(\'mid\');spDraw()">Подивитись роль</button></div>';
    else { const spy = S.spies.has(S.i);
      el.innerHTML = '<div class="pty"><div class="pcard ' + (spy ? 'pg-dr' : 'pg-sp') + ' in"><div class="h">' + (spy ? 'Ваша роль' : 'Локація') + '</div><div class="w">' + (spy ? '🕵️ Ви — шпигун' : esc(S.loc)) + '</div><div class="sub">' + (spy ? 'Слухайте питання і спробуйте вгадати місце' : 'Не кажіть назву прямо — шпигун слухає') + '</div></div>' +
        '<button class="pbig" onclick="spNextP()">' + (S.i + 1 < SP.cfg.n ? 'Сховати і передати далі' : 'Сховати · усі готові') + '</button></div>'; }
  } else if (S.phase === 'talk') el.innerHTML = '<div class="pty"><div class="ptm"><span class="t' + (PS.left <= 30 ? ' lo' : '') + '" id="ptt">' + mmss(PS.left) + '</span></div><div class="pcard pg-sp" style="min-height:190px"><div class="h">Обговорення</div><div class="w">Хто шпигун?</div><div class="sub">Починає гравець ' + S.first + '. Приклад питання: «' + esc(S.ask) + '»</div></div><details class="gkd"><summary>Усі місця гри</summary><div>' + W_SPY.map(esc).join(' · ') + '</div></details><button class="pbig y" onclick="clearInterval(PS.tm);SP.st.phase=\'reveal\';spDraw()">Відкрити відповідь</button></div>';
  else el.innerHTML = '<div class="pty"><div class="pcard pg-sp in"><div class="h">Локація</div><div class="w">' + esc(S.loc) + '</div><div class="sub">' + (SP.cfg.spies > 1 ? 'Шпигуни — гравці ' : 'Шпигун — гравець ') + [...S.spies].map(x => x + 1).sort((a, b) => a - b).join(' і ') + '</div></div><button class="pbig y" onclick="spStart()">Нова роздача</button></div>';
}
function spNextP() { const S = SP.st; S.show = false; S.i++; if (S.i >= SP.cfg.n) { S.phase = 'talk'; PS.left = SP.cfg.min * 60; beep(880, .12);
  pTimer(SP.cfg.min * 60, l => { const t = document.getElementById('ptt'); if (t) { t.textContent = mmss(l); t.classList.toggle('lo', l <= 30); } }, () => { haptic('err'); }); } haptic('sel'); spDraw(); }

GKM.alias = { help: [['Ціль', 'Команда вгадує слова, які пояснює один гравець. Не можна називати саме слово й однокореневі'], ['Хід', 'Свайп угору — вгадали, вниз — пропуск. Після ходу можна виправити'], ['Перемога', 'Хто першим набере потрібні очки після рівної кількості ходів']], mount: alMount };
GKM.spy = { help: [['Ролі', 'Передавайте телефон по колу: усі бачать місце, шпигун — ні'], ['Розмова', 'Ставте питання про місце так, щоб свої зрозуміли, а шпигун — ні'], ['Кінець', 'Проголосуйте, хто шпигун. Шпигун перемагає, якщо вгадає місце']], mount: spMount };
// =====================================================================
//  ЕКРАН «ІГРИ»: продовжити, виклик дня, рейтинг, усі ігри; адміну — що популярне
// =====================================================================
function gkPic(i, c) { return '<i class="gkp' + (c ? ' ' + c : '') + '" aria-hidden="true" style="background-position:' + (i % 4) * 33.333 + '% ' + (i > 3 ? 100 : 0) + '%"></i>'; }
function gkHub() {
  gkInit(); setTimeout(() => gkPull(() => { const e = document.getElementById('gkhub'); if (e && !document.getElementById('gkstat')?.querySelector('.gksum')) e.innerHTML = route === 'grate' ? gkRate() : gkHubIn(); }), 0);
  return '<div class="row" style="justify-content:flex-start"><button class="iconbtn" aria-label="Назад" onclick="' + 'back()' + '">' + ic('back', '#23262B', 20) + '</button><div class="h2" role="heading" aria-level="2">' + (route === 'grate' ? 'Рейтинг' : 'Ігри') + '</div></div><div id="gkhub" class="gkhub">' + (route === 'grate' ? gkRate() : gkHubIn()) + '</div>';
}
function gkNext(g) {   // що напишемо на картці
  const p = gp(g); if (g === 'zm' || g === 'ms') return 'Рівень ' + p.lv; if (g === 'tet') return p.b ? 'Рекорд ' + fmtMoney(p.b) : 'Рівень ' + p.lv; if (g === 'sol') return p.b ? p.b + ' ' + plural(p.b, 'складено', 'складено', 'складено') : 'Перший розклад'; return p.lv > 20 ? 'Усі переможені' : TT_R[p.lv - 1][0];
}
function gkHubIn() {
  const B = GKB.b && GKB.b.me ? GKB.b : null, net = gkNet(), c = gkCh(), last = gLoad('glast') || 'zm', pl = (B && B.pl) || {}, L = GK[last] && !GK[last].pty ? last : 'zm', ch = B && B.ch && B.day === c.day ? B.ch : null;
  const ppl = g => pl[g] > 1 ? '<small>' + pl[g] + ' ' + plural(pl[g], 'сусід грає', 'сусіди грають', 'сусідів грають') + '</small>' : '';
  return '<button class="gkhero g-' + L + '" onclick="gkOpen(\'' + L + '\')">' + gkPic(GK[L].i, 'hero') + '<span><em>' + (gp(L).n ? 'Продовжити' : 'Почніть тут') + '</em><b>' + GK[L].n + '</b><span>' + gkNext(L) + (GK[L].lv && gkStars(L) ? ' · ★ ' + gkStars(L) : '') + '</span></span></button>' +
    '<button class="gkday" onclick="gkOpen(\'' + c.g + '\',{ch:1})">' + gkPic(7, 'md') + '<span class="m"><b>Виклик дня: ' + GK[c.g].n + '</b><span>' + GK_CHT[c.g] + '</span>' + (ch && ch.me ? '<strong>Ваше місце ' + ch.me.n + ' з ' + ch.n + ' · ' + gkChVal(c.g, ch.me.v) + '</strong>' : ch && ch.n ? '<strong>Грають: ' + ch.n + '. Лідер ' + esc(ch.top[0].nm) + ', ' + gkChVal(c.g, ch.top[0].v) + '</strong>' : '') + '</span></button>' +
    (net ? gkTopCard(B) : '') +
    '<div class="label">Самому</div><div class="gkgr">' + GK_SOLO.map(g => '<button class="gkg" onclick="gkOpen(\'' + g + '\')">' + gkPic(GK[g].i) + '<b>' + GK[g].n + '</b><span>' + gkNext(g) + (GK[g].lv && gkStars(g) ? ' · ★ ' + gkStars(g) : '') + '</span>' + ppl(g) + '</button>').join('') + '</div>' +
    '<div class="label">Для компанії</div><div class="gkgr">' + GK_PTY.map(g => '<button class="gkg" onclick="gkOpen(\'' + g + '\')">' + gkPic(GK[g].i) + '<b>' + GK[g].n + '</b><span>' + GK[g].d + '</span>' + ppl(g) + '</button>').join('') + '</div>' +
    (net && D.me.isAdmin ? '<div class="label">Для адміністратора</div><div class="card gkstat" id="gkstat"><button class="btn ghost" onclick="gkStat()">Показати популярність ігор</button></div>' : '');
}
function gkWho(r) { return '<span class="w"><b>' + esc(r.nm) + (r.me ? ' (ви)' : '') + '</b><span>Будинок ' + r.h + (r.s ? ', секція ' + r.s : '') + '</span></span>'; }
function gkRow(r, u) { return '<li class="' + (r.me ? 'me' : '') + (r.n < 4 ? ' p' + r.n : '') + '"><i>' + r.n + '</i>' + gkWho(r) + '<strong>' + fmtMoney(r.v) + (u ? '<small>' + u + '</small>' : '') + '</strong></li>'; }
function gkTopCard(B) {
  const T = B && B.top && B.top.length ? B.top.slice(0, 3) : null, me = B && B.me;
  return '<div class="card gktop"><div class="gkth"><b>Рейтинг тижня</b><span>Будинки 10 і 8 разом</span></div>' + (T ? '<ol>' + T.map(r => gkRow(r)).join('') + (me.n > 3 ? '<li class="me"><i>' + me.n + '</i><span class="w"><b>Ви</b><span>до наступного місця ' + gkLights(me.up) + '</span></span><strong>' + fmtMoney(me.v) + '</strong></li>' : '') + '</ol>' + (me.n ? '' : '<p>Зіграйте будь-яку партію, і ви теж у списку</p>') : '<p>' + (B ? 'Цього тижня ще ніхто не грав. Будьте першими' : 'Завантажуємо…') + '</p>') +
    '<button class="btn ghost" onclick="go(\'grate\')">Увесь рейтинг</button></div>';
}
// ---------- повний рейтинг ----------
const GKR = { per: 'w', g: '', d: {} };
function gkRate() {
  setTimeout(gkRateLoad, 0); const B = GKB.b || {}, me = B.me || {}, S = B.sec || {}, K = Object.keys(S).sort((a, b) => S[b] - S[a]), mx = K.length ? S[K[0]] : 1, my = (CONFIG.BOT_USERNAME === 'gavan10bot' ? '10' : '8') + '-' + D.me.entrance;
  return '<div class="gkseg two" role="group" aria-label="Період">' + [['w', 'Цей тиждень'], ['a', 'Увесь час']].map(x => '<button aria-pressed="' + (GKR.per === x[0]) + '" onclick="GKR.per=\'' + x[0] + '\';haptic(\'sel\');render()">' + x[1] + '</button>').join('') + '</div>' +
    '<div class="gkflt" data-noswipe>' + [['', 'Усі ігри']].concat(GK_SOLO.map(g => [g, GK[g].n])).map(x => '<button class="chip' + (GKR.g === x[0] ? ' on' : '') + '" aria-pressed="' + (GKR.g === x[0]) + '" onclick="GKR.g=\'' + x[0] + '\';haptic(\'sel\');render()">' + x[1] + '</button>').join('') + '</div>' +
    '<div class="card gktop"><div id="gkrl">' + gkRateList() + '</div></div>' +
    (GKR.per === 'w' && !GKR.g && K.length ? '<div class="card gksec"><div class="gkth"><b>Битва секцій</b><span>сума вогників за тиждень</span></div>' + K.slice(0, 8).map(k => '<div class="' + (k === my ? 'me' : '') + '"><span>' + k.replace('-', ' буд., секція ') + '</span><i><u style="transform:scaleX(' + (S[k] / mx).toFixed(3) + ')"></u></i><b>' + fmtMoney(S[k]) + '</b></div>').join('') + '</div>' : '') +
    (B.champ && GKR.per === 'w' ? '<div class="card gkch">' + gkPic(7, 'md') + '<span>Чемпіон минулого тижня<b>' + esc(B.champ.nm) + '</b>' + (B.champ.h ? 'будинок ' + B.champ.h + (B.champ.s ? ', секція ' + B.champ.s : '') : '') + ' · ' + gkLights(B.champ.v) + '</span></div>' : '') +
    '<div class="card gkrule"><b>Як заробити вогники</b><span>За кожну партію: більше за перемогу, зірки й складніший рівень. За виклик дня — ще 30. З однієї гри — до 150 на день, тож виграє не той, хто сидить цілий день. Щопонеділка рахунок тижня починається з нуля.</span>' +
    '<button class="gktg" aria-pressed="' + !me.hide + '" onclick="gkHide(this)">Показувати моє імʼя сусідам<i></i></button></div>';
}
function gkRateList() {
  const d = GKR.d[GKR.per + GKR.g]; if (!d) return '<p>Завантажуємо…</p>'; if (d.err) return '<p>' + esc(d.err) + '</p><button class="btn ghost" onclick="gkRateLoad(1)">Спробувати ще раз</button>';
  const n = GKR.g && GKR.per === 'a' ? GK[GKR.g].bt : 'вогників'; return d.rows.length ? '<div class="gkth"><b>' + (GKR.g ? GK[GKR.g].n : 'Усі ігри') + '</b><span>' + n + '</span></div><ol>' + d.rows.map(r => gkRow(r)).join('') + '</ol>' : '<p>Тут ще порожньо. Ваш результат може стати першим</p>';
}
function gkRateLoad(f) { const k = GKR.per + GKR.g, d = GKR.d[k]; if (d && !d.err && !f && Date.now() - d.t < 3e4) return; gkApi({ op: 'top', per: GKR.per, g: GKR.g }).then(r => { GKR.d[k] = { rows: r.rows || [], t: Date.now() }; }, e => { GKR.d[k] = { err: e.message || 'Не вдалося завантажити' }; }).then(() => { const e = document.getElementById('gkrl'); if (e && k === GKR.per + GKR.g) e.innerHTML = gkRateList(); }); }
function gkHide(b) { const on = b.getAttribute('aria-pressed') === 'true'; b.setAttribute('aria-pressed', !on); haptic('sel'); gkApi({ op: 'hide', on: on ? 1 : 0 }).then(r => { gkBoard(r); GKR.d = {}; gkRateLoad(); toast(on ? 'Сусіди бачитимуть «Сусід»' : 'Імʼя видно в рейтингу'); }).catch(e => { b.setAttribute('aria-pressed', on); toast(e.message); }); }
// ---------- адміну: популярність ----------
function gkStat() {
  const e = document.getElementById('gkstat'); if (!e) return; e.innerHTML = '<p>Завантажуємо…</p>';
  gkApi({ op: 'stat' }).then(s => {
    const A = GK_SOLO.concat(GK_PTY).map(g => [g, s.w[g] || [0, 0, 0], s.p[g] || [0, 0, 0], s.m[g] || [0, 0, 0]]).sort((a, b) => b[1][0] - a[1][0] || b[3][0] - a[3][0]), mx = Math.max(1, ...A.map(a => a[1][0])), dm = Math.max(1, ...s.days.map(d => d[1]));
    e.innerHTML = '<div class="gkth"><b>Популярність ігор</b><span>за 7 днів</span></div><div class="gksum"><div><b>' + s.uw + '</b><span>грали за тиждень' + (s.up ? ', було ' + s.up : '') + '</span></div><div><b>' + s.um + '</b><span>за 30 днів' + (s.h[10] || s.h[8] ? ': ' + (s.h[10] || 0) + ' у 10-му, ' + (s.h[8] || 0) + ' у 8-му' : '') + '</span></div></div>' +
      '<div class="gkdays" aria-hidden="true">' + s.days.map(d => '<i style="--h:' + (d[1] / dm).toFixed(3) + '" title="' + d[0] + '"><u></u><em>' + (d[1] || '') + '</em><small>' + +d[0].slice(8) + '</small></i>').join('') + '</div>' +
      A.map(([g, w, p, m]) => '<div class="gksr"><b>' + GK[g].n + '</b><i><u style="transform:scaleX(' + (w[0] / mx).toFixed(3) + ')"></u></i><span>' + w[0] + ' ' + plural(w[0], 'людина', 'людини', 'людей') + (p[0] ? ' (було ' + p[0] + ')' : '') + ' · ' + w[1] + ' ' + plural(w[1], 'партія', 'партії', 'партій') + ' · ' + w[2] + ' хв' + (m[0] > w[0] ? '<br>За 30 днів: ' + m[0] + ' ' + plural(m[0], 'людина', 'людини', 'людей') : '') + '</span></div>').join('');
  }).catch(x => { e.innerHTML = '<p>' + esc(x.message) + '</p><button class="btn ghost" onclick="gkStat()">Спробувати ще раз</button>'; });
}
