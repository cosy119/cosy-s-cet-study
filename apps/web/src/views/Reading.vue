<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { buildWordMap, loadDict, stemCandidates } from '../data/dict'
import { canSpeak, speak } from '../data/speech'
import { cleanWords, countEnglishWords, isStopWord, splitSentences } from '../data/text'
import { useStudyStore } from '../stores/study'
import type { Word } from '../data/types'

type WordClass = 'known' | 'new' | 'outside' | 'plain'

type Piece = {
  text: string
  word: string | null
  cls: WordClass
  entry: Word | null
}

const SAMPLE = `Reading is not a passive act of moving your eyes across a page. When you meet an unfamiliar word, the useful question is not "what does it mean" but "what is it doing in this sentence". A word that carries the main claim deserves a minute of your attention; a word that only decorates a noun can wait.

Most students lose marks not because their vocabulary is too small, but because they read too slowly to finish the passage. The fix is rarely more words. It is a smaller number of decisions: which sentence holds the argument, which sentence only repeats it, and which sentence quietly reverses it.

Try this. Read the first and last sentence of every paragraph before you read anything else. You will usually recover the skeleton of the passage in under a minute, and the details will then have somewhere to attach themselves.`

const study = useStudyStore()

const dictSize = computed(() => (study.meta?.words ?? 0).toLocaleString())
const raw = ref('')
const analysed = ref(false)
const loading = ref(true)
const dict = ref<Map<string, Word>>(new Map())
const dictWords = ref<Word[]>([])
const added = ref<Set<number>>(new Set())
const active = ref<Word | null>(null)
const adding = ref(false)

/** 词频低于这个值的 CET 词才值得当生词标出来，否则 the / a / not 全被高亮 */
const RARE_FREQUENCY = 200

function classify(lower: string, entry: Word | null): WordClass {
  if (!entry) return lower.length >= 4 ? 'outside' : 'plain'
  const cet = entry.tags.includes('CET4') || entry.tags.includes('CET6')
  if (!cet) return 'known'
  if (lower.length < 4 || isStopWord(lower)) return 'known'
  return (entry.frequency ?? 0) < RARE_FREQUENCY ? 'new' : 'known'
}

const pieces = computed<Piece[]>(() => {
  if (!analysed.value) return []
  const map = dict.value
  const out: Piece[] = []
  const pattern = /[A-Za-z][A-Za-z'’-]*|[^A-Za-z]+/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(raw.value)) !== null) {
    const chunk = match[0]
    if (!/^[A-Za-z]/.test(chunk)) {
      out.push({ text: chunk, word: null, cls: 'plain', entry: null })
      continue
    }
    const lower = chunk.toLowerCase()
    let entry: Word | null = null
    for (const candidate of stemCandidates(lower)) {
      const hit = map.get(candidate)
      if (hit) {
        entry = hit
        break
      }
    }
    out.push({ text: chunk, word: lower, cls: classify(lower, entry), entry })
  }
  return out
})

const stats = computed(() => {
  if (!analysed.value) {
    return { words: 0, unique: 0, sentences: 0, avgLen: 0, cet4: 0, cet6: 0, outside: 0, difficulty: '—' }
  }
  const all = cleanWords(raw.value)
  const unique = new Set(all)
  const sentences = splitSentences(raw.value)
  const cet4 = new Set<string>()
  const cet6 = new Set<string>()
  const outside = new Set<string>()

  for (const w of unique) {
    let entry: Word | null = null
    for (const c of stemCandidates(w)) {
      const hit = dict.value.get(c)
      if (hit) {
        entry = hit
        break
      }
    }
    if (!entry) {
      if (w.length >= 4) outside.add(w)
      continue
    }
    if (entry.tags.includes('CET4')) cet4.add(w)
    else if (entry.tags.includes('CET6')) cet6.add(w)
  }

  const words = countEnglishWords(raw.value)
  const ratio = unique.size ? (cet6.size + outside.size) / unique.size : 0
  const difficulty = ratio > 0.24 ? '偏难' : ratio > 0.14 ? '适中' : '偏易'

  return {
    words,
    unique: unique.size,
    sentences: sentences.length,
    avgLen: sentences.length ? Math.round(words / sentences.length) : 0,
    cet4: cet4.size,
    cet6: cet6.size,
    outside: outside.size,
    difficulty,
  }
})

