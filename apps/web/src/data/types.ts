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
}

export type Stats = {
  total: number
  newCount: number
  learning: number
  mastered: number
  todayReviews: number
  accuracy: number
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
  stats(): Promise<Stats>
  questions(): Promise<{ items: Question[] }>
  submit(answers: { questionId: number; answer: string }[]): Promise<{ score: number; total: number }>
  exportData(): Promise<string>
  importData(json: string): Promise<void>
}
