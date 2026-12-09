/**
 * 内容库加载器：短语搭配 / 好句 / 作文万能句。
 *
 * 这三类数据不参与 FSRS 复习，也不进 IndexedDB，属于「用时才取」的静态内容，
 * 所以独立于 StudyStore，直接读 public/data/*.json 并做模块级缓存。
 * 好处是首次进首页不必为 2.9 MB 的搭配库买单。
 */

export type PhraseType = 'PHRASAL_VERB' | 'VERB_PHRASE' | 'PREP_PHRASE' | 'COLLOCATION' | 'CONNECT' | 'IDIOM'

export type Phrase = {
  id: number
  en: string
  zh: string
  type: PhraseType
  level: string
  /** 人工精选的必背条目，界面优先展示 */
  curated?: boolean
  /** 自动提取时来自哪个词条 */
  from?: string
  ex?: string
  exZh?: string
}

export type Sentence = {
  id: number
  en: string
  zh: string
  word: string
  topic: string | null
  cefr: string | null
  words: number
}

export type WritingCat = 'OPEN' | 'BODY' | 'CLOSE' | 'CHART' | 'LETTER' | 'TRANSLATE'

export type WritingItem = {
  en: string
  zh: string
  cat: WritingCat
  fn: string
  level: string
}

export const PHRASE_TYPES: { key: PhraseType; label: string; desc: string }[] = [
  { key: 'PHRASAL_VERB', label: '动词短语', desc: '动词 + 介词/副词，如 account for' },
  { key: 'VERB_PHRASE', label: '动词搭配', desc: '动词开头的多词组合，如 take responsibility for' },
  { key: 'PREP_PHRASE', label: '介词短语', desc: '介词开头，写作高频，如 in terms of' },
  { key: 'COLLOCATION', label: '固定搭配', desc: '习惯搭配，如 heavy rain、make a decision' },
  { key: 'CONNECT', label: '过渡连接', desc: '段落衔接，如 as a result、on the contrary' },
  { key: 'IDIOM', label: '习语', desc: '地道表达，如 a piece of cake、once in a blue moon' },
]

export const WRITING_CATS: { key: WritingCat; label: string; desc: string }[] = [
  { key: 'OPEN', label: '开头段', desc: '现象引入、观点对立、图画描述' },
  { key: 'BODY', label: '主体段', desc: '原因分析、举例论证、让步反驳' },
  { key: 'CLOSE', label: '结尾段', desc: '总结、建议、升华' },
  { key: 'CHART', label: '图表作文', desc: '升降、波动、峰值、占比' },
  { key: 'LETTER', label: '书信应用', desc: '申请、感谢、道歉、邀请' },
  { key: 'TRANSLATE', label: '翻译常用', desc: '文化、经济、社会类表达' },
]

const cache = new Map<string, unknown>()

export async function loadJson<T>(file: string): Promise<T> {
  const hit = cache.get(file)
  if (hit) return hit as T
  const url = `${import.meta.env.BASE_URL}data/${file}`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`无法加载 ${file}: ${res.status}`)
  const data = (await res.json()) as T
  cache.set(file, data)
  return data
}

export async function loadPhrases(): Promise<Phrase[]> {
  const doc = await loadJson<{ items: Phrase[] }>('phrases.json')
  return doc.items ?? []
}

export async function loadSentences(): Promise<Sentence[]> {
  const doc = await loadJson<{ items: Sentence[] }>('sentences.json')
  return doc.items ?? []
}

export async function loadWriting(): Promise<WritingItem[]> {
  const doc = await loadJson<{ items: WritingItem[] }>('writing.json')
  return doc.items ?? []
}

/** 把「英文｜中文」拆成两段，搭配字段就是这个格式 */
export function splitCollocation(raw: string): { en: string; zh: string } {
  const [en, zh] = String(raw).split('｜')
  return { en: (en ?? '').trim(), zh: (zh ?? '').trim() }
}

export function shuffle<T>(arr: T[]): T[] {
  const out = [...arr]
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
