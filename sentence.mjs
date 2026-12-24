// Sentence cloze masking and headword highlighting for example-based study.

const IRREGULAR = {
  be: ['am', 'is', 'are', 'was', 'were', 'been', 'being'],
  arise: ['arose', 'arisen'],
  bear: ['bore', 'borne', 'born'],
  become: ['became'],
  begin: ['began', 'begun'],
  bind: ['bound'],
  break: ['broke', 'broken'],
  bring: ['brought'],
  build: ['built'],
  buy: ['bought'],
  catch: ['caught'],
  choose: ['chose', 'chosen'],
  come: ['came'],
  cost: ['cost'],
  cut: ['cut'],
  deal: ['dealt'],
  do: ['did', 'done', 'does'],
  draw: ['drew', 'drawn'],
  drive: ['drove', 'driven'],
  fall: ['fell', 'fallen'],
  feel: ['felt'],
  find: ['found'],
  fly: ['flew', 'flown'],
  forbid: ['forbade', 'forbidden'],
  forget: ['forgot', 'forgotten'],
  forgive: ['forgave', 'forgiven'],
  freeze: ['froze', 'frozen'],
  get: ['got', 'gotten'],
  give: ['gave', 'given'],
  go: ['went', 'gone', 'goes'],
  grow: ['grew', 'grown'],
  hang: ['hung'],
  have: ['has', 'had', 'having'],
  hear: ['heard'],
  hide: ['hid', 'hidden'],
  hold: ['held'],
  keep: ['kept'],
  know: ['knew', 'known'],
  lay: ['laid'],
  lead: ['led'],
  leave: ['left'],
  lend: ['lent'],
  let: ['let'],
  lie: ['lay', 'lain', 'lying'],
  lose: ['lost'],
  make: ['made'],
  mean: ['meant'],
  meet: ['met'],
  oversee: ['oversaw', 'overseen'],
  pay: ['paid'],
  put: ['put'],
  read: ['read'],
  rise: ['rose', 'risen'],
  run: ['ran'],
  say: ['said'],
  see: ['saw', 'seen'],
  seek: ['sought'],
  sell: ['sold'],
  send: ['sent'],
  set: ['set'],
  shake: ['shook', 'shaken'],
  show: ['shown', 'showed'],
  shrink: ['shrank', 'shrunk'],
  shut: ['shut'],
  sink: ['sank', 'sunk'],
  sit: ['sat'],
  slide: ['slid'],
  speak: ['spoke', 'spoken'],
  spend: ['spent'],
  split: ['split'],
  spread: ['spread'],
  stand: ['stood'],
  stick: ['stuck'],
  strike: ['struck'],
  swear: ['swore', 'sworn'],
  sweep: ['swept'],
  take: ['took', 'taken'],
  teach: ['taught'],
  tear: ['tore', 'torn'],
  tell: ['told'],
  think: ['thought'],
  throw: ['threw', 'thrown'],
  undergo: ['underwent', 'undergone'],
  understand: ['understood'],
  undertake: ['undertook', 'undertaken'],
  wear: ['wore', 'worn'],
  win: ['won'],
  withdraw: ['withdrew', 'withdrawn'],
  write: ['wrote', 'written']
}

