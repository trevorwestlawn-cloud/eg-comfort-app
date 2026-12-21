// Bakes the rendered homepage HTML into dist/index.html so search engines
// see the full page content without running JavaScript.
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const { render } = await import(`${root}dist-ssr/entry-server.js`)
const file = `${root}dist/index.html`
const html = readFileSync(file, 'utf8')
const marker = '<div id="root"></div>'
if (!html.includes(marker)) throw new Error('prerender: #root marker not found')
writeFileSync(file, html.replace(marker, `<div id="root">${render()}</div>`))
rmSync(`${root}dist-ssr`, { recursive: true, force: true })
console.log('prerender: wrote dist/index.html')
