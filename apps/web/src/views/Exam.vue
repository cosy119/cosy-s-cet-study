<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { filterByLevel, loadDict } from '../data/dict'
import { LEVELS, type Level } from '../data/types'
import { canSpeak, cancelSpeech, speak } from '../data/speech'
import { sample, shuffle } from '../data/text'
import { useStudyStore } from '../stores/study'
import type { Word } from '../data/types'

type Kind = 'meaning' | 'spelling' | 'dictation'

type ExamQuestion = {
  no: number
  kind: Kind
  wordId: number
  word: string
  phonetic: string | null
  definition: string
  prompt: string
  options: string[]
  answer: string
  userAnswer: string
  correct: boolean | null
}

type Stage = 'setup' | 'running' | 'result'

const study = useStudyStore()

const wordTotal = computed(() =>
  study.meta?.words ? `全库 ${study.meta.words.toLocaleString()} 词` : '全库词表',
)

const stage = ref<Stage>('setup')
const loading = ref(false)
const submitting = ref(false)

const size = ref(20)
const level = ref<'ALL' | Level>('ALL')
const minutes = ref(15)

const questions = ref<ExamQuestion[]>([])
const activeIndex = ref(0)
const remaining = ref(0)
const startedAt = ref(0)
const elapsed = ref(0)
const spentSeconds = ref(0)
let timer: number | null = null

const current = computed(() => questions.value[activeIndex.value])
const answeredCount = computed(() => questions.value.filter((q) => q.userAnswer.trim().length > 0).length)
const score = computed(() => questions.value.filter((q) => q.correct).length)
const accuracy = computed(() =>
  questions.value.length ? Math.round((score.value / questions.value.length) * 100) : 0,
)
const wrongQuestions = computed(() => questions.value.filter((q) => q.correct === false))
const speakable = computed(() => canSpeak())

const timeText = computed(() => {
  const s = Math.max(0, remaining.value)
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
})

const timeDanger = computed(() => remaining.value <= 60)

function makeMeaningQuestion(word: Word, pool: Word[], no: number): ExamQuestion {
  const distractors = shuffle(
    pool
      .filter((w) => w.id !== word.id && w.definition !== word.definition && w.definition.length <= 24)
      .slice(0, 60),
  )
    .slice(0, 3)
    .map((w) => w.definition)
  const options = shuffle([word.definition, ...distractors])
  return {
    no,
    kind: 'meaning',
    wordId: word.id,
    word: word.word,
    phonetic: word.phonetic,
    definition: word.definition,
    prompt: word.word,
    options,
    answer: word.definition,
    userAnswer: '',
    correct: null,
  }
}

function makeSpellingQuestion(word: Word, no: number): ExamQuestion {
  const initial = word.word[0]
  return {
    no,
    kind: 'spelling',
    wordId: word.id,
    word: word.word,
    phonetic: word.phonetic,
    definition: word.definition,
    prompt: `${initial}${'_'.repeat(Math.max(1, word.word.length - 1))}`,
    options: [],
    answer: word.word,
    userAnswer: '',
    correct: null,
  }
}

function makeDictationQuestion(word: Word, no: number): ExamQuestion {
  return {
    no,
    kind: 'dictation',
    wordId: word.id,
    word: word.word,
    phonetic: null,
    definition: word.definition,
    prompt: '听发音写单词',
    options: [],
    answer: word.word,
    userAnswer: '',
    correct: null,
  }
}

function buildPaper(words: Word[]) {
  const pool = filterByLevel(words, level.value).filter((w) => w.word.length >= 3)
  if (pool.length < 40) {
    throw new Error('当前范围内可用的词太少，换一个范围再试')
  }

  const picked = sample(pool, size.value)
  const kinds: Kind[] = ['meaning', 'spelling', 'dictation']
  const list: ExamQuestion[] = []

  picked.forEach((word, i) => {
    const kind = kinds[i % kinds.length]
    const no = i + 1
    if (kind === 'meaning') list.push(makeMeaningQuestion(word, pool, no))
    else if (kind === 'spelling') list.push(makeSpellingQuestion(word, no))
    else list.push(makeDictationQuestion(word, no))
  })

  return list
}