const PLACEHOLDERS = new Set(['~', '...', 'sb', 'sth', 'someone', 'something', "one's", 'oneself', 'a', 'b'])

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function wordForms(rawWord) {
  const w = rawWord.toLowerCase()
  const forms = new Set([w])
  if (!/^[a-z][a-z'-]*$/.test(w)) return [...forms]

  if (Object.hasOwn(IRREGULAR, w)) {
    for (const f of IRREGULAR[w]) forms.add(f)
  }

  // Regular plural / 3rd person / past / participle / comparative / adverb
  forms.add(w + 's')
  forms.add(w + 'es')
  forms.add(w + 'ed')
  forms.add(w + 'd')
  forms.add(w + 'ing')
  forms.add(w + 'er')
  forms.add(w + 'est')
  forms.add(w + 'ly')

  if (w.endsWith('y') && w.length > 2 && !/[aeiou]y$/.test(w)) {
    const stem = w.slice(0, -1)
    forms.add(stem + 'ies')
    forms.add(stem + 'ied')
    forms.add(stem + 'ier')
    forms.add(stem + 'iest')
    forms.add(stem + 'ily')
  }
  if (w.endsWith('e') && w.length > 2) {
    const stem = w.slice(0, -1)
    forms.add(stem + 'ing')
    forms.add(stem + 'ed')
    forms.add(stem + 'er')
    forms.add(stem + 'est')
  }
  if (w.endsWith('ie') && w.length > 2) {
    forms.add(w.slice(0, -2) + 'ying')
  }
  if (/[aeiou][bcdfghjklmnpqrstvwxz]$/.test(w) && !/[wxy]$/.test(w) && w.length >= 3) {
    const dbl = w + w.slice(-1)
    forms.add(dbl + 'ed')
    forms.add(dbl + 'ing')
    forms.add(dbl + 'er')
    forms.add(dbl + 'est')
  }
  if (w.endsWith('ic')) {
    forms.add(w + 'ally')
  }

  return [...forms].sort((a, b) => b.length - a.length)
}

function wordPattern(token, inflect) {
  if (!inflect) return escapeRe(token)
  const forms = wordForms(token)
  return '(?:' + forms.map(escapeRe).join('|') + ')'
}

function cleanHeadword(headword) {
  return String(headword || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function splitAlternatives(headword) {
  const cleaned = cleanHeadword(headword)
  if (!cleaned) return []
  return cleaned
    .split(/\s*[/;,]\s*/)
    .map(s => s.trim())
    .filter(Boolean)
}

function buildRegexForCandidate(candidate) {
  const tokens = candidate.split(/\s+/).filter(Boolean)
  if (!tokens.length) return null

  const coreTokens = tokens.filter(t => !PLACEHOLDERS.has(t.toLowerCase()))
  if (!coreTokens.length) return null

  // Single token: match with full inflection support
  if (tokens.length === 1) {
    const pat = wordPattern(tokens[0], true)
    return new RegExp(`(?<![A-Za-z])${pat}(?![A-Za-z])`, 'gi')
  }

  // Multi-word phrase / idiom: inflect first word (often verb) and last word (often noun),
  // and allow short filler spans for placeholder tokens (~, sb, sth, one's, A, B).
  const pieces = []
  let firstWordSeen = false
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    const lower = t.toLowerCase()
    const isPlaceholder = PLACEHOLDERS.has(lower) && (tokens.length > 1)
    if (isPlaceholder) {
      if (lower === "one's") {
        pieces.push("(?:my|your|his|her|its|our|their|[A-Za-z]+'s)")
      } else {
        pieces.push("(?:[A-Za-z0-9'’-]+(?:\\s+[A-Za-z0-9'’-]+){0,3})")
      }
    } else {
      const isFirst = !firstWordSeen
      const isLast = i === tokens.length - 1
      firstWordSeen = true
      pieces.push(wordPattern(t, isFirst || isLast))
    }
  }
  const joined = pieces.join('\\s+')
  return new RegExp(`(?<![A-Za-z])${joined}(?![A-Za-z])`, 'gi')
}

export function hasExample(card) {
  return Boolean(card && typeof card.example === 'string' && card.example.trim().length > 0)
}

export function findTargetSpans(example, headword) {
  if (typeof example !== 'string' || !example.trim()) return []
  const candidates = splitAlternatives(headword)
  const spans = []

  for (const cand of candidates) {
    const re = buildRegexForCandidate(cand)
    if (!re) continue
    let m
    while ((m = re.exec(example)) !== null) {
      if (!m[0]) break
      spans.push({ start: m.index, end: m.index + m[0].length, text: m[0] })
    }
    if (spans.length) break
  }

  if (!spans.length) return []
  spans.sort((a, b) => a.start - b.start || b.end - a.end)
  const merged = []
  for (const s of spans) {
    if (!merged.length || s.start >= merged[merged.length - 1].end) {
      merged.push(s)
    }
  }
  return merged
}

function splitBySpans(text, spans, matchType) {
  if (!spans.length) return [{ type: 'text', value: text }]
  const parts = []
  let cursor = 0
  for (const s of spans) {
    if (s.start > cursor) parts.push({ type: 'text', value: text.slice(cursor, s.start) })
    parts.push({ type: matchType, value: s.text })
    cursor = s.end
  }
  if (cursor < text.length) parts.push({ type: 'text', value: text.slice(cursor) })
  return parts
}

export function buildCloze(card) {
  if (!hasExample(card)) {
    return { ok: false, matched: false, parts: [], maskedText: '', answerText: '' }
  }
  const example = card.example.trim()
  const spans = findTargetSpans(example, card.en)
  if (!spans.length) {
    return {
      ok: true,
      matched: false,
      parts: [{ type: 'text', value: example }],
      maskedText: example,
      answerText: card.en
    }
  }
  const parts = splitBySpans(example, spans, 'blank')
  const maskedText = parts.map(p => p.type === 'blank' ? '______' : p.value).join('')
  return {
    ok: true,
    matched: true,
    parts,
    maskedText,
    answerText: spans[0].text
  }
}

export function canCloze(card) {
  return buildCloze(card).matched
}

export function highlightExample(example, headword) {
  if (typeof example !== 'string' || !example.trim()) return []
  const text = example.trim()
  const spans = findTargetSpans(text, headword)
  return splitBySpans(text, spans, 'hit')
}
