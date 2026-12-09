import Dexie, { type Table } from 'dexie'
import type { Meta, QueryWords, Question, ReviewResult, SeedFile, Stats, StudyStore, Word } from './types'

type LogRow = { id?: number; wordId: number; result: ReviewResult | string; reviewedAt: string }
type SettingRow = { key: string; value: unknown }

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

function dayKey(iso: string): string {
  return iso.slice(0, 10)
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
      const [words, learned, questions, sources] = await Promise.all([
        db.words.count(),
        db.progress.count(),
        db.questions.count(),
        db.settings.get('sources'),
      ])
      return {
        words,
        learned,
        questions,
        sources: (sources?.value as Meta['sources']) ?? [],
      }
    },

    async words(params: QueryWords = {}) {
      await ensureInit()
      let rows = await db.words.toArray()
      const q = params.q?.trim().toLowerCase()

      if (params.level) rows = rows.filter((w) => w.tags.includes(params.level!.toUpperCase()))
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

    async review(limit = 20) {
      await ensureInit()
      const progress = await db.progress.toArray()
      const byId = new Map(progress.map((p) => [p.wordId, p]))
      const now = new Date().toISOString()

      const rows = (await db.words.toArray())
        .filter((w) => {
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
      const base = existing ?? {
        wordId,
        status: 'NEW',
        correctCount: 0,
        wrongCount: 0,
        streak: 0,
        ease: 2.5,
        interval: 0,
        dueAt: new Date().toISOString(),
      }

      let { status, correctCount, wrongCount, streak, ease, interval } = base

      if (result === 'KNOW') {
        correctCount += 1
        streak += 1
        interval = interval === 0 ? 1 : Math.max(1, Math.round(interval * ease))
        ease = Math.min(3, ease + 0.1)
        status = streak >= 3 ? 'MASTERED' : 'LEARNING'
      } else if (result === 'FUZZY') {
        correctCount += 1
        streak = 0
        interval = 1
        status = 'LEARNING'
      } else {
        wrongCount += 1
        streak = 0
        interval = 0
        ease = Math.max(1.3, ease - 0.2)
        status = 'LEARNING'
      }

      const dueAt = new Date(Date.now() + interval * 24 * 60 * 60 * 1000).toISOString()

      await db.transaction('rw', db.progress, db.logs, async () => {
        await db.progress.put({
          wordId,
          status,
          correctCount,
          wrongCount,
          streak,
          ease,
          interval,
          dueAt,
          updatedAt: new Date().toISOString(),
        })
        await db.logs.add({ wordId, result, reviewedAt: new Date().toISOString() })
      })
    },

    async stats() {
      await ensureInit()
      const [total, progress, logs] = await Promise.all([
        db.words.count(),
        db.progress.toArray(),
        db.logs.toArray(),
      ])
      const today = dayKey(new Date().toISOString())
      const known = logs.filter((l) => l.result === 'KNOW').length
      return {
        total,
        newCount: progress.filter((p) => p.status === 'NEW').length,
        learning: progress.filter((p) => p.status === 'LEARNING').length,
        mastered: progress.filter((p) => p.status === 'MASTERED').length,
        todayReviews: logs.filter((l) => dayKey(l.reviewedAt) === today).length,
        accuracy: logs.length ? Math.round((known / logs.length) * 100) : 0,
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