async function start() {
  loading.value = true
  try {
    const words = await loadDict()
    questions.value = buildPaper(words)
    activeIndex.value = 0
    stage.value = 'running'
    startedAt.value = Date.now()
    remaining.value = minutes.value * 60
    startTimer()
    if (canSpeak()) nextTickSpeak()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    loading.value = false
  }
}

function startTimer() {
  stopTimer()
  timer = window.setInterval(() => {
    elapsed.value = Math.floor((Date.now() - startedAt.value) / 1000)
    remaining.value -= 1
    if (remaining.value <= 0) {
      stopTimer()
      void submit(true)
    }
  }, 1000)
}

function stopTimer() {
  if (timer !== null) {
    window.clearInterval(timer)
    timer = null
  }
}

function nextTickSpeak() {
  const q = current.value
  if (q && q.kind === 'dictation') void speak(q.word, { rate: 0.85 })
}

function goTo(i: number) {
  activeIndex.value = i
  nextTickSpeak()
}

function prev() {
  if (activeIndex.value > 0) goTo(activeIndex.value - 1)
}

function next() {
  if (activeIndex.value < questions.value.length - 1) goTo(activeIndex.value + 1)
}

function pick(option: string) {
  if (!current.value) return
  current.value.userAnswer = option
}

function replay() {
  if (current.value && current.value.kind === 'dictation') void speak(current.value.word, { rate: 0.85 })
}

function gradePaper() {
  for (const q of questions.value) {
    const typed = q.userAnswer.trim().toLowerCase()
    if (!typed) {
      q.correct = false
      continue
    }
    q.correct = q.kind === 'meaning' ? typed === q.answer.toLowerCase() : typed === q.word.toLowerCase()
  }
}

async function submit(auto = false) {
  if (submitting.value) return
  if (!auto && answeredCount.value < questions.value.length) {
    const left = questions.value.length - answeredCount.value
    ElMessage.warning(`还有 ${left} 题没答，确认要交卷吗？再点一次交卷即提交`)
  }
  submitting.value = true
  stopTimer()
  cancelSpeech()
  gradePaper()
  spentSeconds.value = Math.floor((Date.now() - startedAt.value) / 1000)
  stage.value = 'result'

  try {
    await Promise.allSettled(
      questions.value.map((q) => study.recordWord(q.word, q.correct ? 'KNOW' : 'UNKNOWN')),
    )
    await study.refreshStats()
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    submitting.value = false
  }
}

function restart() {
  stage.value = 'setup'
  questions.value = []
  activeIndex.value = 0
  remaining.value = 0
  elapsed.value = 0
  stopTimer()
}

function onKeydown(event: KeyboardEvent) {
  if (stage.value !== 'running') return
  if (event.key === 'ArrowRight') {
    event.preventDefault()
    next()
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    prev()
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  stopTimer()
  cancelSpeech()
})
</script>

