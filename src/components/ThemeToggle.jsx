import { MoonIcon, SunIcon } from './icons';

export default function ThemeToggle({ theme, onToggle }) {
  const Icon = theme === 'dark' ? SunIcon : MoonIcon;
  return (
    <button type="button" className="badge-btn theme-button" onClick={onToggle} aria-label="Toggle light/dark mode" title={'Use ' + (theme === 'dark' ? 'light' : 'dark') + ' mode'}>
      <Icon size={19} />
    </button>
  );
}
