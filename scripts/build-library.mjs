/**
 * 构建分级词库与内容库。
 *
 * 输入：
 *   data/sources/{cet_full_list,cet4,cet6,junior,senior,toefl,ielts}.json   原始词表（本地缓存，已 gitignore）
 *   data/curated/{phrases,writing,papers,grammar}.json                     人工精选内容
 *   public/data/seed.json                                                  上一次的词库（作为 base，保留已积累的元数据）
 *
 * 输出：
 *   public/data/seed.json          词库 core（基础/四级/六级，带 levels 五档分级 + 雅思搭配/辨析/音标）
 *   public/data/seed.advanced.json 词库 advanced（雅思/托福独有词，切档时按需加载）
 *   public/data/phrases.json       短语与固定搭配（人工精选优先 + 雅思搭配自动提取）
 *   public/data/sentences.json     好句库（雅思例句筛选）
 *   public/data/writing.json       作文万能句
 *   public/data/papers.json        模拟卷（选词填空 / 仔细阅读 / 翻译 / 写作）
 *   public/data/grammar.json       语法句式专题
 *
 * 用法：node scripts/build-library.mjs
 */

import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const src = (f) => path.join(root, 'data', 'sources', f)
const curated = (f) => path.join(root, 'data', 'curated', f)
const out = (f) => path.join(root, 'public', 'data', f)

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
const readJsonSafe = (p, fallback) => {
  try {
    return readJson(p)
  } catch {
    return fallback
  }
}

/** 五档分级：基础（高中及以前）/ 四级 / 六级 / 雅思 / 托福 */
const LEVELS = ['BASIC', 'CET4', 'CET6', 'IELTS', 'TOEFL']
const LEVEL_ORDER = { BASIC: 0, CET4: 1, CET6: 2, IELTS: 3, TOEFL: 3 }

const norm = (s) => String(s ?? '').trim().toLowerCase()

