<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { loadDict, wordsWithExamples } from '../data/dict'
import { canSpeak, speak } from '../data/speech'
import { keywordCoverage, scoreSentence, shuffle, type DiffToken } from '../data/text'
import { useStudyStore } from '../stores/study'
import type { Word } from '../data/types'

type Direction = 'e2c' | 'c2e'

type Pair = { word: Word; en: string; zh: string }

type TransRecord = {
  direction: Direction
  en: string
  zh: string
  answer: string
  percent: number
  at: string
}

const HISTORY_KEY = 'cet-study-translation-history'

const study = useStudyStore()

const direction = ref<Direction>('c2e')
const queue = ref<Pair[]>([])
const index = ref(0)
const loading = ref(true)
const answer = ref('')
const submitted = ref(false)
const percent = ref(0)
const tokens = ref<DiffToken[]>([])
const keywords = ref<{ percent: number; hit: string[]; miss: string[] } | null>(null)
const history = ref<TransRecord[]>([])
const areaEl = ref<{ textarea?: HTMLTextAreaElement } | null>(null)

const current = computed(() => queue.value[index.value])
const prompt = computed(() => {
  if (!current.value) return ''
  return direction.value === 'c2e' ? current.value.zh : current.value.en
})
const reference = computed(() => {
  if (!current.value) return ''
  return direction.value === 'c2e' ? current.value.en : current.value.zh
})
const speakable = computed(() => canSpeak())

const average = computed(() => {
  if (!history.value.length) return 0
  return Math.round(history.value.reduce((s, r) => s + r.percent, 0) / history.value.length)
})

function focusArea() {
  nextTick(() => areaEl.value?.textarea?.focus())
}

function resetCard() {
  answer.value = ''
  submitted.value = false
  percent.value = 0
  tokens.value = []
  keywords.value = null
  focusArea()
}

async function loadQueue() {
  loading.value = true
  try {
    const words = await loadDict()
    const pool = wordsWithExamples(words).filter((w) => w.examples[0].zh && w.examples[0].en.length >= 16)
    queue.value = shuffle(pool)
      .slice(0, 40)
      .map((w) => ({ word: w, en: w.examples[0].en, zh: w.examples[0].zh as string }))
    if (!queue.value.length) ElMessage.warning('词库里没有带中文译文的例句')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    loading.value = false
  }
  index.value = 0
  resetCard()
}

function changeDirection(value: Direction) {
  if (direction.value === value) return
  direction.value = value
  resetCard()
}

async function submit() {
  if (!current.value || submitted.value) return
  if (!answer.value.trim()) {
    ElMessage.warning('先写下你的译文')
    return
  }
  submitted.value = true

  if (direction.value === 'c2e') {
    const scored = scoreSentence(reference.value, answer.value)
    tokens.value = scored.tokens
    keywords.value = keywordCoverage(reference.value, answer.value)
    percent.value = Math.round((scored.percent + keywords.value.percent) / 2)
  } else {
    keywords.value = keywordCoverage(reference.value, answer.value)
    percent.value = keywords.value.percent
  }

  history.value = [
    {
      direction: direction.value,
      en: current.value.en,
      zh: current.value.zh,
      answer: answer.value.trim(),
      percent: percent.value,
      at: new Date().toISOString(),
    },
    ...history.value,
  ].slice(0, 30)
  persistHistory()

  try {
    await study.recordWord(current.value.word.word, percent.value >= 75 ? 'KNOW' : 'UNKNOWN')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  }
}

function selfRate(level: 'good' | 'ok' | 'bad') {
  const map = { good: 92, ok: 68, bad: 40 }
  percent.value = map[level]
  if (history.value.length) {
    history.value[0].percent = percent.value
    persistHistory()
  }
}

function persistHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.value))
  } catch {
    /* 忽略存储失败 */
  }
}

function next() {
  if (!queue.value.length) return
  if (index.value < queue.value.length - 1) {
    index.value += 1
    resetCard()
  } else {
    void loadQueue()
  }
}

