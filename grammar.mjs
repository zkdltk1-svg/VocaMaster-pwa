// Grammar / sentence-structure pack schema, choice quiz builder, and VocaMaster cross-linker.
import { findTargetSpans } from './sentence.mjs'

const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype'])

export const SAMPLE_GRAMMAR_PACK = {
  format: 'VocaMaster-grammar-1',
  schema_version: 1,
  book_title: '체험 구문·어법 팩',
  units: [
    { unit: 1, title: '문장의 틀과 수 일치' },
    { unit: 2, title: '분사와 수식어구' },
    { unit: 3, title: '명사절과 강조 구문' }
  ],
  formulas: [
    {
      id: '001',
      unit: 1,
      title: '주어 + 수식어구 + 동사 (수 일치)',
      pattern: 'S (전치사구) + V',
      meaning: '전치사구를 괄호로 묶어 진짜 주어(S)와 동사(V)의 수를 맞춘다.',
      grammar_notes: ['전치사 + 명사 수식어는 주어의 수에 영향을 주지 않는다.']
    },
    {
      id: '014',
      unit: 2,
      title: '분사 (명사 수식)',
      pattern: 'N + V-ing / N + p.p.',
      meaning: '능동(…하는 N)이면 V-ing, 수동(…된 N)이면 p.p.로 수식한다.',
      grammar_notes: ['수식받는 명사가 동작의 주체면 현재분사(-ing), 대상이면 과거분사(p.p.)를 쓴다.']
    },
    {
      id: '042',
      unit: 3,
      title: 'It is ~ that 강조 구문',
      pattern: 'It is [강조 어구] that …',
      meaning: '…한 것은 바로 [강조 어구]이다.',
      grammar_notes: ['강조할 주어·목적어·부사구를 It is와 that 사이에 넣는다.']
    }
  ],
  sentences: [
    {
      id: 'g001',
      num: 1,
      unit: 1,
      formula: '001',
      en: 'The schedule for the annual conferences remains flexible.',
      ko: '연례 회의들의 일정은 유동적으로 유지된다.',
      source: '체험 문항',
      explain: '진짜 주어는 전치사구(for the annual conferences) 앞의 단수 명사 The schedule입니다. 복수 명사 conferences에 속지 않고 단수 동사 remains를 써야 합니다. [끊어읽기] The schedule (일정은) / for the annual conferences (연례 회의들의) / remains flexible (유동적으로 유지된다).',
      choice: { options: ['remain', 'remains'], answer: 'remains' },
      voca: [
        { en: 'schedule', ko: '일정' },
        { en: 'remain', ko: '유지되다' },
        { en: 'flexible', ko: '유연한, 유동적인' }
      ]
    },
    {
      id: 'g002',
      num: 2,
      unit: 1,
      formula: '001',
      en: 'Please prepare the final budget before the deadline.',
      ko: '마감일 전에 최종 예산을 준비해 주세요.',
      source: '체험 문항',
      choice: null,
      voca: [
        { en: 'prepare', ko: '준비하다' },
        { en: 'budget', ko: '예산' },
        { en: 'deadline', ko: '마감일' }
      ]
    },
    {
      id: 'g003',
      num: 3,
      unit: 2,
      formula: '014',
      en: 'The packages delivered to this branch arrived early.',
      ko: '이 지점으로 배달된 소포들이 일찍 도착했다.',
      source: '체험 문항',
      choice: { options: ['delivering', 'delivered'], answer: 'delivered' },
      voca: [
        { en: 'deliver', ko: '배달하다' },
        { en: 'branch', ko: '지점' }
      ]
    },
    {
      id: 'g004',
      num: 4,
      unit: 2,
      formula: '014',
      en: 'The concert postponed due to rain will open at a new venue.',
      ko: '비 때문에 연기된 공연은 새 행사장에서 열릴 것이다.',
      source: '체험 문항',
      choice: { options: ['postponing', 'postponed'], answer: 'postponed' },
      voca: [
        { en: 'postpone', ko: '연기하다' },
        { en: 'venue', ko: '행사장' }
      ]
    },
    {
      id: 'g005',
      num: 5,
      unit: 3,
      formula: '042',
      en: 'It was the revised invoice that the manager confirmed yesterday.',
      ko: '관리자가 어제 확인한 것은 바로 수정된 청구서였다.',
      source: '체험 문항',
      choice: { options: ['that', 'what'], answer: 'that' },
      voca: [
        { en: 'invoice', ko: '청구서' },
        { en: 'confirm', ko: '확인하다' }
      ]
    },
    {
      id: 'g006',
      num: 6,
      unit: 3,
      formula: '042',
      en: 'It is through steady feedback that teams improve their service.',
      ko: '팀이 서비스를 개선하는 것은 바로 꾸준한 피드백을 통해서이다.',
      source: '체험 문항',
      choice: { options: ['that', 'which'], answer: 'that' },
      voca: [
        { en: 'improve', ko: '개선하다' },
        { en: 'steady', ko: '꾸준한' }
      ]
    }
  ]
}

