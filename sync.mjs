export const MAX_SYNC_BYTES = 16 * 1024 * 1024
export const ACCOUNT_TAG_RE = /^[A-Za-z0-9_-]{43}$/
export const PACK_ID_RE = /^[a-f0-9]{64}$/
const VALID_STATES = new Set(['LEARNING', 'REVIEW', 'RELEARNING'])
const VALID_MODES = new Set(['en', 'delay', 'ko', 'audio', 'spell', 'flash', 'listen', 'cloze', 'dictation'])
const MAX_EPOCH_MS = 8640000000000000
const MAX_NOTE_LEN = 10000
const MAX_SESSION_IDS = 20000
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype'])
const encoder = new TextEncoder()

export function isPlainObject(v) {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

function isSafeKey(k) {
  return typeof k === 'string' && !FORBIDDEN_KEYS.has(k) && !Object.hasOwn(Object.prototype, k)
}

function hasId(validIds, id) {
  if (!isSafeKey(id)) return false
  return validIds instanceof Map || validIds instanceof Set ? validIds.has(id) : Object.hasOwn(validIds, id)
}

export function isValidAccountTag(accountTag) {
  return typeof accountTag === 'string' && ACCOUNT_TAG_RE.test(accountTag.trim())
}

export function isLoopbackHost(hostname) {
  const h = String(hostname || '').toLowerCase()
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(h)
}

export function isAllowedOrigin(loc) {
  if (!loc || !loc.protocol) return false
  if (loc.protocol === 'https:') return true
  if (loc.protocol === 'http:') return isLoopbackHost(loc.hostname)
  return false
}

export function utf8ByteLength(str) {
  return encoder.encode(str).byteLength
}

export async function packIdFor(cards) {
  if (!Array.isArray(cards) || !cards.length) throw Error('유효한 데이터팩이 아닙니다.')
  const ids = cards.map(c => {
    if (!c || typeof c.id !== 'string' || !c.id) throw Error('유효하지 않은 카드 ID입니다.')
    return c.id
  }).sort()
  const hash = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(ids)))
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('')
}

export function syncUrl(origin, packId) {
  if (!PACK_ID_RE.test(packId)) throw Error('유효하지 않은 데이터팩 ID입니다.')
  const base = new URL(origin)
  const url = new URL('/api/sync/' + packId, base.origin)
  if (url.origin !== base.origin) throw Error('동일 출처(Same-Origin)가 아닙니다.')
  return url.href
}

function ensureMeta(p) {
  if (!isPlainObject(p.meta)) p.meta = {}
  return p.meta
}

export function touchStar(p, id, on, now = Date.now()) {
  const m = ensureMeta(p)
  if (!isPlainObject(m.stars)) m.stars = {}
  m.stars[id] = { on: Boolean(on), t: now }
}

export function touchGoal(p, now = Date.now()) {
  ensureMeta(p).goalAt = now
}

export function touchReviewGoal(p, now = Date.now()) {
  ensureMeta(p).reviewGoalAt = now
}

export function touchSession(p, now = Date.now()) {
  ensureMeta(p).sessionAt = now
}

export function touchNote(p, id, now = Date.now()) {
  const m = ensureMeta(p)
  if (!isPlainObject(m.notes)) m.notes = {}
  m.notes[id] = now
}

export function stampAll(p, now = Date.now()) {
  const m = ensureMeta(p)
  m.goalAt = now
  if (p.reviewGoal !== undefined) m.reviewGoalAt = now
  m.sessionAt = now
  if (!isPlainObject(m.stars)) m.stars = {}
  for (const id of Object.keys(p.stars || {})) {
    if (p.stars[id] === true) m.stars[id] = { on: true, t: now }
  }
  if (!isPlainObject(m.notes)) m.notes = {}
  for (const id of Object.keys(p.notes || {})) {
    if (typeof p.notes[id] === 'string') m.notes[id] = now
  }
  return p
}

function fail(msg) {
  throw Error(msg)
}

function isValidTime(t) {
  return typeof t === 'number' && Number.isFinite(t) && Math.abs(t) <= MAX_EPOCH_MS
}

function validateRow(r) {
  if (!isPlainObject(r)) fail('손상된 학습 상태(row) 데이터입니다.')
  if (!VALID_STATES.has(r.state)) fail('유효하지 않은 학습 상태입니다.')
  if (!isValidTime(r.last) || !isValidTime(r.due)) fail('유효하지 않은 학습 시각입니다.')
  if (typeof r.s !== 'number' || !Number.isFinite(r.s) || r.s < 0 || r.s > 100000) fail('유효하지 않은 안정도 값입니다.')
  if (typeof r.d !== 'number' || !Number.isFinite(r.d) || r.d < 0 || r.d > 20) fail('유효하지 않은 난이도 값입니다.')
  if (!Number.isSafeInteger(r.reps) || r.reps < 0) fail('유효하지 않은 응답 횟수입니다.')
  if (!Number.isSafeInteger(r.wrong) || r.wrong < 0) fail('유효하지 않은 오답 횟수입니다.')
  const lapses = r.lapses === undefined ? 0 : r.lapses
  if (!Number.isSafeInteger(lapses) || lapses < 0) fail('유효하지 않은 망각 횟수입니다.')
  const step = r.step === undefined ? 0 : r.step
  if (!Number.isSafeInteger(step) || step < 0 || step > 100) fail('유효하지 않은 학습 단계입니다.')
  if (r.miss !== undefined && typeof r.miss !== 'boolean') fail('유효하지 않은 오답 플래그입니다.')
  return {
    state: r.state,
    step,
    s: r.s,
    d: r.d,
    last: r.last,
    due: r.due,
    reps: r.reps,
    wrong: r.wrong,
    miss: Boolean(r.miss),
    lapses
  }
}

