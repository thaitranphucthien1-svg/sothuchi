// ===== LỚP DỮ LIỆU TRỰC TUYẾN (Firebase Auth + Cloud Firestore) =====
// - Đăng nhập bằng số điện thoại + mật khẩu (ghi nhớ phiên trên máy).
// - Firestore có bộ nhớ đệm bền (IndexedDB): mất mạng vẫn nhập được,
//   có mạng lại tự đồng bộ. Đồng bộ thời gian thực bằng onSnapshot.
// - Mỗi giao dịch có mã riêng tạo sẵn trên máy → gửi lại nhiều lần cũng không bị trùng.

import { firebaseConfig } from './firebase-config.js';

const V = '10.12.2';
const BASE = `https://www.gstatic.com/firebasejs/${V}`;

let fb = null; // các hàm Firebase
let app, auth, fs;

export function isConfigured() {
  return !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('DAN_') && !firebaseConfig.projectId.startsWith('ten-du-an');
}

export async function init() {
  const [a, au, f] = await Promise.all([
    import(`${BASE}/firebase-app.js`),
    import(`${BASE}/firebase-auth.js`),
    import(`${BASE}/firebase-firestore.js`),
  ]);
  fb = { ...a, ...au, ...f };
  app = fb.initializeApp(firebaseConfig);
  auth = fb.initializeAuth(app, { persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence] });
  try {
    fs = fb.initializeFirestore(app, { localCache: fb.persistentLocalCache({ tabManager: fb.persistentMultipleTabManager() }) });
  } catch (e) {
    console.warn('Không bật được bộ nhớ đệm bền, dùng bộ nhớ tạm', e);
    fs = fb.initializeFirestore(app, {});
  }
}

// ---------- Mã định danh ----------
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '');
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- Đăng nhập ----------
const EMAIL_DOMAIN = 'sothuchi.app';
export function phoneToEmail(phone) {
  const digits = String(phone).replace(/\D/g, '').replace(/^84/, '0');
  return `${digits}@${EMAIL_DOMAIN}`;
}
export function onAuth(cb) { return fb.onAuthStateChanged(auth, cb); }
export function currentUser() { return auth.currentUser; }
export async function signIn(phone, pass) { return fb.signInWithEmailAndPassword(auth, phoneToEmail(phone), pass); }
export async function signUp(phone, pass) { return fb.createUserWithEmailAndPassword(auth, phoneToEmail(phone), pass); }
export async function signOut() { return fb.signOut(auth); }
export async function changePassword(newPass) { return fb.updatePassword(auth.currentUser, newPass); }

export function authErrorText(e) {
  const c = (e && e.code) || '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found') || c.includes('invalid-login'))
    return 'Số điện thoại hoặc mật khẩu chưa đúng.';
  if (c.includes('email-already-in-use')) return 'Số điện thoại này đã có tài khoản. Hãy chọn "Đăng nhập".';
  if (c.includes('weak-password')) return 'Mật khẩu cần ít nhất 6 ký tự.';
  if (c.includes('invalid-email')) return 'Số điện thoại chưa hợp lệ.';
  if (c.includes('network')) return 'Không có Internet. Vui lòng kiểm tra kết nối rồi thử lại.';
  if (c.includes('too-many-requests')) return 'Thử sai quá nhiều lần. Vui lòng đợi vài phút.';
  if (c.includes('requires-recent-login')) return 'Vui lòng đăng xuất rồi đăng nhập lại trước khi đổi mật khẩu.';
  return 'Có lỗi xảy ra: ' + (e && e.message ? e.message : c);
}

// ---------- Đường dẫn ----------
const userRef = (uid) => fb.doc(fs, 'users', uid);
const bookRef = (bookId) => fb.doc(fs, 'books', bookId);
const memberRef = (bookId, uid) => fb.doc(fs, 'books', bookId, 'members', uid);
const membersCol = (bookId) => fb.collection(fs, 'books', bookId, 'members');
const txCol = (bookId) => fb.collection(fs, 'books', bookId, 'transactions');
const txRef = (bookId, id) => fb.doc(fs, 'books', bookId, 'transactions', id);

