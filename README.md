# BIUST Maintenance & Facilities Log

A shared, real-time tool for reporting and tracking maintenance issues across BIUST accommodation blocks and campus facilities — built to replace the old WhatsApp "MAINTENANCE&FACILITIES" group, where reports piled up in one long, unsearchable thread with no record of what got fixed.

The React app uses Vite, Firebase and two independent Cloudflare Pages deployments. Both sites use the same Firebase project and existing Firestore rules.

- [Campus maintenance](https://biust-maintenance.pages.dev/) provides public reporting and tracking. Sign in as a [student](https://biust-maintenance.pages.dev/student), [resident assistant](https://biust-maintenance.pages.dev/resident-assistant), [maintainer](https://biust-maintenance.pages.dev/maintainer) or [supervisor](https://biust-maintenance.pages.dev/supervisor).
- [Administrator sign-in](https://biust-maintenance-admin.pages.dev/) is a separate site. Use **Manage** for accounts, RA coverage, data exports and activity. The campus site rejects admin accounts and omits the management bundle.

---

## Screenshots

| Login | Reporter view |
|---|---|
| ![Login screen](screenshots/01-login.png) | ![Reporter's own reports](screenshots/02-reporter-view.png) |

| Maintainer/admin board | Ticket detail |
|---|---|
| ![Grouped-by-location board](screenshots/03-staff-board.png) | ![Status update and notes](screenshots/04-ticket-detail.png) |

| Admin — manage |
|---|
| ![Add maintainers and export data](screenshots/05-admin-manage.png) |

*These are illustrative screenshots with sample data, not real student reports — taken from an earlier build. They're now a little out of date (no dark/light toggle, old category list, no Inbox button) — the layout and interaction patterns shown are still accurate, just not every current feature. Ask if you'd like a fresh set.*

**Desktop layout and the student view** (sample data):

![Desktop dashboard](screenshots/06-desktop-dashboard.png)
![Student home](screenshots/07-student-home.png)


**Current dashboard and summary** (sample data):

![Dashboard, collapsed](screenshots/01-dashboard-collapsed.png)
![Dashboard, a place opened](screenshots/02-dashboard-expanded.png)
![Summary analytics](screenshots/03-summary-analytics.png)
![Single-block view with its RA](screenshots/04-summary-block-drilldown.png)
![Semester 2 with carried-over ticket](screenshots/05-board-s2-carryover.png)


---

## What it does

- **Public landing page** — check status by location, filter reports and submit a fault without logging in. The wrench opens staff sign-in. Students can sign up and follow review decisions and repair progress on their reports.
- **BIUST campus photos** — the masthead shows the administration building with controls for switching campus views. Residence and facility photos also appear when exploring locations.
- **Anyone can report without an account** — a student submits an issue (or pastes/uploads a whole batch at once) with no login required, so casual one-off reporters never end up cluttering the accounts list. It lands in a review queue rather than going straight onto the board.
- **RAs review before anything becomes official** — the RA for that block sees submissions waiting for them, can edit any field, then accepts (which creates the real ticket, owned by them) or declines. Admin can do this for any block.
- **Bulk import** — paste a block of text with one issue per line ("F27 lights not working 071..."), or upload a CSV/Excel file, and it's parsed into an editable list before anything is submitted. Built for exactly the "100 issues at once" scenario the old WhatsApp group produced.
- **Reporters/RAs** log in, submit a ticket directly (location, room, category, description, optional photo, optional urgent flag), and track only their own reports. For a residential block, only that block's assigned RA(s) can report directly — campus facilities stay open to any reporter.
- **Maintainers** see tickets grouped by location, filter and search, and update status through a deliberate confirm step (not an accidental tap). A maintainer can be scoped to one category — an electrician set to "Electricity" only ever sees electrical tickets.
- **Supervisors** see the whole board, unfiltered, plus a Summary panel with a per-location breakdown table and Excel export — but can't change any ticket's status.
- **Admin** does everything above combined, plus creates maintainer/supervisor accounts, sets a maintainer's specialty, and sets which blocks a reporter is RA for.
- **Anyone**, logged in or not, can check a public read-only status board — useful for a student who reported something to check it's being handled, without needing an account.
- **Dark and light mode** — a toggle on the login screen and in the app header, remembers your choice.
- Search finds what you mean, not just exact phrases — "room 20" finds Block F Rm 20 *and* Block D Rm 20; "block f room 20" narrows to just that one.
- Tickets auto-archive out of the main view 7 days after being marked Done, so the active list stays short.
- **Semesters** — the board is scoped to a semester (selector on the board). Open tickets from an earlier semester carry over into the next one automatically and are tagged "↪ from S1 26/27"; past semesters stay viewable.
- **Resolution-time analytics** — average and median time to fix, percent fixed within 48h, averages by category and location, and the longest-waiting open tickets, all in the Summary panel (admin + supervisor).
- **A dashboard that opens as two tiles** — *Residences* and *Campus facilities*. Tap one to see its places with report counts (urgent ones flagged); tap a place to see its reports. Use **Expand all** to open the currently filtered locations and reports at once. Searching opens whatever matches automatically; the status tiles (Pending, In progress, …) are tappable filters.
- **Subtle motion, with a quiet option** — the public landing hero settles in on load, and interactive board cards respond to hover and press. The animations switch off when reduced motion is requested.
- **Built to replace the SharePoint tracker, feature for feature** — room autocomplete from the tracker's own per-block lists (and blank/common-area rooms), one-tap common-issue wording, live "open 24d" ageing on every open ticket, speed bands, monthly trends, a per-location view with that location's RA, and an RA-coverage panel for admins. See `docs/TRACKER-PARITY.md`.
- **Import the old tracker** with a dry-run-first script (`tools/import-legacy/`) that keeps the original dates, statuses and `C-###` ids.
- **Separate sign-in** — students can create their own accounts. Administrators create staff accounts. A direct role sign-in verifies the profile for that role. The shared staff entry accepts RAs, maintainers and supervisors.
- **Account security.** Password rules, forced password change for temporary passwords, admin-triggered password-reset emails, account deactivation, an admin activity log, and security rules that stop anyone promoting themselves.
- **Bring in the WhatsApp backlog.** Export a group chat from WhatsApp (*Export chat → Without media*) and import the file: the app finds the reports (understanding the "OLD MAIN BOYS ISSUES / ELECTRICITY / F27 lights not working 7144…" style), keeps each message's original date and sender, spots ones someone later replied "done" to, and lets you tick what's still outstanding before anything is saved. It reads the file on your own device — there is no live link into WhatsApp.
- **Common areas in the room box.** Kitchenettes, ablutions, common rooms, laundries, passages, stairwells (and each campus facility's own areas — dining hall, lab, reception…) are offered first, ahead of the room numbers.
- **Assigned-to and resolved-by.** Maintainers take a ticket ("Assign to me", or automatically when they start work); admins can assign it to a specific maintainer; Done records who fixed it. Filter the board by *Mine* or *Unassigned*; the Summary shows each person's open workload and average time to fix.
- **Needs attention + service targets.** A card on the dashboard lists open tickets that are overdue against their target, stuck on "No access", or unassigned. The Summary adds the percentage fixed within target and what is overdue now. Targets (per category, 24h for urgent) are plain numbers in `constants.js`.
- **Duplicate warning.** Reporting a room that already has an open report of the same kind shows "This may already be reported" first (also for students and anonymous reporters); it never blocks sending.
- **Hotspots.** The Summary lists rooms with the most reports and faults that keep coming back, to guide planned repairs.
- **Photos load only when opened,** each stored in its own document, so the board stays fast as photos accumulate (admins can move older ones with one button).
- **Full backup to Excel.** One click in Manage downloads a workbook that mirrors and extends the old tracker: dashboard with five native charts, every call in the tracker's columns with live formulas, summaries, hotspots, notes, reports, accounts and the activity log.
- **Always on the latest version.** After a deploy, people see a "new version available — Refresh" banner instead of silently running old code.
- A lightweight notes thread lets a maintainer leave feedback ("bulbs out of stock, ordered more") that the original reporter can see — and every status change logs itself into the same thread automatically, so there's always a record of who did what and when.
- Brief confirmation toasts after actions ("Ticket submitted," "Status updated") — no more wondering if something actually saved.
- Installable as a PWA — add it to a phone's home screen and it opens full-screen, no browser bar.

## Categories tracked

Electricity · Plumbing · Carpentry (furniture repairs) · Access/Other · Transport · WiFi · Inventory

## Roles

| Role | Can do |
|---|---|
| **Public** (no login) | View a status board (location, room, category, status, description) — no personal details, no editing |
| **Student** (no account) | Submit a single issue, or bulk-import many at once by pasting text or uploading a CSV — everything goes to a review queue, nothing appears on the board until an RA or admin accepts it |
| **Student** (signed in) | Everything above, but reports are tied to their account: they get a **My reports** page showing each report's progress (waiting for review → accepted → in progress → done), email verification, and a password they control. They cannot see tickets, the board, or anyone else's reports |
| **RA** (created by an admin) | Submit tickets for any campus facility; for a residential block, only if set up as that block's RA. Review, edit, accept, or decline student submissions for their own block(s). View/delete their own tickets while still Pending, add notes to their own |
| **Maintainer** (admin-created, with a specialty) | View and update the status of tickets in their specialty category only (or all, if set to "All categories"), add notes |
| **Supervisor** (admin-created) | View every ticket across all categories, read-only — no status changes. Gets the Summary panel and Excel export |
| **Admin** (one-time manual bootstrap, then self-sustaining) | Everything above combined, plus create maintainer/supervisor accounts, set specialties, set RA block assignments, and accept/decline student submissions for *any* block |

Roles are enforced by Firestore security rules, not just hidden in the UI — a reporter genuinely cannot read someone else's ticket, an electrician-specialty maintainer genuinely cannot read a plumbing ticket, and a reporter who isn't an RA genuinely cannot create a ticket for someone else's block, even by calling Firestore directly.

## Locations tracked

BPC · Blocks 1–6 · Blocks A–F · Sekgoma 1–4 · Fengyue 1–4 · Old/New Main Boys/Girls · Student Center · Admin · Engineering Block · Science Block · Primary · Refectory

## Room inspections and maintenance tools

Assigned RAs can record room inspections, including optional evidence photos. Admins and supervisors can review inspection progress, download reports, check a room's history, and prepare weekly summaries. Admins can also set recurring maintenance plans that raise tickets when due.

## Tech stack

- [React](https://react.dev) + [Vite](https://vite.dev) — component-based, built automatically by GitHub Actions on every push
- [Firebase Authentication](https://firebase.google.com/docs/auth) — email/password (Microsoft sign-in was built and then removed for now — see the roadmap in DOCUMENTATION.md)
- [Cloud Firestore](https://firebase.google.com/docs/firestore) — real-time database
- Cloudflare Pages hosts the two sites. The original GitHub Pages workflow still builds the campus site under its repository path.
- Installable PWA (manifest + service worker)
- [SheetJS](https://sheetjs.com) for Excel export

## Project structure

```
src/
  main.jsx, App.jsx           entry point and top-level layout
  firebase.js                 Firebase app/db/auth initialization
  firebaseConfig.js           <- your Firebase project's keys go here (edit this, nothing else)
  contexts/AuthContext.jsx    auth state, role, specialty, RA blocks
  hooks/useTickets.js         role-aware Firestore subscription
  utils/                      constants, formatting helpers, Excel export
  components/                 one file per screen/piece (board, ticket detail, admin panel, etc.)
public/
  manifest.json, sw.js, icon-192.png, icon-512.png   PWA assets
.github/workflows/deploy.yml  builds and deploys automatically on every push to main
vite.config.js                build config for both Cloudflare sites and the existing GitHub Pages workflow
```

## Build and publish

Use Node 22.12 or later. The default development server runs the campus site. Use `npm run dev -- --mode admin --port 5174` to try the administrator site on another origin.

```sh
npm ci
npm run build:sites
npm run build:smoke
python tools/smoke-test/smoke.py
python tools/smoke-test/portals.py
python tools/smoke-test/e2e_more.py
python tools/smoke-test/e2e_plans.py
```

The browser tests use Python Playwright and mock Firebase. Install openpyxl for the workbook tests. Set `PW_CHANNEL=chrome` to use installed Chrome. Never publish either smoke build.

These are direct uploads to separate Pages projects. Pushing a branch does not update either Cloudflare deployment. From an authenticated Wrangler session, publish the production builds with the matching project names.

```sh
npx wrangler pages deploy dist --project-name biust-maintenance --branch main
npx wrangler pages deploy dist-admin --project-name biust-maintenance-admin --branch main
```

If the campus domain changes, set `VITE_PUBLIC_ORIGIN` to its HTTPS origin before building the admin site so invitations point to the right place. Keep Firebase rules deployed and verify permissions when changing roles. Hosting separation does not replace server-side access checks.

## Quickstart

1. Create a Firebase project (free Spark plan) and turn on Firestore + Email/Password sign-in.
2. Paste your Firebase config into `src/firebaseConfig.js`.
3. Publish the security rules from [DOCUMENTATION.md](./DOCUMENTATION.md#security-rules).
4. Build and deploy both sites using the instructions above.
5. Sign up with your own account, then manually set your own role to `admin` in the Firestore console (one-time only — see DOCUMENTATION.md).
6. Sign in on the administrator site and use **Manage** to create maintainer/supervisor accounts and assign RAs to blocks.

Full step-by-step instructions, the complete data model, security rules, troubleshooting, and the roadmap are all in **[DOCUMENTATION.md](./DOCUMENTATION.md)**.