function reveal() {
  if (!current.value || submitted.value) return
  submitted.value = true
  percent.value = 0
  keywords.value = keywordCoverage(reference.value, answer.value || '')
  if (direction.value === 'c2e') {
    tokens.value = scoreSentence(reference.value, reference.value).tokens
  }
  void study.recordWord(current.value.word.word, 'UNKNOWN').catch(() => undefined)
}

function speakEn() {
  if (!current.value || !speakable.value) return
  void speak(current.value.en, { rate: 0.9 })
}

function clearHistory() {
  history.value = []
  try {
    localStorage.removeItem(HISTORY_KEY)
  } catch {
    /* 忽略 */
  }
}

function onKeydown(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    if (submitted.value) next()
    else void submit()
  }
}

onMounted(async () => {
  try {
    const saved = localStorage.getItem(HISTORY_KEY)
    if (saved) history.value = JSON.parse(saved) as TransRecord[]
  } catch {
    /* 忽略 */
  }
  await loadQueue()
  window.addEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="page">
    <div class="trans-toolbar">
      <span class="muted">Ctrl / Cmd + Enter 提交或下一题；参考答案来自词库例句</span>
      <div class="mode-switch">
        <button :class="{ active: direction === 'c2e' }" @click="changeDirection('c2e')">中译英</button>
        <button :class="{ active: direction === 'e2c' }" @click="changeDirection('e2c')">英译中</button>
      </div>
    </div>

    <section v-if="current" class="trans-card">
      <div class="trans-head">
        <span class="mode-badge">{{ direction === 'c2e' ? '中译英' : '英译中' }}</span>
        <span class="trans-meta">
          {{ index + 1 }} / {{ queue.length }} · 关键词 {{ current.word.word }}
        </span>
      </div>

      <div class="prompt-block">
        <div class="prompt-label">原文</div>
        <div class="prompt-text">{{ prompt }}</div>
        <button v-if="direction === 'e2c' && speakable" class="mini-audio" @click="speakEn">▶ 朗读原文</button>
      </div>

      <el-input
        ref="areaEl"
        v-model="answer"
        type="textarea"
        :rows="3"
        resize="none"
        :disabled="submitted"
        :placeholder="direction === 'c2e' ? '写出你的英文译文' : '写出你的中文译文'"
        spellcheck="false"
      />

      <div class="trans-actions">
        <el-button v-if="!submitted" text @click="reveal">完全不会，看参考译文</el-button>
        <div class="action-right">
          <el-button v-if="!submitted" type="primary" @click="submit">提交对照</el-button>
          <el-button v-else type="primary" @click="next">
            {{ index < queue.length - 1 ? '下一句' : '换一组' }}
          </el-button>
        </div>
      </div>

      <div v-if="submitted" class="compare-panel">
        <div class="compare-head">
          <span>对照结果</span>
          <strong :class="percent >= 75 ? 'ok' : percent >= 45 ? 'mid' : 'bad'">{{ percent }}%</strong>
        </div>

        <div class="compare-block">
          <div class="compare-label">你的译文</div>
          <p class="compare-text">{{ answer || '（空）' }}</p>
        </div>

        <div class="compare-block reference">
          <div class="compare-label">参考译文</div>
          <p class="compare-text">{{ reference }}</p>
        </div>

        <div v-if="tokens.length" class="compare-block">
          <div class="compare-label">逐词对齐（参考答案 vs 你的译文）</div>
          <p class="diff-text">
            <span v-for="(t, i) in tokens" :key="i" class="diff-token" :class="t.state">{{ t.text }}</span>
          </p>
          <div class="diff-legend">
            <span><i class="dot hit"></i>对上</span>
            <span><i class="dot miss"></i>漏掉</span>
            <span><i class="dot extra"></i>多写</span>
          </div>
        </div>

        <div v-if="keywords" class="compare-block">
          <div class="compare-label">关键词覆盖 {{ keywords.percent }}%</div>
          <div class="keyword-row">
            <span v-for="k in keywords.hit" :key="`h-${k}`" class="kw hit">{{ k }}</span>
            <span v-for="k in keywords.miss" :key="`m-${k}`" class="kw miss">{{ k }}</span>
          </div>
          <p class="keyword-note">
            绿色是踩到的实词，橙色是漏掉的。这个指标只看表达要点，不判断语法和语序。
          </p>
        </div>

        <div class="self-rate">
          <span class="self-rate-label">自己再判一次：</span>
          <button @click="selfRate('good')">意思到位</button>
          <button @click="selfRate('ok')">大致对</button>
          <button @click="selfRate('bad')">差得多</button>
        </div>

        <div class="tag-row">
          <el-tag size="small" type="info">{{ current.word.word }}</el-tag>
          <el-tag size="small" type="info">{{ current.word.definition }}</el-tag>
        </div>
      </div>
    </section>

    <el-skeleton v-else-if="loading" :rows="6" animated />
    <el-empty v-else description="没有可用的翻译语料" />

    <section class="panel">
      <div class="panel-head">
        <div>
          <h3 class="panel-title">练习记录</h3>
          <p class="panel-sub">
            共 {{ history.length }} 条，平均 {{ average }}%。记录只在本机浏览器。
          </p>
        </div>
        <el-button v-if="history.length" size="small" text @click="clearHistory">清空记录</el-button>
      </div>
      <div v-if="history.length" class="history-list">
        <div v-for="(r, i) in history.slice(0, 10)" :key="i" class="history-row">
          <span class="history-score" :class="r.percent >= 75 ? 'ok' : r.percent >= 45 ? 'mid' : 'bad'">
            {{ r.percent }}%
          </span>
          <span class="history-dir">{{ r.direction === 'c2e' ? '中→英' : '英→中' }}</span>
          <div class="history-body">
            <p class="history-src">{{ r.direction === 'c2e' ? r.zh : r.en }}</p>
            <p class="history-ans">{{ r.answer }}</p>
          </div>
        </div>
      </div>
      <el-empty v-else :image-size="60" description="还没有练习记录" />
    </section>

    <section class="trans-tips">
      <article class="panel">
        <h3 class="panel-title">评分是粗评，别当真分</h3>
        <p class="panel-sub">
          中译英的分数由两部分平均：逐词对齐命中率 + 关键词覆盖率。它奖励「要点都写到了」，
          不惩罚语序和时态——因为机器判不了。英译中只看中文关键词覆盖，所以自评那一档更重要。
        </p>
      </article>
      <article class="panel">
        <h3 class="panel-title">怎么用最有效</h3>
        <p class="panel-sub">
          先中译英，再英译中。中译英逼你想表达，英译中逼你读懂原文。
          同一句两遍都做，然后看参考译文里有没有你没想到的表达方式。
        </p>
      </article>
    </section>
  </div>
</template>

<style scoped>
.trans-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.mode-switch {
  display: inline-flex;
  padding: 4px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: var(--shadow-sm);
}

.mode-switch button {
  padding: 8px 16px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  background: transparent;
  border: 0;
  border-radius: 9px;
  cursor: pointer;
}

.mode-switch button.active {
  color: #fff;
  background: var(--brand);
  box-shadow: 0 6px 14px rgba(79, 70, 229, 0.25);
}

.trans-card {
  width: 100%;
  max-width: 900px;
  padding: 26px;
  margin: 0 auto;
  background:
    radial-gradient(circle at 100% 0%, rgba(79, 70, 229, 0.07), transparent 26%),
    var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
}

.trans-head {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.mode-badge {
  padding: 5px 9px;
  color: var(--brand);
  font-size: 10px;
  font-weight: 800;
  background: var(--brand-soft);
  border-radius: 999px;
}

.trans-meta {
  color: var(--muted);
  font-size: 11px;
}

.prompt-block {
  padding: 22px;
  margin: 18px 0 16px;
  background: linear-gradient(135deg, #eef2ff, #ecfeff);
  border: 1px solid #c7d2fe;
  border-radius: 16px;
}

.prompt-label {
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.12em;
}

.prompt-text {
  margin-top: 8px;
  font-size: clamp(17px, 2.4vw, 22px);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.6;
}

.mini-audio {
  padding: 6px 12px;
  margin-top: 12px;
  color: var(--brand);
  font-size: 11px;
  font-weight: 700;
  background: var(--surface);
  border: 1px solid #c7d2fe;
  border-radius: 999px;
  cursor: pointer;
}

.trans-card :deep(.el-textarea__inner) {
  padding: 14px;
  font-size: 14px;
  line-height: 1.9;
  border-radius: 14px;
  box-shadow: 0 0 0 1px var(--line) inset;
}

.trans-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
}

.action-right {
  display: flex;
  gap: 8px;
}

.compare-panel {
  padding: 16px;
  margin-top: 18px;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 14px;
}

.compare-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.compare-head strong {
  font-size: 18px;
  letter-spacing: -0.03em;
}

.compare-head .ok { color: var(--green); }
.compare-head .mid { color: var(--amber); }
.compare-head .bad { color: var(--red); }

.compare-block {
  padding: 12px 14px;
  margin-bottom: 10px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 11px;
}

.compare-block.reference {
  background: var(--tint-ok);
  border-color: #d1fae5;
}

.compare-label {
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.1em;
}

.compare-text {
  margin: 6px 0 0;
  color: var(--text);
  font-size: 13px;
  line-height: 1.8;
}

.diff-text {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.9;
}

.diff-token {
  padding: 1px 4px;
  border-radius: 5px;
}

.diff-token.hit {
  color: #065f46;
  background: #d1fae5;
}

.diff-token.miss {
  color: #b45309;
  background: #fef3c7;
  text-decoration: line-through;
}

.diff-token.extra {
  color: #b91c1c;
  background: #fee2e2;
}

.diff-legend {
  display: flex;
  gap: 14px;
  margin-top: 10px;
  color: var(--muted);
  font-size: 10px;
}

.diff-legend span {
  display: inline-flex;
  gap: 5px;
  align-items: center;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.dot.hit { background: #6ee7b7; }
.dot.miss { background: #fcd34d; }
.dot.extra { background: #fca5a5; }

.keyword-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 8px;
}

.kw {
  padding: 2px 8px;
  font-size: 10px;
  border-radius: 999px;
}

.kw.hit {
  color: #065f46;
  background: #d1fae5;
}

.kw.miss {
  color: #b45309;
  background: #fef3c7;
}

.keyword-note {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.65;
}

.self-rate {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 12px 0;
}

.self-rate-label {
  color: var(--muted);
  font-size: 11px;
}

.self-rate button {
  padding: 6px 12px;
  color: var(--text-2);
  font-size: 11px;
  font-weight: 700;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 9px;
  cursor: pointer;
}

.self-rate button:hover {
  color: var(--brand);
  border-color: #c7d2fe;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.history-row {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 9px 12px;
  background: var(--surface-soft);
  border-radius: 10px;
}

.history-score {
  flex: 0 0 42px;
  font-size: 12px;
  font-weight: 800;
}

.history-score.ok { color: var(--green); }
.history-score.mid { color: var(--amber); }
.history-score.bad { color: var(--red); }

.history-dir {
  flex: 0 0 40px;
  color: var(--muted);
  font-size: 10px;
}

.history-body {
  flex: 1;
  min-width: 0;
}

.history-src {
  margin: 0;
  overflow: hidden;
  color: var(--text-2);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.history-ans {
  margin: 3px 0 0;
  overflow: hidden;
  color: var(--muted);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.trans-tips {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
}

@media (max-width: 760px) {
  .trans-card {
    padding: 18px;
  }

  .trans-tips {
    grid-template-columns: 1fr;
  }
}
</style>
