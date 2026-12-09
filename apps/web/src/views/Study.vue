<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useStudyStore } from '../stores/study'
import { LEVELS, type ReviewResult, type Word } from '../data/types'
import { splitCollocation } from '../data/library'
import SkeletonPage from '../components/SkeletonPage.vue'

const study = useStudyStore()
const queue = ref<Word[]>([])
const index = ref(0)
const show = ref(false)
const busy = ref(false)
/** 首次取队列时铺骨架，避免闪一下「没有到期词」的空状态 */
const initialLoading = ref(true)
/** 空字符串表示全库；可多选，存成 CET4,CET6 这样的逗号串 */
const levels = ref<string[]>([])
const counts = ref<Record<string, number>>({})

const current = computed(() => queue.value[index.value])
const progress = computed(() => (queue.value.length ? Math.round(((index.value + 1) / queue.value.length) * 100) : 0))
const dueCount = computed(() => queue.value.filter((w) => w.isNew === false).length)
const freshCount = computed(() => queue.value.filter((w) => w.isNew !== false).length)

async function load() {
  try {
    await study.loadStudy(20, levels.value.join(',') || undefined)
    queue.value = [...study.studyWords]
    index.value = 0
    show.value = false
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    initialLoading.value = false
  }
}

function levelLabel(key: string) {
  return LEVELS.find((l) => l.key === key)?.label ?? key
}

function collocationsOf(w: Word) {
  return (w.collocations ?? []).map(splitCollocation).filter((c) => c.en)
}

/** '' 表示清空选择回到全库，其余为多选切换 */
async function pickLevel(key: string) {
  if (!key) levels.value = []
  else if (levels.value.includes(key)) levels.value = levels.value.filter((l) => l !== key)
  else levels.value = [...levels.value, key]
  await load()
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
  counts.value = study.meta?.levelCounts ?? {}
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  window.speechSynthesis?.cancel()
})
</script>

<template>
  <div class="page">
    <div class="level-bar">
      <button type="button" class="level-chip" :class="{ active: !levels.length }" @click="pickLevel('')">全库</button>
      <button
        v-for="lv in LEVELS"
        :key="lv.key"
        type="button"
        class="level-chip"
        :class="{ active: levels.includes(lv.key) }"
        @click="pickLevel(lv.key)"
      >
        {{ lv.label }}
        <span v-if="counts[lv.key]" class="level-count">{{ counts[lv.key].toLocaleString() }}</span>
      </button>
      <span class="level-hint">选中的档位一起排复习队列</span>
    </div>

    <div class="study-toolbar">
      <span class="muted">空格显示释义，R 发音，1 / 2 / 3 选择结果</span>
      <span v-if="queue.length" class="queue-mix">
        本组 {{ queue.length }} 词 · 复习 {{ dueCount }} · 新词 {{ freshCount }}
      </span>
      <div class="study-progress">
        <span>{{ queue.length ? index + 1 : 0 }} / {{ queue.length }}</span>
        <el-progress :percentage="progress" :show-text="false" color="#4f46e5" :stroke-width="8" />
      </div>
    </div>

    <SkeletonPage v-if="initialLoading" variant="grid" :rows="2" :cols="1" />

    <section v-else-if="current" class="study-layout">
      <article class="word-card">
        <div class="word-meta">
          <div class="tag-row">
            <span class="queue-kind" :class="current.isNew === false ? 'due' : 'new'">
              {{ current.isNew === false ? '到期复习' : '新词' }}
            </span>
            <span v-for="tag in current.tags" :key="tag" class="level-badge">{{ levelLabel(tag) }}</span>
            <el-tag v-if="current.cefr" size="small" type="info">{{ current.cefr }}</el-tag>
          </div>
          <button class="sound-button" type="button" @click="pronounce">发音</button>
        </div>

        <div class="word-main">
          <h2>{{ current.word }}</h2>
          <div class="phonetic">
            {{ current.uk || current.phonetic || '暂无音标' }}
            <span v-if="current.us && current.us !== current.uk" class="phonetic-us">US {{ current.us }}</span>
          </div>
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
          <div v-if="collocationsOf(current).length" class="example-box">
            <div class="example-label">常用搭配</div>
            <p v-for="c in collocationsOf(current)" :key="c.en" class="col-line">
              <strong>{{ c.en }}</strong>
              <span>{{ c.zh }}</span>
            </p>
          </div>
          <p v-if="current.tip" class="tip-text">{{ current.tip }}</p>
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
          <p class="panel-sub">先排到期复习词，再按词频补新词。</p>
          <div class="queue-list">
            <div v-for="(word, i) in queue" :key="word.id" class="queue-item" :class="{ current: i === index, done: i < index }">
              <span class="queue-index">{{ String(i + 1).padStart(2, '0') }}</span>
              <span class="queue-word">{{ word.word }}</span>
              <span class="queue-kind-dot" :class="word.isNew === false ? 'due' : 'new'" :title="word.isNew === false ? '到期复习' : '新词'">
                {{ word.isNew === false ? '复' : '新' }}
              </span>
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
.level-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.level-chip {
  display: flex;
  gap: 5px;
  align-items: center;
  padding: 5px 11px;
  font-size: 11px;
  font-weight: 700;
  color: var(--text-2);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.level-chip:hover {
  border-color: var(--brand);
}

.level-chip.active {
  color: #fff;
  background: var(--brand);
  border-color: var(--brand);
}

.level-count {
  font-size: 9px;
  color: var(--muted);
}

.level-chip.active .level-count {
  color: rgb(255 255 255 / 76%);
}

.level-hint {
  margin-left: 4px;
  font-size: 10px;
  color: var(--muted);
}

.level-badge {
  padding: 2px 7px;
  font-size: 9px;
  font-weight: 800;
  color: var(--brand);
  background: var(--brand-soft);
  border-radius: 999px;
}

.queue-kind {
  padding: 2px 8px;
  font-size: 10px;
  font-weight: 800;
  border-radius: 999px;
}

.queue-kind.due {
  color: #b45309;
  background: #fef3c7;
}

.queue-kind.new {
  color: #0f766e;
  background: #ccfbf1;
}

.queue-mix {
  padding: 5px 10px;
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 999px;
}

.queue-kind-dot {
  display: grid;
  flex: 0 0 16px;
  width: 16px;
  height: 16px;
  font-size: 9px;
  font-weight: 800;
  border-radius: 5px;
  place-items: center;
}

.queue-kind-dot.due {
  color: #b45309;
  background: #fef3c7;
}

.queue-kind-dot.new {
  color: #0f766e;
  background: #ccfbf1;
}

.queue-word {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.phonetic-us {
  margin-left: 7px;
  color: #b0b7c3;
}

.col-line {
  display: flex;
  gap: 8px;
  margin: 3px 0;
  font-size: 11px;
}

.col-line strong {
  flex: 0 0 auto;
  color: var(--text);
}

.col-line span {
  color: var(--muted);
}

.tip-text {
  padding: 8px 10px;
  margin: 8px 0 0;
  font-size: 11px;
  line-height: 1.7;
  color: var(--text-2);
  background: var(--brand-soft);
  border-radius: 9px;
}

.study-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 18px;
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