function validateSession(s, validIds) {
  if (s === null || s === undefined) return null
  if (!isPlainObject(s)) fail('손상된 세션 데이터입니다.')
  if (!VALID_MODES.has(s.mode)) fail('유효하지 않은 학습 모드입니다.')
  if (!Array.isArray(s.ids) || !s.ids.length || s.ids.length > MAX_SESSION_IDS) fail('유효하지 않은 세션 카드 목록입니다.')
  const ids = s.ids.map(id => {
    if (typeof id !== 'string' || !hasId(validIds, id)) fail('현재 데이터팩에 없는 세션 카드가 포함되어 있습니다.')
    return id
  })
  if (!Number.isSafeInteger(s.i) || s.i < 0 || s.i >= ids.length) fail('유효하지 않은 세션 위치입니다.')
  const wrong = []
  if (s.wrong !== undefined) {
    if (!Array.isArray(s.wrong) || s.wrong.length > MAX_SESSION_IDS) fail('유효하지 않은 세션 오답 목록입니다.')
    for (const id of s.wrong) {
      if (typeof id !== 'string' || !hasId(validIds, id)) fail('현재 데이터팩에 없는 오답 카드입니다.')
      wrong.push(id)
    }
  }
  const options = []
  if (s.options !== undefined) {
    if (!Array.isArray(s.options) || s.options.length > 20) fail('유효하지 않은 세션 보기 목록입니다.')
    for (const id of s.options) {
      if (typeof id !== 'string' || !hasId(validIds, id)) fail('현재 데이터팩에 없는 보기 카드입니다.')
      options.push(id)
    }
  }
  const history = []
  if (s.history !== undefined) {
    if (!Array.isArray(s.history) || s.history.length > 50) fail('유효하지 않은 세션 이력입니다.')
    for (const group of s.history) {
      if (!Array.isArray(group) || group.length > 20) fail('유효하지 않은 세션 이력 항목입니다.')
      history.push(group.map(id => {
        if (typeof id !== 'string' || !hasId(validIds, id)) fail('현재 데이터팩에 없는 이력 카드입니다.')
        return id
      }))
    }
  }
  let answer = null
  if (s.answer !== null && s.answer !== undefined) {
    if (!Number.isSafeInteger(s.answer) || s.answer < 1 || s.answer > 4) fail('유효하지 않은 세션 응답 값입니다.')
    answer = s.answer
  }
  const open = Boolean(s.open)
  let pick
  if (s.pick !== undefined && s.pick !== null) {
    if (s.pick === '?') pick = '?'
    else if (typeof s.pick === 'string' && hasId(validIds, s.pick)) pick = s.pick
    else fail('유효하지 않은 세션 선택 값입니다.')
  }
  if (answer !== null && options.length > 0 && pick === undefined) {
    fail('응답 완료 세션에 선택 값이 누락되었습니다.')
  }
  const out = { mode: s.mode, ids, i: s.i, history, wrong, options, answer, open }
  if (s.batch != null) {
    const {list,miss,quiz,retry}=s.batch
    const valid=a=>Array.isArray(a)&&a.length<=10&&new Set(a).size===a.length&&
      a.every(n=>Number.isSafeInteger(n)&&n>=0&&n<ids.length&&Math.floor(n/10)===Math.floor(s.i/10))
    if(s.mode!=='flash'||!valid(list)||!valid(miss)||!list.includes(s.i)||
       !miss.every(n=>list.includes(n))||typeof quiz!=='boolean'||typeof retry!=='boolean')
      fail('유효하지 않은 플래시카드 묶음입니다.')
    out.batch={list:[...list],miss:[...miss],quiz,retry}
  }
  if (pick !== undefined) out.pick = pick
  return out
}

function validateMeta(m, validIds) {
  if (m === undefined || m === null) return undefined
  if (!isPlainObject(m)) fail('손상된 동기화 메타데이터입니다.')
  const out = {}
  for (const k of ['goalAt', 'reviewGoalAt', 'sessionAt']) {
    if (m[k] !== undefined) {
      if (!isValidTime(m[k]) || m[k] < 0) fail('유효하지 않은 메타 시각입니다.')
      out[k] = m[k]
    }
  }
  if (m.stars !== undefined) {
    if (!isPlainObject(m.stars)) fail('손상된 즐겨찾기 메타데이터입니다.')
    const stars = {}
    for (const [id, entry] of Object.entries(m.stars)) {
      if (!hasId(validIds, id)) fail('현재 데이터팩에 없는 즐겨찾기 메타가 포함되어 있습니다.')
      if (!isPlainObject(entry) || typeof entry.on !== 'boolean' || !isValidTime(entry.t) || entry.t < 0) {
        fail('유효하지 않은 즐겨찾기 메타 항목입니다.')
      }
      stars[id] = { on: entry.on, t: entry.t }
    }
    if (Object.keys(stars).length) out.stars = stars
  }
  if (m.notes !== undefined) {
    if (!isPlainObject(m.notes)) fail('손상된 메모 메타데이터입니다.')
    const notes = {}
    for (const [id, t] of Object.entries(m.notes)) {
      if (!hasId(validIds, id)) fail('현재 데이터팩에 없는 메모 메타가 포함되어 있습니다.')
      if (!isValidTime(t) || t < 0) fail('유효하지 않은 메모 메타 시각입니다.')
      notes[id] = t
    }
    if (Object.keys(notes).length) out.notes = notes
  }
  return Object.keys(out).length ? out : undefined
}

