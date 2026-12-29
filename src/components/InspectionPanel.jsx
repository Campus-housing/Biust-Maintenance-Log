import './inspection.css';
import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, setDoc, updateDoc, where } from 'firebase/firestore';
import { db, ticketsCol } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { CATEGORIES, SEMESTERS } from '../utils/constants';
import { currentSemester, makeTicketCode, publicMirror } from '../utils/helpers';
import {
  allTicketed, blockText, currentSemesterId, defaultBeds, inspectableBlocks, inspectionDocId, inspectedEntries, issueKey, issuesIn, progress,
  reportFileName, roomKey, roomList, semesterById, ticketGroups,
} from '../utils/inspection';
import { buildInspectionReport } from '../utils/inspectionReport';
import InspectionRoomForm from './InspectionRoomForm';

// End-of-semester inspection: walk a block room by room, then download the department's own workbook, filled in.
export default function InspectionPanel({ onClose }) {
  const { currentUser, name, isAdmin, isSupervisor, isReporter, assignedBlocks } = useAuth();
  const showToast = useToast();
  const everyBlock = useMemo(() => inspectableBlocks(), []);
  const blocks = isAdmin || isSupervisor ? everyBlock : everyBlock.filter((b) => assignedBlocks.includes(b));
  const canEdit = isAdmin || isReporter;

  const [block, setBlock] = useState(blocks[0] || '');
  const [semesterId, setSemesterId] = useState(currentSemesterId());
  const [inspection, setInspection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState(null);
  const [newRoom, setNewRoom] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [sync, setSync] = useState({ pending: false, cache: false });
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);

  useEffect(() => {
    const up = () => setOnline(true); const down = () => setOnline(false);
    window.addEventListener('online', up); window.addEventListener('offline', down);
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down); };
  }, []);

  useEffect(() => {
    if (!block) return undefined;
    setLoading(true); setEditing(null); setError('');
    const q = query(collection(db, 'inspections'), where('block', '==', block), where('semesterId', '==', semesterId));
    return onSnapshot(
      q, { includeMetadataChanges: true },
      (snap) => { const d = snap.docs[0]; setInspection(d ? { id: d.id, ...d.data() } : null); setSync({ pending: snap.metadata.hasPendingWrites, cache: snap.metadata.fromCache }); setLoading(false); },
      (e) => { console.error(e); setError('Could not load this inspection.'); setLoading(false); }
    );
  }, [block, semesterId]);

  const list = useMemo(() => roomList(block, inspection), [block, inspection]);
  const prog = useMemo(() => progress(inspection, list), [inspection, list]);
  const groups = useMemo(() => ticketGroups(inspection, list), [inspection, list]);
  const pendingIssues = groups.reduce((n, g) => n + g.issues.length, 0);
  const ref = inspection ? doc(db, 'inspections', inspection.id) : null;
  const sem = semesterById(semesterId);

  // Firestore queues offline writes for this app session. A later server rejection is still reported here.
  const writeFailed = (what) => (e) => {
    console.error(e);
    setError(what + ' could not be saved on the server' + (e && e.code === 'permission-denied' ? ' (not allowed - ask an admin to check your block and the published rules).' : '. Open it again with signal to retry.'));
  };

  function start() {
    setError('');
    const now = new Date().toISOString();
    setDoc(doc(db, 'inspections', inspectionDocId(semesterId, block)), {
      block, semesterId, semesterLabel: sem.label, status: 'draft', inspectorUid: currentUser.uid, inspectorName: name || currentUser.email,
      createdAt: now, updatedAt: now, rooms: {},
    }).catch(writeFailed('The inspection'));
  }

  function saveRoom(label, data, goNext) {
    const now = new Date().toISOString();
    updateDoc(ref, { ['rooms.' + roomKey(label)]: { ...data, room: String(label), at: now, by: name || currentUser.email }, updatedAt: now }).catch(writeFailed('Room ' + label));
    showToast('Room ' + label + ' saved');
    if (goNext) {
      const rooms = { ...(inspection.rooms || {}), [roomKey(label)]: data };
      const after = list.slice(list.indexOf(label) + 1).find((l) => !rooms[roomKey(l)]);
      setEditing(after || null);
    } else {
      setEditing(null);
    }
  }

  function setStatus(status) {
    const now = new Date().toISOString();
    updateDoc(ref, status === 'complete'
      ? { status, completedAt: now, completedBy: { uid: currentUser.uid, name: name || currentUser.email }, updatedAt: now }
      : { status, completedAt: null, updatedAt: now }).catch(writeFailed('The status change'));
    showToast(status === 'complete' ? 'Inspection marked complete' : 'Inspection reopened');
  }

  // One tap: a maintenance ticket per room + category for every finding that doesn't have one yet.
  async function raiseTickets() {
    if (groups.length === 0) return;
    const names = (id) => (CATEGORIES.find((c) => c.id === id) || { label: id }).label;
    const perCat = {}; groups.forEach((g) => { perCat[g.category] = (perCat[g.category] || 0) + 1; });
    const summary = Object.entries(perCat).map(([c, n]) => n + ' ' + names(c)).join(', ');
    if (!window.confirm('Raise ' + groups.length + (groups.length === 1 ? ' maintenance ticket' : ' maintenance tickets') + ' for ' + pendingIssues + (pendingIssues === 1 ? ' issue' : ' issues') + '?\n\n' + summary + '\n\nOne ticket per room and kind of problem. Issues that already have a ticket are skipped.')) return;
    setError('');
    const inspector = name || currentUser.email;
    const sem = currentSemester().id;
    const done = {};
    for (const g of groups) {
      const now = new Date().toISOString();
      const ticket = {
        code: makeTicketCode(blockText(block), g.label) + '-' + g.category.slice(0, 1).toUpperCase(), block, room: g.label, category: g.category,
        description: g.description, reportedBy: inspector, contact: '', urgent: false, photoId: null,
        status: 'pending', reportedAt: now, resolvedAt: null, semester: sem, reportedByUid: currentUser.uid,
        notes: [{ text: 'Raised from the end-of-semester inspection (' + blockText(block) + ', ' + sem + ').', byName: inspector, byRole: 'inspection', at: now, isSystem: true }],
        source: 'inspection', inspectionId: inspection.id,
      };
      const tref = doc(ticketsCol); // the id is made on the phone, so this works with no signal too
      setDoc(tref, ticket).catch(writeFailed('A ticket for room ' + g.label));
      setDoc(doc(db, 'publicBoard', tref.id), publicMirror(ticket)).catch((e) => console.error('public mirror write failed', e));
      g.issues.forEach((is) => { done['rooms.' + g.roomKey + '.ticketed.' + issueKey(is.bed, is.id)] = tref.id; });
    }
    updateDoc(ref, { ...done, updatedAt: new Date().toISOString() }).catch(writeFailed('The ticket record'));
    showToast(groups.length + (groups.length === 1 ? ' ticket raised' : ' tickets raised') + (online ? '' : ' (uploads when you have signal)'));
  }

  async function download() {
    setBusy('download'); setError('');
    try {
      const res = await fetch(import.meta.env.BASE_URL + 'templates/26Block_InspectionSM1.xlsx');
      if (!res.ok) throw new Error('template missing');
      const bytes = await buildInspectionReport(new Uint8Array(await res.arrayBuffer()), inspection, list);
      const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = reportFileName(inspection);
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) { console.error(e); setError(online ? 'Could not build the report. Check your connection and try again.' : "You're offline and the report template isn't saved on this phone yet. Open the app once with signal, then you can download reports offline."); }
    setBusy('');
  }

  const rooms = (inspection && inspection.rooms) || {};
  const visible = list.filter((l) => {
    const r = rooms[roomKey(l)];
    return filter === 'all' || (filter === 'todo' && !r) || (filter === 'issues' && r && issuesIn(r) > 0);
  });
  const pct = prog.total ? Math.round((prog.done / prog.total) * 100) : 0;

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card">
        <div className="modal-header">
          <h2 className="display">Room inspection</h2>
          <button type="button" className="icon-btn" onClick={onClose}>✕</button>
        </div>

        {blocks.length === 0 ? (
          <p className="dim" style={{ fontSize: 13 }}>You have no residence assigned yet. Ask an admin to assign your block in Manage.</p>
        ) : editing != null ? (
          <InspectionRoomForm
            key={editing} label={editing} initial={rooms[roomKey(editing)]} defaultBeds={defaultBeds(block)} block={block} uid={currentUser.uid} canEdit={canEdit && inspection.status !== 'complete'}
            position={'Room ' + (list.indexOf(editing) + 1) + ' of ' + list.length + ' · ' + blockText(block)}
            hasNext={list.indexOf(editing) < list.length - 1}
            onSave={(data, next) => saveRoom(editing, data, next)} onBack={() => setEditing(null)}
          />
        ) : (
          <>
            <div className="form-grid-2" style={{ marginBottom: 10 }}>
              <div>
                <label className="field-label">Block</label>
                <select className="input" value={block} onChange={(e) => setBlock(e.target.value)}>
                  {blocks.map((b) => <option key={b} value={b}>{blockText(b)}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">Semester</label>
                <select className="input" value={semesterId} onChange={(e) => setSemesterId(e.target.value)}>
                  {SEMESTERS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </div>
            </div>

            {loading ? (
              <div className="loading-wrap"><div className="spinner"></div></div>
            ) : !inspection && sync.cache && !online ? (
              <div className="empty-card" style={{ textAlign: 'left', padding: 16 }}>
                <p style={{ margin: 0, fontSize: 14 }}>You're offline, and this inspection isn't available in this app session yet. Open it while you have signal first; if you lose signal later, keep this page open until it reconnects.</p>
              </div>
            ) : !inspection ? (
              <div className="empty-card" style={{ textAlign: 'left', padding: 16 }}>
                <p style={{ margin: '0 0 10px', fontSize: 14 }}>No inspection yet for <strong>{blockText(block)}</strong> — {sem.label}.</p>
                {canEdit ? (
                  <button type="button" className="submit-btn" disabled={busy === 'start'} onClick={start}>{busy === 'start' ? 'Starting…' : 'Start the inspection'}</button>
                ) : <p className="dim" style={{ fontSize: 12, margin: 0 }}>Nothing has been recorded for this block and semester.</p>}
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 13 }}>
                  <strong>{prog.done} of {prog.total} rooms inspected</strong>
                  <span style={{ color: prog.withIssues ? '#E15554' : 'var(--muted)' }}>{prog.withIssues} with issues</span>
                </div>
                <div className="insp-bar"><span style={{ width: pct + '%' }}></span></div>
                <p className={'insp-sync ' + (!online || sync.pending ? 'insp-sync-wait' : 'insp-sync-ok')}>
                  {!online ? 'Offline - changes are queued in this app session. Keep this page open until it reconnects; reloading may lose unsynced changes.' : sync.pending ? 'Uploading your latest changes...' : 'All saved'}
                </p>
                <p className="dim" style={{ fontSize: 11, margin: '0 0 8px' }}>
                  {inspection.status === 'complete' ? '✓ Marked complete' : 'In progress'} · started by {inspection.inspectorName}
                </p>

                <div className="insp-actions">
                  <button type="button" className="badge-btn" disabled={busy === 'download' || prog.done === 0} onClick={download}>{busy === 'download' ? 'Building…' : 'Download report (Excel)'}</button>
                  {canEdit && (inspection.status === 'complete'
                    ? <button type="button" className="badge-btn" disabled={busy === 'status'} onClick={() => setStatus('draft')}>Reopen</button>
                    : <button type="button" className="badge-btn" disabled={busy === 'status' || prog.done === 0} onClick={() => setStatus('complete')}>Mark complete</button>)}
                </div>

                {canEdit && pendingIssues > 0 && (
                  <div className="insp-tickets">
                    <div style={{ fontSize: 13 }}><strong>{pendingIssues} {pendingIssues === 1 ? 'issue needs' : 'issues need'} maintenance</strong><br /><span className="dim" style={{ fontSize: 11 }}>One tap makes {groups.length === 1 ? 'a ticket' : groups.length + ' tickets'} for the maintainers, grouped by room and kind of problem.</span></div>
                    <button type="button" className="submit-btn" style={{ width: 'auto', padding: '9px 14px' }} disabled={busy === 'tickets'} onClick={raiseTickets}>{busy === 'tickets' ? 'Raising…' : 'Raise tickets'}</button>
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[['all', 'All rooms'], ['todo', 'Not yet'], ['issues', 'With issues']].map(([id, text]) => (
                    <button key={id} type="button" className="chip" aria-pressed={filter === id}
                      style={filter === id ? { background: 'var(--text)', color: 'var(--bg)', borderColor: 'var(--text)' } : undefined} onClick={() => setFilter(id)}>{text}</button>
                  ))}
                </div>

                <div className="insp-rooms">
                  {visible.map((l) => {
                    const r = rooms[roomKey(l)]; const n = r ? issuesIn(r) : 0;
                    return (
                      <button key={l} type="button" className={'insp-room ' + (!r ? '' : n ? 'insp-room-issues' : 'insp-room-done')} onClick={() => setEditing(l)}>
                        <span className="insp-room-name">Room {l}</span>
                        <span className="insp-room-state">{!r ? 'Not yet' : n ? n + (n === 1 ? ' issue' : ' issues') + (allTicketed(r) ? ' · ticketed' : '') : 'All good'}</span>
                      </button>
                    );
                  })}
                  {visible.length === 0 && <p className="dim" style={{ fontSize: 12, gridColumn: '1 / -1' }}>Nothing here.</p>}
                </div>

                {canEdit && inspection.status !== 'complete' && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input className="input" placeholder="Add a room that isn't listed" value={newRoom} onChange={(e) => setNewRoom(e.target.value)} />
                    <button type="button" className="badge-btn" disabled={!newRoom.trim()} onClick={() => { setEditing(newRoom.trim()); setNewRoom(''); }}>Add</button>
                  </div>
                )}
              </>
            )}
            {error && <p className="form-error">{error}</p>}
            {inspection && inspectedEntries(inspection, list).length === 0 && !loading && <p className="dim" style={{ fontSize: 11 }}>Tap a room to begin. Everything starts as Good — change only what isn't.</p>}
          </>
        )}
      </div>
    </div>
  );
}
