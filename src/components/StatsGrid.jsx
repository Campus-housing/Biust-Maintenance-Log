import { STATUSES } from '../utils/constants';
import { isArchived } from '../utils/helpers';
import { ClockIcon, WrenchIcon, LockIcon, DoneIcon } from './icons';

const icons = { pending: ClockIcon, in_progress: WrenchIcon, no_access: LockIcon, done: DoneIcon };

export default function StatsGrid({ tickets, loading, activeStatus, onSelect }) {
  const counts = { pending: 0, in_progress: 0, no_access: 0, done: 0 };
  tickets.forEach((t) => { if (!isArchived(t)) counts[t.status] += 1; });

  return (
    <div className="stats-grid" role="group" aria-label="Filter by status" aria-busy={loading}>
      {STATUSES.map((s) => {
        const Icon = icons[s.id];
        const active = activeStatus === s.id;
        return (
          <button
            key={s.id} type="button" className={'stat-card stat-card-btn tone-' + s.id}
            onClick={() => onSelect(active ? 'all' : s.id)} aria-pressed={active}
          >
            <span className="stat-icon"><Icon size={21} /></span>
            <span className="stat-label">{s.label}</span>
            <span className="stat-num display" key={loading ? 'loading' : counts[s.id]}>{loading ? '…' : counts[s.id]}</span>
          </button>
        );
      })}
    </div>
  );
}