export function validateRemoteProgress(raw, validIds) {
  if (!isPlainObject(raw)) fail('동기화 데이터 형식이 올바르지 않습니다.')
  if (!isPlainObject(raw.rows)) fail('학습 기록(rows) 형식이 올바르지 않습니다.')
  if (!isPlainObject(raw.stars)) fail('즐겨찾기(stars) 형식이 올바르지 않습니다.')
  if (!Array.isArray(raw.events)) fail('응답 이력(events) 형식이 올바르지 않습니다.')
  if (!Number.isSafeInteger(raw.goal) || raw.goal < 1 || raw.goal > 100) fail('하루 새 단어 목표 값이 올바르지 않습니다.')

  const rows = {}
  for (const [id, r] of Object.entries(raw.rows)) {
    if (!hasId(validIds, id)) fail('현재 데이터팩과 일치하지 않는 단어가 포함되어 있습니다.')
    rows[id] = validateRow(r)
  }

  const stars = {}
  for (const [id, v] of Object.entries(raw.stars)) {
    if (!hasId(validIds, id)) fail('현재 데이터팩과 일치하지 않는 즐겨찾기가 포함되어 있습니다.')
    if (v !== true) fail('즐겨찾기 값이 올바르지 않습니다.')
    stars[id] = true
  }

  const events = []
  for (const e of raw.events) {
    if (!isPlainObject(e)) fail('손상된 응답 이력이 포함되어 있습니다.')
    if (typeof e.id !== 'string' || !hasId(validIds, e.id)) fail('현재 데이터팩과 일치하지 않는 응답 이력입니다.')
    if (!isValidTime(e.t)) fail('유효하지 않은 응답 시각입니다.')
    if (typeof e.ok !== 'boolean') fail('유효하지 않은 응답 결과입니다.')
    events.push({ t: e.t, id: e.id, ok: e.ok })
  }

  const notes = {}
  if (raw.notes !== undefined) {
    if (!isPlainObject(raw.notes)) fail('메모(notes) 형식이 올바르지 않습니다.')
    for (const [id, text] of Object.entries(raw.notes)) {
      if (!hasId(validIds, id)) fail('현재 데이터팩과 일치하지 않는 메모가 포함되어 있습니다.')
      if (typeof text !== 'string' || text.length > MAX_NOTE_LEN) fail('메모 형식이 올바르지 않습니다.')
      notes[id] = text
    }
  }

  const out = { rows, stars, events, notes, goal: raw.goal, session: validateSession(raw.session, validIds) }

  if (raw.reviewGoal !== undefined) {
    if (!Number.isSafeInteger(raw.reviewGoal) || raw.reviewGoal < 0 || raw.reviewGoal > 100) {
      fail('하루 복습 목표 값이 올바르지 않습니다.')
    }
    out.reviewGoal = raw.reviewGoal
  }

  if (raw.pass !== undefined) {
    if (!Number.isSafeInteger(raw.pass) || raw.pass < 1) fail('회독 값이 올바르지 않습니다.')
    out.pass = raw.pass
  }

  if (raw.visited !== undefined) {
    if (!isPlainObject(raw.visited)) fail('회독 방문 기록 형식이 올바르지 않습니다.')
    const visited = {}
    for (const [id, v] of Object.entries(raw.visited)) {
      if (!hasId(validIds, id)) fail('현재 데이터팩과 일치하지 않는 방문 기록입니다.')
      if (v !== true) fail('방문 기록 값이 올바르지 않습니다.')
      visited[id] = true
    }
    out.visited = visited
  }

  const meta = validateMeta(raw.meta, validIds)
  if (meta) out.meta = meta

  return out
}

export function validateGetResponse(data, validIds) {
  if (!isPlainObject(data)) fail('서버 응답 형식이 올바르지 않습니다.')
  if (!Number.isSafeInteger(data.revision) || data.revision < 0) fail('서버 리비전 값이 올바르지 않습니다.')
  if (data.progress === null) return { revision: data.revision, progress: null }
  return { revision: data.revision, progress: validateRemoteProgress(data.progress, validIds) }
}

export function validatePutResponse(data) {
  if (!isPlainObject(data)) fail('서버 저장 응답 형식이 올바르지 않습니다.')
  if (!Number.isSafeInteger(data.revision) || data.revision < 1) fail('서버 저장 리비전 값이 올바르지 않습니다.')
  return { revision: data.revision }
}

function pickLatestRow(a, b) {
  if (!a) return { ...b }
  if (!b) return { ...a }
  const cmp =
    (a.last - b.last) ||
    (a.reps - b.reps) ||
    (a.due - b.due) ||
    (a.wrong - b.wrong) ||
    ((a.lapses || 0) - (b.lapses || 0)) ||
    (a.s - b.s)
  return cmp >= 0 ? { ...a } : { ...b }
}

function getRound(p) {
  return Number.isSafeInteger(p?.pass) && p.pass > 0 ? p.pass : 1
}

function getReviewGoalValue(p) {
  return Number.isSafeInteger(p?.reviewGoal) && p.reviewGoal >= 0 && p.reviewGoal <= 100 ? p.reviewGoal : 20
}

