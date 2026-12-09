<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { loadDict, wordsWithExamples } from '../data/dict'
import { canSpeak, cancelSpeech, speak } from '../data/speech'
import { scoreSentence, shuffle, type DiffToken } from '../data/text'
import { useStudyStore } from '../stores/study'
import type { Word } from '../data/types'

type Item = {
  word: Word
  en: string
  zh: string | null
}

const study = useStudyStore()

const queue = ref<Item[]>([])
const index = ref(0)
const input = ref('')
const checked = ref(false)
const tokens = ref<DiffToken[]>([])
const percent = ref(0)
const rate = ref(0.8)
const showHint = ref(false)
const loading = ref(true)
const busy = ref(false)
const plays = ref(0)
const inputEl = ref<{ focus: () => void } | null>(null)

const history = ref<{ percent: number }[]>([])

const current = computed(() => queue.value[index.value])
const total = computed(() => queue.value.length)
const progress = computed(() => (total.value ? Math.round(((index.value + 1) / total.value) * 100) : 0))
const average = computed(() => {
  if (!history.value.length) return 0
  return Math.round(history.value.reduce((sum, h) => sum + h.percent, 0) / history.value.length)
})
const speakable = computed(() => canSpeak())

function buildQueue(words: Word[]) {
  const pool = wordsWithExamples(words)
  const picked = shuffle(pool).slice(0, 10)
  return picked.map<Item>((w) => {
    const ex = w.examples[0]
    return { word: w, en: ex.en, zh: ex.zh }
  })
}

async function play() {
  if (!current.value) return
  plays.value += 1
  await speak(current.value.en, { rate: rate.value })
}

function focusInput() {
  nextTick(() => inputEl.value?.focus())
}

function resetCard() {
  input.value = ''
  checked.value = false
  tokens.value = []
  percent.value = 0
  showHint.value = false
  plays.value = 0
  focusInput()
}

async function loadQueue() {
  loading.value = true
  try {
    const words = await loadDict()
    queue.value = buildQueue(words)
    if (!queue.value.length) ElMessage.warning('词库里暂时没有可用例句')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    loading.value = false
  }
  index.value = 0
  history.value = []
  resetCard()
  if (speakable.value) nextTick(() => play())
}

async function check() {
  if (!current.value || checked.value) return
  if (!input.value.trim()) {
    ElMessage.warning('先把听到的内容写下来')
    return
  }
  const result = scoreSentence(current.value.en, input.value)
  tokens.value = result.tokens
  percent.value = result.percent
  checked.value = true
  history.value.push({ percent: result.percent })

  busy.value = true
  try {
    await study.recordWord(current.value.word.word, result.percent >= 80 ? 'KNOW' : 'UNKNOWN')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    busy.value = false
  }
}

function next() {
  if (!checked.value) {
    void check()
    return
  }
  if (index.value < total.value - 1) {
    index.value += 1
    resetCard()
    if (speakable.value) nextTick(() => play())
  } else {
    void loadQueue()
  }
}

function reveal() {
  if (!current.value || checked.value) return
  checked.value = true
  tokens.value = scoreSentence(current.value.en, current.value.en).tokens
  percent.value = 0
  history.value.push({ percent: 0 })
  void study.recordWord(current.value.word.word, 'UNKNOWN').catch(() => undefined)
}

function changeRate(value: number) {
  rate.value = value
  if (speakable.value) void play()
}

function onKeydown(event: KeyboardEvent) {
  const tag = (event.target as HTMLElement | null)?.tagName
  const typing = tag === 'INPUT' || tag === 'TEXTAREA'
  if (event.key === 'Enter') {
    event.preventDefault()
    next()
    return
  }
  if (event.key.toLowerCase() === 'r' && !typing) {
    event.preventDefault()
    void play()
  }
}

onMounted(async () => {
  await loadQueue()
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  cancelSpeech()
})
</script>

