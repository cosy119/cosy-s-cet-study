<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { store } from '../data'
import { useStudyStore } from '../stores/study'

const study = useStudyStore()
const sources = ref<{ name: string; url: string; license: string; count?: number }[]>([])
const importing = ref(false)

onMounted(async () => {
  const meta = await store.meta()
  sources.value = meta.sources
})

const modeText = computed(() => (study.mode === 'api' ? '本地 API + SQLite' : 'Pages 静态模式'))
const modeDesc = computed(() =>
  study.mode === 'api'
    ? 'Fastify 读写 apps/api/prisma/dev.db；适合完整本地学习与数据库练习。'
    : '浏览器读取 public/data/seed.json，学习记录写入 IndexedDB；适合 GitHub Pages。',
)

function download() {
  store.exportData().then((text) => {
    const blob = new Blob([text], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `cet-study-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  })
}

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  importing.value = true
  try {
    await store.importData(await file.text())
    ElMessage.success('导入完成，刷新页面生效')
  } catch (err) {
    ElMessage.error(err instanceof Error ? err.message : String(err))
  } finally {
    importing.value = false
    input.value = ''
  }
}
</script>

<template>
  <div class="page">
    <section class="settings-grid">
      <article class="mode-panel">
        <span class="mode-label">当前运行模式</span>
        <strong>{{ modeText }}</strong>
        <p>{{ modeDesc }}</p>
        <div class="mode-path">
          {{ study.mode === 'api' ? 'apps/api/prisma/dev.db' : '浏览器 IndexedDB · cet-study' }}
        </div>
      </article>

      <article class="panel">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">数据备份</h3>
            <p class="panel-sub">换设备或重装浏览器前，先导出一份 JSON。</p>
          </div>
        </div>
        <div class="backup-actions">
          <el-button type="primary" @click="download">导出 JSON</el-button>
          <el-upload :show-file-list="false" :auto-upload="false" accept="application/json" :on-change="onFile">
            <el-button :loading="importing">导入 JSON</el-button>
          </el-upload>
        </div>
        <p class="backup-note">
          API 模式下 JSON 仅包含模式说明；完整数据请直接备份 <code>apps/api/prisma/dev.db</code>。
          Pages 模式下 JSON 会包含词库、学习进度、日志和题目。
        </p>
      </article>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <h3 class="panel-title">数据来源与许可证</h3>
          <p class="panel-sub">当前词库由以下开源数据源合并生成，导入时保留来源字段。</p>
        </div>
        <span class="source-count">{{ sources.length }} 个来源</span>
      </div>

      <div class="source-table">
        <div class="source-row source-head">
          <span>来源</span>
          <span>许可证</span>
          <span>词条数</span>
          <span>链接</span>
        </div>
        <div v-for="source in sources" :key="source.name" class="source-row">
          <strong>{{ source.name }}</strong>
          <span class="license-chip">{{ source.license }}</span>
          <span>{{ source.count ?? '-' }}</span>
          <a :href="source.url" target="_blank" rel="noreferrer">查看原始数据</a>
        </div>
      </div>

      <div class="license-notes">
        <p><strong>代码许可：</strong>项目代码使用 MIT；第三方库保留各自许可证。</p>
        <p><strong>数据许可：</strong>CETVocabulary 为 CC BY-NC-SA 4.0，KyleBing 词库为 BSD-3-Clause。</p>
        <p><strong>内容边界：</strong>不内置真题 PDF、答案、听力音频或出版社解析；只支持用户自行导入合法资料。</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.settings-grid {
  display: grid;
  grid-template-columns: minmax(280px, 0.8fr) minmax(0, 1.2fr);
  gap: 16px;
}

.mode-panel {
  padding: 22px;
  color: #fff;
  background:
    radial-gradient(circle at 100% 0%, rgba(6, 182, 212, 0.35), transparent 34%),
    linear-gradient(135deg, #111827, #312e81);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
}

.mode-label {
  color: #a5b4fc;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.12em;
}

.mode-panel strong {
  display: block;
  margin-top: 8px;
  font-size: 22px;
  letter-spacing: -0.04em;
}

.mode-panel p {
  margin: 10px 0 0;
  color: #c7d2fe;
  font-size: 11px;
  line-height: 1.8;
}

.mode-path {
  padding: 9px 10px;
  margin-top: 16px;
  color: #e0e7ff;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 10px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 9px;
}

.backup-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
}

.backup-note {
  margin: 14px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.8;
}

code {
  padding: 2px 5px;
  color: var(--brand);
  background: var(--brand-soft);
  border-radius: 4px;
}

.source-count {
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
}

.source-table {
  overflow-x: auto;
  border: 1px solid var(--line);
  border-radius: 12px;
}

.source-row {
  display: grid;
  grid-template-columns: minmax(190px, 1.2fr) 170px 90px minmax(120px, 1fr);
  gap: 12px;
  align-items: center;
  padding: 11px 13px;
  font-size: 11px;
  border-bottom: 1px solid var(--line);
}

.source-row:last-child {
  border-bottom: 0;
}

.source-head {
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  background: var(--surface-soft);
}

.source-row strong {
  font-size: 11px;
}

.source-row span {
  color: var(--muted);
}

.license-chip {
  display: inline-block;
  width: fit-content;
  padding: 3px 7px;
  color: var(--brand) !important;
  font-size: 9px;
  font-weight: 700;
  background: var(--brand-soft);
  border-radius: 999px;
}

.source-row a {
  color: var(--brand);
  font-size: 10px;
  font-weight: 700;
}

.license-notes {
  display: grid;
  gap: 6px;
  margin-top: 14px;
}

.license-notes p {
  margin: 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.8;
}

.license-notes strong {
  color: var(--text-2);
}

@media (max-width: 900px) {
  .settings-grid {
    grid-template-columns: 1fr;
  }

  .source-row {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
