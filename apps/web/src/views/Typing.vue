<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { store } from '../data'
import { useStudyStore } from '../stores/study'
import type { Word } from '../data/types'

const study = useStudyStore()
const mode = ref<'word' | 'audio'>('word')
const queue = ref<Word[]>([])
const index = ref(0)
const input = ref('')
const answered = ref(false)
const correct = ref(false)
const busy = ref(false)
const correctCount = ref(0)
const wrongCount = ref(0)
const inputEl = ref<{ focus: () => void } | null>(null)

const current = computed(() => queue.value[index.value])
const progress = computed(() => (queue.value.length ? Math.round(((index.value + 1) / queue.value.length) * 100) : 0))
const accuracy = computed(() => {
  const total = correctCount.value + wrongCount.value
  return total ? Math.round((correctCount.value / total) * 100) : 0
})

function shuffle<T>(items: T[]): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

function speak() {
  if (!current.value || !('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(current.value.word)
  u.lang = 'en-US'
  u.rate = 0.85
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

function focusInput() {
  nextTick(() => inputEl.value?.focus())
}

function resetCard() {
  input.value = ''
  answered.value = false
  correct.value = false
  if (mode.value === 'audio') nextTick(() => speak())
  focusInput()
}

async function loadQueue() {
  try {
    await study.loadStudy(20)
    const due = study.studyWords
    if (due.length) {
      queue.value = shuffle(due)
    } else {
      const res = await store.words({ limit: 20 })
      queue.value = shuffle(res.items)
    }
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
    queue.value = []
  }
  index.value = 0
  correctCount.value = 0
  wrongCount.value = 0
  resetCard()
}

async function recordResult(result: 'KNOW' | 'UNKNOWN') {
  if (!current.value) return
  busy.value = true
  try {
    await study.record(current.value.id, result)
    if (result === 'KNOW') correctCount.value += 1
    else wrongCount.value += 1
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    busy.value = false
  }
}

async function check() {
  if (!current.value || answered.value || busy.value) return
  const typed = input.value.trim().toLowerCase()
  if (!typed) {
    ElMessage.warning('先输入你记得的拼写')
    return
  }
  answered.value = true
  correct.value = typed === current.value.word.toLowerCase()
  await recordResult(correct.value ? 'KNOW' : 'UNKNOWN')
}

async function reveal() {
  if (!current.value || answered.value || busy.value) return
  answered.value = true
  correct.value = false
  await recordResult('UNKNOWN')
}

async function next() {
  if (!answered.value) {
    await check()
    return
  }
  if (index.value < queue.value.length - 1) {
    index.value += 1
    resetCard()
  } else {
    await loadQueue()
  }
}

function handleEnter() {
  if (answered.value) next()
  else check()
}

function changeMode(value: 'word' | 'audio') {
  mode.value = value
  if (value === 'audio') nextTick(() => speak())
  focusInput()
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    event.preventDefault()
    handleEnter()
  }
}

onMounted(async () => {
  await loadQueue()
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.speechSynthesis?.cancel()
})
</script>

<template>
  <div class="page">
    <div class="typing-toolbar">
      <span class="muted">选择训练方式，Enter 检查 / 下一题</span>
      <div class="mode-switch">
        <button :class="{ active: mode === 'word' }" @click="changeMode('word')">看词打字</button>
        <button :class="{ active: mode === 'audio' }" @click="changeMode('audio')">听音拼写</button>
      </div>
    </div>

    <section class="typing-top">
      <div class="typing-progress">
        <div class="progress-meta">
          <span>本组进度</span>
          <strong>{{ queue.length ? index + 1 : 0 }} / {{ queue.length }}</strong>
        </div>
        <el-progress :percentage="progress" :show-text="false" color="#4f46e5" :stroke-width="9" />
      </div>
      <div class="typing-score">
        <span>正确 {{ correctCount }}</span>
        <span>错误 {{ wrongCount }}</span>
        <strong>{{ accuracy }}%</strong>
      </div>
    </section>

    <section v-if="current" class="typing-card">
      <div class="typing-card-head">
        <span class="mode-badge">{{ mode === 'word' ? '看词打字' : '听音拼写' }}</span>
        <span class="phonetic">{{ current.phonetic || '暂无音标' }}</span>
      </div>

      <div class="prompt">
        <template v-if="mode === 'word'">
          <div class="prompt-word">{{ current.word }}</div>
          <p>看单词，凭记忆输入完整拼写。</p>
        </template>
        <template v-else>
          <div class="audio-orb">
            <button class="audio-button" type="button" @click="speak">播放发音</button>
          </div>
          <p>听发音，拼出你听到的单词；可重复播放。</p>
        </template>
      </div>

      <div class="answer-row">
        <el-input
          ref="inputEl"
          v-model="input"
          size="large"
          :disabled="answered"
          placeholder="输入拼写后按 Enter"
          autocomplete="off"
          spellcheck="false"
        />
        <el-button v-if="!answered" type="primary" size="large" :loading="busy" @click="check">检查</el-button>
        <el-button v-else type="primary" size="large" @click="next">
          {{ index < queue.length - 1 ? '下一个' : '再来一组' }}
        </el-button>
      </div>

      <div v-if="!answered" class="typing-actions">
        <el-button text @click="reveal">不会，显示答案</el-button>
        <span class="key-hint">Enter 检查 / 下一题</span>
      </div>

      <div v-else class="feedback" :class="correct ? 'ok' : 'bad'">
        <div class="feedback-title">{{ correct ? '拼写正确' : '这次没拼对' }}</div>
        <div class="feedback-word">{{ current.word }}</div>
        <p>{{ current.definition }}</p>
        <p v-if="current.examples.length" class="feedback-example">
          {{ current.examples[0].en }}
          <span v-if="current.examples[0].zh">—— {{ current.examples[0].zh }}</span>
        </p>
        <div class="tag-row">
          <el-tag v-for="tag in current.tags" :key="tag" size="small">{{ tag }}</el-tag>
        </div>
      </div>
    </section>

    <el-empty v-else description="暂时没有可练习的词，先去背词页建立学习记录" />

    <section class="typing-tips">
      <article class="panel">
        <h3 class="panel-title">为什么用打字练词</h3>
        <p class="panel-sub">
          拼写是主动回忆，比只看释义更能暴露“认识但写不出”的问题。错词会自动进入错词本，
          并按 FSRS 重新安排复习。
        </p>
      </article>
      <article class="panel">
        <h3 class="panel-title">训练建议</h3>
        <p class="panel-sub">
          先做看词打字，再做听音拼写；连续两轮都能拼对，再回到背词卡快速过一遍。
        </p>
      </article>
    </section>
  </div>
</template>

<style scoped>
.typing-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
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
  padding: 8px 14px;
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

.typing-top {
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

.typing-progress {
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

.typing-score {
  display: flex;
  gap: 12px;
  align-items: center;
  color: var(--muted);
  font-size: 11px;
  white-space: nowrap;
}

.typing-score strong {
  color: var(--brand);
  font-size: 18px;
}

.typing-card {
  width: 100%;
  max-width: 880px;
  padding: 28px;
  margin: 0 auto;
  background:
    radial-gradient(circle at 100% 0%, rgba(6, 182, 212, 0.08), transparent 28%),
    var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
}

.typing-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.mode-badge {
  padding: 5px 9px;
  color: var(--brand);
  font-size: 10px;
  font-weight: 800;
  background: var(--brand-soft);
  border-radius: 999px;
}

.phonetic {
  color: var(--muted);
  font-size: 12px;
}

.prompt {
  padding: 34px 0 24px;
  text-align: center;
}

.prompt-word {
  font-size: clamp(36px, 6vw, 58px);
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1.1;
}

.prompt p {
  margin: 12px 0 0;
  color: var(--muted);
  font-size: 12px;
}

.audio-orb {
  display: grid;
  width: 118px;
  height: 118px;
  margin: 0 auto;
  background: linear-gradient(135deg, #eef2ff, #ecfeff);
  border: 1px solid #c7d2fe;
  border-radius: 50%;
  place-items: center;
}

.audio-button {
  padding: 11px 16px;
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  background: var(--brand);
  border: 0;
  border-radius: 999px;
  box-shadow: 0 10px 20px rgba(79, 70, 229, 0.24);
  cursor: pointer;
}

.answer-row {
  display: flex;
  gap: 10px;
  align-items: center;
}

.answer-row :deep(.el-input__wrapper) {
  padding: 4px 14px;
  border-radius: 12px;
  box-shadow: 0 0 0 1px var(--line) inset;
}

.answer-row :deep(.el-input__inner) {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.typing-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
}

.key-hint {
  color: #98a2b3;
  font-size: 10px;
}

.feedback {
  padding: 16px;
  margin-top: 18px;
  border-radius: 14px;
}

.feedback.ok {
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
}

.feedback.bad {
  background: var(--tint-warn-soft);
  border: 1px solid #fed7aa;
}

.feedback-title {
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.feedback-word {
  margin-top: 4px;
  font-size: 28px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.feedback p {
  margin: 6px 0 0;
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.7;
}

.feedback-example {
  color: var(--muted) !important;
  font-style: italic;
}

.typing-tips {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  width: 100%;
  max-width: 880px;
  margin: 0 auto;
}

@media (max-width: 760px) {
  .typing-top {
    align-items: flex-start;
    flex-direction: column;
  }

  .typing-card {
    padding: 20px;
  }

  .answer-row {
    flex-direction: column;
    align-items: stretch;
  }

  .typing-tips {
    grid-template-columns: 1fr;
  }
}
</style>
