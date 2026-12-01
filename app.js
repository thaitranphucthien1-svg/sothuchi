// ===== Sổ Thu Chi Gia Đình – ứng dụng chính =====
import * as C from './calc.js';
import * as DB from './db.js';
import { icon } from './icons.js';

export const APP_VERSION = '1.1.0';

const $app = document.getElementById('app');
const $sheetRoot = document.getElementById('sheet-root');
const $toastRoot = document.getElementById('toast-root');

const AVATARS = ['👨', '👩', '👴', '👵', '🧔', '👱‍♀️', '👦', '👧', '🧑', '👶', '🏠', '⭐'];
const NAME_SUGGEST = ['Ba', 'Má', 'Vợ', 'Chồng', 'Con'];

const state = {
  user: null, bookId: null, book: null, me: null,
  members: [], memberMap: new Map(),
  baseFrom: null, baseTx: [], oldTx: new Map(), oldUnsubs: new Map(),
  idx: new Map(), all: [],
  sync: { pending: false, fromCache: true, loaded: false },
  today: C.todayVN(),
  tab: 'home',
  statMode: 'week', statAnchor: C.todayVN(), statClip: null,
  histMonth: C.todayVN(), histFilter: 'all',
  openCards: loadPref('openCards', { day: true, week: false, month: true, quarter: false }),
  navStack: [], scrollByTab: {},
  started: false,
};
let unsubs = [];
let sheetOpen = false;
let renderQueued = false;
const lastVals = new Map();

// ---------- Tiện ích ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function loadPref(k, d) { try { const v = localStorage.getItem('pref:' + k); return v ? JSON.parse(v) : d; } catch { return d; } }
function savePref(k, v) { try { localStorage.setItem('pref:' + k, JSON.stringify(v)); } catch {} }
function signed(n) { return (n > 0 ? '+' : '') + C.fmtVND(n); }
function fitCls(str) { const l = str.length; return l <= 12 ? '' : l <= 15 ? 'sm' : 'xs'; }
function amountWords(n) {
  if (!n) return '';
  let r = n; const parts = [];
  for (const [v, u] of [[1e9, 'tỷ'], [1e6, 'triệu'], [1e3, 'nghìn']]) {
    const q = Math.floor(r / v);
    if (q) { parts.push(`${C.fmtNumber(q)} ${u}`); r %= v; }
  }
  if (r) parts.push(String(r));
  return parts.join(' ') + ' đồng';
}
function shortMoney(n) {
  const a = Math.abs(n), t = (x) => String(Math.round(x * 10) / 10).replace('.', ',');
  if (a >= 1e9) return t(a / 1e9) + ' tỷ';
  if (a >= 1e6) return t(a / 1e6) + 'tr';
  if (a >= 1e3) return Math.round(a / 1e3) + 'k';
  return String(a);
}
const timeFmt = new Intl.DateTimeFormat('vi-VN', { timeZone: C.TZ, hour: '2-digit', minute: '2-digit', hour12: false });
const dtFmt = new Intl.DateTimeFormat('vi-VN', { timeZone: C.TZ, hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', hour12: false });
function dayWord(d) {
  if (d === state.today) return 'Hôm nay';
  if (d === C.addDays(state.today, -1)) return 'Hôm qua';
  if (d === C.addDays(state.today, 1)) return 'Ngày mai';
  return C.weekdayName(d);
}
function memberOf(uid) { return state.memberMap.get(uid); }

// ---------- Thông báo ----------
function toast(msg, type = 'ok', ms = 2600) {
  const el = document.createElement('div');
  el.className = 'toast' + (type === 'err' ? ' err' : '');
  el.innerHTML = `<span class="ok">${icon(type === 'err' ? 'x' : 'check', 18)}</span><span>${esc(msg)}</span>`;
  $toastRoot.appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, ms);
}
function errText(e) {
  const c = (e && e.code) || '';
  if (c.includes('permission-denied')) return 'Bạn không có quyền thực hiện thao tác này.';
  if (c.includes('not-found')) return 'Giao dịch này đã bị xóa bởi người khác.';
  if (c.includes('unavailable')) return 'Mất kết nối – dữ liệu sẽ tự đồng bộ khi có mạng.';
  return (e && e.message) || 'Có lỗi xảy ra.';
}

// ---------- Hộp xác nhận ----------
function confirmDialog({ title, text, ok = 'Đồng ý', cancel = 'Hủy', danger = true, ic = 'trash' }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="backdrop dialog-backdrop"></div>
      <div class="dialog" role="alertdialog" aria-modal="true">
        <div class="dic" ${danger ? '' : 'style="background:var(--purple-bg);color:var(--purple)"'}>${icon(ic, 28)}</div>
        <h4>${esc(title)}</h4><p>${text}</p>
        <div class="btn-row"><button class="btn soft small" data-r="0">${esc(cancel)}</button>
        <button class="btn small ${danger ? 'danger' : 'primary'}" data-r="1">${esc(ok)}</button></div>
      </div>`;
    document.body.appendChild(wrap);
    const done = (v) => { wrap.remove(); resolve(v); };
    wrap.querySelector('.dialog-backdrop').onclick = () => done(false);
    wrap.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => done(b.dataset.r === '1')));
  });
}
function promptDialog({ title, text, placeholder = '', type = 'text', ok = 'Lưu' }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="backdrop dialog-backdrop"></div>
      <div class="dialog" role="dialog" aria-modal="true">
        <div class="dic" style="background:var(--purple-bg);color:var(--purple)">${icon('key', 28)}</div>
        <h4>${esc(title)}</h4><p>${esc(text)}</p>
        <div class="field" style="box-shadow:none;background:#F7F4EE;margin:0 0 14px"><input type="${type}" placeholder="${esc(placeholder)}" /></div>
        <div class="btn-row"><button class="btn soft small" data-r="0">Hủy</button><button class="btn primary small" data-r="1">${esc(ok)}</button></div>
      </div>`;
    document.body.appendChild(wrap);
    const inp = wrap.querySelector('input'); inp.focus();
    const done = (v) => { wrap.remove(); resolve(v); };
    wrap.querySelector('.dialog-backdrop').onclick = () => done(null);
    wrap.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => done(b.dataset.r === '1' ? inp.value : null)));
  });
}

// ---------- Bảng trượt ----------
function openSheet(html, cls, onMount) {
  const replacing = sheetOpen;
  if (sheetOpen) closeSheetNow(false);
  $sheetRoot.innerHTML = `<div class="backdrop" data-sheet-close></div>
    <div class="sheet ${cls}" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div>`;
  sheetOpen = true;
  if (replacing) history.replaceState({ sheet: true }, ''); else history.pushState({ sheet: true }, '');
  $sheetRoot.querySelector('[data-sheet-close]').onclick = closeSheet;
  $sheetRoot.querySelectorAll('[data-x]').forEach((b) => (b.onclick = closeSheet));
  onMount && onMount($sheetRoot.querySelector('.sheet'));
}
function closeSheet() { if (sheetOpen) history.back(); }
function closeSheetNow(animated = true) {
  sheetOpen = false;
  const nodes = [...$sheetRoot.children];
  if (!animated) { $sheetRoot.innerHTML = ''; return; }
  nodes.forEach((n) => n.classList.add('closing'));
  setTimeout(() => nodes.forEach((n) => n.remove()), 200);
  if (window.__pendingReload) setTimeout(() => location.reload(), 250);
}

window.addEventListener('popstate', () => {
  if (sheetOpen) { closeSheetNow(); return; }
  const prev = state.navStack.pop();
  if (!prev) return;
  state.tab = prev.tab; state.statMode = prev.statMode; state.statAnchor = prev.statAnchor; state.statClip = prev.statClip;
  state.histMonth = prev.histMonth;
  renderShellNav(); renderView();
  requestAnimationFrame(() => window.scrollTo(0, prev.scroll));
});
history.scrollRestoration = 'manual';

function navigate(to) {
  state.navStack.push({ tab: state.tab, statMode: state.statMode, statAnchor: state.statAnchor, statClip: state.statClip, histMonth: state.histMonth, scroll: window.scrollY });
  history.pushState({ nav: state.navStack.length }, '');
  Object.assign(state, to);
  renderShellNav(); renderView();
  window.scrollTo(0, 0);
}

