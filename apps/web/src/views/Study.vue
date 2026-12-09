<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useStudyStore } from '../stores/study'
import type { ReviewResult, Word } from '../data/types'

const study = useStudyStore()
const queue = ref<Word[]>([])
const index = ref(0)
const show = ref(false)
const busy = ref(false)

const current = computed(() => queue.value[index.value])
const progress = computed(() => (queue.value.length ? Math.round(((index.value + 1) / queue.value.length) * 100) : 0))

async function load() {
  try {
    await study.loadStudy(20)
    queue.value = [...study.studyWords]
    index.value = 0
    show.value = false
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  }
}

function pronounce() {
  if (!current.value) return
  if (!('speechSynthesis' in window)) {
    ElMessage.warning('当前浏览器不支持语音朗读')
    return
  }
  const u = new SpeechSynthesisUtterance(current.value.word)
  u.lang = 'en-US'
  u.rate = 0.9
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

async function grade(result: ReviewResult) {
  if (!current.value || busy.value) return
  if (!show.value) {
    show.value = true
    return
  }

  busy.value = true
  try {
    await study.record(current.value.id, result)
    if (index.value < queue.value.length - 1) {
      index.value += 1
      show.value = false
    } else {
      await load()
    }
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    busy.value = false
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === ' ') {
    event.preventDefault()
    if (!show.value) show.value = true
    return
  }
  if (event.key.toLowerCase() === 'r') {
    pronounce()
    return
  }
  if (!show.value) return
  if (event.key === '1') grade('UNKNOWN')
  if (event.key === '2') grade('FUZZY')
  if (event.key === '3') grade('KNOW')
}

onMounted(async () => {
  await load()
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.speechSynthesis?.cancel()
})
</script>

<template>
  <div class="page">
    <div class="study-toolbar">
      <span class="muted">空格显示释义，R 发音，1 / 2 / 3 选择结果</span>
      <div class="study-progress">
        <span>{{ queue.length ? index + 1 : 0 }} / {{ queue.length }}</span>
        <el-progress :percentage="progress" :show-text="false" color="#4f46e5" :stroke-width="8" />
      </div>
    </div>

    <section v-if="current" class="study-layout">
      <article class="word-card">
        <div class="word-meta">
          <div class="tag-row">
            <el-tag v-for="tag in current.tags" :key="tag" size="small">{{ tag }}</el-tag>
            <el-tag v-if="current.cefr" size="small" type="info">{{ current.cefr }}</el-tag>
          </div>
          <button class="sound-button" type="button" @click="pronounce">发音</button>
        </div>

        <div class="word-main">
          <h2>{{ current.word }}</h2>
          <div class="phonetic">{{ current.phonetic || '暂无音标' }}</div>
        </div>

        <div v-if="show" class="word-detail">
          <div class="definition">{{ current.definition }}</div>
          <p v-if="current.meanings.length" class="meanings">
            {{ current.meanings.map((m) => `${m.pos || ''} ${m.text}`).join(' / ') }}
          </p>
          <div v-if="current.examples.length" class="example-box">
            <div class="example-label">例句</div>
            <p>{{ current.examples[0].en }}</p>
            <span v-if="current.examples[0].zh">{{ current.examples[0].zh }}</span>
          </div>
        </div>

        <div v-if="!show" class="reveal-row">
          <el-button type="primary" size="large" @click="show = true">显示释义</el-button>
          <span class="key-hint">空格显示 / R 发音</span>
        </div>

        <div v-else class="grade-row">
          <el-button type="danger" plain size="large" :loading="busy" @click="grade('UNKNOWN')">
            不认识 <small>1</small>
          </el-button>
          <el-button type="warning" plain size="large" :loading="busy" @click="grade('FUZZY')">
            模糊 <small>2</small>
          </el-button>
          <el-button type="success" plain size="large" :loading="busy" @click="grade('KNOW')">
            认识 <small>3</small>
          </el-button>
        </div>
      </article>

      <aside class="study-side">
        <article class="panel">
          <h3 class="panel-title">本组词</h3>
          <p class="panel-sub">按到期时间和词频排序。</p>
          <div class="queue-list">
            <div v-for="(word, i) in queue" :key="word.id" class="queue-item" :class="{ current: i === index, done: i < index }">
              <span class="queue-index">{{ String(i + 1).padStart(2, '0') }}</span>
              <span>{{ word.word }}</span>
              <small>{{ i < index ? '已完成' : i === index ? '当前' : '' }}</small>
            </div>
          </div>
        </article>

        <article class="panel tip-panel">
          <h3 class="panel-title">记忆建议</h3>
          <p class="panel-sub">
            不要根据“看着眼熟”选择认识。能立刻说出核心释义，再点认识；
            想不起或只记得大概，选模糊或不认识，让 FSRS 提前安排复习。
          </p>
        </article>
      </aside>
    </section>

    <el-empty v-else description="当前没有到期词，可以去打字听写练一组，或稍后再来" />
  </div>
</template>

<style scoped>
.study-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.study-progress {
  width: 200px;
}

.study-progress span {
  display: block;
  margin-bottom: 7px;
  color: var(--muted);
  font-size: 11px;
  text-align: right;
}

.study-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  gap: 18px;
  align-items: start;
}

