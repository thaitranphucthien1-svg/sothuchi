// ===== LÕI TÍNH TOÁN – Sổ Thu Chi Gia Đình =====
// Nguồn dữ liệu duy nhất: các giao dịch hằng ngày.
// Ngày được lưu dạng chuỗi "YYYY-MM-DD" theo lịch Việt Nam (Asia/Ho_Chi_Minh).
// Số tiền là số nguyên (đồng). Mọi tính toán ngày dùng UTC để tránh lệch múi giờ.

export const TZ = 'Asia/Ho_Chi_Minh';
const DAY_MS = 86400000;

const pad = (n) => String(n).padStart(2, '0');

export function todayVN(now = new Date()) {
  // en-CA cho ra định dạng YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function parse(s) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m, d };
}
export function toMs(s) {
  const { y, m, d } = parse(s);
  return Date.UTC(y, m - 1, d);
}
export function fromMs(ms) {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}
export function ymd(y, m, d) { return `${y}-${pad(m)}-${pad(d)}`; }
export function addDays(s, n) { return fromMs(toMs(s) + n * DAY_MS); }
export function isValidDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return fromMs(toMs(s)) === s;
}
/** Thứ trong tuần: Thứ Hai = 0 … Chủ nhật = 6 */
export function weekdayMon0(s) { return (new Date(toMs(s)).getUTCDay() + 6) % 7; }
export function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }
export function isLeapYear(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
export function quarterOf(m) { return Math.floor((m - 1) / 3) + 1; }

export function startOfWeek(s) { return addDays(s, -weekdayMon0(s)); }
export function endOfWeek(s) { return addDays(startOfWeek(s), 6); }

export function fmtDate(s) { const { y, m, d } = parse(s); return `${pad(d)}/${pad(m)}/${y}`; }
export function fmtDM(s) { const { m, d } = parse(s); return `${pad(d)}/${pad(m)}`; }
const WD = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];
const WD_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
export function weekdayName(s) { return WD[weekdayMon0(s)]; }
export function weekdayShort(s) { return WD_SHORT[weekdayMon0(s)]; }
const ROMAN = ['', 'I', 'II', 'III', 'IV'];