const hardWords = computed(() => {
  const seen = new Set<string>()
  const list: Word[] = []
  for (const p of pieces.value) {
    if (!p.entry) continue
    if (p.cls !== 'new') continue
    const key = p.entry.word.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    list.push(p.entry)
  }
  return list.slice(0, 60)
})

const outsideWords = computed(() => {
  const seen = new Set<string>()
  for (const p of pieces.value) {
    if (p.cls === 'outside' && p.word) seen.add(p.word)
  }
  return [...seen].slice(0, 40)
})

const displayPieces = computed(() => pieces.value)

function pieceClass(p: Piece) {
  if (!p.word) return 'plain'
  return p.cls
}

function analyse() {
  if (countEnglishWords(raw.value) < 20) {
    ElMessage.warning('至少粘贴 20 个英文词再分析')
    return
  }
  analysed.value = true
  active.value = null
  ElMessage.success('已按词库标注完成')
}

function pick(p: Piece) {
  if (!p.entry) return
  active.value = p.entry
}

function speakActive() {
  if (active.value && canSpeak()) void speak(active.value.word, { rate: 0.9 })
}

async function addToReview(word: Word) {
  adding.value = true
  try {
    await study.recordWord(word.word, 'UNKNOWN')
    added.value = new Set([...added.value, word.id])
    ElMessage.success(`「${word.word}」已加入复习队列`)
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    adding.value = false
  }
}

async function addAllHard() {
  const targets = hardWords.value.filter((w) => !added.value.has(w.id)).slice(0, 20)
  if (!targets.length) {
    ElMessage.info('这批生词都已经加入过了')
    return
  }
  adding.value = true
  try {
    for (const w of targets) {
      await study.recordWord(w.word, 'UNKNOWN')
      added.value = new Set([...added.value, w.id])
    }
    ElMessage.success(`已加入 ${targets.length} 个生词`)
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    adding.value = false
  }
}

function loadSample() {
  raw.value = SAMPLE
  analysed.value = false
}

function clearAll() {
  raw.value = ''
  analysed.value = false
  active.value = null
}

