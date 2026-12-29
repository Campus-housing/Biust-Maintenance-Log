import './inspection.css';
import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db, publicBoardCol } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { blockText, inspectableBlocks, roomList } from '../utils/inspection';
import { categoryMeta, formatDuration, statusMeta } from '../utils/helpers';
import { inspectionsForRoom, repeatKinds, ticketsForRoom } from '../utils/roomHistory';
import { usePhotoSrc } from '../utils/photos';

const date = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

function HistThumb({ id }) {
  const src = usePhotoSrc({ photoId: id });
  return <div className="insp-thumb">{src ? <img src={src} alt="evidence" /> : <span className="dim" style={{ fontSize: 10 }}>…</span>}</div>;
}

// Everything known about one room: every ticket it has had, and what each semester's inspection found.
export default function RoomHistoryPanel({ onClose }) {
  const { isAdmin, isSupervisor, assignedBlocks } = useAuth();
  const every = useMemo(() => inspectableBlocks(), []);
  const blocks = isAdmin || isSupervisor ? every : every.filter((b) => assignedBlocks.includes(b));
  const [block, setBlock] = useState(blocks[0] || '');
  const [room, setRoom] = useState('');
  const [board, setBoard] = useState(null);
  const [inspections, setInspections] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!block) return undefined;
    let alive = true;
    setBoard(null); setInspections(null); setRoom(''); setError('');
    // The public board is used for tickets because every role may read it (RAs may only read tickets they reported themselves).
    getDocs(query(publicBoardCol, where('block', '==', block)))
      .then((s) => { if (alive) setBoard(s.docs.map((d) => ({ id: d.id, ...d.data() }))); })
      .catch((e) => { console.error(e); if (alive) { setBoard([]); setError('Could not load the tickets.'); } });
    getDocs(query(collection(db, 'inspections'), where('block', '==', block)))
      .then((s) => { if (alive) setInspections(s.docs.map((d) => ({ id: d.id, ...d.data() }))); })
      .catch((e) => { console.error(e); if (alive) { setInspections([]); setError('Could not load the inspections.'); } });
    return () => { alive = false; };
  }, [block]);

  const rooms = useMemo(() => roomList(block), [block]);
  const tickets = useMemo(() => (board && room ? ticketsForRoom(board, room) : []), [board, room]);
  const found = useMemo(() => (inspections && room ? inspectionsForRoom(inspections, room) : []), [inspections, room]);
  const repeats = repeatKinds(tickets);
  const open = tickets.filter((t) => t.status !== 'done').length;

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card">
        <div className="modal-header"><h2 className="display">Room history</h2><button type="button" className="icon-btn" onClick={onClose}>✕</button></div>
        {blocks.length === 0 ? <p className="dim" style={{ fontSize: 13 }}>You have no residence assigned yet.</p> : (
          <>
            <div className="form-grid-2" style={{ marginBottom: 10 }}>
              <div><label className="field-label">Block</label>
                <select className="input" value={block} onChange={(e) => setBlock(e.target.value)}>{blocks.map((b) => <option key={b} value={b}>{blockText(b)}</option>)}</select></div>
              <div><label className="field-label">Room</label>
                <select className="input" value={room} onChange={(e) => setRoom(e.target.value)}><option value="">Choose…</option>{rooms.map((r) => <option key={r} value={r}>{r}</option>)}</select></div>
            </div>
            {error && <p className="form-error">{error}</p>}
            {!room ? <p className="dim" style={{ fontSize: 13 }}>Choose a room to see its tickets and inspection findings.</p> : !board || !inspections ? <div className="loading-wrap"><div className="spinner"></div></div> : (
              <>
                <p style={{ fontSize: 13, margin: '0 0 4px' }}><strong>{tickets.length} {tickets.length === 1 ? 'ticket' : 'tickets'}</strong> ({open} open) · inspected in {found.length} {found.length === 1 ? 'semester' : 'semesters'}</p>
                {repeats.length > 0 && <p style={{ fontSize: 12, color: '#F2A93C', margin: '0 0 8px' }}>Keeps coming back: {repeats.map((r) => categoryMeta(r.category).label + ' ×' + r.count).join(', ')}</p>}

                <label className="field-label" style={{ display: 'block', marginTop: 12 }}>Inspections</label>
                {found.length === 0 ? <p className="dim" style={{ fontSize: 12 }}>This room hasn't been inspected yet.</p> : (
                  <div className="insp-tl">
                    {found.map((f) => (
                      <div key={f.id} className="hist-insp">
                        <strong style={{ fontSize: 13 }}>{f.semester}</strong> <span className="dim" style={{ fontSize: 11 }}>· {date(f.at)}{f.by ? ' · ' + f.by : ''}</span>
                        {f.issues.length === 0 ? <div style={{ fontSize: 12, color: '#4FB477' }}>All good</div> : f.issues.map((i) => <div key={i} style={{ fontSize: 12, color: '#E15554' }}>• {i}</div>)}
                        {f.comment && <div className="dim" style={{ fontSize: 11 }}>“{f.comment}”</div>}
                        {f.photos.length > 0 && <div className="insp-thumbs">{f.photos.map((id) => <HistThumb key={id} id={id} />)}</div>}
                      </div>
                    ))}
                  </div>
                )}

                <label className="field-label" style={{ display: 'block' }}>Tickets</label>
                {tickets.length === 0 ? <p className="dim" style={{ fontSize: 12 }}>No tickets for this room.</p> : (
                  <div className="insp-tl">
                    {tickets.map((t) => (
                      <div key={t.id} className="hist-ticket">
                        <div style={{ fontSize: 13 }}>{t.description}</div>
                        <div className="dim" style={{ fontSize: 11 }}>
                          {categoryMeta(t.category).label} · {date(t.reportedAt)} · {statusMeta(t.status).label}
                          {t.status === 'done' && t.resolvedAt ? ' · fixed in ' + formatDuration(new Date(t.resolvedAt) - new Date(t.reportedAt)) : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