// ---------- Định dạng tiền ----------
export function fmtNumber(n) {
  const sign = n < 0 ? '−' : '';
  return sign + String(Math.abs(Math.trunc(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}
export function fmtVND(n) { return fmtNumber(n) + ' đ'; }
/** Đọc chuỗi người dùng gõ → số nguyên (bỏ mọi ký tự không phải số) */
export function parseAmount(str) {
  const digits = String(str || '').replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (!digits) return 0;
  return Number(digits.slice(0, 15)); // tối đa 15 chữ số, an toàn số nguyên JS
}

// ---------- Khoảng thời gian ----------
export const MODES = ['day', 'week', 'month', 'quarter', 'year'];
export const MODE_LABEL = { day: 'Ngày', week: 'Tuần', month: 'Tháng', quarter: 'Quý', year: 'Năm' };

/** Trả về {mode, start, end, label, short} cho khoảng chứa ngày anchor */
export function period(mode, anchor) {
  const { y, m } = parse(anchor);
  switch (mode) {
    case 'day':
      return { mode, start: anchor, end: anchor, label: `${weekdayName(anchor)}, ${fmtDate(anchor)}`, short: fmtDM(anchor) };
    case 'week': {
      const s = startOfWeek(anchor), e = addDays(s, 6);
      return { mode, start: s, end: e, label: `Tuần ${fmtDM(s)} – ${fmtDate(e)}`, short: `${fmtDM(s)}–${fmtDM(e)}` };
    }
    case 'month':
      return { mode, start: ymd(y, m, 1), end: ymd(y, m, daysInMonth(y, m)), label: `Tháng ${m}/${y}`, short: `T${m}` };
    case 'quarter': {
      const q = quarterOf(m), m1 = (q - 1) * 3 + 1, m3 = m1 + 2;
      return { mode, start: ymd(y, m1, 1), end: ymd(y, m3, daysInMonth(y, m3)), label: `Quý ${ROMAN[q]}/${y}`, short: `Quý ${ROMAN[q]}`, q };
    }
    case 'year':
      return { mode, start: ymd(y, 1, 1), end: ymd(y, 12, 31), label: `Năm ${y}`, short: `${y}` };
  }
  throw new Error('mode không hợp lệ: ' + mode);
}

/** Dịch anchor sang khoảng trước (dir=-1) hoặc sau (dir=+1) */
export function shift(mode, anchor, dir) {
  const { y, m, d } = parse(anchor);
  const clampDay = (yy, mm) => ymd(yy, mm, Math.min(d, daysInMonth(yy, mm)));
  const addMonths = (k) => {
    const idx = y * 12 + (m - 1) + k;
    return clampDay(Math.floor(idx / 12), (idx % 12) + 1);
  };
  switch (mode) {
    case 'day': return addDays(anchor, dir);
    case 'week': return addDays(anchor, 7 * dir);
    case 'month': return addMonths(dir);
    case 'quarter': return addMonths(3 * dir);
    case 'year': return clampDay(y + dir, m);
  }
}

/** Các khoảng con để hiển thị chi tiết / biểu đồ */
export function children(mode, anchor) {
  const p = period(mode, anchor);
  const out = [];
  if (mode === 'week') {
    for (let i = 0; i < 7; i++) {
      const s = addDays(p.start, i);
      out.push({ mode: 'day', start: s, end: s, anchor: s, label: `${weekdayName(s)}, ${fmtDM(s)}`, short: weekdayShort(s), name: `${weekdayName(s).toLowerCase()} (${fmtDM(s)})` });
    }
  } else if (mode === 'month') {
    // Các "phần tuần" thuộc tháng: tuần T2–CN, cắt theo biên của tháng
    let s = p.start, i = 1;
    while (toMs(s) <= toMs(p.end)) {
      const we = endOfWeek(s);
      const e = toMs(we) < toMs(p.end) ? we : p.end;
      out.push({ mode: 'week', start: s, end: e, anchor: s, label: `Tuần ${i} (${fmtDM(s)} – ${fmtDM(e)})`, short: `Tuần ${i}`, name: `tuần ${i} (${fmtDM(s)} – ${fmtDM(e)})`, monthPart: true });
      s = addDays(e, 1); i++;
    }
  } else if (mode === 'quarter') {
    const { y } = parse(p.start), m1 = parse(p.start).m;
    for (let k = 0; k < 3; k++) {
      const mm = m1 + k;
      out.push({ mode: 'month', start: ymd(y, mm, 1), end: ymd(y, mm, daysInMonth(y, mm)), anchor: ymd(y, mm, 1), label: `Tháng ${mm}/${y}`, short: `T${mm}`, name: `tháng ${mm}` });
    }
  } else if (mode === 'year') {
    const { y } = parse(p.start);
    for (let q = 1; q <= 4; q++) {
      const m1 = (q - 1) * 3 + 1;
      const pp = period('quarter', ymd(y, m1, 1));
      out.push({ ...pp, anchor: pp.start, label: `Quý ${ROMAN[q]} (T${m1}–T${m1 + 2})`, short: `Quý ${ROMAN[q]}`, name: `quý ${ROMAN[q]}` });
    }
  }
  return out;
}

// ---------- Tổng hợp ----------
/** Gom giao dịch theo ngày: Map<date, {thu, chi, items}> */
export function buildIndex(txs) {
  const idx = new Map();
  for (const t of txs) {
    if (!t || !isValidDate(t.date)) continue;
    const amt = Number.isSafeInteger(t.amount) && t.amount > 0 ? t.amount : 0;
    let e = idx.get(t.date);
    if (!e) { e = { thu: 0, chi: 0, items: [] }; idx.set(t.date, e); }
    if (t.type === 'thu') e.thu += amt; else if (t.type === 'chi') e.chi += amt;
    e.items.push(t);
  }
  return idx;
}

/** Tổng thu/chi của một ngày (ngày không có giao dịch = 0) */
export function sumDay(idx, date) {
  const e = idx.get(date);
  return { thu: e ? e.thu : 0, chi: e ? e.chi : 0 };
}

/** Cộng dồn theo đúng nguyên tắc Ngày → Tuần → Tháng → Quý → Năm */
export function sumPeriod(idx, mode, anchor) {
  if (mode === 'day') { const r = sumDay(idx, anchor); return { ...r, con: r.thu - r.chi }; }
  let thu = 0, chi = 0;
  for (const c of children(mode, anchor)) {
    const r = c.mode === 'week' ? sumRange(idx, c.start, c.end) : sumPeriod(idx, c.mode, c.anchor);
    thu += r.thu; chi += r.chi;
  }
  return { thu, chi, con: thu - chi };
}

/** Tổng các ngày từ start đến end (bao gồm cả hai đầu) */
export function sumRange(idx, start, end) {
  let thu = 0, chi = 0;
  for (let ms = toMs(start), e = toMs(end); ms <= e; ms += DAY_MS) {
    const r = idx.get(fromMs(ms));
    if (r) { thu += r.thu; chi += r.chi; }
  }
  return { thu, chi, con: thu - chi };
}

/** Tổng của một khoảng bất kỳ */
export function totals(idx, mode, anchor) {
  if (mode === 'day') return sumPeriod(idx, 'day', anchor);
  if (mode === 'week') { const p = period('week', anchor); return sumRange(idx, p.start, p.end); }
  return sumPeriod(idx, mode, anchor);
}

/** Tổng của một khoảng con (dùng cho danh sách chi tiết) */
export function totalsOfChild(idx, c) {
  if (c.mode === 'week') return sumRange(idx, c.start, c.end); // phần tuần đã cắt theo tháng
  return totals(idx, c.mode, c.anchor);
}

// ---------- Nhận xét tự động ----------
const PREV_NAME = { day: 'hôm qua', week: 'tuần trước', month: 'tháng trước', quarter: 'quý trước', year: 'năm trước' };
const THIS_NAME = { day: 'Hôm nay', week: 'Tuần này', month: 'Tháng này', quarter: 'Quý này', year: 'Năm nay' };
const THAT_NAME = { day: 'Ngày này', week: 'Tuần này', month: 'Tháng này', quarter: 'Quý này', year: 'Năm này' };

function pctChange(cur, prev) {
  if (prev <= 0) return null;
  return Math.round(((cur - prev) / prev) * 100);
}

export function insights(idx, mode, anchor, today) {
  const cur = totals(idx, mode, anchor);
  const prevAnchor = shift(mode, anchor, -1);
  const prev = totals(idx, mode, prevAnchor);
  const isCurrent = period(mode, anchor).start === period(mode, today).start;
  const who = isCurrent ? THIS_NAME[mode] : THAT_NAME[mode];
  const prevName = isCurrent ? PREV_NAME[mode] : `${MODE_LABEL[mode].toLowerCase()} liền trước`;
  const out = [];

  if (cur.thu === 0 && cur.chi === 0) {
    out.push({ tone: 'neutral', text: `${who} chưa có khoản thu chi nào.` });
    return out;
  }
  if (cur.con > 0) out.push({ tone: 'good', text: `${who} thu nhiều hơn chi ${fmtVND(cur.con)}.` });
  else if (cur.con < 0) out.push({ tone: 'bad', text: `${who} chi nhiều hơn thu ${fmtVND(-cur.con)}.` });
  else out.push({ tone: 'neutral', text: `${who} thu và chi bằng nhau.` });

  const pc = pctChange(cur.chi, prev.chi);
  if (pc !== null && pc !== 0) {
    out.push({ tone: pc < 0 ? 'good' : 'bad', text: `Chi tiêu ${pc < 0 ? 'giảm' : 'tăng'} ${Math.abs(pc)}% so với ${prevName}.` });
  } else if (pc === 0) {
    out.push({ tone: 'neutral', text: `Chi tiêu bằng với ${prevName}.` });
  }
  const pt = pctChange(cur.thu, prev.thu);
  if (pt !== null && pt !== 0) {
    out.push({ tone: pt > 0 ? 'good' : 'bad', text: `Tiền thu ${pt > 0 ? 'tăng' : 'giảm'} ${Math.abs(pt)}% so với ${prevName}.` });
  }

  // Khoảng con chi nhiều nhất
  const kids = children(mode, anchor);
  if (kids.length) {
    let best = null, bestChi = 0;
    for (const c of kids) { const r = totalsOfChild(idx, c); if (r.chi > bestChi) { bestChi = r.chi; best = c; } }
    if (best) out.push({ tone: 'neutral', text: `Chi nhiều nhất vào ${best.name}: ${fmtVND(bestChi)}.` });
  }
  return out;
}