// ================= KHỞI ĐỘNG =================
async function boot() {
  registerSW();
  if (!DB.isConfigured()) return renderNotConfigured();
  try {
    await DB.init();
  } catch (e) {
    console.error(e);
    return renderFatal('Không tải được phần mềm. Vui lòng kiểm tra Internet rồi mở lại.');
  }
  DB.onAuth(async (u) => {
    stopAll();
    state.user = u;
    if (!u) return renderAuth();
    await route();
  });
  setInterval(() => {
    const t = C.todayVN();
    if (t !== state.today) {
      state.today = t;
      if (state.started && isStaff()) { const b = state.bookId; stopMain(); startMain(b); }
      else if (state.started) { renderHeader(); renderView(); }
    }
  }, 30000);
  window.addEventListener('online', updateSync);
  window.addEventListener('offline', updateSync);
}

function stopAll() {
  unsubs.forEach((u) => { try { u(); } catch {} });
  unsubs = [];
  state.oldUnsubs.forEach((u) => { try { u(); } catch {} });
  state.oldUnsubs.clear(); state.oldTx.clear();
  Object.assign(state, { bookId: null, book: null, me: null, members: [], baseTx: [], all: [], idx: new Map(), started: false, navStack: [] });
  state.memberMap = new Map();
  state.sync = { pending: false, fromCache: true, loaded: false };
}

const isStaff = () => !!(state.me && state.me.role === 'staff');
function getJoinRole() { return new URLSearchParams(location.search).get('nv') === '1' ? 'staff' : 'member'; }
function getJoinParam() {
  const j = new URLSearchParams(location.search).get('join');
  return j && /^[A-Za-z0-9]{6,40}$/.test(j) ? j : null;
}
function clearJoinParam() {
  const u = new URL(location.href); u.searchParams.delete('join'); u.searchParams.delete('nv');
  history.replaceState(history.state, '', u.pathname + u.search + u.hash);
}

async function route() {
  const uid = state.user.uid;
  const join = getJoinParam();
  let bookId = join;
  if (!bookId) {
    const ud = await DB.getUserDoc(uid);
    bookId = (ud && ud.bookId) || localStorage.getItem('book:' + uid);
  }
  if (!bookId) return renderOnboarding();
  watchMembership(bookId, !!join);
}

function watchMembership(bookId, joining) {
  const uid = state.user.uid;
  let mode = null;
  const un = DB.watchMyMember(bookId, uid, async (m) => {
    if (m && m.status === 'approved') {
      const roleChanged = mode === 'main' && state.me && state.me.role !== m.role;
      state.me = m;
      if (roleChanged) {
        stopMain(); startMain(bookId);
        toast(m.role === 'staff' ? 'Quyền của bạn đã đổi: chỉ nhập thu chi.' : 'Quyền của bạn đã đổi: xem tất cả.', 'ok', 3500);
      } else if (mode !== 'main') {
        mode = 'main';
        if (joining) { await DB.setUserBook(uid, bookId).catch(() => {}); clearJoinParam(); joining = false; }
        try { localStorage.setItem('book:' + uid, bookId); } catch {}
        startMain(bookId);
      } else { renderHeader(); }
    } else if (m && m.status === 'pending') {
      mode = 'pending'; stopMain(); renderWaiting(bookId);
    } else {
      if (mode === 'main') toast('Quyền truy cập sổ này đã bị thu hồi.', 'err', 4000);
      mode = 'none'; stopMain();
      if (joining) renderJoin(bookId); else renderRemoved();
    }
  });
  unsubs.push(un);
}

function stopMain() {
  if (!state.started) return;
  state.started = false;
  // giữ lại listener thành viên (phần tử đầu tiên), hủy các listener dữ liệu
  const keep = unsubs.shift();
  unsubs.forEach((u) => { try { u(); } catch {} });
  unsubs = keep ? [keep] : [];
  state.oldUnsubs.forEach((u) => u()); state.oldUnsubs.clear(); state.oldTx.clear();
  state.baseTx = []; state.all = []; state.idx = new Map();
}

// ================= DỮ LIỆU =================
function startMain(bookId) {
  state.bookId = bookId; state.started = true;
  state.today = C.todayVN();
  state.statAnchor = state.today; state.histMonth = state.today;
  // Theo dõi thời gian thực từ đầu quý trước (đủ cho trang chủ & so sánh kỳ trước).
  // Dữ liệu cũ hơn chỉ tải khi người dùng xem tới → tiết kiệm lượt đọc của gói miễn phí.
  state.baseFrom = C.period('quarter', C.shift('quarter', state.today, -1)).start;
  state.tab = 'home'; state.navStack = [];
  renderShell();
  unsubs.push(DB.watchBook(bookId, (b) => { state.book = b; renderHeader(); }));
  if (isStaff()) {
    // Nhân viên: chỉ tải các khoản chính mình nhập hôm nay, không tải thành viên, không có tổng
    unsubs.push(DB.watchMyTransactions(bookId, state.user.uid, state.today, (list, meta) => {
      state.baseTx = list;
      state.sync.pending = meta.hasPendingWrites; state.sync.fromCache = meta.fromCache; state.sync.loaded = true;
      rebuild(); updateSync();
    }, (e) => toast(errText(e), 'err')));
    return;
  }
  unsubs.push(DB.watchMembers(bookId, (list) => {
    state.members = list; state.memberMap = new Map(list.map((m) => [m.uid, m]));
    renderHeader(); scheduleRender();
  }));
  unsubs.push(DB.watchTransactions(bookId, state.baseFrom, null, (list, meta) => {
    state.baseTx = list;
    state.sync.pending = meta.hasPendingWrites; state.sync.fromCache = meta.fromCache; state.sync.loaded = true;
    rebuild(); updateSync();
  }, (e) => toast(errText(e), 'err')));
}

/** Tải thêm dữ liệu các năm cũ khi người dùng xem tới */
function ensureRange(start, end) {
  if (!state.bookId || start >= state.baseFrom) return;
  const y0 = C.parse(start).y, y1 = C.parse(end).y;
  const lastOld = C.addDays(state.baseFrom, -1);
  for (let y = y0; y <= y1; y++) {
    const from = `${y}-01-01`;
    if (from > lastOld || state.oldUnsubs.has(y)) continue;
    const to = `${y}-12-31` < lastOld ? `${y}-12-31` : lastOld;
    const un = DB.watchTransactions(state.bookId, from, to, (list) => { state.oldTx.set(y, list); rebuild(); });
    state.oldUnsubs.set(y, un);
  }
}

function rebuild() {
  const map = new Map();
  for (const list of state.oldTx.values()) for (const t of list) map.set(t.id, t);
  for (const t of state.baseTx) map.set(t.id, t);
  state.all = [...map.values()];
  state.idx = C.buildIndex(state.all);
  scheduleRender();
}

function scheduleRender() {
  if (renderQueued || !state.started) return;
  renderQueued = true;
  requestAnimationFrame(() => { renderQueued = false; if (state.started) renderView(); });
}

function updateSync() {
  const el = document.getElementById('sync');
  if (!el) return;
  let s = 'ok', ic = 'cloudOk', title = 'Đã đồng bộ';
  if (!navigator.onLine) { s = 'offline'; ic = 'cloudOff'; title = 'Đang ngoại tuyến'; }
  else if (state.sync.pending || state.sync.fromCache) { s = 'syncing'; ic = 'cloudSync'; title = 'Đang đồng bộ'; }
  el.className = 'sync ' + s; el.innerHTML = icon(ic, 22); el.setAttribute('aria-label', title); el.dataset.state = s;
}

// ================= KHUNG GIAO DIỆN =================
function renderShell() {
  if (isStaff()) {
    $app.innerHTML = `<header class="topbar" id="topbar"></header><main id="main" class="staff-main"></main>`;
    renderHeader(); renderView(); updateSync();
    return;
  }
  $app.innerHTML = `
    <header class="topbar" id="topbar"></header>
    <main id="main"></main>
    <div class="float-actions hidden" id="float">
      <button class="thu" data-act="add" data-type="thu">${icon('plus', 22)} Thu</button>
      <button class="chi" data-act="add" data-type="chi">${icon('minus', 22)} Chi</button>
    </div>
    <nav class="bottom-nav"><div class="inner">
      <button data-tab="home">${'<span class="pill">' + icon('home', 22) + '</span>'}Trang chủ</button>
      <button data-tab="history">${'<span class="pill">' + icon('history', 22) + '</span>'}Lịch sử</button>
      <button data-tab="stats">${'<span class="pill">' + icon('chart', 22) + '</span>'}Thống kê</button>
    </div></nav>`;
  renderHeader(); renderShellNav(); renderView(); updateSync();
}

