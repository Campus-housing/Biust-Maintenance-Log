"""Run against both builds from npm run build:smoke. No live accounts or writes."""
from playwright.sync_api import sync_playwright
from sites import open_site, launch
from pathlib import Path

OUT = Path(__file__).parent / 'out'
OUT.mkdir(exist_ok=True)
sizes = [(1440,900),(1024,768),(900,820),(768,1024),(390,844),(320,780)]
roles = [('student','student'), ('reporter','resident-assistant'), ('maintainer','maintainer'), ('supervisor','supervisor'), ('admin','')]
errors = []

def layouts(page, name):
    for w,h in sizes:
        page.set_viewport_size({'width': w, 'height': h})
        page.evaluate("() => document.fonts.ready")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (name,w,'overflow')
        if w in (1440,390):
            page.screenshot(path=str(OUT / f'{name}-{w}.png'), animations='disabled')
    print('PASS',name,'six viewport sizes')

def seed(page, role):
    page.evaluate("""role => {
      const user = {role, active:true, name:'Kabo Molefe', assignedBlocks:['BPC'], email:role+'@example.test', specialty:'plumbing'};
      window.__mockSeed('users',role,user);
      window.__mockAuth.register(user.email, 'Example1!',role);
      const ticket={block:'BPC',room:'22',category:'plumbing',description:'Leaking tap in kitchenette',urgent:true,code:'BPC-22-TEST',reportedByUid:'reporter',reportedAt:new Date().toISOString(),status:'pending'};
      window.__mockSeed('tickets','job',ticket);
      window.__mockSeed('publicBoard','job',ticket);
      window.__mockSeed('submissions','request',{...ticket,submittedByUid:'student',submittedAt:ticket.reportedAt,reviewedAt:ticket.reportedAt,status:'accepted',linkedTicketId:'job'});
    }""", role)

def login(page,role):
    page.get_by_placeholder('Email',exact=True).fill(role+'@example.test')
    page.get_by_placeholder('Password',exact=True).fill('Example1!')
    page.locator('.auth-card .submit-btn').click()

with sync_playwright() as p:
    browser = launch(p)
    print('Chrome',browser.version)
    page = browser.new_page(service_workers='block', has_touch=True)
    page.on('pageerror',lambda err:errors.append(str(err)))
    for kind, path in roles:
        admin = kind=='admin'
        open_site(page, admin, '/'+path)
        assert page.locator('.auth-card').count() == 1
        if admin:
            assert not page.locator('.public-nav, .back-link, .auth-bottom, .staff-links').count()
            layouts(page, 'admin-login')
        seed(page,kind)
        login(page,kind)
        page.locator('.page-header').wait_for()
        layouts(page, kind)
        assert bool(page.locator('button',has_text='Manage').count()) == admin
        if admin:
            page.locator('.identity-card button',has_text='Manage').tap()
            page.locator('#accounts').wait_for()
            layouts(page,'manage')
            page.locator('#account-filter').fill('does not exist')
            page.get_by_text('No matching accounts.').wait_for()
        if kind=='student':
            page.locator('.student-report summary').tap()
            page.get_by_text('Accepted for maintenance').first.wait_for()
            page.evaluate("window.__mockSeed('publicBoard','job',{status:'done',resolvedAt:new Date().toISOString()})")
            page.locator('.timeline').get_by_text('Done').wait_for()
            print('PASS student status updates without reload')
        if kind=='reporter':
            assert page.locator('.identity-card button',has_text='Inbox').count()
            assert page.locator('.ticket-card').count()
        if kind in ('maintainer','supervisor'):
            page.locator('#searchInput').fill('kitchenette')
            page.locator('.ticket-card').first.click()
            page.locator('.modal-card').wait_for()
            assert bool(page.locator('.status-opt-btn').count()) == (kind=='maintainer')
            if kind=='maintainer':
                page.locator('.status-opt-btn',has_text='In progress').click()
                assert page.evaluate("window.__mockGet('tickets','job').status")=='pending'
                page.locator('.confirm-ok').click()
                page.wait_for_function("window.__mockGet('tickets','job').status==='in_progress'")
                print('PASS maintainer confirmation')
    for admin,role in [(True,'student'),(True,'maintainer'),(False,'admin')]:
        open_site(page,admin,'/' if admin else '/staff')
        seed(page,role)
        login(page,role)
        page.locator('.form-error').wait_for()
        assert not page.locator('.admin-page,.page-header').count()
        page.evaluate("role=>window.__mockAuth.setUser({uid:role,email:role+'@example.test'})",role)
        page.wait_for_function("window.__mockAuth.signedOut()")
        assert not page.locator('.admin-page,.page-header').count()
        print('PASS refused',role,'on',page.url)
    page.add_init_script("window.__boardFixture = 'loading'")
    open_site(page,False,'/admin')
    page.get_by_text('Connecting',exact=True).wait_for()
    page.evaluate("window.__setBoardFixture('error')")
    page.get_by_text('Retry',exact=True).wait_for()
    page.evaluate("window.__boardFixture = null")
    page.get_by_text('Retry',exact=True).click()
    print('PASS loading, failed subscription and retry')
    assert not page.locator('.auth-card').count()
    page.locator('.empty-card').wait_for()
    page.evaluate("window.__mockSetOffline(true)")
    page.locator('.offline').wait_for()
    page.evaluate("window.__mockSetOffline(false)")
    page.locator('.offline').wait_for(state='detached')
    page.emulate_media(reduced_motion='reduce',color_scheme='dark')
    page.locator('.theme-button').click()
    page.get_by_role('button',name='Next campus photo').tap()
    page.get_by_text('Residence courtyard').wait_for()
    page.get_by_role('button',name='Report an issue',exact=True).first.tap()
    page.locator('.report-dialog .submit-btn').tap()
    page.locator('.report-dialog [role=alert]').wait_for()
    page.keyboard.press('Escape')
    page.locator('.report-dialog').wait_for(state='detached')
    print('PASS public-only route, offline status, touch navigation, error, escape')
    assert not errors,errors
    browser.close()
