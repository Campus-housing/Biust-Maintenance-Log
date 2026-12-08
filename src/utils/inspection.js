// End-of-semester room inspection: the checklist (it mirrors the columns of the department's own workbook,
// 26Block_InspectionSM1.xlsx), helpers, and the shape of what is saved. No Firebase code in here.
//
// Every room has a LEFT side and a RIGHT side in a double room, each with its own bedframe, mattress, wardrobe, study
// light, notice board, chair and study table. The key (uses key / how many / condition), the main light, the ceiling
// fan and the curtains exist once per room. The workbook gets one row per side, repeating the room number, exactly as
// its BPC sheet does; the once-per-room items sit on the first (left) row so REPORT counts them once.
import { SEMESTERS } from './constants';
import { ROOMS_BY_BLOCK } from './rooms';

export const CONDITIONS = [
  { id: 'good', label: 'Good' },
  { id: 'notgood', label: 'Not Good' },
  { id: 'unavailable', label: 'Unavailable' },
];
export const COND_LABEL = { good: 'Good', notgood: 'Not Good', unavailable: 'Unavailable' };
// Items marked `optional` can be set to 'na' ("not in this room"): not checked, not an issue, left blank in the workbook.
// (Different from 'unavailable', which means it should be there but is missing.)
export const NA = 'na';
const isIssue = (v) => !!v && (v.c === 'notgood' || v.c === 'unavailable');
const condText = (v) => (!v ? 'Good' : v.c === NA ? '' : COND_LABEL[v.c] || 'Good');

// `col` = the column this item occupies on the DATA sheet; `scope` = once per side (left/right) or once per room.
export const INSPECTION_ITEMS = [
  { id: 'key', label: 'Key condition', col: 'E', scope: 'room' },
  { id: 'bedframe', label: 'Bedframe', col: 'F', scope: 'side' },
  { id: 'mattress', label: 'Mattress', col: 'G', scope: 'side' },
  { id: 'wardrobe', label: 'Wardrobe', col: 'H', scope: 'side' },
  { id: 'mainLight', label: 'Main light', col: 'I', scope: 'room' },
  { id: 'studyLight', label: 'Study light', col: 'J', scope: 'side', optional: true },
  { id: 'noticeBoard', label: 'Notice board', col: 'K', scope: 'side', optional: true },
  { id: 'chair', label: 'Chair', col: 'L', scope: 'side' },
  { id: 'studyTable', label: 'Study table', col: 'M', scope: 'side' },
  { id: 'fan', label: 'Ceiling fan', col: 'N', scope: 'room' },
  { id: 'curtains', label: 'Curtains / blinds', col: 'O', scope: 'room' },
];
export const SIDE_ITEMS = INSPECTION_ITEMS.filter((i) => i.scope === 'side');
export const ROOM_ITEMS = INSPECTION_ITEMS.filter((i) => i.scope === 'room');
export const SIDE_NAME = { a: 'Left', b: 'Right' };
export const itemById = (id) => INSPECTION_ITEMS.find((i) => i.id === id);

// Rooms with ONE side (one student). Everything else is a double room with a left and a right side. Edit if that changes.
export const SINGLE_ROOM_BLOCKS = ['BPC', 'Old Main Boys', 'Old Main Girls'];
export const defaultBeds = (block) => (SINGLE_ROOM_BLOCKS.includes(block) ? 1 : 2);

// One-tap wording for the usual problems (free typing is always possible).
export const ITEM_NOTES = {
  key: ['Key is damaged', 'Occupant lost the key', 'Lock is loose'],
  bedframe: ['Bedframe is broken', 'No bedframe', 'Bedframe is loose'],
  mattress: ['Mattress is torn', 'Mattress is stained', 'No mattress'],
  wardrobe: ["There's no wardrobe", 'Wardrobe door is loose', 'Wardrobe lock is broken'],
  mainLight: ['Bulb housing is damaged', 'Main light is not working'],
  studyLight: ['Study light is not working', 'No study light'],
  noticeBoard: ['Notice board is missing', 'Notice board is damaged'],
  chair: ['Chair is broken', 'No chair'],
  studyTable: ['Study table is damaged', 'No study table'],
  fan: ['Fan is not working', 'Fan is noisy', 'No fan in the room'],
  curtains: ['Curtains are torn', 'No curtains or blinds'],
};

