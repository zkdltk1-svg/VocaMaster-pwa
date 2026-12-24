// TOEIC mock exam generator, grader, timer formatter, and history recorder.
import { choices, shuffle } from './engine.mjs'
import { canCloze } from './sentence.mjs'

export const EXAM_PRESETS = Object.freeze({
  mini: { id: 'mini', label: '미니 모의시험', count: 10, seconds: 180, desc: '10문항 · 3분 · 빠른 실전 점검' },
  half: { id: 'half', label: '하프 모의시험', count: 30, seconds: 600, desc: '30문항 · 10분 · 집중 실전 연습' },
  full: { id: 'full', label: '실전 모의시험', count: 50, seconds: 900, desc: '50문항 · 15분 · 토익 어휘 실전' }
})

export const EXAM_KINDS = Object.freeze({
  cloze: 'Part 5 예문 빈칸',
  en: '영어 → 뜻',
  ko: '뜻 → 영어'
})

export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return String(m).padStart(2, '0') + ':' + String(rem).padStart(2, '0')
}

export function estimateToeicVocabScore(accuracyPct) {
  const pct = Math.max(0, Math.min(100, Number(accuracyPct) || 0))
  // Estimate 5..495 in 5-point increments on the TOEIC RC/LC scale.
  const raw = 5 + (pct / 100) * 490
  return Math.max(5, Math.min(495, Math.round(raw / 5) * 5))
}

function buildFallbackOptions(target, allCards) {
  const ids = [target.id]
  for (const c of shuffle([...allCards])) {
    if (c.id === target.id) continue
    ids.push(c.id)
    if (ids.length === 4) break
  }
  return shuffle(ids)
}

export function generateExam(allCards, {
  presetId = 'mini',
  day = '',
  tier = '',
  applyFsrs = true,
  now = Date.now()
} = {}) {
  const preset = EXAM_PRESETS[presetId] || EXAM_PRESETS.mini
  const filtered = allCards.filter(c =>
    (!day || String(c.day) === String(day)) &&
    (!tier || c.tier === tier)
  )
  const selected = shuffle([...filtered]).slice(0, Math.min(preset.count, filtered.length))
  if (!selected.length) return null

  const recent = new Set()
  const questions = selected.map((card, idx) => {
    const clozeReady = canCloze(card)
    let kind
    if (clozeReady && idx % 2 === 0) kind = 'cloze'
    else if (idx % 3 === 1) kind = 'ko'
    else kind = 'en'

    let opts = choices(card, allCards, recent)
    if (opts.length < 2) opts = buildFallbackOptions(card, allCards)
    for (const id of opts) {
      if (id !== card.id) recent.add(id)
    }
    if (recent.size > 20) {
      for (const old of [...recent].slice(0, recent.size - 20)) recent.delete(old)
    }
    return {
      id: card.id,
      kind,
      options: opts,
      pick: null
    }
  })

  return {
    presetId: preset.id,
    label: preset.label,
    total: questions.length,
    seconds: preset.seconds,
    startedAt: now,
    deadlineAt: now + preset.seconds * 1000,
    applyFsrs: Boolean(applyFsrs),
    index: 0,
    submitted: false,
    questions
  }
}

export function gradeExam(exam, cardIndex, finishedAt = Date.now()) {
  const total = exam.questions.length
  let correctCount = 0
  let answeredCount = 0
  const byTier = {}
  const byKind = {}
  const wrongIds = []
  const items = []

  for (const q of exam.questions) {
    const card = cardIndex instanceof Map ? cardIndex.get(q.id) : cardIndex[q.id]
    const tier = card?.tier || 'basic'
    const answered = q.pick !== null && q.pick !== undefined
    if (answered) answeredCount++
    const ok = q.pick === q.id
    if (ok) correctCount++
    else wrongIds.push(q.id)

    byTier[tier] ??= { correct: 0, total: 0 }
    byTier[tier].total++
    if (ok) byTier[tier].correct++

    byKind[q.kind] ??= { correct: 0, total: 0 }
    byKind[q.kind].total++
    if (ok) byKind[q.kind].correct++

    items.push({
      id: q.id,
      kind: q.kind,
      options: q.options,
      pick: q.pick,
      ok
    })
  }

  const accuracy = total ? Math.round((correctCount / total) * 100) : 0
  const elapsedSec = Math.max(1, Math.min(exam.seconds, Math.round((finishedAt - exam.startedAt) / 1000)))

  return {
    presetId: exam.presetId,
    label: exam.label,
    finishedAt,
    elapsedSec,
    total,
    answeredCount,
    correctCount,
    wrongCount: total - correctCount,
    accuracy,
    estimatedScore: estimateToeicVocabScore(accuracy),
    byTier,
    byKind,
    wrongIds,
    items
  }
}

export function recordExamHistory(history, result, maxItems = 20) {
  const list = Array.isArray(history) ? [...history] : []
  list.unshift({
    t: result.finishedAt,
    presetId: result.presetId,
    label: result.label,
    total: result.total,
    correct: result.correctCount,
    accuracy: result.accuracy,
    estimatedScore: result.estimatedScore,
    elapsedSec: result.elapsedSec
  })
  return list.slice(0, maxItems)
}