<template>
  <div class="page">
    <!-- 组卷设置 -->
    <section v-if="stage === 'setup'" class="exam-setup">
      <div class="setup-hero">
        <div class="eyebrow">MOCK EXAM</div>
        <h2>从{{ wordTotal }}里按级别自动组卷，计时、答题卡、判分、错题入库一次跑完</h2>
        <p>
          试卷由词库实时生成：词义选择考辨析，拼写填空考产出，听写考听音辨形。
          交卷后错题自动记为「不认识」进入 FSRS 复习队列，正确题记为「认识」。
        </p>
      </div>

      <div class="setup-grid">
        <div class="setup-block">
          <label>题量</label>
          <div class="chip-row">
            <button v-for="n in [10, 20, 30]" :key="n" :class="{ active: size === n }" @click="size = n">
              {{ n }} 题
            </button>
          </div>
        </div>

        <div class="setup-block">
          <label>范围</label>
          <div class="chip-row">
            <button :class="{ active: level === 'ALL' }" @click="level = 'ALL'">全部</button>
            <button v-for="lv in LEVELS" :key="lv.key" :class="{ active: level === lv.key }" @click="level = lv.key">
              {{ lv.label }}
            </button>
          </div>
        </div>

        <div class="setup-block">
          <label>限时</label>
          <div class="chip-row">
            <button v-for="m in [10, 15, 20]" :key="m" :class="{ active: minutes === m }" @click="minutes = m">
              {{ m }} 分钟
            </button>
          </div>
        </div>
      </div>

      <div class="setup-actions">
        <el-button type="primary" size="large" :loading="loading" @click="start">开始模考</el-button>
        <span class="muted">
          题型配比自动均分（词义 / 拼写 / 听写各约三分之一）{{ speakable ? '' : '；当前浏览器不支持朗读，听写题会显示首字母提示' }}
        </span>
      </div>

      <div class="setup-notes">
        <article class="panel">
          <h3 class="panel-title">判分规则</h3>
          <p class="panel-sub">
            每题 1 分，总分等于题量；词义题按选项完全一致判分，拼写题忽略大小写和首尾空格。
            空题直接记为错，不扣额外分。
          </p>
        </article>
        <article class="panel">
          <h3 class="panel-title">这不是真题模考</h3>
          <p class="panel-sub">
            本模块只做词汇维度的限时自测，不含听力篇章、阅读长文和写作翻译。
            完整套卷需要自己导入语料，平台不内置任何版权真题。
          </p>
        </article>
      </div>
    </section>

    <!-- 答题中 -->
    <template v-else-if="stage === 'running'">
      <section class="exam-bar">
        <div class="exam-bar-left">
          <span class="exam-badge">第 {{ activeIndex + 1 }} / {{ questions.length }} 题</span>
          <span class="exam-type">{{ current?.kind === 'meaning' ? '词义选择' : current?.kind === 'spelling' ? '拼写填空' : '听音写词' }}</span>
        </div>
        <div class="exam-bar-right">
          <span class="answered">已答 {{ answeredCount }} / {{ questions.length }}</span>
          <span class="timer" :class="{ danger: timeDanger }">{{ timeText }}</span>
          <el-button size="small" type="primary" :loading="submitting" @click="submit(false)">交卷</el-button>
        </div>
      </section>

      <section v-if="current" class="exam-main">
        <div class="question-card">
          <div class="question-head">
            <span class="q-no">{{ current.no }}</span>
            <span class="q-hint">
              {{ current.kind === 'meaning' ? '选出最接近的中文释义' : current.kind === 'spelling' ? '补全拼写' : '听完再拼写' }}
            </span>
          </div>

          <div class="question-body">
            <template v-if="current.kind === 'meaning'">
              <div class="q-word">{{ current.prompt }}</div>
              <div class="q-phonetic">{{ current.phonetic || '暂无音标' }}</div>
              <div class="option-list">
                <button
                  v-for="(opt, i) in current.options"
                  :key="opt"
                  class="option"
                  :class="{ picked: current.userAnswer === opt }"
                  @click="pick(opt)"
                >
                  <span class="option-key">{{ 'ABCD'[i] }}</span>
                  <span>{{ opt }}</span>
                </button>
              </div>
            </template>

            <template v-else-if="current.kind === 'spelling'">
              <div class="q-word small">{{ current.definition }}</div>
              <div class="q-pattern">{{ current.prompt }}</div>
              <div class="q-phonetic">{{ current.phonetic || '' }}</div>
              <el-input
                v-model="current.userAnswer"
                size="large"
                placeholder="输入完整单词"
                autocomplete="off"
                spellcheck="false"
                class="q-input"
              />
            </template>

            <template v-else>
              <div class="audio-block">
                <button class="audio-orb" type="button" :disabled="!speakable" @click="replay">
                  {{ speakable ? '▶ 播放发音' : '不支持朗读' }}
                </button>
                <p>{{ current.definition }}</p>
                <p class="q-phonetic">可重复播放，凭听音写出单词</p>
              </div>
              <el-input
                v-model="current.userAnswer"
                size="large"
                placeholder="输入你听到的单词"
                autocomplete="off"
                spellcheck="false"
                class="q-input"
              />
            </template>
          </div>

          <div class="question-nav">
            <el-button :disabled="activeIndex === 0" @click="prev">上一题</el-button>
            <el-button type="primary" :disabled="activeIndex === questions.length - 1" @click="next">下一题</el-button>
          </div>
        </div>

        <aside class="answer-sheet">
          <div class="sheet-head">
            <h3>答题卡</h3>
            <span>{{ answeredCount }} / {{ questions.length }}</span>
          </div>
          <div class="sheet-grid">
            <button
              v-for="(q, i) in questions"
              :key="q.no"
              class="sheet-cell"
              :class="{ done: q.userAnswer.trim(), active: i === activeIndex }"
              @click="goTo(i)"
            >
              {{ q.no }}
            </button>
          </div>
          <div class="sheet-legend">
            <span><i class="cell-dot done"></i>已答</span>
            <span><i class="cell-dot"></i>未答</span>
          </div>
          <el-button class="sheet-submit" type="primary" :loading="submitting" @click="submit(false)">
            交卷判分
          </el-button>
        </aside>
      </section>
    </template>

    <!-- 成绩单 -->
    <template v-else>
      <section class="result-hero">
        <div class="result-score">
          <span class="result-label">得分</span>
          <strong>{{ score }}<small>/ {{ questions.length }}</small></strong>
          <span class="result-acc">正确率 {{ accuracy }}%</span>
        </div>
        <div class="result-meta">
          <div><span>用时</span><strong>{{ Math.floor(spentSeconds / 60) }}分{{ spentSeconds % 60 }}秒</strong></div>
          <div><span>错题</span><strong>{{ wrongQuestions.length }} 题</strong></div>
          <div><span>范围</span><strong>{{ level === 'ALL' ? '全部词库' : level }}</strong></div>
        </div>
        <div class="result-actions">
          <el-button type="primary" @click="restart">再考一次</el-button>
          <router-link to="/review"><el-button>去看错词本</el-button></router-link>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">逐题解析</h3>
            <p class="panel-sub">错题已自动记为「不认识」，正确题记为「认识」，都已进入 FSRS 队列。</p>
          </div>
        </div>
        <div class="review-list">
          <div v-for="q in questions" :key="q.no" class="review-row" :class="q.correct ? 'ok' : 'bad'">
            <div class="review-no">{{ q.no }}</div>
            <div class="review-body">
              <div class="review-title">
                <strong>{{ q.word }}</strong>
                <span class="review-phonetic">{{ q.phonetic || '' }}</span>
                <span class="review-kind">{{ q.kind === 'meaning' ? '词义' : q.kind === 'spelling' ? '拼写' : '听写' }}</span>
              </div>
              <p class="review-def">{{ q.definition }}</p>
              <p class="review-answer">
                你的答案：<em>{{ q.userAnswer || '（空）' }}</em>
                <span v-if="!q.correct" class="right-answer">正确：{{ q.kind === 'meaning' ? q.answer : q.word }}</span>
              </p>
            </div>
            <div class="review-mark">{{ q.correct ? '✓' : '✕' }}</div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
