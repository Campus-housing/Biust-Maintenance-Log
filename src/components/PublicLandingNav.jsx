import { useRef } from 'react';
import ThemeToggle from './ThemeToggle';
import { WrenchIcon } from './icons';

const STAFF_GESTURE_CLICKS = 5;
const STAFF_GESTURE_WINDOW = 1800;

export default function PublicLandingNav({ theme, onToggleTheme, onLogin, onSignup, onStaffLogin }) {
  const brandClicks = useRef(0);
  const resetTimer = useRef(null);

  function handleBrandClick() {
    brandClicks.current += 1;
    window.clearTimeout(resetTimer.current);
    if (brandClicks.current >= STAFF_GESTURE_CLICKS) {
      brandClicks.current = 0;
      onStaffLogin();
      return;
    }
    resetTimer.current = window.setTimeout(() => { brandClicks.current = 0; }, STAFF_GESTURE_WINDOW);
  }

  return (
    <header className="public-nav">
      <div className="public-nav-inner">
        <button type="button" className="public-brand" aria-label="BIUST Maintenance and Facilities Log" onClick={handleBrandClick}>
          <span className="public-brand-mark"><WrenchIcon size={20} stroke={2.2} /></span>
          <span className="public-brand-copy">
            <strong>BIUST</strong>
            <small>Maintenance &amp; Facilities</small>
          </span>
        </button>
        <nav className="public-nav-actions" aria-label="Account">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          <button type="button" className="public-login-btn" onClick={onLogin}>Log in</button>
          <button type="button" className="public-signup-btn" onClick={onSignup}>Sign up</button>
        </nav>
      </div>
    </header>
  );
}
