import './inspection.css';
import { useEffect, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { BLOCK_GROUPS, CATEGORIES } from '../utils/constants';
import { blockLabel, categoryMeta } from '../utils/helpers';
import { FREQUENCIES, PLAN_IDEAS, frequencyLabel, isDue, nextDueDate } from '../utils/plans';
import { runDuePlans } from '../utils/plansRunner';

const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmt = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const blank = () => ({ title: '', block: 'BPC', room: '', category: 'electricity', everyDays: 91, startDate: today(), notes: '' });

// Recurring checks (fire extinguishers, geysers, ...). Admins manage the plans; supervisors can see them.
export default function PlannedMaintenancePanel({ onClose }) {
  const { currentUser, name, isAdmin } = useAuth();
  const showToast = useToast();
  const [plans, setPlans] = useState(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blank());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => onSnapshot(collection(db, 'maintenancePlans'), (snap) => setPlans(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => { console.error(e); setError('Could not load the plans.'); }), []);

  async function raiseDue() {
    setBusy(true); setError('');
    try { const n = await runDuePlans(currentUser); showToast(n ? n + (n === 1 ? ' ticket raised' : ' tickets raised') : 'Nothing is due right now'); }
    catch (e) { console.error(e); setError('Could not raise the tickets. Check your connection and try again.'); }
    setBusy(false);
  }

  async function create(e) {
    e.preventDefault();
    if (!form.title.trim()) { setError('Give the plan a name.'); return; }
    setBusy(true); setError('');
    try {
      await addDoc(collection(db, 'maintenancePlans'), {
        title: form.title.trim(), block: form.block, room: form.room.trim(), category: form.category, everyDays: Number(form.everyDays),
        startDate: form.startDate, notes: form.notes.trim(), active: true, lastPeriod: null, createdAt: new Date().toISOString(), createdByName: name || currentUser.email,
      });
      setAdding(false); setForm(blank());
      const n = await runDuePlans(currentUser); // a plan that starts today raises its first ticket straight away
      showToast(n ? 'Plan saved - first ticket raised' : 'Plan saved');
    } catch (err) { console.error(err); setError('Could not save the plan. Check your connection and try again.'); }
    setBusy(false);
  }

  const toggle = (p) => updateDoc(doc(db, 'maintenancePlans', p.id), { active: p.active === false }).catch((e) => { console.error(e); setError('Could not change the plan.'); });
  const remove = (p) => { if (window.confirm('Delete "' + p.title + '"? Tickets it already raised stay.')) deleteDoc(doc(db, 'maintenancePlans', p.id)).catch((e) => { console.error(e); setError('Could not delete the plan.'); }); };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const dueNow = (plans || []).filter((p) => isDue(p)).length;

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card">
        <div className="modal-header">
          <h2 className="display">Planned maintenance</h2>
          <button type="button" className="icon-btn" onClick={onClose}>✕</button>
        </div>
        <p className="dim" style={{ fontSize: 12, margin: '0 0 12px', lineHeight: 1.5 }}>Recurring checks that raise a ticket by themselves each period. Tickets are raised whenever an admin opens the app, once per period, so nothing is missed or doubled.</p>
        {error && <p className="form-error">{error}</p>}

        {isAdmin && !adding && (
          <div className="insp-actions">
            <button type="button" className="submit-btn" style={{ width: 'auto', padding: '9px 14px' }} onClick={() => setAdding(true)}>New plan</button>
            <button type="button" className="badge-btn" disabled={busy} onClick={raiseDue}>{busy ? 'Working…' : 'Raise due tickets now' + (dueNow ? ' (' + dueNow + ')' : '')}</button>
          </div>
        )}

        {adding && (
          <form onSubmit={create} className="insp-plan-form">
            <label className="field-label">What needs doing?</label>
            <input className="input" placeholder="e.g. Fire extinguisher check" value={form.title} onChange={set('title')} />
            <div className="insp-chips">{PLAN_IDEAS.map((t) => <button key={t} type="button" className="chip" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => setForm((f) => ({ ...f, title: t }))}>{t}</button>)}</div>
            <div className="form-grid-2" style={{ marginTop: 10 }}>
              <div><label className="field-label">Where</label>
                <select className="input" value={form.block} onChange={set('block')}>
                  {BLOCK_GROUPS.map((g) => <optgroup key={g.label} label={g.label}>{g.options.map((b) => <option key={b} value={b}>{blockLabel(b)}</option>)}</optgroup>)}
                </select></div>
              <div><label className="field-label">Room / area (optional)</label><input className="input" placeholder="e.g. Kitchenette" value={form.room} onChange={set('room')} /></div>
              <div><label className="field-label">Kind of work</label>
                <select className="input" value={form.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
              <div><label className="field-label">How often</label>
                <select className="input" value={form.everyDays} onChange={set('everyDays')}>{FREQUENCIES.map((f) => <option key={f.days} value={f.days}>{f.label}</option>)}</select></div>
            </div>
            <label className="field-label" style={{ display: 'block', marginTop: 10 }}>First one is due on</label>
            <input className="input" type="date" value={form.startDate} onChange={set('startDate')} />
            <label className="field-label" style={{ display: 'block', marginTop: 10 }}>Notes for the maintainer (optional)</label>
            <input className="input" value={form.notes} onChange={set('notes')} />
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button type="submit" className="submit-btn" disabled={busy}>{busy ? 'Saving…' : 'Save plan'}</button>
              <button type="button" className="badge-btn" onClick={() => { setAdding(false); setError(''); }}>Cancel</button>
            </div>
          </form>
        )}

        {!plans ? <div className="loading-wrap"><div className="spinner"></div></div> : plans.length === 0 ? (
          <p className="dim" style={{ fontSize: 13 }}>No plans yet.{isAdmin ? ' Tap New plan to add the first recurring check.' : ''}</p>
        ) : (
          <div style={{ marginTop: 10 }}>
            {[...plans].sort((a, b) => nextDueDate(a) - nextDueDate(b)).map((p) => (
              <div key={p.id} className="insp-plan">
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: 14 }}>{p.title}</strong>
                  <div className="dim" style={{ fontSize: 11 }}>{blockLabel(p.block)}{p.room ? ' · ' + p.room : ''} · {categoryMeta(p.category).label} · {frequencyLabel(p.everyDays)}</div>
                  <div style={{ fontSize: 11, marginTop: 2, color: p.active === false ? 'var(--dim)' : isDue(p) ? '#F2A93C' : 'var(--muted)' }}>
                    {p.active === false ? 'Paused' : isDue(p) ? 'Due now' : 'Next: ' + fmt(nextDueDate(p))}{p.lastRaisedAt ? ' · last raised ' + fmt(p.lastRaisedAt) : ''}
                  </div>
                </div>
                {isAdmin && (
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button type="button" className="badge-btn" onClick={() => toggle(p)}>{p.active === false ? 'Resume' : 'Pause'}</button>
                    <button type="button" className="badge-btn" onClick={() => remove(p)}>Delete</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