// ---------- Hồ sơ & sổ ----------
export async function getUserDoc(uid) {
  try {
    const s = await fb.getDoc(userRef(uid));
    return s.exists() ? s.data() : null;
  } catch (e) {
    return null;
  }
}
export async function setUserBook(uid, bookId) {
  return fb.setDoc(userRef(uid), { bookId, updatedAt: fb.serverTimestamp() }, { merge: true });
}
export async function getBook(bookId) {
  try {
    const s = await fb.getDoc(bookRef(bookId));
    return s.exists() ? { id: s.id, ...s.data() } : null;
  } catch (e) {
    return null;
  }
}
export function watchBook(bookId, cb) {
  return fb.onSnapshot(bookRef(bookId), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), () => cb(null));
}
export async function createBook(uid, bookName, memberName, icon) {
  const bookId = newId().slice(0, 20);
  const b = fb.writeBatch(fs);
  b.set(bookRef(bookId), { ownerUid: uid, name: bookName, createdAt: fb.serverTimestamp() });
  b.set(memberRef(bookId, uid), { name: memberName, icon, role: 'owner', status: 'approved', joinedAt: fb.serverTimestamp() });
  b.set(userRef(uid), { bookId, updatedAt: fb.serverTimestamp() }, { merge: true });
  await b.commit();
  return bookId;
}
export async function renameBook(bookId, name) {
  return fb.updateDoc(bookRef(bookId), { name });
}

// ---------- Thành viên ----------
export function watchMyMember(bookId, uid, cb, onErr) {
  return fb.onSnapshot(memberRef(bookId, uid), (s) => cb(s.exists() ? { uid: s.id, ...s.data() } : null), (e) => (onErr ? onErr(e) : cb(null)));
}
export function watchMembers(bookId, cb) {
  return fb.onSnapshot(membersCol(bookId), (snap) => {
    cb(snap.docs.map((d) => ({ uid: d.id, ...d.data() })));
  }, (e) => console.warn('members', e));
}
export async function requestJoin(bookId, uid, name, icon, role = 'member') {
  return fb.setDoc(memberRef(bookId, uid), { name, icon, role: role === 'staff' ? 'staff' : 'member', status: 'pending', joinedAt: fb.serverTimestamp() });
}
/** Chủ sổ đổi quyền: 'member' = xem tất cả, 'staff' = nhân viên chỉ nhập */
export async function setMemberRole(bookId, uid, role) {
  return fb.updateDoc(memberRef(bookId, uid), { role: role === 'staff' ? 'staff' : 'member' });
}
export async function approveMember(bookId, uid) {
  return fb.updateDoc(memberRef(bookId, uid), { status: 'approved' });
}
export async function removeMember(bookId, uid) {
  return fb.deleteDoc(memberRef(bookId, uid));
}
export async function updateMyProfile(bookId, uid, name, icon) {
  return fb.updateDoc(memberRef(bookId, uid), { name, icon, updatedAt: fb.serverTimestamp() });
}

// ---------- Giao dịch ----------
function txFromDoc(d, pending) {
  const x = d.data();
  return {
    id: d.id, type: x.type, amount: x.amount, date: x.date, note: x.note || '',
    createdBy: x.createdBy, createdByName: x.createdByName || '', clientAt: x.clientAt || 0,
    updatedBy: x.updatedBy || '', pending,
  };
}

/**
 * Lắng nghe giao dịch theo thời gian thực.
 * from/to: chuỗi ngày (to có thể null = không giới hạn).
 * cb(list, meta) với meta = {hasPendingWrites, fromCache}
 */
