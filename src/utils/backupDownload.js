import { getDocs, limit, orderBy, query } from 'firebase/firestore';
import { auditCol, submissionsCol, ticketsCol, usersCol } from '../firebase';
import { buildBackup } from './backup.js';

// Reads everything an admin may read and downloads it as one Excel file (see backup.js for what's inside).
export async function downloadFullBackup({ generatedBy }) {
  const [t, s, u, a] = await Promise.all([
    getDocs(ticketsCol), getDocs(submissionsCol), getDocs(usersCol),
    getDocs(query(auditCol, orderBy('at', 'desc'), limit(2000))),
  ]);
  const pick = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  let logo = null;
  try {
    const res = await fetch(import.meta.env.BASE_URL + 'icon-192.png');
    if (res.ok) logo = new Uint8Array(await res.arrayBuffer());
  } catch { /* the logo is optional */ }
  const bytes = await buildBackup({ tickets: pick(t), submissions: pick(s), users: pick(u), audit: pick(a), generatedBy, logo });
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'BIUST-MF-Log-backup-' + new Date().toISOString().slice(0, 10) + '.xlsx';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return { tickets: t.size, submissions: s.size, accounts: u.size };
}
