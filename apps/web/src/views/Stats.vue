<script setup lang="ts">
import { computed, onMounted } from 'vue'
import type { EChartsCoreOption } from 'echarts/core'
import BaseChart from '../components/BaseChart.vue'
import { useStudyStore } from '../stores/study'
import { chartPalette } from '../theme'

const study = useStudyStore()
onMounted(() => study.refreshStats().catch(() => {}))

const stats = computed(() => study.stats)
const total = computed(() => stats.value?.total || 1)
const learned = computed(() => (stats.value?.learning ?? 0) + (stats.value?.mastered ?? 0))
const masteredPct = computed(() => Math.round(((stats.value?.mastered ?? 0) / total.value) * 100))
const learningPct = computed(() => Math.round(((stats.value?.learning ?? 0) / total.value) * 100))
const unlearnedPct = computed(() => Math.max(0, 100 - masteredPct.value - learningPct.value))

const metrics = computed(() => [
  { label: '词库总量', value: (stats.value?.total ?? 0).toLocaleString(), color: '#4f46e5', glow: 'rgba(79,70,229,.12)' },
  { label: '已掌握', value: (stats.value?.mastered ?? 0).toLocaleString(), color: '#059669', glow: 'rgba(16,185,129,.14)' },
  { label: '学习中', value: (stats.value?.learning ?? 0).toLocaleString(), color: '#d97706', glow: 'rgba(245,158,11,.15)' },
  { label: '今日复习', value: (stats.value?.todayReviews ?? 0).toLocaleString(), color: '#0891b2', glow: 'rgba(6,182,212,.13)' },
])

const trendOption = computed<EChartsCoreOption>(() => {
  const daily = stats.value?.daily ?? []
  const c = chartPalette()
  return {
    grid: { left: 6, right: 10, top: 28, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', backgroundColor: c.tooltipBg, borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
    legend: { top: 0, right: 0, icon: 'circle', itemWidth: 8, itemHeight: 8, textStyle: { color: c.label, fontSize: 10 } },
    xAxis: {
      type: 'category',
      data: daily.map((d) => d.date.slice(5)),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: c.axis } },
      axisLabel: { color: c.label, fontSize: 10 },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: c.split } },
      axisLabel: { color: c.label, fontSize: 10 },
    },
    series: [
      {
        name: '认识',
        type: 'bar',
        stack: 'result',
        barWidth: 12,
        data: daily.map((d) => d.known),
        itemStyle: { color: '#10b981', borderRadius: [0, 0, 0, 0] },
      },
      {
        name: '模糊',
        type: 'bar',
        stack: 'result',
        data: daily.map((d) => d.fuzzy),
        itemStyle: { color: '#f59e0b' },
      },
      {
        name: '不认识',
        type: 'bar',
        stack: 'result',
        data: daily.map((d) => d.unknown),
        itemStyle: { color: '#ef4444', borderRadius: [5, 5, 0, 0] },
      },
    ],
  }
})

const resultOption = computed<EChartsCoreOption>(() => {
  const c = chartPalette()
  const mix = stats.value?.resultMix ?? { KNOW: 0, FUZZY: 0, UNKNOWN: 0 }
  const total = mix.KNOW + mix.FUZZY + mix.UNKNOWN
  return {
    tooltip: { trigger: 'item', backgroundColor: c.tooltipBg, borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
    legend: {
      show: total > 0,
      bottom: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: c.label, fontSize: 10 },
    },
    series: [
      {
        type: 'pie',
        radius: ['52%', '74%'],
        center: ['50%', '44%'],
        label: {
          show: total === 0,
          position: 'center',
          formatter: '暂无记录',
          color: c.label,
          fontSize: 11,
        },
        labelLine: { show: false },
        itemStyle: { borderColor: c.pieBorder, borderWidth: 3 },
        data: total
          ? [
              { value: mix.KNOW, name: '认识', itemStyle: { color: '#10b981' } },
              { value: mix.FUZZY, name: '模糊', itemStyle: { color: '#f59e0b' } },
              { value: mix.UNKNOWN, name: '不认识', itemStyle: { color: '#ef4444' } },
            ]
          : [{ value: 1, name: '暂无记录', itemStyle: { color: c.empty } }],
      },
    ],
  }
})

