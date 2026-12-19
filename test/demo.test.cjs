'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {record} = require('../web/engine.js')
require('../web/traces.js')

test('all 20 native recordings match exactly, including failed offsets', () => {
  assert.equal(new Set(NATIVE_TRACES.map(r => r.input)).size, 20)
  for (const trace of NATIVE_TRACES) assert.deepEqual(record(trace.input), trace)
})

test('all 25,600 version / payload combinations with lowercase and uppercase hex', () => {
  for (let version = 0; version < 100; version++) {
    const prefix = 'v' + String(version).padStart(2, '0') + ':'
    for (let value = 0; value < 256; value++) {
      const hex = value.toString(16).padStart(2, '0')
      for (const suffix of [hex, hex.toUpperCase()]) {
        const parsed = record(prefix + suffix)
        assert.equal(parsed.accepted, true)
        assert.equal(parsed.steps[1].value, version)
        assert.equal(parsed.steps[3].value, value)
        assert.equal(parsed.steps.at(-1).next, 6)
      }
    }
  }
})

test('a failed pair leaves the original offset available, including for multibyte input', () => {
  const input = 'v12:ff'
  for (const [i, offset] of [0,1,1,3,4,4,6].entries()) {
    for (const text of [input.slice(0, i) + '水' + input.slice(i + 1), input.slice(0, i) + ' ']) {
      const {accepted, steps} = record(text)
      assert.equal(accepted, false)
      assert.deepEqual(steps.at(-1), {stage: steps.at(-1).stage, at: offset, next: null, value: null})
    }
  }
})

test('a successful prefix still requires the exact end of input', () => {
  for (const tail of [' ', '\n', '\0', 'x', '🍒']) {
    const {steps, accepted} = record('v02:Cd' + tail)
    assert.equal(accepted, false)
    assert.equal(steps.at(-1).stage, 'end')
    assert.equal(steps.at(-1).at, 6)
  }
})
