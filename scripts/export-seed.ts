/**
 * 从 SQLite 导出静态词库，供 GitHub Pages 模式使用。
 *
 * 输出两份：
 *   public/data/seed.json          core（基础 / 四级 / 六级，primaryLevel 落在这三档）
 *   public/data/seed.advanced.json advanced（雅思 / 托福独有词）
 *
 * 首屏只加载 core；切到雅思/托福档时再按需追加 advanced。
 * 注意：字段必须和 scripts/build-library.mjs 保持一致，否则 Pages 模式会丢分级信息。
 */
import { PrismaClient } from '@prisma/client'
import fs from 'node:fs/promises'
import path from 'node:path'

const prisma = new PrismaClient()
const root = process.cwd()

const LEVELS = ['BASIC', 'CET4', 'CET6', 'IELTS', 'TOEFL']
const CORE_LEVELS = new Set(['BASIC', 'CET4', 'CET6'])

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

async function main() {
  const [words, questions, sources] = await Promise.all([
    prisma.word.findMany({
      include: { meanings: true, examples: true, tags: true },
      orderBy: [{ frequency: 'desc' }, { id: 'asc' }],
    }),
    prisma.question.findMany({ orderBy: { id: 'asc' } }),
    prisma.dataSource.findMany({ orderBy: { importedAt: 'desc' } }),
  ])

  const mapped = words.map((w) => ({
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
    tags: w.tags.map((t) => t.tag),
    meanings: w.meanings.map((m) => ({ pos: m.pos, text: m.text })),
    examples: w.examples.map((e) => ({ en: e.en, zh: e.zh, source: e.source })),
    primaryLevel: w.primaryLevel,
    uk: w.uk,
    us: w.us,
    topic: w.topic,
    tip: w.tip,
    collocations: parseJson<string[]>(w.collocationsJson, []),
    syn: parseJson<string[]>(w.synJson, []),
    ant: parseJson<string[]>(w.antJson, []),
    family: parseJson<string[]>(w.familyJson, []),
  }))

  // 去掉空值，和 build-library.mjs 的输出形状保持一致（空数组/ null 白占体积）
  const prune = <T extends Record<string, unknown>>(obj: T): T => {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) {
      if (v === null || v === undefined) continue
      if (Array.isArray(v) && v.length === 0) continue
      out[k] = v
    }
    return out as T
  }
  const compact = mapped.map(prune)

  const levelCounts: Record<string, number> = {}
  for (const w of compact) for (const t of w.tags) levelCounts[t] = (levelCounts[t] ?? 0) + 1

  const isCore = (w: (typeof compact)[number]) => CORE_LEVELS.has(w.primaryLevel ?? 'BASIC')
  const coreWords = compact.filter(isCore)
  const advancedWords = compact.filter((w) => !isCore(w))

  const version = '2.1.0'
  const generatedAt = new Date().toISOString()

  const seed = {
    version,
    generatedAt,
    levels: LEVELS,
    levelCounts,
    totalWords: compact.length,
    advanced: { file: 'seed.advanced.json', count: advancedWords.length, levels: ['IELTS', 'TOEFL'] },
    words: coreWords,
    questions: questions.map((q) => ({
      id: q.id,
      type: q.type,
      stem: q.stem,
      options: JSON.parse(q.optionsJson) as string[],
      answer: q.answer,
    })),
    sources: sources.map((s) => ({
      name: s.name,
      url: s.url,
      license: s.license,
      count: s.count,
    })),
  }

  const advSeed = { version, generatedAt, count: advancedWords.length, words: advancedWords }

  const dir = path.join(root, 'public', 'data')
  await fs.mkdir(dir, { recursive: true })

  const write = async (name: string, data: unknown) => {
    const file = path.join(dir, name)
    await fs.writeFile(file, JSON.stringify(data))
    const stat = await fs.stat(file)
    return stat.size
  }

  const coreSize = await write('seed.json', seed)
  const advSize = await write('seed.advanced.json', advSeed)

  console.log(`[seed] words=${compact.length} core=${coreWords.length} advanced=${advancedWords.length}`)
  console.log(`[seed] questions=${seed.questions.length} sources=${seed.sources.length}`)
  console.log('[seed] levelCounts', levelCounts)
  console.log(`[seed] seed.json          ${(coreSize / 1024 / 1024).toFixed(2)} MB`)
  console.log(`[seed] seed.advanced.json ${(advSize / 1024 / 1024).toFixed(2)} MB`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