<template>
  <div class="page">
    <div class="listen-toolbar">
      <span class="muted">R 重播 · Enter 检查 / 下一题 · 每句最多听三遍再动笔</span>
      <div class="rate-switch">
        <button v-for="r in [0.6, 0.8, 1]" :key="r" :class="{ active: rate === r }" @click="changeRate(r)">
          {{ r }}x
        </button>
      </div>
    </div>

    <el-alert
      v-if="!speakable"
      type="warning"
      show-icon
      :closable="false"
      title="当前浏览器不支持语音朗读"
      description="精听依赖浏览器内置的 SpeechSynthesis。Chrome / Edge 可用；若被系统禁用，可以改用「打字听写」模块。"
    />

    <section class="listen-top">
      <div class="listen-progress">
        <div class="progress-meta">
          <span>本组进度</span>
          <strong>{{ total ? index + 1 : 0 }} / {{ total }}</strong>
        </div>
        <el-progress :percentage="progress" :show-text="false" color="#4f46e5" :stroke-width="9" />
      </div>
      <div class="listen-score">
        <span>已听 {{ plays }} 遍</span>
        <span>本组均分</span>
        <strong>{{ average }}%</strong>
      </div>
    </section>

    <section v-if="current" class="listen-card">
      <div class="listen-head">
        <span class="mode-badge">句子听写</span>
        <span class="listen-meta">{{ current.word.word }} · {{ current.word.tags.join(' / ') }}</span>
      </div>

      <div class="player">
        <button class="play-button" type="button" :disabled="!speakable" @click="play">
          <span class="play-icon">▶</span>
          播放这一句
        </button>
        <div class="player-side">
          <button class="ghost-button" type="button" @click="showHint = !showHint">
            {{ showHint ? '收起提示' : '看首字母提示' }}
          </button>
          <span class="rate-hint">当前语速 {{ rate }}x</span>
        </div>
      </div>

      <p v-if="showHint" class="hint-line">
        {{ current.en.split(' ').map((w) => w[0] + '·'.repeat(Math.max(0, w.length - 1))).join(' ') }}
      </p>

      <el-input
        ref="inputEl"
        v-model="input"
        type="textarea"
        :rows="3"
        :disabled="checked"
        resize="none"
        placeholder="把你听到的整句写下来，标点可以忽略"
        spellcheck="false"
      />

      <div class="listen-actions">
        <div class="action-left">
          <el-button v-if="!checked" text @click="reveal">完全听不出，看原文</el-button>
        </div>
        <div class="action-right">
          <el-button v-if="!checked" type="primary" :loading="busy" @click="check">检查</el-button>
          <el-button v-else type="primary" @click="next">
            {{ index < total - 1 ? '下一句' : '换一组' }}
          </el-button>
        </div>
      </div>

      <div v-if="checked" class="diff-panel">
        <div class="diff-head">
          <span>逐词比对</span>
          <strong :class="percent >= 80 ? 'ok' : percent >= 50 ? 'mid' : 'bad'">命中 {{ percent }}%</strong>
        </div>
        <p class="diff-text">
          <span v-for="(t, i) in tokens" :key="i" class="diff-token" :class="t.state">{{ t.text }}</span>
        </p>
        <div class="diff-legend">
          <span><i class="dot hit"></i>答对</span>
          <span><i class="dot miss"></i>漏掉</span>
          <span><i class="dot extra"></i>多打</span>
        </div>
        <div class="reference">
          <div class="reference-label">参考原文</div>
          <p>{{ current.en }}</p>
          <p v-if="current.zh" class="reference-zh">{{ current.zh }}</p>
          <div class="tag-row">
            <el-tag size="small" type="info">{{ current.word.word }}</el-tag>
            <el-tag size="small" type="info">{{ current.word.definition }}</el-tag>
          </div>
        </div>
      </div>
    </section>

    <el-empty v-else-if="!loading" description="词库里没有带例句的词条，无法生成听写句" />
    <el-skeleton v-else :rows="6" animated />

    <section class="listen-tips">
      <article class="panel">
        <h3 class="panel-title">精听怎么练才有效</h3>
        <p class="panel-sub">
          第一遍先整句听完再动笔，别边听边写；第二遍补细节；第三遍才允许看提示。
          命中率 80% 以上记为「认识」，低于 80% 自动进错词本，按 FSRS 重新排队。
        </p>
      </article>
      <article class="panel">
        <h3 class="panel-title">语料说明</h3>
        <p class="panel-sub">
          听写句全部来自开源词库自带的例句字段，不包含任何真题听力音频或原文。
          想要真题语料，可在「阅读精读」里粘贴自己的文本。
        </p>
      </article>
    </section>
  </div>
</template>

