// Everything the app knows about one room: its tickets over time and what each inspection found. Pure (no Firebase).
import { describeIssue, normalizeRoom, roomIssues, roomKey, semesterById } from './inspection';

const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();

export function ticketsForRoom(board, room) {
  return (board || []).filter((t) => same(t.room, room)).sort((a, b) => String(b.reportedAt).localeCompare(String(a.reportedAt)));
}
// "Electricity x3" style repeat faults: the same kind of problem reported more than once in this room.
export function repeatKinds(tickets) {
  const n = {}; tickets.forEach((t) => { n[t.category] = (n[t.category] || 0) + 1; });
  return Object.entries(n).filter(([, c]) => c > 1).map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);
}
// One entry per semester that inspected this room, newest first.
export function inspectionsForRoom(inspections, room) {
  const key = roomKey(room);
  return (inspections || []).map((ins) => {
    const raw = (ins.rooms || {})[key];
    if (!raw) return null;
    const r = normalizeRoom(raw);
    return {
      id: ins.id, semesterId: ins.semesterId, semester: ins.semesterLabel || semesterById(ins.semesterId).label, status: ins.status,
      at: raw.at || ins.updatedAt, by: raw.by || ins.inspectorName || '', beds: r.beds, comment: (r.comment || '').trim(), photos: raw.photos || [],
      issues: roomIssues(r).map((is) => describeIssue(is, r.beds === 2)),
    };
  }).filter(Boolean).sort((a, b) => String(b.semesterId).localeCompare(String(a.semesterId)));
}
