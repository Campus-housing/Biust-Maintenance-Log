import { CATEGORIES } from '../utils/constants';
import { isArchived } from '../utils/helpers';
import { SearchIcon, FlagIcon, CloseIcon } from './icons';

export default function Filters({ tickets, filters, update, showMine, staff }) {
  const { search, status, category, urgent, assign } = filters;
  const archived = status === 'archived';
  const archivedCount = tickets.filter(isArchived).length;
  const urgentCount = tickets.filter((t) => t.urgent && t.status !== 'done' && !isArchived(t)).length;
  const filtered = search || status !== 'all' || category !== 'all' || urgent || assign !== 'all';
  return (
    <div className="filters" role="search" aria-label="Find reports">
      <div className="search-wrap">
        <span className="search-icon"><SearchIcon size={18} /></span>
        <input id="searchInput" type="search" className="input" aria-label="Search reports"
          placeholder="Search by room, location or ticket code" value={search}
          onChange={(e) => update({ search: e.target.value })} />
      </div>
      <select aria-label="Category" className="input" value={category} onChange={(e) => update({ category: e.target.value })}>
        <option value="all">All categories</option>
        {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
      {staff && (
        <select aria-label="Assignment" className="input" value={assign} onChange={(e) => update({ assign: e.target.value })}>
          <option value="all">All assignments</option>
          {showMine && <option value="mine">Mine</option>}
          <option value="unassigned">Unassigned</option>
        </select>
      )}
      <button type="button" className="urgent-filter" aria-pressed={urgent}
        onClick={() => update({ urgent: !urgent, status: archived || status === 'done' ? 'all' : status })}>
        <FlagIcon />Urgent ({urgentCount})
      </button>
      <button type="button" aria-pressed={archived} onClick={() => update({ status: archived ? 'all' : 'archived', urgent: false })}>
        Archived ({archivedCount})
      </button>
      {filtered && <button type="button" className="clear-filters" onClick={() => update({ search: '', status: 'all', category: 'all', urgent: false, assign: 'all' })}>
        <CloseIcon />Clear<span className="sr-only"> filters</span>
      </button>}
    </div>
  );
}