function canonicalize(p) {
  const sortObj = obj => {
    const out = {}
    for (const k of Object.keys(obj || {}).sort()) out[k] = obj[k]
    return out
  }
  const out = {
    rows: sortObj(p.rows),
    stars: sortObj(p.stars),
    events: [...(p.events || [])].map(e => ({ t: e.t, id: e.id, ok: Boolean(e.ok) }))
      .sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || Number(a.ok) - Number(b.ok)),
    notes: sortObj(p.notes),
    goal: p.goal,
    reviewGoal: getReviewGoalValue(p),
    pass: getRound(p),
    visited: sortObj(p.visited),
    session: p.session || null
  }
  if (p.meta) {
    const m = {}
    if (p.meta.goalAt) m.goalAt = p.meta.goalAt
    if (p.meta.reviewGoalAt) m.reviewGoalAt = p.meta.reviewGoalAt
    if (p.meta.sessionAt) m.sessionAt = p.meta.sessionAt
    if (p.meta.stars && Object.keys(p.meta.stars).length) m.stars = sortObj(p.meta.stars)
    if (p.meta.notes && Object.keys(p.meta.notes).length) m.notes = sortObj(p.meta.notes)
    if (Object.keys(m).length) out.meta = m
  }
  return out
}

export function progressEqual(a, b) {
  if (!a || !b) return a === b
  return JSON.stringify(canonicalize(a)) === JSON.stringify(canonicalize(b))
}

export function hasAnyProgress(p) {
  if (!p) return false
  if (Object.keys(p.rows || {}).length) return true
  if (Object.keys(p.stars || {}).length) return true
  if ((p.events || []).length) return true
  if (Object.keys(p.notes || {}).length) return true
  if (p.goal !== 10) return true
  if (p.reviewGoal !== undefined && p.reviewGoal !== 20) return true
  if (getRound(p) > 1) return true
  if (Object.keys(p.visited || {}).length) return true
  if (p.session) return true
  if (p.meta && Object.keys(p.meta).length) return true
  return false
}

export function sanitizeForUpload(p, validIds) {
  const rows = {}
  for (const [id, r] of Object.entries(p.rows || {})) {
    if (!hasId(validIds, id) || !isPlainObject(r)) continue
    rows[id] = {
      state: VALID_STATES.has(r.state) ? r.state : 'LEARNING',
      step: Number.isSafeInteger(r.step) && r.step >= 0 ? r.step : 0,
      s: Number.isFinite(r.s) ? r.s : 0,
      d: Number.isFinite(r.d) ? r.d : 5,
      last: isValidTime(r.last) ? r.last : 0,
      due: isValidTime(r.due) ? r.due : 0,
      reps: Number.isSafeInteger(r.reps) && r.reps >= 0 ? r.reps : 0,
      wrong: Number.isSafeInteger(r.wrong) && r.wrong >= 0 ? r.wrong : 0,
      miss: Boolean(r.miss),
      lapses: Number.isSafeInteger(r.lapses) && r.lapses >= 0 ? r.lapses : 0
    }
  }
  const stars = {}
  for (const [id, v] of Object.entries(p.stars || {})) {
    if (v === true && hasId(validIds, id)) stars[id] = true
  }
  const seen = new Set(), events = []
  for (const e of p.events || []) {
    if (!e || !hasId(validIds, e.id) || !isValidTime(e.t)) continue
    const ok = Boolean(e.ok)
    const k = `${e.t}|${e.id}|${ok ? 1 : 0}`
    if (seen.has(k)) continue
    seen.add(k)
    events.push({ t: e.t, id: e.id, ok })
  }
  events.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || Number(a.ok) - Number(b.ok))

  const notes = {}
  for (const [id, text] of Object.entries(p.notes || {})) {
    if (hasId(validIds, id) && typeof text === 'string') notes[id] = text.slice(0, MAX_NOTE_LEN)
  }

  const out = {
    rows,
    stars,
    events,
    notes,
    goal: Number.isSafeInteger(p.goal) && p.goal >= 1 && p.goal <= 100 ? p.goal : 10,
    session: null
  }
  if (p.reviewGoal !== undefined && Number.isSafeInteger(p.reviewGoal) && p.reviewGoal >= 0 && p.reviewGoal <= 100) {
    out.reviewGoal = p.reviewGoal
  }
  if (p.pass !== undefined && Number.isSafeInteger(p.pass) && p.pass >= 1) {
    out.pass = p.pass
  }
  if (isPlainObject(p.visited)) {
    const visited = {}
    for (const [id, v] of Object.entries(p.visited)) {
      if (v === true && hasId(validIds, id)) visited[id] = true
    }
    out.visited = visited
  }
  if (p.session) {
    try {
      out.session = validateSession(p.session, validIds)
    } catch {
      out.session = null
    }
  }
  if (isPlainObject(p.meta)) {
    const m = {}
    for (const k of ['goalAt', 'reviewGoalAt', 'sessionAt']) {
      if (isValidTime(p.meta[k]) && p.meta[k] >= 0) m[k] = p.meta[k]
    }
    if (isPlainObject(p.meta.stars)) {
      const ms = {}
      for (const [id, entry] of Object.entries(p.meta.stars)) {
        if (hasId(validIds, id) && isPlainObject(entry) && typeof entry.on === 'boolean' && isValidTime(entry.t) && entry.t >= 0) {
          ms[id] = { on: entry.on, t: entry.t }
        }
      }
      if (Object.keys(ms).length) m.stars = ms
    }
    if (isPlainObject(p.meta.notes)) {
      const mn = {}
      for (const [id, t] of Object.entries(p.meta.notes)) {
        if (hasId(validIds, id) && isValidTime(t) && t >= 0) mn[id] = t
      }
      if (Object.keys(mn).length) m.notes = mn
    }
    if (Object.keys(m).length) out.meta = m
  }
  return out
}

