import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'

const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
const buildId = (process.env.GITHUB_SHA ? process.env.GITHUB_SHA.slice(0, 7) + '-' : '') + stamp;

// Stamps every production build so a browser can tell when a newer version has been deployed:
// the id is baked into the app, into sw.js (so each deploy has its own cache) and into dist/version.json.
function buildStamp() {
  let admin = false;
  let outDir = 'dist';
  return {
    name: 'build-stamp',
    apply: 'build',
    configResolved(config) { admin = config.mode === 'admin'; outDir = path.resolve(config.root, config.build.outDir); },
    transformIndexHtml(html) {
      if (!admin) return html;
      return html.replaceAll('BIUST Maintenance & Facilities Log', 'BIUST Maintenance Administration')
        .replace(/<meta (name="description"|property="og:description").*?>/g, '')
        .replace('</head>', '<meta name="robots" content="noindex,nofollow">\n</head>');
    },
    closeBundle() {
      if (admin) {
        const manifestPath = path.join(outDir, 'manifest.json');
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        manifest.name = 'BIUST Maintenance Administration';
        manifest.short_name = 'BIUST Admin';
        fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
      } else {
        fs.writeFileSync(path.join(outDir, '_redirects'), '/admin / 302\n/manage / 302\n');
      }

      const swPath = path.join(outDir, 'sw.js');
      if (fs.existsSync(swPath)) fs.writeFileSync(swPath, fs.readFileSync(swPath, 'utf8').replaceAll('__BUILD_ID__', buildId));
      fs.writeFileSync(path.join(outDir, 'version.json'), JSON.stringify({ id: buildId, builtAt: new Date().toISOString() }));
    },
  };
}

export default defineConfig({
  plugins: [react(), buildStamp()],
  base: process.env.GITHUB_PAGES === 'true' ? '/Biust-Maintenance-Log/' : '/',
  define: { __BUILD_ID__: JSON.stringify(buildId) },
})
