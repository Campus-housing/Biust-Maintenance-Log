import './inspection.css';
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useToast } from '../contexts/ToastContext';
import { SEMESTERS } from '../utils/constants';
import { currentSemesterId, reportFileName, roomList, semesterById } from '../utils/inspection';
import { chaseMessage, overviewRows, overviewTotals } from '../utils/inspectionOverview';
import { buildInspectionReport } from '../utils/inspectionReport';

const STATE = { none: 'Not started', started: 'Started', progress: 'In progress', complete: 'Complete' };

function saveFile(bytes, name, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// Admin/supervisor: how far every block's inspection has got this semester, and all the finished reports in one go.
export default function InspectionOverviewPanel({ onClose }) {
  const showToast = useToast();
  const [semesterId, setSemesterId] = useState(currentSemesterId());
  const [inspections, setInspections] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const sem = semesterById(semesterId);

  useEffect(() => {
    setInspections(null);
    return onSnapshot(query(collection(db, 'inspections'), where('semesterId', '==', semesterId)),
      (snap) => setInspections(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => { console.error(e); setError('Could not load the inspections.'); });
  }, [semesterId]);

  const rows = useMemo(() => overviewRows(inspections || []), [inspections]);
  const totals = useMemo(() => overviewTotals(rows), [rows]);

  async function template() {
    const res = await fetch(import.meta.env.BASE_URL + 'templates/26Block_InspectionSM1.xlsx');
    if (!res.ok) throw new Error('template missing');
    return new Uint8Array(await res.arrayBuffer());
  }
  async function downloadOne(r) {
    setBusy(r.block); setError('');
    try { saveFile(await buildInspectionReport(await template(), r.inspection, roomList(r.block, r.inspection)), reportFileName(r.inspection), XLSX_TYPE); }
    catch (e) { console.error(e); setError('Could not build that report. Check your connection and try again.'); }
    setBusy('');
  }
  async function downloadAll() {
    setBusy('all'); setError('');
    try {
      const tpl = await template(); const mod = await import('jszip'); const JSZip = mod.default || mod; const zip = new JSZip();
      const ready = rows.filter((r) => r.inspection && r.done > 0);
      for (const r of ready) {
        // eslint-disable-next-line no-await-in-loop
        zip.file(reportFileName(r.inspection), await buildInspectionReport(tpl, r.inspection, roomList(r.block, r.inspection)), { createFolders: false });
      }
      saveFile(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }), 'Inspection-reports-' + semesterId + '.zip', 'application/zip');
      showToast(ready.length + (ready.length === 1 ? ' report' : ' reports') + ' downloaded');
    } catch (e) { console.error(e); setError('Could not build the reports. Check your connection and try again.'); }
    setBusy('');
  }
  async function copyChase() {
    const msg = chaseMessage(rows, sem.label);
    try { await navigator.clipboard.writeText(msg); showToast('Message copied - paste it into WhatsApp'); setText(''); } catch { setText(msg); }
  }
  const ready = rows.filter((r) => r.inspection && r.done > 0).length;

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card">
        <div className="modal-header"><h2 className="display">Inspection overview</h2><button type="button" className="icon-btn" onClick={onClose}>✕</button></div>
        <label className="field-label">Semester</label>
        <select className="input" style={{ marginBottom: 12 }} value={semesterId} onChange={(e) => setSemesterId(e.target.value)}>
          {SEMESTERS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
        {error && <p className="form-error">{error}</p>}
        {!inspections ? <div className="loading-wrap"><div className="spinner"></div></div> : (
          <>
            <p className="insp-totals" style={{ fontSize: 13, margin: '0 0 10px' }}>
              <strong>{totals.complete} of {totals.blocks} blocks complete</strong> · {totals.done} of {totals.rooms} rooms inspected · {totals.issues} issues ({totals.ticketed} with tickets)
            </p>
            <div className="insp-actions">
              <button type="button" className="submit-btn" style={{ width: 'auto', padding: '9px 14px' }} disabled={busy === 'all' || ready === 0} onClick={downloadAll}>{busy === 'all' ? 'Building…' : 'Download all reports (zip)' + (ready ? ' · ' + ready : '')}</button>
              <button type="button" className="badge-btn" onClick={copyChase}>Copy chase-up message</button>
            </div>
            {text && (<><p className="dim" style={{ fontSize: 11 }}>Couldn't copy automatically — select and copy this:</p><textarea className="input" rows={6} readOnly value={text} onFocus={(e) => e.target.select()} /></>)}
            <div style={{ marginTop: 8 }}>
              {rows.map((r) => (
                <div key={r.block} className="insp-ov-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 14 }}>{r.label}</strong>
                      <span className={'insp-chip insp-chip-' + r.state}>{STATE[r.state]}</span>
                    </div>
                    <div className="dim" style={{ fontSize: 11, marginTop: 2 }}>
                      {r.state === 'none' ? r.total + ' rooms' : r.done + ' of ' + r.total + ' rooms · ' + r.issues + (r.issues === 1 ? ' issue' : ' issues') + (r.issues ? ' (' + r.ticketed + ' ticketed)' : '') + (r.by ? ' · ' + r.by : '')}
                    </div>
                    {r.state !== 'none' && <div className="insp-bar-mini"><span style={{ width: (r.total ? Math.round((r.done / r.total) * 100) : 0) + '%' }}></span></div>}
                  </div>
                  {r.inspection && r.done > 0 && <button type="button" className="badge-btn" disabled={busy === r.block} onClick={() => downloadOne(r)}>{busy === r.block ? '…' : 'Report'}</button>}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
