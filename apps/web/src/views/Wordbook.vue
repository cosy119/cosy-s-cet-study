<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { store } from '../data'
import type { Word } from '../data/types'

const words = ref<Word[]>([])
const total = ref(0)
const q = ref('')
const level = ref('')
const status = ref('')
const page = ref(1)
const pageSize = 20
const loading = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

async function load() {
  loading.value = true
  try {
    const res = await store.words({
      q: q.value.trim() || undefined,
      level: level.value || undefined,
      status: status.value || undefined,
      limit: pageSize,
      offset: (page.value - 1) * pageSize,
    })
    words.value = res.items
    total.value = res.total
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    loading.value = false
  }
}

function scheduleLoad() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    page.value = 1
    load()
  }, 250)
}

function changePage(next: number) {
  page.value = next
  load()
}

function pronounce(word: string) {
  if (!('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(word)
  u.lang = 'en-US'
  u.rate = 0.9
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

watch([q, level, status], scheduleLoad)
onMounted(load)
</script>

<template>
  <div class="page">
    <div class="wordbook-toolbar">
      <div class="filters">
        <el-input v-model="q" placeholder="搜索单词或释义" clearable class="search-input" />
        <el-select v-model="level" placeholder="全部词书" clearable class="filter-select">
          <el-option label="四级 CET4" value="CET4" />
          <el-option label="六级 CET6" value="CET6" />
        </el-select>
        <el-select v-model="status" placeholder="全部状态" clearable class="filter-select">
          <el-option label="学习中" value="LEARNING" />
          <el-option label="已掌握" value="MASTERED" />
        </el-select>
      </div>
      <span class="result-count">共 {{ total.toLocaleString() }} 词</span>
    </div>

    <section v-loading="loading" class="word-grid">
      <article v-for="word in words" :key="word.id" class="word-item">
        <div class="word-item-head">
          <div>
            <strong>{{ word.word }}</strong>
            <span class="phonetic">{{ word.phonetic || '暂无音标' }}</span>
          </div>
          <button class="sound-button" type="button" @click="pronounce(word.word)">发音</button>
        </div>
        <p class="definition">{{ word.definition }}</p>
        <div class="word-meta">
          <div class="tag-row">
            <el-tag v-for="tag in word.tags.slice(0, 4)" :key="tag" size="small">{{ tag }}</el-tag>
            <el-tag v-if="word.cefr" size="small" type="info">{{ word.cefr }}</el-tag>
          </div>
          <span class="source">{{ word.source }}</span>
        </div>
        <p v-if="word.examples.length" class="example">{{ word.examples[0].en }}</p>
      </article>
    </section>

    <el-empty v-if="!loading && !words.length" description="没有匹配的词，换个关键词或筛选条件" />

    <div v-if="total > pageSize" class="pager">
      <el-button :disabled="page === 1" @click="changePage(page - 1)">上一页</el-button>
      <span>{{ page }} / {{ Math.ceil(total / pageSize) }}</span>
      <el-button :disabled="page >= Math.ceil(total / pageSize)" @click="changePage(page + 1)">下一页</el-button>
    </div>
  </div>
</template>

<style scoped>
.wordbook-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.search-input {
  width: 260px;
}

.filter-select {
  width: 130px;
}

.result-count {
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
}

.word-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  min-height: 160px;
}

.word-item {
  padding: 16px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 15px;
  box-shadow: var(--shadow-sm);
}

.word-item-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.word-item-head strong {
  font-size: 22px;
  letter-spacing: -0.03em;
}

.phonetic {
  margin-left: 8px;
  color: var(--muted);
  font-size: 11px;
}

.sound-button {
  padding: 3px 8px;
  color: var(--brand);
  font-size: 9px;
  font-weight: 800;
  background: var(--brand-soft);
  border: 0;
  border-radius: 999px;
  cursor: pointer;
}

.definition {
  margin: 8px 0 10px;
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.7;
}

.word-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

.source {
  color: #98a2b3;
  font-size: 9px;
}

.example {
  padding-top: 9px;
  margin: 9px 0 0;
  color: var(--muted);
  font-size: 10px;
  font-style: italic;
  line-height: 1.6;
  border-top: 1px solid var(--line);
}

.pager {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  font-size: 11px;
}

@media (max-width: 800px) {
  .word-grid {
    grid-template-columns: 1fr;
  }

  .search-input {
    width: 100%;
  }

  .filters {
    width: 100%;
  }

  .filter-select {
    flex: 1;
    width: auto;
  }
}
</style>
