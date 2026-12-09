<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useStudyStore } from '../stores/study'
import type { ReviewResult } from '../data/types'

const study = useStudyStore()
const index = ref(0)
const show = ref(false)
const busy = ref(false)
const current = computed(() => study.studyWords[index.value])

onMounted(() => study.loadStudy(10))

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
  busy.value = true
  try {
    await study.record(current.value.id, result)
    await study.loadStudy(10)
    index.value = 0
    show.value = false
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <h1>背词卡</h1>
        <p class="muted">先回忆，再翻面；答错会自动进错词本。</p>
      </div>
      <el-button :disabled="!current" @click="pronounce">🔊 朗读</el-button>
    </div>

    <el-card v-if="current" class="word-card" shadow="always">
      <div class="word">{{ current.word }}</div>
      <div class="phonetic">{{ current.phonetic || '暂无音标' }}</div>

      <div v-if="show" class="detail">
        <p class="definition">{{ current.definition }}</p>
        <p v-if="current.meanings.length" class="meanings">
          {{ current.meanings.map((m) => `${m.pos || ''} ${m.text}`).join(' / ') }}
        </p>
        <p v-if="current.examples.length" class="example">
          {{ current.examples[0].en }}
          <span v-if="current.examples[0].zh">—— {{ current.examples[0].zh }}</span>
        </p>
        <div class="tags">
          <el-tag v-for="t in current.tags" :key="t" size="small" class="tag">{{ t }}</el-tag>
          <el-tag v-if="current.cefr" size="small" type="info" class="tag">{{ current.cefr }}</el-tag>
        </div>
      </div>

      <el-button v-if="!show" type="primary" size="large" @click="show = true">显示释义</el-button>
      <div v-else class="actions">
        <el-button type="danger" :loading="busy" @click="grade('UNKNOWN')">不认识</el-button>
        <el-button type="warning" :loading="busy" @click="grade('FUZZY')">模糊</el-button>
        <el-button type="success" :loading="busy" @click="grade('KNOW')">认识</el-button>
      </div>
    </el-card>

    <el-empty v-else description="今天的复习任务已完成，稍后再来吧" />
  </div>
</template>

<style scoped>
.word-card { max-width: 720px; margin: 0 auto; text-align: center; padding: 36px 24px; border-radius: 18px; }
.word { font-size: 46px; font-weight: 800; letter-spacing: 1px; }
.phonetic { color: #6b7280; margin-top: 8px; }
.detail { margin: 26px 0; }
.definition { font-size: 20px; font-weight: 600; }
.meanings { color: #4b5563; }
.example { color: #6b7280; font-style: italic; }
.tags { display: flex; gap: 6px; justify-content: center; flex-wrap: wrap; margin-top: 12px; }
.actions { display: flex; gap: 12px; justify-content: center; }
</style>
