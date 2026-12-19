'use strict'
const $=id=>document.getElementById(id)
function element(tag,cls,content){
 const node=document.createElement(tag)
 if(cls)node.className=cls
 if(content!==undefined)node.textContent=String(content)
 return node
}
function evidence(current,reference){
 const tag=$('evidence')
 const state=!reference?'custom':JSON.stringify(current)===JSON.stringify(reference)?'matched':'mismatch'
 tag.dataset.state=state
 tag.textContent={custom:'Custom input · JS',matched:'Native result matched',mismatch:'Native results disagree'}[state]
}
$('import').onclick=()=>$('setup').showModal()
$('dismiss').onclick=()=>$('setup').close()
$('setup').addEventListener('click',event=>{
 if (event.target!==$('setup')) return
 const r=$('setup').getBoundingClientRect()
 if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$('setup').close()
})

const examples = [
  ['Valid', 'v07:Af'], ['Bad tag', 'x07:Af'], ['Short', 'v12:0'],
  ['Bad hex', 'v12:0g'], ['Trailing', 'v12:00!'], ['Empty', '']
]
const rules = [
  ['tag', 'Prefix', 'let start = tag(input, 0, b"v")?;', 'The first byte must be a lowercase v. A capital V would be a different tag.'],
  ['digits2', 'Version', 'let (version, sep) = digits2(input, start)?;', 'Read exactly two decimal digits. A leading zero is allowed. Both digits must match before the offset advances.'],
  ['byte', 'Separator', "let payload = byte(input, sep, b\':\')?;", 'Match a single colon before reading the payload. The separator is part of the record.'],
  ['hex_byte', 'Hex value', 'let (value, next) = hex_byte(input, payload)?;', 'Read two hexadecimal digits as one byte. Uppercase and lowercase letters A through F both work.'],
  ['end', 'End of input', 'end(input, next)?;', 'Require the offset to equal the input length. Even one trailing space makes the record invalid.']
]
const starts = [0, 1, 3, 4, 6]
const spans = [1, 2, 1, 2, 1]
const hexPair = n => n.toString(16).toUpperCase().padStart(2, '0')
let selection = -1

function inspect(index) {
  selection = index
  draw()
}
for (const [title, input] of examples) {
  const button = element('button', '', title)
  button.onclick = () => {
    $('record').value = input
    inspect(-1)
  }
  $('presets').append(button)
}
rules.forEach(([name, title], i) => {
  const tile = element('button', 'stage')
  const row = element('button', 'stage')
  row.append(element('b', '', i + 1), element('code', '', name), element('span', '', title), element('samp'))
  for (const button of [tile, row]) {
    button.dataset.index = i
    button.onclick = () => inspect(i)
  }
  $('strip').append(tile)
  $('chain').append(row)
})
$('record').oninput = () => inspect(-1)

function describeFailure(bytes, stage) {
  if (bytes.length <= starts[stage]) return 'Input ended before the ' + rules[stage][1].toLowerCase() + ' began.'
  if (stage === 4) return bytes.length === 7 ? 'One extra byte follows the record.' : (bytes.length - 6) + ' extra bytes follow the record.'
  if (stage === 0) return 'The record must start with the lowercase letter v.'
  if (stage === 2) return 'Expected a colon at byte offset 3.'
  const decimal = stage === 1
  const kind = decimal ? 'decimal' : 'hexadecimal'
  for (let i = starts[stage]; i < starts[stage] + 2; i++) {
    if (i >= bytes.length) return 'The second ' + kind + ' digit is missing. The first digit alone consumes nothing.'
    const ok = (decimal ? /^[0-9]$/ : /^[0-9a-f]$/i).test(String.fromCharCode(bytes[i]))
    if (!ok) return 'Byte ' + i + ' (0x' + hexPair(bytes[i]) + ') is not a ' + kind +
      ' digit. The pair fails together, leaving the offset at ' + starts[stage] + '.'
  }
}

function draw() {
  const input = $('record').value
  const result = record(input)
  const bytes = new TextEncoder().encode(input)
  const {accepted, steps} = result
  const last = steps.length - 1
  const index = selection < 0 ? (accepted ? 3 : last) : Math.min(selection, last)
  evidence(result, NATIVE_TRACES.find(r => r.input === input))
  $('length').textContent = bytes.length + (bytes.length === 1 ? ' byte' : ' bytes')
  ;[...$('presets').children].forEach((button, i) => {
    button.setAttribute('aria-pressed', input === examples[i][1])
  })
  rules.forEach(([name], i) => {
    const step = steps[i]
    const tile = $('strip').children[i]
    const row = $('chain').children[i]
    const failed = step?.next === null
    const note = !step ? 'Skipped' : failed ? step.at + ' → None' : step.at + ' → ' + step.next
    for (const button of [tile, row]) {
      button.disabled = !step
      button.classList.toggle('fail', failed)
      button.classList.toggle('skipped', !step)
      button.setAttribute('aria-pressed', i === index)
    }
    row.lastChild.textContent = note
    tile.replaceChildren()
    for (let k = starts[i]; k < starts[i] + spans[i]; k++) {
      const b = bytes[k]
      const text = i === 4 ? (b === undefined ? '∎' : '+' + (bytes.length - 6))
        : b === undefined ? '·' : b === 32 ? '␣' : b >= 33 && b < 127 ? String.fromCharCode(b) : '◊'
      const label = i === 4 ? (b === undefined ? 'END' : 'extra') : b === undefined ? '–' : hexPair(b)
      const cell = element('span', i === 4 ? 'cell end' : 'cell')
      cell.append(element('strong', '', text), element('b', '', label))
      tile.append(cell)
    }
    tile.append(element('span', 'sr', ' ' + name + ', ' + note))
  })
  $('badge').classList.toggle('failed', !accepted)
  $('badge').textContent = accepted ? '✓ Accepted' : '× Rejected'
  $('verdict').textContent = accepted ? 'Some((' + steps[1].value + ', ' + steps[3].value + '))' :
    'None · offset ' + steps[last].at
  const step = steps[index]
  const failed = step.next === null
  $('number').textContent = 'Rule ' + (index + 1) + ' / 5'
  $('selected').textContent = step.stage
  $('moved').textContent = failed ? 'Stopped at ' + step.at : step.at + ' → ' + step.next
  $('why').textContent = failed ? describeFailure(bytes, index) :
    (index === 3 ? '0x' + hexPair(step.value) + ' equals ' + step.value + ' in decimal. ' : '') + rules[index][3]
  $('code').textContent = rules[index][2]
  $('stepresult').classList.toggle('failed', failed)
  $('stepresult').textContent = failed ? 'None · no bytes consumed' :
    step.value === null ? (index === 4 ? 'Some(6) · record complete' : 'Some(' + step.next + ') · next offset') :
    'Some((' + step.value + ', ' + step.next + ')) · value and next offset'
  const next = index === last ? 0 : index + 1
  $('step').replaceChildren(document.createTextNode(next ? 'Next rule' : 'First rule'), element('span', '', next ? '→' : '↺'))
  $('step').lastChild.setAttribute('aria-hidden', 'true')
  $('step').disabled = last === 0
  $('step').onclick = () => inspect(next)
}
draw()
