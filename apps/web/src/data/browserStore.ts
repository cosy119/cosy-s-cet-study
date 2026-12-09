import Dexie, { type Table } from 'dexie'
import type { Meta, QueryWords, Question, ReviewResult, SeedFile, Stats, StudyStore, Word } from './types'
import { applyReview } from './srs'
import { buildCategoryStats, buildDaily, buildResultMix, computeStreak, dateKey, endOfToday } from './stats'

type LogRow = { id?: number; wordId: number; result: ReviewResult | string; reviewedAt: string }
type SettingRow = { key: string; value: unknown }

/** 超高频功能词：背词队列里排最前面毫无意义，词库里仍然保留可查 */
export const FUNCTION_WORDS = new Set(
  'a an the and or but if of to in on at for with as is are was were be been being am do does did have has had i you he she it we they me him her us them my your his its our their this that these those not no so than then there here can could will would shall should may might must from by about into over up out off'.split(
    ' ',
  ),
)

class CetDB extends Dexie {
  words!: Table<Word, number>
  progress!: Table<import('./types').Progress, number>
  logs!: Table<LogRow, number>
  questions!: Table<Question, number>
  settings!: Table<SettingRow, string>

  constructor() {
    super('cet-study')
    this.version(1).stores({
      words: 'id, word, frequency, *tags',
      progress: 'wordId, status, dueAt',
      logs: '++id, wordId, reviewedAt',
      questions: 'id',
      settings: 'key',
    })
  }
}

const db = new CetDB()
let initPromise: Promise<void> | null = null

async function ensureInit(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const count = await db.words.count()
      if (count > 0) return

      const url = `${import.meta.env.BASE_URL}data/seed.json`
      const res = await fetch(url)
      if (!res.ok) throw new Error(`无法加载 seed.json: ${res.status}`)
      const seed = (await res.json()) as SeedFile

      await db.transaction('rw', db.words, db.questions, db.settings, async () => {
        await db.words.bulkPut(seed.words)
        await db.questions.bulkPut(seed.questions)
        await db.settings.put({ key: 'sources', value: seed.sources })
        await db.settings.put({ key: 'seedVersion', value: seed.version })
      })
    })()
  }
  return initPromise
}

