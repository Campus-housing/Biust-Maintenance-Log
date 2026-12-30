import { useState } from 'react';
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
import TicketFormModal from './components/TicketFormModal';
import TicketDetailModal from './components/TicketDetailModal';
import AdminPanel from './components/AdminPanel';
import SummaryPanel from './components/SummaryPanel';
import SubmissionsPanel from './components/SubmissionsPanel';
import PhotoOverlay from './components/PhotoOverlay';
import InspectionLauncher from './components/InspectionLauncher';
import StudentHome from './components/StudentHome';
import SubmissionForm from './components/SubmissionForm';
import AccountPanel from './components/AccountPanel';
import ChangePasswordScreen from './components/ChangePasswordScreen';
import SemesterSelect from './components/SemesterSelect';
import TopBar from './components/TopBar';
import PageHeader from './components/PageHeader';
import AttentionList from './components/AttentionList';
import PublicLandingNav from './components/PublicLandingNav';
import { campusPhoto } from './utils/campusPhotos';
import { currentSemester, scopeToSemester } from './utils/helpers';
import { SEMESTERS } from './utils/constants';

export default function App() {
  const { initializing, currentUser, publicMode, isBoardView, isStudent, isAdmin, isMaintainer, mustChangePassword, name: accountName } = useAuth();
  const { tickets, loading, error } = useTickets();
  const { theme, toggleTheme } = useTheme();
  const isDesktop = useMediaQuery('(min-width: 900px)');

  const [semesterId, setSemesterId] = useState(() => currentSemester().id);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterUrgent, setFilterUrgent] = useState(false);
  const [filterAssign, setFilterAssign] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [detailTicketId, setDetailTicketId] = useState(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [inboxOpen, setInboxOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [photoUrl, setPhotoUrl] = useState(null);
  const [authRequest, setAuthRequest] = useState(null);
  const publicLanding = !currentUser && publicMode && !authRequest;

  if (initializing) {
    return <div className="center-screen"><div className="spinner"></div></div>;
  }
  if (!currentUser && (authRequest || !publicMode)) {
    return (
      <AuthScreen
        initialAudience={authRequest?.audience}
        initialMode={authRequest?.mode}
        onBackToBoard={() => setAuthRequest(null)}
        onAuthenticated={() => setAuthRequest(null)}
      />
    );
  }
  if (currentUser && mustChangePassword) {
    return <ChangePasswordScreen />;
  }

  const board = isBoardView;
  const detailTicket = tickets.find((t) => t.id === detailTicketId) || null;
  // Board views are scoped to the chosen semester (open tickets from earlier ones carry over).
  const visibleTickets = board ? scopeToSemester(tickets, semesterId) : tickets;
  const semesterLabel = semesterId === 'all' ? 'All semesters' : (SEMESTERS.find((s) => s.id === semesterId) || {}).label;

  return (
    <div>
      {publicLanding && (
        <PublicLandingNav
          theme={theme}
          onToggleTheme={toggleTheme}
          onLogin={() => setAuthRequest({ audience: 'student', mode: 'login' })}
          onSignup={() => setAuthRequest({ audience: 'student', mode: 'signup' })}
          onStaffLogin={() => setAuthRequest({ audience: 'staff', mode: 'login' })}
        />
      )}
      {isDesktop && !publicLanding && (
        <TopBar
          tickets={tickets} board={board} theme={theme} onToggleTheme={toggleTheme}
          onOpenManage={() => setAdminOpen(true)} onOpenSummary={() => setSummaryOpen(true)} onOpenInbox={() => setInboxOpen(true)} onOpenAccount={() => setAccountOpen(true)}
        />
      )}
      <div className={'wrap' + (publicLanding ? ' public-wrap' : '')}>
        {publicLanding ? (
          <>
            <section className="public-hero" aria-labelledby="public-hero-title">
              <div className="public-hero-copy">
                <p className="public-eyebrow">BIUST · HOUSING &amp; FACILITIES</p>
                <h1 className="display" id="public-hero-title">Campus maintenance, in the open.</h1>
                <p className="public-hero-sub">Report an issue without an account. Follow public updates as work moves from review to repair.</p>
                <div className="public-hero-actions">
                  <button type="button" className="public-report-btn" onClick={() => setFormOpen(true)}>Report an issue</button>
                  <a className="public-board-link" href="#status-board">View the status board <span aria-hidden="true">↓</span></a>
                </div>
                <div className="public-flow-steps" role="group" aria-label="How maintenance reports are tracked">
                  <div className="public-flow-step"><span>01</span><strong>Send the issue</strong><small>No account needed</small></div>
                  <div className="public-flow-step"><span>02</span><strong>Team reviews it</strong><small>Reports go to the right people</small></div>
                  <div className="public-flow-step"><span>03</span><strong>Check for updates</strong><small>Progress appears on this board</small></div>
                </div>
              </div>
              <div
                className="public-hero-photo"
                role="img"
                aria-label="BIUST amphitheater at dusk"
                style={{ '--hero-image': `url("${campusPhoto('01-amphitheatre.webp')}")` }}
              >
                <span className={'public-live' + (loading || error ? ' public-live-wait' : '')}>
                  <span aria-hidden="true"></span>{error ? 'Board reconnecting' : loading ? 'Connecting to live board' : 'Live status board'}
                </span>
              </div>
            </section>
            <div className="public-board-heading" id="status-board">
              <div>
                <p className="public-eyebrow">PUBLIC STATUS BOARD</p>
                <h2 className="display">Current maintenance log</h2>
                <p>See progress across BIUST residences and campus facilities. Reporter contact details stay private.</p>
              </div>
              <div className="public-semester">
                <span>Showing</span>
                <SemesterSelect value={semesterId} onChange={setSemesterId} />
              </div>
            </div>
          </>
        ) : isDesktop ? (
          <PageHeader board={board} semesterId={semesterId} semesterLabel={semesterLabel} onSemesterChange={setSemesterId} />
        ) : (
          <>
            <div className="header-row">
              <h1 className="display">BIUST M&amp;F Log</h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <ThemeToggle theme={theme} onToggle={toggleTheme} />
                {!isStudent && <span className="mono dim">{visibleTickets.length}{board ? ' total' : visibleTickets.length === 1 ? ' report' : ' reports'}</span>}
              </div>
            </div>
            <IdentityCard tickets={tickets} onOpenManage={() => setAdminOpen(true)} onOpenSummary={() => setSummaryOpen(true)} onOpenInbox={() => setInboxOpen(true)} onOpenAccount={() => setAccountOpen(true)} />
            <p className="subtitle">{board ? 'Report and track campus maintenance issues' : "Track the issues you've reported"}</p>

            {board && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span className="dim" style={{ fontSize: 11 }}>Showing</span>
                <SemesterSelect value={semesterId} onChange={setSemesterId} />
              </div>
            )}
          </>
        )}
        {board && !publicMode && <AttentionList tickets={visibleTickets} onOpen={setDetailTicketId} />}
        {board && <StatsGrid tickets={visibleTickets} activeStatus={filterStatus} onSelect={setFilterStatus} />}
        {board && (
          <Filters
            tickets={visibleTickets}
            search={search} setSearch={setSearch}
            filterStatus={filterStatus} setFilterStatus={setFilterStatus}
            filterCategory={filterCategory} setFilterCategory={setFilterCategory}
            filterUrgent={filterUrgent} setFilterUrgent={setFilterUrgent}
            filterAssign={filterAssign} setFilterAssign={setFilterAssign} showMine={isAdmin || isMaintainer}
          />
        )}

        {error && <div className="error-banner">{error}</div>}

        {board ? (
          <BoardList
            tickets={visibleTickets} loading={loading}
            search={search} filterStatus={filterStatus} filterCategory={filterCategory} filterUrgent={filterUrgent} filterAssign={filterAssign} meUid={currentUser ? currentUser.uid : ''}
            onOpen={setDetailTicketId} onOpenPhoto={setPhotoUrl}
          />
        ) : isStudent ? (
          <StudentHome onReport={() => setFormOpen(true)} />
        ) : (
          <MyReportsList tickets={tickets} loading={loading} onOpen={setDetailTicketId} onOpenPhoto={setPhotoUrl} />
        )}

        {board && !loading && visibleTickets.length > 0 && (
          <p className="board-footer">{visibleTickets.length} total {visibleTickets.length === 1 ? 'issue' : 'issues'} · {semesterLabel}</p>
        )}
        {publicLanding && <footer className="public-footer">BIUST Maintenance &amp; Facilities Log <span>Public updates · Private reporter details</span></footer>}
      </div>

      {currentUser && (
        <button type="button" className="fab" aria-label="Report an issue" onClick={() => setFormOpen(true)}>+</button>
      )}

      {formOpen && (publicLanding
        ? <SubmissionForm onClose={() => setFormOpen(false)} />
        : isStudent
          ? <SubmissionForm student={{ uid: currentUser.uid, email: currentUser.email, name: accountName }} onClose={() => setFormOpen(false)} />
          : <TicketFormModal onClose={() => setFormOpen(false)} />)}
      {accountOpen && <AccountPanel onClose={() => setAccountOpen(false)} />}
      {detailTicket && (
        <TicketDetailModal ticket={detailTicket} onClose={() => setDetailTicketId(null)} onOpenPhoto={setPhotoUrl} />
      )}
      {adminOpen && <AdminPanel onClose={() => setAdminOpen(false)} />}
      {summaryOpen && <SummaryPanel tickets={visibleTickets} semesterLabel={semesterLabel} onClose={() => setSummaryOpen(false)} />}
      {inboxOpen && <SubmissionsPanel onClose={() => setInboxOpen(false)} />}
      <PhotoOverlay url={photoUrl} onClose={() => setPhotoUrl(null)} />
      <InspectionLauncher />
    </div>
  );
}