const roomLike = (x) => /^[A-Za-z]{0,2}\d{1,3}[A-Za-z]?$/.test(String(x));
export const blockText = (b) => (/^(\d|[A-F])$/.test(String(b)) ? 'Block ' + b : String(b || ''));

// The title the department's workbook carries in DATA!A2.
export function blockSheetName(block) {
  return block === 'BPC' ? 'BPC SATELLITE ACCOMODATION' : blockText(block).toUpperCase();
}

export function currentSemesterId(now = new Date()) {
  let found = SEMESTERS[0];
  for (const s of SEMESTERS) if (now.getTime() >= new Date(s.start).getTime()) found = s;
  return found.id;
}
export const semesterById = (id) => SEMESTERS.find((s) => s.id === id) || SEMESTERS[0];

export const inspectionDocId = (semesterId, block) => semesterId + '__' + String(block).replace(/[^A-Za-z0-9]+/g, '-');

// Firestore field names are used as map keys: keep them plain.
export const roomKey = (room) => 'r' + String(room).trim().replace(/[^A-Za-z0-9]/g, '_');

// Locations that have a room list can be inspected.
export const inspectableBlocks = () => Object.keys(ROOMS_BY_BLOCK).filter((b) => (ROOMS_BY_BLOCK[b] || []).some(roomLike));

// Rooms to walk through: the location's numbered rooms, plus anything extra the inspector added.
export function roomList(block, inspection) {
  const base = [...new Set((ROOMS_BY_BLOCK[block] || []).filter(roomLike))];
  const extra = Object.values((inspection && inspection.rooms) || {}).map((r) => r.room).filter((r) => r && !base.includes(r));
  return [...base, ...new Set(extra)];
}

// ------------------------------------------------------------------ the shape of one room
//   { room, beds: 1|2, usesKey, keys, a: { items }, b?: { items }, shared: { key, mainLight, fan, curtains }, comment }
export function blankSide() {
  const items = {};
  SIDE_ITEMS.forEach((i) => { items[i.id] = { c: 'good', n: '' }; });
  return { items };
}
export function blankShared() {
  const items = {};
  ROOM_ITEMS.forEach((i) => { items[i.id] = { c: 'good', n: '' }; });
  return items;
}
export function blankRoom(room, beds = 2) {
  return { room: String(room), beds, usesKey: true, keys: 1, a: blankSide(), ...(beds === 2 ? { b: blankSide() } : {}), shared: blankShared(), comment: '' };
}
// Also accepts the very first flat shape ({ usesKey, keys, items: {every item}, comment }).
export function normalizeRoom(r) {
  if (!r) return null;
  if (r.a) return { ...r, beds: r.beds || (r.b ? 2 : 1), usesKey: r.usesKey !== false, keys: r.keys == null ? 1 : r.keys, shared: { ...blankShared(), ...(r.shared || {}) } };
  const side = blankSide(); const shared = blankShared();
  Object.entries(r.items || {}).forEach(([id, v]) => { if (side.items[id]) side.items[id] = v; else if (shared[id]) shared[id] = v; });
  return { room: r.room, beds: 1, usesKey: r.usesKey !== false, keys: r.usesKey === false ? 0 : (r.keys == null ? 1 : r.keys), a: side, shared, comment: r.comment || '' };
}

// Everything in the room that isn't Good: the key, the left side, the right side, then the other shared items.
export function roomIssues(room) {
  const r = normalizeRoom(room); const out = [];
  if (!r) return out;
  const push = (side, it, v) => { if (isIssue(v)) out.push({ bed: side, id: it.id, label: it.label, c: v.c, n: v.n || '' }); };
  ROOM_ITEMS.filter((it) => it.id === 'key').forEach((it) => push(null, it, r.shared[it.id]));
  SIDE_ITEMS.forEach((it) => push('a', it, r.a.items[it.id]));
  if (r.b) SIDE_ITEMS.forEach((it) => push('b', it, r.b.items[it.id]));
  ROOM_ITEMS.filter((it) => it.id !== 'key').forEach((it) => push(null, it, r.shared[it.id]));
  return out;
}
export const issuesIn = (room) => roomIssues(room).length;

