/**
 * 清掉 `npm run verify:ui` 写进 SQLite 的假复习记录。
 *
 * 验证脚本会真的点「不认识」、真的交卷，API 模式下这些都会落库，
 * 结果就是「今日复习 20 次 / 已掌握 0」这种自相矛盾的统计。
 *
 * 判据：scripts/verify-ui.mjs 每次开跑都会写 .verify-shots/last-run.json，
 * 只删这个时间点之后写入的 ReviewLog 和 UserProgress。
 *
 * 用法：npm run db:clean-verify
 */
import { PrismaClient } from '@prisma/client'
import fs from 'node:fs'
import path from 'node:path'

async function main() {
  const marker = path.join(process.cwd(), '.verify-shots', 'last-run.json')
  if (!fs.existsSync(marker)) {
    console.log('没有找到 .verify-shots/last-run.json，先跑一次 npm run verify:ui')
    return
  }

  const { startedAt, base } = JSON.parse(fs.readFileSync(marker, 'utf8')) as { startedAt: string; base: string }
  if (base && !/localhost|127\.0\.0\.1/.test(base)) {
    console.log(`上次验证跑的是 ${base}，不是本地 API，无需清理`)
    return
  }

  const since = new Date(startedAt)
  const prisma = new PrismaClient()
  const logs = await prisma.reviewLog.deleteMany({ where: { reviewedAt: { gte: since } } })
  const progress = await prisma.userProgress.deleteMany({ where: { lastReview: { gte: since } } })
  const [leftLogs, leftProgress] = await Promise.all([prisma.reviewLog.count(), prisma.userProgress.count()])

  console.log(
    `已删除 ${since.toLocaleString('zh-CN')} 之后的记录：复习日志 ${logs.count} 条，进度 ${progress.count} 条；` +
      `当前剩余 日志 ${leftLogs} / 进度 ${leftProgress}`,
  )
  await prisma.$disconnect()
}

main().catch(async (e) => {
  console.error(e)
  process.exit(1)
})