function renderHeader() {
  const el = document.getElementById('topbar');
  if (!el) return;
  const me = state.me || {};
  const pending = state.members.filter((m) => m.status === 'pending').length;
  const isOwner = state.book && state.user && state.book.ownerUid === state.user.uid;
  el.innerHTML = `
    <div class="titles">
      <div class="hello">Xin chào, ${esc(me.name || '')} ${esc(me.icon || '')}</div>
      <div class="today">${C.weekdayName(state.today)}, ${C.fmtDate(state.today)}</div>
    </div>
    <button class="sync" id="sync" data-act="sync-info"></button>
    <button class="icon-btn family-btn" data-act="family" aria-label="${isStaff() ? 'Tài khoản' : 'Gia đình'}">${icon(isStaff() ? 'key' : 'users', 22)}
      ${isOwner && pending ? `<span class="badge-dot">${pending}</span>` : ''}</button>`;
  updateSync();
}

function renderShellNav() {
  document.querySelectorAll('.bottom-nav [data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === state.tab));
  const f = document.getElementById('float');
  if (f) f.classList.toggle('hidden', state.tab === 'home');
}

function renderView() {
  const main = document.getElementById('main');
  if (!main) return;
  let html = '';
  if (isStaff()) html = viewStaff();
  else if (state.tab === 'home') html = viewHome();
  else if (state.tab === 'history') html = viewHistory();
  else html = viewStats();
  main.innerHTML = `<div class="view">${html}</div>`;
  animateNumbers(main);
}

/** Hiệu ứng đếm số khi số tiền thay đổi */
function animateNumbers(root) {
  root.querySelectorAll('[data-k]').forEach((el) => {
    const k = el.dataset.k, v = Number(el.dataset.v), old = lastVals.get(k);
    if (!state.sync.loaded) return; // lần tải đầu: hiện ngay, không chạy hiệu ứng
    lastVals.set(k, v);
    if (old === undefined || old === v || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const sign = el.dataset.sign === '1', t0 = performance.now(), dur = 500;
    const step = (t) => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      const cur = Math.round(old + (v - old) * e);
      el.textContent = sign ? signed(cur) : C.fmtVND(cur);
      if (p >= 1) el.style.setProperty('--len', el.textContent.length);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}
function money(v, key, { sign = false } = {}) {
  const s = sign ? signed(v) : C.fmtVND(v);
  return `<span class="amt num ${fitCls(s)}" style="--len:${s.length}" data-k="${key}" data-v="${v}" data-sign="${sign ? 1 : 0}">${s}</span>`;
}
function trio(r, keyPrefix, goText) {
  return `
    <div class="tile thu"><small>${icon('in', 16)} Tiền thu</small>${money(r.thu, keyPrefix + 't')}</div>
    <div class="tile chi"><small>${icon('out', 16)} Tiền chi</small>${money(r.chi, keyPrefix + 'c')}</div>
    <div class="tile con ${r.con < 0 ? 'neg' : ''}"><div class="conwrap"><small>${icon('wallet', 16)} Còn lại</small>${money(r.con, keyPrefix + 'r', { sign: true })}</div>
      ${goText ? `<span class="go">${goText}${icon('right', 18)}</span>` : ''}</div>`;
}

// ---------- Trang chủ ----------
function viewHome() {
  const t = state.today;
  const cards = [
    { mode: 'day', title: 'Hôm nay', ic: 'sun', sub: `${C.weekdayName(t)}, ${C.fmtDate(t)}` },
    { mode: 'week', title: 'Tuần này', ic: 'calWeek', sub: C.period('week', t).label.replace('Tuần ', '') },
    { mode: 'month', title: 'Tháng này', ic: 'calendar', sub: C.period('month', t).label },
    { mode: 'quarter', title: 'Quý này', ic: 'layers', sub: C.period('quarter', t).label },
  ];
  const cardsHtml = cards.map((c) => {
    const r = C.totals(state.idx, c.mode, t);
    const open = !!state.openCards[c.mode];
    return `<div class="pcard pc-${c.mode} ${open ? 'open' : ''}">
      <button class="pcard-head" data-act="toggle" data-mode="${c.mode}" aria-expanded="${open}">
        <div class="pcard-icon">${icon(c.ic, 22)}</div>
        <div class="pcard-title"><b>${c.title}</b><span>${esc(c.sub)}</span></div>
        <div class="pcard-mini num ${r.con < 0 ? 'neg' : ''}">${signed(r.con)}</div>
        <div class="chev">${icon('down', 20)}</div>
      </button>
      <div class="pcard-body"><button class="trio" data-act="drill" data-mode="${c.mode}" data-anchor="${t}">${trio(r, 'h' + c.mode, 'Chi tiết')}</button></div>
    </div>`;
  }).join('');

  const todays = (state.idx.get(t)?.items || []).slice().sort((a, b) => b.clientAt - a.clientAt);
  const list = todays.length
    ? `<div class="list">${todays.map(txRow).join('')}</div>`
    : `<div class="empty">${icon('inbox', 40)}Hôm nay chưa có khoản thu chi nào.<br/>Nhấn nút <b style="color:var(--mint)">Thêm tiền thu</b> hoặc <b style="color:var(--coral)">Thêm tiền chi</b> ở trên.</div>`;

  return `
    <div class="big-actions">
      <button class="big-btn thu" data-act="add" data-type="thu"><span class="bubble">${icon('plus', 26)}</span>Thêm tiền thu</button>
      <button class="big-btn chi" data-act="add" data-type="chi"><span class="bubble">${icon('minus', 26)}</span>Thêm tiền chi</button>
    </div>
    <div class="section-title">Tổng quan</div>
    ${cardsHtml}
    <div class="section-title">Giao dịch hôm nay</div>
    ${list}
    ${state.sync.loaded ? '' : '<div class="spinner"></div>'}`;
}

// ---------- Màn hình nhân viên: chỉ nhập, không thấy tổng ----------
function viewStaff() {
  const mine = state.all.filter((t) => t.date === state.today && t.createdBy === state.user.uid).sort((a, b) => b.clientAt - a.clientAt);
  const list = mine.length
    ? `<div class="list">${mine.map(txRow).join('')}</div>
       <div class="by-line">Nhập sai? Nhấn vào khoản đó để sửa hoặc xóa (trong ngày).</div>`
    : `<div class="empty">${icon('inbox', 40)}Hôm nay bạn chưa nhập khoản nào.</div>`;
  return `
    <div class="staff-badge">${icon('lock', 16)} Chế độ nhân viên – chỉ nhập thu chi${state.book ? ` · ${esc(state.book.name)}` : ''}</div>
    <div class="big-actions">
      <button class="big-btn thu" data-act="add" data-type="thu"><span class="bubble">${icon('plus', 26)}</span>Thêm tiền thu</button>
      <button class="big-btn chi" data-act="add" data-type="chi"><span class="bubble">${icon('minus', 26)}</span>Thêm tiền chi</button>
    </div>
    <div class="section-title">Khoản bạn đã nhập hôm nay (${mine.length})</div>
    ${list}
    ${state.sync.loaded ? '' : '<div class="spinner"></div>'}`;
}

function txRow(t) {
  const m = memberOf(t.createdBy);
  const who = (m ? `${m.icon || ''} ${m.name}` : t.createdByName || '') + (m && m.role === 'staff' ? ' · NV' : '');
  const time = t.clientAt ? timeFmt.format(new Date(t.clientAt)) : '';
  const note = t.note || (t.type === 'thu' ? 'Tiền thu' : 'Tiền chi');
  return `<button class="tx ${t.type}" data-act="edit" data-id="${esc(t.id)}">
    <span class="tx-ic">${icon(t.type === 'thu' ? 'in' : 'out', 22)}</span>
    <span class="tx-main"><span class="tx-note" style="display:block">${esc(note)}</span>
      <span class="tx-meta">${t.pending ? '<span class="pending-dot" title="Chờ đồng bộ"></span>' : ''}${esc(who)}${time ? ' · ' + time : ''}</span></span>
    <span class="tx-amt num">${t.type === 'thu' ? '+' : '−'}${C.fmtVND(t.amount)}</span>
  </button>`;
}

// ---------- Lịch sử ----------
function viewHistory() {
  const p = C.period('month', state.histMonth);
  ensureRange(p.start, p.end);
  const days = [];
  for (const [d, e] of state.idx) if (d >= p.start && d <= p.end) days.push([d, e]);
  days.sort((a, b) => (a[0] < b[0] ? 1 : -1));
  const f = state.histFilter;
  const r = C.totals(state.idx, 'month', state.histMonth);
  let body = '';
  for (const [d, e] of days) {
    const items = e.items.filter((x) => f === 'all' || x.type === f).sort((a, b) => b.clientAt - a.clientAt);
    if (!items.length) continue;
    body += `<div class="day-head"><b>${dayWord(d)}, ${C.fmtDM(d)}</b>
      <span class="num"><span style="color:var(--mint)">+${C.fmtNumber(e.thu)}</span> · <span style="color:var(--coral)">−${C.fmtNumber(e.chi)}</span></span></div>
      <div class="list">${items.map(txRow).join('')}</div>`;
  }
  if (!body) body = `<div class="empty" style="margin-top:14px">${icon('inbox', 40)}Không có giao dịch nào trong ${p.label.toLowerCase()}.</div>`;
  return `
    <div class="pnav">
      <button class="arrow" data-act="hist-prev" aria-label="Tháng trước">${icon('left', 24)}</button>
      <div class="label">${p.label}<small>${C.fmtDate(p.start)} – ${C.fmtDate(p.end)}</small></div>
      <button class="arrow" data-act="hist-next" aria-label="Tháng sau">${icon('right', 24)}</button>
    </div>
    <div class="summary3 trio">${trio(r, 'hist')}</div>
    <div class="chips" style="margin-top:14px">
      <button class="chip ${f === 'all' ? 'on' : ''}" data-act="hist-filter" data-f="all">Tất cả</button>
      <button class="chip ${f === 'thu' ? 'on' : ''}" data-act="hist-filter" data-f="thu">Tiền thu</button>
      <button class="chip ${f === 'chi' ? 'on' : ''}" data-act="hist-filter" data-f="chi">Tiền chi</button>
    </div>
    ${body}`;
}

// ---------- Thống kê ----------
function viewStats() {
  const mode = state.statMode, anchor = state.statAnchor, clip = state.statClip;
  const p = C.period(mode, anchor);
  const prevP = C.period(mode, C.shift(mode, anchor, -1));
  ensureRange(prevP.start, p.end);

  const r = clip ? C.sumRange(state.idx, clip.start, clip.end) : C.totals(state.idx, mode, anchor);
  let label = p.label, range = `${C.fmtDate(p.start)} – ${C.fmtDate(p.end)}`;
  if (clip) { label = clip.label; range = `${C.fmtDate(clip.start)} – ${C.fmtDate(clip.end)} (phần thuộc tháng ${C.parse(clip.start).m})`; }
  const isNow = !clip && p.start === C.period(mode, state.today).start;

  let ins;
  if (clip) {
    ins = r.thu || r.chi
      ? [{ tone: r.con >= 0 ? 'good' : 'bad', text: r.con >= 0 ? `Phần tuần này thu nhiều hơn chi ${C.fmtVND(r.con)}.` : `Phần tuần này chi nhiều hơn thu ${C.fmtVND(-r.con)}.` }]
      : [{ tone: 'neutral', text: 'Phần tuần này chưa có khoản thu chi nào.' }];
  } else ins = C.insights(state.idx, mode, anchor, state.today);

  let kids = C.children(mode, anchor);
  if (clip) kids = kids.filter((k) => k.start >= clip.start && k.start <= clip.end);
  const kidVals = kids.map((k) => ({ k, r: C.totalsOfChild(state.idx, k) }));

  const back = state.navStack.length ? `<button class="backbar" data-act="back">${icon('back', 20)} Quay lại</button>` : '';
  let detail = '';
  if (mode === 'day') {
    const items = (state.idx.get(anchor)?.items || []).slice().sort((a, b) => b.clientAt - a.clientAt);
    detail = `<div class="section-title">Các giao dịch</div>` + (items.length ? `<div class="list">${items.map(txRow).join('')}</div>`
      : `<div class="empty">${icon('inbox', 40)}Ngày này không có giao dịch.</div>`);
  } else {
    const childName = { week: 'Từng ngày', month: 'Từng tuần', quarter: 'Từng tháng', year: 'Từng quý' }[mode];
    detail = `
      <div class="chart-card">
        <div class="legend"><span><i style="background:var(--mint-2)"></i>Tiền thu</span><span><i style="background:var(--coral-2)"></i>Tiền chi</span></div>
        <div class="chart">${barChart(kidVals)}</div>
      </div>
      <div class="section-title">${childName} · nhấn để xem chi tiết</div>
      <div class="rows">${kidVals.map(({ k, r: kr }, i) => {
        const cur = state.today >= k.start && state.today <= k.end;
        return `<button class="row ${cur ? 'today-row' : ''}" data-act="drill-child" data-i="${i}">
          <div class="r-main"><div class="r-title">${esc(k.label)}${cur ? ' <span style="color:var(--yellow);font-size:13px">● hiện tại</span>' : ''}</div>
          <div class="r-sub num"><span class="t">+${C.fmtNumber(kr.thu)}</span><span class="c">−${C.fmtNumber(kr.chi)}</span></div></div>
          <div class="r-con num ${kr.con < 0 ? 'neg' : ''}">${signed(kr.con)}</div>${icon('right', 20, 'go')}
        </button>`;
      }).join('')}</div>`;
  }
  state._kids = kids;

  return `
    ${back}
    <div class="seg" role="tablist">${C.MODES.map((m) => `<button class="${m === mode ? 'on' : ''}" data-act="mode" data-mode="${m}">${C.MODE_LABEL[m]}</button>`).join('')}</div>
    <div class="pnav">
      <button class="arrow" data-act="stat-prev" aria-label="Trước">${icon('left', 24)}</button>
      <div class="label">${esc(label)}<small>${isNow ? 'Hiện tại · ' : ''}${range}</small></div>
      <button class="arrow" data-act="stat-next" aria-label="Sau">${icon('right', 24)}</button>
    </div>
    <div class="summary3 trio">${trio(r, 'st')}</div>
    <div class="insights"><h4>${icon('sparkles', 18)} Nhận xét</h4>${ins.map((x) => `<p class="${x.tone}">${esc(x.text)}</p>`).join('')}</div>
    ${!isNow && !clip ? `<button class="btn soft small" style="margin-top:12px" data-act="stat-now">${icon('calendar', 18)} Về ${C.MODE_LABEL[mode].toLowerCase()} hiện tại</button>` : ''}
    ${detail}`;
}

function barChart(kv) {
  const n = kv.length; if (!n) return '';
  const W = 340, H = 200, top = 24, bottom = 30, left = 6, right = 6;
  const max = Math.max(1, ...kv.map(({ r }) => Math.max(r.thu, r.chi)));
  const gw = (W - left - right) / n, bw = Math.min(24, gw * 0.34), ch = H - top - bottom;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ thu chi">`;
  for (let i = 0; i <= 2; i++) { const y = top + (ch * i) / 2; s += `<line x1="${left}" x2="${W - right}" y1="${y}" y2="${y}" stroke="#F0EBE2" stroke-dasharray="3 4"/>`; }
  kv.forEach(({ k, r }, i) => {
    const cx = left + gw * i + gw / 2;
    const hT = (r.thu / max) * ch, hC = (r.chi / max) * ch;
    const xT = cx - bw - 2, xC = cx + 2;
    s += `<g class="bar" data-act="drill-child" data-i="${i}">
      <rect x="${left + gw * i}" y="${top - 20}" width="${gw}" height="${H - top + 20}" fill="transparent"/>
      <rect x="${xT}" y="${top + ch - Math.max(hT, r.thu ? 3 : 0)}" width="${bw}" height="${Math.max(hT, r.thu ? 3 : 0)}" rx="${Math.min(6, bw / 2)}" fill="#16B981"/>
      <rect x="${xC}" y="${top + ch - Math.max(hC, r.chi ? 3 : 0)}" width="${bw}" height="${Math.max(hC, r.chi ? 3 : 0)}" rx="${Math.min(6, bw / 2)}" fill="#FF7A50"/>`;
    if (n <= 7) {
      if (r.thu) s += `<text x="${xT + bw / 2}" y="${top + ch - hT - 5}" font-size="10" font-weight="700" fill="#0E9F6E" text-anchor="middle">${shortMoney(r.thu)}</text>`;
      if (r.chi) s += `<text x="${xC + bw / 2}" y="${top + ch - hC - 5 - (r.thu && Math.abs(hT - hC) < 12 ? 11 : 0)}" font-size="10" font-weight="700" fill="#E8572F" text-anchor="middle">${shortMoney(r.chi)}</text>`;
    }
    const today = state.today >= k.start && state.today <= k.end;
    s += `<text x="${cx}" y="${H - 9}" font-size="12" font-weight="${today ? 800 : 600}" fill="${today ? '#1E2235' : '#7A8099'}" text-anchor="middle">${esc(k.short)}</text></g>`;
  });
  return s + '</svg>';
}

// ================= SỰ KIỆN =================
$app.addEventListener('click', (ev) => {
  const tabBtn = ev.target.closest('[data-tab]');
  if (tabBtn && state.started) {
    const tab = tabBtn.dataset.tab;
    if (tab === state.tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    state.scrollByTab[state.tab] = window.scrollY;
    state.tab = tab; state.navStack = [];
    renderShellNav(); renderView();
    requestAnimationFrame(() => window.scrollTo(0, state.scrollByTab[tab] || 0));
    return;
  }
  const el = ev.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  switch (act) {
    case 'add': openTxSheet(el.dataset.type); break;
    case 'edit': { const t = state.all.find((x) => x.id === el.dataset.id); if (t) openTxSheet(t.type, t); break; }
    case 'toggle': {
      const m = el.dataset.mode; state.openCards[m] = !state.openCards[m]; savePref('openCards', state.openCards);
      const card = el.closest('.pcard'); card.classList.toggle('open', state.openCards[m]); el.setAttribute('aria-expanded', state.openCards[m]);
      break;
    }
    case 'drill': navigate({ tab: 'stats', statMode: el.dataset.mode, statAnchor: el.dataset.anchor, statClip: null }); break;
    case 'drill-child': {
      const k = state._kids && state._kids[Number(el.dataset.i)];
      if (!k) break;
      const clip = k.monthPart ? { start: k.start, end: k.end, label: `${k.short} – Tháng ${C.parse(k.start).m}/${C.parse(k.start).y}` } : null;
      navigate({ statMode: k.mode, statAnchor: k.anchor, statClip: clip });
      break;
    }
    case 'back': history.back(); break;
    case 'mode': state.statMode = el.dataset.mode; state.statClip = null; renderView(); break;
    case 'stat-prev': case 'stat-next': {
      const dir = act === 'stat-prev' ? -1 : 1;
      state.statAnchor = C.shift(state.statMode, state.statClip ? state.statClip.start : state.statAnchor, dir);
      state.statClip = null; renderView(); break;
    }
    case 'stat-now': state.statAnchor = state.today; state.statClip = null; renderView(); break;
    case 'hist-prev': state.histMonth = C.shift('month', state.histMonth, -1); renderView(); break;
    case 'hist-next': state.histMonth = C.shift('month', state.histMonth, 1); renderView(); break;
    case 'hist-filter': state.histFilter = el.dataset.f; renderView(); break;
    case 'family': openFamily(); break;
    case 'sync-info': {
      const s = el.dataset.state;
      toast(s === 'offline' ? 'Đang ngoại tuyến. Vẫn nhập được bình thường – sẽ tự đồng bộ khi có mạng.'
        : s === 'syncing' ? 'Đang đồng bộ dữ liệu với cả nhà…' : 'Đã đồng bộ. Mọi điện thoại đều thấy cùng số liệu.', s === 'offline' ? 'err' : 'ok', 3500);
      break;
    }
  }
});

// ================= NHẬP / SỬA GIAO DỊCH =================
function openTxSheet(type, tx = null) {
  const isEdit = !!tx;
  const id = isEdit ? tx.id : DB.newId();
  let date = isEdit ? tx.date : (state.tab === 'stats' && state.statMode === 'day' ? state.statAnchor : state.today);
  let amount = isEdit ? tx.amount : 0;
  let saving = false;
  const title = (isEdit ? 'Sửa khoản ' : 'Thêm tiền ') + (type === 'thu' ? 'thu' : 'chi');
  const by = isEdit ? (() => {
    const m = memberOf(tx.createdBy);
    return `Người nhập: ${esc(m ? `${m.icon || ''} ${m.name}` : tx.createdByName)}${tx.clientAt ? ' · ' + dtFmt.format(new Date(tx.clientAt)) : ''}`;
  })() : '';

  openSheet(`
    <div class="sheet-head"><span class="hic">${icon(type === 'thu' ? 'in' : 'out', 24)}</span><h3>${title}</h3>
      <button class="icon-btn" data-x aria-label="Đóng">${icon('x', 22)}</button></div>
    <div class="amount-box">
      <label for="amt">Số tiền ${type === 'thu' ? 'thu' : 'chi'}</label>
      <div class="amount-line"><input id="amt" class="amount-input num" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" placeholder="0" value="${amount ? C.fmtNumber(amount) : ''}" /><span class="unit">đ</span></div>
      <div class="amount-words" id="words">${amountWords(amount)}</div>
      <div class="quick">
        <button type="button" data-q="000">+000</button>
        <button type="button" data-q="50000">50.000</button>
        <button type="button" data-q="100000">100.000</button>
        <button type="button" data-q="200000">200.000</button>
        <button type="button" data-q="500000">500.000</button>
      </div>
    </div>
    <label class="field date ${isStaff() ? 'hidden' : ''}"><span class="fic">${icon('calendar', 20)}</span><span class="fval" id="dateText"></span>${icon('down', 20)}
      <input type="date" id="dateInp" value="${date}" aria-label="Chọn ngày" /></label>
    <div class="datechips ${isStaff() ? 'hidden' : ''}"><button type="button" data-d="0">Hôm nay</button><button type="button" data-d="-1">Hôm qua</button></div>
    <label class="field note"><span class="fic">${icon('note', 20)}</span><input type="text" id="note" maxlength="200" placeholder="Ghi chú (không bắt buộc)" value="${isEdit ? esc(tx.note) : ''}" enterkeyhint="done" /></label>
    <button class="btn save" id="saveBtn" disabled>${icon('check', 22)} ${isEdit ? 'Lưu thay đổi' : 'Lưu'}</button>
    ${isEdit ? `<button class="btn danger" style="margin-top:10px" id="delBtn">${icon('trash', 20)} Xóa khoản này</button><div class="by-line">${by}</div>` : ''}
  `, type, (sh) => {
    const inp = sh.querySelector('#amt'), words = sh.querySelector('#words'), save = sh.querySelector('#saveBtn');
    const dateText = sh.querySelector('#dateText'), dateInp = sh.querySelector('#dateInp');
    const sync = () => {
      words.textContent = amountWords(amount);
      save.disabled = !(amount > 0);
    };
    const setAmount = (v) => { amount = v; inp.value = v ? C.fmtNumber(v) : ''; sync(); };
    const showDate = () => {
      dateText.textContent = `${dayWord(date)} · ${C.fmtDate(date)}`;
      sh.querySelectorAll('[data-d]').forEach((b) => b.classList.toggle('on', C.addDays(state.today, Number(b.dataset.d)) === date));
    };
    inp.addEventListener('input', () => {
      setAmount(C.parseAmount(inp.value));
      requestAnimationFrame(() => { const l = inp.value.length; try { inp.setSelectionRange(l, l); } catch {} });
    });
    sh.querySelectorAll('[data-q]').forEach((b) => {
      b.addEventListener('pointerdown', (e) => e.preventDefault()); // giữ bàn phím
      b.addEventListener('click', () => {
        const q = b.dataset.q;
        if (q === '000') setAmount(amount ? C.parseAmount(String(amount) + '000') : 0);
        else setAmount(Number(q));
      });
    });
    dateInp.addEventListener('change', () => { if (C.isValidDate(dateInp.value)) { date = dateInp.value; showDate(); } });
    sh.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => { date = C.addDays(state.today, Number(b.dataset.d)); dateInp.value = date; showDate(); }));
    save.addEventListener('click', () => {
      if (saving || !(amount > 0)) return;
      saving = true; save.disabled = true;
      const data = { type, amount, date, note: sh.querySelector('#note').value };
      const user = { uid: state.user.uid, name: state.me ? state.me.name : '' };
      const onErr = (e) => toast(errText(e), 'err', 4000);
      try {
        if (isEdit) DB.updateTransaction(state.bookId, id, data, user, onErr);
        else DB.addTransaction(state.bookId, id, data, user, onErr);
      } catch (e) { saving = false; save.disabled = false; return toast(errText(e), 'err'); }
      closeSheet();
      toast(`${isEdit ? 'Đã sửa' : 'Đã lưu'} khoản ${type === 'thu' ? 'thu' : 'chi'} ${C.fmtVND(amount)}${date !== state.today ? ' (ngày ' + C.fmtDM(date) + ')' : ''}`);
      if (!navigator.onLine) setTimeout(() => toast('Đang ngoại tuyến – sẽ tự đồng bộ khi có mạng.', 'ok', 3000), 600);
    });
    const del = sh.querySelector('#delBtn');
    if (del) del.addEventListener('click', async () => {
      const ok = await confirmDialog({ title: 'Xóa khoản này?', text: `Khoản ${type === 'thu' ? 'thu' : 'chi'} <b>${C.fmtVND(tx.amount)}</b> ngày ${C.fmtDate(tx.date)} sẽ bị xóa trên tất cả điện thoại.`, ok: 'Xóa' });
      if (!ok) return;
      DB.deleteTransaction(state.bookId, id, (e) => toast(errText(e), 'err'));
      closeSheet(); toast('Đã xóa khoản ' + (type === 'thu' ? 'thu' : 'chi'));
    });
    showDate(); sync();
    if (!isEdit) inp.focus(); // mở bàn phím số ngay
  });
}

// ================= GIA ĐÌNH =================
function inviteLink(role = 'member') {
  const u = new URL(location.href); u.search = ''; u.hash = '';
  u.searchParams.set('join', state.bookId);
  if (role === 'staff') u.searchParams.set('nv', '1');
  return u.toString();
}

const ROLE_TEXT = { owner: 'Chủ sổ', member: 'Gia đình – xem tất cả', staff: 'Nhân viên – chỉ nhập' };

// Menu tài khoản của nhân viên (không có danh sách thành viên, không có sao lưu)
function openStaffMenu() {
  openSheet(`
    <div class="sheet-head"><span class="hic">${icon('key', 24)}</span><h3>Tài khoản</h3>
      <button class="icon-btn" data-x aria-label="Đóng">${icon('x', 22)}</button></div>
    <div class="notice" style="margin-bottom:14px">Bạn đang dùng quyền <b>nhân viên</b>: chỉ nhập thu chi và xem các khoản mình nhập trong ngày.</div>
    <div class="settings">
      <button class="setting" data-f="profile"><span class="sic">${esc(state.me?.icon || '🙂')}</span><span>Tên & biểu tượng: ${esc(state.me?.name || '')}</span>${icon('right', 20)}</button>
      <button class="setting" data-f="password"><span class="sic">${icon('key', 20)}</span><span>Đổi mật khẩu</span>${icon('right', 20)}</button>
      <button class="setting danger" data-f="logout"><span class="sic">${icon('logout', 20)}</span><span>Đăng xuất</span></button>
    </div>
    <div class="version">Sổ Thu Chi Gia Đình · Phiên bản ${APP_VERSION}<br/>Đăng nhập: ${esc(state.user.email.replace(/@.*/, ''))}</div>`, 'fam', (sh) => {
    sh.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => famAction(b.dataset.f, null, null, sh)));
  });
}

function openFamily() {
  if (isStaff()) return openStaffMenu();
  let moreOpen = false;
  const render = () => {
    const isOwner = state.book && state.book.ownerUid === state.user.uid;
    const approved = state.members.filter((m) => m.status === 'approved').sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : 0));
    const pending = state.members.filter((m) => m.status === 'pending');
    const memberHtml = (m) => `<div class="member">
        <span class="av">${esc(m.icon || '🙂')}</span>
        <div class="m-main"><div class="m-name">${esc(m.name)}${m.uid === state.user.uid ? ' (bạn)' : ''}</div>
          <div class="m-sub">${m.status === 'pending' ? `Xin vào: ${m.role === 'staff' ? 'Nhân viên – chỉ nhập' : 'Gia đình – xem tất cả'}` : ROLE_TEXT[m.role] || 'Thành viên'}</div></div>
        ${m.role === 'owner' ? '<span class="tag">Chủ sổ</span>' : ''}
        ${isOwner && m.status === 'pending' ? `<button class="mini ok" data-f="approve" data-uid="${m.uid}">Duyệt</button><button class="mini no" data-f="reject" data-uid="${m.uid}">Từ chối</button>` : ''}
        ${isOwner && m.status === 'approved' && m.role !== 'owner' ? `<button class="mini" style="background:var(--purple-bg);color:var(--purple)" data-f="role" data-uid="${m.uid}">Đổi quyền</button><button class="mini no" data-f="revoke" data-uid="${m.uid}">Thu hồi</button>` : ''}
      </div>`;
    return `
      <div class="sheet-head"><span class="hic">${icon('users', 24)}</span><h3>${esc(state.book?.name || 'Gia đình')}</h3>
        <button class="icon-btn" data-x aria-label="Đóng">${icon('x', 22)}</button></div>
      ${isOwner && pending.length ? `<div class="section-title" style="margin-top:4px">Chờ duyệt (${pending.length})</div><div class="settings">${pending.map(memberHtml).join('')}</div>` : ''}
      <div class="section-title" style="margin-top:${isOwner && pending.length ? 22 : 4}px">Thành viên (${approved.length})</div>
      <div class="settings">${approved.map(memberHtml).join('')}</div>

      <button class="btn primary" style="margin-top:18px" data-f="share">${icon('share', 20)} Mời gia đình (xem tất cả)</button>
      ${isOwner ? `<button class="btn soft" style="margin-top:10px" data-f="share-nv">${icon('lock', 20)} Mời nhân viên (chỉ nhập)</button>` : ''}
      <div class="by-line" style="font-size:14px">Gửi qua Zalo → người được mời tạo tài khoản → ${isOwner ? 'bạn nhấn <b>Duyệt</b>' : 'chủ sổ duyệt'}.${isOwner ? '<br/>Nhân viên chỉ nhập được, không thấy tổng tiền.' : ''}</div>

      <details class="more" ${moreOpen ? 'open' : ''}>
        <summary>${icon('down', 18)} Cài đặt khác</summary>
        <div class="settings" style="margin-top:10px">
          <button class="setting" data-f="profile"><span class="sic">${esc(state.me?.icon || '🙂')}</span><span>Tên & biểu tượng: ${esc(state.me?.name || '')}</span>${icon('right', 20)}</button>
          <button class="setting" data-f="copy"><span class="sic">${icon('copy', 20)}</span><span>Sao chép đường link mời</span>${icon('right', 20)}</button>
          <button class="setting" data-f="backup"><span class="sic">${icon('download', 20)}</span><span>Sao lưu dữ liệu</span>${icon('right', 20)}</button>
          ${isOwner ? `<button class="setting" data-f="restore"><span class="sic">${icon('upload', 20)}</span><span>Khôi phục bản sao lưu</span>${icon('right', 20)}</button>` : ''}
          ${isOwner ? `<button class="setting" data-f="rename"><span class="sic">${icon('pencil', 20)}</span><span>Đổi tên sổ</span>${icon('right', 20)}</button>` : ''}
          <button class="setting" data-f="password"><span class="sic">${icon('key', 20)}</span><span>Đổi mật khẩu</span>${icon('right', 20)}</button>
          <button class="setting danger" data-f="logout"><span class="sic">${icon('logout', 20)}</span><span>Đăng xuất</span></button>
        </div>
      </details>
      <input type="file" id="restoreFile" accept="application/json,.json" class="hidden" />
      <div class="version">Sổ Thu Chi Gia Đình · Phiên bản ${APP_VERSION}<br/>Đăng nhập: ${esc(state.user.email.replace(/@.*/, ''))}</div>`;
  };

  openSheet(render(), 'fam', (sh) => {
    const rerender = () => { if (!sheetOpen) return; const sc = sh.scrollTop; sh.innerHTML = '<div class="grab"></div>' + render(); bind(); sh.scrollTop = sc; };
    const bind = () => {
      sh.querySelectorAll('[data-x]').forEach((b) => (b.onclick = closeSheet));
      sh.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => famAction(b.dataset.f, b.dataset.uid, rerender, sh)));
      sh.querySelector('#restoreFile').onchange = (e) => doRestore(e.target.files[0]);
      const det = sh.querySelector('details.more'); if (det) det.ontoggle = () => { moreOpen = det.open; };
    };
    bind();
    // cập nhật khi danh sách thành viên thay đổi
    const un = DB.watchMembers(state.bookId, () => setTimeout(rerender, 50));
    const iv = setInterval(() => { if (!sheetOpen) { un(); clearInterval(iv); } }, 500);
  });
}

