<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useStudyStore } from '../stores/study'

const study = useStudyStore()
onMounted(() => study.refreshStats())

const total = computed(() => study.stats?.total || 1)
const masteredPct = computed(() => Math.round(((study.stats?.mastered ?? 0) / total.value) * 100))
const learningPct = computed(() => Math.round(((study.stats?.learning ?? 0) / total.value) * 100))
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <h1>学习统计</h1>
        <p class="muted">掌握度按“认识 / 模糊 / 不认识”自动累积。</p>
      </div>
      <el-button @click="study.refreshStats()">刷新</el-button>
    </div>

    <div class="card-grid">
      <el-card class="stat-card"><div class="stat-value">{{ study.stats?.total ?? 0 }}</div><div class="stat-label">词库总量</div></el-card>
      <el-card class="stat-card"><div class="stat-value">{{ study.stats?.learning ?? 0 }}</div><div class="stat-label">学习中</div></el-card>
      <el-card class="stat-card"><div class="stat-value">{{ study.stats?.mastered ?? 0 }}</div><div class="stat-label">已掌握</div></el-card>
      <el-card class="stat-card"><div class="stat-value">{{ study.stats?.accuracy ?? 0 }}%</div><div class="stat-label">累计正确率</div></el-card>
    </div>

    <el-card class="mt" shadow="never">
      <template #header>掌握进度</template>
      <div class="bar-row">
        <span>学习中</span>
        <el-progress :percentage="learningPct" color="#f59e0b" />
      </div>
      <div class="bar-row">
        <span>已掌握</span>
        <el-progress :percentage="masteredPct" color="#10b981" />
      </div>
      <p class="muted">今日复习 {{ study.stats?.todayReviews ?? 0 }} 次</p>
    </el-card>
  </div>
</template>

<style scoped>
.mt { margin-top: 18px; }
.bar-row { display: grid; grid-template-columns: 80px 1fr; gap: 12px; align-items: center; margin-bottom: 16px; }
</style>
