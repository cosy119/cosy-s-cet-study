<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useStudyStore } from '../stores/study'

const study = useStudyStore()
const busyId = ref<number | null>(null)
const total = computed(() => study.wrongWords.length)

onMounted(() => study.loadWrong())

function pronounce(word: string) {
  if (!('speechSynthesis' in window)) return
  const u = new SpeechSynthesisUtterance(word)
  u.lang = 'en-US'
  u.rate = 0.9
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(u)
}

async function mastered(id: number) {
  busyId.value = id
  try {
    await study.record(id, 'KNOW')
    await study.loadWrong()
    ElMessage.success('已标记为认识')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    busyId.value = null
  }
}
</script>

<template>
  <div class="page">
    <div class="review-toolbar">
      <span class="muted">共 {{ total }} 个错词，优先处理高频错词</span>
      <el-button @click="study.loadWrong()">刷新</el-button>
    </div>

    <section class="review-summary">
      <div class="summary-main">
        <span class="summary-label">当前错词</span>
        <strong>{{ total }}</strong>
        <span class="summary-unit">个</span>
      </div>
      <p>
        错词不是永久标记。连续答对并达到 FSRS 掌握阈值后，会自动从高频错词中淡出。
      </p>
    </section>

    <section v-if="study.wrongWords.length" class="wrong-list">
      <article v-for="word in study.wrongWords" :key="word.id" class="wrong-item">
        <div class="wrong-main">
          <div class="wrong-head">
            <strong>{{ word.word }}</strong>
            <span class="phonetic">{{ word.phonetic || '暂无音标' }}</span>
            <button class="sound-button" type="button" @click="pronounce(word.word)">发音</button>
          </div>
          <p>{{ word.definition }}</p>
          <div class="tag-row">
            <el-tag v-for="tag in word.tags" :key="tag" size="small">{{ tag }}</el-tag>
          </div>
        </div>
        <el-button size="small" type="success" plain :loading="busyId === word.id" @click="mastered(word.id)">
          已掌握
        </el-button>
      </article>
    </section>

    <el-empty v-else description="暂无错词。去背词或打字听写练一组，错词会自动收集到这里。" />
  </div>
</template>

<style scoped>
.review-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.review-summary {
  display: flex;
  gap: 24px;
  align-items: center;
  padding: 20px 22px;
  background:
    radial-gradient(circle at 100% 0%, rgba(245, 158, 11, 0.12), transparent 30%),
    var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.summary-main {
  display: flex;
  gap: 6px;
  align-items: baseline;
  white-space: nowrap;
}

.summary-label {
  color: var(--muted);
  font-size: 11px;
  font-weight: 700;
}

.summary-main strong {
  color: var(--amber);
  font-size: 34px;
  letter-spacing: -0.05em;
}

.summary-unit {
  color: var(--muted);
  font-size: 11px;
}

.review-summary p {
  max-width: 720px;
  margin: 0;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.7;
}

.wrong-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.wrong-item {
  display: flex;
  gap: 14px;
  align-items: flex-start;
  justify-content: space-between;
  padding: 16px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 15px;
  box-shadow: var(--shadow-sm);
}

.wrong-main {
  min-width: 0;
}

.wrong-head {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: baseline;
}

.wrong-head strong {
  font-size: 20px;
  letter-spacing: -0.03em;
}

.phonetic {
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

.wrong-main p {
  margin: 7px 0 10px;
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.7;
}

@media (max-width: 900px) {
  .wrong-list {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 680px) {
  .review-summary {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
  }
}
</style>