async function famAction(f, uid, rerender, sh) {
  const m = uid && memberOf(uid);
  try {
    switch (f) {
      case 'approve': await DB.approveMember(state.bookId, uid); toast(`Đã duyệt ${m?.name || ''}`); break;
      case 'reject':
        if (await confirmDialog({ title: 'Từ chối yêu cầu?', text: `${esc(m?.name || '')} sẽ không xem được sổ thu chi.`, ok: 'Từ chối', ic: 'x' })) {
          await DB.removeMember(state.bookId, uid); toast('Đã từ chối');
        } break;
      case 'revoke':
        if (await confirmDialog({ title: 'Thu hồi quyền truy cập?', text: `${esc(m?.name || '')} sẽ không xem và nhập được sổ này nữa. Các khoản đã nhập vẫn được giữ nguyên.`, ok: 'Thu hồi', ic: 'lock' })) {
          await DB.removeMember(state.bookId, uid); toast('Đã thu hồi quyền');
        } break;
      case 'role': {
        const toStaff = m.role !== 'staff';
        const ok = await confirmDialog({
          title: toStaff ? 'Chuyển thành nhân viên?' : 'Cho xem tất cả?', danger: false, ic: 'lock', ok: 'Đổi quyền',
          text: toStaff ? `${esc(m.name)} sẽ chỉ nhập được thu chi, <b>không thấy tổng tiền</b> và khoản của người khác.` : `${esc(m.name)} sẽ xem được toàn bộ sổ: tổng tiền, lịch sử, thống kê.`,
        });
        if (ok) { await DB.setMemberRole(state.bookId, uid, toStaff ? 'staff' : 'member'); toast('Đã đổi quyền'); }
        break;
      }
      case 'share-nv': {
        const url = inviteLink('staff');
        const text = `Mời bạn nhập thu chi cho "${state.book?.name || ''}". Mở link, tạo tài khoản bằng số điện thoại rồi chờ duyệt nhé:`;
        if (navigator.share) { try { await navigator.share({ title: 'Sổ Thu Chi – Nhân viên', text, url }); } catch {} }
        else { await copyText(text + ' ' + url); toast('Đã sao chép lời mời nhân viên'); }
        break;
      }
      case 'share': {
        const url = inviteLink();
        const text = `Mời bạn dùng chung Sổ Thu Chi Gia Đình "${state.book?.name || ''}". Mở link, tạo tài khoản bằng số điện thoại rồi chờ duyệt nhé:`;
        if (navigator.share) { try { await navigator.share({ title: 'Sổ Thu Chi Gia Đình', text, url }); } catch {} }
        else { await copyText(text + ' ' + url); toast('Đã sao chép lời mời – hãy dán vào Zalo/Messenger'); }
        break;
      }
      case 'copy': await copyText(inviteLink()); toast('Đã sao chép đường link'); break;
      case 'profile': openProfileEditor(); break;
      case 'rename': {
        const v = await promptDialog({ title: 'Đổi tên sổ', text: 'Tên mới cho sổ thu chi gia đình', placeholder: state.book?.name || '' });
        if (v && v.trim()) { await DB.renameBook(state.bookId, v.trim().slice(0, 60)); toast('Đã đổi tên sổ'); }
        break;
      }
      case 'password': {
        const v = await promptDialog({ title: 'Đổi mật khẩu', text: 'Nhập mật khẩu mới (ít nhất 6 ký tự)', type: 'password' });
        if (v == null) break;
        if (v.length < 6) { toast('Mật khẩu cần ít nhất 6 ký tự', 'err'); break; }
        await DB.changePassword(v); toast('Đã đổi mật khẩu');
        break;
      }
      case 'backup': await doBackup(); break;
      case 'restore': sh.querySelector('#restoreFile').click(); break;
      case 'logout':
        if (await confirmDialog({ title: 'Đăng xuất?', text: 'Lần sau cần nhập lại số điện thoại và mật khẩu.', ok: 'Đăng xuất', ic: 'logout' })) {
          closeSheetNow(false); history.replaceState(null, ''); await DB.signOut();
        } break;
    }
  } catch (e) {
    toast(f === 'password' ? DB.authErrorText(e) : errText(e), 'err', 4000);
  }
  rerender && rerender();
}

