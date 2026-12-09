<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { loadSentences, type Sentence } from '../data/library'

const items = ref<Sentence[]>([])
const loading = ref(true)
const error = ref('')
const q = ref('')
const cefr = ref('')
const topic = ref('')
const page = ref(1)
const pageSize = 20
const speaking = ref<number | null>(null)

const CEFR_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

/** 默认展示顺序：先把四六级水平（B1/B2）的句子排前面，A1/A2 那种短句放后面 */
const CEFR_WEIGHT: Record<string, number> = { B1: 0, B2: 1, C1: 2, C2: 3, A2: 4, A1: 5 }

const cefrChips = computed(() => {
  const counts: Record<string, number> = {}
  for (const s of items.value) if (s.cefr) counts[s.cefr] = (counts[s.cefr] ?? 0) + 1
  return CEFR_ORDER.filter((c) => counts[c]).map((c) => ({ key: c, count: counts[c] }))
})

const topics = computed(() => {
  const counts: Record<string, number> = {}
  for (const s of items.value) if (s.topic) counts[s.topic] = (counts[s.topic] ?? 0) + 1
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([key, count]) => ({ key, count }))
})

const filtered = computed(() => {
  const kw = q.value.trim().toLowerCase()
  const rows = items.value.filter((s) => {
    if (cefr.value && s.cefr !== cefr.value) return false
    if (topic.value && s.topic !== topic.value) return false
    if (kw && !s.en.toLowerCase().includes(kw) && !s.zh.includes(kw)) return false
    return true
  })
  if (cefr.value) return rows
  return [...rows].sort(
    (a, b) => (CEFR_WEIGHT[a.cefr ?? ''] ?? 6) - (CEFR_WEIGHT[b.cefr ?? ''] ?? 6) || a.id - b.id,
  )
})

const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)))

function speak(s: Sentence) {
  if (!('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(s.en)
  u.lang = 'en-US'
  u.rate = 0.88
  speaking.value = s.id
  u.onend = () => (speaking.value = null)
  u.onerror = () => (speaking.value = null)
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

function changePage(next: number) {
  page.value = Math.min(Math.max(1, next), pageCount.value)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

watch([q, cefr, topic], () => (page.value = 1))

onMounted(async () => {
  try {
    items.value = await loadSentences()
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="page">
    <div class="sent-toolbar">
      <div class="chip-rows">
        <div class="chip-row">
          <span class="chip-row-label">难度</span>
          <button
            type="button"
            class="chip"
            :class="{ active: cefr === '' }"
            @click="cefr = ''"
          >
            全部
          </button>
          <button
            v-for="c in cefrChips"
            :key="c.key"
            type="button"
            class="chip"
            :class="{ active: cefr === c.key }"
            @click="cefr = cefr === c.key ? '' : c.key"
          >
            {{ c.key }} <span class="chip-count">{{ c.count.toLocaleString() }}</span>
          </button>
        </div>
        <div class="chip-row">
          <span class="chip-row-label">话题</span>
          <button type="button" class="chip" :class="{ active: topic === '' }" @click="topic = ''">全部</button>
          <button
            v-for="t in topics"
            :key="t.key"
            type="button"
            class="chip"
            :class="{ active: topic === t.key }"
            @click="topic = topic === t.key ? '' : t.key"
          >
            {{ t.key }} <span class="chip-count">{{ t.count.toLocaleString() }}</span>
          </button>
        </div>
      </div>
      <div class="filters">
        <el-input v-model="q" placeholder="搜索句子或译文" clearable class="search-input" />
        <span class="result-count">{{ filtered.length.toLocaleString() }} 句</span>
      </div>
    </div>

    <div v-if="loading" class="loading-block">正在加载好句库…</div>
    <el-empty v-else-if="error" :description="error" />

    <section v-else class="sent-list">
      <article v-for="s in paged" :key="s.id" class="sent-card">
        <div class="sent-head">
          <div class="sent-badges">
            <span v-if="s.cefr" class="cefr-badge">{{ s.cefr }}</span>
            <span v-if="s.topic" class="topic-badge">{{ s.topic }}</span>
            <span class="word-badge">出自 {{ s.word }}</span>
            <span class="word-count">{{ s.words }} 词</span>
          </div>
          <button type="button" class="sound-button" @click="speak(s)">
            {{ speaking === s.id ? '朗读中…' : '朗读' }}
          </button>
        </div>
        <p class="sent-en">{{ s.en }}</p>
        <p class="sent-zh">{{ s.zh }}</p>
      </article>
    </section>

    <div v-if="!loading && !error && filtered.length" class="pager">
      <el-button :disabled="page === 1" @click="changePage(page - 1)">上一页</el-button>
      <span>{{ page }} / {{ pageCount }}</span>
      <el-button :disabled="page >= pageCount" @click="changePage(page + 1)">下一页</el-button>
    </div>
  </div>
</template>

<style scoped>
.sent-toolbar {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.chip-rows {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
}

.chip-row-label {
  flex: 0 0 30px;
  font-size: 10px;
  font-weight: 800;
  color: var(--muted);
}

.chip {
  padding: 4px 10px;
  font-size: 10px;
  font-weight: 700;
  color: var(--text-2);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.chip:hover {
  border-color: var(--brand);
}

.chip.active {
  color: #fff;
  background: var(--brand);
  border-color: var(--brand);
}

.chip-count {
  margin-left: 3px;
  font-size: 9px;
  color: var(--muted);
}

.chip.active .chip-count {
  color: rgb(255 255 255 / 76%);
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.search-input {
  width: 300px;
}

.result-count {
  margin-left: auto;
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
}

.loading-block {
  padding: 40px;
  color: var(--muted);
  font-size: 12px;
  text-align: center;
}

.sent-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sent-card {
  padding: 15px 17px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: var(--shadow-sm);
  transition: border-color 0.15s ease;
}

.sent-card:hover {
  border-color: #c7d2fe;
}

.sent-head {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
}

.sent-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.cefr-badge {
  padding: 2px 7px;
  font-size: 9px;
  font-weight: 800;
  color: #0f766e;
  background: #ccfbf1;
  border-radius: 999px;
}

.topic-badge {
  padding: 2px 7px;
  font-size: 9px;
  font-weight: 700;
  color: var(--brand);
  background: var(--brand-soft);
  border-radius: 999px;
}

.word-badge,
.word-count {
  font-size: 9px;
  color: #b0b7c3;
}

.sound-button {
  flex: 0 0 auto;
  padding: 3px 10px;
  font-size: 9px;
  font-weight: 800;
  color: var(--brand);
  background: var(--brand-soft);
  border: 0;
  border-radius: 999px;
  cursor: pointer;
}

.sound-button:hover {
  color: #fff;
  background: var(--brand);
}

.sent-en {
  margin: 9px 0 0;
  font-size: 15px;
  line-height: 1.7;
  color: var(--text);
  letter-spacing: -0.01em;
}

.sent-zh {
  margin: 5px 0 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--muted);
}

.pager {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  font-size: 11px;
}

@media (max-width: 720px) {
  .search-input {
    width: 100%;
  }

  .result-count {
    width: 100%;
    margin-left: 0;
  }

  .sent-en {
    font-size: 14px;
  }
}
</style>
