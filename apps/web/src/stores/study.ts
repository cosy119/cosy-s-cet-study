import { defineStore } from 'pinia'
import { ref } from 'vue'
import { store } from '../data'
import type { Meta, Question, ReviewResult, Stats, Word } from '../data/types'

export const useStudyStore = defineStore('study', () => {
  const mode = store.mode
  const ready = ref(false)
  const meta = ref<Meta | null>(null)
  const stats = ref<Stats | null>(null)
  const studyWords = ref<Word[]>([])
  const wrongWords = ref<Word[]>([])
  const questions = ref<Question[]>([])
  const lastResult = ref<{ score: number; total: number } | null>(null)
  const error = ref('')

  async function init() {
    if (ready.value) return
    try {
      await store.health()
      const [m, s] = await Promise.all([store.meta(), store.stats()])
      meta.value = m
      stats.value = s
      ready.value = true
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
    }
  }

  async function refreshStats() {
    stats.value = await store.stats()
    meta.value = await store.meta()
  }

  /** level 支持逗号分隔的多选，例如 'CET4,CET6'；不传则全库 */
  async function loadStudy(limit = 10, level?: string) {
    const res = await store.review(limit, level)
    studyWords.value = res.items
  }

  async function loadWrong(limit = 50) {
    const res = await store.wrong(limit)
    wrongWords.value = res.items
  }

  async function record(wordId: number, result: ReviewResult) {
    await store.record(wordId, result)
    await refreshStats()
  }

  /** 按单词回写，供阅读 / 精听 / 翻译 / 模考这些用 seed 词库的模块使用 */
  async function recordWord(word: string, result: ReviewResult) {
    await store.recordWord(word, result)
    await refreshStats()
  }

  async function loadQuestions() {
    const res = await store.questions()
    questions.value = res.items
  }

  async function submit(answers: { questionId: number; answer: string }[]) {
    lastResult.value = await store.submit(answers)
    return lastResult.value
  }

  return {
    mode,
    ready,
    meta,
    stats,
    studyWords,
    wrongWords,
    questions,
    lastResult,
    error,
    init,
    refreshStats,
    loadStudy,
    loadWrong,
    record,
    recordWord,
    loadQuestions,
    submit,
  }
})
