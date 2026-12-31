export const adminSite = import.meta.env.MODE === 'admin';
export const publicOrigin = import.meta.env.VITE_PUBLIC_ORIGIN || 'https://biust-maintenance.pages.dev';

export const portals = {
  student: { path: 'student', title: 'Student', photo: '07-residence-courtyard.webp', task: 'Report a fault and follow your repairs.' },
  reporter: { path: 'resident-assistant', title: 'Resident assistant', photo: '07-residence-courtyard.webp', task: 'Review student reports and log repairs for your blocks.' },
  maintainer: { path: 'maintainer', title: 'Maintainer', photo: '06-student-centre-exterior.webp', task: 'Pick up a ticket and update the repair status.' },
  supervisor: { path: 'supervisor', title: 'Supervisor', photo: '01-amphitheatre.webp', task: 'Review open work, response times and recurring faults.' },
  admin: { path: '', title: 'Administrator', photo: '02-admin-building.webp', task: 'Manage accounts, residence coverage and backups.' },
  staff: { path: 'staff', title: 'Staff', photo: '01-amphitheatre.webp', task: 'Sign in with the account your administrator created.' },
};

const base = import.meta.env.BASE_URL;
// GitHub Pages has no SPA fallback. Keep shareable entries there via a query.
export function portalUrl(key) {
  if (adminSite) return key === 'manage' ? '/manage' : '/';
  const path = portals[key]?.path ?? key;
  return base + (base !== '/' && path ? '?portal=' : '') + path;
}

export function readPortal() {
  if (adminSite) return location.pathname.replace(/\/$/, '') === '/manage' ? 'manage' : '';
  const path = (base === '/' ? location.pathname.slice(1) : new URLSearchParams(location.search).get('portal'))?.replace(/\/$/, '');
  if (!path || path === 'signup') return path || '';
  return Object.keys(portals).find((key) => portals[key].path === path) || '';
}
