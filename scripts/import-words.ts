/**
 * 把 public/data/seed.json（core）+ seed.advanced.json（雅思/托福独有词）灌进 SQLite。
 *
 * 数据管线的单一事实来源是这两个 seed 文件（由 scripts/build-library.mjs 从原始词表生成）。
 * 本脚本只做「读 JSON → 写库」，不再自己解析原始词表，避免两套逻辑分叉。
 * 静态版为了首屏体积把词库拆成两片，但 SQLite 侧必须是全量，所以两份都要读。
 *
 * 用法：npm run db:seed
 */
import { PrismaClient } from '@prisma/client'
import fs from 'node:fs/promises'
import path from 'node:path'

const prisma = new PrismaClient()
const root = process.cwd()
const dataDir = path.join(root, 'public', 'data')
const seedPath = path.join(dataDir, 'seed.json')

type SeedWord = {
  id: number
  word: string
  phonetic?: string | null
  definition: string
  category?: string | null
  cefr?: string | null
  frequency?: number
  score?: number
  academic?: boolean
  advanced?: boolean
  source: string
  license: string
  sourceUrl?: string | null
  primaryLevel?: string | null
  uk?: string | null
  us?: string | null
  topic?: string | null
  tip?: string | null
  collocations?: string[]
  syn?: string[]
  ant?: string[]
  family?: string[]
  tags?: string[]
  meanings?: { pos: string | null; text: string }[]
  examples?: { en: string; zh: string | null; source: string | null }[]
}

type SeedFile = {
  version: string
  words: SeedWord[]
  questions?: { id: number; type: string; stem: string; options: string[]; answer: string; explanation?: string }[]
  sources?: { name: string; url: string; license: string; count?: number }[]
}

const chunk = <T>(arr: T[], size: number): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

const json = (v?: string[] | null) => (v && v.length ? JSON.stringify(v) : null)

async function readWords(file: string): Promise<SeedWord[]> {
  try {
    const parsed = JSON.parse(await fs.readFile(path.join(dataDir, file), 'utf8')) as SeedFile
    return Array.isArray(parsed.words) ? parsed.words : []
  } catch {
    return []
  }
}

async function main() {
  const seed = JSON.parse(await fs.readFile(seedPath, 'utf8')) as SeedFile
  const coreWords = Array.isArray(seed.words) ? seed.words : []
  if (coreWords.length === 0) {
    throw new Error('seed.json 里没有词条，先跑 node scripts/build-library.mjs')
  }
  const advWords = await readWords('seed.advanced.json')
  seed.words = [...coreWords, ...advWords]
  console.log(
    `[seed] version=${seed.version} core=${coreWords.length} advanced=${advWords.length} questions=${seed.questions?.length ?? 0}`,
  )

  // 重建词条与派生表；学习记录一并清空，因为重建后 wordId 会变化
  await prisma.reviewLog.deleteMany()
  await prisma.userProgress.deleteMany()
  await prisma.wordMeaning.deleteMany()
  await prisma.wordExample.deleteMany()
  await prisma.wordTag.deleteMany()
  await prisma.question.deleteMany()
  await prisma.dataSource.deleteMany()
  await prisma.word.deleteMany()

  for (const group of chunk(seed.words, 300)) {
    await prisma.word.createMany({
      data: group.map((w) => ({
        word: w.word,
        phonetic: w.phonetic ?? null,
        definition: w.definition,
        category: w.category ?? null,
        cefr: w.cefr ?? null,
        frequency: w.frequency ?? 0,
        score: w.score ?? 0,
        academic: Boolean(w.academic),
        advanced: Boolean(w.advanced),
        source: w.source,
        license: w.license,
        sourceUrl: w.sourceUrl ?? null,
        primaryLevel: w.primaryLevel ?? null,
        uk: w.uk ?? null,
        us: w.us ?? null,
        topic: w.topic ?? null,
        tip: w.tip ?? null,
        collocationsJson: json(w.collocations),
        synJson: json(w.syn),
        antJson: json(w.ant),
        familyJson: json(w.family),
      })),
    })
    console.log(`  写入 ${group.length} 条`)
  }

  const saved = await prisma.word.findMany({ select: { id: true, word: true } })
  const idByWord = new Map(saved.map((w) => [w.word, w.id]))

  const meanings = seed.words.flatMap((w) =>
    (w.meanings ?? []).map((m) => ({ wordId: idByWord.get(w.word)!, pos: m.pos, text: m.text })),
  )
  for (const group of chunk(meanings, 500)) await prisma.wordMeaning.createMany({ data: group })

  const examples = seed.words.flatMap((w) =>
    (w.examples ?? []).map((e) => ({ wordId: idByWord.get(w.word)!, en: e.en, zh: e.zh, source: e.source })),
  )
  for (const group of chunk(examples, 500)) await prisma.wordExample.createMany({ data: group })

  // SQLite 的 createMany 不支持 skipDuplicates，先在内存里按 wordId+tag 去重
  const tagSeen = new Set<string>()
  const tags: { wordId: number; tag: string }[] = []
  for (const w of seed.words) {
    for (const tag of w.tags ?? []) {
      const key = `${w.word}|${tag}`
      if (tagSeen.has(key)) continue
      tagSeen.add(key)
      tags.push({ wordId: idByWord.get(w.word)!, tag })
    }
  }
  for (const group of chunk(tags, 500)) await prisma.wordTag.createMany({ data: group })

  if (seed.questions?.length) {
    await prisma.question.createMany({
      data: seed.questions.map((q) => ({
        type: q.type,
        stem: q.stem,
        optionsJson: JSON.stringify(q.options),
        answer: q.answer,
        explanation: q.explanation ?? null,
      })),
    })
  }

  if (seed.sources?.length) {
    await prisma.dataSource.createMany({
      data: seed.sources.map((s) => ({ name: s.name, url: s.url, license: s.license, count: s.count ?? 0 })),
    })
  }

  const [words, tagRows] = await Promise.all([
    prisma.word.count(),
    prisma.wordTag.groupBy({ by: ['tag'], _count: true }),
  ])
  console.log(`[done] words=${words} meanings=${meanings.length} examples=${examples.length} tags=${tags.length}`)
  console.log('[tags]', Object.fromEntries(tagRows.map((r) => [r.tag, r._count])))
}

main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