export function mergeProgress(localRaw, remoteRaw, validIds, { preserveLocalSession = false } = {}) {
  const local = sanitizeForUpload(localRaw, validIds)
  if (!remoteRaw) return { merged: local, changed: false }
  const remote = validateRemoteProgress(remoteRaw, validIds)

  // 1. Events: union + dedupe + deterministic sort
  const eventSet = new Set(), events = []
  for (const list of [local.events, remote.events]) {
    for (const e of list) {
      const k = `${e.t}|${e.id}|${e.ok ? 1 : 0}`
      if (eventSet.has(k)) continue
      eventSet.add(k)
      events.push({ t: e.t, id: e.id, ok: e.ok })
    }
  }
  events.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0) || Number(a.ok) - Number(b.ok))

  // 2. Rows: latest row per id
  const rows = {}
  const rowIds = new Set([...Object.keys(local.rows), ...Object.keys(remote.rows)])
  for (const id of rowIds) {
    rows[id] = pickLatestRow(local.rows[id], remote.rows[id])
  }

  // 3. Stars: LWW including removals via meta.stars tombstones
  const stars = {}, metaStars = {}
  const starIds = new Set([
    ...Object.keys(local.stars),
    ...Object.keys(remote.stars),
    ...Object.keys(local.meta?.stars || {}),
    ...Object.keys(remote.meta?.stars || {})
  ])
  for (const id of starIds) {
    const lOn = local.stars[id] === true
    const rOn = remote.stars[id] === true
    const lm = local.meta?.stars?.[id]
    const rm = remote.meta?.stars?.[id]
    const lRec = lm ? { on: lm.on, t: lm.t } : (lOn ? { on: true, t: 0 } : null)
    const rRec = rm ? { on: rm.on, t: rm.t } : (rOn ? { on: true, t: 0 } : null)
    let win
    if (lRec && rRec) {
      if (lRec.t > rRec.t) win = lRec
      else if (rRec.t > lRec.t) win = rRec
      else win = { on: lRec.on || rRec.on, t: lRec.t }
    } else {
      win = lRec || rRec
    }
    if (win) {
      if (win.on) stars[id] = true
      if (win.t > 0) metaStars[id] = { on: win.on, t: win.t }
    }
  }

  // 4. Goals: LWW via meta.goalAt / meta.reviewGoalAt
  const lGoalAt = local.meta?.goalAt || 0
  const rGoalAt = remote.meta?.goalAt || 0
  let goal, goalAt
  if (lGoalAt > rGoalAt) { goal = local.goal; goalAt = lGoalAt }
  else if (rGoalAt > lGoalAt) { goal = remote.goal; goalAt = rGoalAt }
  else {
    goal = local.goal === remote.goal ? local.goal : (local.goal !== 10 && remote.goal === 10 ? local.goal : remote.goal !== 10 && local.goal === 10 ? remote.goal : Math.max(local.goal, remote.goal))
    goalAt = lGoalAt
  }

  const lRevGoal = getReviewGoalValue(local)
  const rRevGoal = getReviewGoalValue(remote)
  const lRevGoalAt = local.meta?.reviewGoalAt || 0
  const rRevGoalAt = remote.meta?.reviewGoalAt || 0
  let reviewGoal, reviewGoalAt
  if (lRevGoalAt > rRevGoalAt) { reviewGoal = lRevGoal; reviewGoalAt = lRevGoalAt }
  else if (rRevGoalAt > lRevGoalAt) { reviewGoal = rRevGoal; reviewGoalAt = rRevGoalAt }
  else {
    reviewGoal = lRevGoal === rRevGoal ? lRevGoal : (lRevGoal !== 20 && rRevGoal === 20 ? lRevGoal : rRevGoal !== 20 && lRevGoal === 20 ? rRevGoal : Math.max(lRevGoal, rRevGoal))
    reviewGoalAt = lRevGoalAt
  }

  // 5. Pass & visited: monotonic pass; union visited within same pass
  const lPass = getRound(local), rPass = getRound(remote)
  const pass = Math.max(lPass, rPass)
  let visited
  if (lPass > rPass) {
    visited = local.visited ? { ...local.visited } : (pass > 1 ? {} : undefined)
  } else if (rPass > lPass) {
    visited = remote.visited ? { ...remote.visited } : (pass > 1 ? {} : undefined)
  } else if (local.visited || remote.visited || pass > 1) {
    visited = { ...(local.visited || {}), ...(remote.visited || {}) }
  }

  // 6. Notes: LWW via meta.notes, with safe non-empty fallback
  const notes = {}, metaNotes = {}
  const noteIds = new Set([
    ...Object.keys(local.notes),
    ...Object.keys(remote.notes),
    ...Object.keys(local.meta?.notes || {}),
    ...Object.keys(remote.meta?.notes || {})
  ])
  for (const id of noteIds) {
    const lt = local.meta?.notes?.[id] || 0
    const rt = remote.meta?.notes?.[id] || 0
    const lv = local.notes[id]
    const rv = remote.notes[id]
    let val, t
    if (lt > rt) { val = lv; t = lt }
    else if (rt > lt) { val = rv; t = rt }
    else {
      t = lt
      if (lv === rv) val = lv
      else if (lv && !rv) val = lv
      else if (rv && !lv) val = rv
      else if (lv && rv) val = lv.length > rv.length ? lv : (rv.length > lv.length ? rv : (lv < rv ? lv : rv))
    }
    if (typeof val === 'string' && val.length > 0) notes[id] = val
    if (t > 0) metaNotes[id] = t
  }

  // 7. Session: never disrupt active quiz; otherwise LWW via meta.sessionAt
  let session = null, sessionAt = 0
  const lSesAt = local.meta?.sessionAt || 0
  const rSesAt = remote.meta?.sessionAt || 0
  if (preserveLocalSession) {
    session = local.session ? structuredClone(local.session) : null
    sessionAt = lSesAt
  } else if (lSesAt > rSesAt) {
    session = local.session ? structuredClone(local.session) : null
    sessionAt = lSesAt
  } else if (rSesAt > lSesAt) {
    session = remote.session ? structuredClone(remote.session) : null
    sessionAt = rSesAt
  } else {
    session = local.session ? structuredClone(local.session) : (remote.session ? structuredClone(remote.session) : null)
    sessionAt = lSesAt
  }

  const merged = { rows, stars, events, notes, goal, session }
  if (local.reviewGoal !== undefined || remote.reviewGoal !== undefined || reviewGoal !== 20 || reviewGoalAt > 0) {
    merged.reviewGoal = reviewGoal
  }
  if (pass > 1 || local.pass !== undefined || remote.pass !== undefined) {
    merged.pass = pass
  }
  if (visited !== undefined) {
    merged.visited = visited
  }
  const meta = {}
  if (goalAt > 0) meta.goalAt = goalAt
  if (reviewGoalAt > 0) meta.reviewGoalAt = reviewGoalAt
  if (sessionAt > 0) meta.sessionAt = sessionAt
  if (Object.keys(metaStars).length) meta.stars = metaStars
  if (Object.keys(metaNotes).length) meta.notes = metaNotes
  if (Object.keys(meta).length) merged.meta = meta

  return { merged, changed: !progressEqual(local, merged) }
}

