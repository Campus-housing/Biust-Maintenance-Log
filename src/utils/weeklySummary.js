// The weekly summary for supervisors: what came in, what was fixed, and above all what is overdue, block by block.
// Pure calculations (no Firebase) so they can be tested on their own.
import { average, blockLabel, categoryMeta, formatDuration, hotspotRooms, openAgeMs, resolutionMs, roomLabel, slaState, slaTargetMs } from './helpers';

const DAY = 86400000;
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Written out by hand so it reads the same in every browser ("Mon 7 Dec", "Sun 13 Dec 2026").
const fmt = (ms, withYear) => { const d = new Date(ms); return DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + (withYear ? ' ' + d.getFullYear() : ''); };

// Monday-to-Sunday week; offset 0 = this week, -1 = last week, ...
export function weekRange(offset = 0, now = new Date()) {
  const d = new Date(now); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + offset * 7);
  const end = new Date(d); end.setDate(end.getDate() + 7);
  const last = end.getTime() - DAY;
  return {
    start: d.getTime(), end: end.getTime(),
    label: fmt(d.getTime(), false) + ' - ' + fmt(last, true),
  };
}

export function computeWeekly(tickets, range) {
  const inWeek = (iso) => { const t = new Date(iso).getTime(); return t >= range.start && t < range.end; };
  const reported = tickets.filter((t) => t.reportedAt && inWeek(t.reportedAt));
  const resolved = tickets.filter((t) => t.status === 'done' && t.resolvedAt && inWeek(t.resolvedAt));
  const open = tickets.filter((t) => t.status !== 'done');
  const overdue = open.filter((t) => slaState(t) === 'overdue');
  const unassigned = open.filter((t) => !t.assignedTo && (openAgeMs(t) || 0) > DAY);

  const blocks = new Map();
  const row = (b) => { if (!blocks.has(b)) blocks.set(b, { block: b, label: blockLabel(b), reported: 0, resolved: 0, open: 0, overdue: 0, oldestDays: 0 }); return blocks.get(b); };
  reported.forEach((t) => { row(t.block).reported++; });
  resolved.forEach((t) => { row(t.block).resolved++; });
  open.forEach((t) => { const r = row(t.block); r.open++; if (slaState(t) === 'overdue') r.overdue++; r.oldestDays = Math.max(r.oldestDays, Math.floor((openAgeMs(t) || 0) / DAY)); });
  const byBlock = [...blocks.values()].sort((a, b) => b.overdue - a.overdue || b.open - a.open || a.label.localeCompare(b.label));

  const topOverdue = overdue
    .map((t) => ({ t, by: (openAgeMs(t) || 0) - slaTargetMs(t) }))
    .sort((a, b) => b.by - a.by).slice(0, 8)
    .map(({ t, by }) => ({ code: t.code || '', where: blockLabel(t.block) + ' - ' + roomLabel(t.room), category: categoryMeta(t.category).label, description: t.description || '', overdueBy: formatDuration(by) }));

  const monthAgo = range.end - 30 * DAY;
  const watch = hotspotRooms(tickets.filter((t) => t.reportedAt && new Date(t.reportedAt).getTime() >= monthAgo && new Date(t.reportedAt).getTime() < range.end), 5)
    .map((g) => ({ where: blockLabel(g.block) + ' - ' + roomLabel(g.room), count: g.count }));

  const times = resolved.map(resolutionMs).filter((x) => x !== null);
  return {
    range, reported: reported.length, resolved: resolved.length, open: open.length, overdue: overdue.length, unassigned: unassigned.length,
    urgentOpen: open.filter((t) => t.urgent).length, avgFixMs: times.length ? average(times) : null, byBlock, topOverdue, watch,
  };
}

// Plain text for pasting into WhatsApp (asterisks make bold there).
export function weeklyMessage(s) {
  const L = [];
  L.push('*BIUST Maintenance & Facilities - weekly summary*', s.range.label, '');
  L.push('*This week:* ' + s.reported + ' reported, ' + s.resolved + ' fixed' + (s.avgFixMs !== null ? ' (average ' + formatDuration(s.avgFixMs) + ' to fix)' : ''));
  L.push('*Open now:* ' + s.open + ' (' + s.overdue + ' overdue' + (s.urgentOpen ? ', ' + s.urgentOpen + ' urgent' : '') + ')', '');
  const od = s.byBlock.filter((b) => b.overdue > 0);
  if (od.length) { L.push('*Overdue by block*'); od.forEach((b) => L.push('- ' + b.label + ': ' + b.overdue + ' overdue (oldest open ' + b.oldestDays + ' days)')); L.push(''); }
  else { L.push('Nothing is overdue.', ''); }
  if (s.topOverdue.length) { L.push('*Longest overdue*'); s.topOverdue.slice(0, 5).forEach((t) => L.push('- ' + t.where + ' (' + t.category + '): ' + t.description + ' - ' + t.overdueBy + ' late')); L.push(''); }
  if (s.unassigned) L.push('*Needs a maintainer:* ' + s.unassigned + ' open ' + (s.unassigned === 1 ? 'ticket has' : 'tickets have') + ' nobody assigned.');
  if (s.watch.length) L.push('*Rooms to watch (30 days):* ' + s.watch.map((w) => w.where + ' x' + w.count).join(', '));
  return L.join('\n').trim();
}

// Rows for the Excel download.
export function weeklySheets(s) {
  return {
    Summary: [
      ['BIUST Maintenance & Facilities - weekly summary'], [s.range.label], [],
      ['Reported this week', s.reported], ['Fixed this week', s.resolved], ['Average time to fix', s.avgFixMs !== null ? formatDuration(s.avgFixMs) : ''],
      ['Open now', s.open], ['Overdue now', s.overdue], ['Urgent and open', s.urgentOpen], ['Open with nobody assigned (over 24h)', s.unassigned],
    ],
    'By block': [['Block', 'Overdue now', 'Open now', 'Reported this week', 'Fixed this week', 'Oldest open (days)'], ...s.byBlock.map((b) => [b.label, b.overdue, b.open, b.reported, b.resolved, b.oldestDays])],
    'Longest overdue': [['Ticket', 'Where', 'Category', 'What', 'Overdue by'], ...s.topOverdue.map((t) => [t.code, t.where, t.category, t.description, t.overdueBy])],
    'Rooms to watch': [['Where', 'Reports in 30 days'], ...s.watch.map((w) => [w.where, w.count])],
  };
}
