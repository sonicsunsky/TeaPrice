import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEAS } from '../src/data/teas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const SITE_URL = process.env.SITE_URL || 'https://sonicsunsky.github.io/TeaPrice';
const TODAY = new Date().toISOString().split('T')[0];

const urls = [
  { loc: `${SITE_URL}/`, priority: '1.0', changefreq: 'weekly' },
  { loc: `${SITE_URL}/en/`, priority: '0.95', changefreq: 'weekly' },
  { loc: `${SITE_URL}/zh/`, priority: '0.95', changefreq: 'weekly' },
  ...TEAS.map((tea) => ({
    loc: `${SITE_URL}/?tea=${tea.id}`,
    priority: '0.8',
    changefreq: 'monthly',
  })),
];

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${TODAY}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>
`;

fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf-8');

// Add .nojekyll for GitHub Pages and 404.html fallback for clean SPA routing
fs.writeFileSync(path.join(DIST_DIR, '.nojekyll'), '', 'utf-8');
const indexHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf-8');
fs.writeFileSync(path.join(DIST_DIR, '404.html'), indexHtml, 'utf-8');

console.log(`Post-build SEO generated sitemap.xml (${urls.length} URLs), 404.html, and .nojekyll in dist/`);