onMounted(async () => {
  loading.value = true
  try {
    dictWords.value = await loadDict()
    dict.value = buildWordMap(dictWords.value)
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="page">
    <section class="read-toolbar">
      <div class="toolbar-left">
        <span class="muted">粘贴任意英文文本，按全库 {{ dictSize }} 词词库标注生词</span>
      </div>
      <div class="toolbar-right">
        <el-button size="small" @click="loadSample">载入示例文本</el-button>
        <el-button size="small" :disabled="!raw" @click="clearAll">清空</el-button>
        <el-button size="small" type="primary" :loading="loading" @click="analyse">开始标注</el-button>
      </div>
    </section>

    <section v-if="!analysed" class="input-panel">
      <el-input
        v-model="raw"
        type="textarea"
        :rows="14"
        resize="none"
        placeholder="把阅读材料粘贴到这里：真题长文、外刊段落、自己的笔记都可以。不内置任何版权原文。"
        spellcheck="false"
      />
      <div class="input-foot">
        <span>{{ countEnglishWords(raw) }} 词</span>
        <span v-if="raw" class="muted">点「开始标注」后按词库分成 CET4 / CET6 / 超纲三档</span>
        <span v-else class="muted">没有素材？点右上角「载入示例文本」看看效果</span>
      </div>
    </section>

    <template v-else>
      <section class="metric-grid">
        <div class="metric-card" style="--metric-glow: rgba(79, 70, 229, 0.1)">
          <div class="metric-label">总词数</div>
          <div class="metric-value">{{ stats.words }}</div>
          <div class="metric-note">{{ stats.unique }} 个不同词 · {{ stats.sentences }} 句</div>
        </div>
        <div class="metric-card" style="--metric-glow: rgba(6, 182, 212, 0.12); --metric-color: var(--cyan)">
          <div class="metric-label">平均句长</div>
          <div class="metric-value">{{ stats.avgLen }}</div>
          <div class="metric-note">词 / 句</div>
        </div>
        <div class="metric-card" style="--metric-glow: rgba(16, 185, 129, 0.12); --metric-color: var(--green)">
          <div class="metric-label">CET4 词</div>
          <div class="metric-value">{{ stats.cet4 }}</div>
          <div class="metric-note">CET6 {{ stats.cet6 }} 个</div>
        </div>
        <div class="metric-card" style="--metric-glow: rgba(245, 158, 11, 0.14); --metric-color: var(--amber)">
          <div class="metric-label">未收录 / 难度</div>
          <div class="metric-value">{{ stats.outside }}</div>
          <div class="metric-note">难度评估 {{ stats.difficulty }}</div>
        </div>
      </section>

      <section class="read-layout">
        <article class="reader-panel">
          <div class="reader-head">
            <h3 class="panel-title">标注正文</h3>
            <div class="legend">
              <span><i class="lg new"></i>生词</span>
              <span><i class="lg outside"></i>词库未收录</span>
              <span><i class="lg known"></i>基础词</span>
            </div>
          </div>
          <p class="reader-text">
            <template v-for="(p, i) in displayPieces" :key="i">
              <span
                v-if="p.word && p.entry"
                class="tok"
                :class="pieceClass(p)"
                @click="pick(p)"
              >{{ p.text }}</span>
              <span v-else-if="p.word" class="tok" :class="pieceClass(p)">{{ p.text }}</span>
              <span v-else>{{ p.text }}</span>
            </template>
          </p>
          <div class="reader-foot">
            <el-button size="small" text @click="analysed = false">回到编辑</el-button>
            <span class="muted">点击彩色词查看释义，点一次即可加入复习队列</span>
          </div>
        </article>

        <aside class="side-panel">
          <div v-if="active" class="word-card">
            <div class="word-card-head">
              <strong>{{ active.word }}</strong>
              <button v-if="canSpeak()" class="mini-audio" @click="speakActive">▶</button>
            </div>
            <div class="word-phonetic">{{ active.phonetic || '暂无音标' }}</div>
            <p class="word-def">{{ active.definition }}</p>
            <p v-if="active.examples.length" class="word-example">
              {{ active.examples[0].en }}
              <span v-if="active.examples[0].zh">—— {{ active.examples[0].zh }}</span>
            </p>
            <div class="tag-row">
              <el-tag v-for="tag in active.tags" :key="tag" size="small">{{ tag }}</el-tag>
              <el-tag v-if="active.cefr" size="small" type="info">{{ active.cefr }}</el-tag>
            </div>
            <el-button
              class="word-add"
              size="small"
              type="primary"
              :loading="adding"
              :disabled="added.has(active.id)"
              @click="addToReview(active)"
            >
              {{ added.has(active.id) ? '已加入复习' : '加入复习队列' }}
            </el-button>
          </div>
          <div v-else class="word-card empty">
            <p>点正文里的彩色词，这里会显示释义和发音。</p>
          </div>

          <div class="word-list">
            <div class="list-head">
              <h4>本文生词 {{ hardWords.length }}</h4>
              <el-button size="small" text :loading="adding" @click="addAllHard">批量加入</el-button>
            </div>
            <div class="list-body">
              <button v-for="w in hardWords" :key="w.id" class="list-item" @click="active = w">
                <span class="list-word">{{ w.word }}</span>
                <span class="list-def">{{ w.definition }}</span>
                <span v-if="added.has(w.id)" class="list-added">已加</span>
              </button>
              <p v-if="!hardWords.length" class="list-empty">本文没有生僻的 CET 词，难度偏低。</p>
            </div>
          </div>

          <div v-if="outsideWords.length" class="word-list">
            <div class="list-head">
              <h4>词库未收录 {{ outsideWords.length }}</h4>
            </div>
            <div class="list-body">
              <span v-for="w in outsideWords" :key="w" class="outside-chip">{{ w }}</span>
            </div>
          </div>
        </aside>
      </section>
    </template>
  </div>
</template>

<style scoped>
.read-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.toolbar-right {
  display: flex;
  gap: 8px;
}

.input-panel {
  padding: 18px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.input-panel :deep(.el-textarea__inner) {
  padding: 16px;
  font-size: 14px;
  line-height: 1.9;
  border-radius: 14px;
  box-shadow: 0 0 0 1px var(--line) inset;
}

.input-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
  color: var(--text-2);
  font-size: 11px;
}

.read-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 16px;
  align-items: start;
}

.reader-panel {
  padding: 22px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.reader-head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--line);
}

.legend {
  display: flex;
  gap: 12px;
  color: var(--muted);
  font-size: 10px;
}

.legend span {
  display: inline-flex;
  gap: 5px;
  align-items: center;
}

.lg {
  width: 9px;
  height: 9px;
  border-radius: 3px;
}

.lg.new {
  background: #c7d2fe;
}

.lg.outside {
  background: #fde68a;
}

.lg.known {
  background: #bbf7d0;
}

.reader-text {
  margin: 16px 0 0;
  color: var(--text);
  font-size: 15px;
  line-height: 2.05;
  white-space: pre-wrap;
  word-break: break-word;
}

.tok {
  padding: 1px 2px;
  border-radius: 4px;
  cursor: default;
}

.tok.known {
  color: #047857;
  background: #ecfdf5;
}

.tok.new {
  color: #3730a3;
  background: #e0e7ff;
  cursor: pointer;
}

.tok.new:hover {
  background: #c7d2fe;
}

.tok.outside {
  color: #92400e;
  background: #fef3c7;
}

.reader-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding-top: 14px;
  margin-top: 16px;
  border-top: 1px solid var(--line);
}