async function copyText(s) {
  try { await navigator.clipboard.writeText(s); } catch {
    const ta = document.createElement('textarea'); ta.value = s; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
}

function openProfileEditor() {
  let icn = state.me?.icon || AVATARS[0];
  openSheet(`
    <div class="sheet-head"><span class="hic" style="font-size:26px;background:var(--purple-bg)">${esc(icn)}</span><h3>Tên & biểu tượng</h3>
      <button class="icon-btn" data-x aria-label="Đóng">${icon('x', 22)}</button></div>
    ${profileFields(state.me?.name || '', icn)}
    <button class="btn primary" style="margin-top:18px" id="pSave">${icon('check', 20)} Lưu</button>`, 'fam', (sh) => {
    bindProfileFields(sh, (v) => (icn = v));
    sh.querySelector('#pSave').onclick = async () => {
      const name = sh.querySelector('#pName').value.trim().slice(0, 30);
      if (!name) return toast('Vui lòng nhập tên', 'err');
      try { await DB.updateMyProfile(state.bookId, state.user.uid, name, icn); toast('Đã lưu'); closeSheet(); } catch (e) { toast(errText(e), 'err'); }
    };
  });
}

function profileFields(name, icn) {
  return `
    <div class="label">Tên hiển thị</div>
    <div class="field" style="margin-top:8px"><input type="text" id="pName" maxlength="30" placeholder="Ví dụ: Má" value="${esc(name)}" /></div>
    <div class="namechips">${NAME_SUGGEST.map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}</div>
    <div class="label">Biểu tượng</div>
    <div class="avatars">${AVATARS.map((a) => `<button type="button" data-a="${a}" class="${a === icn ? 'on' : ''}">${a}</button>`).join('')}</div>`;
}
function bindProfileFields(root, onIcon) {
  root.querySelectorAll('[data-n]').forEach((b) => (b.onclick = () => { root.querySelector('#pName').value = b.dataset.n; }));
  root.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => {
    root.querySelectorAll('[data-a]').forEach((x) => x.classList.remove('on')); b.classList.add('on'); onIcon(b.dataset.a);
  }));
}

