import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  QUIZ, QUIZ_LENGTH_COPY, DIMENSIONS, HVAC_SHARE, MAX_BAND,
  answersFromIndexes, quizResult, estimateLoss, scoreDims, overallScore,
  SAMPLE_ANSWER_INDEXES, SAMPLE_RESULT, wasteBand, rangeLabel, recommendations,
} from '../src/lib/quiz.js'

const run = indexes => quizResult(answersFromIndexes(indexes))
const BEST = [3, 3, 4, 0, 0, 0, 0, 0]     // big home, top bills, best comfort/age/sealing answers
const WORST = [3, 3, 4, 3, 3, 3, 2, 2]    // same bills, worst answer to every scored question
const TYPICAL = [1, 1, 2, 1, 1, 1, 1, 2]  // 1,500–2,500 sq ft, $150 elec, $70 gas, never sealed

const annualCap = home => ((home.elecBill || 0) + (home.gasBill || 0)) * 12 * HVAC_SHARE * MAX_BAND

// Every combination of answers (4·5·6·4·4·4·4·4 = 122,880).
function* allCombos(q = 0, acc = []) {
  if (q === QUIZ.length) { yield acc; return }
  for (let i = 0; i < QUIZ[q].opts.length; i++) yield* allCombos(q + 1, [...acc, i])
}

test('quiz is 8 questions and the length copy says so', () => {
  assert.equal(QUIZ.length, 8)
  assert.equal(QUIZ_LENGTH_COPY, '8 questions, about 1 minute')
})

