<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { store } from '../data'
import { LEVELS, type Word } from '../data/types'
import { splitCollocation } from '../data/library'
import SkeletonPage from '../components/SkeletonPage.vue'

const words = ref<Word[]>([])
const total = ref(0)
const q = ref('')
const level = ref('')
const status = ref('')
const page = ref(1)
const pageSize = 20
const loading = ref(false)
/** 首屏还没拿到数据时铺骨架屏，避免一片空白 */
const firstLoad = ref(true)
const counts = ref<Record<string, number>>({})
const totalWords = ref(0)
const expanded = ref<number | null>(null)
/** 只看该档新增词，避免「雅思」档里全是 and / the 这类基础词 */
const primaryOnly = ref(false)
/** 浏览器模式：雅思/托福分片是否已加载（API 模式恒 true） */
const advLoaded = ref(true)
const advCount = ref(0)
const loadingAdv = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

const levelChips = computed(() => [
  { key: '', label: '全部', short: '全', count: totalWords.value },
  ...LEVELS.map((lv) => ({ key: lv.key, label: lv.label, short: lv.short, count: counts.value[lv.key] ?? 0 })),
])

const currentLevelLabel = computed(() => {
  if (!level.value) return '全部词书'
  return LEVELS.find((lv) => lv.key === level.value)?.label ?? level.value
})

async function load() {
  loading.value = true
  try {
    const res = await store.words({
      q: q.value.trim() || undefined,
      level: level.value || undefined,
      status: status.value || undefined,
      limit: pageSize,
      offset: (page.value - 1) * pageSize,
      primary: primaryOnly.value && level.value ? 1 : undefined,
    })
    words.value = res.items
    total.value = res.total
    // 切到雅思/托福档时 store 会顺手把分片灌进来，这里同步一下状态
    advLoaded.value = (await store.advancedLoaded?.()) ?? true
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    loading.value = false
    firstLoad.value = false
  }
}

async function loadAdvanced() {
  if (!store.loadAdvanced) return
  loadingAdv.value = true
  try {
    await store.loadAdvanced()
    advLoaded.value = (await store.advancedLoaded?.()) ?? true
    await refreshMeta()
    await load()
    ElMessage.success('雅思 / 托福词库已加载')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    loadingAdv.value = false
  }
}

async function refreshMeta() {
  try {
    const meta = await store.meta()
    counts.value = meta.levelCounts ?? {}
    totalWords.value = meta.words
    advCount.value = meta.advancedCount ?? 0
  } catch (e) {
    // 以前这里静默吞掉，档位数量会突然全变成「—」；现在提示一次并保留上一次的值
    ElMessage.warning('词库统计没取到，档位数量暂时不可用，词条列表不受影响')
    if (!Object.keys(counts.value).length) counts.value = {}
  }
}

function scheduleLoad() {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => {
    page.value = 1
    load()
  }, 250)
}

function pickLevel(key: string) {
  level.value = level.value === key ? '' : key
}