const categoryOption = computed<EChartsCoreOption>(() => {
  const c = chartPalette()
  const categories = [...(stats.value?.categories ?? [])].reverse()
  return {
    grid: { left: 6, right: 18, top: 6, bottom: 0, containLabel: true },
    tooltip: { trigger: 'axis', backgroundColor: c.tooltipBg, borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
    xAxis: {
      type: 'value',
      splitLine: { lineStyle: { color: c.split } },
      axisLabel: { color: c.label, fontSize: 10 },
    },
    yAxis: {
      type: 'category',
      data: categories.map((item) => item.name),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { color: c.label, fontSize: 10 },
    },
    series: [
      {
        type: 'bar',
        data: categories.map((item) => item.count),
        barWidth: 10,
        itemStyle: { color: '#06b6d4', borderRadius: [0, 6, 6, 0] },
      },
    ],
  }
})
</script>

<template>
  <div class="page">
    <div class="page-toolbar">
      <span class="muted">数据来自 {{ study.mode === 'api' ? '本地 SQLite' : '浏览器 IndexedDB' }}</span>
      <el-button @click="study.refreshStats()">刷新数据</el-button>
    </div>

    <section class="metric-grid">
      <article
        v-for="item in metrics"
        :key="item.label"
        class="metric-card"
        :style="{ '--metric-color': item.color, '--metric-glow': item.glow }"
      >
        <div class="metric-label">{{ item.label }}</div>
        <div class="metric-value">{{ item.value }}</div>
      </article>
    </section>

    <section class="chart-grid">
      <article class="chart-card">
        <h3>14 天复习结果</h3>
        <p>按认识、模糊、不认识堆叠，观察正确率变化。</p>
        <BaseChart :option="trendOption" height="300px" />
      </article>
      <article class="chart-card">
        <h3>累计结果分布</h3>
        <p>结果比例会直接影响 FSRS 的复习间隔。</p>
        <BaseChart :option="resultOption" height="300px" />
      </article>
    </section>

    <section class="detail-grid">
      <article class="panel">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">掌握进度</h3>
            <p class="panel-sub">已学习 {{ learned }} / {{ stats?.total ?? 0 }} 词。</p>
          </div>
        </div>
        <div class="progress-list">
          <div class="progress-row">
            <div class="progress-meta"><span>已掌握</span><strong>{{ masteredPct }}%</strong></div>
            <el-progress :percentage="masteredPct" :show-text="false" color="#10b981" :stroke-width="9" />
          </div>
          <div class="progress-row">
            <div class="progress-meta"><span>学习中</span><strong>{{ learningPct }}%</strong></div>
            <el-progress :percentage="learningPct" :show-text="false" color="#f59e0b" :stroke-width="9" />
          </div>
          <div class="progress-row">
            <div class="progress-meta"><span>未学习</span><strong>{{ unlearnedPct }}%</strong></div>
            <el-progress :percentage="unlearnedPct" :show-text="false" color="#cbd5e1" :stroke-width="9" />
          </div>
        </div>
        <div class="insight">
          <span class="insight-label">当前建议</span>
          <p>
            今日有 {{ stats?.dueToday ?? 0 }} 个到期词。先清到期词，再用打字听写巩固错词，
            比单纯重复翻卡更有效。
          </p>
        </div>
      </article>

      <article class="panel">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">词库分类</h3>
            <p class="panel-sub">分类来自 CETVocabulary，补充词归入未分类。</p>
          </div>
        </div>
        <BaseChart :option="categoryOption" height="300px" />
      </article>
    </section>
  </div>
</template>

<style scoped>
.page-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.detail-grid {
  display: grid;
  grid-template-columns: minmax(320px, 0.8fr) minmax(0, 1.2fr);
  gap: 16px;
}

.progress-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.progress-meta {
  display: flex;
  justify-content: space-between;
  margin-bottom: 7px;
  color: var(--text-2);
  font-size: 12px;
}

.progress-meta strong {
  color: var(--text);
}

.insight {
  padding: 14px;
  margin-top: 20px;
  background: var(--brand-soft);
  border: 1px solid #e0e7ff;
  border-radius: 12px;
}

.insight-label {
  color: var(--brand);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.1em;
}

.insight p {
  margin: 6px 0 0;
  color: #4338ca;
  font-size: 11px;
  line-height: 1.7;
}

@media (max-width: 1000px) {
  .detail-grid {
    grid-template-columns: 1fr;
  }
}
</style>
