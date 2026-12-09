<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  countWords,
  keywordHits,
  loadPapers,
  normalize,
  objectiveScore,
  type Paper,
} from '../data/papers'

const papers = ref<Paper[]>([])
const loading = ref(true)
const error = ref('')
const currentId = ref('')
const answers = ref<Record<string, string>>({})
const submitted = ref(false)
const showReference = ref(false)
const showSample = ref(false)
const translation = ref('')
const composition = ref('')
const remain = ref(0)
let timer: ReturnType<typeof setInterval> | null = null

const paper = computed(() => papers.value.find((p) => p.id === currentId.value) ?? null)
const score = computed(() => (paper.value ? objectiveScore(paper.value, answers.value) : { got: 0, full: 0 }))
const clozeSec = computed(() => paper.value?.sections.find((s) => s.type === 'BANKED_CLOZE') ?? null)
const readingSec = computed(() => paper.value?.sections.find((s) => s.type === 'READING') ?? null)
const translateSec = computed(() => paper.value?.sections.find((s) => s.type === 'TRANSLATE') ?? null)
const writeSec = computed(() => paper.value?.sections.find((s) => s.type === 'WRITE') ?? null)

const answeredCount = computed(() => {
  if (!paper.value) return 0
  let n = 0
  for (const sec of paper.value.sections) {
    if (sec.type === 'BANKED_CLOZE') {
      for (const b of sec.blanks ?? []) if (answers.value[`${sec.id}-${b.no}`]) n += 1
    } else if (sec.type === 'READING') {
      for (const p of sec.passages ?? []) {
        for (const q of p.questions) if (answers.value[`${sec.id}-${p.id}-${q.no}`]) n += 1
      }
    }
  }
  return n
})

const totalObjective = computed(() => {
  if (!paper.value) return 0
  let n = 0
  for (const sec of paper.value.sections) {
    if (sec.type === 'BANKED_CLOZE') n += sec.blanks?.length ?? 0
    else if (sec.type === 'READING') n += (sec.passages ?? []).reduce((a, p) => a + p.questions.length, 0)
  }
  return n
})

const clock = computed(() => {
  const s = Math.max(0, remain.value)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
})

const translationWords = computed(() => countWords(translation.value))
const compositionWords = computed(() => countWords(composition.value))
const hits = computed(() => keywordHits(translation.value, translateSec.value?.keywords ?? []))

function isRight(key: string, answer: string): boolean {
  return normalize(answers.value[key]) === normalize(answer)
}

function selectPaper(id: string) {
  if (id === currentId.value) return
  currentId.value = id
  reset()
}

function reset() {
  answers.value = {}
  submitted.value = false
  showReference.value = false
  showSample.value = false
  translation.value = ''
  composition.value = ''
  remain.value = (paper.value?.minutes ?? 40) * 60
  startTimer()
}

function startTimer() {
  if (timer) clearInterval(timer)
  timer = setInterval(() => {
    if (remain.value > 0) remain.value -= 1
  }, 1000)
}

