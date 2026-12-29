// Admin/supervisor view of the whole semester's inspections: who has started, how far they are, how many issues, how many
// already have maintenance tickets. Pure calculations (no Firebase).
import { blockText, inspectableBlocks, issueKey, normalizeRoom, progress, roomIssues, roomList } from './inspection';

export function blockStats(block, inspection) {
  const list = roomList(block, inspection);
  const base = { block, label: blockText(block), inspection: inspection || null, total: list.length, done: 0, withIssues: 0, issues: 0, ticketed: 0, state: 'none', by: '', updatedAt: null };
  if (!inspection) return base;
  const p = progress(inspection, list);
  let issues = 0; let ticketed = 0;
  Object.values(inspection.rooms || {}).forEach((r) => {
    const found = roomIssues(normalizeRoom(r)); const t = r.ticketed || {};
    issues += found.length; ticketed += found.filter((x) => t[issueKey(x.bed, x.id)]).length;
  });
  return { ...base, done: p.done, withIssues: p.withIssues, issues, ticketed, by: inspection.inspectorName || '', updatedAt: inspection.updatedAt || null,
    state: inspection.status === 'complete' ? 'complete' : p.done > 0 ? 'progress' : 'started' };
}

// One row per inspectable block, in a stable order.
export function overviewRows(inspections) {
  const byBlock = new Map(); (inspections || []).forEach((i) => byBlock.set(i.block, i));
  return inspectableBlocks().map((b) => blockStats(b, byBlock.get(b)));
}
export function overviewTotals(rows) {
  return rows.reduce((t, r) => ({
    blocks: t.blocks + 1, complete: t.complete + (r.state === 'complete' ? 1 : 0), started: t.started + (r.state !== 'none' ? 1 : 0),
    rooms: t.rooms + r.total, done: t.done + r.done, issues: t.issues + r.issues, ticketed: t.ticketed + r.ticketed,
  }), { blocks: 0, complete: 0, started: 0, rooms: 0, done: 0, issues: 0, ticketed: 0 });
}
// A message to chase up the blocks that are not finished (for WhatsApp).
export function chaseMessage(rows, semesterLabel) {
  const open = rows.filter((r) => r.state !== 'complete');
  if (open.length === 0) return 'All block inspections for ' + semesterLabel + ' are complete. Thank you!';
  return ['*Room inspections still outstanding - ' + semesterLabel + '*', '',
    ...open.map((r) => '- ' + r.label + ': ' + (r.state === 'none' ? 'not started' : r.done + ' of ' + r.total + ' rooms' + (r.by ? ' (' + r.by + ')' : ''))),
    '', 'Please finish and mark your block complete in the app.'].join('\n');
}
