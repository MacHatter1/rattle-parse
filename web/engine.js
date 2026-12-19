'use strict'

// Browser model of the record in examples/consumer. Offsets count UTF-8 bytes.
function record(input) {
  const bytes = new TextEncoder().encode(input)
  const steps = []
  const digit = b => b >= 48 && b <= 57 ? b - 48 : null
  const hex = b => {
    if (b >= 65 && b <= 70) return b - 55
    if (b >= 97 && b <= 102) return b - 87
    return digit(b)
  }
  function step(stage, at, width, ok, value = null) {
    steps.push({stage, at, next: ok ? at + width : null, value: ok ? value : null})
    return ok
  }
  function pair(stage, at, number, base) {
    const a = number(bytes[at])
    const b = number(bytes[at + 1])
    return step(stage, at, 2, a !== null && b !== null, a * base + b)
  }
  const accepted = step('tag', 0, 1, bytes[0] === 118)
    && pair('digits2', 1, digit, 10)
    && step('byte', 3, 1, bytes[3] === 58)
    && pair('hex_byte', 4, hex, 16)
    && step('end', 6, 0, bytes.length === 6)
  return {input, steps, accepted}
}

if (typeof module !== 'undefined') module.exports = {record}
