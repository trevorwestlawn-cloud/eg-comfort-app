import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  QUIZ, QUIZ_LENGTH_COPY, DIMENSIONS, HVAC_SHARE, MAX_BAND,
  answersFromIndexes, quizResult, estimateLoss, scoreDims, overallScore,
  SAMPLE_ANSWER_INDEXES, SAMPLE_RESULT,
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
  assert.deepEqual(r.estimate.band, [0.15, MAX_BAND])
  // $675/mo → $4,050 heating & cooling → at most $810; rounded down to $800.
  assert.equal(r.estimate.annualHigh, 800)
  assert.ok(r.estimate.annualHigh <= annualCap(r.home))
  assert.match(r.recs[0], /fit a pattern we often see with leaky ducts/)
})

test('typical homeowner: mid score, modest estimate from the bills entered', () => {
  const r = run(TYPICAL)
  assert.ok(r.overall >= 50 && r.overall < 70, `overall ${r.overall}`)
  // $220/mo × 12 × 0.5 = $1,320 → 10–15% = $132–$198 → shown as $100–$200
  assert.deepEqual([r.estimate.annualLow, r.estimate.annualHigh], [100, 200])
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

test('preview sample is a real, achievable quiz result: $250–$400/yr with all five dimensions', () => {
  assert.equal(SAMPLE_ANSWER_INDEXES.length, QUIZ.length)
  assert.deepEqual([SAMPLE_RESULT.estimate.annualLow, SAMPLE_RESULT.estimate.annualHigh], [250, 400])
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