function changePage(next: number) {
  page.value = next
  load()
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function pronounce(text: string, lang = 'en-US') {
  if (!('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(text)
  u.lang = lang
  u.rate = 0.9
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

/** 词卡上优先显示英音，退回旧字段 */
function phoneticOf(w: Word) {
  return w.uk || w.phonetic || ''
}

function collocationsOf(w: Word) {
  return (w.collocations ?? []).map(splitCollocation).filter((c) => c.en)
}

function toggle(id: number) {
  expanded.value = expanded.value === id ? null : id
}

watch([q, level, status, primaryOnly], scheduleLoad)

onMounted(async () => {
  await load()
  await refreshMeta()
})
</script>

<template>
  <div class="page">
    <div class="wordbook-toolbar">
      <div class="level-chips">
        <button
          v-for="chip in levelChips"
          :key="chip.key || 'all'"
          type="button"
          class="level-chip"
          :class="{ active: level === chip.key }"
          @click="pickLevel(chip.key)"
        >
          <span class="chip-short">{{ chip.short }}</span>
          <span class="chip-body">
            <span class="chip-label">{{ chip.label }}</span>
            <span class="chip-count">{{ chip.count ? chip.count.toLocaleString() : '—' }}</span>
          </span>
        </button>
      </div>
      <div class="filters">
        <el-input v-model="q" placeholder="搜索单词或释义" clearable class="search-input" />
        <el-checkbox v-model="primaryOnly" :disabled="!level" class="primary-check">
          仅本档新增
        </el-checkbox>
        <el-select v-model="status" placeholder="全部状态" clearable class="filter-select">
          <el-option label="学习中" value="LEARNING" />
          <el-option label="已掌握" value="MASTERED" />
        </el-select>
        <span class="result-count">
          {{ currentLevelLabel }}{{ primaryOnly && level ? ' 新增' : '' }} · {{ total.toLocaleString() }} 词
        </span>
      </div>

      <div v-if="!advLoaded" class="adv-banner">
        <span class="adv-text">
          当前只加载了基础 / 四级 / 六级词库（首屏更轻）。
          <template v-if="advCount">雅思 / 托福独有词还有 {{ advCount.toLocaleString() }} 个未下载。</template>
        </span>
        <el-button size="small" type="primary" :loading="loadingAdv" @click="loadAdvanced">
          加载雅思 / 托福词库
        </el-button>
      </div>
    </div>

    <SkeletonPage v-if="firstLoad && !words.length" variant="grid" :rows="4" :cols="2" />

    <section v-else v-loading="loading" class="word-grid">
      <article v-for="word in words" :key="word.id" class="word-item">
        <div class="word-item-head">
          <div class="word-title">
            <strong>{{ word.word }}</strong>
            <span v-if="phoneticOf(word)" class="phonetic">{{ phoneticOf(word) }}</span>
            <span v-if="word.us && word.us !== word.uk" class="phonetic us">US {{ word.us }}</span>
          </div>
          <div class="head-actions">
            <button class="sound-button" type="button" @click="pronounce(word.word)">英</button>
            <button class="sound-button" type="button" @click="pronounce(word.word, 'en-US')">美</button>
          </div>
        </div>

        <p class="definition">{{ word.definition }}</p>

        <div class="word-meta">
          <div class="tag-row">
            <span v-for="lv in LEVELS.filter((l) => word.tags.includes(l.key))" :key="lv.key" class="level-badge">
              {{ lv.label }}
            </span>
            <el-tag v-if="word.cefr" size="small" type="info">{{ word.cefr }}</el-tag>
            <el-tag v-if="word.topic" size="small" type="success">{{ word.topic }}</el-tag>
          </div>
          <span class="source">{{ word.source }}</span>
        </div>

        <p v-if="word.examples.length" class="example">{{ word.examples[0].en }}</p>
        <p v-if="word.examples.length && word.examples[0].zh" class="example-zh">{{ word.examples[0].zh }}</p>

        <button
          v-if="collocationsOf(word).length || word.tip || (word.syn ?? []).length"
          type="button"
          class="more-toggle"
          @click="toggle(word.id)"
        >
          {{ expanded === word.id ? '收起搭配与辨析' : '搭配 / 辨析 / 近反义' }}
        </button>

        <div v-if="expanded === word.id" class="word-extra">
          <div v-if="collocationsOf(word).length" class="extra-block">
            <h5>常用搭配</h5>
            <ul>
              <li v-for="c in collocationsOf(word)" :key="c.en">
                <span class="col-en">{{ c.en }}</span>
                <span class="col-zh">{{ c.zh }}</span>
              </li>
            </ul>
          </div>
          <div v-if="word.tip" class="extra-block">
            <h5>易混辨析</h5>
            <p class="tip-text">{{ word.tip }}</p>
          </div>
          <div v-if="(word.syn ?? []).length" class="extra-block">
            <h5>近义 / 反义</h5>
            <div class="syn-row">
              <span v-for="s in word.syn" :key="s" class="syn syn-near">{{ s }}</span>
              <span v-for="s in word.ant" :key="s" class="syn syn-anti">{{ s }}</span>
            </div>
          </div>
        </div>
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
  flex-direction: column;
  gap: 12px;
}

.level-chips {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}

.level-chip {
  display: flex;
  gap: 9px;
  align-items: center;
  padding: 10px 12px;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 13px;
  cursor: pointer;
  transition: all 0.16s ease;
}

.level-chip:hover {
  border-color: var(--brand);
  transform: translateY(-1px);
}

.level-chip.active {
  background: var(--brand-soft);
  border-color: var(--brand);
}

.chip-short {
  display: grid;
  flex: 0 0 auto;
  place-items: center;
  width: 28px;
  height: 28px;
  font-size: 12px;
  font-weight: 800;
  color: var(--brand);
  background: var(--brand-soft);
  border-radius: 9px;
}

.level-chip.active .chip-short {
  color: #fff;
  background: var(--brand);
}

.chip-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.chip-label {
  font-size: 12px;
  font-weight: 700;
  color: var(--text);
}

.chip-count {
  font-size: 10px;
  color: var(--muted);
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

.primary-check {
  font-size: 11px;
}

.primary-check :deep(.el-checkbox__label) {
  font-size: 11px;
}

.result-count {
  margin-left: auto;
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
}

.adv-banner {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  padding: 9px 13px;
  background: var(--brand-soft);
  border: 1px dashed var(--brand);
  border-radius: 12px;
}

.adv-text {
  color: var(--text-2);
  font-size: 11px;
  line-height: 1.6;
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
  gap: 10px;
  align-items: flex-start;
  justify-content: space-between;
}

.word-title {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: baseline;
}

.word-title strong {
  font-size: 22px;
  letter-spacing: -0.03em;
}

.phonetic {
  color: var(--muted);
  font-size: 11px;
}

.phonetic.us {
  color: #98a2b3;
}

.head-actions {
  display: flex;
  flex: 0 0 auto;
  gap: 4px;
}

.sound-button {
  width: 24px;
  height: 24px;
  padding: 0;
  color: var(--brand);
  font-size: 10px;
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

.tag-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  align-items: center;
}

.level-badge {
  padding: 2px 7px;
  font-size: 9px;
  font-weight: 800;
  color: var(--brand);
  background: var(--brand-soft);
  border-radius: 999px;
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

.example-zh {
  margin: 3px 0 0;
  color: #98a2b3;
  font-size: 10px;
  line-height: 1.6;
}

.more-toggle {
  padding: 4px 0 0;
  margin-top: 8px;
  font-size: 10px;
  font-weight: 700;
  color: var(--brand);
  background: none;
  border: 0;
  cursor: pointer;
}

.word-extra {
  padding-top: 10px;
  margin-top: 8px;
  border-top: 1px dashed var(--line);
}

.extra-block {
  margin-bottom: 10px;
}

.extra-block h5 {
  margin: 0 0 5px;
  font-size: 10px;
  font-weight: 800;
  color: var(--muted);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.extra-block ul {
  padding: 0;
  margin: 0;
  list-style: none;
}

.extra-block li {
  display: flex;
  gap: 8px;
  padding: 2px 0;
  font-size: 11px;
}

.col-en {
  flex: 0 0 auto;
  font-weight: 600;
  color: var(--text);
}

.col-zh {
  color: var(--muted);
}

.tip-text {
  margin: 0;
  font-size: 11px;
  line-height: 1.7;
  color: var(--text-2);
}

.syn-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.syn {
  padding: 2px 7px;
  font-size: 10px;
  border-radius: 999px;
}

.syn-near {
  color: #0f766e;
  background: #ccfbf1;
}

.syn-anti {
  color: #b42318;
  background: #fee4e2;
}

.pager {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: center;
  color: var(--muted);
  font-size: 11px;
}

@media (max-width: 1000px) {
  .level-chips {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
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

  .result-count {
    width: 100%;
    margin-left: 0;
  }
}

@media (max-width: 520px) {
  .level-chips {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
