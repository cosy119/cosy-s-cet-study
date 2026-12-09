/**
 * 模拟卷内容库。
 *
 * 卷子按历年四六级题型、题材与难度自建，不含真题原文，可自由分发。
 * 数据不进 IndexedDB，进页面时才 fetch，走 library.ts 的模块级缓存。
 */
import { loadJson } from './library'

export type ClozeBlank = {
  no: number
  answer: string
  explain: string
}

export type ReadingQuestion = {
  no: number
  stem: string
  options: string[]
  answer: string
  explain: string
}

export type ReadingPassage = {
  id: string
  heading: string
  text: string
  questions: ReadingQuestion[]
}

export type PaperSection = {
  id: string
  type: 'BANKED_CLOZE' | 'READING' | 'TRANSLATE' | 'WRITE'
  title: string
  desc: string
  score: number
  /** 选词填空 */
  bank?: string[]
  passage?: string
  blanks?: ClozeBlank[]
  /** 仔细阅读 */
  passages?: ReadingPassage[]
  /** 翻译 */
  prompt?: string
  reference?: string
  keywords?: string[]
  /** 写作 */
  words?: number
  outline?: string[]
  sample?: string
}

export type Paper = {
  id: string
  level: 'CET4' | 'CET6'
  title: string
  subtitle: string
  minutes: number
  sections: PaperSection[]
}

type PaperDoc = {
  version: string
  note?: string
  papers: Paper[]
}

export async function loadPapers(): Promise<Paper[]> {
  const doc = await loadJson<PaperDoc>('papers.json')
  return doc.papers ?? []
}

/** 选择题总分：选词填空 10 + 阅读 20，其余主观题不计入客观得分 */
export function objectiveScore(paper: Paper, answers: Record<string, string>): { got: number; full: number } {
  let got = 0
  let full = 0
  for (const sec of paper.sections) {
    if (sec.type === 'BANKED_CLOZE') {
      const per = sec.score / Math.max(1, sec.blanks?.length ?? 1)
      for (const b of sec.blanks ?? []) {
        full += per
        if (normalize(answers[`${sec.id}-${b.no}`]) === normalize(b.answer)) got += per
      }
    } else if (sec.type === 'READING') {
      const total = (sec.passages ?? []).reduce((n, p) => n + p.questions.length, 0)
      const per = sec.score / Math.max(1, total)
      for (const p of sec.passages ?? []) {
        for (const q of p.questions) {
          full += per
          if (normalize(answers[`${sec.id}-${p.id}-${q.no}`]) === normalize(q.answer)) got += per
        }
      }
    }
  }
  return { got: Math.round(got * 10) / 10, full: Math.round(full * 10) / 10 }
}

export function normalize(v: string | undefined): string {
  return String(v ?? '')
    .trim()
    .toLowerCase()
}

/** 翻译段落的粗略自评：命中了多少个关键词 */
export function keywordHits(text: string, keywords: string[] = []): { hit: string[]; miss: string[] } {
  const low = text.toLowerCase()
  const hit: string[] = []
  const miss: string[] = []
  for (const k of keywords) {
    const parts = k.toLowerCase().split('|')
    if (parts.some((p) => p.trim() && low.includes(p.trim()))) hit.push(k)
    else miss.push(k)
  }
  return { hit, miss }
}

export function countWords(text: string): number {
  const m = text.match(/[A-Za-z][A-Za-z'-]*/g)
  return m ? m.length : 0
}