function check(ok, msg) {
  if (!ok) throw Error(msg)
}

function str(v) {
  return typeof v === 'string' ? v.trim() : ''
}

export function normalizeGrammarPack(raw) {
  check(raw && typeof raw === 'object' && !Array.isArray(raw), '올바른 구문 팩 JSON이 아닙니다.')
  check(raw.format === 'VocaMaster-grammar-1' && raw.schema_version === 1, 'VocaMaster 구문 팩(VocaMaster-grammar-1) 형식이 아닙니다.')
  check(Array.isArray(raw.sentences) && raw.sentences.length > 0, '구문 문장이 비어 있습니다.')

  const book_title = str(raw.book_title) || '구문·어법 팩'
  const units = Array.isArray(raw.units)
    ? raw.units
        .filter(u => u && Number.isInteger(u.unit) && u.unit >= 1)
        .map(u => ({ unit: u.unit, title: str(u.title) || `Unit ${u.unit}` }))
    : []

  const formulas = Array.isArray(raw.formulas)
    ? raw.formulas
        .filter(f => f && str(f.id))
        .map(f => ({
          id: str(f.id),
          unit: Number.isInteger(f.unit) ? f.unit : 1,
          title: str(f.title),
          pattern: str(f.pattern),
          meaning: str(f.meaning),
          grammar_notes: Array.isArray(f.grammar_notes) ? f.grammar_notes.map(str).filter(Boolean) : [],
          grammar_img: str(f.grammar_img),
          formula_img: str(f.formula_img)
        }))
    : []

  const seenIds = new Set()
  const sentences = []
  for (let idx = 0; idx < raw.sentences.length; idx++) {
    const s = raw.sentences[idx]
    if (!s || typeof s !== 'object') continue
    const id = str(s.id) || `g${String(s.num || idx + 1).padStart(3, '0')}`
    check(/^[\w:.-]{1,120}$/.test(id) && !FORBIDDEN.has(id) && !seenIds.has(id), `중복되거나 잘못된 문장 ID: ${id}`)
    const en = str(s.en)
    const ko = str(s.ko)
    if (!en) continue
    seenIds.add(id)

    let choice = null
    if (s.choice && typeof s.choice === 'object' && Array.isArray(s.choice.options)) {
      const options = s.choice.options.map(str).filter(Boolean)
      const answer = str(s.choice.answer)
      if (options.length >= 2 && answer && options.includes(answer)) {
        choice = { options: options.slice(0, 4), answer }
      }
    }

    const voca = Array.isArray(s.voca)
      ? s.voca
          .filter(v => v && str(v.en))
          .map(v => ({ en: str(v.en), ko: str(v.ko) }))
      : []

    sentences.push({
      id,
      num: Number.isInteger(s.num) ? s.num : idx + 1,
      unit: Number.isInteger(s.unit) ? s.unit : 1,
      formula: str(s.formula),
      en,
      ko,
      source: str(s.source),
      analysis: str(s.analysis),
      explain: str(s.explain),
      ans_img: str(s.ans_img),
      choice,
      voca
    })
  }

  check(sentences.length > 0, '유효한 구문 문장이 없습니다.')
  sentences.sort((a, b) => a.num - b.num || a.id.localeCompare(b.id))

  if (!units.length) {
    for (const u of [...new Set(sentences.map(s => s.unit))].sort((a, b) => a - b)) {
      units.push({ unit: u, title: `Unit ${u}` })
    }
  }

  return { format: 'VocaMaster-grammar-1', schema_version: 1, book_title, units, formulas, sentences }
}

