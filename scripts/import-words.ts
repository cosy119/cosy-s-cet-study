import { PrismaClient } from '@prisma/client'
import fs from 'node:fs/promises'
import path from 'node:path'

const prisma = new PrismaClient()
const root = process.cwd()
const sourceDir = path.join(root, 'data', 'sources')

const URLS = {
  cet: 'https://raw.githubusercontent.com/exam-data/CETVocabulary/main/cet_full_list.json',
  cet4: 'https://raw.githubusercontent.com/KyleBing/english-vocabulary/master/json/3-CET4-%E9%A1%BA%E5%BA%8F.json',
  cet6: 'https://raw.githubusercontent.com/KyleBing/english-vocabulary/master/json/4-CET6-%E9%A1%BA%E5%BA%8F.json',
}

type Meaning = { pos: string | null; text: string }
type Example = { en: string; zh: string | null; source: string | null }
type NormWord = {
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
  tags: string[]
  meanings: Meaning[]
  examples: Example[]
}

type KetRow = { word: string; translations?: { translation: string; type?: string }[] }
type KetFile = KetRow[]
type cetRow = Record<string, string | number | boolean | null>

async function readSource(file: string, url: string): Promise<unknown> {
  const local = path.join(sourceDir, file)
  try {
    const text = await fs.readFile(local, 'utf8')
    console.log(`[source] 本地缓存 ${file}`)
    return JSON.parse(text)
  } catch {
    console.log(`[source] 下载 ${url}`)
    const res = await fetch(url)
    if (!res.ok) throw new Error(`下载失败 ${url}: ${res.status}`)
    const text = await res.text()
    await fs.mkdir(sourceDir, { recursive: true })
    await fs.writeFile(local, text, 'utf8')
    return JSON.parse(text)
  }
}

function addMeaning(target: NormWord, meaning: Meaning) {
  if (!meaning.text?.trim()) return
  const exists = target.meanings.some((m) => m.text === meaning.text && m.pos === meaning.pos)
  if (!exists) target.meanings.push(meaning)
}

function addTag(target: NormWord, tag: string) {
  if (!target.tags.includes(tag)) target.tags.push(tag)
}

