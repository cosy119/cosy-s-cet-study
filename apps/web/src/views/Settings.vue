<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { store } from '../data'
import { useStudyStore } from '../stores/study'

const study = useStudyStore()
const sources = ref<{ name: string; url: string; license: string; count?: number }[]>([])

onMounted(async () => {
  const meta = await store.meta()
  sources.value = meta.sources
})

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
  try {
    await store.importData(await file.text())
    ElMessage.success('导入完成，刷新页面生效')
  } catch (err) {
    ElMessage.error(err instanceof Error ? err.message : String(err))
  } finally {
    input.value = ''
  }
}
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <h1>设置与数据</h1>
        <p class="muted">当前模式：{{ study.mode === 'api' ? '本地 API + SQLite' : 'GitHub Pages 静态模式' }}</p>
      </div>
    </div>

    <el-card shadow="never" class="mb">
      <template #header>数据备份</template>
      <el-space wrap>
        <el-button @click="download">导出 JSON</el-button>
        <el-upload :show-file-list="false" :auto-upload="false" accept="application/json" :on-change="onFile">
          <el-button>导入 JSON</el-button>
        </el-upload>
      </el-space>
      <p v-if="study.mode === 'api'" class="muted">
        API 模式实际数据库文件：<code>apps/api/prisma/dev.db</code>
      </p>
      <p v-else class="muted">Pages 模式数据保存在浏览器 IndexedDB，换设备请手动导出/导入。</p>
    </el-card>

    <el-card shadow="never">
      <template #header>数据来源与许可证</template>
      <el-table :data="sources" empty-text="暂无来源信息">
        <el-table-column prop="name" label="来源" />
        <el-table-column prop="license" label="许可" width="180" />
        <el-table-column prop="count" label="词条数" width="100" />
        <el-table-column label="链接">
          <template #default="{ row }">
            <a :href="row.url" target="_blank" rel="noreferrer">{{ row.url }}</a>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<style scoped>
.mb { margin-bottom: 18px; }
code { background: #f3f4f6; padding: 2px 6px; border-radius: 4px; }
</style>
