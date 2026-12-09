type LogLike = { result: string; reviewedAt: Date }

export function dateKey(value: Date): string {
  const y = value.getFullYear()
  const m = String(value.getMonth() + 1).padStart(2, '0')
  const day = String(value.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function buildDaily(logs: LogLike[], days = 14) {
  const byDate = new Map<string, { date: string; reviews: number; known: number; fuzzy: number; unknown: number }>()
  const today = new Date()

  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(today)
    d.setDate(today.getDate() - i)
    const key = dateKey(d)
    byDate.set(key, { date: key, reviews: 0, known: 0, fuzzy: 0, unknown: 0 })
  }

  for (const log of logs) {
    const row = byDate.get(dateKey(log.reviewedAt))
    if (!row) continue
    row.reviews += 1
    if (log.result === 'KNOW') row.known += 1
    else if (log.result === 'FUZZY') row.fuzzy += 1
    else row.unknown += 1
  }

  return [...byDate.values()]
}

export function buildResultMix(logs: LogLike[]) {
  const mix = { KNOW: 0, FUZZY: 0, UNKNOWN: 0 }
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

export function buildCategoryStats(rows: { category: string | null; count: number }[], limit = 8) {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const name = row.category?.trim() || '未分类'
    counts.set(name, (counts.get(name) ?? 0) + row.count)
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
