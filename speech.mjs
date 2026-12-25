// Speech synthesis preferences, auto-listen queue, dictation evaluator, and pronunciation scoring.

export const ACCENTS = {
  'en-US': '미국 (US)',
  'en-GB': '영국 (UK)',
  'en-AU': '호주 (AU)',
  mix: '미·영 교차 (TOEIC)'
}

export const RATES = [0.7, 0.85, 0.95, 1.1, 1.25]

export const DEFAULT_SPEECH_PREFS = Object.freeze({
  accent: 'en-US',
  rate: 0.95,
  repeat: 1,
  includeExample: true
})

const PREF_KEY = 'vm-speech-prefs'

export function normalizeSpeechPrefs(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const accent = Object.hasOwn(ACCENTS, src.accent) ? src.accent : DEFAULT_SPEECH_PREFS.accent
  const rateNum = Number(src.rate)
  const rate = RATES.includes(rateNum) ? rateNum : DEFAULT_SPEECH_PREFS.rate
  const repNum = Number(src.repeat)
  const repeat = Number.isInteger(repNum) && repNum >= 1 && repNum <= 3 ? repNum : DEFAULT_SPEECH_PREFS.repeat
  const includeExample = typeof src.includeExample === 'boolean' ? src.includeExample : DEFAULT_SPEECH_PREFS.includeExample
  return { accent, rate, repeat, includeExample }
}

export function loadSpeechPrefs(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(PREF_KEY)
    return raw ? normalizeSpeechPrefs(JSON.parse(raw)) : { ...DEFAULT_SPEECH_PREFS }
  } catch {
    return { ...DEFAULT_SPEECH_PREFS }
  }
}

export function saveSpeechPrefs(prefs, storage = globalThis.localStorage) {
  const clean = normalizeSpeechPrefs(prefs)
  try {
    storage?.setItem?.(PREF_KEY, JSON.stringify(clean))
  } catch {}
  return clean
}

export function resolveAccent(accent, turnIndex = 0) {
  if (accent === 'mix') {
    const cycle = ['en-US', 'en-GB']
    return cycle[Math.abs(Math.trunc(turnIndex)) % cycle.length]
  }
  return Object.hasOwn(ACCENTS, accent) ? accent : 'en-US'
}

export function pickVoice(voices, lang) {
  if (!Array.isArray(voices) || !voices.length || !lang) return null
  const lower = lang.toLowerCase()
  const base = lower.split('-')[0]
  return (
    voices.find(v => v.localService && v.lang?.toLowerCase() === lower) ||
    voices.find(v => v.lang?.toLowerCase() === lower) ||
    voices.find(v => v.localService && v.lang?.toLowerCase().startsWith(base + '-')) ||
    voices.find(v => v.lang?.toLowerCase().startsWith(base + '-')) ||
    voices.find(v => v.lang?.toLowerCase() === base) ||
    null
  )
}

export function sanitizeKoreanForSpeech(ko) {
  return String(ko || '')
    .replace(/~[의를을]?|\bSS?\b|[①-⑳]/g, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s*[·•;/]\s*/g, ', ')
    .replace(/\s*,\s*(?:,\s*)+/g, ', ')
    .replace(/^\s*,\s*|\s*,\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function koreanSpeechRate(prefs) {
  return Math.min(1.15, normalizeSpeechPrefs(prefs).rate)
}

export function buildKoreanMeaningText(card) {
  if (!card) return ''
  const raw = [card.ko, ...(Array.isArray(card.extra) ? card.extra : [])]
  const seen = new Set()
  const parts = []
  for (const entry of raw) {
    const clean = sanitizeKoreanForSpeech(entry)
    if (!clean || seen.has(clean)) continue
    seen.add(clean)
    parts.push(clean)
  }
  return parts.join(', ')
}

export function buildKoreanTranslationText(card) {
  if (!card) return ''
  return sanitizeKoreanForSpeech(card.translation)
}

export function buildAutoListenQueue(card, prefs, turnIndex = 0) {
  if (!card) return []
  const p = normalizeSpeechPrefs(prefs)
  const enLang = resolveAccent(p.accent, turnIndex)
  const queue = []
  for (let i = 0; i < p.repeat; i++) {
    queue.push({ text: card.en, lang: enLang, rate: p.rate })
  }
  const koText = sanitizeKoreanForSpeech(card.ko)
  if (koText) {
    queue.push({ text: koText, lang: 'ko-KR', rate: koreanSpeechRate(p) })
  }
  if (p.includeExample && card.example && card.example.trim()) {
    queue.push({ text: card.example.trim(), lang: enLang, rate: p.rate })
  }
  return queue
}

function normalizeAnswerText(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[’'`]/g, "'")
    .replace(/[^a-z0-9'\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function evaluateDictation(input, headword) {
  const userNorm = normalizeAnswerText(input)
  const rawAlts = String(headword || '')
    .split(/\s*[/;,]\s*/)
    .map(normalizeAnswerText)
    .filter(Boolean)
  const targets = rawAlts.length ? rawAlts : [normalizeAnswerText(headword)]

  const matchedTarget = targets.find(t => t === userNorm)
  const bestTarget = matchedTarget || targets[0] || ''
  const exact = Boolean(matchedTarget && userNorm.length > 0)

  const chars = []
  const maxLen = Math.max(userNorm.length, bestTarget.length)
  for (let i = 0; i < maxLen; i++) {
    const u = userNorm[i] || ''
    const t = bestTarget[i] || ''
    chars.push({ expected: t, actual: u, ok: u === t && t !== '' })
  }

  return {
    ok: exact,
    user: userNorm,
    expected: bestTarget,
    chars
  }
}

export function hintPattern(headword) {
  const clean = String(headword || '').replace(/\([^)]*\)/g, '').trim()
  if (!clean) return ''
  return clean
    .split(/\s+/)
    .map(word => {
      if (word.length <= 1) return word
      if (word.length === 2) return word[0] + ' _'
      return word[0] + ' ' + '_ '.repeat(word.length - 2).trim() + ' ' + word[word.length - 1]
    })
    .join('   ')
}

export function levenshtein(a, b) {
  const m = a.length, n = b.length
  if (!m) return n
  if (!n) return m
  const prev = Array.from({ length: n + 1 }, (_, j) => j)
  const curr = new Array(n + 1)
  for (let i = 1; i <= m; i++) {
    curr[0] = i
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j]
  }
  return prev[n]
}

export function pronunciationScore(transcripts, headword) {
  const list = Array.isArray(transcripts) ? transcripts : [transcripts]
  const targets = String(headword || '')
    .split(/\s*[/;,]\s*/)
    .map(normalizeAnswerText)
    .filter(Boolean)
  if (!targets.length) return { score: 0, passed: false, bestTranscript: '' }

  let bestScore = 0
  let bestTranscript = ''
  for (const raw of list) {
    const spoken = normalizeAnswerText(raw)
    if (!spoken) continue
    for (const target of targets) {
      const dist = levenshtein(spoken, target)
      const maxLen = Math.max(spoken.length, target.length, 1)
      const score = Math.max(0, Math.round((1 - dist / maxLen) * 100))
      if (score > bestScore || (!bestTranscript && spoken)) {
        bestScore = score
        bestTranscript = spoken
      }
    }
  }
  return { score: bestScore, passed: bestScore >= 80, bestTranscript }
}

export function speechRecognitionCtor(win = globalThis) {
  return win?.SpeechRecognition || win?.webkitSpeechRecognition || null
}
