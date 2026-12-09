import { PrismaClient } from '@prisma/client'
import fs from 'node:fs/promises'
import path from 'node:path'

const prisma = new PrismaClient()
const root = process.cwd()

async function main() {
  const [words, questions, sources] = await Promise.all([
    prisma.word.findMany({
      include: { meanings: true, examples: true, tags: true },
      orderBy: [{ frequency: 'desc' }, { id: 'asc' }],
    }),
    prisma.question.findMany({ orderBy: { id: 'asc' } }),
    prisma.dataSource.findMany({ orderBy: { importedAt: 'desc' } }),
  ])

  const seed = {
    version: '1.0.0',
    generatedAt: new Date().toISOString(),
    words: words.map((w) => ({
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
    })),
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

  const out = path.join(root, 'public', 'data', 'seed.json')
  await fs.mkdir(path.dirname(out), { recursive: true })
  await fs.writeFile(out, JSON.stringify(seed))
  const stat = await fs.stat(out)
  console.log(`[seed] ${out}`)
  console.log(`[seed] words=${seed.words.length} questions=${seed.questions.length} sources=${seed.sources.length}`)
  console.log(`[seed] size=${(stat.size / 1024 / 1024).toFixed(2)} MB`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
