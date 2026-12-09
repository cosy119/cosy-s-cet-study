<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { PHRASE_TYPES, loadPhrases, type Phrase, type PhraseType } from '../data/library'

const items = ref<Phrase[]>([])
const loading = ref(true)
const error = ref('')
const q = ref('')
const type = ref<'ALL' | 'CURATED' | PhraseType>('CURATED')
const page = ref(1)
const pageSize = 24
const speaking = ref<string | null>(null)

const typeTabs = computed(() => {
  const counts: Record<string, number> = { ALL: items.value.length, CURATED: 0 }
  for (const p of items.value) {
    counts[p.type] = (counts[p.type] ?? 0) + 1
    if (p.curated) counts.CURATED += 1
  }
  return [
    { key: 'CURATED' as const, label: '必背精选', desc: '人工整理的四六级高频', count: counts.CURATED },
    { key: 'ALL' as const, label: '全部', desc: '含雅思搭配库', count: counts.ALL },
    ...PHRASE_TYPES.map((t) => ({ key: t.key, label: t.label, desc: t.desc, count: counts[t.key] ?? 0 })),
  ]
})

const filtered = computed(() => {
  const kw = q.value.trim().toLowerCase()
  return items.value.filter((p) => {
    if (type.value === 'CURATED' && !p.curated) return false
    if (type.value !== 'ALL' && type.value !== 'CURATED' && p.type !== type.value) return false
    if (kw && !p.en.toLowerCase().includes(kw) && !p.zh.includes(kw)) return false
    return true
  })
})

const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))
const pageCount = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize)))

const typeLabel = (t: string) => PHRASE_TYPES.find((x) => x.key === t)?.label ?? t

function pronounce(text: string) {
  if (!('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'
  u.rate = 0.85
  speaking.value = text
  u.onend = () => (speaking.value = null)
  u.onerror = () => (speaking.value = null)
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

function changePage(next: number) {
  page.value = Math.min(Math.max(1, next), pageCount.value)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

watch([q, type], () => (page.value = 1))

onMounted(async () => {
  try {
    items.value = await loadPhrases()
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="page">
    <div class="phrase-toolbar">
      <div class="type-tabs">
        <button
          v-for="t in typeTabs"
          :key="t.key"
          type="button"
          class="type-tab"
          :class="{ active: type === t.key }"
          :title="t.desc"
          @click="type = t.key"
        >
          <span class="tab-label">{{ t.label }}</span>
          <span class="tab-count">{{ t.count.toLocaleString() }}</span>
        </button>
      </div>
      <div class="filters">
        <el-input v-model="q" placeholder="搜索短语或中文释义" clearable class="search-input" />
        <span class="result-count">{{ filtered.length.toLocaleString() }} 条</span>
      </div>
    </div>

    <p class="type-hint">
      {{ typeTabs.find((t) => t.key === type)?.desc }}
    </p>

    <div v-if="loading" class="loading-block">正在加载搭配库…</div>
    <el-empty v-else-if="error" :description="error" />

    <section v-else class="phrase-grid">
      <article v-for="p in paged" :key="p.id" class="phrase-card" :class="{ curated: p.curated }">
        <div class="phrase-head">
          <strong>{{ p.en }}</strong>
          <button type="button" class="sound-button" @click="pronounce(p.en)">
            {{ speaking === p.en ? '…' : '读' }}
          </button>
        </div>
        <p class="phrase-zh">{{ p.zh }}</p>
        <p v-if="p.ex" class="phrase-ex">{{ p.ex }}</p>
        <p v-if="p.exZh" class="phrase-ex-zh">{{ p.exZh }}</p>
        <div class="phrase-foot">
          <span class="type-badge">{{ typeLabel(p.type) }}</span>
          <span v-if="p.curated" class="curated-badge">必背</span>
          <span v-else-if="p.from" class="from">来自 {{ p.from }}</span>
        </div>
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
.phrase-toolbar {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.type-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.type-tab {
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

.type-tab:hover {
  border-color: var(--brand);
}

.type-tab.active {
  color: #fff;
  background: var(--brand);
  border-color: var(--brand);
}

.tab-label {
  font-size: 11px;
  font-weight: 700;
}

.tab-count {
  font-size: 9px;
  font-weight: 700;
  color: var(--muted);
}

.type-tab.active .tab-count {
  color: rgb(255 255 255 / 78%);
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.search-input {
  width: 280px;
}

.result-count {
  margin-left: auto;
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
}

.type-hint {
  margin: -4px 0 0;
  color: var(--muted);
  font-size: 10px;
}

.loading-block {
  padding: 40px;
  color: var(--muted);
  font-size: 12px;
  text-align: center;
}

.phrase-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.phrase-card {
  display: flex;
  flex-direction: column;
  padding: 13px 14px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 13px;
  box-shadow: var(--shadow-sm);
}

.phrase-card.curated {
  border-left: 3px solid var(--brand);
}

.phrase-head {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  justify-content: space-between;
}

.phrase-head strong {
  font-size: 15px;
  line-height: 1.35;
  color: var(--text);
  letter-spacing: -0.01em;
}

.sound-button {
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
  padding: 0;
  color: var(--brand);
  font-size: 9px;
  font-weight: 800;
  background: var(--brand-soft);
  border: 0;
  border-radius: 999px;
  cursor: pointer;
}

.sound-button:hover {
  color: #fff;
  background: var(--brand);
}

.phrase-zh {
  margin: 5px 0 0;
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.6;
}

.phrase-ex {
  padding-top: 7px;
  margin: 7px 0 0;
  color: var(--muted);
  font-size: 10px;
  font-style: italic;
  line-height: 1.6;
  border-top: 1px dashed var(--line);
}

.phrase-ex-zh {
  margin: 3px 0 0;
  color: #98a2b3;
  font-size: 10px;
  line-height: 1.6;
}

.phrase-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  margin-top: auto;
  padding-top: 9px;
}

.type-badge {
  padding: 2px 7px;
  font-size: 9px;
  font-weight: 700;
  color: var(--muted);
  background: var(--line);
  border-radius: 999px;
}

.curated-badge {
  padding: 2px 7px;
  font-size: 9px;
  font-weight: 800;
  color: var(--brand);
  background: var(--brand-soft);
  border-radius: 999px;
}

.from {
  overflow: hidden;
  font-size: 9px;
  color: #b0b7c3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pager {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  font-size: 11px;
}

@media (max-width: 1100px) {
  .phrase-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .phrase-grid {
    grid-template-columns: 1fr;
  }

  .search-input {
    width: 100%;
  }

  .result-count {
    width: 100%;
    margin-left: 0;
  }
}
</style>