.word-card {
  position: relative;
  min-height: 520px;
  padding: 28px;
  overflow: hidden;
  background:
    radial-gradient(circle at 100% 0%, rgba(6, 182, 212, 0.1), transparent 28%),
    radial-gradient(circle at 0% 100%, rgba(79, 70, 229, 0.08), transparent 32%),
    var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
}

.word-meta {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.sound-button {
  padding: 6px 10px;
  color: var(--brand);
  font-size: 10px;
  font-weight: 800;
  background: var(--brand-soft);
  border: 0;
  border-radius: 999px;
  cursor: pointer;
}

.word-main {
  padding: 58px 0 34px;
  text-align: center;
}

.word-main h2 {
  margin: 0;
  font-size: clamp(42px, 7vw, 76px);
  font-weight: 800;
  letter-spacing: -0.055em;
  line-height: 1;
}

.phonetic {
  margin-top: 12px;
  color: var(--muted);
  font-size: 13px;
}

.word-detail {
  max-width: 660px;
  padding-top: 20px;
  margin: 0 auto;
  border-top: 1px solid var(--line);
}

.definition {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.6;
}

.meanings {
  margin: 8px 0 0;
  color: var(--text-2);
  font-size: 13px;
  line-height: 1.8;
}

.example-box {
  padding: 14px;
  margin-top: 18px;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 12px;
}

.example-label {
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.12em;
}

.example-box p {
  margin: 6px 0 0;
  color: var(--text-2);
  font-size: 13px;
  font-style: italic;
  line-height: 1.7;
}

.example-box span {
  display: block;
  margin-top: 4px;
  color: var(--muted);
  font-size: 11px;
}

.reveal-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding-top: 28px;
}

.grade-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
  padding-top: 26px;
}

.grade-row small {
  display: inline-grid;
  width: 17px;
  height: 17px;
  margin-left: 5px;
  color: currentColor;
  font-size: 9px;
  background: rgba(255, 255, 255, 0.7);
  border-radius: 50%;
  place-items: center;
}

.key-hint {
  color: #98a2b3;
  font-size: 10px;
}

.study-side {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.queue-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 360px;
  overflow-y: auto;
}

.queue-item {
  display: flex;
  gap: 9px;
  align-items: center;
  padding: 8px 9px;
  color: var(--muted);
  font-size: 11px;
  border-radius: 9px;
}

.queue-item.current {
  color: var(--brand);
  background: var(--brand-soft);
  font-weight: 700;
}

.queue-item.done {
  color: #98a2b3;
  text-decoration: line-through;
}

.queue-index {
  color: #98a2b3;
  font-size: 9px;
}

.queue-item small {
  margin-left: auto;
  font-size: 9px;
}

.tip-panel {
  background: linear-gradient(180deg, #fff, #f8fafc);
}

@media (max-width: 980px) {
  .study-layout {
    grid-template-columns: 1fr;
  }

  .study-side {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 680px) {
  .word-card {
    min-height: 460px;
    padding: 20px;
  }

  .word-main {
    padding: 44px 0 28px;
  }

  .study-progress {
    width: 100%;
  }

  .study-progress span {
    text-align: left;
  }

  .study-side {
    grid-template-columns: 1fr;
  }
}
</style>
