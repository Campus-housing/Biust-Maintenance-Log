import ThemeToggle from './ThemeToggle';
import { WrenchIcon } from './icons';
import { campusPhoto } from '../utils/campusPhotos';
import { portals, portalUrl } from '../utils/portals';
import { HowItWorks } from './CampusHero';

export function Brand() {
  return (
    <a className="public-brand" href={portalUrl('')} aria-label="BIUST Maintenance and Facilities home">
      <img className="public-brand-logo" src={campusPhoto('03-biust-logo.webp')} alt="BIUST" width="108" height="54" />
      <span>Maintenance<br />&amp; Facilities</span>
    </a>
  );
}

export default function PortalHeader({ theme, onToggleTheme, navigate, onReport }) {
  return (
    <header className="public-nav">
      <div className="site-width public-nav-inner">
        <Brand />
        <nav className="public-nav-actions" aria-label="Main">
          <a className="nav-board" href="#status-board">Status board</a>
          <HowItWorks onReport={onReport} />
          <button type="button" className="public-brand-mark" aria-label="Staff sign in" title="Staff sign in" onClick={() => navigate('staff')}>
            <WrenchIcon size={17} /><span>Staff portal</span>
          </button>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          <button type="button" className="public-login-btn" onClick={() => navigate('student')}>Log in</button>
          <button type="button" className="public-signup-btn" onClick={() => navigate('signup')}>Sign up</button>
        </nav>
      </div>
    </header>
  );
}

export function PortalFooter({ onReport }) {
  return (
    <footer className="public-footer">
      <div className="site-width">
        <strong>BIUST Maintenance &amp; Facilities</strong>
        <nav aria-label="Portals">
          <HowItWorks onReport={onReport} />
          {['student', 'reporter', 'maintainer', 'supervisor'].map((role) =>
            <a key={role} href={portalUrl(role)}>{portals[role].title}</a>)}
        </nav>
      </div>
    </footer>
  );
}