function submit() {
  if (answeredCount.value < totalObjective.value) {
    ElMessage.warning(`还有 ${totalObjective.value - answeredCount.value} 道客观题没作答，已按未答计 0 分`)
  }
  submitted.value = true
  if (timer) clearInterval(timer)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

watch(currentId, () => {
  if (!paper.value) return
  reset()
})

onMounted(async () => {
  try {
    papers.value = await loadPapers()
    currentId.value = papers.value[0]?.id ?? ''
    reset()
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>

<template>
  <div class="page">
    <div v-if="loading" class="loading-block">正在加载模拟卷…</div>
    <el-empty v-else-if="error" :description="error" />

    <template v-else-if="paper">
      <div class="paper-bar">
        <div class="paper-tabs">
          <button
            v-for="p in papers"
            :key="p.id"
            type="button"
            class="paper-tab"
            :class="{ active: p.id === currentId }"
            @click="selectPaper(p.id)"
          >
            <span class="tab-label">{{ p.level === 'CET4' ? '四级' : '六级' }}</span>
            <span class="tab-count">{{ p.title }}</span>
          </button>
        </div>
        <div class="paper-meta">
          <span class="paper-timer" :class="{ urgent: remain <= 300 }">{{ clock }}</span>
          <span class="progress">{{ answeredCount }} / {{ totalObjective }} 题</span>
          <el-button size="small" @click="reset">重做</el-button>
          <el-button size="small" type="primary" :disabled="submitted" @click="submit">交卷</el-button>
        </div>
      </div>

      <p class="paper-note">
        本卷按历年题型与难度自建，<strong>不含真题原文</strong>，可自由练习与分发。
        客观题 {{ score.full }} 分，主观题（翻译 15 + 写作 15）需自行对照参考答案。
      </p>

      <div v-if="submitted" class="score-card">
        <div class="score-main">
          <span class="score-num">{{ score.got }}</span>
          <span class="score-full">/ {{ score.full }}</span>
        </div>
        <div class="score-side">
          <p class="score-line">客观题得分率 {{ score.full ? Math.round((score.got / score.full) * 100) : 0 }}%</p>
          <p class="score-hint">
            翻译已写 {{ translationWords }} 词、写作 {{ compositionWords }} 词。往下拉查看每题解析与参考译文。
          </p>
        </div>
      </div>

      <!-- Section A 选词填空 -->
      <section v-if="clozeSec" class="sec">
        <header class="sec-head">
          <h3>{{ clozeSec.title }}</h3>
          <span class="sec-score">{{ clozeSec.score }} 分</span>
        </header>
        <p class="sec-desc">{{ clozeSec.desc }}</p>

        <div class="word-bank">
          <span v-for="w in clozeSec.bank" :key="w" class="bank-word">{{ w }}</span>
        </div>

        <p class="cloze-passage">{{ clozeSec.passage }}</p>

        <div class="blank-list">
          <div v-for="b in clozeSec.blanks" :key="b.no" class="blank-row" :class="submitted ? (isRight(`${clozeSec.id}-${b.no}`, b.answer) ? 'ok' : 'bad') : ''">
            <span class="blank-no">{{ b.no }}</span>
            <el-select
              v-model="answers[`${clozeSec.id}-${b.no}`]"
              placeholder="选择"
              size="small"
              class="blank-select"
              :disabled="submitted"
            >
              <el-option v-for="w in clozeSec.bank" :key="w" :label="w" :value="w" />
            </el-select>
            <span v-if="submitted" class="blank-answer">
              {{ isRight(`${clozeSec.id}-${b.no}`, b.answer) ? '✓' : `✗ 正确：${b.answer}` }}
            </span>
            <span v-if="submitted" class="blank-explain">{{ b.explain }}</span>
          </div>
        </div>
      </section>

      <!-- Section B 仔细阅读 -->
      <section v-if="readingSec" class="sec">
        <header class="sec-head">
          <h3>{{ readingSec.title }}</h3>
          <span class="sec-score">{{ readingSec.score }} 分</span>
        </header>
        <p class="sec-desc">{{ readingSec.desc }}</p>

        <article v-for="ps in readingSec.passages" :key="ps.id" class="passage">
          <h4 class="passage-head">{{ ps.heading }}</h4>
          <p v-for="(para, i) in ps.text.split('\n\n')" :key="i" class="passage-text">{{ para }}</p>

          <div class="q-list">
            <div v-for="q in ps.questions" :key="q.no" class="q-card">
              <p class="q-stem">{{ q.no }}. {{ q.stem }}</p>
              <div class="q-options">
                <button
                  v-for="(opt, idx) in q.options"
                  :key="idx"
                  type="button"
                  class="q-option"
                  :class="{
                    picked: answers[`${readingSec.id}-${ps.id}-${q.no}`] === 'ABCD'[idx],
                    right: submitted && 'ABCD'[idx] === q.answer,
                    wrong: submitted && answers[`${readingSec.id}-${ps.id}-${q.no}`] === 'ABCD'[idx] && 'ABCD'[idx] !== q.answer,
                  }"
                  :disabled="submitted"
                  @click="answers[`${readingSec.id}-${ps.id}-${q.no}`] = 'ABCD'[idx]"
                >
                  <span class="opt-key">{{ 'ABCD'[idx] }}</span>
                  <span class="opt-text">{{ opt }}</span>
                </button>
              </div>
              <p v-if="submitted" class="q-explain">
                <strong>答案 {{ q.answer }}</strong> · {{ q.explain }}
              </p>
            </div>
          </div>
        </article>
      </section>

      <!-- Section C 翻译 -->
      <section v-if="translateSec" class="sec">
        <header class="sec-head">
          <h3>{{ translateSec.title }}</h3>
          <span class="sec-score">{{ translateSec.score }} 分</span>
        </header>
        <p class="sec-desc">{{ translateSec.desc }}</p>
        <p class="prompt-block">{{ translateSec.prompt }}</p>

        <el-input
          v-model="translation"
          type="textarea"
          :rows="7"
          placeholder="在此写下你的译文…"
          resize="vertical"
        />
        <div class="sub-meta">
          <span>{{ translationWords }} 词</span>
          <el-button link size="small" @click="showReference = !showReference">
            {{ showReference ? '收起参考译文' : '对照参考译文' }}
          </el-button>
        </div>

        <div v-if="showReference" class="reference-block">
          <p class="ref-en">{{ translateSec.reference }}</p>
          <div class="kw-line">
            <span class="kw-label">得分点</span>
            <span
              v-for="k in translateSec.keywords"
              :key="k"
              class="kw"
              :class="hits.hit.includes(k) ? 'hit' : ''"
            >
              {{ k.split('|')[0] }}
            </span>
          </div>
          <p class="kw-hint">绿色表示你的译文里已经出现该表达（命中 {{ hits.hit.length }} / {{ translateSec.keywords?.length ?? 0 }}）。</p>
        </div>
      </section>

      <!-- Section D 写作 -->
      <section v-if="writeSec" class="sec">
        <header class="sec-head">
          <h3>{{ writeSec.title }}</h3>
          <span class="sec-score">{{ writeSec.score }} 分</span>
        </header>
        <p class="sec-desc">{{ writeSec.desc }}</p>
        <p class="prompt-block">{{ writeSec.prompt }}</p>

        <ul v-if="writeSec.outline?.length" class="outline-list">
          <li v-for="(o, i) in writeSec.outline" :key="i">{{ o }}</li>
        </ul>

        <el-input
          v-model="composition"
          type="textarea"
          :rows="9"
          placeholder="在此写下你的作文…"
          resize="vertical"
        />
        <div class="sub-meta">
          <span :class="{ over: writeSec.words && compositionWords > writeSec.words + 20 }">
            {{ compositionWords }} 词<template v-if="writeSec.words"> / 要求 {{ writeSec.words }} 词以上</template>
          </span>
          <el-button link size="small" @click="showSample = !showSample">
            {{ showSample ? '收起范文' : '查看范文' }}
          </el-button>
        </div>

        <div v-if="showSample" class="reference-block">
          <p class="ref-en">{{ writeSec.sample }}</p>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.loading-block {
  padding: 40px;
  color: var(--muted);
  font-size: 12px;
  text-align: center;
}

.paper-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
}

.paper-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.paper-tab {
  display: flex;
  gap: 7px;
  align-items: center;
  padding: 7px 12px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.paper-tab:hover {
  border-color: var(--brand);
}

.paper-tab.active {
  color: #fff;
  background: var(--brand);
  border-color: var(--brand);
}

.tab-label {
  font-size: 11px;
  font-weight: 800;
}

.tab-count {
  font-size: 9px;
  font-weight: 700;
  color: var(--muted);
}

.paper-tab.active .tab-count {
  color: rgb(255 255 255 / 78%);
}

.paper-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.paper-timer {
  padding: 3px 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  font-weight: 800;
  color: var(--brand);
  background: var(--brand-soft);
  border-radius: 999px;
}

.paper-timer.urgent {
  color: var(--red);
  background: rgb(239 68 68 / 10%);
}

.progress {
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
}

.paper-note {
  padding: 9px 12px;
  margin: 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.7;
  background: var(--surface-soft);
  border: 1px dashed var(--line);
  border-radius: 10px;
}

.paper-note strong {
  color: var(--text-2);
}

.score-card {
  display: flex;
  gap: 18px;
  align-items: center;
  padding: 16px 18px;
  background: linear-gradient(120deg, var(--brand-soft), var(--surface));
  border: 1px solid var(--line);
  border-radius: 14px;
}

.score-main {
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.score-num {
  font-size: 34px;
  font-weight: 800;
  line-height: 1;
  color: var(--brand);
  letter-spacing: -0.02em;
}

.score-full {
  color: var(--muted);
  font-size: 13px;
  font-weight: 700;
}

.score-side {
  flex: 1;
  min-width: 0;
}

.score-line {
  margin: 0;
  color: var(--text-2);
  font-size: 12px;
  font-weight: 700;
}

.score-hint {
  margin: 3px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.6;
}

.sec {
  padding: 16px 18px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: var(--shadow-sm);
}

.sec-head {
  display: flex;
  gap: 10px;
  align-items: baseline;
  justify-content: space-between;
}

.sec-head h3 {
  margin: 0;
  color: var(--text);
  font-size: 14px;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.sec-score {
  flex: 0 0 auto;
  color: var(--brand);
  font-size: 11px;
  font-weight: 800;
}

.sec-desc {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.6;
}

.word-bank {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 9px;
  margin: 10px 0;
  background: var(--surface-soft);
  border-radius: 10px;
}

.bank-word {
  padding: 2px 8px;
  color: var(--text-2);
  font-size: 11px;
  font-weight: 600;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;
}

.cloze-passage {
  margin: 0;
  color: var(--text-2);
  font-size: 12px;
  line-height: 2;
}

.blank-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.blank-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  align-items: center;
  padding: 7px 9px;
  border: 1px solid var(--line);
  border-radius: 10px;
}

.blank-row.ok {
  background: rgb(16 185 129 / 6%);
  border-color: rgb(16 185 129 / 40%);
}

.blank-row.bad {
  background: rgb(239 68 68 / 6%);
  border-color: rgb(239 68 68 / 35%);
}

.blank-no {
  flex: 0 0 auto;
  width: 20px;
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  text-align: center;
}

.blank-select {
  width: 130px;
}

.blank-answer {
  font-size: 10px;
  font-weight: 800;
  color: var(--green);
}

.blank-row.bad .blank-answer {
  color: var(--red);
}

.blank-explain {
  flex: 1 0 100%;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.6;
}

.passage + .passage {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--line);
}

.passage-head {
  margin: 12px 0 0;
  color: var(--text);
  font-size: 12px;
  font-weight: 800;
}

.passage-text {
  margin: 6px 0 0;
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.85;
}

.q-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.q-card {
  padding: 11px 12px;
  background: var(--surface-soft);
  border-radius: 11px;
}

.q-stem {
  margin: 0 0 7px;
  color: var(--text);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.6;
}

.q-options {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.q-option {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  padding: 6px 9px;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 9px;
  cursor: pointer;
  transition: all 0.12s ease;
}

.q-option:hover:not(:disabled) {
  border-color: var(--brand);
}

.q-option:disabled {
  cursor: default;
}

.q-option.picked {
  background: var(--brand-soft);
  border-color: var(--brand);
}

.q-option.right {
  background: rgb(16 185 129 / 9%);
  border-color: rgb(16 185 129 / 45%);
}

.q-option.wrong {
  background: rgb(239 68 68 / 8%);
  border-color: rgb(239 68 68 / 40%);
}

.opt-key {
  flex: 0 0 auto;
  width: 16px;
  color: var(--brand);
  font-size: 10px;
  font-weight: 800;
}

.q-option.right .opt-key {
  color: var(--green);
}

.q-option.wrong .opt-key {
  color: var(--red);
}

.opt-text {
  color: var(--text-2);
  font-size: 11px;
  line-height: 1.6;
}

.q-explain {
  margin: 7px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.7;
}

.q-explain strong {
  color: var(--brand);
}

.prompt-block {
  padding: 10px 12px;
  margin: 10px 0;
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.85;
  background: var(--surface-soft);
  border-left: 3px solid var(--brand);
  border-radius: 8px;
}

.outline-list {
  padding-left: 18px;
  margin: 0 0 10px;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.8;
}

.sub-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
}

.sub-meta .over {
  color: var(--red);
}

.reference-block {
  padding: 12px;
  margin-top: 10px;
  background: var(--surface-soft);
  border: 1px dashed var(--line);
  border-radius: 10px;
}

.ref-en {
  margin: 0;
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.9;
}

.kw-line {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
  margin-top: 10px;
}

.kw-label {
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
}

.kw {
  padding: 2px 8px;
  color: var(--muted);
  font-size: 10px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;
}

.kw.hit {
  color: var(--green);
  background: rgb(16 185 129 / 8%);
  border-color: rgb(16 185 129 / 35%);
}

.kw-hint {
  margin: 6px 0 0;
  color: var(--muted);
  font-size: 9px;
}

@media (max-width: 900px) {
  .blank-list {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 720px) {
  .paper-bar {
    flex-direction: column;
    align-items: flex-start;
  }

  .score-card {
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
  }

  .blank-select {
    width: 110px;
  }
}
</style>
