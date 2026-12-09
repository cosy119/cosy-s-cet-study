<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useStudyStore } from '../stores/study'

const study = useStudyStore()
onMounted(() => study.refreshStats().catch(() => {}))

const cards = computed(() => [
  { label: '词库总量', value: study.stats?.total ?? 0, color: '#4f46e5' },
  { label: '学习中', value: study.stats?.learning ?? 0, color: '#f59e0b' },
  { label: '已掌握', value: study.stats?.mastered ?? 0, color: '#10b981' },
  { label: '今日复习', value: study.stats?.todayReviews ?? 0, color: '#06b6d4' },
  { label: '正确率', value: `${study.stats?.accuracy ?? 0}%`, color: '#ef4444' },
])
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <h1>今天也开始积累吧</h1>
        <p class="muted">词库来自开源数据，学习记录只留在你的设备里。</p>
      </div>
      <el-button type="primary" @click="$router.push('/study')">开始背词</el-button>
    </div>

    <div class="card-grid">
      <el-card v-for="c in cards" :key="c.label" class="stat-card" shadow="hover">
        <div class="stat-value" :style="{ color: c.color }">{{ c.value }}</div>
        <div class="stat-label">{{ c.label }}</div>
      </el-card>
    </div>

    <el-card class="mt" shadow="never">
      <template #header>快速入口</template>
      <el-space wrap>
        <el-button @click="$router.push('/review')">查看错词本</el-button>
        <el-button @click="$router.push('/stats')">学习统计</el-button>
        <el-button @click="$router.push('/questions')">自测题库</el-button>
        <el-button @click="$router.push('/settings')">数据来源与备份</el-button>
      </el-space>
    </el-card>
  </div>
</template>

<style scoped>
.mt { margin-top: 18px; }
</style>
