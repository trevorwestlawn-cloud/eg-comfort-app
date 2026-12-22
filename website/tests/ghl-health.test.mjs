import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ghlHealth } from '../api/ghl-health.js'

const env = { GHL_TOKEN: 'secret-token-value', GHL_LOCATION_ID: 'loc123', GHL_NOTIFY_WORKFLOW_ID: 'wf1', FORMSPREE_ENDPOINT: 'https://formspree.io/f/x' }
const resp = (status, json) => ({ status, ok: status < 300, json: async () => json })
const fake = routes => {
  const calls = []
  const f = async (url, opts) => { calls.push({ url, opts }); for (const [k, v] of routes) if (url.includes(k)) return v; return resp(404, {}) }
  f.calls = calls
  return f
}

test('all good: contacts ok, workflow published', async () => {
  const f = fake([['/contacts/', resp(200, { contacts: [] })], ['/workflows/', resp(200, { workflows: [{ id: 'wf1', status: 'published' }] })]])
  const r = await ghlHealth(env, f)
  assert.equal(r.ok, true); assert.equal(r.contacts, 'ok'); assert.equal(r.workflow, 'ok'); assert.equal(r.email, true)
  assert.ok(f.calls.every(c => !c.opts.method || c.opts.method === 'GET'), 'read-only')
  assert.equal(f.calls[0].opts.headers.Version, '2021-07-28')
})

test('never echoes the token or ids', async () => {
  const f = fake([['/contacts/', resp(401, {})], ['/workflows/', resp(200, { workflows: [] })]])
  const s = JSON.stringify(await ghlHealth(env, f))
  for (const v of ['secret-token-value', 'loc123', 'wf1']) assert.ok(!s.includes(v))
})

test('bad token reports HTTP status', async () => {
  const r = await ghlHealth(env, fake([['/contacts/', resp(401, {})], ['/workflows/', resp(401, {})]]))
  assert.equal(r.ok, false); assert.equal(r.contacts, 'failed (HTTP 401)'); assert.match(r.workflow, /unknown/)
})

test('workflow draft or missing', async () => {
  let r = await ghlHealth(env, fake([['/contacts/', resp(200, {})], ['/workflows/', resp(200, { workflows: [{ id: 'wf1', status: 'draft' }] })]]))
  assert.equal(r.workflow, 'found but draft'); assert.equal(r.ok, false)
  r = await ghlHealth(env, fake([['/contacts/', resp(200, {})], ['/workflows/', resp(200, { workflows: [{ id: 'other' }] })]]))
  assert.equal(r.workflow, 'not found')
})

test('missing scope for workflows still passes on contacts', async () => {
  const r = await ghlHealth(env, fake([['/contacts/', resp(200, {})], ['/workflows/', resp(403, {})]]))
  assert.equal(r.ok, true)
})

test('nothing configured: no network calls', async () => {
  const f = fake([])
  const r = await ghlHealth({}, f)
  assert.equal(r.ok, false); assert.equal(f.calls.length, 0); assert.equal(r.env.GHL_TOKEN, false)
})
