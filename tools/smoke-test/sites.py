"""Serve the two Vite test builds at distinct origins using Playwright request interception."""
import os
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = "https://campus.test"
ADMIN = "https://administration.test"

def launch(p):
    return p.chromium.launch(channel=os.environ.get('PW_CHANNEL') or None)

def open_site(page, admin=False, path='/'):
    def local(route):
        url = urlsplit(route.request.url)
        if url.hostname not in ('campus.test', 'administration.test'):
            return route.abort()
        root = ROOT / ('dist-smoke-admin' if url.hostname == 'administration.test' else 'dist-smoke')
        asset = (root / url.path.lstrip('/')).resolve()
        if not asset.is_relative_to(root):
            return route.abort()
        if not asset.is_file():
            asset = root / 'index.html'
        types = {'.js':'application/javascript', '.css':'text/css', '.html':'text/html', '.woff2':'font/woff2', '.webp':'image/webp'}
        route.fulfill(path=asset, content_type=types.get(asset.suffix))
    if page.url == 'about:blank':
        page.route('**/*', local)
    page.set_default_timeout(8000)
    page.goto((ADMIN if admin else PUBLIC) + path)
    page.wait_for_selector('.auth-card, .public-nav')

def switch_site(page, admin, collections=()):
    # Only the Firestore fixture crosses sites. Authentication is local to each origin.
    data = page.evaluate("names => names.map(n => [n, window.__mockAll(n)])", list(collections))
    open_site(page, admin)
    page.evaluate("""rows => rows.forEach(([name, docs]) => docs.forEach(({id,...data}) => window.__mockSeed(name, id, data)))""", data)