export function progress(inspection, list) {
  const rooms = (inspection && inspection.rooms) || {};
  let done = 0; let withIssues = 0;
  list.forEach((label) => { const r = rooms[roomKey(label)]; if (r) { done++; if (issuesIn(r) > 0) withIssues++; } });
  return { total: list.length, done, withIssues };
}

// Inspected rooms, in walking order — what goes on the workbook's DATA sheet.
export function inspectedEntries(inspection, list) {
  const rooms = (inspection && inspection.rooms) || {};
  return list.map((label) => ({ label, data: rooms[roomKey(label)] })).filter((e) => e.data);
}

// The rows a room produces on the DATA sheet: one per side. The once-per-room items (key, main light, fan, curtains)
// sit on the first row only, so the workbook's REPORT counts them once per room instead of twice.
export function reportRows(label, room) {
  const r = normalizeRoom(room);
  const noteOf = (v) => (v && v.n ? v.n.trim() : '');
  const rows = [];
  ['a', 'b'].forEach((sideKey, idx) => {
    const side = r[sideKey];
    if (!side) return;
    const cells = {}; const notes = [];
    SIDE_ITEMS.forEach((it) => { cells[it.col] = condText(side.items[it.id]); if (isIssue(side.items[it.id]) && noteOf(side.items[it.id])) notes.push(noteOf(side.items[it.id])); });
    if (idx === 0) ROOM_ITEMS.forEach((it) => { cells[it.col] = condText(r.shared[it.id]); if (isIssue(r.shared[it.id]) && noteOf(r.shared[it.id])) notes.push(noteOf(r.shared[it.id])); });
    rows.push({
      label: String(label), side: sideKey, first: idx === 0, cells,
      usesKey: idx === 0 ? r.usesKey !== false : null, keys: idx === 0 ? (r.usesKey === false ? 0 : Number(r.keys) || 0) : null,
      comment: idx === 0 && (r.comment || '').trim() ? r.comment.trim() : notes.join('; '),
    });
  });
  return rows;
}

export function reportFileName(inspection) {
  const sem = semesterById(inspection.semesterId);
  const yy = ((sem.id.match(/^(\d{4})/) || [])[1] || '2026').slice(2);
  const n = (sem.id.match(/S(\d)$/) || [])[1] || '1';
  return yy + 'Block_InspectionSM' + n + '_' + blockText(inspection.block).replace(/\s+/g, '') + '.xlsx';
}

// ------------------------------------------------------------------ one-tap maintenance tickets
// Which maintenance category an inspection finding belongs to (edit to taste).
export const ITEM_CATEGORY = {
  key: 'access', bedframe: 'furniture', wardrobe: 'furniture', chair: 'furniture', studyTable: 'furniture', noticeBoard: 'furniture',
  mattress: 'inventory', curtains: 'inventory', mainLight: 'electricity', studyLight: 'electricity', fan: 'electricity',
};
export const issueKey = (bed, id) => (bed || 'room') + '_' + id;

export function describeIssue(is, doubleRoom) {
  const where = doubleRoom && is.bed ? ' (' + SIDE_NAME[is.bed] + ')' : '';
  return is.label + where + ': ' + ((is.n || '').trim() || (is.c === 'unavailable' ? 'missing / unavailable' : 'not good'));
}

// Issues that don't have a ticket yet, grouped into one ticket per room + category.
export function ticketGroups(inspection, list) {
  const out = [];
  inspectedEntries(inspection, list).forEach(({ label, data }) => {
    const room = normalizeRoom(data); const done = data.ticketed || {};
    const byCat = {};
    roomIssues(room).filter((is) => !done[issueKey(is.bed, is.id)]).forEach((is) => {
      const cat = ITEM_CATEGORY[is.id] || 'furniture';
      (byCat[cat] = byCat[cat] || []).push(is);
    });
    Object.entries(byCat).forEach(([category, issues]) => out.push({
      label: String(label), roomKey: roomKey(label), category, issues,
      description: 'Inspection: ' + issues.map((is) => describeIssue(is, room.beds === 2)).join('; '),
    }));
  });
  return out;
}
// True when every issue in the room already has a ticket.
export const allTicketed = (data) => {
  const done = (data && data.ticketed) || {};
  const issues = roomIssues(data);
  return issues.length > 0 && issues.every((is) => done[issueKey(is.bed, is.id)]);
};
