import { useEffect, useState } from 'react';
import './inspection.css';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { runDuePlans } from '../utils/plansRunner';
import InspectionOverviewPanel from './InspectionOverviewPanel';
import InspectionPanel from './InspectionPanel';
import PlannedMaintenancePanel from './PlannedMaintenancePanel';
import RoomHistoryPanel from './RoomHistoryPanel';
import WeeklySummaryPanel from './WeeklySummaryPanel';

// The floating button for the extra tools. RAs get "Inspection" straight away; admins and supervisors get a small menu
// (inspection, weekly summary, planned maintenance). Admins also trigger any planned maintenance that has come due.
export default function InspectionLauncher() {
  const { currentUser, isAdmin, isSupervisor, isReporter, assignedBlocks } = useAuth();
  const showToast = useToast();
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    if (!currentUser || !isAdmin) return;
    runDuePlans(currentUser).then((n) => { if (n) showToast('Planned maintenance: ' + n + (n === 1 ? ' ticket raised' : ' tickets raised')); }).catch((e) => console.warn('planned maintenance check skipped', e));
  }, [currentUser, isAdmin, showToast]);

  const tools = [];
  const inspector = currentUser && (isAdmin || isSupervisor || (isReporter && assignedBlocks.length > 0));
  if (inspector) tools.push({ id: 'inspection', label: 'Room inspection', short: 'Inspection' });
  if (currentUser && (isAdmin || isSupervisor)) tools.push({ id: 'overview', label: 'Inspection overview' });
  if (inspector) tools.push({ id: 'history', label: 'Room history' });
  if (currentUser && (isAdmin || isSupervisor)) tools.push({ id: 'weekly', label: 'Weekly summary' }, { id: 'plans', label: 'Planned maintenance' });
  if (tools.length === 0) return null;
  const close = () => setOpen(null);
  const pick = (id) => { setMenu(false); setOpen(id); };

  return (
    <>
      {!open && (
        <>
          {menu && <div className="insp-backdrop" onClick={() => setMenu(false)} />}
          {menu && (
            <div className="insp-menu" role="menu">
              {tools.map((t) => <button key={t.id} type="button" role="menuitem" onClick={() => pick(t.id)}>{t.label}</button>)}
            </div>
          )}
          <button type="button" className="insp-launch" onClick={() => (tools.length === 1 ? pick(tools[0].id) : setMenu((m) => !m))}>{tools.length === 1 ? tools[0].short : 'Tools'}</button>
        </>
      )}
      {open === 'inspection' && <InspectionPanel onClose={close} />}
      {open === 'overview' && <InspectionOverviewPanel onClose={close} />}
      {open === 'history' && <RoomHistoryPanel onClose={close} />}
      {open === 'weekly' && <WeeklySummaryPanel onClose={close} />}
      {open === 'plans' && <PlannedMaintenancePanel onClose={close} />}
    </>
  );
}
