import fs from 'node:fs/promises'
import path from 'node:path'

type Seed = {
  version: string
  words: { id: number; word: string; tags: string[]; meanings: unknown[] }[]
  questions: { id: number; answer: string }[]
  sources: { name: string }[]
}

async function main() {
  const seedPath = path.join(process.cwd(), 'public', 'data', 'seed.json')
  const text = await fs.readFile(seedPath, 'utf8')
  const seed = JSON.parse(text) as Seed

  const checks: [string, boolean, string][] = [
    ['seed.json 可解析', Boolean(seed.version), seed.version ?? ''],
    ['词库数量 > 5000', seed.words.length > 5000, String(seed.words.length)],
    ['包含 CET4 标签', seed.words.some((w) => w.tags.includes('CET4')), ''],
    ['包含 CET6 标签', seed.words.some((w) => w.tags.includes('CET6')), ''],
    ['示例题 > 0', seed.questions.length > 0, String(seed.questions.length)],
    ['数据来源记录 > 0', seed.sources.length > 0, String(seed.sources.length)],
  ]

  let failed = 0
  for (const [name, ok, detail] of checks) {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` (${detail})` : ''}`)
    if (!ok) failed += 1
  }

  if (process.env.SMOKE_API === '1') {
    const res = await fetch('http://127.0.0.1:3000/api/health')
    const body = await res.json()
    const ok = res.ok && body.ok === true
    console.log(`${ok ? 'PASS' : 'FAIL'}  API /api/health 可访问`)
    if (!ok) failed += 1
  }

  if (failed) process.exit(1)
  console.log('SMOKE TEST ALL PASSED')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