async function readJsonWithLimit(res) {
  const cl = Number(res.headers?.get?.('content-length'))
  if (Number.isFinite(cl) && cl > MAX_SYNC_BYTES) fail('서버 응답 크기가 16 MiB 제한을 초과했습니다.')
  const text = await res.text()
  if (utf8ByteLength(text) > MAX_SYNC_BYTES) fail('서버 응답 크기가 16 MiB 제한을 초과했습니다.')
  try {
    return JSON.parse(text)
  } catch {
    fail('서버 응답 JSON을 해석할 수 없습니다.')
  }
}

export function createSyncController(opts) {
  const {
    fetchImpl = (...a) => globalThis.fetch(...a),
    locationImpl = () => globalThis.location,
    isOnline = () => typeof navigator === 'undefined' ? true : navigator.onLine !== false,
    isVisible = () => typeof document === 'undefined' ? true : document.visibilityState === 'visible',
    getPackId,
    getValidIds,
    getLocal,
    isStudyActive = () => false,
    applyMerged,
    loadConfig,
    saveConfig,
    onStateChange = () => {},
    debounceMs = 1500,
    pollMs = 30000,
    minFocusIntervalMs = 5000,
    maxConflictRetries = 4,
    retryDelaysMs = [5000, 15000, 30000, 60000],
    nowFn = () => Date.now()
  } = opts

  let config = null // { enabled, accountTag, packId, revision, lastSyncedAt }
  let status = 'disconnected' // disconnected | idle | syncing | synced | offline | auth_error | error
  let error = null
  let dirty = false
  let localVersion = 0
  let epoch = 0
  let inFlight = null
  let pendingSync = false
  let activeAbort = null
  let debounceTimer = null
  let pollTimer = null
  let retryTimer = null
  let retryStep = 0
  let lastAttemptAt = 0

  function emit() {
    onStateChange(getState())
  }

  function clearTimers() {
    clearTimeout(debounceTimer); debounceTimer = null
    clearTimeout(retryTimer); retryTimer = null
    clearInterval(pollTimer); pollTimer = null
  }

  function abortInFlight() {
    if (activeAbort) {
      try { activeAbort.abort() } catch {}
      activeAbort = null
    }
  }

  function isConnected() {
    const pid = getPackId()
    return Boolean(config?.enabled && config.accountTag && pid && config.packId === pid && isAllowedOrigin(locationImpl()))
  }

  function startPolling() {
    clearInterval(pollTimer); pollTimer = null
    if (!isConnected() || !isVisible() || status === 'auth_error') return
    pollTimer = setInterval(() => {
      if (!isConnected() || !isVisible() || !isOnline() || status === 'auth_error') return
      syncNow().catch(() => {})
    }, pollMs)
  }

  function stopPolling() {
    clearInterval(pollTimer); pollTimer = null
  }

  function scheduleRetry() {
    clearTimeout(retryTimer); retryTimer = null
    if (!isConnected() || !isOnline() || status === 'auth_error') return
    const delay = retryDelaysMs[Math.min(retryStep, retryDelaysMs.length - 1)]
    retryStep++
    retryTimer = setTimeout(() => {
      retryTimer = null
      if (isConnected() && isOnline() && status !== 'auth_error') {
        syncNow().catch(() => {})
      }
    }, delay)
  }

  function getState() {
    const pid = getPackId()
    const allowed = isAllowedOrigin(locationImpl())
    const connected = isConnected()
    return {
      connected,
      status: connected ? status : 'disconnected',
      error: connected ? error : error,
      revision: connected && Number.isSafeInteger(config?.revision) ? config.revision : null,
      lastSyncedAt: connected ? (config?.lastSyncedAt || null) : null,
      dirty,
      packId: pid,
      allowed,
      real: Boolean(pid)
    }
  }

  async function persistConfig() {
    if (!config) return
    await saveConfig({ ...config })
  }

  async function runSyncOnce(myEpoch, { forceGet = false } = {}) {
    if (myEpoch !== epoch) return false
    const pid = getPackId()
    const loc = locationImpl()
    if (!pid || !config?.enabled || config.packId !== pid || !isValidAccountTag(config.accountTag)) {
      status = 'disconnected'
      emit()
      return false
    }
    if (!isAllowedOrigin(loc)) {
      status = 'error'
      error = '자동 동기화는 HTTPS 또는 로컬 주소에서만 사용할 수 있습니다.'
      emit()
      return false
    }
    if (!isOnline()) {
      status = 'offline'
      error = null
      emit()
      return false
    }

    const url = syncUrl(loc.origin, pid)
    const accountTagHeader = config.accountTag.trim()
    const validIds = getValidIds()

    status = 'syncing'
    error = null
    lastAttemptAt = nowFn()
    emit()

    for (let attempt = 0; attempt <= maxConflictRetries; attempt++) {
      if (myEpoch !== epoch) return false
      const ac = new AbortController()
      activeAbort = ac

      // A saved revision can belong to a different tab or precede a local restore.
      let serverProgress = null
      let baseRev = config.revision
      let shouldPut = dirty

      {
        let res
        try {
          res = await fetchImpl(url, {
            method: 'GET',
            headers: { 'X-VM-Account': accountTagHeader, Accept: 'application/json' },
            cache: 'no-store',
            credentials: 'same-origin',
            redirect: 'error', signal: ac.signal
          })
        } catch (e) {
          if (myEpoch !== epoch || ac.signal.aborted) return false
          throw e
        }
        if (myEpoch !== epoch) return false
        if (res.status === 401) {
          status = 'auth_error'
          error = '처음 연결한 ChatGPT 계정으로 다시 로그인해 주세요.'
          stopPolling()
          emit()
          return false
        }
        if (!res.ok) throw Error(`서버 응답 오류 (HTTP ${res.status})`)

        const data = await readJsonWithLimit(res)
        if (myEpoch !== epoch) return false
        const remote = validateGetResponse(data, validIds)
        baseRev = remote.revision
        serverProgress = remote.progress

        if (remote.progress === null) {
          const cur = getLocal()
          shouldPut = dirty || hasAnyProgress(cur)
        } else {
          const vBefore = localVersion
          const cur = getLocal()
          const { merged, changed } = mergeProgress(cur, remote.progress, validIds, {
            preserveLocalSession: isStudyActive()
          })
          if (changed) {
            await applyMerged(merged)
            if (myEpoch !== epoch) return false
          }
          const latest = getLocal()
          shouldPut = localVersion !== vBefore || !progressEqual(sanitizeForUpload(latest, validIds), remote.progress)
        }

        if (!shouldPut) {
          config.revision = baseRev
          config.lastSyncedAt = nowFn()
          dirty = false
          retryStep = 0
          status = 'synced'
          error = null
          await persistConfig()
          if (myEpoch !== epoch) return false
          emit()
          return true
        }
      }

      // PUT local/merged progress
      if (myEpoch !== epoch) return false
      const vPut = localVersion
      const uploadProgress = sanitizeForUpload(getLocal(), validIds)
      // Preserve a newer cursor on the server while an older quiz stays open locally.
      if ((serverProgress?.meta?.sessionAt || 0) > (uploadProgress.meta?.sessionAt || 0)) {
        uploadProgress.session = serverProgress.session
        ;(uploadProgress.meta ??= {}).sessionAt = serverProgress.meta.sessionAt
        if (progressEqual(uploadProgress, serverProgress)) {
          config.revision = baseRev
          config.lastSyncedAt = nowFn()
          status = 'synced'
          dirty = false
          await persistConfig()
          emit()
          return true
        }
      }
      const body = JSON.stringify({ revision: baseRev, progress: uploadProgress })
      if (utf8ByteLength(body) > MAX_SYNC_BYTES) {
        status = 'error'
        error = '동기화 데이터 크기가 16 MiB 제한을 초과했습니다.'
        emit()
        return false
      }

      let putRes
      try {
        putRes = await fetchImpl(url, {
          method: 'PUT',
          headers: {
            'X-VM-Account': accountTagHeader,
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body,
          cache: 'no-store',
          credentials: 'same-origin',
          redirect: 'error', signal: ac.signal
        })
      } catch (e) {
        if (myEpoch !== epoch || ac.signal.aborted) return false
        throw e
      }
      if (myEpoch !== epoch) return false

      if (putRes.status === 401) {
        status = 'auth_error'
        error = '처음 연결한 ChatGPT 계정으로 다시 로그인해 주세요.'
        stopPolling()
        emit()
        return false
      }
      if (putRes.status === 409) {
        // Conflict: loop will refetch (GET), merge with current local, and retry PUT
        continue
      }
      if (putRes.status === 413) {
        status = 'error'
        error = '서버 허용 크기(16 MiB)를 초과했습니다.'
        emit()
        return false
      }
      if (!putRes.ok) throw Error(`서버 저장 오류 (HTTP ${putRes.status})`)

      const putData = await readJsonWithLimit(putRes)
      if (myEpoch !== epoch) return false
      const { revision: nextRev } = validatePutResponse(putData)

      config.revision = nextRev
      config.lastSyncedAt = nowFn()
      retryStep = 0
      await persistConfig()
      if (myEpoch !== epoch) return false

      if (localVersion === vPut) {
        dirty = false
        status = 'synced'
        error = null
        emit()
        return true
      } else {
        // An edit occurred while PUT was in flight; keep dirty and push next!
        dirty = true
        status = 'idle'
        pendingSync = true
        emit()
        return true
      }
    }

    // Exhausted conflict retries
    dirty = true
    status = 'error'
    error = '다른 기기와 동시에 수정되어 충돌이 계속 발생했습니다. 잠시 후 다시 시도합니다.'
    scheduleRetry()
    emit()
    return false
  }

  async function syncNow(options = {}) {
    if (!isConnected()) return false
    if (inFlight) {
      pendingSync = true
      return inFlight
    }
    clearTimeout(debounceTimer); debounceTimer = null
    clearTimeout(retryTimer); retryTimer = null
    const myEpoch = epoch
    const run = (async () => {
      try {
        return await runSyncOnce(myEpoch, options)
      } catch (e) {
        if (myEpoch !== epoch) return false
        if (!isOnline()) {
          status = 'offline'
          error = null
        } else {
          status = 'error'
          error = e?.message || '동기화 중 오류가 발생했습니다.'
          scheduleRetry()
        }
        emit()
        return false
      } finally {
        if (activeAbort && myEpoch === epoch) activeAbort = null
        inFlight = null
        if (pendingSync && myEpoch === epoch && isConnected() && isOnline() && status !== 'auth_error') {
          pendingSync = false
          syncNow().catch(() => {})
        } else {
          pendingSync = false
        }
      }
    })()
    inFlight = run
    return run
  }

  async function init() {
    epoch++
    abortInFlight()
    clearTimers()
    error = null
    retryStep = 0
    const saved = await loadConfig()
    const pid = getPackId()
    if (saved && saved.enabled && pid && saved.packId === pid && isValidAccountTag(saved.accountTag)) {
      config = {
        enabled: true,
        accountTag: saved.accountTag.trim(),
        packId: pid,
        revision: Number.isSafeInteger(saved.revision) ? saved.revision : null,
        lastSyncedAt: saved.lastSyncedAt || null
      }
      status = isOnline() ? 'idle' : 'offline'
      emit()
      startPolling()
      if (isOnline()) await syncNow({ forceGet: true })
    } else {
      config = null
      status = 'disconnected'
      emit()
    }
  }

  async function connect(rawAccountTag) {
    const pid = getPackId()
    if (!pid) {
      error = '자동 동기화는 내 데이터팩을 불러온 뒤 사용할 수 있습니다.'
      emit()
      throw Error(error)
    }
    if (!isAllowedOrigin(locationImpl())) {
      error = '자동 동기화는 HTTPS 또는 로컬 주소에서만 사용할 수 있습니다.'
      emit()
      throw Error(error)
    }
    const accountTag = String(rawAccountTag || '').trim()
    if (!isValidAccountTag(accountTag)) {
      error = '계정을 확인할 수 없습니다. 다시 로그인해 주세요.'
      emit()
      throw Error(error)
    }
    if (!isOnline()) {
      error = '인터넷에 연결된 상태에서 동기화를 연결해 주세요.'
      emit()
      throw Error(error)
    }

    epoch++
    abortInFlight()
    clearTimers()
    retryStep = 0
    const myEpoch = epoch

    // Temporarily set config to verify account and perform initial merge/sync
    const prevConfig = config
    config = { enabled: true, accountTag, packId: pid, revision: null, lastSyncedAt: null }
    let ok = false
    try {
      ok = await syncNow({ forceGet: true })
    } catch {
      ok = false
    }
    if (myEpoch !== epoch) return false
    if (!ok) {
      const failMsg = error || '동기화 연결에 실패했습니다.'
      config = prevConfig
      status = prevConfig?.enabled ? 'error' : 'disconnected'
      error = failMsg
      emit()
      throw Error(failMsg)
    }
    startPolling()
    return true
  }

  async function disconnect() {
    epoch++
    abortInFlight()
    clearTimers()
    config = null
    dirty = false
    pendingSync = false
    retryStep = 0
    status = 'disconnected'
    error = null
    await saveConfig({ enabled: false })
    emit()
  }

  function markDirty() {
    localVersion++
    if (!isConnected()) return
    dirty = true
    if (!isOnline()) {
      status = 'offline'
      emit()
      return
    }
    if (status === 'auth_error') return
    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => {
      debounceTimer = null
      if (isConnected() && isOnline() && status !== 'auth_error') {
        syncNow().catch(() => {})
      }
    }, debounceMs)
  }

  function onFocus() {
    if (!isConnected()) return
    startPolling()
    if (!isOnline() || status === 'auth_error') return
    if (dirty || nowFn() - lastAttemptAt >= minFocusIntervalMs) {
      syncNow().catch(() => {})
    }
  }

  function onVisibilityChange() {
    if (isVisible()) {
      onFocus()
    } else {
      stopPolling()
    }
  }

  function onOnline() {
    if (!isConnected()) return
    retryStep = 0
    if (status === 'offline') status = 'idle'
    emit()
    startPolling()
    if (status !== 'auth_error') syncNow().catch(() => {})
  }

  function onOffline() {
    if (!isConnected()) return
    clearTimeout(debounceTimer); debounceTimer = null
    clearTimeout(retryTimer); retryTimer = null
    status = 'offline'
    error = null
    emit()
  }

  async function onPackChanged() {
    dirty = false
    localVersion++
    await init()
  }

  function destroy() {
    epoch++
    abortInFlight()
    clearTimers()
  }

  return {
    init,
    connect,
    disconnect,
    markDirty,
    syncNow,
    onFocus,
    onVisibilityChange,
    onOnline,
    onOffline,
    onPackChanged,
    getState,
    destroy
  }
}
