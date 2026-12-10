'use strict';
const KEY = 'mi_contador_personal_v1';
const VERSION = 1;
const CATS = ['Alimentación', 'Transporte', 'Ocio', 'Salud', 'Educación', 'Compras', 'Suscripciones', 'Otros'];
const DAY = 86400000;
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const todayStr = () => fd(new Date());
const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fd(pd(s)) === s;
const ddays = (a, b) => { const x = a.split('-').map(Number), y = b.split('-').map(Number); return Math.round((Date.UTC(y[0], y[1] - 1, y[2]) - Date.UTC(x[0], x[1] - 1, x[2])) / DAY); };
const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return fd(d); };
const addMonths = (s, n) => { const d = pd(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return fd(d); };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sum = (arr, f) => arr.reduce((t, x) => t + (f ? f(x) : x), 0);
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const fmt = n => 'Bs ' + (Number.isFinite(n) ? n : 0).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FREQ = { weekly: 'Semanal', biweekly: 'Quincenal', monthly: 'Mensual' };
const MONTH_MULT = { weekly: 52 / 12, biweekly: 26 / 12, monthly: 1 };
function defaultState() {
const t = todayStr();
return {
version: VERSION,
settings: {
theme: 'light', inputCurrency: 'BOB',
fx: { rate: null, date: null, source: null, fetchedAt: null, manual: false, manualRate: null },
initialBalance: 0, startDate: t, allowance: 0, frequency: 'monthly', cutDay: 1, anchor: t,
split: { n: 50, w: 30, s: 20 }, hormigaMax: 20, subsLimit: 15
},
incomes: [], expenses: [], subs: [], debts: [], payments: []
};
}
function migrate(raw) {
const d = defaultState();
if (!raw || typeof raw !== 'object') return d;
const s = raw.settings || {};
return {
version: VERSION,
settings: { ...d.settings, ...s, fx: { ...d.settings.fx, ...(s.fx || {}) }, split: { ...d.settings.split, ...(s.split || {}) } },
incomes: Array.isArray(raw.incomes) ? raw.incomes : [],
expenses: Array.isArray(raw.expenses) ? raw.expenses : [],
subs: Array.isArray(raw.subs) ? raw.subs : [],
debts: Array.isArray(raw.debts) ? raw.debts : [],
payments: Array.isArray(raw.payments) ? raw.payments : []
};
}
function currentRate(st) { const f = st.settings.fx; const r = f.manual && f.manualRate > 0 ? f.manualRate : f.rate; return r > 0 ? r : null; }
function toBOB(st, amt, cur) { if (cur === 'USD') { const r = currentRate(st); return r ? r2(amt * r) : null; } return r2(amt); }
function cycleFor(date, s) {
if (s.frequency === 'monthly') {
const d = pd(date); let st = new Date(d.getFullYear(), d.getMonth(), s.cutDay);
if (d < st) st = new Date(d.getFullYear(), d.getMonth() - 1, s.cutDay);
const start = fd(st); return { start, next: addMonths(start, 1) };
}
const p = s.frequency === 'weekly' ? 7 : 14;
const n = Math.floor(ddays(s.anchor, date) / p);
const start = addDays(s.anchor, n * p);
return { start, next: addDays(start, p) };
}
function applyDueSubs(st, t) {
let changed = false;
st.subs.forEach(x => {
let guard = 0;
while (x.next <= t && guard++ < 60) {
if (x.next >= st.settings.startDate) {
st.expenses.push({ id: uid(), name: 'Suscripción: ' + x.name, amount: x.amount, cur: 'BOB', amt: x.amount, rate: 1, date: x.next, category: x.category || 'Suscripciones', type: x.type || 'Deseo', hormiga: false, note: 'Cobro automático (' + (x.cycle === 'annual' ? 'anual' : 'mensual') + ')', auto: true, subId: x.id });
}
x.last = x.next; x.next = addMonths(x.next, x.cycle === 'annual' ? 12 : 1); changed = true;
}
});
return changed;
}
function isHormiga(e, s) { return !e.auto && (e.hormiga === true || (e.amount <= s.hormigaMax && (e.category === 'Ocio' || e.category === 'Alimentación'))); }
function metrics(st, extra) {
extra = Object.assign({ oneOff: 0, commit: 0, subEq: 0 }, extra || {});
const s = st.settings, t = todayStr(), cy = cycleFor(t, s);
const inCy = d => d >= cy.start && d < cy.next;
const cycDays = ddays(cy.start, cy.next);
const daysLeft = Math.max(1, ddays(t, cy.next));
const f = cycDays >= 28 ? 1 : cycDays / 30.4375;
let mes = 0, c = cy.start, g = 0;
while (c > s.startDate && g++ < 3000) { mes += s.allowance; c = cycleFor(addDays(c, -1), s).start; }
const okD = x => x.date >= s.startDate && x.date <= t;
const incAll = st.incomes.filter(okD), expAll = st.expenses.filter(okD), payAll = st.payments.filter(okD);
const balance = s.initialBalance + mes + sum(incAll, x => x.amount) - sum(expAll, x => x.amount) - sum(payAll, x => x.amount) - extra.oneOff;
const cycExp = st.expenses.filter(x => inCy(x.date) && x.date <= t);
const cycPay = st.payments.filter(x => inCy(x.date) && x.date <= t);
const cycInc = st.incomes.filter(x => inCy(x.date) && x.date <= t);
const cycleIncome = s.allowance + sum(cycInc, x => x.amount);
const cycleExpense = sum(cycExp, x => x.amount) + extra.oneOff;
const cyclePayments = sum(cycPay, x => x.amount);
let subDue = 0, reserve = 0;
st.subs.forEach(x => {
if (x.cycle === 'monthly') { if (x.next > t && x.next < cy.next) subDue += x.amount; }
else if (!(x.last && inCy(x.last))) reserve += x.amount / 12 * f;
});
let debtMin = 0;
st.debts.forEach(d => {
if (d.balance > 0) {
const paid = sum(cycPay.filter(p => p.debtId === d.id), p => p.amount);
debtMin += Math.max(0, Math.min(d.min, d.balance) - paid * 1) * f;
}
});
const commitments = subDue + reserve + debtMin + extra.commit;
const free = balance - commitments;
const safe = free / daysLeft;
const subsEq = sum(st.subs, x => x.cycle === 'monthly' ? x.amount : x.amount / 12) + extra.subEq;
const last30 = addDays(t, -29);
const incomeMonthly = s.allowance * MONTH_MULT[s.frequency] + sum(st.incomes.filter(x => x.date >= last30 && x.date <= t), x => x.amount);
const subsShare = incomeMonthly > 0 ? subsEq / incomeMonthly * 100 : null;
const debtMonthly = sum(st.debts.filter(d => d.balance > 0), d => Math.min(d.min, d.balance));
const saveRate = cycleIncome > 0 ? (cycleIncome - cycleExpense) / cycleIncome : null;
const pSave = saveRate === null ? 0 : clamp(saveRate / 0.2, 0, 1) * 35;
const pDebt = incomeMonthly > 0 ? (1 - clamp(debtMonthly / incomeMonthly / 0.36, 0, 1)) * 25 : (debtMonthly > 0 ? 0 : 25);
const pSubs = subsShare === null ? (subsEq > 0 ? 0 : 20) : (1 - clamp(subsShare / s.subsLimit, 0, 1)) * 20;
const pBal = free > 0 ? 20 : balance > 0 ? 10 : 0;
const score = Math.round(pSave + pDebt + pSubs + pBal);
const byCat = {}; cycExp.forEach(x => { byCat[x.category] = (byCat[x.category] || 0) + x.amount; });
if (extra.oneOff) byCat['Compra simulada'] = extra.oneOff;
const needs = sum(cycExp.filter(x => x.type === 'Necesidad'), x => x.amount);
const wants = sum(cycExp.filter(x => x.type !== 'Necesidad'), x => x.amount) + extra.oneOff;
const saving = Math.max(cyclePayments, cycleIncome - cycleExpense);
return { t, cy, cycDays, daysLeft, balance, cycleIncome, cycleExpense, cyclePayments, subDue, reserve, debtMin, commitments, free, safe, subsEq, incomeMonthly, subsShare, debtMonthly, saveRate, score, parts: { pSave, pDebt, pSubs, pBal }, byCat, needs, wants, saving, f };
}
function hormigaStats(st) {
const t = todayStr(), from = addDays(t, -29), s = st.settings;
const list = st.expenses.filter(e => e.date >= from && e.date <= t && isHormiga(e, s));
const groups = {};
list.forEach(e => { const k = e.name.trim().toLowerCase(); (groups[k] = groups[k] || { name: e.name.trim(), n: 0, total: 0 }); groups[k].n++; groups[k].total += e.amount; });
const arr = Object.values(groups).map(g => ({ ...g, annual: g.total * 365 / 30 })).sort((a, b) => b.total - a.total);
const monthly = sum(list, e => e.amount);
return { monthly, annual: monthly * 365 / 30, groups: arr, count: list.length };
}
function history(st) {
const t = todayStr(), s = st.settings, out = [];
const base = pd(t); base.setDate(1);
for (let i = 5; i >= 0; i--) {
const a = new Date(base.getFullYear(), base.getMonth() - i, 1), b = new Date(a.getFullYear(), a.getMonth() + 1, 1);
const A = fd(a), B = fd(b);
const inM = x => x.date >= A && x.date < B && x.date >= s.startDate && x.date <= t;
const income = sum(st.incomes.filter(inM), x => x.amount) + (B > s.startDate ? s.allowance * MONTH_MULT[s.frequency] : 0);
const exp = sum(st.expenses.filter(inM), x => x.amount), pay = sum(st.payments.filter(inM), x => x.amount);
const varExp = sum(st.expenses.filter(x => inM(x) && !x.auto), x => x.amount);
out.push({ label: a.toLocaleDateString('es-BO', { month: 'short', year: '2-digit' }), income, spend: exp + pay, varExp });
}
return out;
}
function projection(st, m) {
const h = history(st), s = st.settings;
const avgVar = sum(h.slice(3), x => x.varExp) / 3;
const net = s.allowance * MONTH_MULT[s.frequency] - avgVar - m.subsEq - m.debtMonthly;
const base = pd(m.t); const labels = [], vals = []; let bal = m.balance;
for (let i = 1; i <= 3; i++) { bal += net; labels.push(new Date(base.getFullYear(), base.getMonth() + i, 1).toLocaleDateString('es-BO', { month: 'short', year: '2-digit' })); vals.push(r2(bal)); }
return { labels, vals, net, avgVar };
}
function audit(st, m) {
const s = st.settings, cards = [];
const vamp = st.subs.filter(x => x.usage === 'Bajo');
if (m.subsShare !== null && m.subsShare > s.subsLimit) cards.push({ level: 'bad', title: 'Suscripciones sobre el límite', text: `Tus suscripciones representan ${m.subsShare.toFixed(1)}% de tu ingreso mensual (límite ${s.subsLimit}%). Cuestan ${fmt(m.subsEq)} al mes y ${fmt(m.subsEq * 12)} al año.` });
else if (st.subs.length) cards.push({ level: 'ok', title: 'Suscripciones bajo control', text: m.subsShare === null ? 'Registra tus ingresos para medir su peso.' : `Pesan ${m.subsShare.toFixed(1)}% de tu ingreso mensual, dentro del límite de ${s.subsLimit}%.` });
if (vamp.length) { const yr = sum(vamp, x => (x.cycle === 'monthly' ? x.amount * 12 : x.amount)); cards.push({ level: 'warn', title: 'Suscripciones vampiro', text: `${vamp.map(x => x.name).join(', ')} tienen uso bajo. Cancelarlas recupera ${fmt(yr)} al año (${fmt(yr / 12)} al mes).` }); }
const cats = Object.entries(m.byCat).sort((a, b) => b[1] - a[1]).slice(0, 2);
const totalExp = m.cycleExpense;
cats.forEach(([c, v], i) => cards.push({ level: totalExp > 0 && v / totalExp > 0.4 ? 'warn' : 'ok', title: `Mayor fuga #${i + 1}: ${c}`, text: `Gastaste ${fmt(v)} en este ciclo, ${totalExp > 0 ? (v / totalExp * 100).toFixed(0) : 0}% de tus gastos.` }));
if (m.cycleIncome > 0) {
const wIdeal = m.cycleIncome * s.split.w / 100, nIdeal = m.cycleIncome * s.split.n / 100;
if (m.wants > wIdeal) cards.push({ level: 'warn', title: 'Deseos por encima de la meta', text: `Gastaste ${fmt(m.wants)} en deseos; tu meta es ${fmt(wIdeal)} (${s.split.w}%). Exceso: ${fmt(m.wants - wIdeal)}.` });
if (m.needs > nIdeal) cards.push({ level: 'warn', title: 'Necesidades por encima de la meta', text: `Gastaste ${fmt(m.needs)} en necesidades; tu meta es ${fmt(nIdeal)} (${s.split.n}%). Exceso: ${fmt(m.needs - nIdeal)}.` });
}
const hs = hormigaStats(st);
if (hs.monthly > 0) cards.push({ level: 'warn', title: 'Gastos hormiga', text: `En los últimos 30 días sumaron ${fmt(hs.monthly)}. Proyectado a un año: ${fmt(hs.annual)}.` });
if (m.free < 0) cards.push({ level: 'bad', title: 'Déficit en el ciclo', text: `Tus compromisos superan tu saldo por ${fmt(-m.free)}. Reduce gastos o renegocia pagos.` });
const tips = [];
const P = m.parts;
if (P.pSave < 35) tips.push(`Ahorro (${P.pSave.toFixed(0)}/35): llega a ahorrar 20% de tu ingreso del ciclo.`);
if (P.pDebt < 25) tips.push(`Deudas (${P.pDebt.toFixed(0)}/25): baja tus pagos mínimos mensuales por debajo de 36% del ingreso; abona a la deuda más cara.`);
if (P.pSubs < 20) tips.push(`Suscripciones (${P.pSubs.toFixed(0)}/20): cancela las de uso bajo y mantén el total bajo ${s.subsLimit}% del ingreso.`);
if (P.pBal < 20) tips.push(`Balance (${P.pBal.toFixed(0)}/20): consigue que el Dinero Libre Real sea positivo.`);
return { cards, tips, hs };
}
function simulate(st, price, kind) {
const m0 = metrics(st);
const f = m0.f;
const extra = kind === 'once' ? { oneOff: price } : kind === 'monthly' ? { commit: price, subEq: price } : { commit: price / 12 * f, subEq: price / 12 };
const m1 = metrics(st, extra);
let verdict = 'ok';
if (m1.free < 0) verdict = 'bad';
else if (m0.score - m1.score >= 10 || m1.free < Math.max(0, m0.free) * 0.25 || (m1.subsShare !== null && m1.subsShare > st.settings.subsLimit)) verdict = 'warn';
return { m0, m1, verdict, commits: m1.free < 0 };
}
function toCSV(st) {
const rows = [['tipo', 'fecha', 'descripcion', 'categoria', 'clase_gasto', 'monto_bob', 'moneda_original', 'monto_original', 'tipo_cambio', 'nota']];
const deb = id => (st.debts.find(d => d.id === id) || {}).creditor || '';
st.incomes.forEach(x => rows.push(['Ingreso', x.date, x.name, '', '', x.amount, x.cur, x.amt, x.rate, '']));
st.expenses.forEach(x => rows.push(['Gasto', x.date, x.name, x.category, x.type, x.amount, x.cur, x.amt, x.rate, x.note || '']));
st.payments.forEach(x => rows.push(['Abono a deuda', x.date, deb(x.debtId), '', '', x.amount, x.cur, x.amt, x.rate, x.note || '']));
rows.sort((a, b) => (a[0] === 'tipo' ? -1 : b[0] === 'tipo' ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
return '\ufeff' + rows.map(r => r.map(v => { v = String(v ?? ''); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');
}
function validateBackup(obj) {
const d = obj && obj.data ? obj.data : obj;
if (!d || typeof d !== 'object' || !d.settings || typeof d.settings !== 'object') return 'El archivo no tiene la estructura de un respaldo de Mi Contador Personal.';
for (const k of ['incomes', 'expenses', 'subs', 'debts', 'payments']) if (d[k] !== undefined && !Array.isArray(d[k])) return 'El campo "' + k + '" del respaldo no es válido.';
if (d.version && d.version > VERSION) return 'El respaldo viene de una versión más nueva de la app.';
return null;
}
function demoData(st) {
const t = todayStr(), s = st.settings;
const d = defaultState(); const keepFx = s.fx, theme = s.theme, cur = s.inputCurrency;
Object.assign(d.settings, { theme, inputCurrency: cur, fx: keepFx, allowance: 1500, initialBalance: 1200, frequency: 'monthly', cutDay: 1, startDate: addDays(t, -62) });
const E = (k, name, amount, cat, type, extra) => d.expenses.push({ id: uid(), name, amount, cur: 'BOB', amt: amount, rate: 1, date: addDays(t, -k), category: cat, type, hormiga: false, note: '', ...(extra || {}) });
[[1, 'Supermercado', 180, 'Alimentación', 'Necesidad'], [3, 'Pasajes', 60, 'Transporte', 'Necesidad'], [6, 'Cine', 70, 'Ocio', 'Deseo'], [9, 'Farmacia', 85, 'Salud', 'Necesidad'], [12, 'Zapatillas', 320, 'Compras', 'Deseo'], [15, 'Libros', 140, 'Educación', 'Necesidad'], [21, 'Supermercado', 220, 'Alimentación', 'Necesidad'], [27, 'Pasajes', 75, 'Transporte', 'Necesidad'], [33, 'Cena con amigos', 150, 'Ocio', 'Deseo'], [41, 'Supermercado', 240, 'Alimentación', 'Necesidad'], [48, 'Consulta médica', 120, 'Salud', 'Necesidad'], [55, 'Ropa', 260, 'Compras', 'Deseo']].forEach(a => E(...a));
[0, 1, 2, 4, 5, 7, 8, 10, 13, 16, 19, 23, 29, 35, 44].forEach(k => E(k, 'Café', 12, 'Ocio', 'Deseo'));
[2, 8, 17, 30].forEach(k => E(k, 'Snack kiosco', 8, 'Alimentación', 'Deseo'));
d.incomes.push({ id: uid(), name: 'Bono por trabajo extra', amount: 400, cur: 'BOB', amt: 400, rate: 1, date: addDays(t, -10) }, { id: uid(), name: 'Regalo de cumpleaños', amount: 200, cur: 'BOB', amt: 200, rate: 1, date: addDays(t, -40) });
const S = (name, amount, cycle, nextIn, cat, type, usage) => d.subs.push({ id: uid(), name, amount, cur: 'BOB', amt: amount, rate: 1, cycle, next: addDays(t, nextIn), last: addMonths(addDays(t, nextIn), cycle === 'annual' ? -12 : -1), category: cat, type, usage });
S('Netflix', 55, 'monthly', 3, 'Ocio', 'Deseo', 'Alto'); S('Spotify', 25, 'monthly', 12, 'Ocio', 'Deseo', 'Medio');
S('Gimnasio', 150, 'monthly', 20, 'Salud', 'Deseo', 'Bajo'); S('Antivirus', 240, 'annual', 5, 'Suscripciones', 'Necesidad', 'Bajo'); S('Curso en línea', 480, 'annual', 150, 'Educación', 'Necesidad', 'Medio');
const d1 = uid(), d2 = uid();
d.debts.push({ id: d1, creditor: 'Tarjeta de crédito', initial: 3000, balance: 2100, rateVal: 3, rateType: 'monthly', min: 200, due: addDays(t, 9), cur: 'BOB', rate: 1 }, { id: d2, creditor: 'Préstamo familiar', initial: 800, balance: 500, rateVal: 0, rateType: 'monthly', min: 100, due: addDays(t, 20), cur: 'BOB', rate: 1 });
d.payments.push({ id: uid(), debtId: d1, amount: 200, cur: 'BOB', amt: 200, rate: 1, date: addDays(t, -30), note: 'Pago mensual' }, { id: uid(), debtId: d2, amount: 100, cur: 'BOB', amt: 100, rate: 1, date: addDays(t, -20), note: '' });
return d;
}
let state, charts = {}, view = 'panel', mvTab = 'gastos', mvMonth = '', mvCat = '';
const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#14b8a6', '#ec4899', '#64748b', '#f97316'];
const NAV = [['panel', 'Panel', 'layout-dashboard'], ['mov', 'Movimientos', 'receipt'], ['subs', 'Suscripciones', 'repeat'], ['debts', 'Deudas', 'landmark'], ['audit', 'Auditoría', 'stethoscope'], ['ajustes', 'Ajustes', 'settings']];
const COLL = { income: 'incomes', expense: 'expenses', sub: 'subs', debt: 'debts', payment: 'payments' };
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
function load() {
try { const raw = localStorage.getItem(KEY); state = raw ? migrate(JSON.parse(raw)) : defaultState(); }
catch (e) { state = defaultState(); toast('No se pudieron leer los datos guardados; se inició en blanco.', 'bad'); }
}
function save() {
try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
catch (e) { toast('No se pudo guardar: almacenamiento lleno o bloqueado. Exporta un respaldo.', 'bad'); return false; }
}
function toast(msg, kind) {
const el = document.createElement('div');
el.className = 'toast ' + (kind || 'ok'); el.textContent = msg; $('#toasts').appendChild(el);
setTimeout(() => el.remove(), 4200);
}
function icons() { if (window.lucide) window.lucide.createIcons(); }
function applyTheme() { document.documentElement.classList.toggle('dark', state.settings.theme === 'dark'); }
async function timed(url) {
const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 7000);
try { const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); return r; } finally { clearTimeout(tm); }
}
async function refreshRate(manualClick) {
const fx = state.settings.fx;
const sources = [
async () => { const t = await (await timed('https://www.bcb.gob.bo/bcb_tco_publico_ultima_cotizacion.php')).text(); const m = t.match(/Bs\s*([0-9]+[.,][0-9]+)\s*\/\s*\$us/i); if (!m) throw new Error('formato'); return { rate: parseFloat(m[1].replace(',', '.')), date: todayStr(), source: 'Banco Central de Bolivia (directo)' }; },
async () => { const j = await (await timed('https://apibcb.cucu.bo/api/v1/tc/oficial')).json(); const o = j.tc_oficial; return { rate: Number(o.compra), date: o.fecha || todayStr(), source: 'BCB vía apibcb.cucu.bo (servicio de terceros)' }; }
];
for (const fn of sources) {
try { const r = await fn(); if (r.rate > 1 && r.rate < 100) { Object.assign(fx, { rate: r.rate, date: r.date, source: r.source, fetchedAt: new Date().toISOString() }); save(); renderChrome(); if (manualClick) toast('Tipo de cambio actualizado: Bs ' + r.rate.toFixed(2), 'ok'); render(); return true; } } catch (e) { }
}
if (manualClick) toast(fx.rate ? 'Sin conexión con el BCB. Se mantiene el último valor guardado (' + fx.rate + ').' : 'No se pudo obtener el tipo de cambio. Ingresa uno manual en Ajustes.', 'bad');
renderChrome(); return false;
}
function rateLabel() {
const r = currentRate(state), fx = state.settings.fx;
if (!r) return 'Dólar: sin dato';
return `1 $us = Bs ${r.toFixed(2)}${fx.manual ? ' (manual)' : ''}`;
}
function moneyHTML(name, label, val, opts) {
opts = opts || {};
const cur = (val && val.cur) || state.settings.inputCurrency;
return `<label class="fld"><span>${label}</span><div class="money"><input type="number" inputmode="decimal" step="0.01" min="0" name="${name}" value="${val && val.amt !== undefined ? val.amt : ''}" ${opts.required === false ? '' : 'required'} data-money="${name}"><select name="${name}__cur" data-moneycur="${name}"><option value="BOB" ${cur === 'BOB' ? 'selected' : ''}>Bs</option><option value="USD" ${cur === 'USD' ? 'selected' : ''}>$us</option></select></div><small class="conv" data-conv="${name}"></small></label>`;
}
function updateConv(root) {
$$('[data-conv]', root).forEach(el => {
const n = el.dataset.conv, inp = $(`[name="${n}"]`, root), cur = $(`[name="${n}__cur"]`, root);
if (!inp || !cur) return;
if (cur.value === 'USD') {
const v = parseFloat(inp.value);
if (!currentRate(state)) el.textContent = 'Sin tipo de cambio: actualízalo o ingresa uno manual en Ajustes.';
else el.textContent = Number.isFinite(v) ? '≈ ' + fmt(v * currentRate(state)) + ' (a Bs ' + currentRate(state).toFixed(2) + ')' : '';
} else el.textContent = '';
});
}
function readMoney(root, name, zeroOk) {
const inp = $(`[name="${name}"]`, root), cur = $(`[name="${name}__cur"]`, root).value;
const raw = inp.value.trim(); if (raw === '') return { err: 'Completa el monto.' };
const v = Number(raw); if (!Number.isFinite(v) || v < 0 || (!zeroOk && v <= 0)) return { err: zeroOk ? 'El monto no puede ser negativo.' : 'El monto debe ser mayor que cero.' };
const bob = toBOB(state, v, cur); if (bob === null) return { err: 'Para ingresar en dólares necesitas un tipo de cambio. Actualízalo o ingresa uno manual en Ajustes.' };
return { amt: v, cur, rate: cur === 'USD' ? currentRate(state) : 1, bob };
}
const mv = it => ({ amt: it.amt ?? it.amount, cur: it.cur || 'BOB' });
function bindMoney(root) { root.addEventListener('input', () => updateConv(root)); root.addEventListener('change', () => updateConv(root)); updateConv(root); }
function modal(html, onReady) {
const root = $('#modal'); root.innerHTML = `<div class="backdrop" data-close></div><div class="sheet" role="dialog" aria-modal="true">${html}</div>`; root.classList.remove('hidden');
root.onclick = e => { if (e.target.hasAttribute('data-close')) closeModal(); };
icons(); if (onReady) onReady(root);
}
function closeModal() { const r = $('#modal'); r.classList.add('hidden'); r.innerHTML = ''; }
function confirmBox(text, onYes, yesLabel) {
modal(`<h3 class="h3">Confirmar</h3><p class="mt">${text}</p><div class="row end mt"><button class="btn" data-close>Cancelar</button><button class="btn danger" id="yes">${yesLabel || 'Eliminar'}</button></div>`, r => { $('#yes', r).onclick = () => { closeModal(); onYes(); }; });
}
function fieldHTML(f, v) {
if (f.money) return moneyHTML(f.k, f.label, v[f.k], f);
const val = v[f.k] ?? f.def ?? '';
const req = f.req ? 'required' : '';
if (f.type === 'select') return `<label class="fld"><span>${f.label}</span><select name="${f.k}" ${req}>${f.opts.map(o => { const [ov, ol] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(ov)}" ${String(val) === String(ov) ? 'selected' : ''}>${esc(ol)}</option>`; }).join('')}</select></label>`;
if (f.type === 'textarea') return `<label class="fld"><span>${f.label}</span><textarea name="${f.k}" rows="2" maxlength="300">${esc(val)}</textarea></label>`;
if (f.type === 'checkbox') return `<label class="chk"><input type="checkbox" name="${f.k}" ${val ? 'checked' : ''}> <span>${f.label}</span></label>`;
return `<label class="fld"><span>${f.label}</span><input type="${f.type || 'text'}" name="${f.k}" value="${esc(val)}" ${req} ${f.type === 'number' ? 'step="any" min="' + (f.min ?? 0) + '"' + (f.max !== undefined ? ' max="' + f.max + '"' : '') : ''} ${f.type === 'text' ? 'maxlength="80"' : ''}></label>`;
}
function openForm(title, fields, values, onSave) {
modal(`<h3 class="h3">${title}</h3><form id="frm" novalidate class="grid gap">${fields.map(f => fieldHTML(f, values)).join('')}<p class="err hidden" id="ferr"></p><div class="row end"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary" type="submit">Guardar</button></div></form>`, r => {
const frm = $('#frm', r); bindMoney(frm);
frm.onsubmit = e => {
e.preventDefault(); const out = {}; const fail = m => { const p = $('#ferr', r); p.textContent = m; p.classList.remove('hidden'); };
for (const f of fields) {
if (f.money) { const m = readMoney(frm, f.k, f.zero); if (m.err) return fail(f.label + ': ' + m.err); out[f.k] = m; continue; }
const el = frm.elements[f.k]; let v = f.type === 'checkbox' ? el.checked : el.value.trim();
if (f.req && v === '') return fail('Completa: ' + f.label + '.');
if (f.type === 'date' && v !== '' && !validDate(v)) return fail('Fecha inválida en: ' + f.label + '.');
if (f.type === 'number' && v !== '') { v = Number(v); if (!Number.isFinite(v) || v < (f.min ?? 0)) return fail(f.label + ': valor inválido (mínimo ' + (f.min ?? 0) + ').'); if (f.max !== undefined && v > f.max) return fail(f.label + ': máximo ' + f.max + '.'); }
out[f.k] = v;
}
const msg = onSave(out); if (msg) return fail(msg);
save(); closeModal(); render(); toast('Guardado.', 'ok');
};
});
}
const mon = (o, k) => ({ amount: o[k].bob, cur: o[k].cur, amt: o[k].amt, rate: o[k].rate });
function upsert(kind, obj, id) { const arr = state[COLL[kind]]; if (id) { const i = arr.findIndex(x => x.id === id); arr[i] = { ...arr[i], ...obj }; } else arr.push({ id: uid(), ...obj }); }
function formIncome(id) {
const it = id ? state.incomes.find(x => x.id === id) : null;
openForm(it ? 'Editar ingreso' : 'Nuevo ingreso', [{ k: 'name', label: 'Etiqueta (bono, trabajo extra, regalo…)', req: true }, { k: 'm', label: 'Monto', money: true }, { k: 'date', label: 'Fecha', type: 'date', req: true }],
it ? { name: it.name, m: mv(it), date: it.date } : { date: todayStr() }, o => { upsert('income', { name: o.name, ...mon(o, 'm'), date: o.date }, id); });
}
function formExpense(id) {
const it = id ? state.expenses.find(x => x.id === id) : null;
openForm(it ? 'Editar gasto' : 'Nuevo gasto', [{ k: 'name', label: 'Nombre del gasto', req: true }, { k: 'm', label: 'Monto', money: true }, { k: 'date', label: 'Fecha', type: 'date', req: true }, { k: 'category', label: 'Categoría', type: 'select', opts: CATS }, { k: 'type', label: 'Tipo', type: 'select', opts: ['Necesidad', 'Deseo'] }, { k: 'hormiga', label: 'Marcar como gasto hormiga', type: 'checkbox' }, { k: 'note', label: 'Nota (opcional)', type: 'textarea' }],
it ? { name: it.name, m: mv(it), date: it.date, category: it.category, type: it.type, hormiga: it.hormiga, note: it.note } : { date: todayStr(), category: 'Alimentación', type: 'Necesidad' }, o => { upsert('expense', { name: o.name, ...mon(o, 'm'), date: o.date, category: o.category, type: o.type, hormiga: !!o.hormiga, note: o.note }, id); });
}
function formSub(id) {
const it = id ? state.subs.find(x => x.id === id) : null;
openForm(it ? 'Editar suscripción' : 'Nueva suscripción', [{ k: 'name', label: 'Nombre', req: true }, { k: 'm', label: 'Monto por cobro', money: true }, { k: 'cycle', label: 'Ciclo de facturación', type: 'select', opts: [['monthly', 'Mensual'], ['annual', 'Anual']] }, { k: 'next', label: 'Fecha del próximo cobro', type: 'date', req: true }, { k: 'category', label: 'Categoría', type: 'select', opts: CATS }, { k: 'type', label: 'Tipo', type: 'select', opts: ['Necesidad', 'Deseo'] }, { k: 'usage', label: 'Nivel de uso percibido', type: 'select', opts: [['Alto', 'Alto'], ['Medio', 'Medio'], ['Bajo', 'Bajo (poco uso)']] }],
it ? { name: it.name, m: mv(it), cycle: it.cycle, next: it.next, category: it.category, type: it.type, usage: it.usage } : { cycle: 'monthly', next: addDays(todayStr(), 7), category: 'Suscripciones', type: 'Deseo', usage: 'Medio' }, o => { upsert('sub', { name: o.name, ...mon(o, 'm'), cycle: o.cycle, next: o.next, category: o.category, type: o.type, usage: o.usage, last: it ? it.last : null }, id); });
}
function formDebt(id) {
const it = id ? state.debts.find(x => x.id === id) : null;
openForm(it ? 'Editar deuda' : 'Nueva deuda', [{ k: 'creditor', label: 'Acreedor (banco, tarjeta, familiar…)', req: true }, { k: 'initial', label: 'Monto total inicial', money: true }, { k: 'balance', label: 'Saldo pendiente actual', money: true, zero: true }, { k: 'rateVal', label: 'Tasa de interés (%, puede ser 0)', type: 'number', req: true, min: 0, max: 1000 }, { k: 'rateType', label: 'La tasa es', type: 'select', opts: [['monthly', 'Mensual'], ['annual', 'Anual']] }, { k: 'min', label: 'Pago mínimo mensual', money: true, zero: true }, { k: 'due', label: 'Fecha límite de pago', type: 'date', req: true }],
it ? { creditor: it.creditor, initial: { amt: it.initial, cur: 'BOB' }, balance: { amt: it.balance, cur: 'BOB' }, rateVal: it.rateVal, rateType: it.rateType, min: { amt: it.min, cur: 'BOB' }, due: it.due } : { rateVal: 0, rateType: 'monthly', due: addDays(todayStr(), 15) }, o => {
if (o.balance.bob > o.initial.bob) return 'El saldo pendiente no puede superar el monto inicial.';
upsert('debt', { creditor: o.creditor, initial: o.initial.bob, balance: o.balance.bob, min: o.min.bob, cur: o.initial.cur, rate: o.initial.rate, rateVal: o.rateVal, rateType: o.rateType, due: o.due }, id);
});
}
function formPayment(id, debtId) {
const it = id ? state.payments.find(x => x.id === id) : null;
const debts = state.debts.filter(d => d.balance > 0 || (it && d.id === it.debtId));
if (!debts.length) return toast('No tienes deudas con saldo pendiente.', 'bad');
openForm(it ? 'Editar abono' : 'Nuevo abono a deuda', [{ k: 'debtId', label: 'Deuda', type: 'select', opts: debts.map(d => [d.id, d.creditor + ' (saldo ' + fmt(d.balance) + ')']) }, { k: 'm', label: 'Monto del abono', money: true }, { k: 'date', label: 'Fecha', type: 'date', req: true }, { k: 'note', label: 'Nota (opcional)', type: 'textarea' }],
it ? { debtId: it.debtId, m: mv(it), date: it.date, note: it.note } : { debtId: debtId || debts[0].id, date: todayStr() }, o => {
const d = state.debts.find(x => x.id === o.debtId); if (!d) return 'Deuda no encontrada.';
const prevSame = it && it.debtId === d.id ? it.amount : 0;
if (o.m.bob > d.balance + prevSame + 0.005) return 'El abono supera el saldo pendiente (' + fmt(d.balance + prevSame) + ').';
if (it) { const od = state.debts.find(x => x.id === it.debtId); if (od) od.balance = r2(od.balance + it.amount); }
d.balance = r2(d.balance - o.m.bob);
upsert('payment', { debtId: o.debtId, ...mon(o, 'm'), date: o.date, note: o.note }, id);
});
}
function removeItem(kind, id) {
const arr = state[COLL[kind]]; const it = arr.find(x => x.id === id); if (!it) return;
let text = '¿Eliminar este registro? Los saldos y gráficos se recalcularán.';
if (kind === 'debt') text = `¿Eliminar la deuda "${esc(it.creditor)}" y todos sus abonos? Los abonos eliminados dejarán de descontarse de tu saldo.`;
if (kind === 'payment') text = 'Se eliminará el abono y el saldo de la deuda volverá a aumentar ese monto.';
confirmBox(text, () => {
if (kind === 'payment') { const d = state.debts.find(x => x.id === it.debtId); if (d) d.balance = r2(d.balance + it.amount); }
if (kind === 'debt') state.payments = state.payments.filter(p => p.debtId !== id);
state[COLL[kind]] = state[COLL[kind]].filter(x => x.id !== id); save(); render(); toast('Eliminado.', 'ok');
});
}
function renderChrome() {
$('#fxchip').textContent = rateLabel();
$$('[data-cur]').forEach(b => b.classList.toggle('on', b.dataset.cur === state.settings.inputCurrency));
$('#themeBtn').innerHTML = `<i data-lucide="${state.settings.theme === 'dark' ? 'sun' : 'moon'}"></i>`;
const nav = NAV.map(([k, l, i]) => `<button class="nv ${view === k ? 'on' : ''}" data-nav="${k}" aria-label="${l}"><i data-lucide="${i}"></i><span>${l}</span></button>`).join('');
$('#sidenav').innerHTML = nav; $('#botnav').innerHTML = nav; icons();
}
function kpi(label, val, sub, tone) { return `<div class="card kpi ${tone || ''}"><div class="lbl">${label}</div><div class="val">${val}</div><div class="sub">${sub || ''}</div></div>`; }
function destroyCharts() { Object.values(charts).forEach(c => c.destroy()); charts = {}; }
function render() {
applyTheme(); destroyCharts(); renderChrome();
const v = $('#view'); const fn = { panel: viewPanel, mov: viewMov, subs: viewSubs, debts: viewDebts, audit: viewAudit, ajustes: viewSettings }[view];
v.innerHTML = fn(); icons(); if (view === 'panel') drawCharts(); if (view === 'audit') bindSim(); if (view === 'ajustes') bindSettings(); window.scrollTo(0, 0);
}
function tone(n) { return n < 0 ? 'bad' : 'ok'; }
function viewPanel() {
const m = metrics(state), s = state.settings, t = m.t;
const soon = state.subs.filter(x => x.next >= t && x.next <= addDays(t, 7)).sort((a, b) => a.next < b.next ? -1 : 1);
const empty = !s.allowance && !s.initialBalance && !state.expenses.length && !state.incomes.length;
const hs = hormigaStats(state);
const bandSub = soon.length ? `<div class="banner warn"><i data-lucide="bell-ring"></i><div><b>Renovaciones en los próximos 7 días:</b> ${soon.map(x => `${esc(x.name)} (${fmt(x.amount)}, ${ddays(t, x.next) === 0 ? 'hoy' : 'en ' + ddays(t, x.next) + ' d'})`).join(' · ')}</div></div>` : '';
const def = m.safe < 0 ? `<div class="banner bad"><i data-lucide="triangle-alert"></i><div><b>Déficit:</b> tus compromisos superan tu saldo en ${fmt(-m.free)}. Gasto diario seguro: ${fmt(m.safe)}.</div></div>` : '';
const sev = m.free > 0 && m.safe >= 0 ? (m.free < m.commitments * 0.25 ? 'warn' : 'ok') : 'bad';
return `<div class="head"><div><h1 class="h1">Panel</h1><p class="muted">Ciclo ${FREQ[s.frequency].toLowerCase()}: ${m.cy.start} → ${addDays(m.cy.next, -1)} · quedan ${m.daysLeft} día(s) para la próxima mesada</p></div><div class="row"><button class="btn primary" data-add="expense"><i data-lucide="plus"></i>Gasto</button><button class="btn" data-add="income"><i data-lucide="plus"></i>Ingreso</button></div></div>
${empty ? `<div class="banner info"><i data-lucide="info"></i><div>Empieza en <b>Ajustes</b>: define tu mesada, saldo inicial y ciclo. También puedes cargar datos de ejemplo allí.</div></div>` : ''}${bandSub}${def}
<div class="grid kpis">${kpi('Saldo real disponible', fmt(m.balance), 'Ingresos + saldo inicial − gastos − abonos', tone(m.balance))}${kpi('Compromisos pendientes', fmt(m.commitments), `Suscripciones ${fmt(m.subDue)} · Reserva anuales ${fmt(m.reserve)} · Mínimos deuda ${fmt(m.debtMin)}`, 'warn')}${kpi('Dinero libre real', fmt(m.free), 'Saldo real − compromisos', sev)}${kpi('Gasto diario seguro', fmt(m.safe), m.safe < 0 ? 'Déficit: no deberías gastar más' : `Dinero libre ÷ ${m.daysLeft} día(s)`, sev)}</div>
<div class="grid two"><div class="card"><h3 class="h3">Gastos por categoría</h3>${Object.keys(m.byCat).length ? '<div class="cv"><canvas id="c1"></canvas></div>' : '<p class="muted">Sin gastos en este ciclo.</p>'}</div>
<div class="card"><h3 class="h3">Ideal ${s.split.n}/${s.split.w}/${s.split.s} vs. real</h3>${m.cycleIncome > 0 ? '<div class="cv"><canvas id="c2"></canvas></div>' : '<p class="muted">Define tu mesada para ver el presupuesto ideal.</p>'}</div></div>
<div class="card"><h3 class="h3">Ingresos vs. egresos y proyección a 3 meses</h3><div class="cv tall"><canvas id="c3"></canvas></div></div>
<div class="grid two"><div class="card"><h3 class="h3">Suscripciones</h3><p>Mensualizado: <b>${fmt(m.subsEq)}</b> · Anualizado: <b>${fmt(m.subsEq * 12)}</b></p><p class="muted">${m.subsShare === null ? 'Registra ingresos para calcular el porcentaje.' : `Representan ${m.subsShare.toFixed(2)}% de tu ingreso mensual (${fmt(m.incomeMonthly)}).`}</p></div>
<div class="card"><h3 class="h3">Gastos hormiga (30 días)</h3>${hs.count ? `<p>Total: <b>${fmt(hs.monthly)}</b> → <b>${fmt(hs.annual)}</b> al año.</p><ul class="lst">${hs.groups.slice(0, 4).map(g => `<li>"${esc(g.name)}" (${g.n}×) cuesta ${fmt(g.total)} al mes: <b>${fmt(g.annual)}</b> al año.</li>`).join('')}</ul>` : '<p class="muted">No hay gastos hormiga recientes.</p>'}</div></div>`;
}
function chartColors() { const d = state.settings.theme === 'dark'; return { txt: d ? '#cbd5e1' : '#334155', grid: d ? '#334155' : '#e2e8f0' }; }
function drawCharts() {
if (!window.Chart) return; const m = metrics(state), s = state.settings, cc = chartColors();
Chart.defaults.color = cc.txt; Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
const c1 = $('#c1'); if (c1) charts.c1 = new Chart(c1, { type: 'doughnut', data: { labels: Object.keys(m.byCat), datasets: [{ data: Object.values(m.byCat).map(r2), backgroundColor: COLORS, borderWidth: 0 }] }, options: { maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: c => `${c.label}: ${fmt(c.parsed)}` } } } } });
const c2 = $('#c2'); if (c2) { const I = m.cycleIncome; charts.c2 = new Chart(c2, { type: 'bar', data: { labels: ['Necesidades', 'Deseos', 'Ahorro y deudas'], datasets: [{ label: 'Ideal', data: [I * s.split.n / 100, I * s.split.w / 100, I * s.split.s / 100].map(r2), backgroundColor: '#94a3b8' }, { label: 'Real', data: [m.needs, m.wants, m.saving].map(r2), backgroundColor: '#10b981' }] }, options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true, grid: { color: cc.grid } }, x: { grid: { display: false } } }, plugins: { tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmt(c.parsed.y)}` } } } } }); }
const h = history(state), p = projection(state, m);
const labels = [...h.map(x => x.label), ...p.labels];
charts.c3 = new Chart($('#c3'), { data: { labels, datasets: [{ type: 'bar', label: 'Ingresos', data: [...h.map(x => r2(x.income)), null, null, null], backgroundColor: '#10b981' }, { type: 'bar', label: 'Egresos', data: [...h.map(x => r2(x.spend)), null, null, null], backgroundColor: '#ef4444' }, { type: 'line', label: 'Saldo proyectado', data: [...h.map(() => null), ...p.vals], borderColor: '#3b82f6', backgroundColor: '#3b82f6', borderDash: [6, 4], tension: .25, pointRadius: 4 }] }, options: { maintainAspectRatio: false, scales: { y: { grid: { color: cc.grid } }, x: { grid: { display: false } } }, plugins: { tooltip: { callbacks: { label: c => `${c.dataset.label}: ${fmt(c.parsed.y)}` } } } } });
}
function rowActions(kind, id, extra) { return `<div class="acts">${extra || ''}<button class="ib" data-edit="${kind}:${id}" aria-label="Editar"><i data-lucide="pencil"></i></button><button class="ib red" data-del="${kind}:${id}" aria-label="Eliminar"><i data-lucide="trash-2"></i></button></div>`; }
function origNote(x) { return x.cur === 'USD' ? `<span class="muted"> · $us ${Number(x.amt).toFixed(2)} × ${Number(x.rate).toFixed(2)}</span>` : ''; }
function viewMov() {
const s = state.settings; const inM = x => !mvMonth || x.date.startsWith(mvMonth);
const tabs = [['gastos', 'Gastos'], ['ingresos', 'Ingresos'], ['abonos', 'Abonos']].map(([k, l]) => `<button class="tab ${mvTab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('');
let list = '';
if (mvTab === 'gastos') {
const arr = state.expenses.filter(x => inM(x) && (!mvCat || x.category === mvCat)).sort((a, b) => a.date < b.date ? 1 : -1);
list = arr.length ? arr.map(x => `<div class="item"><div><b>${esc(x.name)}</b> ${isHormiga(x, s) ? '<span class="pill amber">hormiga</span>' : ''}${x.auto ? '<span class="pill">auto</span>' : ''}<div class="muted">${x.date} · ${esc(x.category)} · ${x.type}${x.note ? ' · ' + esc(x.note) : ''}</div></div><div class="amt neg">−${fmt(x.amount)}${origNote(x)}</div>${rowActions('expense', x.id)}</div>`).join('') : '<p class="muted pad">No hay gastos con ese filtro.</p>';
} else if (mvTab === 'ingresos') {
const arr = state.incomes.filter(inM).sort((a, b) => a.date < b.date ? 1 : -1);
list = arr.length ? arr.map(x => `<div class="item"><div><b>${esc(x.name)}</b><div class="muted">${x.date}</div></div><div class="amt pos">+${fmt(x.amount)}${origNote(x)}</div>${rowActions('income', x.id)}</div>`).join('') : '<p class="muted pad">No hay ingresos adicionales registrados. La mesada se define en Ajustes.</p>';
} else {
const arr = state.payments.filter(inM).sort((a, b) => a.date < b.date ? 1 : -1);
list = arr.length ? arr.map(x => { const d = state.debts.find(z => z.id === x.debtId); return `<div class="item"><div><b>${esc(d ? d.creditor : 'Deuda eliminada')}</b><div class="muted">${x.date}${x.note ? ' · ' + esc(x.note) : ''}</div></div><div class="amt neg">−${fmt(x.amount)}${origNote(x)}</div>${rowActions('payment', x.id)}</div>`; }).join('') : '<p class="muted pad">No hay abonos registrados.</p>';
}
const addKind = { gastos: 'expense', ingresos: 'income', abonos: 'payment' }[mvTab];
return `<div class="head"><h1 class="h1">Movimientos</h1><button class="btn primary" data-add="${addKind}"><i data-lucide="plus"></i>Agregar</button></div><div class="tabs">${tabs}</div>
<div class="row filt"><label class="fld"><span>Mes</span><input type="month" id="fMonth" value="${mvMonth}"></label>${mvTab === 'gastos' ? `<label class="fld"><span>Categoría</span><select id="fCat"><option value="">Todas</option>${CATS.map(c => `<option ${mvCat === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>` : ''}</div>
<div class="card list">${list}</div>`;
}
function viewSubs() {
const m = metrics(state), t = m.t;
const arr = [...state.subs].sort((a, b) => a.next < b.next ? -1 : 1);
return `<div class="head"><div><h1 class="h1">Suscripciones</h1><p class="muted">Costo mensualizado ${fmt(m.subsEq)} · anualizado ${fmt(m.subsEq * 12)}${m.subsShare !== null ? ' · ' + m.subsShare.toFixed(2) + '% del ingreso mensual' : ''}</p></div><button class="btn primary" data-add="sub"><i data-lucide="plus"></i>Nueva</button></div>
<div class="card list">${arr.length ? arr.map(x => { const dl = ddays(t, x.next); const mo = x.cycle === 'annual' ? x.amount / 12 : x.amount;
return `<div class="item"><div><b>${esc(x.name)}</b> <span class="pill ${x.usage === 'Bajo' ? 'red' : x.usage === 'Medio' ? 'amber' : 'green'}">uso ${x.usage.toLowerCase()}</span><div class="muted">${x.cycle === 'annual' ? 'Anual' : 'Mensual'} · próximo cobro ${x.next} (${dl === 0 ? 'hoy' : 'en ' + dl + ' d'}) · ${esc(x.category)}</div>${x.cycle === 'annual' ? `<div class="muted">Reserva mensual automática: <b>${fmt(mo)}</b> (costo total ${fmt(x.amount)})</div>` : ''}</div><div class="amt">${fmt(x.amount)}${origNote(x)}</div>${rowActions('sub', x.id)}</div>`; }).join('') : '<p class="muted pad">Aún no registras suscripciones.</p>'}</div>`;
}
function viewDebts() {
const total = sum(state.debts, d => d.balance);
return `<div class="head"><div><h1 class="h1">Deudas</h1><p class="muted">Saldo pendiente total: ${fmt(total)}</p></div><div class="row"><button class="btn" data-add="payment"><i data-lucide="hand-coins"></i>Abono</button><button class="btn primary" data-add="debt"><i data-lucide="plus"></i>Deuda</button></div></div>
${state.debts.length ? state.debts.map(d => { const pct = d.initial > 0 ? clamp((1 - d.balance / d.initial) * 100, 0, 100) : 0; const mi = d.rateType === 'annual' ? d.rateVal / 12 : d.rateVal; const dl = ddays(todayStr(), d.due);
return `<div class="card"><div class="item nb"><div><b>${esc(d.creditor)}</b><div class="muted">Interés ${d.rateVal}% ${d.rateType === 'annual' ? 'anual' : 'mensual'} (≈ ${fmt(d.balance * mi / 100)} al mes) · mínimo ${fmt(d.min)} · límite ${d.due} (${dl < 0 ? 'vencida hace ' + (-dl) + ' d' : dl === 0 ? 'hoy' : 'en ' + dl + ' d'})</div></div>${rowActions('debt', d.id, `<button class="ib" data-pay="${d.id}" aria-label="Abonar"><i data-lucide="hand-coins"></i></button>`)}</div><div class="bar"><i style="width:${pct}%"></i></div><div class="muted">Pendiente ${fmt(d.balance)} de ${fmt(d.initial)} · pagado ${pct.toFixed(0)}%</div></div>`; }).join('') : '<div class="card"><p class="muted">No tienes deudas registradas.</p></div>'}`;
}
function viewAudit() {
const m = metrics(state), a = audit(state, m); const sc = m.score; const tn = sc >= 70 ? 'ok' : sc >= 45 ? 'warn' : 'bad';
const P = m.parts;
return `<div class="head"><h1 class="h1">Auditoría y simulador</h1></div>
<div class="card"><div class="row score"><div class="ring ${tn}"><b>${sc}</b><small>/100</small></div><div><h3 class="h3">Puntaje de salud financiera</h3><p class="muted">Ahorro ${P.pSave.toFixed(0)}/35 · Deudas ${P.pDebt.toFixed(0)}/25 · Suscripciones ${P.pSubs.toFixed(0)}/20 · Balance ${P.pBal.toFixed(0)}/20</p></div></div>${a.tips.length ? `<h4 class="h4">Cómo subirlo</h4><ul class="lst">${a.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="muted">Tu puntaje está en el máximo posible con los datos actuales.</p>'}</div>
<div class="grid two">${a.cards.length ? a.cards.map(c => `<div class="card rec ${c.level}"><h4 class="h4">${esc(c.title)}</h4><p>${esc(c.text)}</p></div>`).join('') : '<div class="card"><p class="muted">Registra movimientos para recibir recomendaciones.</p></div>'}</div>
<div class="card"><h3 class="h3">¿Me lo puedo permitir?</h3><form id="sim" class="grid gap">${moneyHTML('price', 'Precio', { amt: '', cur: state.settings.inputCurrency })}<label class="fld"><span>Tipo de compra</span><select name="kind"><option value="once">Compra única</option><option value="monthly">Suscripción mensual</option><option value="annual">Suscripción anual</option></select></label></form><div id="simOut" class="mt"></div></div>`;
}
function bindSim() {
const f = $('#sim'); bindMoney(f);
const run = () => {
updateConv(f); const out = $('#simOut'); const raw = f.elements.price.value.trim(); if (raw === '') { out.innerHTML = '<p class="muted">Ingresa un precio para simular.</p>'; return; }
const mo = readMoney(f, 'price'); if (mo.err) { out.innerHTML = `<p class="err">${esc(mo.err)}</p>`; return; }
const r = simulate(state, mo.bob, f.elements.kind.value); const lab = { ok: 'Recomendado', warn: 'Precaución', bad: 'No recomendado' }[r.verdict];
out.innerHTML = `<div class="banner ${r.verdict}"><i data-lucide="${r.verdict === 'ok' ? 'circle-check' : r.verdict === 'warn' ? 'triangle-alert' : 'octagon-x'}"></i><div><b>${lab}</b>${r.commits ? ' — compromete tus pagos del ciclo: el dinero libre quedaría negativo.' : ''}</div></div>
<div class="grid kpis"><div class="card kpi"><div class="lbl">Dinero libre diario</div><div class="val">${fmt(r.m0.safe)} → ${fmt(r.m1.safe)}</div></div><div class="card kpi"><div class="lbl">Dinero libre del ciclo</div><div class="val">${fmt(r.m0.free)} → ${fmt(r.m1.free)}</div></div><div class="card kpi"><div class="lbl">Puntaje financiero</div><div class="val">${r.m0.score} → ${r.m1.score}</div></div></div>`; icons();
};
f.addEventListener('input', run); f.addEventListener('change', run); f.onsubmit = e => e.preventDefault(); run();
}
function viewSettings() {
const s = state.settings, fx = s.fx;
const sm = (k, l, v) => moneyHTML(k, l, { amt: v, cur: 'BOB' }, {});
return `<div class="head"><h1 class="h1">Ajustes</h1></div>
<div class="card"><h3 class="h3">Moneda y tipo de cambio</h3><p>Todo se calcula en bolivianos (Bs). Los montos en dólares se convierten al tipo de cambio del momento y la conversión se guarda en cada registro.</p><p><b>${rateLabel()}</b>${fx.date ? ` · fecha ${esc(fx.date)}` : ''}<br><span class="muted">${esc(fx.source || 'Sin fuente aún')}${fx.fetchedAt ? ' · consultado ' + new Date(fx.fetchedAt).toLocaleString('es-BO') : ''}</span></p>
<div class="row"><button class="btn" id="fxRef"><i data-lucide="refresh-cw"></i>Actualizar ahora</button></div>
<form id="fxForm" class="grid gap mt"><label class="chk"><input type="checkbox" name="manual" ${fx.manual ? 'checked' : ''}> <span>Usar tipo de cambio manual</span></label><label class="fld"><span>Bs por $us (manual)</span><input type="number" step="0.01" min="0.01" name="manualRate" value="${fx.manualRate ?? ''}"></label><div class="row end"><button class="btn primary">Guardar tipo de cambio</button></div></form></div>
<div class="card"><h3 class="h3">Mesada y ciclo</h3><form id="cfg" class="grid gap">${sm('allowance', 'Monto de la mesada / ingreso por ciclo', s.allowance)}${sm('initialBalance', 'Saldo inicial actual', s.initialBalance)}
<label class="fld"><span>Fecha del saldo inicial (se cuentan movimientos desde aquí)</span><input type="date" name="startDate" value="${s.startDate}" required></label>
<label class="fld"><span>Frecuencia</span><select name="frequency"><option value="weekly" ${s.frequency === 'weekly' ? 'selected' : ''}>Semanal</option><option value="biweekly" ${s.frequency === 'biweekly' ? 'selected' : ''}>Quincenal</option><option value="monthly" ${s.frequency === 'monthly' ? 'selected' : ''}>Mensual</option></select></label>
<label class="fld" id="fCut"><span>Día de corte del mes (1 a 28)</span><input type="number" name="cutDay" min="1" max="28" step="1" value="${s.cutDay}"></label>
<label class="fld" id="fAnc"><span>Fecha de un día de inicio de ciclo</span><input type="date" name="anchor" value="${s.anchor}"></label>
<div class="grid three"><label class="fld"><span>Necesidades %</span><input type="number" name="n" min="0" max="100" step="1" value="${s.split.n}"></label><label class="fld"><span>Deseos %</span><input type="number" name="w" min="0" max="100" step="1" value="${s.split.w}"></label><label class="fld"><span>Ahorro y deudas %</span><input type="number" name="sv" min="0" max="100" step="1" value="${s.split.s}"></label></div>
<label class="fld"><span>Umbral de gasto hormiga (Bs)</span><input type="number" name="hormigaMax" min="1" step="1" value="${s.hormigaMax}"></label>
<label class="fld"><span>Alerta de suscripciones sobre (% del ingreso)</span><input type="number" name="subsLimit" min="1" max="100" step="1" value="${s.subsLimit}"></label>
<p class="err hidden" id="cerr"></p><div class="row end"><button class="btn primary">Guardar configuración</button></div></form></div>
<div class="card"><h3 class="h3">Respaldo de datos</h3><p class="muted">Tus datos viven solo en este navegador. Exporta respaldos con frecuencia.</p><div class="row wrap"><button class="btn" id="expJson"><i data-lucide="download"></i>Exportar respaldo (.json)</button><button class="btn" id="impJson"><i data-lucide="upload"></i>Importar respaldo (.json)</button><button class="btn" id="expCsv"><i data-lucide="file-spreadsheet"></i>Exportar movimientos (.csv)</button></div><input type="file" id="file" accept=".json,application/json" class="hidden"></div>
<div class="card"><h3 class="h3">Datos</h3><div class="row wrap"><button class="btn" id="demo">Cargar datos de ejemplo</button><button class="btn danger" id="reset">Reiniciar todo a cero</button></div><p class="muted mt">Ambas acciones reemplazan lo que tienes. Exporta un respaldo antes.</p></div>`;
}
function bindSettings() {
const f = $('#cfg'); bindMoney(f);
const syncF = () => { const fr = f.elements.frequency.value; $('#fCut').classList.toggle('hidden', fr !== 'monthly'); $('#fAnc').classList.toggle('hidden', fr === 'monthly'); }; f.elements.frequency.onchange = syncF; syncF();
f.onsubmit = e => {
e.preventDefault(); const err = m => { const p = $('#cerr'); p.textContent = m; p.classList.remove('hidden'); };
const al = readMoney(f, 'allowance', true), ib = readMoney(f, 'initialBalance', true); if (al.err) return err('Mesada: ' + al.err); if (ib.err) return err('Saldo inicial: ' + ib.err);
const sd = f.elements.startDate.value; if (!validDate(sd)) return err('Fecha del saldo inicial inválida.');
const fr = f.elements.frequency.value, cut = Number(f.elements.cutDay.value), anc = f.elements.anchor.value;
if (fr === 'monthly' && !(Number.isInteger(cut) && cut >= 1 && cut <= 28)) return err('El día de corte debe ser un entero entre 1 y 28.');
if (fr !== 'monthly' && !validDate(anc)) return err('Indica una fecha válida de inicio de ciclo.');
const n = Number(f.elements.n.value), w = Number(f.elements.w.value), sv = Number(f.elements.sv.value);
if (![n, w, sv].every(x => Number.isFinite(x) && x >= 0) || Math.round(n + w + sv) !== 100) return err('Los porcentajes deben sumar exactamente 100.');
const hm = Number(f.elements.hormigaMax.value), sl = Number(f.elements.subsLimit.value);
if (!(hm > 0) || !(sl > 0 && sl <= 100)) return err('Revisa el umbral hormiga y el límite de suscripciones.');
Object.assign(state.settings, { allowance: al.bob, initialBalance: ib.bob, startDate: sd, frequency: fr, cutDay: fr === 'monthly' ? cut : state.settings.cutDay, anchor: fr === 'monthly' ? state.settings.anchor : anc, split: { n, w, s: sv }, hormigaMax: hm, subsLimit: sl });
applyDueSubs(state, todayStr()); save(); render(); toast('Configuración guardada.', 'ok');
};
$('#fxForm').onsubmit = e => {
e.preventDefault(); const man = e.target.elements.manual.checked, v = Number(e.target.elements.manualRate.value);
if (man && !(v > 1 && v < 100)) return toast('Ingresa un tipo de cambio manual válido (entre 1 y 100).', 'bad');
state.settings.fx.manual = man; if (e.target.elements.manualRate.value !== '') state.settings.fx.manualRate = v; save(); render(); toast('Tipo de cambio guardado.', 'ok');
};
$('#fxRef').onclick = () => refreshRate(true);
$('#expJson').onclick = () => download(`mi-contador-respaldo-${todayStr()}.json`, JSON.stringify({ app: 'mi-contador-personal', version: VERSION, exportedAt: new Date().toISOString(), data: state }, null, 2), 'application/json');
$('#expCsv').onclick = () => download(`mi-contador-movimientos-${todayStr()}.csv`, toCSV(state), 'text/csv;charset=utf-8');
$('#impJson').onclick = () => $('#file').click();
$('#file').onchange = ev => {
const file = ev.target.files[0]; if (!file) return; const rd = new FileReader();
rd.onload = () => { let obj; try { obj = JSON.parse(rd.result); } catch (e) { return toast('El archivo no es un JSON válido.', 'bad'); }
const bad = validateBackup(obj); if (bad) return toast(bad, 'bad');
confirmBox('Importar este respaldo reemplazará todos los datos actuales de esta app. ¿Continuar?', () => { state = migrate(obj.data || obj); applyDueSubs(state, todayStr()); save(); render(); refreshRate(false); toast('Respaldo importado.', 'ok'); }, 'Importar y reemplazar'); };
rd.onerror = () => toast('No se pudo leer el archivo.', 'bad'); rd.readAsText(file); ev.target.value = '';
};
$('#demo').onclick = () => confirmBox('Se reemplazarán tus datos actuales por datos de ejemplo. ¿Continuar?', () => { state = demoData(state); save(); render(); toast('Datos de ejemplo cargados.', 'ok'); }, 'Cargar ejemplo');
$('#reset').onclick = () => confirmBox('Se borrarán TODOS tus ingresos, gastos, suscripciones, deudas y ajustes de esta app. Esta acción no se puede deshacer.', () => { const fx = state.settings.fx, th = state.settings.theme; state = defaultState(); state.settings.fx = fx; state.settings.theme = th; save(); render(); toast('Todo reiniciado a cero.', 'ok'); }, 'Borrar todo');
}
function download(name, text, mime) { const a = document.createElement('a'); const url = URL.createObjectURL(new Blob([text], { type: mime })); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
function init() {
load(); const changed = applyDueSubs(state, todayStr()); if (changed) save(); applyTheme();
document.addEventListener('click', e => {
const b = e.target.closest('button'); if (!b) return;
if (b.dataset.nav) { view = b.dataset.nav; render(); }
else if (b.dataset.cur) { state.settings.inputCurrency = b.dataset.cur; save(); renderChrome(); toast('Los nuevos montos se ingresarán en ' + (b.dataset.cur === 'USD' ? 'dólares ($us)' : 'bolivianos (Bs)') + '.', 'ok'); }
else if (b.id === 'themeBtn') { state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark'; save(); render(); }
else if (b.id === 'fxchip') refreshRate(true);
else if (b.dataset.add) ({ expense: formExpense, income: formIncome, sub: formSub, debt: formDebt, payment: () => formPayment() })[b.dataset.add]();
else if (b.dataset.edit) { const [k, id] = b.dataset.edit.split(':'); ({ expense: formExpense, income: formIncome, sub: formSub, debt: formDebt, payment: id2 => formPayment(id2) })[k](id); }
else if (b.dataset.del) { const [k, id] = b.dataset.del.split(':'); removeItem(k, id); }
else if (b.dataset.pay) formPayment(null, b.dataset.pay);
else if (b.dataset.tab) { mvTab = b.dataset.tab; render(); }
});
document.addEventListener('change', e => { if (e.target.id === 'fMonth') { mvMonth = e.target.value; render(); } if (e.target.id === 'fCat') { mvCat = e.target.value; render(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
render(); refreshRate(false);
setInterval(() => refreshRate(false), 30 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (applyDueSubs(state, todayStr())) { save(); render(); } const f = state.settings.fx; if (!f.fetchedAt || Date.now() - new Date(f.fetchedAt) > 10 * 60 * 1000) refreshRate(false); } });
window.addEventListener('online', () => refreshRate(false));
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
}
if (typeof document !== 'undefined') window.addEventListener('DOMContentLoaded', () => { (function wait(n) { if (window.Chart && window.lucide || n > 40) init(); else setTimeout(() => wait(n + 1), 100); })(0); });
