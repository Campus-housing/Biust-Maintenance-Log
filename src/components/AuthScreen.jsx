import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { campusPhoto } from '../utils/campusPhotos';
import { portals, portalUrl } from '../utils/portals';
import { Brand } from './PortalHeader';
import { friendlyAuthError, validatePassword } from '../utils/helpers';
import ThemeToggle from './ThemeToggle';
import SubmissionForm from './SubmissionForm';

export default function AuthScreen({ audience, isSignup, navigate, theme, toggleTheme }) {
  const { signIn, signUp, forgotPassword, enterPublicMode, authError, setAuthError } = useAuth();
  const portal = portals[audience];
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  function clearMessages() { setError(''); setInfo(''); setAuthError(''); }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    if (!email.trim() || !password || (isSignup && !name.trim())) {
      setError('Please fill in all fields.');
      return;
    }
    if (isSignup) {
      const pwProblem = validatePassword(password);
      if (pwProblem) { setError(pwProblem); return; }
      if (password !== confirm) { setError('The two passwords don\u2019t match.'); return; }
    }
    clearMessages(); setBusy(true);
    try {
      if (isSignup) await signUp(email.trim(), password, name.trim());
      else await signIn(email.trim(), password, audience);

    } catch (e) {
      console.error(e);
      setError(friendlyAuthError(e));
      setBusy(false);
    }
  }

  async function handleForgot() {
    if (!email.trim()) { setError('Enter your email above first, then tap Forgot password.'); return; }
    try {
      await forgotPassword(email.trim());
      clearMessages();
      setInfo('If that email has an account, a password reset link is on its way — check your inbox (and spam).');
    } catch (e) {
      console.error(e);
      setError(friendlyAuthError(e));
    }
  }

  const shownError = error || authError;
  return (
    <main className="auth-page">
      <div className="auth-photo" aria-hidden="true" style={{ backgroundImage: 'url("' + campusPhoto(portal.photo) + '")' }} />
      <div className="auth-side">
        <div className="auth-nav">
          <Brand /><ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
        <form className="auth-card" onSubmit={handleSubmit}>
          {audience !== 'admin' && <button className="back-link"  type="button" onClick={() => { enterPublicMode(); clearMessages(); navigate(''); }}>← Back to status board</button>}
          <h1 className="display">{isSignup ? 'Create a student account' : portal.title + ' sign in'}</h1>
          <p>{portal.task}</p>
          {audience === 'staff' && (
            <nav className="staff-links" aria-label="Role sign in">
              {['reporter', 'maintainer', 'supervisor'].map((role) => (
                <a key={role} href={portalUrl(role)} onClick={(e) => { e.preventDefault(); navigate(role); }}>{portals[role].title}</a>
              ))}
            </nav>
          )}
          {isSignup && <label>Full name<input className="input" autoComplete="name" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} /></label>}
          <label>Email<input className="input" type="email" autoComplete="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label>Password<input className="input" type="password" placeholder="Password" autoComplete={isSignup ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          {isSignup && <>
            <p className="password-help">Use at least 8 characters, including a letter and a number.</p>
            <label>Confirm password<input className="input" type="password" autoComplete="new-password" placeholder="Confirm password" value={confirm} onChange={(e) => setConfirm(e.target.value)} /></label>
          </>}
          {shownError && <p role="alert" className="form-error">{shownError}</p>}
          {info && <p role="status">{info}</p>}
          <button type="submit" className="submit-btn" disabled={busy}>
            {busy ? 'Please wait…' : isSignup ? 'Create student account' : 'Log in'}
          </button>
          {!isSignup && <button type="button" className="link-btn" disabled={busy} onClick={handleForgot}>Forgot password?</button>}
          {audience === 'student' && (
            <div className="auth-bottom">
              {isSignup ? 'Already registered? ' : 'New here? '}
              <button type="button" className="link-btn" onClick={() => { clearMessages(); navigate(isSignup ? 'student' : 'signup'); }}>
                {isSignup ? 'Log in' : 'Create a student account'}
              </button>
            </div>
          )}
          {audience !== 'admin' && <button type="button" className="link-btn" onClick={() => setReportOpen(true)}>Report an issue without logging in</button>}
        </form>
      </div>
      {reportOpen && <SubmissionForm onClose={() => setReportOpen(false)} />}
    </main>
  );
}
