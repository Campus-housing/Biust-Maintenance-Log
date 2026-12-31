import { CalendarIcon } from './icons';
import { SEMESTERS } from '../utils/constants';
import { currentSemester } from '../utils/helpers';

export default function SemesterSelect({ value, onChange }) {
  const current = currentSemester();
  return (
    <div className="semester-picker"><CalendarIcon size={17} /><select
      className="input"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Semester"
    >
      {SEMESTERS.map((s) => (
        <option key={s.id} value={s.id}>{s.label}{s.id === current.id ? ' (current)' : ''}</option>
      ))}
      <option value="all">All semesters</option>
    </select></div>
  );
}