/** 只接受真正的单个词，避免把短语塞进词库 */
const isWordLike = (s) => /^[a-z][a-z'’-]*$/.test(s) && s.length >= 1

function loadWordList(file, level) {
  const rows = readJsonSafe(src(file), [])
  const set = new Set()
  for (const row of rows) {
    const w = norm(row?.word ?? row?.w)
    if (w && isWordLike(w)) set.add(w)
  }
  console.log(`[source] ${file.padEnd(18)} level=${level.padEnd(5)} rows=${rows.length} uniq=${set.size}`)
  return set
}

/**
 * CEFR 派生档位。
 * 雅思词库里的 that / they / with 这类虚词不在四六级词表里，若只按词表打标，
 * 它们会被标成「仅雅思」，与实际水平完全不符。这里用 CEFR 兜底：
 *   A1/A2 -> 至少算基础（高中及以前）
 *   B1    -> 至少算四级
 *   B2    -> 至少算六级
 */
function deriveLevels(key, levelSets, cefr) {
  const levels = new Set(LEVELS.filter((lv) => levelSets[lv].has(key)))
  const c = String(cefr ?? '').toUpperCase()
  if (c === 'A1' || c === 'A2') levels.add('BASIC')
  if (c === 'B1') levels.add('CET4')
  if (c === 'B2') levels.add('CET6')
  return LEVELS.filter((lv) => levels.has(lv))
}

function main() {
  const t0 = Date.now()

  // ---------- 1. 读分级词表 ----------
  const levelSets = {
    BASIC: new Set([...loadWordList('junior.json', 'BASIC'), ...loadWordList('senior.json', 'BASIC')]),
    CET4: loadWordList('cet4.json', 'CET4'),
    CET6: loadWordList('cet6.json', 'CET6'),
    IELTS: loadWordList('ielts.json', 'IELTS'),
    TOEFL: loadWordList('toefl.json', 'TOEFL'),
  }

  // ---------- 2. 雅思详细数据（音标、释义、例句、搭配、辨析、词族、近反义） ----------
  const ieltsRows = readJsonSafe(src('ielts.json'), [])
  const ieltsByWord = new Map()
  for (const row of ieltsRows) {
    const w = norm(row.w)
    if (w) ieltsByWord.set(w, row)
  }

  // KyleBing 释义（初中/高中/托福）—— 仅用于补齐主表没有的词
  const kyleRows = new Map()
  for (const [file, label, license] of [
    ['junior.json', 'KyleBing 初中', 'BSD-3-Clause'],
    ['senior.json', 'KyleBing 高中', 'BSD-3-Clause'],
    ['toefl.json', 'KyleBing 托福', 'BSD-3-Clause'],
  ]) {
    for (const row of readJsonSafe(src(file), [])) {
      const w = norm(row?.word)
      if (!w || !isWordLike(w)) continue
      if (!kyleRows.has(w)) {
        kyleRows.set(w, { translations: row.translations ?? [], source: label, license })
      }
    }
  }

  // ---------- 3. 以现有 seed 为 base ----------
  // 拆分后词库在两份文件里，必须都读，否则 advanced 词会被当成新词重新分配 id，
  // 用户已积累的学习进度（按 wordId 关联）就会全部错位。
  const prev = readJsonSafe(out('seed.json'), { words: [], questions: [], sources: [] })
  const prevAdv = readJsonSafe(out('seed.advanced.json'), { words: [] })
  const baseWords = [...(prev.words ?? []), ...(prevAdv.words ?? [])]
  console.log(`[base] core=${prev.words?.length ?? 0} advanced=${prevAdv.words?.length ?? 0}`)

  const words = []
  const seen = new Set()
  let maxId = 0

  for (const raw of baseWords) {
    const key = norm(raw.word)
    if (!key || seen.has(key)) continue
    seen.add(key)
    if (raw.id > maxId) maxId = raw.id

    const ie = ieltsByWord.get(key)
    const levels = deriveLevels(key, levelSets, raw.cefr ?? ie?.cefr)
    if (levels.length === 0) levels.push(...(raw.tags?.includes('CET6') ? ['CET6'] : ['CET4']))

    words.push({
      ...raw,
      cefr: raw.cefr ?? ie?.cefr ?? null,
      tags: levels,
      primaryLevel: levels.sort((a, b) => LEVEL_ORDER[a] - LEVEL_ORDER[b])[0],
      ...(ie
        ? {
            uk: ie.uk || null,
            us: ie.us || null,
            topic: ie.topic || null,
            collocations: (ie.col ?? []).slice(0, 4),
            tip: ie.tip || null,
            syn: (ie.syn ?? []).slice(0, 5),
            ant: (ie.ant ?? []).slice(0, 5),
            family: (ie.fam ?? []).slice(0, 5),
            academic: raw.academic || ['science', 'economy', 'government', 'thinking'].includes(ie.topic),
          }
        : {}),
    })
  }

  // ---------- 4. 补入各词表独有词 ----------
  const newWords = []
  const pushNew = (key, levels) => {
    if (seen.has(key)) return
    seen.add(key)
    const ie = ieltsByWord.get(key)
    const ky = kyleRows.get(key)

    let entry
    if (ie) {
      const senses = ie.senses ?? []
      entry = {
        id: 0,
        word: key,
        phonetic: ie.uk || null,
        definition: senses.map((s) => s.zh).filter(Boolean).join('；') || '',
        category: topicLabel(ie.topic),
        cefr: ie.cefr || null,
        frequency: 0,
        score: 0,
        academic: ['science', 'economy', 'government', 'thinking'].includes(ie.topic),
        advanced: ie.cefr === 'C1' || ie.cefr === 'C2',
        source: 'Word Atlas',
        license: 'CC BY 4.0',
        sourceUrl: 'https://github.com/Elias-Lee-SC/word-atlas',
        tags: levels,
        meanings: senses.map((s) => ({ pos: s.pos || null, text: s.zh || '' })).filter((m) => m.text),
        examples: (ie.ex ?? []).map((e) => ({ en: e.en, zh: e.zh ?? null, source: 'Word Atlas 雅思例句' })),
        uk: ie.uk || null,
        us: ie.us || null,
        topic: ie.topic || null,
        collocations: (ie.col ?? []).slice(0, 6),
        tip: ie.tip || null,
        syn: (ie.syn ?? []).slice(0, 5),
        ant: (ie.ant ?? []).slice(0, 5),
        family: (ie.fam ?? []).slice(0, 5),
        primaryLevel: [...levels].sort((a, b) => LEVEL_ORDER[a] - LEVEL_ORDER[b])[0],
      }
      if (!entry.definition) entry.definition = ky?.translations?.[0]?.translation ?? ''
    } else if (ky) {
      entry = {
        id: 0,
        word: key,
        phonetic: null,
        definition: ky.translations.map((t) => t.translation).filter(Boolean).join('；'),
        category: null,
        cefr: null,
        frequency: 0,
        score: 0,
        academic: false,
        advanced: false,
        source: ky.source,
        license: ky.license,
        sourceUrl: null,
        tags: levels,
        meanings: ky.translations.map((t) => ({ pos: t.type || null, text: t.translation })),
        examples: [],
        primaryLevel: [...levels].sort((a, b) => LEVEL_ORDER[a] - LEVEL_ORDER[b])[0],
      }
    } else {
      return
    }
    if (!entry.definition) return
    newWords.push(entry)
  }

  for (const lv of ['BASIC', 'CET4', 'CET6', 'IELTS', 'TOEFL']) {
    for (const key of levelSets[lv]) {
      const ie = ieltsByWord.get(key)
      const levels = deriveLevels(key, levelSets, ie?.cefr)
      pushNew(key, levels.length ? levels : [lv])
    }
  }

  newWords.sort((a, b) => a.word.localeCompare(b.word))
  for (const w of newWords) w.id = ++maxId
  words.push(...newWords)

  // 按词频降序（0 频的新词靠后），id 升序兜底
  words.sort((a, b) => b.frequency - a.frequency || a.id - b.id)

  // ---------- 5. 分级统计 ----------
  const counts = Object.fromEntries(LEVELS.map((lv) => [lv, words.filter((w) => w.tags.includes(lv)).length]))
  console.log(`[words] total=${words.length} (+${newWords.length} 新增)`)
  console.log('[levels]', counts)

  // ---------- 6. 短语库 ----------
  const curatedPhrases = readJsonSafe(curated('phrases.json'), { items: [] }).items ?? []
  const curatedKeys = new Set(curatedPhrases.map((p) => norm(p.en)))

  const PREP = new Set(
    'in on at for with by of to under without within among across through against about above below between during before after since until despite except beyond over from into onto upon toward towards per via'.split(' '),
  )
  const TIME_WORDS = new Set(
    'monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december today tomorrow yesterday morning afternoon evening night week month year day hour minute second once twice'.split(
      ' ',
    ),
  )
  const NOISE_ZH = /^(在|每|上|下|本|次|周|月|年).{0,6}$/

  const posIndex = new Map()
  for (const row of ieltsRows) {
    const w = norm(row.w)
    const first = row.senses?.[0]?.pos ?? ''
    if (w) posIndex.set(w, first)
  }

  const autoPhrases = []
  const autoSeen = new Set()
  for (const row of ieltsRows) {
    for (const col of row.col ?? []) {
      const [enRaw, zhRaw] = String(col).split('｜')
      const en = (enRaw ?? '').trim()
      const zh = (zhRaw ?? '').trim()
      if (!en || !zh) continue
      const key = norm(en)
      if (!key || autoSeen.has(key) || curatedKeys.has(key)) continue

      const toks = key.split(/\s+/)
      if (toks.length < 2 || toks.length > 5) continue
      if (!/^[a-z][a-z'’ -]*$/.test(key)) continue
      // 纯时间 / 数字表达没有学习价值
      if (TIME_WORDS.has(toks[0]) || TIME_WORDS.has(toks[toks.length - 1])) continue
      if (/\d/.test(en)) continue
      if (NOISE_ZH.test(zh) && toks.length <= 2) continue

      const head = toks[0]
      const headPos = posIndex.get(head) ?? ''
      let type = 'COLLOCATION'
      if (PREP.has(head)) type = 'PREP_PHRASE'
      else if (/^v/i.test(headPos)) type = toks.length === 2 && PREP.has(toks[1]) ? 'PHRASAL_VERB' : 'VERB_PHRASE'

      autoSeen.add(key)
      autoPhrases.push({ en, zh, type, level: 'IELTS', from: row.w })
    }
  }

  const phrases = [
    ...curatedPhrases.map((p, i) => ({ id: i + 1, curated: true, ...p })),
    ...autoPhrases.map((p, i) => ({ id: curatedPhrases.length + i + 1, curated: false, ...p })),
  ]
  const phraseTypeCount = {}
  for (const p of phrases) phraseTypeCount[p.type] = (phraseTypeCount[p.type] ?? 0) + 1
  console.log(`[phrases] total=${phrases.length} curated=${curatedPhrases.length}`, phraseTypeCount)

  // ---------- 7. 好句库 ----------
  const BAD_SENTENCE = /(_{2,}|下列|it can be inferred|according to the passage|which of the following)/i
  const sentences = []
  const sentSeen = new Set()
  for (const row of ieltsRows) {
    for (const e of row.ex ?? []) {
      const en = String(e.en ?? '').trim()
      const zh = String(e.zh ?? '').trim()
      if (!en || !zh) continue
      if (BAD_SENTENCE.test(en)) continue
      const n = en.split(/\s+/).length
      if (n < 12 || n > 32) continue
      const key = norm(en)
      if (sentSeen.has(key)) continue
      sentSeen.add(key)
      sentences.push({
        id: sentences.length + 1,
        en,
        zh,
        word: row.w,
        topic: row.topic ?? null,
        cefr: row.cefr ?? null,
        words: n,
      })
    }
  }
  console.log(`[sentences] total=${sentences.length}`)

  // 自建题库：data/curated/questions.json 是唯一来源，重跑构建不会丢题
  const curatedQuestions = (readJsonSafe(curated('questions.json'), { items: [] }).items ?? []).map((q, i) => ({
    id: i + 1,
    type: q.type ?? 'SINGLE',
    stem: q.stem,
    options: q.options ?? [],
    answer: q.answer,
    explanation: q.explanation ?? null,
  }))
  console.log(`[questions] total=${curatedQuestions.length}`)

  // ---------- 8. 写出 ----------
  const sources = [
    {
      name: 'CETVocabulary',
      url: 'https://github.com/exam-data/CETVocabulary',
      license: 'CC BY-NC-SA 4.0',
      count: levelSets.CET4.size + levelSets.CET6.size,
      note: '四六级词表与真题例句',
    },
    {
      name: 'KyleBing/english-vocabulary',
      url: 'https://github.com/KyleBing/english-vocabulary',
      license: 'BSD-3-Clause',
      count: levelSets.BASIC.size + levelSets.TOEFL.size,
      note: '初中 / 高中 / 四级 / 六级 / 托福词表',
    },
    {
      name: 'Word Atlas 词光',
      url: 'https://github.com/Elias-Lee-SC/word-atlas',
      license: 'CC BY 4.0',
      count: ieltsRows.length,
      note: '雅思 7298 词，含英美音标、双语例句、搭配、词族、易混辨析',
    },
  ]

  // ---------- 8.5 拆成 core / advanced ----------
  // core：基础 + 四级 + 六级（primaryLevel 落在这三档），首屏只需要这一份
  // advanced：只在雅思/托福词表里出现过的词，切到雅思/托福档再追加
  // 判据用 primaryLevel 而不是 tags：四级词即使也出现在托福词表里，仍属于 core。
  const CORE_LEVELS = new Set(['BASIC', 'CET4', 'CET6'])
  const isCore = (w) => CORE_LEVELS.has(w.primaryLevel ?? 'BASIC')
  const coreWords = words.filter(isCore)
  const advancedWords = words.filter((w) => !isCore(w))
  console.log(`[split] core=${coreWords.length} advanced=${advancedWords.length}`)

  const seed = {
    version: '2.2.0',
    generatedAt: new Date().toISOString(),
    levels: LEVELS,
    levelCounts: counts,
    totalWords: words.length,
    advanced: { file: 'seed.advanced.json', count: advancedWords.length, levels: ['IELTS', 'TOEFL'] },
    words: coreWords,
    questions: curatedQuestions,
    sources,
  }

  const advSeed = {
    version: seed.version,
    generatedAt: seed.generatedAt,
    count: advancedWords.length,
    words: advancedWords,
  }

  fs.mkdirSync(path.dirname(out('seed.json')), { recursive: true })
  fs.writeFileSync(out('seed.json'), JSON.stringify(seed), 'utf8')
  fs.writeFileSync(out('seed.advanced.json'), JSON.stringify(advSeed), 'utf8')
  fs.writeFileSync(out('phrases.json'), JSON.stringify({ version: '1.0.0', count: phrases.length, items: phrases }), 'utf8')
  fs.writeFileSync(out('sentences.json'), JSON.stringify({ version: '1.0.0', count: sentences.length, items: sentences }), 'utf8')

  const writing = readJsonSafe(curated('writing.json'), { items: [] })
  fs.writeFileSync(
    out('writing.json'),
    JSON.stringify({ version: '1.0.0', count: writing.items?.length ?? 0, items: writing.items ?? [] }),
    'utf8',
  )

  // 模拟卷与语法专题是纯手写内容，原样搬运，不做加工
  for (const f of ['papers.json', 'grammar.json']) {
    const doc = readJsonSafe(curated(f), null)
    if (!doc) {
      console.warn(`[warn] data/curated/${f} 不存在，跳过`)
      continue
    }
    fs.writeFileSync(out(f), JSON.stringify(doc), 'utf8')
  }

  const mb = (f) => (fs.statSync(out(f)).size / 1024 / 1024).toFixed(2) + ' MB'
  console.log('[out] seed.json     ', mb('seed.json'), `(core ${coreWords.length})`)
  console.log('[out] seed.advanced ', mb('seed.advanced.json'), `(advanced ${advancedWords.length})`)
  console.log('[out] phrases.json  ', mb('phrases.json'))
  console.log('[out] sentences.json', mb('sentences.json'))
  console.log('[out] writing.json  ', mb('writing.json'))
  console.log('[out] papers.json   ', mb('papers.json'))
  console.log('[out] grammar.json  ', mb('grammar.json'))
  console.log(`[done] ${((Date.now() - t0) / 1000).toFixed(1)}s`)
}

function topicLabel(topic) {
  const map = {
    daily: '日常',
    society: '社会',
    thinking: '思维认知',
    nature: '自然',
    work: '工作职场',
    health: '健康',
    education: '教育',
    emotion: '情绪',
    science: '科学',
    travel: '旅行',
    economy: '经济',
    arts: '艺术',
    technology: '科技',
    government: '政府治理',
    city: '城市',
    environment: '环境',
    history: '历史',
    sport: '体育',
    media: '媒体',
  }
  return map[topic] ?? (topic ? `雅思·${topic}` : null)
}

main()
