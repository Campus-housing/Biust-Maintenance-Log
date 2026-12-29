// Planned (recurring) maintenance: a plan says "check X in Y every N days"; each period a ticket is raised once.
// Pure calculations (no Firebase) so they can be tested on their own.
export const FREQUENCIES = [
  { days: 7, label: 'Every week' },
  { days: 14, label: 'Every 2 weeks' },
  { days: 30, label: 'Every month' },
  { days: 91, label: 'Every 3 months' },
  { days: 182, label: 'Every 6 months' },
  { days: 365, label: 'Every year' },
];
export const frequencyLabel = (days) => (FREQUENCIES.find((f) => f.days === Number(days)) || { label: 'Every ' + days + ' days' }).label;

// Ideas to tap when creating a plan (free typing is always possible).
export const PLAN_IDEAS = ['Fire extinguisher check', 'Geyser / water heater check', 'Emergency lights test', 'Gutters and drains clearing', 'Water tank cleaning', 'Pest control'];

const DAY = 86400000;
const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const planStart = (plan) => startOfDay(plan.startDate + 'T00:00:00');

// Which period are we in? 0 is the first period (it begins on the start date); negative = not started yet.
export function periodIndex(plan, now = new Date()) {
  return Math.floor((startOfDay(now).getTime() - planStart(plan).getTime()) / (Number(plan.everyDays) * DAY));
}
// A plan is due when it is switched on, has started, and this period has no ticket yet. Missed periods are not backfilled:
// if nobody opened the app for three months, one ticket is raised for the current period, not three.
export function isDue(plan, now = new Date()) {
  const p = periodIndex(plan, now);
  return plan.active !== false && p >= 0 && p > (plan.lastPeriod == null ? -1 : plan.lastPeriod);
}
export function nextDueDate(plan) {
  const next = Math.max(plan.lastPeriod == null ? 0 : plan.lastPeriod + 1, 0);
  return new Date(planStart(plan).getTime() + next * Number(plan.everyDays) * DAY);
}
// One fixed id per plan and period, so two admins opening the app at once cannot raise it twice.
export const planTicketId = (planId, period) => 'pm-' + planId + '-' + period;

export function buildPlanTicket(plan, period, { code, uid, semester, nowIso }) {
  const due = new Date(planStart(plan).getTime() + period * Number(plan.everyDays) * DAY);
  return {
    code, block: plan.block, room: plan.room || '', category: plan.category,
    description: plan.title + (plan.notes ? ' - ' + plan.notes : ''),
    reportedBy: 'Planned maintenance', contact: '', urgent: false, photoId: null,
    status: 'pending', reportedAt: nowIso, resolvedAt: null, semester, reportedByUid: uid,
    notes: [{ text: 'Planned maintenance (' + frequencyLabel(plan.everyDays).toLowerCase() + '), due ' + due.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + '.', byName: 'Planned maintenance', byRole: 'system', at: nowIso, isSystem: true }],
    source: 'planned', planId: plan.id, planPeriod: period,
  };
}
