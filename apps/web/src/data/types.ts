export type ReviewResult = 'KNOW' | 'FUZZY' | 'UNKNOWN'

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
}

export type SeedFile = {
  version: string
  generatedAt: string
  words: Word[]
  questions: Question[]
  sources: SourceInfo[]
}

export type QueryWords = {
  level?: string
  status?: string
  q?: string
  limit?: number
  offset?: number
}

export interface StudyStore {
  readonly mode: 'api' | 'browser'
  health(): Promise<{ ok: boolean; mode: string; time?: string }>
  meta(): Promise<Meta>
  words(params?: QueryWords): Promise<{ total: number; items: Word[] }>
  review(limit?: number): Promise<{ items: Word[] }>
  wrong(limit?: number): Promise<{ items: Word[] }>
  record(wordId: number, result: ReviewResult): Promise<void>
  /**
   * 按单词拼写记录复习结果。
   * 阅读、精听、翻译、模考等模块的词来自 seed.json，其 id 与 SQLite 自增 id 不是同一套，
   * 所以这些模块必须按单词回写，不能按 id。
   */
  recordWord(word: string, result: ReviewResult): Promise<void>
  stats(): Promise<Stats>
  questions(): Promise<{ items: Question[] }>
  submit(answers: { questionId: number; answer: string }[]): Promise<{ score: number; total: number }>
  exportData(): Promise<string>
  importData(json: string): Promise<void>
}
