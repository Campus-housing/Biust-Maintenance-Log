import { collection, doc, getDocs, runTransaction } from 'firebase/firestore';
import { db } from '../firebase';
import { currentSemester, makeTicketCode, publicMirror } from './helpers';
import { buildPlanTicket, isDue, periodIndex, planTicketId } from './plans';

// The guard is the PLAN's own record, not the ticket: the rules refuse a read of a ticket that does not exist yet
// (even for an admin), whereas an admin can always read plans. Firestore transactions are serialised, so if two admins
// run this at once the second one re-reads the plan, sees the period is done, and does nothing.
export async function raiseIfDue(tx, { planRef, ticketRef, publicRef, period, ticket, publicTicket, nowIso }) {
  const planSnap = await tx.get(planRef);
  if (!planSnap.exists()) return false;
  const last = planSnap.data().lastPeriod;
  if ((last == null ? -1 : last) >= period) return false;
  tx.set(ticketRef, ticket);
  tx.set(publicRef, publicTicket);
  tx.update(planRef, { lastPeriod: period, lastRaisedAt: nowIso });
  return true;
}

// Raises a ticket for every plan that has come due. Safe to call as often as you like (each plan + period has one fixed
// ticket id and is guarded as above). Admin only - the rules enforce that.
export async function runDuePlans(currentUser) {
  const snap = await getDocs(collection(db, 'maintenancePlans'));
  const now = new Date(); let made = 0;
  for (const d of snap.docs) {
    const plan = { id: d.id, ...d.data() };
    if (!isDue(plan, now)) continue;
    const period = periodIndex(plan, now);
    const ticketRef = doc(db, 'tickets', planTicketId(plan.id, period));
    const nowIso = now.toISOString();
    const ticket = buildPlanTicket(plan, period, { code: makeTicketCode(plan.block, plan.room || 'PM') + '-PM', uid: currentUser.uid, semester: currentSemester().id, nowIso });
    // eslint-disable-next-line no-await-in-loop
    const raised = await runTransaction(db, (tx) => raiseIfDue(tx, {
      planRef: doc(db, 'maintenancePlans', plan.id), ticketRef, publicRef: doc(db, 'publicBoard', ticketRef.id), period, ticket, publicTicket: publicMirror(ticket), nowIso,
    }));
    if (raised) made++;
  }
  return made;
}
