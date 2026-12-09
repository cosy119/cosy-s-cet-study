import type { CategoryStat, DailyStat, ResultMix, Word } from './types'

type LogLike = { result: string; reviewedAt: string }

export function dateKey(value: Date | string): string {
  const d = typeof value === 'string' ? new Date(value) : value
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function buildDaily(logs: LogLike[], days = 14): DailyStat[] {
  const byDate = new Map<string, DailyStat>()
  const today = new Date()

  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    const key = dateKey(d)
    byDate.set(key, { date: key, reviews: 0, known: 0, fuzzy: 0, unknown: 0 })
  }

  for (const log of logs) {
    const key = dateKey(log.reviewedAt)
    const row = byDate.get(key)
    if (!row) continue
    row.reviews += 1
    if (log.result === 'KNOW') row.known += 1
    else if (log.result === 'FUZZY') row.fuzzy += 1
    else row.unknown += 1
  }

  return [...byDate.values()]
}

export function buildResultMix(logs: LogLike[]): ResultMix {
  const mix: ResultMix = { KNOW: 0, FUZZY: 0, UNKNOWN: 0 }
  for (const log of logs) {
    if (log.result === 'KNOW') mix.KNOW += 1
    else if (log.result === 'FUZZY') mix.FUZZY += 1
    else mix.UNKNOWN += 1
  }
  return mix
}

export function computeStreak(logs: LogLike[]): number {
  const studied = new Set(logs.map((log) => dateKey(log.reviewedAt)))
  const cursor = new Date()
  if (!studied.has(dateKey(cursor))) cursor.setDate(cursor.getDate() - 1)

  let streak = 0
  while (studied.has(dateKey(cursor))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export function buildCategoryStats(words: Word[], limit = 8): CategoryStat[] {
  const counts = new Map<string, number>()
  for (const word of words) {
    const name = word.category?.trim() || '未分类'
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
}

export function endOfToday(): Date {
  const d = new Date()
  d.setHours(23, 59, 59, 999)
  return d
}
