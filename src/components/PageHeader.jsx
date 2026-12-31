import { useAuth } from '../contexts/AuthContext';
import { portals } from '../utils/portals';

const titles = {
  student: 'My reports', reporter: 'Residence reports', maintainer: 'Work queue',
  supervisor: 'Campus overview', admin: 'Maintenance dashboard',
};

export default function PageHeader({ board, picker }) {
  const { role, name } = useAuth();
  return (
    <div className="page-header">
      <div>
        <h1 className="display page-title">{titles[role]}</h1>
        <p className="page-sub">{role === 'student' && name ? 'Hi, ' + name.split(' ')[0] + '. ' : ''}{role === 'admin' ? 'Review campus tickets and assign repairs to the maintenance team.' : portals[role]?.task}</p>
      </div>
      {board && picker}
    </div>
  );
}
