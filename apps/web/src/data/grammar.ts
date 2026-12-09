/**
 * 语法句式内容库。
 *
 * 12 个专题，每个专题含要点、正误对比、配套练习。
 * 与 papers.json 一样属于「用时才取」的静态内容，不进 IndexedDB。
 */
import { loadJson } from './library'

export type GrammarPoint = {
  name: string
  text: string
}

export type GrammarContrast = {
  wrong: string
  right: string
  note: string
}

export type GrammarDrill = {
  stem: string
  options: string[]
  answer: string
  explain: string
}

export type GrammarTopic = {
  id: string
  title: string
  level: string
  summary: string
  points: GrammarPoint[]
  contrasts: GrammarContrast[]
  drills: GrammarDrill[]
}

type GrammarDoc = {
  version: string
  note?: string
  topics: GrammarTopic[]
}

export async function loadGrammar(): Promise<GrammarTopic[]> {
  const doc = await loadJson<GrammarDoc>('grammar.json')
  return doc.topics ?? []
}

export const LEVEL_LABEL: Record<string, string> = {
  CET4: '四级',
  CET6: '六级',
  BASIC: '基础',
  IELTS: '雅思',
  TOEFL: '托福',
}
