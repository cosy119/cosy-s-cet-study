/**
 * 文本比对与统计工具。
 * 全部纯函数，前后端模式通用，不依赖任何第三方库。
 */

export type DiffState = 'hit' | 'miss' | 'extra'

export type DiffToken = {
  /** 展示用的原始文本（保留大小写和标点） */
  text: string
  /** hit = 答对；miss = 参考答案里有但你漏了；extra = 你多打的 */
  state: DiffState
}

/** 归一化单个词：小写、去掉首尾标点，保留词内的连字符与撇号 */
export function normalizeToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^[^a-z0-9']+/, '')
    .replace(/[^a-z0-9']+$/, '')
}

/** 按空白切词，保留原始标点 */
export function tokenize(sentence: string): string[] {
  return sentence.trim().split(/\s+/).filter(Boolean)
}

/** 只保留字母数字的词（用于词库匹配） */
export function cleanWords(sentence: string): string[] {
  return sentence
    .toLowerCase()
    .replace(/[^a-z0-9'\-\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[-']+|[-']+$/g, ''))
    .filter((w) => w.length > 0)
}

/**
 * 逐词对齐（最长公共子序列）。
 * 时间复杂度 O(n*m)，句子级比对（<100 词）足够快。
 */
export function diffWords(expected: string, actual: string): DiffToken[] {
  const a = tokenize(expected)
  const b = tokenize(actual)
  const ka = a.map(normalizeToken)
  const kb = b.map(normalizeToken)

  const n = a.length
  const m = b.length
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))

  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] =
        ka[i] && ka[i] === kb[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }

  const out: DiffToken[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (ka[i] && ka[i] === kb[j]) {
      out.push({ text: b[j], state: 'hit' })
      i += 1
      j += 1
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ text: a[i], state: 'miss' })
      i += 1
    } else {
      out.push({ text: b[j], state: 'extra' })
      j += 1
    }
  }
  while (i < n) {
    out.push({ text: a[i], state: 'miss' })
    i += 1
  }
  while (j < m) {
    out.push({ text: b[j], state: 'extra' })
    j += 1
  }
  return out
}

export type SentenceScore = {
  tokens: DiffToken[]
  hit: number
  expected: number
  extra: number
  /** 命中率 0-100，按参考答案词数算 */
  percent: number
}

export function scoreSentence(expected: string, actual: string): SentenceScore {
  const tokens = diffWords(expected, actual)
  const hit = tokens.filter((t) => t.state === 'hit').length
  const extra = tokens.filter((t) => t.state === 'extra').length
  const total = tokens.filter((t) => t.state !== 'extra').length
  return { tokens, hit, expected: total, extra, percent: total ? Math.round((hit / total) * 100) : 0 }
}

/** 中文/英文混排的词数统计：英文按空格切，中文按字计 */
export function countWords(text: string): number {
  const t = text.trim()
  if (!t) return 0
  const cjk = (t.match(/[\u4e00-\u9fa5]/g) ?? []).length
  const latin = cleanWords(t.replace(/[\u4e00-\u9fa5]/g, ' ')).length
  return cjk + latin
}

/** 英文词数（写作按英文词计） */
export function countEnglishWords(text: string): number {
  return cleanWords(text).length
}

/** 切句：按 . ! ? 以及中文句号问号叹号 */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?。！？])\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
}

export type WordFreq = { word: string; count: number }

/** 高频重复词，去掉停用词 */
const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'of', 'to', 'in', 'on', 'at', 'for', 'with', 'as',
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', 'do', 'does', 'did', 'have', 'has', 'had',
  'i', 'you', 'he', 'she', 'it', 'we', 'they', 'my', 'your', 'his', 'her', 'its', 'our', 'their',
  'this', 'that', 'these', 'those', 'not', 'no', 'so', 'than', 'then', 'there', 'here', 'can', 'could',
  'will', 'would', 'shall', 'should', 'may', 'might', 'must', 'from', 'by', 'about', 'into', 'over',
])

/** 高频功能词，阅读标注时不值得高亮 */
export function isStopWord(word: string): boolean {
  return STOP_WORDS.has(word.toLowerCase())
}

export function repeatedWords(text: string, limit = 8): WordFreq[] {
  const counts = new Map<string, number>()
  for (const w of cleanWords(text)) {
    if (w.length < 4 || STOP_WORDS.has(w)) continue
    counts.set(w, (counts.get(w) ?? 0) + 1)
  }
  return [...counts.entries()]
    .filter(([, c]) => c > 1)
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, limit)
}

/** 写作常用连接词，用于检查衔接手段是否用上 */
export const LINKING_WORDS = [
  'however', 'therefore', 'moreover', 'furthermore', 'nevertheless', 'consequently',
  'in addition', 'for instance', 'for example', 'in contrast', 'on the contrary',
  'as a result', 'in conclusion', 'to sum up', 'firstly', 'secondly', 'finally',
  'although', 'whereas', 'while', 'besides', 'thus', 'hence', 'similarly',
  'in other words', 'what is more', 'above all', 'last but not least',
]

export function findLinkingWords(text: string): string[] {
  const lower = ` ${text.toLowerCase().replace(/\s+/g, ' ')} `
  return LINKING_WORDS.filter((w) => lower.includes(` ${w} `) || lower.includes(`${w},`) || lower.includes(`${w} `))
}

/**
 * 关键词覆盖率：把参考答案里的实词抽出来，看译文命中多少。
 * 用于中译英的机器粗评（不追求语义，只看表达是否踩到要点）。
 */
export function keywordCoverage(reference: string, answer: string): { percent: number; hit: string[]; miss: string[] } {
  const keys = [...new Set(cleanWords(reference).filter((w) => w.length >= 3 && !STOP_WORDS.has(w)))]
  const answerWords = new Set(cleanWords(answer))
  const answerStem = cleanWords(answer).map(stem)
  const hit: string[] = []
  const miss: string[] = []
  for (const k of keys) {
    if (answerWords.has(k) || answerStem.includes(stem(k))) hit.push(k)
    else miss.push(k)
  }
  const percent = keys.length ? Math.round((hit.length / keys.length) * 100) : 0
  return { percent, hit, miss }
}

/** 极简词干化：只处理常见的 -s / -ed / -ing / -ly，够用于覆盖率粗评 */
function stem(word: string): string {
  return word
    .replace(/(ies)$/, 'y')
    .replace(/(ing|ed|es|s|ly)$/, '')
    .replace(/([a-z])\1$/, '$1')
}

/** 打乱数组（Fisher-Yates），返回新数组 */
export function shuffle<T>(items: readonly T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

/** 从数组中随机取 n 个（不重复） */
export function sample<T>(items: readonly T[], n: number): T[] {
  return shuffle(items).slice(0, n)
}