test('best case: the best answer to every question scores 100 on all five dimensions', () => {
  const r = run(BEST)
  for (const k of DIMENSIONS) assert.equal(r.dims[k], 100, k)
  assert.equal(r.overall, 100)
  // Regression: the old min-against-70 logic capped every dimension at 70.
  assert.notEqual(r.overall, 70)
  assert.deepEqual(r.estimate.band, [0.03, 0.05])
  assert.match(r.recs[0], /don't point to a big duct problem/)
})

test('worst case: the worst answers score near the floor and use the top band (≤ 20%)', () => {
  const r = run(WORST)
  assert.ok(r.overall <= 30, `overall ${r.overall}`)
  for (const k of DIMENSIONS) assert.ok(r.dims[k] <= 30, `${k}=${r.dims[k]}`)
  assert.deepEqual(r.estimate.band, [0.08, MAX_BAND])
  // $425 electric → $2,550 → at most $510, shown $500; $250 gas → $1,500 → $300. Total $800.
  assert.equal(r.estimate.annualHigh, 800)
  assert.ok(r.estimate.annualHigh <= annualCap(r.home))
  assert.match(r.recs[0], /fit a pattern we often see with leaky ducts/)
})

test('typical homeowner: mid score, modest estimate from the bills entered', () => {
  const r = run(TYPICAL)
  assert.ok(r.overall >= 50 && r.overall < 70, `overall ${r.overall}`)
  // 10–15% per fuel: $150 electric → $900 → $90–$150; $70 gas → $420 → $40–$60.
  assert.deepEqual([r.estimate.annualLow, r.estimate.annualHigh], [130, 210])
  assert.deepEqual(r.estimate.elec, [90, 150])
  assert.deepEqual(r.estimate.gas, [40, 60])
  assert.ok(r.estimate.annualHigh <= annualCap(r.home))
})

test('scores ignore home size: no square-footage floor on the estimate', () => {
  const small = run([0, 0, 0, 3, 3, 3, 2, 2]) // under 1,500 sq ft, $75 electric, all-electric
  const huge = run([3, 0, 0, 3, 3, 3, 2, 2])  // over 4,000 sq ft, same bills
  assert.deepEqual(small.estimate, huge.estimate)
  // $75/mo all-electric: $450/yr heating & cooling, so never more than $90/yr.
  assert.ok(huge.estimate.annualHigh <= 90, `${huge.estimate.annualHigh}`)
})

test('no bill entered: no dollar estimate', () => {
  const notSureElec = QUIZ[1].opts.findIndex(o => o.label === 'Not sure')
  const notSureGas = QUIZ[2].opts.findIndex(o => o.label === 'Not sure')
  assert.ok(notSureElec >= 0 && notSureGas >= 0)
  const r = run([1, notSureElec, notSureGas, 2, 2, 2, 2, 2])
  assert.equal(r.estimate, null)
  assert.equal(estimateLoss({ elecBill: null, gasBill: null }, 50), null)
  assert.equal(estimateLoss({ elecBill: 0, gasBill: 0 }, 50), null)
  assert.ok(r.overall > 0)
})

test('gas + electric: split into electric and gas parts that stay under the cap', () => {
  const r = run([2, 2, 3, 2, 2, 2, 2, 2]) // $275 electric + $150 gas
  assert.ok(r.estimate.elec && r.estimate.gas)
  assert.ok(r.estimate.elec[1] > r.estimate.gas[1], 'electric is the larger share here')
  assert.ok(r.estimate.elec[1] <= 275 * 12 * HVAC_SHARE * MAX_BAND)
  assert.ok(r.estimate.gas[1] <= 150 * 12 * HVAC_SHARE * MAX_BAND)
})

test('all-electric: no gas split, estimate from the electric bill only', () => {
  const r = run([2, 3, 0, 2, 2, 2, 2, 2]) // $425 electric, all-electric
  assert.equal(r.home.gasBill, 0)
  assert.equal(r.estimate.gas, null)
  assert.equal(r.estimate.elec, null)
  assert.ok(r.estimate.annualHigh <= 425 * 12 * HVAC_SHARE * MAX_BAND)
})

test('every possible answer combination: estimate ≤ 20% × 50% of annual bills, low ≤ high, scores 0–100', () => {
  let n = 0, maxHigh = 0
  for (const combo of allCombos()) {
    const r = run(combo)
    n++
    assert.ok(r.overall >= 0 && r.overall <= 100)
    for (const k of DIMENSIONS) assert.ok(r.dims[k] >= 0 && r.dims[k] <= 100)
    if (!r.estimate) {
      assert.ok(!((r.home.elecBill || 0) + (r.home.gasBill || 0)))
      continue
    }
    const cap = annualCap(r.home)
    assert.ok(r.estimate.annualHigh <= cap, `${combo}: ${r.estimate.annualHigh} > ${cap}`)
    assert.ok(r.estimate.annualLow <= r.estimate.annualHigh, `${combo}`)
    assert.ok(r.estimate.annualLow >= 0)
    maxHigh = Math.max(maxHigh, r.estimate.annualHigh)
  }
  assert.equal(n, 122880)
  assert.ok(maxHigh <= 810, `max ${maxHigh}`)
})

test('preview sample is a real, achievable quiz result with all five dimensions', () => {
  assert.equal(SAMPLE_ANSWER_INDEXES.length, QUIZ.length)
  for (const k of DIMENSIONS) assert.equal(typeof SAMPLE_RESULT.dims[k], 'number', k)
  assert.equal(SAMPLE_RESULT.overall, overallScore(scoreDims(answersFromIndexes(SAMPLE_ANSWER_INDEXES))))
  assert.ok(SAMPLE_RESULT.estimate.annualHigh <= annualCap(SAMPLE_RESULT.home))
})

test('electric and gas parts always add up to the displayed total', () => {
  for (const elecBill of [40, 120, 250, 400]) for (const gasBill of [20, 60, 150]) for (const overall of [0, 23, 45, 58, 70, 100]) {
    const e = estimateLoss({ elecBill, gasBill }, overall)
    assert.equal(e.elec[0] + e.gas[0], e.annualLow, `low ${elecBill}/${gasBill}/${overall}`)
    assert.equal(e.elec[1] + e.gas[1], e.annualHigh, `high ${elecBill}/${gasBill}/${overall}`)
    assert.ok(e.gas[0] >= 0 && e.elec[0] >= 0)
  }
})

// Regression (Dec 22 review): the old split could show "$10–$0" or "$50–$50".
test('electric/gas split: no negative, reversed or collapsed ends, for every bill and score', () => {
  const elecs = QUIZ[1].opts.map(o => o.home.elecBill).filter(Boolean)
  const gases = QUIZ[2].opts.map(o => o.home.gasBill).filter(Boolean)
  for (const elecBill of elecs) for (const gasBill of gases) for (let overall = 0; overall <= 100; overall++) {
    const e = estimateLoss({ elecBill, gasBill }, overall)
    for (const [name, part, bill] of [['elec', e.elec, elecBill], ['gas', e.gas, gasBill]]) {
      const at = `${name} ${elecBill}/${gasBill}/${overall}: ${part}`
      assert.ok(part[0] >= 0 && part[0] <= part[1], at)
      assert.ok(part[1] <= bill * 12 * HVAC_SHARE * MAX_BAND, at)
      assert.ok(part[1] > 0, at)
    }
  }
})

test('electric $150 + gas $25, mid score: a sane gas line', () => {
  const r = run([1, 1, 1, 1, 1, 1, 1, 2])
  assert.ok(r.overall >= 50 && r.overall < 70, `overall ${r.overall}`)
  assert.deepEqual(r.estimate.elec, [90, 150])
  assert.deepEqual(r.estimate.gas, [10, 20])
  assert.equal(rangeLabel(r.estimate.gas), '$10–$20/yr')
})

test('equal ends render as "about $X/yr"', () => {
  assert.equal(rangeLabel([50, 50]), 'about $50/yr')
  assert.equal(rangeLabel([1000, 1500]), '$1,000–$1,500/yr')
})

test('score bands: the lowest band is 8% to 20%, bands never overlap downward', () => {
  assert.deepEqual(wasteBand(0), [0.08, MAX_BAND])
  assert.deepEqual(wasteBand(49), [0.08, MAX_BAND])
  assert.deepEqual(wasteBand(50), [0.10, 0.15])
  assert.deepEqual(wasteBand(85), [0.03, 0.05])
  for (let s = 0; s < 100; s++) assert.ok(wasteBand(s)[1] >= wasteBand(s + 1)[1], `${s}`)
})

test('cleaning is suggested only for noticeable or significant dust', () => {
  const dustIdx = QUIZ.findIndex(q => /dust/i.test(q.q))
  const recsFor = i => { const a = [...TYPICAL]; a[dustIdx] = i; return run(a).recs.join(' ') }
  assert.doesNotMatch(recsFor(0), /cleaning/i)
  assert.doesNotMatch(recsFor(1), /cleaning/i)
  assert.match(recsFor(2), /Duct cleaning, only if your photos show it's needed\. Most homes just need sealing\./)
  assert.match(recsFor(3), /Duct cleaning, only if/)
  assert.ok(recommendations({ airflow: 90, comfort: 90, air: 10, hvac: 90 }).every(r => !/cleaning/i.test(r)))
})

test('typical answers do not reproduce the sample card', () => {
  // The most common scored answers (one or two rooms off, bills a bit high,
  // some dust, 10–20-year ducts, sealing never or not sure), any home and bills.
  for (const seal of [2, 3]) for (const dust of [1, 2]) {
    const r = run([1, 1, 2, 1, 1, dust, 1, seal])
    assert.notDeepEqual(r.dims, SAMPLE_RESULT.dims, `dust ${dust} seal ${seal}`)
  }
})

// The quiz component (ScoreTool in src/EGComfortWebsite.jsx): Back control.
// Behaviour checked in a browser (Playwright) too; this keeps the wiring.
test('quiz: Back button from question 2 on, keeps the earlier answer marked', async () => {
  const { readFileSync } = await import('node:fs')
  const src = readFileSync(new URL('../src/EGComfortWebsite.jsx', import.meta.url), 'utf8')
  const tool = src.slice(src.indexOf('function ScoreTool'), src.indexOf('{/* RESULT */}'))
  assert.match(tool, /\{step > 1 && \(\n\s+<button type="button" onClick=\{\(\) => go\(step - 1\)\}/, 'hidden on question 1, a real <button>')
  assert.match(tool, /← Back<span className="sr-only"> to question \{step - 1\}<\/span>/)
  assert.match(tool, /const picked = answers\[qIdx\] === opt;/)
  assert.match(tool, /aria-pressed=\{picked\}/, 'the earlier answer is exposed as pressed')
  // Answering only replaces the current question's answer, so going back and
  // forward keeps the others.
  assert.match(tool, /const next = answers\.map\(\(a, i\) => \(i === qIdx \? opt : a\)\);/)
})
