// Test-only stand-in for firebase/firestore: in-memory, with an offline switch, and STRICT about one thing the real rules
// do: reading a ticket that does not exist yet is refused (even for an admin), so code that does it fails here too.
const db = {}; const subs = {};
const col = (n) => (db[n] ||= new Map());
const fire = (n) => (subs[n] || []).forEach((f) => f());
const fireAll = () => Object.keys(subs).forEach(fire);
let offline = false; let pending = 0; const queue = [];
function write(colName, apply) { apply(); fire(colName); if (offline) { pending++; fireAll(); return new Promise((res) => queue.push(res)); } return Promise.resolve(); }
window.__mockSetOffline = (v) => { offline = v; if (!v) { const q = queue.splice(0); pending = 0; q.forEach((r) => r()); } fireAll(); };
window.__mockPending = () => pending;
export const getFirestore = (app) => ({ app });
export const initializeFirestore = (app) => ({ app });
export const persistentLocalCache = () => ({});
export const persistentMultipleTabManager = () => ({});
export const collection = (d, name) => ({ __col: name });
export const doc = (d, c, id) => { const ref = c === undefined && d && d.__col ? { __col: d.__col, __id: 'auto-' + Math.random().toString(36).slice(2, 10) } : { __col: c, __id: id }; ref.id = ref.__id; return ref; };
export const query = (c, ...clauses) => ({ __col: c.__col, __clauses: clauses });
export const where = (field, op, value) => ({ field, op, value });
export const orderBy = (field, dir) => ({ __order: { field, dir } });
export const limit = (n) => ({ __limit: n });
export const arrayUnion = (...items) => ({ __arrayUnion: items });
export const deleteField = () => ({ __delete: true });
export async function getDoc(ref) { const data = col(ref.__col).get(ref.__id); return { exists: () => !!data, data: () => data, id: ref.__id }; }
export function setDoc(ref, data, opts) { return write(ref.__col, () => { const c = col(ref.__col); c.set(ref.__id, opts && opts.merge && c.has(ref.__id) ? { ...c.get(ref.__id), ...data } : data); }); }
export function addDoc(cref, data) { const id = 'mock-' + Math.random().toString(36).slice(2, 10); return write(cref.__col, () => col(cref.__col).set(id, data)).then(() => ({ id })); }
function applyUpdate(ref, patch) {
  const c = col(ref.__col); const cur = c.get(ref.__id) || {}; const m = { ...cur };
  for (const k in patch) {
    if (k.includes('.')) { const [top, ...rest] = k.split('.'); m[top] = { ...(m[top] || {}) }; let o = m[top]; rest.slice(0, -1).forEach((x) => { o[x] = { ...(o[x] || {}) }; o = o[x]; }); o[rest[rest.length - 1]] = patch[k]; }
    else if (patch[k] && patch[k].__delete) delete m[k];
    else m[k] = patch[k] && patch[k].__arrayUnion ? [...(cur[k] || []), ...patch[k].__arrayUnion] : patch[k];
  }
  c.set(ref.__id, m);
}
export function updateDoc(ref, patch) { return write(ref.__col, () => applyUpdate(ref, patch)); }
export function deleteDoc(ref) { return write(ref.__col, () => col(ref.__col).delete(ref.__id)); }
export async function runTransaction(d, fn) {
  const tx = {
    get: async (ref) => { if (ref.__col === 'tickets' && !col('tickets').has(ref.__id)) { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; throw e; } return getDoc(ref); },
    set: (ref, data) => { col(ref.__col).set(ref.__id, data); fire(ref.__col); return tx; },
    update: (ref, patch) => { applyUpdate(ref, patch); fire(ref.__col); return tx; },
  };
  return fn(tx);
}
function run(q) {
  let e = [...col(q.__col).entries()];
  (q.__clauses || []).forEach((c) => { if (c.op) e = e.filter(([, d]) => c.op === 'in' ? c.value.includes(d[c.field]) : d[c.field] === c.value); });
  const ord = (q.__clauses || []).find((c) => c.__order);
  if (ord) { const { field, dir } = ord.__order; e.sort((a, b) => (a[1][field] > b[1][field] ? 1 : -1) * (dir === 'desc' ? -1 : 1)); }
  const lim = (q.__clauses || []).find((c) => c.__limit); if (lim) e = e.slice(0, lim.__limit);
  return e;
}
export async function getDocs(cref) { const e = run(cref); return { size: e.length, empty: e.length === 0, docs: e.map(([id, data]) => ({ id, data: () => data })) }; }
export function onSnapshot(q, a, b, c) {
  const next = typeof a === 'function' ? a : b;
  const n = q.__col; (subs[n] ||= []);
  const go = () => {
    if (n === 'publicBoard' && !q.__id && window.__boardFixture) {
      if (window.__boardFixture === 'error') c(new Error('Test board unavailable'));
      return;
    }
    if (q.__id) {
      const data = col(q.__col).get(q.__id);
      next({ exists: () => !!data, data: () => data, id: q.__id });
      return;
    }
    const e = run(q); next({ size: e.length, empty: e.length === 0, docs: e.map(([id, data]) => ({ id, data: () => data })), metadata: { hasPendingWrites: pending > 0, fromCache: offline } }); };
  subs[n].push(go); const timer = setTimeout(go, 0);
  return () => { clearTimeout(timer); subs[n] = subs[n].filter((f) => f !== go); };
}
window.__setBoardFixture = (state) => { window.__boardFixture = state; fire('publicBoard'); };
window.__mockGet = (c, id) => col(c).get(id);
window.__mockAll = (c) => [...col(c).entries()].map(([id, d]) => ({ id, ...d }));
window.__mockSeed = (c, id, data) => { col(c).set(id, data); fire(c); };
