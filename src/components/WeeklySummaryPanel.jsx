import './inspection.css';
import { useEffect, useMemo, useState } from 'react';
import { getDocs } from 'firebase/firestore';
import { ticketsCol } from '../firebase';
import { useToast } from '../contexts/ToastContext';
import { formatDuration } from '../utils/helpers';
import { computeWeekly, weekRange, weeklyMessage, weeklySheets } from '../utils/weeklySummary';

// Weekly summary for supervisors and admins: what came in, what was fixed, and what is overdue, block by block.
export default function WeeklySummaryPanel({ onClose }) {
  const showToast = useToast();
  const [tickets, setTickets] = useState(null);
  const [error, setError] = useState('');
  const [offset, setOffset] = useState(0);
  const [text, setText] = useState('');

  useEffect(() => {
    let alive = true;
    getDocs(ticketsCol)
      .then((snap) => { if (alive) setTickets(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); })
      .catch((e) => { console.error(e); if (alive) setError('Could not load the tickets. Check your connection and try again.'); });
    return () => { alive = false; };
  }, []);

  const range = useMemo(() => weekRange(offset), [offset]);
  const s = useMemo(() => (tickets ? computeWeekly(tickets, range) : null), [tickets, range]);

  async function copy() {
    const msg = weeklyMessage(s);
    try { await navigator.clipboard.writeText(msg); showToast('Summary copied - paste it into WhatsApp'); setText(''); }
    catch { setText(msg); }
  }
  async function download() {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    Object.entries(weeklySheets(s)).forEach(([name, rows]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name));
    XLSX.writeFile(wb, 'weekly-summary-' + new Date(range.start).toISOString().slice(0, 10) + '.xlsx');
  }

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card">
        <div className="modal-header">
          <h2 className="display">Weekly summary</h2>
          <button type="button" className="icon-btn" onClick={onClose}>✕</button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
          <button type="button" className="badge-btn" onClick={() => setOffset((o) => o - 1)}>← Earlier</button>
          <strong className="wk-label" style={{ fontSize: 13, textAlign: 'center' }}>{range.label}</strong>
          <button type="button" className="badge-btn" disabled={offset >= 0} onClick={() => setOffset((o) => o + 1)}>Later →</button>
        </div>

        {error && <p className="form-error">{error}</p>}
        {!s && !error && <div className="loading-wrap"><div className="spinner"></div></div>}
        {s && (
          <>
            <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(2,1fr)', marginBottom: 12 }}>
              <div className="stat-card"><div className="mono stat-num">{s.reported}</div><div className="stat-label">Reported this week</div></div>
              <div className="stat-card"><div className="mono stat-num" style={{ color: '#4FB477' }}>{s.resolved}</div><div className="stat-label">Fixed this week</div></div>
              <div className="stat-card"><div className="mono stat-num">{s.open}</div><div className="stat-label">Open now</div></div>
              <div className="stat-card"><div className="mono stat-num" style={{ color: s.overdue ? '#E15554' : '#4FB477' }}>{s.overdue}</div><div className="stat-label">Overdue now</div></div>
            </div>
            <p className="dim" style={{ fontSize: 11, margin: '0 0 12px' }}>
              {s.avgFixMs !== null ? 'Average time to fix this week: ' + formatDuration(s.avgFixMs) + '. ' : ''}
              {s.unassigned ? s.unassigned + ' open ' + (s.unassigned === 1 ? 'ticket has' : 'tickets have') + ' nobody assigned. ' : ''}
              Open and overdue are as of now; the week only changes what was reported and fixed.
            </p>

            <label className="field-label">Overdue by block</label>
            {s.byBlock.length === 0 ? <p className="dim" style={{ fontSize: 12 }}>No tickets yet.</p> : (
              <table className="summary-table" style={{ marginTop: 8 }}>
                <thead><tr><th>Block</th><th>Overdue</th><th>Open</th><th>New</th><th>Fixed</th><th>Oldest</th></tr></thead>
                <tbody>
                  {s.byBlock.map((b) => (
                    <tr key={b.block}><td>{b.label}</td><td style={b.overdue ? { color: '#E15554', fontWeight: 700 } : undefined}>{b.overdue}</td><td>{b.open}</td><td>{b.reported}</td><td>{b.resolved}</td><td>{b.open ? b.oldestDays + 'd' : '—'}</td></tr>
                  ))}
                </tbody>
              </table>
            )}

            {s.topOverdue.length > 0 && (
              <>
                <label className="field-label" style={{ display: 'block', marginTop: 16 }}>Longest overdue</label>
                <div style={{ marginTop: 6 }}>
                  {s.topOverdue.map((t) => (
                    <div key={t.code + t.description} className="user-row" style={{ cursor: 'default', borderBottom: '1px solid var(--border)' }}>
                      <span><strong>{t.where}</strong><br /><span className="dim" style={{ fontSize: 11 }}>{t.category} · {t.description}</span></span>
                      <span className="mono" style={{ fontSize: 11, color: '#E15554' }}>{t.overdueBy} late</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {s.watch.length > 0 && (
              <p className="dim" style={{ fontSize: 12, marginTop: 14 }}><strong>Rooms to watch (last 30 days):</strong> {s.watch.map((w) => w.where + ' ×' + w.count).join(', ')}</p>
            )}

            <div className="insp-actions" style={{ marginTop: 16 }}>
              <button type="button" className="submit-btn" style={{ width: 'auto', padding: '9px 14px' }} onClick={copy}>Copy for WhatsApp</button>
              <button type="button" className="badge-btn" onClick={download}>Download Excel</button>
            </div>
            {text && (<><p className="dim" style={{ fontSize: 11 }}>Couldn't copy automatically — select and copy this:</p><textarea className="input" rows={8} readOnly value={text} onFocus={(e) => e.target.select()} /></>)}
          </>
        )}
      </div>
    </div>
  );
}
