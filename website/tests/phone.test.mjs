import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { digitsOf, formats, currentDigits, siteFiles } from '../scripts/set-phone.mjs'
import { PHONE_DISPLAY, PHONE_TEL } from '../src/lib/business.js'

test('business.js display and tel agree', () => {
  assert.equal(formats(currentDigits()).display, PHONE_DISPLAY)
  assert.equal(formats(currentDigits()).tel, PHONE_TEL)
})

test('every phone number on the static pages is the business number', () => {
  const f = formats(currentDigits())
  const phoneLike = /(?:\+1|1-)?\(?\b[2-9]\d{2}\)?[ .-]?\d{3}[ .-]?\d{4}\b/g
  for (const file of siteFiles()) {
    // llms.txt ends with the Nevada section, which carries the Nevada number.
    // The 404 page lists both numbers (generated from business.js); the
    // Nevada one is checked in nevada.test.mjs.
    const text = readFileSync(file, 'utf8').replace(/google[0-9a-f]+\.html/g, '').split('\n## Nevada')[0]
      .replace(/ · Las Vegas Valley <a href="tel:[^"]+">[^<]+<\/a>(?=<\/p><!--\/404:phones-->)/, '')
      // The footer's Locations column lists both markets with their phones, and
      // shared pages carry the Nevada phone for site.js (both from business.js).
      .replace(/<nav class="fcol fcol-locs"[\s\S]*?<\/nav>/, '')
      .replace(/ data-nv-tel="[^"]*" data-nv-phone="[^"]*"/, '')
    for (const m of text.match(phoneLike) || []) {
      const d = m.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
      assert.equal(d, currentDigits(), `${file}: unexpected number ${m}`)
    }
    assert.ok(!text.includes('863-6262') || f.display.includes('863-6262'))
  }
})

test('the homepage source has no hard-coded phone number', () => {
  const src = readFileSync(new URL('../src/EGComfortWebsite.jsx', import.meta.url), 'utf8')
  assert.ok(!src.includes(PHONE_DISPLAY) && !src.includes(PHONE_TEL.slice(2)))
})

test('digitsOf accepts common formats and rejects bad ones', () => {
  for (const ok of ['(214) 555-0123', '214-555-0123', '+1 214 555 0123', '12145550123', '214.555.0123']) assert.equal(digitsOf(ok), '2145550123')
  for (const bad of ['555-0123', '(014) 555-0123', '214555012', 'abc']) assert.throws(() => digitsOf(bad))
})