<style scoped>
.listen-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.rate-switch {
  display: inline-flex;
  padding: 4px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: var(--shadow-sm);
}

.rate-switch button {
  padding: 7px 13px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  background: transparent;
  border: 0;
  border-radius: 9px;
  cursor: pointer;
}

.rate-switch button.active {
  color: #fff;
  background: var(--brand);
  box-shadow: 0 6px 14px rgba(79, 70, 229, 0.25);
}

.listen-top {
  display: flex;
  gap: 18px;
  align-items: center;
  justify-content: space-between;
  padding: 16px 18px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.listen-progress {
  flex: 1;
  max-width: 620px;
}

.progress-meta {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
  color: var(--muted);
  font-size: 11px;
}

.progress-meta strong {
  color: var(--text);
}

.listen-score {
  display: flex;
  gap: 12px;
  align-items: center;
  color: var(--muted);
  font-size: 11px;
  white-space: nowrap;
}

.listen-score strong {
  color: var(--brand);
  font-size: 18px;
}

.listen-card {
  width: 100%;
  max-width: 900px;
  padding: 26px;
  margin: 0 auto;
  background:
    radial-gradient(circle at 100% 0%, rgba(6, 182, 212, 0.08), transparent 28%),
    var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
}

.listen-head {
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

.listen-meta {
  color: var(--muted);
  font-size: 11px;
}

.player {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 22px;
  margin: 18px 0 16px;
  background: linear-gradient(135deg, #eef2ff, #ecfeff);
  border: 1px solid #c7d2fe;
  border-radius: 16px;
}

.play-button {
  display: inline-flex;
  gap: 9px;
  align-items: center;
  padding: 13px 22px;
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  background: var(--brand);
  border: 0;
  border-radius: 999px;
  box-shadow: 0 12px 24px rgba(79, 70, 229, 0.26);
  cursor: pointer;
}

.play-button:disabled {
  background: #94a3b8;
  box-shadow: none;
  cursor: not-allowed;
}

.play-icon {
  font-size: 11px;
}

.player-side {
  display: flex;
  gap: 12px;
  align-items: center;
}

.ghost-button {
  padding: 8px 13px;
  color: var(--brand);
  font-size: 11px;
  font-weight: 700;
  background: var(--surface);
  border: 1px solid #c7d2fe;
  border-radius: 999px;
  cursor: pointer;
}

.rate-hint {
  color: var(--muted);
  font-size: 10px;
}

.hint-line {
  padding: 10px 14px;
  margin: 0 0 14px;
  color: var(--text-2);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  letter-spacing: 0.06em;
  word-break: break-word;
  background: var(--surface-soft);
  border: 1px dashed var(--line);
  border-radius: 12px;
}

.listen-card :deep(.el-textarea__inner) {
  padding: 14px;
  font-size: 15px;
  line-height: 1.8;
  border-radius: 14px;
  box-shadow: 0 0 0 1px var(--line) inset;
}

.listen-actions {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
}

.diff-panel {
  padding: 16px;
  margin-top: 18px;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 14px;
}

.diff-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.diff-head strong {
  font-size: 15px;
  letter-spacing: -0.02em;
}

.diff-head .ok {
  color: var(--green);
}

.diff-head .mid {
  color: var(--amber);
}

.diff-head .bad {
  color: var(--red);
}

.diff-text {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin: 0;
  font-size: 15px;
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
  margin-top: 12px;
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

.dot.hit {
  background: #6ee7b7;
}

.dot.miss {
  background: #fcd34d;
}

.dot.extra {
  background: #fca5a5;
}

.reference {
  padding: 14px;
  margin-top: 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
}

.reference-label {
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.reference p {
  margin: 6px 0 0;
  color: var(--text);
  font-size: 14px;
  line-height: 1.75;
}

.reference-zh {
  color: var(--muted) !important;
  font-size: 12px !important;
}

.reference .tag-row {
  margin-top: 10px;
}

.listen-tips {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  width: 100%;
  max-width: 900px;
  margin: 0 auto;
}

@media (max-width: 760px) {
  .listen-top {
    align-items: flex-start;
    flex-direction: column;
  }

  .listen-card {
    padding: 18px;
  }

  .player {
    align-items: flex-start;
    flex-direction: column;
  }

  .listen-tips {
    grid-template-columns: 1fr;
  }
}
</style>
