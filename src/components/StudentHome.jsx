import { useEffect, useState } from 'react';
import { doc, onSnapshot, query, where } from 'firebase/firestore';
import { db, submissionsCol } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { formatDate, blockLabel, roomLabel, statusMeta } from '../utils/helpers';
import { CategoryIcon, PlusIcon } from './icons';

// What a signed-in student sees: a big "Report an issue" button and the progress of everything they've reported.
export default function StudentHome({ onReport }) {
  const { currentUser, emailVerified, resendVerification, refreshVerification } = useAuth();
  const [subs, setSubs] = useState(null); // null = loading
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!currentUser) return undefined;
    setError(false);
    const q = query(submissionsCol, where('submittedByUid', '==', currentUser.uid));
    return onSnapshot(
      q,
      (snap) => setSubs(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => new Date(b.submittedAt) - new Date(a.submittedAt))),
      (err) => { console.error(err); setError(true); }
    );
  }, [currentUser, attempt]);

  async function handleResend() {
    try { await resendVerification(); setNote('Verification email sent — check your inbox (and spam).'); }
    catch (e) { console.error(e); setNote('Could not send the email just now. Try again in a minute.'); }
  }
  async function handleRefresh() {
    try { setNote((await refreshVerification()) ? 'Thanks — your email is verified.' : 'Not verified yet. Open the link in the email, then tap this again.'); }
    catch (e) { console.error(e); setNote('Could not check just now. Try again.'); }
  }

  return (
    <div className="student-home">
      {!emailVerified && (
        <div className="empty-card" style={{ textAlign: 'left', marginBottom: 14, padding: 16 }}>
          <strong style={{ fontSize: 13 }}>Verify your email</strong>
          <p style={{ fontSize: 12, margin: '6px 0 10px', color: 'var(--muted)' }}>
            We sent a link to {currentUser.email}. Verifying lets us contact you about your reports.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="badge-btn" onClick={handleResend}>Resend email</button>
            <button type="button" className="badge-btn" onClick={handleRefresh}>I've verified it</button>
          </div>
          {note && <p className="dim" style={{ fontSize: 11, margin: '8px 0 0' }}>{note}</p>}
        </div>
      )}

      <button type="button" className="submit-btn" onClick={onReport}><PlusIcon size={19} />Report an issue</button>
      {error ? (
        <p role="alert">Could not load your reports. <button className="badge-btn" onClick={() => setAttempt((n) => n + 1)}>Retry</button></p>
      ) : subs === null ? (
        <div role="status" aria-label="Loading reports" className="loading-wrap"><div className="spinner" /></div>
      ) : subs.length === 0 ? (
        <div className="empty-card">You haven’t reported anything yet. Your first report will appear here.</div>
      ) : subs.map((submission) => <StudentReport key={submission.id} report={submission} />)}
    </div>
  );
}

// Subscribe only to the public copy of a student's accepted ticket.
function StudentReport({ report }) {
  const id = report.status === 'accepted' && report.linkedTicketId;
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!id) return;
    return onSnapshot(doc(db, 'publicBoard', id), (snap) => {
      setTicket(snap.exists() ? snap.data() : null);
    }, () => setError(true));
  }, [id]);

  const accepted = report.status === 'accepted';
  const declined = report.status === 'declined';
  const status = ticket?.status;
  const label = status ? statusMeta(status).label : accepted ? 'Accepted' : declined ? 'Not actioned' : 'Waiting for review';
  return (
    <details className="student-report">
      <summary>
        <CategoryIcon id={report.category} size={22} />
        <span><strong>{blockLabel(report.block)} · {roomLabel(report.room)}</strong>
          <span>{report.description}</span><small>{formatDate(report.submittedAt)} {ticket?.code}</small>
        </span>
        <strong className={'report-stage tone-' + (status || (declined ? 'no_access' : accepted ? 'in_progress' : 'pending'))}>{label}</strong>
      </summary>
      <ol className="timeline">
        <li>Submitted <small>{formatDate(report.submittedAt)}</small></li>
        <li>{accepted ? 'Accepted for maintenance' : declined ? 'Reviewed and declined' : 'Waiting for review'} {report.reviewedAt && <small>{formatDate(report.reviewedAt)}</small>}</li>
        {accepted && <li>{error ? 'Repair updates unavailable. Reload to try again.' : status ? label : 'Waiting for a repair update'} {ticket?.resolvedAt && <small>{formatDate(ticket.resolvedAt)}</small>}</li>}
      </ol>
    </details>
  );
}
