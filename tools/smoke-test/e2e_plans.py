import os, sys, time, datetime, warnings
warnings.simplefilter('ignore')
from playwright.sync_api import sync_playwright
from sites import launch, open_site, switch_site
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); PORT = 8804
errors, results = [], []
def check(name, ok): results.append((name, ok)); print(('PASS ' if ok else 'FAIL ') + name)
def login(page, uid, role):
    page.evaluate("""([uid, role]) => { window.__mockSeed('users', uid, { email: uid + '@x', name: uid.toUpperCase() + ' Person', role, assignedBlocks: [], active: true }); window.__mockAuth.setUser({ uid, email: uid + '@x', displayName: uid }); }""", [uid, role]); time.sleep(1.0)
def open_tool(page, label):
    page.locator('.insp-launch').click(); time.sleep(0.3); page.locator('.insp-menu button', has_text=label).click(); time.sleep(0.6)
planned = lambda page: [t for t in page.evaluate("() => window.__mockAll('tickets')") if t.get('source') == 'planned']
def run_tests():
    with sync_playwright() as p:
        b = launch(p); page = b.new_page(viewport={'width': 390, 'height': 844}); page.on('pageerror', lambda e: errors.append(str(e))); page.on('dialog', lambda d: d.accept())
        open_site(page, admin=True); time.sleep(0.6)
        page.evaluate("""() => { const d = new Date(); d.setDate(d.getDate() - 35); const s = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
          window.__mockSeed('maintenancePlans', 'pold', { title: 'Geyser check', block: '2', room: '', category: 'plumbing', everyDays: 30, startDate: s, active: true, lastPeriod: 0, notes: '' }); }""")
        login(page, 'adm1', 'admin'); time.sleep(0.8)
        page.wait_for_function("() => window.__mockAll('tickets').length > 0")
        tk = planned(page)
        check('admin opening the app raises the plan that came due (ticket read is refused by the rules, so it must not need it)', len(tk) == 1 and tk[0]['id'] == 'pm-pold-1' and tk[0]['status'] == 'pending' and tk[0]['block'] == '2' and tk[0]['reportedByUid'] == 'adm1')
        check('...mirrored to the public board, period recorded on the plan', page.evaluate("() => !!window.__mockGet('publicBoard', 'pm-pold-1')") and page.evaluate("() => window.__mockGet('maintenancePlans', 'pold').lastPeriod") == 1)
        open_tool(page, 'Planned maintenance')
        page.get_by_text('Raise due tickets now').click(); time.sleep(0.8)
        check('running it again raises nothing more', len(planned(page)) == 1)
        page.get_by_text('New plan').click(); time.sleep(0.3)
        page.get_by_text('Fire extinguisher check', exact=True).click(); time.sleep(0.2)
        sel = page.locator('.insp-plan-form select'); sel.nth(0).select_option('1'); sel.nth(1).select_option('furniture'); sel.nth(2).select_option('30')
        page.get_by_text('Save plan').click(); time.sleep(1.2)
        check('a plan starting today raises its first ticket straight away', len(planned(page)) == 2 and any(t['description'] == 'Fire extinguisher check' and t['planPeriod'] == 0 and t['category'] == 'furniture' for t in planned(page)))
        page.get_by_text('New plan').click(); time.sleep(0.3)
        page.locator('.insp-plan-form input').first.fill('Gutter clearing')
        page.locator('.insp-plan-form input[type=date]').fill((datetime.date.today() + datetime.timedelta(days=1)).isoformat())
        page.get_by_text('Save plan').click(); time.sleep(1.0)
        check('a plan starting tomorrow raises nothing yet', len(planned(page)) == 2 and 'Gutter clearing' in page.inner_text('.modal-card'))
        row = page.locator('.insp-plan', has_text='Fire extinguisher check'); row.get_by_text('Pause').click(); time.sleep(0.4)
        check('Pause works', 'Paused' in row.inner_text())
        row.get_by_text('Resume').click(); time.sleep(0.3)
        page.locator('.insp-plan', has_text='Gutter clearing').get_by_text('Delete').click(); time.sleep(0.4)
        check('Delete removes the plan, keeps tickets already raised', 'Gutter clearing' not in page.inner_text('.modal-card') and len(planned(page)) == 2)
        page.evaluate("() => document.querySelector('.modal-card .icon-btn').click()"); time.sleep(0.3)
        page.evaluate("() => { window.__mockAuth.setUser(null); }"); time.sleep(0.4)
        switch_site(page, False, ['maintenancePlans', 'tickets'])
        login(page, 'sup1', 'supervisor'); open_tool(page, 'Planned maintenance')
        check('supervisor sees the plans but cannot change them', 'Geyser check' in page.inner_text('.modal-card') and page.get_by_text('New plan').count() == 0 and page.get_by_text('Pause').count() == 0)
        page.evaluate("() => document.querySelector('.modal-card .icon-btn').click()"); time.sleep(0.3)
        open_tool(page, 'Weekly summary')
        check('weekly summary loads metrics and the block breakdown', 'Reported this week' in page.inner_text('.modal-card') and 'Overdue by block' in page.inner_text('.modal-card'))
        b.close()

run_tests()
print(f"\n{sum(1 for _, ok in results if ok)} passed, {sum(1 for _, ok in results if not ok)} failed; page errors: {errors[:3]}")

if errors or not all(ok for _, ok in results):
    sys.exit(1)
