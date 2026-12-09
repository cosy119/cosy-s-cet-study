import Fastify from 'fastify'
import { PrismaClient, type Word, type WordMeaning, type WordExample, type WordTag } from '@prisma/client'
import { applyReview } from './srs'
import { buildCategoryStats, buildDaily, buildResultMix, computeStreak, endOfToday } from './stats'

const prisma = new PrismaClient()
const app = Fastify({ logger: true })

type WordWithRelations = Word & {
  meanings: WordMeaning[]
  examples: WordExample[]
  tags: WordTag[]
}

type WordDTO = {
  id: number
  word: string
  phonetic: string | null
  definition: string
  category: string | null
  cefr: string | null
  frequency: number
  score: number
  academic: boolean
  advanced: boolean
  source: string
  license: string
  sourceUrl: string | null
  primaryLevel: string | null
  uk: string | null
  us: string | null
  topic: string | null
  tip: string | null
  collocations: string[]
  syn: string[]
  ant: string[]
  family: string[]
  tags: string[]
  meanings: { pos: string | null; text: string }[]
  examples: { en: string; zh: string | null; source: string | null }[]
}

/** SQLite 没有数组类型，列表字段以 JSON 字符串存储 */
function parseList(raw: string | null): string[] {
  if (!raw) return []
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

function toDTO(w: WordWithRelations): WordDTO {
  return {
    id: w.id,
    word: w.word,
    phonetic: w.phonetic,
    definition: w.definition,
    category: w.category,
    cefr: w.cefr,
    frequency: w.frequency,
    score: w.score,
    academic: w.academic,
    advanced: w.advanced,
    source: w.source,
    license: w.license,
    sourceUrl: w.sourceUrl,
    primaryLevel: w.primaryLevel,
    uk: w.uk,
    us: w.us,
    topic: w.topic,
    tip: w.tip,
    collocations: parseList(w.collocationsJson),
    syn: parseList(w.synJson),
    ant: parseList(w.antJson),
    family: parseList(w.familyJson),
    tags: w.tags.map((t) => t.tag),
    meanings: w.meanings.map((m) => ({ pos: m.pos, text: m.text })),
    examples: w.examples.map((e) => ({ en: e.en, zh: e.zh, source: e.source })),
  }
}

const include = { meanings: true, examples: true, tags: true } as const

app.get('/api/health', async () => ({ ok: true, mode: 'api', time: new Date().toISOString() }))

app.get('/api/meta', async () => {
  const [words, learned, questions, sources, tagRows] = await Promise.all([
    prisma.word.count(),
    prisma.userProgress.count(),
    prisma.question.count(),
    prisma.dataSource.findMany({ orderBy: { importedAt: 'desc' } }),
    prisma.wordTag.groupBy({ by: ['tag'], _count: true }),
  ])
  const levelCounts = Object.fromEntries(tagRows.map((r) => [r.tag, r._count]))
  return { words, learned, questions, sources, levelCounts }
})

/** 键值配置：学习计划等零散状态。未设置时返回 value: null 而不是 404，避免前端控制台报错 */
app.get<{ Params: { key: string } }>('/api/settings/:key', async (request) => {
  const row = await prisma.setting.findUnique({ where: { key: request.params.key } })
  return { key: request.params.key, value: row?.value ?? null }
})

app.put<{ Params: { key: string }; Body: { value?: string } }>(
  '/api/settings/:key',
  async (request, reply) => {
    const value = request.body?.value
    if (typeof value !== 'string') {
      reply.code(400)
      return { error: 'value 必须是字符串' }
    }
    await prisma.setting.upsert({
      where: { key: request.params.key },
      create: { key: request.params.key, value },
      update: { value },
    })
    return { key: request.params.key, value }
  },
)

/** 超高频功能词，背词队列里排在最前面毫无意义 */
const FUNCTION_WORDS = new Set(
  (
    'a an the and or but if of to in on at for with as is are was were be been being am do does did have has had i you he she it we they me him her us them my your his its our their this that these those not no so than then there here can could will would shall should may might must from by about into over up out off ' +
    'more most one very many much such also only just even still all some any each every both other another same own well time year people thing things way lot lots'
  ).split(' '),
)

/** 新词的档位优先级：先四级，再六级，最后才是高中及以前和雅思托福独有词 */
const NEW_WORD_LEVELS = ['CET4', 'CET6', 'BASIC', 'IELTS', 'TOEFL']

app.get<{
  Querystring: {
    level?: string
    status?: string
    q?: string
    limit?: string
    offset?: string
    skipStop?: string
    primary?: string
  }
}>(
  '/api/words',
  async (request) => {
    const { level, status, q, limit = '20', offset = '0', skipStop, primary } = request.query
    const where: Record<string, unknown> = {}

    // level 支持逗号分隔的多选，例如 level=CET4,CET6
    if (level) {
      const levels = level
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
      if (levels.length === 1) where.tags = { some: { tag: levels[0] } }
      else if (levels.length > 1) where.tags = { some: { tag: { in: levels } } }
    }
    // primary=1 时只返回「主档位等于该级别」的词，也就是该级别真正新增的部分
    if (primary === '1' && level) {
      const first = level.split(',')[0]?.trim().toUpperCase()
      if (first) where.primaryLevel = first
    }
    if (status === 'LEARNED') where.progress = { isNot: null }
    else if (status) where.progress = { status }
    if (skipStop === '1') where.word = { notIn: [...FUNCTION_WORDS] }
    if (q) {
      where.OR = [{ word: { contains: q } }, { definition: { contains: q } }]
    }

    const take = Math.min(Number(limit) || 20, 200)
    const skip = Math.max(Number(offset) || 0, 0)

    const [total, rows] = await Promise.all([
      prisma.word.count({ where }),
      prisma.word.findMany({
        where,
        include,
        orderBy: [{ frequency: 'desc' }, { id: 'asc' }],
        take,
        skip,
      }),
    ])

    return { total, items: rows.map(toDTO) }
  },
)

app.get<{ Params: { id: string } }>('/api/words/:id', async (request, reply) => {
  const id = Number(request.params.id)
  const row = await prisma.word.findUnique({ where: { id }, include })
  if (!row) return reply.code(404).send({ error: 'word not found' })
  return toDTO(row)
})

app.get<{ Querystring: { limit?: string; level?: string } }>('/api/review', async (request) => {
  const take = Math.min(Number(request.query.limit) || 20, 100)
  const levels = (request.query.level ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
  const now = new Date()
  const base = {
    word: { notIn: [...FUNCTION_WORDS] },
    ...(levels.length ? { tags: { some: { tag: { in: levels } } } } : {}),
  }

  // 先排到期复习词（按到期时间从早到晚），不够再补新词。
  // 之前单纯按词频排序，首屏永远是最常见的 more / very 这类词，学习体验很差。
  const due = await prisma.word.findMany({
    where: { ...base, progress: { dueAt: { lte: now } } },
    include,
    orderBy: [{ progress: { dueAt: 'asc' } }],
    take,
  })

  let items = due.map((row) => ({ ...toDTO(row), isNew: false }))

  // 新词按档位优先级取：四级 → 六级 → 基础 → 雅思/托福，档内按词频降序。
  // 直接按词频排序会让 more / one / passage 这类词永远占满首屏，学不到考点词。
  if (items.length < take) {
    const levelsToTry = levels.length ? NEW_WORD_LEVELS.filter((lv) => levels.includes(lv)) : NEW_WORD_LEVELS
    for (const lv of levelsToTry) {
      const need = take - items.length
      if (need <= 0) break
      const fresh = await prisma.word.findMany({
        where: { ...base, primaryLevel: lv, progress: { is: null } },
        include,
        orderBy: [{ frequency: 'desc' }, { id: 'asc' }],
        take: need,
      })
      items = [...items, ...fresh.map((row) => ({ ...toDTO(row), isNew: true }))]
    }
  }

  return { items }
})

app.get<{ Querystring: { limit?: string } }>('/api/wrong', async (request) => {
  const take = Math.min(Number(request.query.limit) || 50, 200)
  const rows = await prisma.word.findMany({
    where: { progress: { wrongCount: { gt: 0 } } },
    include,
    orderBy: { progress: { wrongCount: 'desc' } },
    take,
  })
  return { items: rows.map(toDTO) }
})

const RESULTS = ['KNOW', 'FUZZY', 'UNKNOWN']

/** 把一次复习结果写进 UserProgress + ReviewLog，两个路由共用 */
async function applyProgress(wordId: number, result: string) {
  const existing = await prisma.userProgress.findUnique({ where: { wordId } })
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

  const values = {
    status: scheduled.status,
    correctCount,
    wrongCount,
    streak,
    ease: existing?.ease ?? 2.5,
    interval: scheduled.card.scheduled_days,
    stability: scheduled.card.stability,
    difficulty: scheduled.card.difficulty,
    reps: scheduled.card.reps,
    lapses: scheduled.card.lapses,
    fsrsState: scheduled.state,
    lastReview: now,
    scheduledDays: scheduled.card.scheduled_days,
    learningSteps: scheduled.card.learning_steps,
    dueAt: scheduled.card.due,
  }

  const progress = await prisma.userProgress.upsert({
    where: { wordId },
    create: { wordId, ...values },
    update: values,
  })

  await prisma.reviewLog.create({ data: { wordId, result } })

  return progress
}

app.post<{ Params: { id: string }; Body: { result?: string } }>(
  '/api/progress/:id',
  async (request, reply) => {
    const wordId = Number(request.params.id)
    const result = request.body?.result
    if (!RESULTS.includes(result ?? '')) {
      return reply.code(400).send({ error: 'result must be KNOW | FUZZY | UNKNOWN' })
    }

    const word = await prisma.word.findUnique({ where: { id: wordId } })
    if (!word) return reply.code(404).send({ error: 'word not found' })

    const progress = await applyProgress(wordId, result as string)
    return { ok: true, progress }
  },
)

/**
 * 按单词拼写回写。
 * 前端阅读 / 精听 / 翻译 / 模考的词来自 seed.json，其 id 与 SQLite 自增 id 不是同一套，
 * 所以这些模块必须走这个路由，不能走 /api/progress/:id。
 */
app.post<{ Body: { word?: string; result?: string } }>('/api/progress', async (request, reply) => {
  const raw = request.body?.word?.trim()
  const result = request.body?.result
  if (!raw) return reply.code(400).send({ error: 'word is required' })
  if (!RESULTS.includes(result ?? '')) {
    return reply.code(400).send({ error: 'result must be KNOW | FUZZY | UNKNOWN' })
  }

  const word = await prisma.word.findFirst({ where: { word: raw.toLowerCase() } })
  if (!word) return reply.code(404).send({ error: `word not found: ${raw}` })

  const progress = await applyProgress(word.id, result as string)
  return { ok: true, wordId: word.id, progress }
})

app.get<{ Querystring: { days?: string } }>('/api/stats', async (request) => {
  // 统计页要 14 天，学习计划的日历要更长窗口，所以窗口长度走参数
  const days = Math.min(365, Math.max(7, Number(request.query.days) || 14))
  const [total, learned, groups, logs, dueToday, categories] = await Promise.all([
    prisma.word.count(),
    prisma.userProgress.count(),
    prisma.userProgress.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.reviewLog.findMany({ select: { result: true, reviewedAt: true } }),
    prisma.userProgress.count({ where: { dueAt: { lte: endOfToday() } } }),
    prisma.word.groupBy({ by: ['category'], _count: { _all: true } }),
  ])

  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const todayReviews = await prisma.reviewLog.count({ where: { reviewedAt: { gte: start } } })

  const resultMix = buildResultMix(logs)
  const accuracy = logs.length ? Math.round((resultMix.KNOW / logs.length) * 100) : 0

  const byStatus: Record<string, number> = {}
  for (const g of groups) byStatus[g.status] = g._count._all

  const categoryRows = categories.map((row) => ({
    category: row.category,
    count: row._count._all,
  }))

  return {
    total,
    newCount: Math.max(0, total - learned),
    learning: byStatus.LEARNING ?? 0,
    mastered: byStatus.MASTERED ?? 0,
    todayReviews,
    accuracy,
    dueToday,
    streakDays: computeStreak(logs),
    daily: buildDaily(logs, days),
    resultMix,
    categories: buildCategoryStats(categoryRows),
  }
})

app.get('/api/questions', async () => {
  const rows = await prisma.question.findMany({ orderBy: { id: 'asc' } })
  return {
    items: rows.map((q) => ({
      id: q.id,
      type: q.type,
      stem: q.stem,
      options: JSON.parse(q.optionsJson) as string[],
      answer: q.answer,
      explanation: q.explanation ?? null,
    })),
  }
})

app.post<{ Body: { answers?: { questionId: number; answer: string }[] } }>(
  '/api/exams',
  async (request) => {
    const answers = request.body?.answers ?? []
    const questions = await prisma.question.findMany()
    const map = new Map(questions.map((q) => [q.id, q.answer]))
    let score = 0
    for (const a of answers) {
      if (map.get(a.questionId) === a.answer) score += 1
    }

    await prisma.examRecord.create({
      data: { score, total: questions.length, answersJson: JSON.stringify(answers) },
    })

    return { score, total: questions.length }
  },
)

const port = Number(process.env.PORT) || 3000

app.listen({ port, host: '127.0.0.1' }).catch((err) => {
  app.log.error(err)
  process.exit(1)
})
