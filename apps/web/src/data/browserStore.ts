import Dexie, { type Table } from 'dexie'
import type {
  AdvancedSeedFile,
  Meta,
  QueryWords,
  Question,
  ReviewResult,
  SeedFile,
  Stats,
  StudyStore,
  Word,
} from './types'
import { applyReview } from './srs'
import { buildCategoryStats, buildDaily, buildResultMix, computeStreak, dateKey, endOfToday } from './stats'

type LogRow = { id?: number; wordId: number; result: ReviewResult | string; reviewedAt: string }
type SettingRow = { key: string; value: unknown }

/** 超高频功能词：背词队列里排最前面毫无意义，词库里仍然保留可查 */
export const FUNCTION_WORDS = new Set(
  (
    'a an the and or but if of to in on at for with as is are was were be been being am do does did have has had i you he she it we they me him her us them my your his its our their this that these those not no so than then there here can could will would shall should may might must from by about into over up out off ' +
    'more most one very many much such also only just even still all some any each every both other another same own well time year people thing things way lot lots'
  ).split(' '),
)

/** 新词档位优先级：先四级，再六级，最后才是高中及以前和雅思托福独有词 */
const NEW_WORD_RANK: Record<string, number> = { CET4: 0, CET6: 1, BASIC: 2, IELTS: 3, TOEFL: 3 }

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
let advPromise: Promise<void> | null = null

/** 雅思/托福档的词只在 advanced 分片里 */
const ADVANCED_LEVELS = new Set(['IELTS', 'TOEFL'])

const CORE_FILE = 'data/seed.json'
const ADVANCED_FILE = 'data/seed.advanced.json'
/**
 * 内容版本：题目、短语这类「非进度」数据更新后，老库要能刷新。
 * 和 seed.json 里的 version 保持一致，不一致时只重灌题目并更新计数，不动学习进度。
 */
const CONTENT_VERSION = '2.2.0'

async function fetchSeed<T>(file: string): Promise<T> {
  const res = await fetch(`${import.meta.env.BASE_URL}${file}`)
  if (!res.ok) throw new Error(`无法加载 ${file}: ${res.status}`)
  return (await res.json()) as T
}

function parseLevels(level?: string): string[] {
  return (level ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
}

async function ensureInit(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const count = await db.words.count()
      if (count > 0) {
        // 老版本是一次性灌全量 seed.json 的，升级后补一个标记，避免重复下载
        const adv = await db.settings.get('advancedLoaded')
        if (!adv) await db.settings.put({ key: 'advancedLoaded', value: true })

        // 内容版本变了（比如题库从 5 题扩到 45 题）：只刷题目与计数，进度保留
        const stored = await db.settings.get('seedVersion')
        if (stored?.value !== CONTENT_VERSION) {
          try {
            const seed = await fetchSeed<SeedFile>(CORE_FILE)
            await db.transaction('rw', db.questions, db.settings, async () => {
              await db.questions.clear()
              await db.questions.bulkPut(seed.questions ?? [])
              await db.settings.put({ key: 'seedVersion', value: seed.version })
              if (seed.levelCounts) await db.settings.put({ key: 'levelCounts', value: seed.levelCounts })
              if (seed.totalWords) await db.settings.put({ key: 'totalWords', value: seed.totalWords })
            })
          } catch {
            /* 离线或静态文件缺失时不阻塞，下次再刷 */
          }
        }
        return
      }

      const seed = await fetchSeed<SeedFile>(CORE_FILE)

      await db.transaction('rw', db.words, db.questions, db.settings, async () => {
        await db.words.bulkPut(seed.words)
        await db.questions.bulkPut(seed.questions)
        await db.settings.put({ key: 'sources', value: seed.sources })
        await db.settings.put({ key: 'seedVersion', value: seed.version })
        await db.settings.put({ key: 'advancedLoaded', value: false })
        // 分档计数与总量存全量值，界面显示真实规模，不随分片加载变化
        if (seed.levelCounts) await db.settings.put({ key: 'levelCounts', value: seed.levelCounts })
        if (seed.totalWords) await db.settings.put({ key: 'totalWords', value: seed.totalWords })
        if (seed.advanced?.count) await db.settings.put({ key: 'advancedCount', value: seed.advanced.count })
      })
    })()
  }
  return initPromise
}

/** 追加雅思/托福词库，幂等 */
async function ensureAdvanced(): Promise<void> {
  await ensureInit()
  if (await isAdvancedLoaded()) return
  if (!advPromise) {
    advPromise = (async () => {
      const adv = await fetchSeed<AdvancedSeedFile>(ADVANCED_FILE)
      await db.transaction('rw', db.words, db.settings, async () => {
        await db.words.bulkPut(adv.words ?? [])
        await db.settings.put({ key: 'advancedLoaded', value: true })
      })
    })().catch((err) => {
      advPromise = null
      throw err
    })
  }
  return advPromise
}

async function isAdvancedLoaded(): Promise<boolean> {
  const row = await db.settings.get('advancedLoaded')
  return Boolean(row?.value)
}