.side-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.word-card {
  padding: 16px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.word-card.empty p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.7;
}

.word-card-head {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
}

.word-card-head strong {
  font-size: 22px;
  letter-spacing: -0.03em;
}

.mini-audio {
  width: 26px;
  height: 26px;
  color: var(--brand);
  font-size: 9px;
  background: var(--brand-soft);
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}

.word-phonetic {
  margin-top: 3px;
  color: var(--muted);
  font-size: 11px;
}

.word-def {
  margin: 9px 0 0;
  color: var(--text);
  font-size: 13px;
  line-height: 1.7;
}

.word-example {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 11px;
  font-style: italic;
  line-height: 1.7;
}

.word-card .tag-row {
  margin-top: 10px;
}

.word-add {
  width: 100%;
  margin-top: 12px;
}

.word-list {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--line);
}

.list-head h4 {
  margin: 0;
  font-size: 12px;
  font-weight: 800;
}

.list-body {
  display: flex;
  flex-direction: column;
  max-height: 320px;
  padding: 6px;
  overflow-y: auto;
}

.list-item {
  display: flex;
  gap: 8px;
  align-items: baseline;
  padding: 7px 8px;
  text-align: left;
  background: transparent;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}

.list-item:hover {
  background: var(--surface-soft);
}

.list-word {
  flex: 0 0 auto;
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
}

.list-def {
  flex: 1;
  overflow: hidden;
  color: var(--muted);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.list-added {
  flex: 0 0 auto;
  color: var(--green);
  font-size: 9px;
  font-weight: 700;
}

.list-empty {
  padding: 12px 8px;
  margin: 0;
  color: var(--muted);
  font-size: 11px;
}

.outside-chip {
  display: inline-block;
  padding: 3px 8px;
  margin: 3px;
  color: #92400e;
  font-size: 10px;
  background: #fef3c7;
  border-radius: 999px;
}

@media (max-width: 1000px) {
  .read-layout {
    grid-template-columns: 1fr;
  }
}
</style>
