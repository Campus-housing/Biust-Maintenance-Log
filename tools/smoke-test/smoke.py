"""Smoke test: build with fake Firebase, load the app headlessly, exercise the key screens.
Usage (from repo root):
  npm run build:smoke
  python3 tools/smoke-test/smoke.py        # set PW_CHANNEL=chrome for system Chrome
Screenshots land in tools/smoke-test/out/.
"""
import os, sys, time
from playwright.sync_api import sync_playwright
from sites import launch, open_site, switch_site

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(os.path.dirname(__file__), 'out'); os.makedirs(OUT, exist_ok=True)
PORT = 8799
time.sleep(1)
errors, results = [], []
def check(name, ok): results.append((name, ok)); print(('PASS ' if ok else 'FAIL ') + name)
def shot(page, name): page.screenshot(path=os.path.join(OUT, name))

def run_tests():
    with sync_playwright() as p:
        b = launch(p)
        page = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        page.on('pageerror', lambda e: errors.append(str(e)))
        open_site(page); time.sleep(0.6)
        page.evaluate("""() => {
          window.__mockSeed('publicBoard', 'public-1', {
          code: 'BPC-20-TEST', block: 'BPC', room: 'Kitchen', category: 'plumbing',
          description: 'Leaking tap', status: 'in_progress', urgent: false,
          reportedAt: new Date().toISOString(), resolvedAt: null
          }); window.__mockSeed('publicBoard', 'public-2', {
          code: 'ADM-1-TEST', block: 'Admin', room: 'Reception', category: 'access',
          description: 'Office door sticks', status: 'pending', urgent: false,
          reportedAt: new Date().toISOString(), resolvedAt: null
          }); window.__mockSeed('publicBoard', 'public-3', {
          code: 'SC-1-TEST', block: 'Student Center', room: 'Hall', category: 'electricity',
          description: 'Ceiling light flickers', status: 'pending', urgent: false,
          reportedAt: new Date().toISOString(), resolvedAt: null
          });
        }"""); time.sleep(0.5)
        check('logged-out visitors land on the public maintenance page', page.locator('.public-hero').count() == 1 and 'Campus maintenance, in the open.' in ' '.join(page.inner_text('body').split()))
        check('landing hero features the BIUST tower', '02-admin-building.webp' in page.locator('.public-hero-photo').get_attribute('style'))
        check('landing header uses the supplied BIUST logo', page.locator('.public-brand-logo').get_attribute('src').endswith('03-biust-logo.webp') and page.locator('.public-brand-logo').evaluate('(el) => el.complete && el.naturalWidth > 0'))
        check('landing hero plays its short entrance animation', page.locator('.public-hero-copy').evaluate('(el) => getComputedStyle(el).animationName !== "none"'))
        check('campus photo entrance respects reduced motion', page.locator('.public-hero-photo').evaluate('(el) => getComputedStyle(el, "::before").animationName !== "none"'))
        page.emulate_media(reduced_motion='reduce')
        check('reduced-motion preference disables landing entrance', page.locator('.public-hero-copy').evaluate('(el) => getComputedStyle(el).animationName === "none"') and page.locator('.public-hero-photo').evaluate('(el) => getComputedStyle(el, "::before").animationName === "none"'))
        page.emulate_media(reduced_motion='no-preference')
        check('public header offers login and student sign-up', page.locator('.public-nav').inner_text().find('Log in') >= 0 and page.locator('.public-nav').inner_text().find('Sign up') >= 0)
        check('public landing keeps admin sign-in separate', 'Admin' not in page.locator('.public-nav').inner_text())
        check('public report action opens the no-login submission form', page.get_by_role('button', name='Report an issue').first.is_visible())
        page.locator('.public-nav-actions .badge-btn').click()
        check('public landing theme toggle switches to dark mode', page.evaluate("() => document.documentElement.dataset.theme") == 'dark')
        page.locator('.public-nav-actions .badge-btn').click()
        check('public landing theme toggle returns to light mode', page.evaluate("() => document.documentElement.dataset.theme") == 'light')
        for width, height in [(320, 780), (390, 844), (768, 1024), (1024, 768), (1440, 900)]:
            page.set_viewport_size({'width': width, 'height': height})
            fits = page.evaluate('() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".public-nav-actions button")].every((button) => button.getBoundingClientRect().right <= innerWidth)')
            check(f'public landing fits {width}px without horizontal overflow', fits)
        page.set_viewport_size({'width': 390, 'height': 844})
        page.evaluate('async () => { await document.fonts.ready; }')
        page.wait_for_timeout(100)
        mobile_board_top, mobile_viewport_height = page.locator('.stats-grid').evaluate('(el) => [el.getBoundingClientRect().top, innerHeight]')
        check('mobile account actions stay on one line', page.evaluate("""() => ['.public-login-btn', '.public-signup-btn'].every((selector) => {
          const range = document.createRange(); range.selectNodeContents(document.querySelector(selector));
          return range.getClientRects().length === 1;
        })"""))
        check('mobile landing shows the start of the status board', mobile_board_top < mobile_viewport_height - 40)
        residence_tile = page.locator('.section-tile', has_text='Residences')
        check('Residences tile uses the supplied residence-road background', '04-residences-road.webp' in residence_tile.get_attribute('style'))
        residence_tile.click()
        check('opening Residences shows its supplied courtyard background', '07-residence-courtyard.webp' in page.locator('.section-campus-visuals-residences .section-campus-visual').get_attribute('style'))
        residence_tile.click()
        facilities_tile = page.locator('.section-tile', has_text='Campus facilities')
        facilities_tile.click()
        facility_visuals = page.locator('.section-campus-visuals-facilities .section-campus-visual')
        check('opening Campus facilities shows the Admin, Student Center, and aerial photos in order', facility_visuals.count() == 4 and all(name in facility_visuals.nth(i).get_attribute('style') for i, name in enumerate(['02-admin-building.webp', '05-student-centre-ceiling.webp', '06-student-centre-exterior.webp', '08-campus-aerial.webp'])))
        admin_header = page.locator('.block-group-header', has_text='Admin')
        center_header = page.locator('.block-group-header', has_text='Student Center')
        check('Admin location uses the supplied Admin photo background', '02-admin-building.webp' in admin_header.get_attribute('style'))
        check('Student Center location uses the supplied exterior photo background', '06-student-centre-exterior.webp' in center_header.get_attribute('style'))
        center_header.click()
        check('opening Student Center shows the supplied interior-ceiling background', '05-student-centre-ceiling.webp' in page.locator('.location-photo-backdrop').get_attribute('style'))
        facilities_tile.click()
        page.get_by_role('button', name='Expand all locations and reports').click()
        time.sleep(0.3)
        check('expand all reveals the public board reports', page.get_by_role('button', name='Collapse all locations and reports').is_visible() and page.locator('.ticket-card').count() == 3)
        page.get_by_role('button', name='Collapse all locations and reports').click()
        check('collapse all hides the public board reports', page.locator('.ticket-card').count() == 0)
        page.evaluate('window.scrollTo(0, 0)'); time.sleep(0.2)
        shot(page, '00-public-landing-mobile.png')
        page.set_viewport_size({'width': 1440, 'height': 900}); time.sleep(0.2)
        shot(page, '00-public-landing-desktop.png')
        page.set_viewport_size({'width': 390, 'height': 844})
        page.locator('.section-tile', has_text='Residences').click(); time.sleep(0.3)
        check('residence reports reopen after collapsing all', page.locator('.block-group-header', has_text='BPC').count() == 1)
        page.locator('.block-group-header', has_text='BPC').click(); time.sleep(0.3)
        public_body = page.inner_text('body')
        check('public board shows the live sanitised maintenance update', 'Leaking tap' in public_body and 'BPC-20-TEST' in public_body)
        check('public board does not expose reporter contact data', 'reporter@example.test' not in public_body and '71441150' not in public_body)
        page.get_by_role('button', name='Report an issue').first.click(); time.sleep(0.3)
        check('no-login report form remains available from the landing page', 'No login needed' in page.locator('.modal-card').inner_text())
        page.locator('.modal-card .icon-btn').click()
        page.locator('.public-nav').get_by_role('button', name='Log in').click(); time.sleep(0.2)
        check('public login opens student sign-in without a visible staff tab', 'Student sign in' in page.inner_text('body') and page.locator('[role="tablist"]').count() == 0)
        page.get_by_role('button', name='Back to status board').click()
        page.locator('.public-nav').get_by_role('button', name='Sign up').click(); time.sleep(0.2)
        check('public sign-up opens the student account form', 'Create a student account' in page.inner_text('body') and page.locator('input[autocomplete="name"]').count() == 1)
        page.get_by_role('button', name='Back to status board').click()
        page.locator('.public-brand-mark').click()
        time.sleep(0.2)
        check('wrench button opens staff sign-in in one click', 'Staff sign in' in page.inner_text('body') and page.locator('[role="tablist"]').count() == 0)
        check('staff sign-in does not offer student self-sign-up', 'Create a student account' not in page.locator('.auth-card').inner_text())
        page.get_by_role('button', name='Back to status board').click(); time.sleep(0.2)
        switch_site(page, True)
        page.evaluate("""() => {
          const T = (code, block, room, cat, desc, status, rep, res, extra={}) => ({ code, block, room, category: cat, description: desc, reportedBy: 'Test', contact: '', urgent: false, photo: null, status, reportedAt: rep, resolvedAt: res, reportedByUid: 'u', notes: [], ...extra });
          window.__mockSeed('users', 'admin', { email: 'a@x', name: 'Admin Test', role: 'admin' });
          window.__mockSeed('users', 'ra1', { email: 'r@x', name: 'Test RA', role: 'reporter', assignedBlocks: ['A'] });
          window.__mockSeed('tickets', 't1', T('A-1', 'Sekgoma 1', '14', 'plumbing', 'Leaking tap', 'done', '2026-09-10T08:00:00Z', '2026-09-10T13:00:00Z'));
          window.__mockSeed('tickets', 't2', T('A-2', 'BPC', '49', 'electricity', 'Socket dead', 'done', '2026-09-12T08:00:00Z', '2026-09-15T08:00:00Z'));
          window.__mockSeed('tickets', 't3', T('A-3', 'A', '20', 'electricity', 'Light flickering (still open)', 'pending', '2026-09-05T08:00:00Z', null));
          window.__mockSeed('tickets', 't4', T('A-4', 'Admin', '', 'access', 'Office door will not lock', 'pending', new Date(Date.now() - 86400000).toISOString(), null, { urgent: true }));
          window.__mockAuth.setUser({ uid: 'admin', email: 'a@x', displayName: 'Admin Test' });
        }"""); time.sleep(0.8)
        body = page.inner_text('body')
        check('board loads for admin', 'Admin Test' in body)
        check('semester selector present', page.locator('select[aria-label="Semester"]').count() == 1)

        # ---- dashboard: two tiles, collapsed by default, drop-downs ----
        check('Residences and Campus facilities tiles present', 'Residences' in body and 'Campus facilities' in body)
        check('collapsed by default (no tickets shown yet)', 'Light flickering' not in body and 'Block A' not in body)
        shot(page, '01-dashboard-collapsed.png')
        page.locator('.section-tile', has_text='Residences').click(); time.sleep(0.3)
        body = page.inner_text('body')
        check('Residences opens a list of places with counts', 'Block A' in body and 'BPC' in body and 'No reports:' in body)
        check('reports still hidden until a place is opened', 'Light flickering' not in body)
        page.locator('.block-group-header', has_text='Block A').click(); time.sleep(0.3)
        body = page.inner_text('body')
        check('opening a place shows its reports', 'Light flickering' in body)
        check('open tickets show an age badge', 'open ' in body and '⏱' in body)
        check('numbered/lettered blocks read "Block A", rooms read "Rm 20"', 'Block A' in body and 'Rm 20' in body)
        shot(page, '02-dashboard-expanded.png')
        page.locator('.section-tile', has_text='Campus facilities').click(); time.sleep(0.3)
        body = page.inner_text('body')
        check('Campus facilities lists Admin, flagged urgent', 'Admin' in body and '1 urgent' in body)
        page.locator('.block-group-header', has_text='Admin').click(); time.sleep(0.3)
        check('blank room shows as "Common area"', 'Common area' in page.inner_text('body'))

        # ---- tappable status tiles ----
        tile = page.locator('button.stat-card-btn').first
        tile.click(); time.sleep(0.2)
        check('status tile filters (aria-pressed)', tile.get_attribute('aria-pressed') == 'true')
        tile.click(); time.sleep(0.2)
        check('tapping again clears the filter', tile.get_attribute('aria-pressed') == 'false')

        # ---- search auto-opens matches ----
        page.locator('.section-tile', has_text='Residences').click()          # close Residences
        page.locator('.section-tile', has_text='Campus facilities').click()   # close Facilities
        time.sleep(0.2)
        page.fill('input[placeholder^="Search"]', 'flicker'); time.sleep(0.4)
        check('searching auto-opens the matching place', 'Light flickering' in page.inner_text('body'))
        page.fill('input[placeholder^="Search"]', ''); time.sleep(0.2)

        # ---- report with no room number (common area) + quick picks ----
        page.locator('.fab').click(); time.sleep(0.4)
        form = page.inner_text('.modal-card')
        check('form offers common-area chips and common-issue chips', 'Not in a room?' in form and 'Kitchen' in form and 'Sockets' in form or 'socket' in form.lower())
        page.locator('.modal-card .combo input').click(); time.sleep(0.2)
        groups = page.locator('.modal-card .combo-group').all_inner_texts()
        opts0 = page.locator('.modal-card [role=option]').all_inner_texts()
        check('room box opens with Common areas first, then Rooms', [g.strip().lower() for g in groups][:2] == ['common areas', 'rooms'] and 'Ablution' in opts0 and 'Common room' in opts0 and 'Kitchenette' in opts0)
        page.fill('.modal-card .combo input', 'kitch'); time.sleep(0.2)
        check('typing finds a common area', 'Kitchenette' in page.locator('.modal-card [role=option]').all_inner_texts())
        page.fill('.modal-card .combo input', '')
        page.locator('.modal-card select').first.select_option('Refectory'); time.sleep(0.2)
        page.locator('.modal-card .combo input').click(); time.sleep(0.2)
        check('campus facilities get their own areas (Refectory: Dining hall)', 'Dining hall' in page.locator('.modal-card [role=option]').all_inner_texts())
        page.locator('.modal-card select').first.select_option('BPC'); page.fill('.modal-card .combo input', ''); time.sleep(0.2)
        page.fill('.modal-card .combo input', '2'); time.sleep(0.2)
        opts = page.locator('.modal-card [role=option]').all_inner_texts()
        check('room autocomplete suggests rooms with no duplicates', len(opts) > 0 and len(opts) == len(set(opts)))
        page.fill('.modal-card .combo input', ''); page.keyboard.press('Escape')
        page.locator('.modal-card button', has_text='Kitchen').first.click()
        page.fill('.modal-card textarea', 'tap leaking in kitchen')
        page.locator('.modal-card .submit-btn').click(); time.sleep(0.8)
        check('ticket saved without a room number', 'Ticket submitted' in page.inner_text('body'))
        page.fill('input[placeholder^="Search"]', 'kitchen'); time.sleep(0.5)
        check('common-area ticket shows "Kitchen", not "Rm Kitchen"', 'Kitchen' in page.inner_text('body') and 'Rm Kitchen' not in page.inner_text('body'))
        page.fill('input[placeholder^="Search"]', ''); time.sleep(0.2)

        # ---- Summary: KPIs, bands, trends, location drill-down with RA ----
        page.evaluate("() => { for (const b of document.querySelectorAll('.badge-btn')) if (b.textContent === 'Summary') b.click(); }"); time.sleep(0.5)
        body = page.inner_text('body')
        page.get_by_text('Resolution times', exact=True).first.wait_for()
        body = page.inner_text('body')
        check('summary KPI row (Total/Open/Closed/Avg fix)', all(k in body for k in ['Total', 'Open', 'Closed', 'Avg fix']))
        check('summary shows resolution stats', 'Resolution times' in body and 'Average' in body and 'Median' in body)
        check('average = 1d 14h (5h and 72h -> 38h 30m)', '1d 14h' in body)
        check('speed bands shown', 'How fast problems get fixed' in body and 'Fast' in body and 'Critical' in body)
        check('monthly trend charts shown', 'Reports per month' in body and 'Average time to fix' in body)
        shot(page, '03-summary-analytics.png')
        page.locator('.modal-card select').first.select_option('A'); time.sleep(0.4)
        body = page.inner_text('.modal-card')
        check('location drill-down shows that block\'s RA', 'RA: Test RA' in body)
        shot(page, '04-summary-block-drilldown.png')
        page.evaluate("() => document.querySelector('.modal-card .icon-btn').click()"); time.sleep(0.3)

        # ---- semesters ----
        page.select_option('select[aria-label="Semester"]', '2026-27-S2'); time.sleep(0.4)
        page.fill('input[placeholder^="Search"]', 'flicker'); time.sleep(0.5)
        body = page.inner_text('body')
        check('S2 view carries over the open ticket (tagged)', 'Light flickering' in body and 'from S1 26/27' in body)
        page.fill('input[placeholder^="Search"]', 'leaking'); time.sleep(0.4)
        check('S2 view excludes resolved S1 tickets', 'Leaking tap' not in page.inner_text('body'))
        shot(page, '05-board-s2-carryover.png')

        # ---------------- WhatsApp export import ----------------
        page.on('dialog', lambda dlg: dlg.accept())
        chat = """12/09/2026, 08:14 - Reba (Old Boys RA): OLD MAIN BOYS ISSUES
ELECTRICITY
F27 lights not working 71441150
S18 socket not working
G27 fan not working
G25 main light not working 76114281
PLUMBING
S3 tap leaking 77562054
13/09/2026, 10:02 - Messages and calls are end-to-end encrypted. No one outside of this chat can read them.
13/09/2026, 10:05 - Tebo Maintenance: F27 done
and G27 fixed too
13/09/2026, 10:06 - Reba (Old Boys RA): <Media omitted>
14/09/2026, 09:30 - Reba (Old Boys RA): Block 4 room 20 toilet blocked
S23 fan hae bereke""".encode()
        page.locator('.badge-btn', has_text='Inbox').click(); time.sleep(0.5)
        page.locator('.modal-card .badge-btn', has_text='Import from WhatsApp').click(); time.sleep(0.4)
        wm = page.locator('.modal-card').last
        check('import explains how to export from WhatsApp', 'Export chat' in wm.inner_text() and 'Without media' in wm.inner_text())
        wm.locator('select').first.select_option('Old Main Boys')
        wm.locator('input[type=file]').set_input_files({'name': 'WhatsApp Chat - Old Boys.txt', 'mimeType': 'text/plain', 'buffer': chat}); time.sleep(0.9)
        wt = page.locator('.modal-card').last.inner_text()
        check('chat is read into possible reports, noticing the ones already fixed', '7 possible reports' in wt and '2 look already fixed' in wt)
        shot(page, '08-whatsapp-review.png')
        check('only outstanding reports are listed by default', page.locator('.modal-card').last.locator('textarea').count() == 5)
        page.locator('.modal-card').last.locator('.submit-btn', has_text='Send 5 reports').click(); time.sleep(1.2)
        wsubs = [x for x in page.evaluate("() => window.__mockAll('submissions')") if x.get('source') == 'whatsapp']
        check('5 reports saved with their original WhatsApp dates and senders', len(wsubs) == 5 and all(x['originalReportedAt'].startswith('2026-09-1') and x['reportedBy'].startswith('Reba') for x in wsubs))
        check('bare codes became rooms under the right location and category', any(x['block'] == 'Old Main Boys' and x['room'] == 'G25' and x['category'] == 'electricity' and x['contact'] == '76114281' for x in wsubs) and any(x['block'] == '4' and x['room'] == '20' for x in wsubs))
        page.locator('.modal-card').last.locator('.submit-btn', has_text='Done').click(); time.sleep(0.4)
        check('admin sees Accept all in the Inbox', page.locator('.modal-card .badge-btn', has_text='Accept all (5)').count() == 1)
        page.locator('.modal-card .badge-btn', has_text='Accept all').click(); time.sleep(2.0)
        wtix = [x for x in page.evaluate("() => window.__mockAll('tickets')") if x.get('source') == 'whatsapp']
        check('accepted tickets keep the original dates, semester and source note', len(wtix) == 5 and all(x['reportedAt'].startswith('2026-09-1') and x['semester'] == '2026-27-S1' and 'WhatsApp' in x['notes'][0]['text'] for x in wtix))
        page.locator('.modal-card .badge-btn', has_text='Import from WhatsApp').click(); time.sleep(0.4)
        page.locator('.modal-card').last.locator('input[type=file]').set_input_files({'name': 'WhatsApp Chat - Old Boys.txt', 'mimeType': 'text/plain', 'buffer': chat}); time.sleep(0.9)
        again = page.locator('.modal-card').last.inner_text()
        check('importing the same chat again does not duplicate anything', 'already imported' in again and 'Send 0 reports' in again)
        page.evaluate("() => document.querySelectorAll('.modal-card .icon-btn').forEach((b) => b.click())"); time.sleep(0.3)

        # ---------------- desktop layout: top bar ----------------
        d = b.new_page(viewport={'width': 1180, 'height': 860}, device_scale_factor=1)
        d.on('pageerror', lambda e: errors.append(str(e)))
        open_site(d, admin=True); time.sleep(0.6)
        d.evaluate("""() => {
          const T = (code, block, room, cat, desc, status, rep, res, extra={}) => ({ code, block, room, category: cat, description: desc, reportedBy: 'Test', contact: '', urgent: false, photo: null, status, reportedAt: rep, resolvedAt: res, reportedByUid: 'u', notes: [], ...extra });
          window.__mockSeed('users', 'admin', { email: 'a@x', name: 'Thabiso Kolojane', role: 'admin' });
          window.__mockSeed('tickets', 't3', T('A-3', 'A', '20', 'electricity', 'Light flickering (still open)', 'pending', '2026-09-05T08:00:00Z', null));
          window.__mockSeed('tickets', 't4', T('A-4', 'Admin', '', 'access', 'Office door will not lock', 'pending', new Date(Date.now() - 86400000).toISOString(), null, { urgent: true }));
          window.__mockSeed('submissions', 's1', { block: 'A', room: '3', description: 'x', status: 'pending', submittedAt: new Date().toISOString() });
          window.__mockAuth.setUser({ uid: 'admin', email: 'a@x', displayName: 'Thabiso Kolojane' });
        }"""); time.sleep(0.9)
        check('desktop: top bar replaces the identity card', d.locator('header.topbar').count() == 1 and d.locator('.identity-card').count() == 0)
        tb = d.inner_text('header.topbar')
        check('desktop: nav tabs for admin', all(k in tb for k in ['Dashboard', 'Manage', 'Summary', 'Export']))
        check('desktop: name, role pill and log out', 'Thabiso Kolojane' in tb and 'ADMIN' in tb.upper() and 'Log out' in tb)
        check('desktop: inbox shows the pending count badge', d.locator('.inbox-pill .count-badge').inner_text().strip() == '1')
        check('desktop: big page title and semester', 'Maintenance dashboard' in d.inner_text('.page-header') and 'Semester 1' in d.inner_text('.page-header'))
        d.locator('.theme-seg button[aria-label="Dark mode"]').click(); time.sleep(0.2)
        t1 = d.evaluate("() => document.documentElement.dataset.theme")
        d.locator('.theme-seg button[aria-label="Light mode"]').click(); time.sleep(0.2)
        check('desktop: theme switch works', t1 == 'dark' and d.evaluate("() => document.documentElement.dataset.theme") == 'light')
        d.locator('.theme-seg button[aria-label="Dark mode"]').click(); time.sleep(0.2)
        d.locator('.section-tile', has_text='Campus facilities').click(); time.sleep(0.3)
        check('desktop: footer total shown', 'total issue' in d.inner_text('body'))
        d.screenshot(path=os.path.join(OUT, '06-desktop-dashboard.png'))
        d.locator('.nav-tab', has_text='Summary').click(); time.sleep(0.5)
        d.get_by_text('Resolution times', exact=True).first.wait_for()
        check('desktop: Summary tab opens the summary', 'Resolution times' in d.inner_text('body'))

        # ---------------- accounts: student vs staff, invites, forced password change, deactivation ----------------
        import re
        a = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=1)
        a.on('pageerror', lambda e: errors.append(str(e)))
        a.on('dialog', lambda dlg: dlg.accept())
        open_site(a); time.sleep(0.6)
        a.locator('.public-nav').get_by_role('button', name='Log in').click(); time.sleep(0.2)
        a.evaluate("""() => {
          window.__mockAuth.register('admin@x.com', 'Adm1n-Pass1', 'admin');
          window.__mockSeed('users', 'admin', { email: 'admin@x.com', name: 'Admin Test', role: 'admin' });
        }""")
        def body(): return a.inner_text('body')
        def login(audience, email, pw):
            if audience == 'Admin':
                pass
            elif not a.locator('.public-nav').count():
                if audience == 'Staff' and 'Staff sign in' in body():
                    pass
                else:
                    a.get_by_role('button', name='Back to status board').click(); time.sleep(0.2)
            if a.locator('.public-nav').count():
                if audience == 'Staff':
                    a.locator('.public-brand-mark').click()
                else:
                    a.locator('.public-nav').get_by_role('button', name='Log in').click()
                time.sleep(0.2)
            a.fill('input[placeholder="Email"]', email); a.fill('input[placeholder="Password"]', pw)
            a.locator('.auth-card .submit-btn').click(); time.sleep(0.9)
        def logout():
            a.locator('.badge-btn', has_text='Log out').click(); time.sleep(0.5)
        def doc_of(col, id): return a.evaluate("([c, i]) => window.__mockGet(c, i)", [col, id])
        def open_manage():
            a.locator('.badge-btn', has_text='Manage').click(); time.sleep(0.5)

        time.sleep(0.4)
        check('public sign-in hides the role tabs', a.locator('[role=tablist]').count() == 0 and 'Student sign in' in body())
        a.get_by_role('button', name='Back to status board').click(); time.sleep(0.2)
        a.locator('.public-brand-mark').click(); time.sleep(0.2)
        check('wrench opens staff sign-in without a visible staff tab', 'Staff sign in' in body() and a.locator('[role=tablist]').count() == 0 and 'Create a student account' not in body())
        a.get_by_role('button', name='Back to status board').click(); time.sleep(0.2)
        a.locator('.public-nav').get_by_role('button', name='Log in').click(); time.sleep(0.2)
        a.locator('.auth-card .link-btn', has_text='Create a student account').click(); time.sleep(0.2)
        a.fill('input[placeholder="Full name"]', 'Sam Student'); a.fill('input[placeholder="Email"]', 's@x.com')
        a.fill('input[placeholder="Password"]', 'abc'); a.fill('input[placeholder="Confirm password"]', 'abc')
        a.locator('.auth-card .submit-btn').click(); time.sleep(0.3)
        check('weak password rejected at sign-up', 'at least 8' in body())
        a.fill('input[placeholder="Password"]', 'Sturdy-Pass9'); a.fill('input[placeholder="Confirm password"]', 'Sturdy-Pass8')
        a.locator('.auth-card .submit-btn').click(); time.sleep(0.3)
        check('mismatched confirmation rejected', "match" in body())
        a.fill('input[placeholder="Confirm password"]', 'Sturdy-Pass9')
        a.locator('.auth-card .submit-btn').click(); time.sleep(1.0)
        check('student sign-up lands on My reports with a verify-email prompt', 'My reports' in body() and 'Verify your email' in body())
        sd = doc_of('users', 'u:s@x.com')
        check('student record is role=student, active, no privileges', sd and sd['role'] == 'student' and sd['active'] is True and 'assignedBlocks' not in sd and 'specialty' not in sd)
        check('verification email was requested', 's@x.com' in a.evaluate("() => window.__mockAuth.log.verifications"))
        check('student sees no Manage / Summary / Export', not any(k in body() for k in ['Manage', 'Summary', 'Export']))
        a.locator('.submit-btn', has_text='Report an issue').click(); time.sleep(0.4)
        a.fill('.modal-card textarea', 'Socket is dead'); a.locator('.modal-card .submit-btn').click(); time.sleep(0.8)
        subs = a.evaluate("() => window.__mockAll('submissions')")
        check('after sending, the form confirms and closes with Done', 'Thanks' in a.inner_text('.modal-card'))
        a.locator('.modal-card .submit-btn', has_text='Done').click(); time.sleep(0.5)
        check('student report is saved under their own account', len(subs) == 1 and subs[0]['submittedByUid'] == 'u:s@x.com' and subs[0]['submittedByEmail'] == 's@x.com')
        check('student sees their report as waiting for review', 'waiting for review' in body().lower() and 'Socket is dead' in body())
        shot(a, '07-student-home.png')
        logout()
        login('Staff', 's@x.com', 'Sturdy-Pass9')
        check('a student cannot sign in through staff sign-in', 'student account' in body() and 'My reports' not in body())
        login('Student', 'admin@x.com', 'Adm1n-Pass1')
        check('admins cannot sign in through student sign-in', 'administrator account' in body())
        login('Staff', 'admin@x.com', 'Adm1n-Pass1')
        check('staff entry refuses administrators', 'administrator account' in body())
        switch_site(a, True, ['users'])
        a.evaluate("window.__mockAuth.register('admin@x.com', 'Adm1n-Pass1', 'admin')")
        login('Admin', 'admin@x.com', 'Adm1n-Pass1')
        check('admin signs in on a separate site', 'Admin Test' in body() and 'Manage' in body())

        open_manage()
        a.locator('.admin-page').wait_for()
        check('admin can create any role (5 role choices incl. Student and Admin)', all(a.locator('.admin-page .cat-btn-label', has_text=re.compile(f'^{r}$')).count() >= 1 for r in ['Student', 'RA', 'Maintainer', 'Supervisor', 'Admin']))
        a.fill('.admin-page input[placeholder="Full name"]', 'Rita RA'); a.fill('.admin-page input[placeholder="Email"]', 'rita@x.com')
        a.locator('.admin-page .cat-btn-label', has_text=re.compile('^RA$')).click()
        a.locator('.admin-page .submit-btn', has_text='Create account').click(); time.sleep(1.0)
        rd = doc_of('users', 'u:rita@x.com')
        check('RA created by invite: correct role, active, no forced change', rd and rd['role'] == 'reporter' and rd['active'] is True and rd['mustChangePassword'] is False and rd['assignedBlocks'] == [])
        check('invite email was sent (no password shared)', 'rita@x.com' in a.evaluate("() => window.__mockAuth.log.resets") and 'Invite email sent' in a.inner_text('.admin-page') and 'Temporary password:' not in a.inner_text('.admin-page'))
        a.fill('.admin-page input[placeholder="Full name"]', 'Mo Maint'); a.fill('.admin-page input[placeholder="Email"]', 'mo@x.com')
        a.locator('#create .cat-btn-label', has_text=re.compile('^Maintainer$')).click()
        a.locator('.admin-page .cat-btn-label', has_text=re.compile('^Temporary password$')).click()
        a.locator('.admin-page .submit-btn', has_text='Create account').click(); time.sleep(1.0)
        md = doc_of('users', 'u:mo@x.com')
        temp_pw = re.search(r'Temporary password: (\S+)', a.locator('.admin-page textarea').input_value()).group(1)
        check('maintainer created with a generated temporary password, forced change flagged', md and md['role'] == 'maintainer' and md['mustChangePassword'] is True and len(temp_pw) >= 12)
        a.locator('.admin-page .user-row', has_text='Rita RA').click(); time.sleep(0.3)
        n_before = len(a.evaluate("() => window.__mockAuth.log.resets"))
        a.locator('.admin-page .badge-btn', has_text='Send password reset email').click(); time.sleep(0.5)
        check('admin can trigger a password-reset email for someone else', len(a.evaluate("() => window.__mockAuth.log.resets")) == n_before + 1)
        a.locator('.admin-page details summary', has_text='Activity log').click(); time.sleep(0.5)
        check('admin actions are written to the activity log', 'account.create' in a.inner_text('.admin-page') and 'account.reset-password' in a.inner_text('.admin-page'))
        a.evaluate("() => document.querySelector('.admin-page .page-header button').click()"); time.sleep(0.3)
        logout()
        switch_site(a, False, ['users'])
        a.evaluate("pw => window.__mockAuth.register('mo@x.com', pw)", temp_pw)
        login('Staff', 'mo@x.com', temp_pw)
        check('temporary-password account is forced to choose a new password', 'Set a new password' in body())
        a.fill('input[placeholder="New password"]', 'short1'); a.fill('input[placeholder="Confirm new password"]', 'short1')
        a.locator('.submit-btn', has_text='Save and continue').click(); time.sleep(0.3)
        check('forced change enforces the password policy', 'at least 8' in body())
        a.fill('input[placeholder="New password"]', 'Fresh-Pass7'); a.fill('input[placeholder="Confirm new password"]', 'Fresh-Pass7')
        a.locator('.submit-btn', has_text='Save and continue').click(); time.sleep(1.0)
        check('after choosing a password the maintainer gets in and the flag clears', 'Mo Maint' in body() and doc_of('users', 'u:mo@x.com')['mustChangePassword'] is False)
        a.locator('.badge-btn', has_text='Account').click(); time.sleep(0.4)
        check('Account panel offers password change and email verification', 'Change password' in a.inner_text('.modal-card') and 'Not verified' in a.inner_text('.modal-card'))
        a.evaluate("() => document.querySelector('.modal-card .icon-btn').click()"); time.sleep(0.3)
        logout()
        switch_site(a, True, ['users'])
        a.evaluate("window.__mockAuth.register('admin@x.com', 'Adm1n-Pass1', 'admin')")
        login('Admin', 'admin@x.com', 'Adm1n-Pass1'); open_manage()
        a.locator('.admin-page .user-row', has_text='Mo Maint').click(); time.sleep(0.3)
        a.locator('.admin-page .badge-btn', has_text='Deactivate account').click(); time.sleep(0.6)
        check('admin can deactivate an account', doc_of('users', 'u:mo@x.com')['active'] is False)
        check('admin cannot deactivate or demote themselves', a.locator('.admin-page .user-row', has_text='Admin Test').count() == 1 and (a.locator('.admin-page .user-row', has_text='Admin Test').click() or True) and a.locator('.admin-page .badge-btn', has_text='Deactivate account').count() == 0)
        a.evaluate("() => document.querySelector('.admin-page .page-header button').click()"); time.sleep(0.3)
        logout()
        switch_site(a, False, ['users'])
        a.evaluate("window.__mockAuth.register('mo@x.com', 'Fresh-Pass7')")
        login('Staff', 'mo@x.com', 'Fresh-Pass7')
        check('a deactivated account cannot sign in', 'deactivated' in body())
        b.close()

run_tests()

check('no uncaught page errors', not errors)
for e in errors: print('  error:', e)
sys.exit(0 if all(ok for _, ok in results) else 1)
