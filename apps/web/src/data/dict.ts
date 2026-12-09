import type { AdvancedSeedFile, SeedFile, Word } from './types'

/**
 * 本地词典索引。
 *
 * 直接读 public/data/seed.json（core）+ seed.advanced.json（雅思/托福独有词），
 * 而不是走 /api/words：
 *  - API 模式对 limit 有 200 上限，做阅读标注和自动组卷需要整库
 *  - Pages 模式本来就只有静态词库可用，两端行为一致
 * 阅读标注、精听、翻译、组卷都要完整词表，所以这里一次把两片都读进来；
 * 首屏（首页/词库/学习）不经过这里，仍只加载 core。
 * 整个页面生命周期内只加载一次，模块级缓存。
 */

let cache: Promise<Word[]> | null = null

async function fetchWords<T extends { words: Word[] }>(file: string): Promise<Word[]> {
  const url = `${import.meta.env.BASE_URL}${file}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`词典加载失败（${file}）：${res.status}`)
  const data = (await res.json()) as T
  return data.words ?? []
}

export function loadDict(): Promise<Word[]> {
  if (!cache) {
    cache = Promise.all([
      fetchWords<SeedFile>('data/seed.json'),
      // advanced 分片缺失时降级为只有 core，不影响主流程
      fetchWords<AdvancedSeedFile>('data/seed.advanced.json').catch(() => [] as Word[]),
    ])
      .then(([core, advanced]) => [...core, ...advanced])
      .catch((err) => {
        cache = null
        throw err
      })
  }
  return cache
}

/** word（小写） -> Word，用于阅读划词和拼写纠错 */
export function buildWordMap(words: Word[]): Map<string, Word> {
  const map = new Map<string, Word>()
  for (const w of words) map.set(w.word.toLowerCase(), w)
  return map
}

/** 题库型句子的开头特征，这些是题干不是语料，不能拿来练听写和翻译 */
const QUESTION_STEM_PREFIXES = [
  'it can be inferred',
  'it can be concluded',
  'what is the',
  'what does the',
  'which of the following',
  'according to the passage',
  'according to the author',
  'the author ',
  'the passage ',
  'the word ',
  'the phrase ',
  'the example of',
  'the "',
  'the “',
  'in the first paragraph',
  'in the last paragraph',
]

/**
 * 只取可以当语料用的例句：
 *  - 有中文译文
 *  - 是完整句子（首字母大写、有句末标点）
 *  - 不是填空题（含 ___ ）
 *  - 不是题干
 *  - 长度在 6~40 词之间
 */
export function wordsWithExamples(words: Word[]): Word[] {
  return words.filter((w) => {
    const ex = w.examples[0]
    if (!ex || !ex.zh) return false
    const en = ex.en.trim()
    if (en.length < 24) return false
    if (/_{2,}/.test(en)) return false
    if (!/^["'“(]?[A-Z]/.test(en)) return false
    if (!/[.!?”"]$/.test(en)) return false
    const lower = en.toLowerCase()
    if (QUESTION_STEM_PREFIXES.some((p) => lower.startsWith(p))) return false
    const size = en.split(/\s+/).length
    return size >= 6 && size <= 40
  })
}

/** 按 CET4 / CET6 / 全部 过滤 */
export function filterByLevel(words: Word[], level: string): Word[] {
  if (!level || level === 'ALL') return words
  return words.filter((w) => w.tags.includes(level))
}

/** 常见形态变化还原：复数、过去式、进行时、比较级，用于阅读标注命中 */
export function stemCandidates(token: string): string[] {
  const w = token.toLowerCase()
  const out = new Set<string>([w])
  if (w.endsWith('ies') && w.length > 4) out.add(`${w.slice(0, -3)}y`)
  if (w.endsWith('es') && w.length > 3) out.add(w.slice(0, -2))
  if (w.endsWith('s') && w.length > 3) out.add(w.slice(0, -1))
  if (w.endsWith('ied') && w.length > 4) out.add(`${w.slice(0, -3)}y`)
  if (w.endsWith('ed') && w.length > 4) {
    out.add(w.slice(0, -2))
    out.add(w.slice(0, -1))
  }
  if (w.endsWith('ing') && w.length > 5) {
    out.add(w.slice(0, -3))
    out.add(`${w.slice(0, -3)}e`)
  }
  if (w.endsWith('er') && w.length > 4) out.add(w.slice(0, -2))
  if (w.endsWith('est') && w.length > 5) out.add(w.slice(0, -3))
  if (w.endsWith('ly') && w.length > 4) out.add(w.slice(0, -2))
  return [...out]
}
