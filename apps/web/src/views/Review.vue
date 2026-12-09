<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useStudyStore } from '../stores/study'

const study = useStudyStore()
const busyId = ref<number | null>(null)

onMounted(() => study.loadWrong())

function pronounce(word: string) {
  if (!('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(word)
  u.lang = 'en-US'
  window.speechSynthesis.speak(u)
}

async function mastered(id: number) {
  busyId.value = id
  try {
    await study.record(id, 'KNOW')
    await study.loadWrong()
    ElMessage.success('已标记为认识')
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <h1>错词本</h1>
        <p class="muted">答错的词会留在这里，直到你重新掌握。</p>
      </div>
      <el-button @click="study.loadWrong()">刷新</el-button>
    </div>

    <el-card shadow="never">
      <el-table :data="study.wrongWords" empty-text="暂无错词，保持住！">
        <el-table-column prop="word" label="单词" width="180">
          <template #default="{ row }">
            <strong>{{ row.word }}</strong>
            <el-button link type="primary" @click="pronounce(row.word)">🔊</el-button>
          </template>
        </el-table-column>
        <el-table-column prop="definition" label="释义" min-width="240" />
        <el-table-column label="标签" width="160">
          <template #default="{ row }">
            <el-tag v-for="t in row.tags" :key="t" size="small" class="tag">{{ t }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140">
          <template #default="{ row }">
            <el-button size="small" type="success" :loading="busyId === row.id" @click="mastered(row.id)">已掌握</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<style scoped>
.tag { margin-right: 4px; }
</style>
