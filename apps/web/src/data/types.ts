export type ReviewResult = 'KNOW' | 'FUZZY' | 'UNKNOWN'

/** 五档分级：基础（高中及以前）/ 四级 / 六级 / 雅思 / 托福 */
export type Level = 'BASIC' | 'CET4' | 'CET6' | 'IELTS' | 'TOEFL'

export const LEVELS: { key: Level; label: string; short: string; desc: string }[] = [
  { key: 'BASIC', label: '基础', short: '基', desc: '高中及以前' },
  { key: 'CET4', label: '四级', short: '四', desc: 'CET-4 考纲' },
  { key: 'CET6', label: '六级', short: '六', desc: 'CET-6 考纲' },
  { key: 'IELTS', label: '雅思', short: '雅', desc: 'IELTS 核心' },
  { key: 'TOEFL', label: '托福', short: '托', desc: 'TOEFL 核心' },
]

export type Word = {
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
  tags: string[]
  meanings: { pos: string | null; text: string }[]
  examples: { en: string; zh: string | null; source: string | null }[]
  /** 主要归属档位（取最低档），用于学习路径建议 */
  primaryLevel?: string | null
  /** 英式 / 美式音标（雅思词库提供） */
  uk?: string | null
  us?: string | null
  /** 雅思话题分类 */
  topic?: string | null
  /** 易混词辨析 */
  tip?: string | null
  /** 常用搭配，格式「英文｜中文」 */
  collocations?: string[]
  syn?: string[]
  ant?: string[]
  family?: string[]
  /** 仅背词队列返回：true = 本次新词，false = 到期复习词 */
  isNew?: boolean
}

export type Progress = {
  wordId: number
  status: 'NEW' | 'LEARNING' | 'MASTERED' | string
  correctCount: number
  wrongCount: number
  streak: number
  ease: number
  interval: number
  dueAt: string
  updatedAt?: string
  stability?: number
  difficulty?: number
  reps?: number
  lapses?: number
  fsrsState?: string
  lastReview?: string | null
  scheduledDays?: number
  learningSteps?: number
}

export type DailyStat = {
  date: string
  reviews: number
  known: number
  fuzzy: number
  unknown: number
}

export type ResultMix = {
  KNOW: number
  FUZZY: number
  UNKNOWN: number
}

export type CategoryStat = {
  name: string
  count: number
}

export type Stats = {
  total: number
  newCount: number
  learning: number
  mastered: number
  todayReviews: number
  accuracy: number
  dueToday: number
  streakDays: number
  daily: DailyStat[]
  resultMix: ResultMix
  categories: CategoryStat[]
}

export type Question = {
  id: number
  type: string
  stem: string
  options: string[]
  answer: string
  /** 解析：为什么选它，其他选项错在哪 */
  explanation?: string | null
}

export type SourceInfo = {
  name: string
  url: string
  license: string
  count?: number
}

export type Meta = {
  words: number
  learned: number
  questions: number
  sources: SourceInfo[]
  levelCounts?: Record<string, number>
  /** 浏览器模式下 advanced 分片的词数，用于提示「还有多少词没加载」 */
  advancedCount?: number
}

export type SeedFile = {
  version: string
  generatedAt: string
  levels?: string[]
  levelCounts?: Record<string, number>
  /** 全量词数（core + advanced），用于展示真实总量 */
  totalWords?: number
  /** advanced 分片信息；没有这个字段说明是老版本的单文件 seed */
  advanced?: { file: string; count: number; levels: string[] }
  words: Word[]
  questions: Question[]
  sources: SourceInfo[]
}

/** 雅思 / 托福独有词的分片文件 */
export type AdvancedSeedFile = {
  version: string
  generatedAt: string
  count: number
  words: Word[]
}

export type QueryWords = {
  /** 支持逗号分隔的多选，例如 CET4,CET6 */
  level?: string
  status?: string
  q?: string
  limit?: number
  offset?: number
  /** 置 1 时排除 the / a / of 这类超高频功能词 */
  skipStop?: number
  /** 置 1 时只返回该级别新增的词（按 primaryLevel 过滤） */
  primary?: number
}

export interface StudyStore {
  readonly mode: 'api' | 'browser'
  health(): Promise<{ ok: boolean; mode: string; time?: string }>
  meta(): Promise<Meta>
  words(params?: QueryWords): Promise<{ total: number; items: Word[] }>
  review(limit?: number, level?: string): Promise<{ items: Word[] }>
  wrong(limit?: number): Promise<{ items: Word[] }>
  record(wordId: number, result: ReviewResult): Promise<void>
  /**
   * 按单词拼写记录复习结果。
   * 阅读、精听、翻译、模考等模块的词来自 seed.json，其 id 与 SQLite 自增 id 不是同一套，
   * 所以这些模块必须按单词回写，不能按 id。
   */
  recordWord(word: string, result: ReviewResult): Promise<void>
  stats(days?: number): Promise<Stats>
  questions(): Promise<{ items: Question[] }>
  submit(answers: { questionId: number; answer: string }[]): Promise<{ score: number; total: number }>
  exportData(): Promise<string>
  importData(json: string): Promise<void>
  /**
   * 浏览器模式：按需加载雅思/托福词库（seed.advanced.json）。
   * 首屏只灌 core，切到雅思/托福档或搜索时才追加，省掉 490 KB 的首次下载。
   * API 模式数据全在 SQLite 里，实现为空操作。
   */
  loadAdvanced?(): Promise<void>
  /** 浏览器模式：雅思/托福词库是否已加载；API 模式恒为 true */
  advancedLoaded?(): Promise<boolean>
  /** 读取键值配置（学习计划等），不存在返回 null */
  getSetting(key: string): Promise<string | null>
  /** 写入键值配置 */
  setSetting(key: string, value: string): Promise<void>
}