/* ---------- 组卷设置 ---------- */
.exam-setup {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.setup-hero {
  padding: 28px;
  color: #fff;
  background:
    radial-gradient(circle at 88% 12%, rgba(6, 182, 212, 0.36), transparent 32%),
    linear-gradient(120deg, #0f172a, #312e81 58%, #155e75);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.setup-hero h2 {
  max-width: 720px;
  margin: 8px 0 0;
  font-size: clamp(22px, 3vw, 32px);
  letter-spacing: -0.04em;
  line-height: 1.22;
}

.setup-hero p {
  max-width: 760px;
  margin: 12px 0 0;
  color: #c7d2fe;
  font-size: 12px;
  line-height: 1.85;
}

.setup-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.setup-block {
  padding: 18px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.setup-block label {
  display: block;
  margin-bottom: 12px;
  color: var(--muted);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.1em;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip-row button {
  padding: 9px 14px;
  color: var(--text-2);
  font-size: 12px;
  font-weight: 700;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 10px;
  cursor: pointer;
  transition: 140ms ease;
}

.chip-row button.active {
  color: #fff;
  background: var(--brand);
  border-color: var(--brand);
  box-shadow: 0 8px 18px rgba(79, 70, 229, 0.24);
}

.setup-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  align-items: center;
}

.setup-notes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

/* ---------- 答题中 ---------- */
.exam-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  padding: 13px 18px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.exam-bar-left,
.exam-bar-right {
  display: flex;
  gap: 12px;
  align-items: center;
}

.exam-badge {
  padding: 5px 10px;
  color: var(--brand);
  font-size: 11px;
  font-weight: 800;
  background: var(--brand-soft);
  border-radius: 999px;
}

.exam-type {
  color: var(--muted);
  font-size: 11px;
}

.answered {
  color: var(--muted);
  font-size: 11px;
}

.timer {
  padding: 6px 12px;
  color: var(--text);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.04em;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 10px;
}

.timer.danger {
  color: var(--red);
  background: #fef2f2;
  border-color: #fecaca;
}

.exam-main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  gap: 16px;
  align-items: start;
}

.question-card {
  padding: 26px;
  background:
    radial-gradient(circle at 100% 0%, rgba(79, 70, 229, 0.06), transparent 26%),
    var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
}

.question-head {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.q-no {
  display: grid;
  width: 30px;
  height: 30px;
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  background: var(--brand);
  border-radius: 9px;
  place-items: center;
}

.q-hint {
  color: var(--muted);
  font-size: 11px;
}

.question-body {
  padding: 26px 0 8px;
}

.q-word {
  font-size: clamp(30px, 5vw, 46px);
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1.15;
}

.q-word.small {
  font-size: clamp(20px, 3vw, 26px);
  letter-spacing: -0.02em;
}

.q-phonetic {
  margin-top: 6px;
  color: var(--muted);
  font-size: 12px;
}

.q-pattern {
  margin-top: 16px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 0.16em;
  color: var(--brand);
}

.option-list {
  display: grid;
  gap: 10px;
  margin-top: 22px;
}

.option {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 14px 16px;
  text-align: left;
  color: var(--text);
  font-size: 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 13px;
  cursor: pointer;
  transition: 140ms ease;
}

.option:hover {
  border-color: #c7d2fe;
  background: #f8faff;
}

.option.picked {
  color: var(--brand-strong);
  background: var(--brand-soft);
  border-color: #a5b4fc;
  box-shadow: 0 8px 18px rgba(79, 70, 229, 0.14);
}

.option-key {
  display: grid;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  color: var(--muted);
  font-size: 11px;
  font-weight: 800;
  background: var(--surface-soft);
  border-radius: 8px;
  place-items: center;
}

.option.picked .option-key {
  color: #fff;
  background: var(--brand);
}

.q-input {
  margin-top: 20px;
}

.q-input :deep(.el-input__wrapper) {
  padding: 6px 14px;
  border-radius: 12px;
  box-shadow: 0 0 0 1px var(--line) inset;
}

.q-input :deep(.el-input__inner) {
  font-size: 19px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.audio-block {
  padding: 22px;
  margin-bottom: 18px;
  text-align: center;
  background: linear-gradient(135deg, #eef2ff, #ecfeff);
  border: 1px solid #c7d2fe;
  border-radius: 16px;
}

.audio-orb {
  padding: 13px 24px;
  color: #fff;
  font-size: 13px;
  font-weight: 800;
  background: var(--brand);
  border: 0;
  border-radius: 999px;
  box-shadow: 0 12px 24px rgba(79, 70, 229, 0.26);
  cursor: pointer;
}

.audio-orb:disabled {
  background: #94a3b8;
  box-shadow: none;
  cursor: not-allowed;
}

.audio-block p {
  margin: 12px 0 0;
  color: var(--text-2);
  font-size: 13px;
}

.audio-block .q-phonetic {
  color: var(--muted);
  font-size: 11px;
}

.question-nav {
  display: flex;
  gap: 10px;
  justify-content: space-between;
  padding-top: 8px;
}

.answer-sheet {
  position: sticky;
  top: 20px;
  padding: 18px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.sheet-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.sheet-head h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 800;
}

.sheet-head span {
  color: var(--muted);
  font-size: 11px;
}

.sheet-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 7px;
}

.sheet-cell {
  aspect-ratio: 1;
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 9px;
  cursor: pointer;
  transition: 120ms ease;
}

.sheet-cell.done {
  color: #fff;
  background: #818cf8;
  border-color: #818cf8;
}

.sheet-cell.active {
  outline: 2px solid var(--brand);
  outline-offset: 1px;
}

.sheet-legend {
  display: flex;
  gap: 14px;
  margin: 14px 0 12px;
  color: var(--muted);
  font-size: 10px;
}

.sheet-legend span {
  display: inline-flex;
  gap: 5px;
  align-items: center;
}

.cell-dot {
  width: 9px;
  height: 9px;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 3px;
}

.cell-dot.done {
  background: #818cf8;
  border-color: #818cf8;
}

.sheet-submit {
  width: 100%;
}

/* ---------- 成绩单 ---------- */
.result-hero {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: center;
  justify-content: space-between;
  padding: 26px;
  color: #fff;
  background:
    radial-gradient(circle at 90% 10%, rgba(16, 185, 129, 0.34), transparent 34%),
    linear-gradient(120deg, #0f172a, #1e3a8a 62%, #0f766e);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.result-score {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.result-label {
  color: #a5b4fc;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.14em;
}

.result-score strong {
  font-size: 48px;
  letter-spacing: -0.05em;
  line-height: 1;
}

.result-score strong small {
  color: #a5b4fc;
  font-size: 16px;
  font-weight: 600;
}

.result-acc {
  color: #a7f3d0;
  font-size: 12px;
  font-weight: 700;
}

.result-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
}

.result-meta div {
  min-width: 88px;
  padding: 11px 14px;
  text-align: center;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.13);
  border-radius: 12px;
}

.result-meta span {
  display: block;
  color: #a5b4fc;
  font-size: 9px;
}

.result-meta strong {
  display: block;
  margin-top: 4px;
  font-size: 14px;
}

.result-actions {
  display: flex;
  gap: 10px;
}

.review-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.review-row {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 12px;
}

.review-row.ok {
  background: var(--tint-ok);
  border-color: #d1fae5;
}

.review-row.bad {
  background: var(--tint-warn-strong);
  border-color: #fed7aa;
}

.review-no {
  display: grid;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  background: var(--surface-soft);
  border-radius: 7px;
  place-items: center;
}

.review-body {
  flex: 1;
  min-width: 0;
}

.review-title {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: baseline;
}

.review-title strong {
  font-size: 14px;
}

.review-phonetic {
  color: var(--muted);
  font-size: 10px;
}

.review-kind {
  padding: 2px 7px;
  color: var(--muted);
  font-size: 9px;
  font-weight: 700;
  background: var(--surface-soft);
  border-radius: 999px;
}

.review-def {
  margin: 4px 0 0;
  color: var(--text-2);
  font-size: 11px;
}

.review-answer {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 10px;
}

.review-answer em {
  color: var(--text-2);
  font-style: normal;
  font-weight: 700;
}

.right-answer {
  padding-left: 8px;
  color: var(--green);
  font-weight: 700;
}

.review-mark {
  flex: 0 0 20px;
  font-size: 14px;
  font-weight: 800;
  text-align: right;
}

.review-row.ok .review-mark {
  color: var(--green);
}

.review-row.bad .review-mark {
  color: var(--red);
}

@media (max-width: 1000px) {
  .exam-main {
    grid-template-columns: 1fr;
  }

  .answer-sheet {
    position: static;
  }

  .setup-grid {
    grid-template-columns: 1fr;
  }

  .setup-notes {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 680px) {
  .question-card {
    padding: 18px;
  }

  .result-hero {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