async function main() {
  const [cetDoc, ket4, ket6] = await Promise.all([
    readSource('cet_full_list.json', URLS.cet),
    readSource('cet4.json', URLS.cet4),
    readSource('cet6.json', URLS.cet6),
  ])

  const cetRows = (cetDoc as Record<string, cetRow[]>)['四六级词汇词频排序表']
  if (!Array.isArray(cetRows)) throw new Error('CETVocabulary 数据结构不符合预期')

  const map = new Map<string, NormWord>()

  for (const row of cetRows) {
    const raw = String(row['单词'] ?? '').trim()
    if (!raw) continue
    const key = raw.toLowerCase()
    const isCet6Only = row['六级'] === '★'

    const item: NormWord = {
      word: key,
      phonetic: row['英式音标'] ? String(row['英式音标']) : null,
      definition: String(row['释义'] ?? ''),
      category: row['分类名称'] ? String(row['分类名称']) : null,
      cefr: row['CEFR等级'] ? String(row['CEFR等级']) : null,
      frequency: Number(row['词频'] ?? 0),
      score: Number(row['综合得分'] ?? 0),
      academic: Boolean(row['学术词汇']),
      advanced: Boolean(row['高级词汇']),
      source: 'CETVocabulary',
      license: 'CC BY-NC-SA 4.0',
      sourceUrl: URLS.cet,
      tags: isCet6Only ? ['CET6'] : ['CET4', 'CET6'],
      meanings: [{ pos: null, text: String(row['释义'] ?? '') }],
      examples: row['例句']
        ? [
            {
              en: String(row['例句']),
              zh: row['例句翻译'] ? String(row['例句翻译']) : null,
              source: row['例句来源'] ? String(row['例句来源']) : null,
            },
          ]
        : [],
    }
    map.set(key, item)
  }

  let ket4Extra = 0
  let ket6Extra = 0

  for (const [file, rows, tag] of [
    ['cet4.json', ket4 as KetFile, 'CET4'],
    ['cet6.json', ket6 as KetFile, 'CET6'],
  ] as const) {
    for (const row of rows) {
      const key = String(row.word ?? '').trim().toLowerCase()
      if (!key) continue
      const existing = map.get(key)
      if (existing) {
        addTag(existing, tag)
        for (const t of row.translations ?? []) {
          addMeaning(existing, { pos: t.type ?? null, text: t.translation })
        }
      } else {
        const item: NormWord = {
          word: key,
          phonetic: null,
          definition: (row.translations ?? []).map((t) => t.translation).join('；'),
          category: null,
          cefr: null,
          frequency: 0,
          score: 0,
          academic: false,
          advanced: false,
          source: 'KyleBing/english-vocabulary',
          license: 'BSD-3-Clause',
          sourceUrl: file === 'cet4.json' ? URLS.cet4 : URLS.cet6,
          tags: [tag, 'SUPPLEMENT'],
          meanings: (row.translations ?? []).map((t) => ({ pos: t.type ?? null, text: t.translation })),
          examples: [],
        }
        map.set(key, item)
        if (tag === 'CET4') ket4Extra += 1
        else ket6Extra += 1
      }
    }
  }

  const all = [...map.values()].sort((a, b) => b.frequency - a.frequency || a.word.localeCompare(b.word))
  console.log(`[normalize] 词条总数 ${all.length}（CETVocabulary ${cetRows.length}，补充 ${all.length - cetRows.length}）`)

  // 清空运行时数据后重建，保证脚本可重复执行
  await prisma.reviewLog.deleteMany()
  await prisma.userProgress.deleteMany()
  await prisma.wordMeaning.deleteMany()
  await prisma.wordExample.deleteMany()
  await prisma.wordTag.deleteMany()
  await prisma.examRecord.deleteMany()
  await prisma.question.deleteMany()
  await prisma.word.deleteMany()
  await prisma.dataSource.deleteMany()

  const chunk = <T,>(arr: T[], size: number): T[][] => {
    const out: T[][] = []
    for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
    return out
  }

  for (const group of chunk(all, 400)) {
    await prisma.word.createMany({
      data: group.map((w) => ({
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
      })),
    })
  }

  const saved = await prisma.word.findMany({ select: { id: true, word: true } })
  const idByWord = new Map(saved.map((w) => [w.word, w.id]))

  const meanings = all.flatMap((w) =>
    w.meanings.map((m) => ({ wordId: idByWord.get(w.word)!, pos: m.pos, text: m.text })),
  )
  const examples = all.flatMap((w) =>
    w.examples.map((e) => ({ wordId: idByWord.get(w.word)!, en: e.en, zh: e.zh, source: e.source })),
  )
  const tags = all.flatMap((w) => w.tags.map((tag) => ({ wordId: idByWord.get(w.word)!, tag })))

  for (const [name, rows] of [
    ['meanings', meanings],
    ['examples', examples],
    ['tags', tags],
  ] as const) {
    for (const group of chunk(rows as Record<string, unknown>[], 400)) {
      if (name === 'meanings') await prisma.wordMeaning.createMany({ data: group as never })
      if (name === 'examples') await prisma.wordExample.createMany({ data: group as never })
      if (name === 'tags') await prisma.wordTag.createMany({ data: group as never })
    }
    console.log(`[write] ${name} ${rows.length}`)
  }

  const sampleQuestions = [
    { stem: '“abandon”最接近的意思是？', options: ['放弃', '建立', '测量', '争论'], answer: '放弃' },
    { stem: '“appropriate”最接近的意思是？', options: ['恰当的', '偶然的', '昂贵的', '清晰的'], answer: '恰当的' },
    { stem: '“benefit”最接近的意思是？', options: ['益处', '风险', '证据', '旅行'], answer: '益处' },
    { stem: '“challenge”最接近的意思是？', options: ['挑战', '安慰', '记录', '修复'], answer: '挑战' },
    { stem: '“environment”最接近的意思是？', options: ['环境', '成绩', '方法', '原因'], answer: '环境' },
  ]
  await prisma.question.createMany({
    data: sampleQuestions.map((q) => ({
      stem: q.stem,
      optionsJson: JSON.stringify(q.options),
      answer: q.answer,
      type: 'SINGLE',
      source: '自制示例题',
      explanation: '个人学习项目示例，不涉及版权真题',
    })),
  })

  await prisma.dataSource.createMany({
    data: [
      { name: 'CETVocabulary', url: URLS.cet, license: 'CC BY-NC-SA 4.0', count: cetRows.length },
      { name: 'KyleBing CET4', url: URLS.cet4, license: 'BSD-3-Clause', count: ket4Extra },
      { name: 'KyleBing CET6', url: URLS.cet6, license: 'BSD-3-Clause', count: ket6Extra },
    ],
  })

  console.log(`[done] 写入 ${saved.length} 个单词、${sampleQuestions.length} 道示例题`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
