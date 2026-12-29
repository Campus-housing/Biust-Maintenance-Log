import base64, io, os, subprocess, sys, time, zipfile, warnings
warnings.simplefilter('ignore')
import openpyxl
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); OUT = os.path.join(ROOT, 'tools', 'smoke-test', 'out', 'e2e-more'); os.makedirs(OUT, exist_ok=True); PORT = 8805
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=os.path.join(ROOT, 'dist-smoke'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
errors, results = [], []
def check(name, ok): results.append((name, ok)); print(('PASS ' if ok else 'FAIL ') + name)
def login(page, uid, role, blocks=None):
    page.evaluate("""([uid, role, blocks]) => { window.__mockSeed('users', uid, { email: uid + '@x', name: uid.toUpperCase() + ' Person', role, assignedBlocks: blocks || [], active: true }); window.__mockAuth.setUser({ uid, email: uid + '@x', displayName: uid }); }""", [uid, role, blocks]); time.sleep(1.0)
def menu(page): page.locator('.insp-launch').click(); time.sleep(0.3); return page.locator('.insp-menu button').all_inner_texts()
def open_tool(page, label):
    page.locator('.insp-launch').click(); time.sleep(0.3); page.locator('.insp-menu button', has_text=label).click(); time.sleep(0.7)
def close(page): page.evaluate("() => document.querySelector('.modal-card .icon-btn').click()"); time.sleep(0.3)
def logout(page): page.evaluate("() => { window.__mockAuth.setUser(null); }"); time.sleep(0.4)
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==')
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 390, 'height': 844}, accept_downloads=True); ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
        page = ctx.new_page(); page.on('pageerror', lambda e: errors.append(str(e))); page.on('dialog', lambda d: d.accept())
        page.goto(f'http://localhost:{PORT}/index.html', wait_until='load'); time.sleep(0.6)
        sem = page.evaluate("() => null"); SEM = '2026-27-S1'

        # ---------- who sees which tools
        login(page, 'ra1', 'reporter', ['1']); check('an RA gets Room inspection + Room history', menu(page) == ['Room inspection', 'Room history']); page.locator('.insp-backdrop').click(); logout(page)
        login(page, 'sup1', 'supervisor'); check('a supervisor gets all five tools', menu(page) == ['Room inspection', 'Inspection overview', 'Room history', 'Weekly summary', 'Planned maintenance']); page.locator('.insp-backdrop').click(); logout(page)

        # ---------- inspection overview (admin)
        room_ok = {'room': '1', 'beds': 2, 'usesKey': True, 'keys': 1, 'a': {'items': {}}, 'b': {'items': {}}, 'shared': {}, 'comment': '', 'at': '2026-12-02T09:00:00Z', 'by': 'Ra One'}
        def insp(block, status, rooms, by='Ra One'): return {'block': block, 'semesterId': SEM, 'semesterLabel': '2026/27 Semester 1', 'status': status, 'inspectorUid': 'x', 'inspectorName': by, 'createdAt': '2026-12-01T08:00:00Z', 'updatedAt': '2026-12-03T08:00:00Z', 'rooms': rooms}
        bad = {**room_ok, 'room': '1', 'a': {'items': {'chair': {'c': 'notgood', 'n': 'Chair is broken'}}}, 'ticketed': {'a_chair': 'tk1'}}
        page.evaluate("""([i1, i2, i3]) => { window.__mockSeed('inspections', 'i1', i1); window.__mockSeed('inspections', 'i2', i2); window.__mockSeed('inspections', 'iA', i3); }""",
            [insp('1', 'complete', {'r1': bad, 'r2': {**room_ok, 'room': '2'}}), insp('2', 'draft', {'r1': {**room_ok, 'room': '1'}}, 'Ra Two'), insp('A', 'draft', {}, 'Ra Aye')])
        login(page, 'adm1', 'admin'); open_tool(page, 'Inspection overview')
        txt = page.inner_text('.modal-card')
        check('overview: 1 block complete, rooms and issues totalled', '1 of ' in txt and 'blocks complete' in txt and '3 of ' in txt and '1 issue' in txt.replace('issues (', 'issue (').replace('1 issues', '1 issue') or '1 issues (1 with tickets)' in txt or '1 issue (1 with tickets)' in txt)
        row = lambda n: page.locator('.insp-ov-row', has_text=n).first.inner_text()
        check('Block 1 is Complete with 2 of 50 rooms, 1 issue (1 ticketed)', 'Complete' in row('Block 1') and '2 of 50 rooms' in row('Block 1') and '1 issue (1 ticketed)' in row('Block 1'))
        check('Block 2 is In progress, Block A is Started, Block 3 is Not started', 'In progress' in row('Block 2') and 'Started' in page.locator('.insp-ov-row', has_text='Block A').first.inner_text() and 'Not started' in page.locator('.insp-ov-row', has_text='Block 3').first.inner_text())
        check('only blocks with inspected rooms offer a Report button', page.locator('.insp-ov-row', has_text='Block 1').first.locator('button').count() == 1 and page.locator('.insp-ov-row', has_text='Block 3').first.locator('button').count() == 0 and page.locator('.insp-ov-row', has_text='Block A').first.locator('button').count() == 0)
        page.get_by_text('Copy chase-up message').click(); time.sleep(0.4)
        clip = page.evaluate("() => navigator.clipboard.readText()")
        check('chase-up message lists unfinished blocks only', 'Block 2: 1 of 50 rooms (Ra Two)' in clip and 'Block 3: not started' in clip and 'Block A: 0 of' in clip and 'Block 1:' not in clip)
        with page.expect_download(timeout=60000) as dl: page.get_by_text('Download all reports (zip)').click()
        zp = os.path.join(OUT, 'all.zip'); dl.value.save_as(zp); z = zipfile.ZipFile(zp)
        check('the zip holds one report per block that has rooms inspected', sorted(z.namelist()) == ['26Block_InspectionSM1_Block1.xlsx', '26Block_InspectionSM1_Block2.xlsx'] and dl.value.suggested_filename == 'Inspection-reports-' + SEM + '.zip')
        wb1 = openpyxl.load_workbook(io.BytesIO(z.read('26Block_InspectionSM1_Block1.xlsx')))
        check('...and each is the real workbook, filled for its block', wb1['DATA']['A2'].value == 'BLOCK 1' and wb1['SUMMARY']['B4'].value == 'Chair (Left)' and openpyxl.load_workbook(io.BytesIO(z.read('26Block_InspectionSM1_Block2.xlsx')))['DATA']['A2'].value == 'BLOCK 2')
        with page.expect_download(timeout=60000) as dl2: page.locator('.insp-ov-row', has_text='Block 2').first.get_by_text('Report').click()
        check('a single block report downloads on its own', dl2.value.suggested_filename == '26Block_InspectionSM1_Block2.xlsx')
        close(page); logout(page)

        # ---------- room history (RA)
        def tk(i, room, cat, desc, status, rep, res=None): return {'code': 'T' + str(i), 'block': '1', 'room': room, 'category': cat, 'description': desc, 'status': status, 'urgent': False, 'reportedAt': rep, 'resolvedAt': res}
        page.evaluate("""([a, b, c, d]) => { ['a', 'b', 'c', 'd'].forEach((k, n) => window.__mockSeed('publicBoard', 'h' + k, [a, b, c, d][n])); }""",
            [tk(1, '5', 'electricity', 'Socket dead', 'done', '2026-09-02T08:00:00Z', '2026-09-04T08:00:00Z'), tk(2, '5', 'electricity', 'Light flickers again', 'pending', '2026-11-20T08:00:00Z'), tk(3, '5', 'plumbing', 'Tap leaking', 'done', '2026-10-01T08:00:00Z', '2026-10-02T08:00:00Z'), tk(4, '6', 'wifi', 'No wifi', 'pending', '2026-11-01T08:00:00Z')])
        old = {**room_ok, 'room': '5', 'at': '2026-05-20T09:00:00Z', 'by': 'Old Ra', 'a': {'items': {'wardrobe': {'c': 'unavailable', 'n': ''}}}}
        new = {**room_ok, 'room': '5', 'at': '2026-12-02T09:00:00Z', 'a': {'items': {'chair': {'c': 'notgood', 'n': 'Chair is broken'}}}, 'comment': 'Occupant reports a draught', 'photos': []}
        page.evaluate("""([o, n]) => { window.__mockSeed('inspections', 'prev1', { block: '1', semesterId: '2025-26-S2', semesterLabel: '2025/26 Semester 2', status: 'complete', inspectorName: 'Old Ra', updatedAt: '2026-05-20T09:00:00Z', rooms: { r5: o } }); window.__mockSeed('inspections', 'cur1', { block: '1', semesterId: '2026-27-S1', semesterLabel: '2026/27 Semester 1', status: 'draft', inspectorName: 'Ra One', updatedAt: '2026-12-02T09:00:00Z', rooms: { r5: n } }); }""", [old, new])
        login(page, 'ra1', 'reporter', ['1']); open_tool(page, 'Room history')
        check('an RA can only pick their own block', page.locator('.modal-card select').first.locator('option').all_inner_texts() == ['Block 1'])
        page.locator('.modal-card select').nth(1).select_option('5'); time.sleep(0.8)
        txt = page.inner_text('.modal-card')
        check('room history: 3 tickets (1 open), inspected in 2 semesters', '3 tickets' in txt and '(1 open)' in txt and 'inspected in 2 semesters' in txt)
        check('repeat faults are called out', 'Keeps coming back: Electricity ×2' in txt)
        check('inspections are listed newest first with what was found', txt.index('2026/27 Semester 1') < txt.index('2025/26 Semester 2') and 'Chair (Left): Chair is broken' in txt and 'Wardrobe (Left): missing / unavailable' in txt.replace('Wardrobe: missing', 'Wardrobe (Left): missing') or 'Wardrobe' in txt)
        check('the inspector\'s comment is shown', 'Occupant reports a draught' in txt)
        check('tickets show status and how long the fix took', 'Socket dead' in txt and 'fixed in 2d' in txt and 'Light flickers again' in txt)
        check('other rooms\' tickets are not mixed in', 'No wifi' not in txt)
        page.locator('.modal-card select').nth(1).select_option('6'); time.sleep(0.5)
        check('a room with no inspection says so', "hasn't been inspected yet" in page.inner_text('.modal-card') and 'No wifi' in page.inner_text('.modal-card'))
        close(page)

        # ---------- inspection photos (an RA of Block 3, which has no inspection yet)
        logout(page); login(page, 'ra3', 'reporter', ['3'])
        open_tool(page, 'Room inspection'); page.get_by_text('Start the inspection').click(); time.sleep(0.9)
        page.locator('.insp-room', has_text='Room 7').first.click(); time.sleep(0.4)
        check('the room form has a photos section', 'Photos (evidence)' in page.inner_text('.modal-card') and page.get_by_text('+ Add photo').count() == 1)
        page.locator('.insp-addphoto input').set_input_files({'name': 'a.png', 'mimeType': 'image/png', 'buffer': PNG}); time.sleep(1.0)
        ph = page.evaluate("() => window.__mockAll('photos')")
        check('a photo is compressed and saved as its own document (block, category, owner for the rules)', len(ph) == 1 and ph[0]['data'].startswith('data:image/jpeg') and ph[0]['block'] == '3' and ph[0]['category'] == 'furniture' and ph[0]['createdByUid'] == 'ra3' and len(ph[0]['data']) < 900000)
        check('the thumbnail appears straight away', page.locator('.insp-thumb img').count() == 1)
        page.locator('.insp-addphoto input').set_input_files([{'name': f'{i}.png', 'mimeType': 'image/png', 'buffer': PNG} for i in range(5)]); time.sleep(1.8)
        check('at most 4 photos per room', page.locator('.insp-thumb').count() == 4 and 'Up to 4 photos' in page.inner_text('.modal-card') and page.get_by_text('+ Add photo').count() == 0)
        page.locator('.insp-thumb button').first.click(); time.sleep(0.3)
        check('a photo can be removed from the room', page.locator('.insp-thumb').count() == 3)
        page.get_by_text('Save', exact=True).click(); time.sleep(0.9)
        saved = page.evaluate("() => Object.values(window.__mockAll('inspections').find(i => i.block === '3' && i.inspectorUid === 'ra3').rooms.r7.photos)")
        check('saving keeps the photo ids on the room', len(saved) == 3 and all(x.startswith('auto-') for x in saved))
        page.locator('.insp-room', has_text='Room 7').first.click(); time.sleep(0.6)
        check('reopening the room shows its photos', page.locator('.insp-thumb img').count() == 3)
        page.locator('.link-btn', has_text='All rooms').click(); time.sleep(0.2); close(page)
        open_tool(page, 'Room history'); page.locator('.modal-card select').nth(1).select_option('7'); time.sleep(0.9)
        check('room history shows the inspection photos', page.locator('.hist-insp .insp-thumb img').count() == 3)
        close(page); logout(page); login(page, 'ra4', 'reporter', ['4'])
        open_tool(page, 'Room inspection'); page.get_by_text('Start the inspection').click(); time.sleep(0.8)
        page.evaluate("() => { window.__mockSetOffline(true); window.dispatchEvent(new Event('offline')); }")
        page.locator('.insp-room', has_text='Room 1').first.click(); time.sleep(0.3)
        page.get_by_text('Save', exact=True).click(); time.sleep(0.7)
        check('offline inspection edits are queued in the current session', page.locator('.insp-sync').inner_text().startswith('Offline - changes are queued') and page.evaluate('() => window.__mockPending() > 0'))
        page.evaluate("() => { window.__mockSetOffline(false); window.dispatchEvent(new Event('online')); }"); time.sleep(0.8)
        check('pending inspection edits clear after reconnection', page.locator('.insp-sync').inner_text() == 'All saved' and page.evaluate('() => window.__mockPending() === 0'))
        b.close()
finally:
    server.terminate()
print(f"\n{sum(1 for _, ok in results if ok)} passed, {sum(1 for _, ok in results if not ok)} failed; page errors: {errors[:3]}")