// ---------- Sao lưu & khôi phục ----------
async function doBackup() {
  toast('Đang chuẩn bị bản sao lưu…');
  const list = await DB.fetchAllTransactions(state.bookId);
  const data = { app: 'so-thu-chi-gia-dinh', version: 1, exportedAt: new Date().toISOString(), book: { id: state.bookId, name: state.book?.name || '' }, transactions: list };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `sothuchi-sao-luu-${state.today}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(`Đã sao lưu ${list.length} giao dịch`);
}
async function doRestore(file) {
  if (!file) return;
  let data;
  try { data = JSON.parse(await file.text()); } catch { return toast('Tệp sao lưu không hợp lệ', 'err'); }
  if (!data || data.app !== 'so-thu-chi-gia-dinh' || !Array.isArray(data.transactions)) return toast('Đây không phải tệp sao lưu của Sổ Thu Chi', 'err');
  const list = data.transactions.filter((t) => t && (t.type === 'thu' || t.type === 'chi') && Number.isSafeInteger(t.amount) && t.amount > 0 && C.isValidDate(t.date));
  const ok = await confirmDialog({
    title: 'Khôi phục dữ liệu?', ic: 'upload', danger: false, ok: 'Khôi phục',
    text: `Tìm thấy <b>${list.length}</b> giao dịch (sao lưu ngày ${esc(String(data.exportedAt || '').slice(0, 10))}). Khoản nào đang có sẽ được giữ nguyên, không bị nhân đôi.`,
  });
  if (!ok) return;
  try {
    const n = await DB.restoreTransactions(state.bookId, list, { uid: state.user.uid, name: state.me?.name || '' });
    toast(`Đã khôi phục ${n} giao dịch`);
  } catch (e) { toast(errText(e), 'err', 4000); }
}

// ================= MÀN HÌNH ĐĂNG NHẬP / THAM GIA =================
function authShell(inner) {
  $app.innerHTML = `<div class="auth view">
    <img class="logo" src="icons/icon-192.png" alt="" />
    <h1>Sổ Thu Chi Gia Đình</h1>
    <div class="sub">Đơn giản khi nhập · Chính xác khi tính</div>
    ${inner}</div>`;
}

function renderAuth() {
  const joining = !!getJoinParam();
  let mode = joining ? 'signup' : 'login';
  const draw = () => {
    authShell(`
      ${joining ? `<div class="invite-banner">${icon('users', 22)}<span>${getJoinRole() === 'staff' ? 'Bạn được mời nhập thu chi.' : 'Bạn được mời dùng chung sổ thu chi gia đình.'} Lần đầu hãy chọn <b>Tạo tài khoản</b>.</span></div>` : ''}
      <div class="card">
        <div class="tabs"><button class="${mode === 'login' ? 'on' : ''}" data-m="login">Đăng nhập</button><button class="${mode === 'signup' ? 'on' : ''}" data-m="signup">Tạo tài khoản</button></div>
        <label class="field"><span class="fic" style="background:var(--blue-bg);color:var(--blue)">${icon('users', 20)}</span>
          <input type="tel" id="phone" inputmode="numeric" autocomplete="username" placeholder="Số điện thoại" /></label>
        <label class="field"><span class="fic" style="background:var(--purple-bg);color:var(--purple)">${icon('lock', 20)}</span>
          <input type="password" id="pass" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" placeholder="Mật khẩu (ít nhất 6 ký tự)" enterkeyhint="go" /></label>
        <div class="err" id="err"></div>
        <button class="btn primary" id="go" style="margin-top:8px">${mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</button>
      </div>
      <div class="hint">${icon('lock', 14)} Số điện thoại chỉ dùng làm tên đăng nhập, không gửi tin nhắn. Máy sẽ tự ghi nhớ – lần sau mở lên là dùng được ngay.</div>`);
    $app.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { mode = b.dataset.m; draw(); }));
    const go = $app.querySelector('#go'), err = $app.querySelector('#err');
    const submit = async () => {
      const phone = $app.querySelector('#phone').value.replace(/\D/g, ''), pass = $app.querySelector('#pass').value;
      if (phone.length < 9) { err.textContent = 'Vui lòng nhập đúng số điện thoại.'; return; }
      if (pass.length < 6) { err.textContent = 'Mật khẩu cần ít nhất 6 ký tự.'; return; }
      go.disabled = true; err.textContent = '';
      try { mode === 'login' ? await DB.signIn(phone, pass) : await DB.signUp(phone, pass); }
      catch (e) { err.textContent = DB.authErrorText(e); go.disabled = false; }
    };
    go.onclick = submit;
    $app.querySelector('#pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  };
  draw();
}

function renderOnboarding() {
  let icn = AVATARS[0];
  authShell(`
    <div class="card">
      <div style="font-weight:800;font-size:19px">Tạo sổ thu chi cho gia đình</div>
      <div style="color:var(--muted);font-size:15px;margin-top:4px">Bạn sẽ là chủ sổ và có thể mời ba, má, vợ hoặc chồng cùng dùng.</div>
      <div class="label">Tên sổ</div>
      <div class="field" style="margin-top:8px"><input type="text" id="bName" maxlength="60" value="Gia đình tôi" /></div>
      ${profileFields('', icn)}
      <div class="err" id="err"></div>
      <button class="btn primary" id="create">${icon('check', 20)} Tạo sổ thu chi</button>
    </div>
    <div class="hint">Nếu người thân đã tạo sổ, hãy mở <b>đường link mời</b> mà họ gửi thay vì tạo sổ mới.</div>
    <button class="btn soft small" style="margin-top:14px" id="out">${icon('logout', 18)} Đăng xuất</button>`);
  bindProfileFields($app, (v) => (icn = v));
  $app.querySelector('#out').onclick = () => DB.signOut();
  $app.querySelector('#create').onclick = async (e) => {
    const name = $app.querySelector('#pName').value.trim(), book = $app.querySelector('#bName').value.trim() || 'Gia đình tôi';
    if (!name) { $app.querySelector('#err').textContent = 'Vui lòng nhập tên của bạn (ví dụ: Chồng).'; return; }
    e.currentTarget.disabled = true;
    try {
      const bookId = await DB.createBook(state.user.uid, book.slice(0, 60), name.slice(0, 30), icn);
      watchMembership(bookId, false);
    } catch (err) { $app.querySelector('#err').textContent = errText(err); e.currentTarget.disabled = false; }
  };
}

async function renderJoin(bookId) {
  authShell('<div class="spinner"></div>');
  const book = await DB.getBook(bookId);
  if (!book) {
    clearJoinParam();
    authShell(`<div class="card"><div class="notice">Đường link mời không còn hợp lệ. Vui lòng xin người thân gửi lại link mới.</div>
      <button class="btn soft small" style="margin-top:14px" id="home">Về trang chính</button></div>`);
    $app.querySelector('#home').onclick = () => { stopAll(); route(); };
    return;
  }
  let icn = AVATARS[1];
  authShell(`
    <div class="card">
      <div class="invite-banner">${icon('users', 22)}<span>${getJoinRole() === 'staff' ? 'Nhân viên nhập thu chi cho' : 'Tham gia'} sổ “${esc(book.name)}”</span></div>
      ${profileFields('', icn)}
      <div class="err" id="err"></div>
      <button class="btn primary" id="req">${icon('userCheck', 20)} Gửi yêu cầu tham gia</button>
    </div>
    <button class="btn soft small" style="margin-top:14px" id="out">${icon('logout', 18)} Đăng xuất</button>`);
  bindProfileFields($app, (v) => (icn = v));
  $app.querySelector('#out').onclick = () => DB.signOut();
  $app.querySelector('#req').onclick = async (e) => {
    const name = $app.querySelector('#pName').value.trim();
    if (!name) { $app.querySelector('#err').textContent = 'Vui lòng nhập tên của bạn (ví dụ: Má).'; return; }
    e.currentTarget.disabled = true;
    try { await DB.requestJoin(bookId, state.user.uid, name.slice(0, 30), icn, getJoinRole()); }
    catch (err) { $app.querySelector('#err').textContent = errText(err); e.currentTarget.disabled = false; }
  };
}

function renderWaiting() {
  $app.innerHTML = `<div class="waiting view">
    <div class="big">⏳</div><h2>Đang chờ duyệt</h2>
    <p>Yêu cầu của bạn đã được gửi. Khi chủ sổ nhấn <b>Duyệt</b>, sổ thu chi sẽ tự mở ra – bạn không cần làm gì thêm.</p>
    <div class="spinner"></div>
    <button class="btn soft small" id="out" style="max-width:260px;margin:20px auto 0">${icon('logout', 18)} Đăng xuất</button></div>`;
  $app.querySelector('#out').onclick = () => DB.signOut();
}

function renderRemoved() {
  authShell(`<div class="card">
    <div class="notice">Bạn chưa có quyền truy cập sổ thu chi này (có thể quyền đã bị thu hồi). Hãy xin người thân gửi lại <b>đường link mời</b>, hoặc tạo sổ mới.</div>
    <button class="btn primary" style="margin-top:14px" id="new">${icon('plus', 20)} Tạo sổ mới của tôi</button>
    <button class="btn soft small" style="margin-top:10px" id="out">${icon('logout', 18)} Đăng xuất</button></div>`);
  $app.querySelector('#new').onclick = () => { stopAll(); renderOnboarding(); };
  $app.querySelector('#out').onclick = () => DB.signOut();
}

function renderNotConfigured() {
  authShell(`<div class="card"><div class="notice"><b>Chưa kết nối cơ sở dữ liệu.</b><br/>
    Mở tệp <code>firebase-config.js</code> và dán thông tin dự án Firebase của bạn (xem <b>HUONG_DAN.md</b>, Bước 4), rồi đưa phần mềm lên mạng lại.</div></div>`);
}
function renderFatal(msg) {
  authShell(`<div class="card"><div class="notice">${esc(msg)}</div><button class="btn primary" style="margin-top:14px" onclick="location.reload()">Thử lại</button></div>`);
}

// ================= CẬP NHẬT PHIÊN BẢN (Service Worker) =================
function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then((reg) => {
    setInterval(() => reg.update().catch(() => {}), 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch((e) => console.warn('SW', e));
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    if (sheetOpen) { window.__pendingReload = true; return; }
    toast('Đã có phiên bản mới – đang cập nhật…');
    setTimeout(() => location.reload(), 900);
  });
}

boot();