export function createBrowserStore(): StudyStore {
  return {
    mode: 'browser',

    async health() {
      await ensureInit()
      return { ok: true, mode: 'browser' }
    },

    async meta() {
      await ensureInit()
      const [words, learned, questions, sources, all] = await Promise.all([
        db.words.count(),
        db.progress.count(),
        db.questions.count(),
        db.settings.get('sources'),
        db.words.toArray(),
      ])
      const levelCounts: Record<string, number> = {}
      for (const w of all) for (const t of w.tags ?? []) levelCounts[t] = (levelCounts[t] ?? 0) + 1
      return {
        words,
        learned,
        questions,
        sources: (sources?.value as Meta['sources']) ?? [],
        levelCounts,
      }
    },

    async words(params: QueryWords = {}) {
      await ensureInit()
      let rows = await db.words.toArray()
      const q = params.q?.trim().toLowerCase()

      if (params.level) {
        const levels = params.level
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean)
        if (levels.length) rows = rows.filter((w) => (w.tags ?? []).some((t) => levels.includes(t)))
      }
      if (params.primary && params.level) {
        const first = params.level.split(',')[0]?.trim().toUpperCase()
        if (first) rows = rows.filter((w) => (w.primaryLevel ?? '') === first)
      }
      if (params.skipStop) rows = rows.filter((w) => !FUNCTION_WORDS.has(w.word))
      if (q) rows = rows.filter((w) => w.word.includes(q) || w.definition.toLowerCase().includes(q))

      if (params.status) {
        const progress = await db.progress.toArray()
        const ids = new Set(progress.filter((p) => p.status === params.status).map((p) => p.wordId))
        rows = rows.filter((w) => ids.has(w.id))
      }

      rows.sort((a, b) => b.frequency - a.frequency || a.id - b.id)
      const total = rows.length
      const offset = params.offset ?? 0
      const limit = params.limit ?? 20
      return { total, items: rows.slice(offset, offset + limit) }
    },

    async review(limit = 20, level) {
      await ensureInit()
      const progress = await db.progress.toArray()
      const byId = new Map(progress.map((p) => [p.wordId, p]))
      const now = new Date().toISOString()
      const levels = (level ?? '')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)

      const rows = (await db.words.toArray())
        .filter((w) => {
          if (FUNCTION_WORDS.has(w.word)) return false
          if (levels.length && !(w.tags ?? []).some((t) => levels.includes(t))) return false
          const p = byId.get(w.id)
          return !p || p.dueAt <= now
        })
        .sort((a, b) => b.frequency - a.frequency)
        .slice(0, limit)

      return { items: rows }
    },

    async wrong(limit = 50) {
      await ensureInit()
      const progress = await db.progress.toArray()
      const ids = progress.filter((p) => p.wrongCount > 0).sort((a, b) => b.wrongCount - a.wrongCount)
      const words = await db.words.bulkGet(ids.slice(0, limit).map((p) => p.wordId))
      return { items: words.filter((w): w is Word => Boolean(w)) }
    },

    async record(wordId: number, result: ReviewResult) {
      await ensureInit()
      const existing = await db.progress.get(wordId)
      const now = new Date()
      const scheduled = applyReview(existing, result, now)

      let correctCount = existing?.correctCount ?? 0
      let wrongCount = existing?.wrongCount ?? 0
      let streak = existing?.streak ?? 0

      if (result === 'KNOW') {
        correctCount += 1
        streak += 1
      } else if (result === 'FUZZY') {
        correctCount += 1
        streak = 0
      } else {
        wrongCount += 1
        streak = 0
      }

      await db.transaction('rw', db.progress, db.logs, async () => {
        await db.progress.put({
          wordId,
          status: scheduled.status,
          correctCount,
          wrongCount,
          streak,
          ease: existing?.ease ?? 2.5,
          interval: scheduled.card.scheduled_days,
          dueAt: scheduled.card.due.toISOString(),
          stability: scheduled.card.stability,
          difficulty: scheduled.card.difficulty,
          reps: scheduled.card.reps,
          lapses: scheduled.card.lapses,
          fsrsState: scheduled.state,
          lastReview: now.toISOString(),
          scheduledDays: scheduled.card.scheduled_days,
          learningSteps: scheduled.card.learning_steps,
          updatedAt: now.toISOString(),
        })
        await db.logs.add({ wordId, result, reviewedAt: now.toISOString() })
      })
    },

    async recordWord(word: string, result: ReviewResult) {
      await ensureInit()
      const row = await db.words.where('word').equals(word.toLowerCase()).first()
      if (!row) throw new Error(`词库里找不到「${word}」`)
      const existing = await db.progress.get(row.id)
      const now = new Date()
      const scheduled = applyReview(existing, result, now)

      let correctCount = existing?.correctCount ?? 0
      let wrongCount = existing?.wrongCount ?? 0
      let streak = existing?.streak ?? 0

      if (result === 'KNOW') {
        correctCount += 1
        streak += 1
      } else if (result === 'FUZZY') {
        correctCount += 1
        streak = 0
      } else {
        wrongCount += 1
        streak = 0
      }

      await db.transaction('rw', db.progress, db.logs, async () => {
        await db.progress.put({
          wordId: row.id,
          status: scheduled.status,
          correctCount,
          wrongCount,
          streak,
          ease: existing?.ease ?? 2.5,
          interval: scheduled.card.scheduled_days,
          dueAt: scheduled.card.due.toISOString(),
          stability: scheduled.card.stability,
          difficulty: scheduled.card.difficulty,
          reps: scheduled.card.reps,
          lapses: scheduled.card.lapses,
          fsrsState: scheduled.state,
          lastReview: now.toISOString(),
          scheduledDays: scheduled.card.scheduled_days,
          learningSteps: scheduled.card.learning_steps,
          updatedAt: now.toISOString(),
        })
        await db.logs.add({ wordId: row.id, result, reviewedAt: now.toISOString() })
      })
    },

    async stats() {
      await ensureInit()
      const [total, progress, logs, words] = await Promise.all([
        db.words.count(),
        db.progress.toArray(),
        db.logs.toArray(),
        db.words.toArray(),
      ])
      const today = dateKey(new Date())
      const resultMix = buildResultMix(logs)
      const learned = progress.length

      return {
        total,
        newCount: Math.max(0, total - learned),
        learning: progress.filter((p) => p.status === 'LEARNING').length,
        mastered: progress.filter((p) => p.status === 'MASTERED').length,
        todayReviews: logs.filter((l) => dateKey(l.reviewedAt) === today).length,
        accuracy: logs.length ? Math.round((resultMix.KNOW / logs.length) * 100) : 0,
        dueToday: progress.filter((p) => new Date(p.dueAt) <= endOfToday()).length,
        streakDays: computeStreak(logs),
        daily: buildDaily(logs),
        resultMix,
        categories: buildCategoryStats(words),
      }
    },

    async questions() {
      await ensureInit()
      return { items: await db.questions.toArray() }
    },

    async submit(answers) {
      await ensureInit()
      const questions = await db.questions.toArray()
      const map = new Map(questions.map((q) => [q.id, q.answer]))
      const score = answers.filter((a) => map.get(a.questionId) === a.answer).length
      return { score, total: questions.length }
    },

    async exportData() {
      await ensureInit()
      const [words, progress, logs, questions, settings] = await Promise.all([
        db.words.toArray(),
        db.progress.toArray(),
        db.logs.toArray(),
        db.questions.toArray(),
        db.settings.toArray(),
      ])
      return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), words, progress, logs, questions, settings }, null, 2)
    },

    async importData(json: string) {
      const data = JSON.parse(json) as {
        words?: Word[]
        progress?: import('./types').Progress[]
        logs?: LogRow[]
        questions?: Question[]
        settings?: SettingRow[]
      }
      await db.transaction('rw', db.words, db.progress, db.logs, db.questions, db.settings, async () => {
        await Promise.all([
          db.words.clear(),
          db.progress.clear(),
          db.logs.clear(),
          db.questions.clear(),
          db.settings.clear(),
        ])
        if (data.words) await db.words.bulkPut(data.words)
        if (data.progress) await db.progress.bulkPut(data.progress)
        if (data.logs) await db.logs.bulkPut(data.logs)
        if (data.questions) await db.questions.bulkPut(data.questions)
        if (data.settings) await db.settings.bulkPut(data.settings)
      })
    },
  }
}
