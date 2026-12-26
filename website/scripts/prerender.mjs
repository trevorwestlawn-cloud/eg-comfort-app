// Bakes the rendered React pages into static HTML so search engines see the
// full content without running JavaScript: dist/index.html (homepage),
// dist/home-efficiency-score.html and dist/las-vegas.html (Vercel's cleanUrls
// serves them at /home-efficiency-score and /las-vegas). All start from the
// built index.html.
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PAGES, pageHead, partnerFallback } from '../src/lib/pages.js'
import { NV_LIVE } from '../src/lib/market.js'
import { loadEnv } from 'vite'

const root = fileURLToPath(new URL('..', import.meta.url))
const { render } = await import(`${root}dist-ssr/entry-server.js`)
const template = readFileSync(`${root}dist/index.html`, 'utf8')
const marker = '<div id="root"></div>'
if (!template.includes(marker)) throw new Error('prerender: #root marker not found')
for (const [key, page] of Object.entries(PAGES)) {
  let html = pageHead(template, key).replace(marker, `<div id="root">${render(key)}</div>`)
  // Until Nevada is live, its pages carry this reminder near the footer (see
  // public/las-vegas/); once live they show the license line instead.
  if (page.market === 'NV' && !NV_LIVE) {
    if (!html.includes('<footer')) throw new Error(`prerender: no <footer> in ${page.file}`)
    html = html.replace('<footer', '<!-- OWNER-APPROVAL: Nevada contractor license number to display --><footer')
  }
  writeFileSync(`${root}dist/${page.file}`, html)
  console.log(`prerender: wrote dist/${page.file}`)
}

// The /hvac-partners form (a static page Vite copies as-is) falls back to
// Formspree when /api/lead fails, like the homeowner form. It reads the
// endpoint from data-fallback on the form; write the same
// VITE_FORMSPREE_ENDPOINT the homeowner form gets (Vite env files or the
// build environment) into the built copy. Not set: stays empty, and the page
// asks visitors to call or email when /api/lead fails.
const env = loadEnv('production', root, 'VITE_')
const partners = `${root}dist/hvac-partners.html`
writeFileSync(partners, partnerFallback(readFileSync(partners, 'utf8'), env.VITE_FORMSPREE_ENDPOINT))
console.log(`prerender: hvac-partners fallback ${env.VITE_FORMSPREE_ENDPOINT ? 'set' : 'not set'}`)

rmSync(`${root}dist-ssr`, { recursive: true, force: true })