async function totalWords(): Promise<number> {
  const row = await db.settings.get('totalWords')
  const stored = Number(row?.value)
  return Number.isFinite(stored) && stored > 0 ? stored : db.words.count()
}

export function createBrowserStore(): StudyStore {
  return {
    mode: 'browser',

    async health() {
      await ensureInit()
      return { ok: true, mode: 'browser' }
    },

    loadAdvanced: ensureAdvanced,

    async advancedLoaded() {
      await ensureInit()
      return isAdvancedLoaded()
    },

    async meta() {
      await ensureInit()
      const [learned, questions, sources, storedCounts, total, advCount] = await Promise.all([
        db.progress.count(),
        db.questions.count(),
        db.settings.get('sources'),
        db.settings.get('levelCounts'),
        totalWords(),
        db.settings.get('advancedCount'),
      ])

      // 老库没有存 levelCounts，按当前词表现算一次并落盘
      let levelCounts = storedCounts?.value as Record<string, number> | undefined
      if (!levelCounts) {
        levelCounts = {}
        for (const w of await db.words.toArray()) {
          for (const t of w.tags ?? []) levelCounts[t] = (levelCounts[t] ?? 0) + 1
        }
        await db.settings.put({ key: 'levelCounts', value: levelCounts })
      }

      return {
        words: total,
        learned,
        questions,
        sources: (sources?.value as Meta['sources']) ?? [],
        levelCounts,
        advancedCount: Number(advCount?.value) || undefined,
      }
    },

    async words(params: QueryWords = {}) {
      await ensureInit()
      const levels = parseLevels(params.level)

      // 雅思/托福档、搜索、按学习状态筛选都需要完整词表才准确
      if (levels.some((lv) => ADVANCED_LEVELS.has(lv)) || params.q?.trim() || params.status) {
        await ensureAdvanced()
      }

      let rows = await db.words.toArray()
      const q = params.q?.trim().toLowerCase()

      if (levels.length) rows = rows.filter((w) => (w.tags ?? []).some((t) => levels.includes(t)))
      if (params.primary && levels.length) {
        const first = levels[0]
        rows = rows.filter((w) => (w.primaryLevel ?? '') === first)
      }
      if (params.skipStop) rows = rows.filter((w) => !FUNCTION_WORDS.has(w.word))
      if (q) rows = rows.filter((w) => w.word.includes(q) || w.definition.toLowerCase().includes(q))

      if (params.status) {
        const progress = await db.progress.toArray()
        const ids = new Set(
          params.status === 'LEARNED'
            ? progress.map((p) => p.wordId)
            : progress.filter((p) => p.status === params.status).map((p) => p.wordId),
        )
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
      const levels = parseLevels(level)
      if (levels.some((lv) => ADVANCED_LEVELS.has(lv))) await ensureAdvanced()

      const progress = await db.progress.toArray()
      const byId = new Map(progress.map((p) => [p.wordId, p]))
      const now = new Date().toISOString()

      const rows = (await db.words.toArray()).filter((w) => {
        if (FUNCTION_WORDS.has(w.word)) return false
        if (levels.length && !(w.tags ?? []).some((t) => levels.includes(t))) return false
        const p = byId.get(w.id)
        return !p || p.dueAt <= now
      })

      // 到期复习词优先（越早到期越靠前），剩余名额再给词频最高的新词
      const due = rows
        .filter((w) => byId.has(w.id))
        .sort((a, b) => (byId.get(a.id)?.dueAt ?? '').localeCompare(byId.get(b.id)?.dueAt ?? ''))
        .slice(0, limit)
      // 到期复习词优先（越早到期越靠前），剩余名额再给新词。
      // 新词先按「档位匹配」排：选了雅思就优先 primaryLevel=IELTS 的词，
      // 否则四级词只要带雅思标签也会挤到最前面，看起来像选错了档。
      const fresh = rows
        .filter((w) => !byId.has(w.id))
        .sort((a, b) => {
          const rank = (w: (typeof rows)[number]) => {
            const p = w.primaryLevel ?? 'BASIC'
            const i = levels.indexOf(p)
            if (i >= 0) return i
            return levels.length + (NEW_WORD_RANK[p] ?? 2)
          }
          return rank(a) - rank(b) || b.frequency - a.frequency
        })
        .slice(0, Math.max(0, limit - due.length))

      return {
        items: [
          ...due.map((w) => ({ ...w, isNew: false })),
          ...fresh.map((w) => ({ ...w, isNew: true })),
        ],
      }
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

    async stats(days = 14) {
      await ensureInit()
      const [total, progress, logs, words] = await Promise.all([
        totalWords(),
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
        daily: buildDaily(logs, days),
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

    async getSetting(key: string) {
      await ensureInit()
      const row = await db.settings.get(key)
      return row ? String(row.value) : null
    },

    async setSetting(key: string, value: string) {
      await ensureInit()
      await db.settings.put({ key, value })
    },
  }
}
