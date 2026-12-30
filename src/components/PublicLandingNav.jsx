import ThemeToggle from './ThemeToggle';
import { WrenchIcon } from './icons';

export default function PublicLandingNav({ theme, onToggleTheme, onLogin, onSignup, onStaffLogin }) {
  return (
    <header className="public-nav">
      <div className="public-nav-inner">
        <div className="public-brand">
          <button type="button" className="public-brand-mark" aria-label="Staff sign in" onClick={onStaffLogin}>
            <WrenchIcon size={20} stroke={2.2} />
          </button>
          <span className="public-brand-copy">
            <strong>BIUST</strong>
            <small>Maintenance &amp; Facilities</small>
          </span>
        </div>
        <nav className="public-nav-actions" aria-label="Account">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          <button type="button" className="public-login-btn" onClick={onLogin}>Log in</button>
          <button type="button" className="public-signup-btn" onClick={onSignup}>Sign up</button>
        </nav>
      </div>
    </header>
  );
}
