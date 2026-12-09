/**
 * UI 真实运行时验证（Chrome DevTools Protocol）
 *
 * 用途：不做静态推断，真的开浏览器、真的点击输入、真的断言，跑完顺手截图。
 *
 * 用法：
 *   npm run verify:ui                       # 默认验证 http://localhost:5173（本地 API 模式）
 *   npm run verify:ui -- --base http://localhost:4174/cosy-s-cet-study   # 验证 Pages 静态版
 *   npm run verify:ui -- --keep             # 保留截图和浏览器配置目录
 *
 * 前置：dev server 或 preview server 已经在跑。
 * 依赖：本机装了 Chrome；用 CHROME_PATH 环境变量可以覆盖路径。
 */

import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const args = process.argv.slice(2)
const getArg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback
}
const BASE = getArg('base', process.env.BASE_URL || 'http://localhost:5173')
const PORT = Number(getArg('port', '9333'))
const KEEP = args.includes('--keep')
/** --only=wordbook 只跑名字包含该片段的交互用例，方便改一处验一处 */
const ONLY = getArg('only', '')
const SHOT_DIR = '.verify-shots'
const PROFILE = join(tmpdir(), `cet-verify-${Date.now()}`)

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean)

const chromePath = CHROME_CANDIDATES.find((p) => existsSync(p))
if (!chromePath) {
  console.error('找不到 Chrome，请用 CHROME_PATH 环境变量指定可执行文件路径')
  process.exit(2)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function waitForPort(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url)
      if (res.ok) return true
    } catch {
      /* 还没起来 */
    }
    await sleep(300)
  }
  throw new Error(`等待 ${url} 超时`)
}

const chrome = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    `--remote-debugging-port=${PORT}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${PROFILE}`,
    '--window-size=1440,960',
    'about:blank',
  ],
  { stdio: 'ignore', detached: false },
)

const cleanup = () => {
  try {
    chrome.kill('SIGKILL')
  } catch {
    /* 已经退了 */
  }
  if (KEEP) return
  // Chrome 退出后 Crashpad 的 *.pma 还会被占用一两秒，EBUSY 不影响验证结果
  for (let i = 0; i < 3; i += 1) {
    try {
      rmSync(PROFILE, { recursive: true, force: true })
      return
    } catch (e) {
      if (e?.code !== 'EBUSY' || i === 2) return
    }
  }
}
process.on('exit', cleanup)

await waitForPort(`http://127.0.0.1:${PORT}/json/version`)
mkdirSync(SHOT_DIR, { recursive: true })

// 记下开跑时间：验证会真的点「不认识 / 交卷」，这些假复习记录要能被清理
const STARTED_AT = new Date().toISOString()
writeFileSync(join(SHOT_DIR, 'last-run.json'), JSON.stringify({ startedAt: STARTED_AT, base: BASE }, null, 2))

