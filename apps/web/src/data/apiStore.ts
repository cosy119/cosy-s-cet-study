import type { Meta, QueryWords, ReviewResult, Stats, StudyStore, Word, Question } from './types'

const API_BASE = import.meta.env.VITE_API_BASE || ''

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`API ${res.status}: ${text || res.statusText}`)
  }
  return (await res.json()) as T
}

export function createApiStore(): StudyStore {
  return {
    mode: 'api',

    health: () => request('/api/health'),
    meta: () => request<Meta>('/api/meta'),

    words(params = {}) {
      const qs = new URLSearchParams()
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== '') qs.set(key, String(value))
      }
      return request(`/api/words?${qs.toString()}`)
    },

    review(limit = 20, level) {
      const qs = new URLSearchParams({ limit: String(limit) })
      if (level) qs.set('level', level)
      return request(`/api/review?${qs.toString()}`)
    },
    wrong: (limit = 50) => request(`/api/wrong?limit=${limit}`),

    async record(wordId, result: ReviewResult) {
      await request(`/api/progress/${wordId}`, {
        method: 'POST',
        body: JSON.stringify({ result }),
      })
    },

    async recordWord(word: string, result: ReviewResult) {
      await request('/api/progress', {
        method: 'POST',
        body: JSON.stringify({ word, result }),
      })
    },

    stats: (days = 14) => request<Stats>(`/api/stats?days=${days}`),
    questions: () => request<{ items: Question[] }>('/api/questions'),

    submit(answers) {
      return request('/api/exams', {
        method: 'POST',
        body: JSON.stringify({ answers }),
      })
    },

    async exportData() {
      return JSON.stringify({ mode: 'api', note: '本地数据库位于 apps/api/prisma/dev.db' }, null, 2)
    },

    async importData() {
      throw new Error('API 模式下请直接管理 apps/api/prisma/dev.db 文件')
    },

    /** SQLite 里是全量词库，无需分片加载 */
    async loadAdvanced() {},

    async advancedLoaded() {
      return true
    },

    async getSetting(key: string) {
      const data = await request<{ value?: string | null }>(`/api/settings/${encodeURIComponent(key)}`)
      return data.value ?? null
    },

    async setSetting(key: string, value: string) {
      await request(`/api/settings/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: JSON.stringify({ value }),
      })
    },
  }
}