export function watchTransactions(bookId, from, to, cb, onErr) {
  const conds = [fb.where('date', '>=', from)];
  if (to) conds.push(fb.where('date', '<=', to));
  const q = fb.query(txCol(bookId), ...conds);
  return fb.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
    const list = snap.docs.map((d) => txFromDoc(d, d.metadata.hasPendingWrites));
    cb(list, { hasPendingWrites: snap.metadata.hasPendingWrites, fromCache: snap.metadata.fromCache });
  }, (e) => { console.warn('tx', e); onErr && onErr(e); });
}

/** Nhân viên: chỉ lắng nghe các khoản CHÍNH MÌNH nhập trong một ngày (luật máy chủ cũng chỉ cho đọc khoản của mình) */
export function watchMyTransactions(bookId, uid, date, cb, onErr) {
  const q = fb.query(txCol(bookId), fb.where('createdBy', '==', uid), fb.where('date', '==', date));
  return fb.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
    const list = snap.docs.map((d) => txFromDoc(d, d.metadata.hasPendingWrites));
    cb(list, { hasPendingWrites: snap.metadata.hasPendingWrites, fromCache: snap.metadata.fromCache });
  }, (e) => { console.warn('mytx', e); onErr && onErr(e); });
}

function cleanTx(t) {
  const amount = Math.trunc(Number(t.amount));
  if (!(t.type === 'thu' || t.type === 'chi')) throw new Error('Loại giao dịch không hợp lệ');
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Số tiền không hợp lệ');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.date)) throw new Error('Ngày không hợp lệ');
  return { type: t.type, amount, date: t.date, note: String(t.note || '').trim().slice(0, 200) };
}

/**
 * Lưu giao dịch mới với mã định danh có sẵn (idempotent: lưu lại cùng mã không tạo bản trùng).
 * Không chờ máy chủ xác nhận để hoạt động được khi mất mạng; lỗi quyền truy cập trả về qua onError.
 */
export function addTransaction(bookId, id, t, user, onError) {
  const data = { ...cleanTx(t), createdBy: user.uid, createdByName: String(user.name || '').slice(0, 30), clientAt: Date.now(), createdAt: fb.serverTimestamp(), updatedAt: fb.serverTimestamp(), updatedBy: user.uid };
  fb.setDoc(txRef(bookId, id), data).catch((e) => onError && onError(e));
}
export function updateTransaction(bookId, id, t, user, onError) {
  const data = { ...cleanTx(t), updatedAt: fb.serverTimestamp(), updatedBy: user.uid };
  fb.updateDoc(txRef(bookId, id), data).catch((e) => onError && onError(e));
}
export function deleteTransaction(bookId, id, onError) {
  fb.deleteDoc(txRef(bookId, id)).catch((e) => onError && onError(e));
}

// ---------- Sao lưu & khôi phục ----------
export async function fetchAllTransactions(bookId) {
  const snap = await fb.getDocs(txCol(bookId));
  return snap.docs.map((d) => {
    const x = d.data();
    return { id: d.id, type: x.type, amount: x.amount, date: x.date, note: x.note || '', createdBy: x.createdBy, createdByName: x.createdByName || '', clientAt: x.clientAt || 0 };
  });
}
/** Khôi phục: ghi lại theo đúng mã cũ → không bao giờ nhân đôi dữ liệu */
export async function restoreTransactions(bookId, list, user, onProgress) {
  let done = 0;
  for (let i = 0; i < list.length; i += 400) {
    const b = fb.writeBatch(fs);
    for (const t of list.slice(i, i + 400)) {
      if (!t.id || !/^[A-Za-z0-9_-]{6,64}$/.test(t.id)) continue;
      const data = {
        ...cleanTx(t), createdBy: String(t.createdBy || user.uid), createdByName: String(t.createdByName || user.name).slice(0, 30),
        clientAt: Math.trunc(Number(t.clientAt)) || Date.now(), createdAt: fb.serverTimestamp(), updatedAt: fb.serverTimestamp(), updatedBy: user.uid,
      };
      b.set(txRef(bookId, t.id), data);
      done++;
    }
    await b.commit();
    onProgress && onProgress(done);
  }
  return done;
}