/** 打开一个标签页并返回一个会话对象 */
async function openPage(url, { mobile = false } = {}) {
  const res = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })
  if (!res.ok) throw new Error(`创建标签页失败：${res.status}`)
  const target = await res.json()
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true })
    ws.addEventListener('error', reject, { once: true })
  })

  const errors = []
  let seq = 0
  const pending = new Map()
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(JSON.stringify(msg.error)))
      else resolve(msg.result)
      return
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(`[exception] ${msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text}`)
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(`[console] ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`)
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      const url = msg.params.entry.url ? ` ${msg.params.entry.url}` : ''
      errors.push(`[log] ${msg.params.entry.text}${url}`)
    }
  })

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq
      pending.set(id, { resolve, reject })
      ws.send(JSON.stringify({ id, method, params }))
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id)
          reject(new Error(`timeout: ${method}`))
        }
      }, 30000)
    })

  await send('Runtime.enable')
  await send('Log.enable')
  await send('Page.enable')
  if (mobile) {
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
  }

  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || 'evaluate 失败')
    return r.result.value
  }

  const screenshot = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(join(SHOT_DIR, `${name}.png`), Buffer.from(r.data, 'base64'))
  }

  const close = async () => {
    ws.close()
    await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`).catch(() => {})
  }

  return { send, evaluate, screenshot, close, errors }
}

// ---------------------------------------------------------------- 用例定义

const ROUTES = [
  '#/', '#/modules', '#/study', '#/plan', '#/wordbook', '#/phrases', '#/sentences', '#/grammar',
  '#/typing', '#/listening', '#/reading', '#/translation', '#/writing', '#/pronounce',
  '#/exam', '#/papers', '#/questions', '#/review', '#/stats', '#/settings',
]

/** 交互用例：wait 之后先跑 action，再取 probe 断言 */
const CASES = [
  {
    name: 'dashboard',
    hash: '#/',
    wait: 3500,
    probe: `(() => ({
      metrics: document.querySelectorAll('.metric-card').length,
      canvases: document.querySelectorAll('canvas').length,
    }))()`,
    expect: (p) => p.metrics === 4 && p.canvases >= 2,
  },
  {
    name: 'modules',
    hash: '#/modules',
    wait: 2000,
    probe: `(() => ({
      active: document.querySelectorAll('.module-card.active').length,
      sources: document.querySelectorAll('.source-row').length,
    }))()`,
    expect: (p) => p.active >= 17 && p.sources >= 10,
  },
  {
    name: 'listening-check',
    hash: '#/listening',
    wait: 4000,
    action: `(async () => {
      const ta = document.querySelector('textarea')
      ta.value = 'this is my guess at the sentence'
      ta.dispatchEvent(new Event('input', { bubbles: true }))
      await new Promise(r => setTimeout(r, 200));
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '检查').click()
      await new Promise(r => setTimeout(r, 1200))
      return true
    })()`,
    probe: `(() => ({
      panel: !!document.querySelector('.diff-panel'),
      tokens: document.querySelectorAll('.diff-token').length,
      miss: document.querySelectorAll('.diff-token.miss').length,
      reference: document.querySelector('.reference p')?.textContent?.trim().length || 0,
    }))()`,
    expect: (p) => p.panel && p.tokens > 0 && p.miss > 0 && p.reference > 10,
  },
  {
    name: 'reading',
    hash: '#/reading',
    wait: 3000,
    action: `(async () => {
      [...document.querySelectorAll('button')].find(b => b.textContent.includes('载入示例文本')).click()
      await new Promise(r => setTimeout(r, 400));
      [...document.querySelectorAll('button')].find(b => b.textContent.includes('开始标注')).click()
      await new Promise(r => setTimeout(r, 900))
      return true
    })()`,
    probe: `(() => ({
      metrics: document.querySelectorAll('.metric-card').length,
      tokens: document.querySelectorAll('.tok.new').length,
      hard: document.querySelectorAll('.list-item').length,
    }))()`,
    expect: (p) => p.metrics === 4 && p.tokens > 0 && p.hard > 0,
  },
  {
    name: 'exam-running',
    hash: '#/exam',
    wait: 2500,
    action: `(async () => {
      [...document.querySelectorAll('button')].find(b => b.textContent.includes('开始模考')).click()
      await new Promise(r => setTimeout(r, 1800));
      document.querySelector('.option')?.click()
      await new Promise(r => setTimeout(r, 300))
      return true
    })()`,
    probe: `(() => ({
      stage: !!document.querySelector('.exam-main'),
      cells: document.querySelectorAll('.sheet-cell').length,
      timer: document.querySelector('.timer')?.textContent?.trim() || '',
      answered: document.querySelector('.answered')?.textContent?.trim() || '',
    }))()`,
    expect: (p) => p.stage && p.cells === 20 && /^\d\d:\d\d$/.test(p.timer) && p.answered.includes('1 / 20'),
  },
  {
    name: 'exam-submit',
    hash: '#/exam',
    wait: 2500,
    action: `(async () => {
      [...document.querySelectorAll('button')].find(b => b.textContent.includes('开始模考')).click()
      await new Promise(r => setTimeout(r, 1600));
      document.querySelector('.option')?.click()
      await new Promise(r => setTimeout(r, 200));
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '交卷判分').click()
      await new Promise(r => setTimeout(r, 1800))
      return true
    })()`,
    probe: `(() => ({
      result: !!document.querySelector('.result-hero'),
      rows: document.querySelectorAll('.review-row').length,
      acc: document.querySelector('.result-acc')?.textContent?.trim() || '',
    }))()`,
    expect: (p) => p.result && p.rows === 20 && p.acc.includes('正确率'),
  },
  {
    name: 'writing',
    hash: '#/writing',
    wait: 2500,
    action: `(async () => {
      const ta = document.querySelector('textarea')
      ta.value = 'In recent years, online learning has become a topic of heated debate. However, I firmly believe that it brings more benefits than harm.\\n\\nThe primary reason for this is that students can arrange their own schedule. A case in point is a student who works part time.\\n\\nAdmittedly, there is some truth in the opposite view. Therefore, we should take concrete steps to improve it.'
      ta.dispatchEvent(new Event('input', { bubbles: true }))
      await new Promise(r => setTimeout(r, 500))
      return true
    })()`,
    probe: `(() => ({
      meta: document.querySelector('.editor-meta')?.textContent?.trim() || '',
      checks: document.querySelectorAll('.check-item').length,
      outline: document.querySelectorAll('.outline-item').length,
      kitItems: document.querySelectorAll('.writing-item').length,
    }))()`,
    expect: (p) => p.checks === 6 && p.outline >= 3 && p.kitItems > 10 && /\d+ 词/.test(p.meta),
  },
  {
    name: 'translation',
    hash: '#/translation',
    wait: 3000,
    action: `(async () => {
      const ta = document.querySelector('textarea')
      ta.value = 'this is a test answer'
      ta.dispatchEvent(new Event('input', { bubbles: true }))
      await new Promise(r => setTimeout(r, 200));
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '提交对照')?.click()
      await new Promise(r => setTimeout(r, 1000))
      return true
    })()`,
    probe: `(() => ({
      submitted: !!document.querySelector('.compare-panel'),
      blocks: document.querySelectorAll('.compare-block').length,
      keywords: document.querySelectorAll('.kw').length,
      prompt: document.querySelector('.prompt-text')?.textContent?.trim().length || 0,
    }))()`,
    expect: (p) => p.submitted && p.blocks >= 3 && p.keywords > 0 && p.prompt > 10,
  },
  {
    name: 'pronounce',
    hash: '#/pronounce',
    wait: 3000,
    probe: `(() => ({
      target: document.querySelector('.target-text')?.textContent?.trim().length || 0,
      record: !!document.querySelector('.record-button'),
      recognize: [...document.querySelectorAll('button')].some(b => b.textContent.includes('自动评分')),
    }))()`,
    expect: (p) => p.target > 0 && p.record && p.recognize,
  },
  {
    name: 'stats',
    hash: '#/stats',
    wait: 3000,
    probe: `(() => ({
      metrics: document.querySelectorAll('.metric-card').length,
      canvases: document.querySelectorAll('canvas').length,
    }))()`,
    expect: (p) => p.metrics === 4 && p.canvases >= 2,
  },
  {
    name: 'wordbook',
    hash: '#/wordbook',
    wait: 3000,
    probe: `(() => ({
      cards: document.querySelectorAll('.word-item').length,
      pager: !!document.querySelector('.pager'),
      levelChips: document.querySelectorAll('.level-chip').length,
      total: (document.body.innerText.match(/([\\d,]+)\\s*词/) || [])[1] || '',
      advFetched: performance.getEntriesByType('resource').some((r) => r.name.includes('seed.advanced.json')),
    }))()`,
    // 首屏不该拉雅思/托福分片：API 模式本来就全在 SQLite，静态模式靠 core 就够
    expect: (p) => p.cards === 20 && p.pager && p.levelChips === 6 && p.total.length > 0 && p.advFetched === false,
  },
  {
    name: 'wordbook-lazy',
    hash: '#/wordbook',
    wait: 3000,
    probe: `(() => {
      const shown = (document.querySelector('.result-count')?.textContent || '').replace(/\\s+/g, ' ').trim()
      return {
        browser: document.body.innerText.includes('Pages 静态模式'),
        advFetched: performance.getEntriesByType('resource').some((r) => r.name.includes('seed.advanced.json')),
        banner: !!document.querySelector('.adv-banner'),
        shown,
      }
    })()`,
    // 静态模式：默认只灌 core，给出加载入口；API 模式：无提示条且直接全量
    expect: (p) =>
      p.advFetched === false &&
      (p.browser ? p.banner === true && p.shown.includes('8,472') : p.banner === false && p.shown.includes('13,696')),
  },
  {
    name: 'wordbook-load-advanced',
    hash: '#/wordbook',
    wait: 3000,
    action: `(async () => {
      const btn = document.querySelector('.adv-banner button')
      if (btn) { btn.click(); await new Promise((r) => setTimeout(r, 4000)) }
      return true
    })()`,
    probe: `(() => {
      const shown = (document.querySelector('.result-count')?.textContent || '').replace(/\\s+/g, ' ').trim()
      return {
        browser: document.body.innerText.includes('Pages 静态模式'),
        banner: !!document.querySelector('.adv-banner'),
        advFetched: performance.getEntriesByType('resource').some((r) => r.name.includes('seed.advanced.json')),
        shown,
      }
    })()`,
    expect: (p) => p.banner === false && p.shown.includes('13,696') && (p.browser ? p.advFetched === true : true),
  },
  {
    name: 'wordbook-ielts',
    hash: '#/wordbook',
    wait: 2600,
    action: `(async () => {
      const chips = [...document.querySelectorAll('.level-chip')]
      const ielts = chips.find((c) => c.textContent.includes('雅思'))
      ielts.click()
      await new Promise((r) => setTimeout(r, 1400))
      const box = document.querySelector('.primary-check input')
      if (box) { box.click(); await new Promise((r) => setTimeout(r, 1400)) }
      return true
    })()`,
    probe: `(() => ({
      cards: document.querySelectorAll('.word-item').length,
      label: document.querySelector('.result-count')?.textContent?.replace(/\\s+/g, ' ').trim() || '',
      firstWord: document.querySelector('.word-title strong')?.textContent?.trim() || '',
    }))()`,
    expect: (p) => p.cards > 0 && p.label.includes('雅思'),
  },
  {
    name: 'study-ielts',
    hash: '#/study',
    wait: 2600,
    action: `(async () => {
      const chip = [...document.querySelectorAll('.level-bar .level-chip')].find((c) => c.textContent.includes('雅思'))
      if (chip) { chip.click(); await new Promise((r) => setTimeout(r, 3500)) }
      return true
    })()`,
    probe: `(() => ({
      chips: document.querySelectorAll('.level-bar .level-chip').length,
      active: document.querySelector('.level-bar .level-chip.active')?.textContent?.trim() || '',
      word: document.querySelector('.word-main h2')?.textContent?.trim() || '',
      tag: document.querySelector('.word-meta .level-badge')?.textContent?.trim() || '',
    }))()`,
    // 选雅思档要能正常出题（静态模式下 review() 会顺手把 advanced 分片灌进来）
    expect: (p) => p.chips >= 6 && p.active.includes('雅思') && p.word.length > 0,
  },
  {
    name: 'phrases',
    hash: '#/phrases',
    wait: 3200,
    probe: `(() => ({
      cards: document.querySelectorAll('.phrase-card').length,
      curated: document.querySelectorAll('.phrase-card.curated').length,
      tabs: document.querySelectorAll('.type-tab').length,
      count: document.querySelector('.result-count')?.textContent?.trim() || '',
    }))()`,
    expect: (p) => p.cards === 24 && p.curated === 24 && p.tabs >= 7,
  },
  {
    name: 'phrases-prep',
    hash: '#/phrases',
    wait: 3000,
    action: `(async () => {
      const tabs = [...document.querySelectorAll('.type-tab')]
      const t = tabs.find((x) => x.textContent.includes('介词短语'))
      t.click()
      await new Promise((r) => setTimeout(r, 900))
      return true
    })()`,
    probe: `(() => ({
      cards: document.querySelectorAll('.phrase-card').length,
      first: document.querySelector('.phrase-head strong')?.textContent?.trim() || '',
      badge: document.querySelector('.type-badge')?.textContent?.trim() || '',
    }))()`,
    expect: (p) => p.cards > 0 && p.badge === '介词短语',
  },
  {
    name: 'sentences',
    hash: '#/sentences',
    wait: 3200,
    probe: `(() => ({
      cards: document.querySelectorAll('.sent-card').length,
      cefrChips: document.querySelectorAll('.chip-row .chip').length,
      words: document.querySelectorAll('.word-count').length,
      firstLen: document.querySelector('.sent-en')?.textContent?.trim().split(/\\s+/).length || 0,
    }))()`,
    expect: (p) => p.cards === 20 && p.cefrChips > 6 && p.firstLen >= 12,
  },
  {
    name: 'writing-templates',
    hash: '#/writing',
    wait: 3200,
    action: `(async () => {
      const tab = [...document.querySelectorAll('.cat-tab')].find((x) => x.textContent.includes('图表'))
      if (tab) tab.click()
      await new Promise((r) => setTimeout(r, 700))
      return true
    })()`,
    probe: `(() => ({
      catTabs: document.querySelectorAll('.cat-tab').length,
      items: document.querySelectorAll('.writing-item').length,
      activeCat: document.querySelector('.cat-tab.active')?.textContent?.trim() || '',
    }))()`,
    expect: (p) => p.catTabs === 6 && p.items > 10 && p.activeCat.includes('图表作文'),
  },
  {
    name: 'grammar',
    hash: '#/grammar',
    wait: 3000,
    probe: `(() => ({
      topics: document.querySelectorAll('.topic-item').length,
      points: document.querySelectorAll('.point').length,
      contrasts: document.querySelectorAll('.contrast').length,
      drills: document.querySelectorAll('.drill').length,
    }))()`,
    expect: (p) => p.topics === 12 && p.points > 0 && p.contrasts > 0 && p.drills > 0,
  },
  {
    name: 'grammar-reveal',
    hash: '#/grammar',
    wait: 3000,
    action: `(async () => {
      const btn = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '显示答案')
      if (btn) btn.click()
      await new Promise((r) => setTimeout(r, 600))
      return true
    })()`,
    probe: `(() => ({
      explains: document.querySelectorAll('.drill-explain').length,
      right: document.querySelectorAll('.drill-option.right').length,
    }))()`,
    expect: (p) => p.explains > 0 && p.right > 0,
  },
  {
    name: 'papers',
    hash: '#/papers',
    wait: 3200,
    probe: `(() => ({
      tabs: document.querySelectorAll('.paper-tab').length,
      bank: document.querySelectorAll('.bank-word').length,
      blanks: document.querySelectorAll('.blank-row').length,
      qs: document.querySelectorAll('.q-card').length,
      timer: document.querySelector('.paper-timer')?.textContent?.trim() || '',
    }))()`,
    expect: (p) => p.tabs === 2 && p.bank === 15 && p.blanks === 10 && p.qs === 10 && /^\d{2}:\d{2}$/.test(p.timer),
  },
  {
    name: 'papers-submit',
    hash: '#/papers',
    wait: 3200,
    action: `(async () => {
      const btn = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '交卷')
      if (btn) btn.click()
      await new Promise((r) => setTimeout(r, 800))
      return true
    })()`,
    probe: `(() => ({
      scoreCard: document.querySelectorAll('.score-card').length,
      qExplains: document.querySelectorAll('.q-explain').length,
      blankAnswers: document.querySelectorAll('.blank-answer').length,
      got: document.querySelector('.score-num')?.textContent?.trim() || '',
    }))()`,
    expect: (p) => p.scoreCard === 1 && p.qExplains === 10 && p.blankAnswers === 10,
  },
  {
    name: 'plan',
    hash: '#/plan',
    wait: 3000,
    // 首次是向导，点一下生成计划；之后计划已存在就直接断言看板
    action: `(async () => {
      const btn = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '生成计划')
      if (btn) {
        btn.click()
        await new Promise((r) => setTimeout(r, 1500))
      }
      return true
    })()`,
    probe: `(() => ({
      hero: document.querySelectorAll('.plan-hero').length,
      metrics: document.querySelectorAll('.metric').length,
      cells: document.querySelectorAll('.calendar .cell').length,
      daily: document.querySelector('.metric-num')?.textContent?.trim() || '',
      ring: document.querySelector('.ring-num')?.textContent?.trim() || '',
      scale: document.querySelectorAll('.scale-item').length,
    }))()`,
    expect: (p) => p.hero === 1 && p.metrics === 4 && p.cells >= 14 && p.scale === 4 && /\d/.test(p.daily) && p.ring.endsWith('%'),
  },
]

// ---------------------------------------------------------------- 执行

let failures = 0

// 1. 全路由控制台错误扫描
if (ONLY) console.log(`\n▶ 只跑用例：${ONLY}（跳过路由扫描与移动端）`)
else console.log(`\n▶ 路由扫描（${BASE}）`)
for (const route of (ONLY ? [] : ROUTES)) {
  let page = null
  try {
    page = await openPage(`${BASE}/${route}`)
    await sleep(3000)
    const title = await page.evaluate(`document.querySelector('.topbar h1')?.textContent?.trim() || ''`)
    const ok = page.errors.length === 0 && title.length > 0
    if (!ok) failures += 1
    console.log(`${ok ? '  ok  ' : '  FAIL'} ${route.padEnd(16)} ${title}${page.errors.length ? ' | ' + page.errors[0] : ''}`)
  } catch (e) {
    failures += 1
    console.log(`  FAIL ${route.padEnd(16)} ${e.message}`)
  } finally {
    await page?.close()
  }
}

// 2. 交互用例
console.log(`\n▶ 交互用例`)
for (const c of (ONLY ? CASES.filter((x) => x.name.includes(ONLY)) : CASES)) {
  let page = null
  try {
    page = await openPage(`${BASE}/${c.hash}`)
    await sleep(c.wait)
    if (c.action) await page.evaluate(c.action)
    await sleep(400)
    const probe = await page.evaluate(c.probe)
    await page.screenshot(c.name)
    const passed = page.errors.length === 0 && c.expect(probe)
    if (!passed) failures += 1
    console.log(`${passed ? '  ok  ' : '  FAIL'} ${c.name.padEnd(16)} ${JSON.stringify(probe)}${page.errors.length ? ' | ' + page.errors[0] : ''}`)
  } catch (e) {
    failures += 1
    console.log(`  FAIL ${c.name.padEnd(16)} ${e.message}`)
  } finally {
    await page?.close()
  }
}

// 3. 移动端 390px 横向溢出
console.log(`\n▶ 移动端 390px 溢出`)
for (const route of (ONLY ? [] : ROUTES)) {
  let page = null
  try {
    page = await openPage(`${BASE}/${route}`, { mobile: true })
    await sleep(2600)
    const r = await page.evaluate(`(() => {
      const doc = document.documentElement
      return { scroll: doc.scrollWidth, client: doc.clientWidth }
    })()`)
    const ok = r.scroll <= r.client
    if (!ok) failures += 1
    console.log(`${ok ? '  ok  ' : '  FAIL'} ${route.padEnd(16)} scroll=${r.scroll} client=${r.client}`)
  } catch (e) {
    failures += 1
    console.log(`  FAIL ${route.padEnd(16)} ${e.message}`)
  } finally {
    await page?.close()
  }
}

console.log(`\n截图目录：${SHOT_DIR}`)
console.log(failures === 0 ? '\n全部通过 ✓' : `\n${failures} 项失败 ✗`)
console.log('验证过程写入的复习记录可用 `npm run db:clean-verify` 清掉')
cleanup()
process.exit(failures === 0 ? 0 : 1)