const GRAMMAR_ZIP_LIMIT = 48 * 1024 * 1024
const decoder = new TextDecoder('utf-8', { fatal: true })

async function unzipGrammarPack(file) {
  const read = async (start, len) => {
    check(start >= 0 && start + len <= file.size, 'ZIP 파일 구조가 올바르지 않습니다.')
    return new DataView(await file.slice(start, start + len).arrayBuffer())
  }
  const tail = await read(Math.max(0, file.size - 65557), Math.min(file.size, 65557))
  let i = tail.byteLength - 22
  while (i >= 0 && tail.getUint32(i, true) !== 0x06054b50) i--
  check(i >= 0, 'ZIP 파일을 확인해 주세요.')
  const n = tail.getUint16(i + 10, true), len = tail.getUint32(i + 12, true)
  check(len < 16 * 1024 * 1024 && n < 20000, 'ZIP 디렉터리 크기를 초과했습니다.')
  const dir = await read(tail.getUint32(i + 16, true), len)

  let p = 0
  let packRaw = null
  const images = {}
  for (let j = 0; j < n; j++) {
    check(dir.getUint32(p, true) === 0x02014b50, '손상된 ZIP 엔트리입니다.')
    const method = dir.getUint16(p + 10, true)
    const length = dir.getUint32(p + 20, true)
    const raw = dir.getUint32(p + 24, true)
    const size = dir.getUint16(p + 28, true)
    const name = decoder.decode(new Uint8Array(dir.buffer, p + 46, size))
    const off = dir.getUint32(p + 42, true)
    const flags = dir.getUint16(p + 8, true)
    p += 46 + size + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true)

    const isJson = name === 'grammar_pack.json'
    const isImg = /^images\/[\w.-]+\.(?:webp|png|jpe?g)$/i.test(name)
    if (!isJson && !isImg) continue
    check([0, 8].includes(method) && length <= GRAMMAR_ZIP_LIMIT && raw <= GRAMMAR_ZIP_LIMIT && !(flags & 1), '지원하지 않는 ZIP 압축 형식입니다.')
    const h = await read(off, 30)
    check(h.getUint32(0, true) === 0x04034b50, '손상된 ZIP 파일 헤더입니다.')
    const start = off + 30 + h.getUint16(26, true) + h.getUint16(28, true)
    let bytes
    if (method === 0) {
      bytes = new Uint8Array(await file.slice(start, start + length).arrayBuffer())
    } else {
      const stream = file.slice(start, start + length).stream().pipeThrough(new DecompressionStream('deflate-raw'))
      const reader = stream.getReader()
      bytes = new Uint8Array(raw)
      let at = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        check(at + value.length <= raw, 'ZIP 압축 해제 크기 오류')
        bytes.set(value, at); at += value.length
      }
      check(at === raw, 'ZIP 엔트리 길이 불일치')
    }
    if (isJson) {
      packRaw = JSON.parse(decoder.decode(bytes))
    } else {
      const mime = /\.png$/i.test(name) ? 'image/png' : /\.jpe?g$/i.test(name) ? 'image/jpeg' : 'image/webp'
      images[name] = new Blob([bytes], { type: mime })
    }
  }
  check(packRaw, 'ZIP 안에 grammar_pack.json 파일이 없습니다.')
  return { pack: normalizeGrammarPack(packRaw), images }
}

