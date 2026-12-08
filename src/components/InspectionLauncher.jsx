import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import InspectionPanel from './InspectionPanel';

// A small "Inspection" button for RAs (their own blocks), admins and supervisors (read-only for supervisors).
export default function InspectionLauncher() {
  const { currentUser, isAdmin, isSupervisor, isReporter, assignedBlocks } = useAuth();
  const [open, setOpen] = useState(false);
  const allowed = !!currentUser && (isAdmin || isSupervisor || (isReporter && assignedBlocks.length > 0));
  if (!allowed) return null;
  return (
    <>
      {!open && <button type="button" className="insp-launch" onClick={() => setOpen(true)}>Inspection</button>}
      {open && <InspectionPanel onClose={() => setOpen(false)} />}
    </>
  );
}
