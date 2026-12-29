import { useState } from 'react';
import { compressImage, queuePhoto } from '../utils/inspectionPhotos';
import { usePhotoSrc } from '../utils/photos';
import { CONDITIONS, ITEM_NOTES, NA, ROOM_ITEMS, SIDE_ITEMS, blankRoom, blankSide, issueKey, normalizeRoom } from '../utils/inspection';

const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

// One condition row: Good / Not Good / Unavailable, plus a note (with one-tap wording) when it isn't good.
// Study lights and notice boards can be skipped ("Not in this room") because not every room has one.
function ItemRow({ item, value, canEdit, onCond, onNote, ticketed }) {
  const cur = value || { c: 'good', n: '' };
  const skipped = cur.c === NA;
  return (
    <div className="insp-item">
      <div className="insp-item-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span>{item.label}</span>
        {item.optional && (
          <button type="button" disabled={!canEdit} className="chip" aria-pressed={skipped}
            style={skipped ? { background: 'var(--text)', color: 'var(--bg)', borderColor: 'var(--text)', padding: '3px 10px', fontSize: 11 } : { padding: '3px 10px', fontSize: 11 }}
            onClick={() => onCond(skipped ? 'good' : NA)}>Not in this room</button>
        )}
      </div>
      {skipped ? (
        <p className="dim" style={{ fontSize: 12, margin: 0 }}>Skipped — this room doesn't have one, so it isn't checked.</p>
      ) : (
        <>
          <div className="insp-seg">
            {CONDITIONS.map((c) => (
              <button key={c.id} type="button" disabled={!canEdit} className={cur.c === c.id ? 'on-' + c.id : ''} onClick={() => onCond(c.id)}>{c.label}</button>
            ))}
          </div>
          {cur.c !== 'good' && ticketed && <p style={{ fontSize: 11, margin: '6px 0 0', color: '#4FB477' }}>✓ Maintenance ticket raised</p>}
          {cur.c !== 'good' && (
            <div style={{ marginTop: 8 }}>
              <input className="input" placeholder="What's wrong? (shows in the report)" disabled={!canEdit} value={cur.n || ''} onChange={(e) => onNote(e.target.value)} />
              {canEdit && (
                <div className="insp-chips">
                  {(ITEM_NOTES[item.id] || []).map((t) => (
                    <button key={t} type="button" className="chip" style={{ padding: '3px 9px', fontSize: 11 }} onClick={() => onNote(t)}>{t}</button>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// A small evidence photo; shows the local copy straight away (even before it has uploaded).
function Thumb({ id, local, canEdit, onRemove }) {
  const stored = usePhotoSrc({ photoId: id });
  const src = local || stored;
  return (
    <div className="insp-thumb">
      {src ? <img src={src} alt="evidence" /> : <span className="dim" style={{ fontSize: 10 }}>…</span>}
      {canEdit && <button type="button" aria-label="Remove photo" onClick={onRemove}>✕</button>}
    </div>
  );
}

// One room's checklist: the key (once), then the left side and the right side (each with its own furniture), then the shared items.
export default function InspectionRoomForm({ label, initial, defaultBeds, block, uid, canEdit, position, hasNext, onSave, onBack }) {
  const [data, setData] = useState(() => normalizeRoom(clone(initial)) || blankRoom(label, defaultBeds));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [previews, setPreviews] = useState({});
  const two = data.beds === 2 && !!data.b;

  const edit = (fn) => setData((d) => { const n = clone(d); fn(n); return n; });
  const setBeds = (count) => edit((d) => { d.beds = count; if (count === 2 && !d.b) d.b = blankSide(); if (count === 1) delete d.b; });
  const allGood = () => edit((d) => {
    [d.a, d.b].filter(Boolean).forEach((side) => SIDE_ITEMS.forEach((it) => { if (side.items[it.id].c !== NA) side.items[it.id] = { c: 'good', n: '' }; }));
    ROOM_ITEMS.forEach((it) => { d.shared[it.id] = { c: 'good', n: '' }; });
  });
  const setShared = (id, patch) => edit((d) => { d.shared[id] = { ...d.shared[id], ...patch }; });
  const setSide = (sideKey, id, patch) => edit((d) => { d[sideKey].items[id] = { ...d[sideKey].items[id], ...patch }; });
  const cond = (fn, id, c) => fn(id, c === 'good' || c === NA ? { c, n: '' } : { c });
  function setUsesKey(yes) {
    edit((d) => {
      const key = d.shared.key || { c: 'good', n: '' };
      d.usesKey = yes; d.keys = yes ? Math.max(1, Number(d.keys) || 1) : 0;
      if (!yes && key.c === 'good') d.shared.key = { c: 'unavailable', n: key.n || '' };
      else if (yes && key.c === 'unavailable' && !key.n) d.shared.key = { c: 'good', n: '' };
    });
  }

  async function addPhotos(e) {
    const files = [...e.target.files]; e.target.value = '';
    let count = (data.photos || []).length;
    for (const f of files) {
      if (count >= 4) { setError('Up to 4 photos per room.'); break; }
      try {
        // eslint-disable-next-line no-await-in-loop
        const url = await compressImage(f);
        const { id, written } = queuePhoto(url, { block, uid });
        written.catch((err) => { console.error(err); setError('A photo could not be uploaded to the server. Check your signal and add it again.'); });
        setPreviews((p) => ({ ...p, [id]: url }));
        edit((d) => { d.photos = [...(d.photos || []), id]; });
        count++;
      } catch (err) { console.error(err); setError("That photo couldn't be read. Try another."); }
    }
  }

  async function save(next) {
    setError(''); setBusy(true);
    try { await onSave(data, next); } catch (e) { console.error(e); setError('Could not save. Check your connection and try again.'); setBusy(false); }
  }

  const sideSection = (sideKey, title) => (
    <section className="insp-section">
      <h4 className="insp-h">{title}</h4>
      {SIDE_ITEMS.map((it) => (
        <ItemRow key={it.id} item={it} value={data[sideKey].items[it.id]} canEdit={canEdit} ticketed={(data.ticketed || {})[issueKey(sideKey, it.id)]}
          onCond={(c) => cond((id, p) => setSide(sideKey, id, p), it.id, c)} onNote={(n) => setSide(sideKey, it.id, { n })} />
      ))}
    </section>
  );

  return (
    <div>
      <button type="button" className="link-btn" onClick={onBack}>← All rooms</button>
      <h3 className="display" style={{ margin: '8px 0 2px', fontSize: 20 }}>Room {label}</h3>
      <p className="dim" style={{ fontSize: 12, margin: '0 0 10px' }}>{position}</p>

      {canEdit && (
        <>
          <div className="insp-item" style={{ paddingTop: 0 }}>
            <div className="insp-item-label">Room layout</div>
            <div className="insp-seg" style={{ gridTemplateColumns: 'repeat(2,1fr)' }}>
              <button type="button" className={!two ? 'on-good' : ''} onClick={() => setBeds(1)}>Single</button>
              <button type="button" className={two ? 'on-good' : ''} onClick={() => setBeds(2)}>Left &amp; right sides</button>
            </div>
          </div>
          <div className="insp-actions"><button type="button" className="badge-btn" onClick={allGood}>Set everything to Good</button></div>
        </>
      )}

      <section className="insp-section">
        <h4 className="insp-h">Key</h4>
        <div className="insp-item">
          <div className="insp-item-label">Does this room use a key?</div>
          <div className="insp-seg" style={{ gridTemplateColumns: 'repeat(2,1fr)' }}>
            <button type="button" disabled={!canEdit} className={data.usesKey !== false ? 'on-good' : ''} onClick={() => setUsesKey(true)}>Yes</button>
            <button type="button" disabled={!canEdit} className={data.usesKey === false ? 'on-notgood' : ''} onClick={() => setUsesKey(false)}>No</button>
          </div>
          {data.usesKey !== false && (
            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 13 }}>Number of keys</span>
              <span className="insp-stepper">
                <button type="button" disabled={!canEdit} onClick={() => edit((d) => { d.keys = Math.max(0, (Number(d.keys) || 0) - 1); })}>−</button>
                <strong className="mono">{Number(data.keys) || 0}</strong>
                <button type="button" disabled={!canEdit} onClick={() => edit((d) => { d.keys = (Number(d.keys) || 0) + 1; })}>+</button>
              </span>
            </div>
          )}
        </div>
        <ItemRow item={ROOM_ITEMS.find((i) => i.id === 'key')} value={data.shared.key} canEdit={canEdit} ticketed={(data.ticketed || {})[issueKey(null, 'key')]}
          onCond={(c) => cond(setShared, 'key', c)} onNote={(n) => setShared('key', { n })} />
      </section>

      {sideSection('a', two ? 'Left side' : 'Furniture')}
      {two && sideSection('b', 'Right side')}

      <section className="insp-section">
        <h4 className="insp-h">Shared in the room</h4>
        {ROOM_ITEMS.filter((it) => it.id !== 'key').map((it) => (
          <ItemRow key={it.id} item={it} value={data.shared[it.id]} canEdit={canEdit} ticketed={(data.ticketed || {})[issueKey(null, it.id)]}
            onCond={(c) => cond(setShared, it.id, c)} onNote={(n) => setShared(it.id, { n })} />
        ))}
      </section>

      <section className="insp-section">
        <h4 className="insp-h">Photos (evidence)</h4>
        <div className="insp-thumbs">
          {(data.photos || []).map((id) => <Thumb key={id} id={id} local={previews[id]} canEdit={canEdit} onRemove={() => edit((d) => { d.photos = (d.photos || []).filter((x) => x !== id); })} />)}
          {canEdit && (data.photos || []).length < 4 && (
            <label className="insp-addphoto">+ Add photo
              <input type="file" accept="image/*" capture="environment" multiple hidden onChange={addPhotos} />
            </label>
          )}
        </div>
        {!(data.photos || []).length && <p className="dim" style={{ fontSize: 11, margin: '6px 0 0' }}>Optional proof of damage. Photos stay in the app (they are not in the Excel report).</p>}
      </section>

      <label className="field-label" style={{ display: 'block', marginTop: 12 }}>Anything else about this room? (optional)</label>
      <textarea className="input" rows={2} style={{ margin: '6px 0 12px' }} disabled={!canEdit} value={data.comment || ''} onChange={(e) => edit((d) => { d.comment = e.target.value; })} />
      {error && <p className="form-error">{error}</p>}
      {canEdit && (
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="submit-btn" disabled={busy} onClick={() => save(false)}>{busy ? 'Saving…' : 'Save'}</button>
          {hasNext && <button type="button" className="submit-btn" style={{ background: '#4FB477' }} disabled={busy} onClick={() => save(true)}>Save &amp; next room</button>}
        </div>
      )}
    </div>
  );
}