export async function readGrammarPack(file) {
  check(file && file.size <= GRAMMAR_ZIP_LIMIT, '구문 팩 파일 크기가 너무 큽니다 (최대 48MB).')
  if (/\.zip$/i.test(file.name || '')) {
    return unzipGrammarPack(file)
  }
  const raw = JSON.parse(await file.text())
  return { pack: normalizeGrammarPack(raw), images: {} }
}

export async function grammarPackId(pack) {
  const canonical = pack.sentences.map(s => s.id).sort().join('\n')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical))
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
}

export const emptyGrammarProgress = () => ({ rows: {}, events: [], stars: {} })

export function buildGrammarChoicePrompt(sentence) {
  if (!sentence?.choice) return { ok: false, parts: [{ type: 'text', value: sentence?.en || '' }] }
  const { answer, options } = sentence.choice
  const en = sentence.en
  const escaped = answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`(?<![A-Za-z])${escaped}(?![A-Za-z])`, 'i')
  const m = re.exec(en)
  if (!m) {
    return {
      ok: true,
      matched: false,
      options,
      answer,
      parts: [{ type: 'text', value: en }]
    }
  }
  const parts = []
  if (m.index > 0) parts.push({ type: 'text', value: en.slice(0, m.index) })
  parts.push({ type: 'blank', value: m[0] })
  if (m.index + m[0].length < en.length) parts.push({ type: 'text', value: en.slice(m.index + m[0].length) })
  return { ok: true, matched: true, options, answer, parts }
}

function normWord(w) {
  return String(w || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z'\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function buildWordLookup(cards) {
  const map = new Map()
  for (const c of cards || []) {
    const alts = String(c.en || '').split(/\s*[/;,]\s*/)
    for (const alt of alts) {
      const k = normWord(alt)
      if (k && !map.has(k)) map.set(k, c)
    }
  }
  return map
}

export function findLinkedCards(sentence, cards, lookup = null) {
  if (!sentence || !cards?.length) return []
  const map = lookup || buildWordLookup(cards)
  const found = []
  const seen = new Set()
  const add = card => {
    if (card && !seen.has(card.id)) {
      seen.add(card.id)
      found.push(card)
    }
  }

  // 1. Direct match from sentence's VOCA list (highest signal)
  for (const v of sentence.voca || []) {
    const key = normWord(v.en)
    if (map.has(key)) add(map.get(key))
  }

  // 2. Sentence token match against VocaMaster pack (inflection-aware fallback for common tokens)
  const words = (sentence.en || '').toLowerCase().match(/[a-z][a-z'-]{2,}/g) || []
  for (const w of words) {
    if (map.has(w)) { add(map.get(w)); continue }
    const stems = []
    if (w.endsWith('ies') && w.length > 4) stems.push(w.slice(0, -3) + 'y')
    if (w.endsWith('ied') && w.length > 4) stems.push(w.slice(0, -3) + 'y')
    if (w.endsWith('es') && w.length > 4) stems.push(w.slice(0, -2))
    if (w.endsWith('s') && w.length > 3) stems.push(w.slice(0, -1))
    if (w.endsWith('ed') && w.length > 4) stems.push(w.slice(0, -2), w.slice(0, -1))
    if (w.endsWith('ing') && w.length > 5) stems.push(w.slice(0, -3), w.slice(0, -3) + 'e')
    for (const st of stems) {
      if (map.has(st)) { add(map.get(st)); break }
    }
  }

  return found
}

export function findSentencesForCard(card, grammarPack, limit = 3) {
  if (!card?.en || !grammarPack?.sentences?.length) return []
  const key = normWord(card.en)
  const hits = []
  for (const s of grammarPack.sentences) {
    const inVoca = (s.voca || []).some(v => normWord(v.en) === key)
    if (inVoca || findTargetSpans(s.en, card.en).length > 0) {
      hits.push(s)
      if (hits.length >= limit) break
    }
  }
  return hits
}
