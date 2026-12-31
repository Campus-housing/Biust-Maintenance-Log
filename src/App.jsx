import SubmissionForm from './components/SubmissionForm';
import { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { useAuth } from './contexts/AuthContext';
import { useTickets } from './hooks/useTickets';
import { useTheme } from './hooks/useTheme';
import { useMediaQuery } from './hooks/useMediaQuery';
import AuthScreen from './components/AuthScreen';
import IdentityCard from './components/IdentityCard';
import ThemeToggle from './components/ThemeToggle';
import StatsGrid from './components/StatsGrid';
import Filters from './components/Filters';
import BoardList from './components/BoardList';
import MyReportsList from './components/MyReportsList';
import PhotoOverlay from './components/PhotoOverlay';
import StudentHome from './components/StudentHome';
import ChangePasswordScreen from './components/ChangePasswordScreen';
import SemesterSelect from './components/SemesterSelect';
import TopBar from './components/TopBar';
import PageHeader from './components/PageHeader';
import AttentionList from './components/AttentionList';
import PortalHeader, { PortalFooter } from './components/PortalHeader';
import CampusHero from './components/CampusHero';
import { adminSite, portalUrl, readPortal } from './utils/portals';
import { PlusIcon } from './components/icons';
import { currentSemester, scopeToSemester } from './utils/helpers';
import { SEMESTERS } from './utils/constants';

const AdminPanel = import.meta.env.MODE === 'admin' ? lazy(() => import('./components/AdminPanel')) : null;
const SummaryPanel = lazy(() => import('./components/SummaryPanel'));
const SubmissionsPanel = lazy(() => import('./components/SubmissionsPanel'));
const TicketFormModal = lazy(() => import('./components/TicketFormModal'));
const TicketDetailModal = lazy(() => import('./components/TicketDetailModal'));
const InspectionLauncher = lazy(() => import('./components/InspectionLauncher'));

const AccountPanel = lazy(() => import('./components/AccountPanel'));

function Loading() {
  return <div className="center-screen" role="status" aria-label="Loading"><div className="spinner" /></div>;
}

export default function App() {
  const { initializing, currentUser, role, mustChangePassword, publicMode } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [route, setRoute] = useState(readPortal);

  function navigate(next, replace = false) {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', portalUrl(next));
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  useEffect(() => {
    const read = () => setRoute(readPortal());
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);

  // The URL selects an entry screen, never a role. A restored session always uses its own profile.
  useEffect(() => {
    if (currentUser && role && !adminSite && route !== role) navigate(role, true);
  }, [currentUser, role, route]);

  if (initializing) return <Loading />;
  if (!currentUser && (adminSite || route || !publicMode)) {
    const audience = adminSite ? 'admin' : route === 'signup' ? 'student' : route || 'student';
    return <AuthScreen key={route} audience={audience} isSignup={route === 'signup'} navigate={navigate}
      theme={theme} toggleTheme={toggleTheme} />;
  }
  if (currentUser && mustChangePassword) return <ChangePasswordScreen />;

  return <Workspace key={currentUser?.uid || 'guest'} theme={theme} toggleTheme={toggleTheme}
    route={route} navigate={navigate} />;
}

function Workspace({ theme, toggleTheme, route, navigate }) {
  const { currentUser, publicMode, isBoardView: board, isStudent, isAdmin, isMaintainer, name, logout } = useAuth();
  const { tickets, loading, error, offline, retry } = useTickets();
  const isDesktop = useMediaQuery('(min-width: 900px)');
  const [semesterId, setSemesterId] = useState(() => currentSemester().id);
  const [filters, setFilters] = useState({ search: '', status: 'all', category: 'all', urgent: false, assign: 'all' });
  const [panel, setPanel] = useState(null);
  const [photoUrl, setPhotoUrl] = useState(null);
  const manage = adminSite && isAdmin && route === 'manage';
  const close = () => setPanel(null);
  const report = () => setPanel('report');
  const openTicket = (id) => setPanel({ id });
  const detail = panel?.id && tickets.find((t) => t.id === panel.id);
  const visible = useMemo(() => board ? scopeToSemester(tickets, semesterId) : tickets, [board, tickets, semesterId]);
  const semesterLabel = SEMESTERS.find((s) => s.id === semesterId)?.label || 'All semesters';
  const nav = {
    tickets, board, theme, onToggleTheme: toggleTheme, manage,
    onOpenManage: () => navigate('manage'), onDashboard: () => {
      if (manage) navigate('');
      else window.scrollTo({ top: 0 });
    },
    onOpenSummary: () => setPanel('summary'), onOpenInbox: () => setPanel('inbox'),
    onOpenAccount: () => setPanel('account'),
    onLogout: async () => { await logout(); navigate('', true); },
  };
  const update = (changes) => setFilters((prev) => ({ ...prev, ...changes }));
  const picker = <SemesterSelect value={semesterId} onChange={setSemesterId} />;

  return (
    <>
      {publicMode ? (
        <PortalHeader theme={theme} onToggleTheme={toggleTheme} navigate={navigate} onReport={report} />
      ) : isDesktop ? <TopBar {...nav} /> : (
        <header className="site-width mobile-header">
          <div className="header-row"><strong className="display">BIUST Maintenance</strong>
            <ThemeToggle theme={theme} onToggle={toggleTheme} /></div>
          <IdentityCard {...nav} />
        </header>
      )}

      {publicMode && <CampusHero onReport={report} />}
      {manage ? (
        <Suspense fallback={<Loading />}><AdminPanel onClose={nav.onDashboard} /></Suspense>
      ) : (
        <main className={'site-width wrap' + (publicMode ? ' public-wrap' : '')} id="status-board" tabIndex={-1}>
          {publicMode ? (
            <div className="public-board-heading">
              <h2 className="display">Status board</h2>
              <span role="status" className={'public-live' + (loading || error || offline ? ' waiting' : '')}>
                {error ? 'Unavailable' : loading ? 'Connecting' : offline ? 'Offline' : 'Live'}
              </span>
              {picker}
            </div>
          ) : <PageHeader board={board} picker={picker} />}

          {error ? <div className="error-banner" role="alert">{error}<button className="badge-btn" onClick={retry}>Retry</button></div> : (
            <>
              {offline && <p className="offline" role="status">Showing saved data. Updates will resume when you reconnect.</p>}
              {board && !publicMode && <AttentionList tickets={visible} onOpen={openTicket} />}
              {board ? (
                <>
                  <StatsGrid tickets={visible} loading={loading} activeStatus={filters.status} onSelect={(status) => update(status === 'done' ? { status, urgent: false } : { status })} />
                  <Filters tickets={visible} filters={filters} update={update} showMine={isAdmin || isMaintainer} staff={!publicMode} />
                  <BoardList tickets={visible} loading={loading} search={filters.search} filterStatus={filters.status}
                    filterCategory={filters.category} filterUrgent={filters.urgent} filterAssign={filters.assign}
                    meUid={currentUser?.uid} onOpen={openTicket} onOpenPhoto={setPhotoUrl} />
                </>
              ) : isStudent ? <StudentHome onReport={report} /> :
                <MyReportsList tickets={tickets} loading={loading} onOpen={openTicket} onOpenPhoto={setPhotoUrl} />}
            </>
          )}
          {board && !loading && !error && visible.length > 0 && (
            <p className="board-footer">{visible.length} total {visible.length === 1 ? 'issue' : 'issues'} · {semesterLabel}</p>
          )}
        </main>
      )}
      {publicMode && <PortalFooter onReport={report} />}
      {currentUser && !manage && !isStudent && (
        <button type="button" className="fab" aria-label="Report an issue" onClick={report}><PlusIcon size={24} /></button>
      )}
      <Suspense fallback={<div className="modal-overlay" role="status" aria-label="Opening"><div className="spinner" /></div>}>
        {panel === 'report' && (publicMode || isStudent
          ? <SubmissionForm student={isStudent ? { uid: currentUser.uid, email: currentUser.email, name } : undefined} onClose={close} />
          : <TicketFormModal onClose={close} />)}
        {panel === 'account' && <AccountPanel onClose={close} />}
        {detail && <TicketDetailModal ticket={detail} onClose={close} onOpenPhoto={setPhotoUrl} />}
        {panel === 'summary' && <SummaryPanel tickets={visible} semesterLabel={semesterLabel} onClose={close} />}
        {panel === 'inbox' && <SubmissionsPanel onClose={close} />}
        <PhotoOverlay url={photoUrl} onClose={() => setPhotoUrl(null)} />
      </Suspense>
      {currentUser && !isStudent && !isMaintainer && !manage && <Suspense fallback={null}><InspectionLauncher /></Suspense>}
    </>
  );
}
