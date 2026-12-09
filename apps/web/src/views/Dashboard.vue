<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import type { EChartsCoreOption } from 'echarts/core'
import BaseChart from '../components/BaseChart.vue'
import SkeletonPage from '../components/SkeletonPage.vue'
import { useStudyStore } from '../stores/study'
import { chartPalette } from '../theme'

const study = useStudyStore()
const router = useRouter()
const dailyGoal = 30

onMounted(() => study.refreshStats().catch(() => {}))

const stats = computed(() => study.stats)
const learned = computed(() => (stats.value?.learning ?? 0) + (stats.value?.mastered ?? 0))
const todayProgress = computed(() =>
  Math.min(100, Math.round(((stats.value?.todayReviews ?? 0) / dailyGoal) * 100)),
)
const remaining = computed(() => Math.max(0, dailyGoal - (stats.value?.todayReviews ?? 0)))
const dueToday = computed(() => stats.value?.dueToday ?? 0)

const metrics = computed(() => [
  {
    label: '词库总量',
    value: (stats.value?.total ?? 0).toLocaleString(),
    note: 'CET4 + CET6 合并去重',
    color: '#4f46e5',
    glow: 'rgba(79, 70, 229, 0.12)',
  },
  {
    label: '已进入学习',
    value: learned.value.toLocaleString(),
    note: `其中已掌握 ${(stats.value?.mastered ?? 0).toLocaleString()}`,
    color: '#0891b2',
    glow: 'rgba(6, 182, 212, 0.13)',
  },
  {
    label: '今日待复习',
    value: dueToday.value.toLocaleString(),
    note: '按 FSRS 到期时间计算',
    color: '#d97706',
    glow: 'rgba(245, 158, 11, 0.15)',
  },
  {
    label: '累计正确率',
    value: `${stats.value?.accuracy ?? 0}%`,
    note: `今日已完成 ${stats.value?.todayReviews ?? 0} 次`,
    color: '#059669',
    glow: 'rgba(16, 185, 129, 0.14)',
  },
])

const trendOption = computed<EChartsCoreOption>(() => {
  const daily = stats.value?.daily ?? []
  // chartPalette 内部读 currentTheme，主题切换时这张图会跟着重算
  const c = chartPalette()
  return {
    grid: { left: 6, right: 10, top: 24, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', backgroundColor: '#101828', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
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
        name: '复习次数',
        type: 'bar',
        barWidth: 10,
        data: daily.map((d) => d.reviews),
        itemStyle: { color: '#c7d2fe', borderRadius: [6, 6, 0, 0] },
      },
      {
        name: '认识',
        type: 'line',
        smooth: true,
        symbol: 'circle',
        symbolSize: 5,
        data: daily.map((d) => d.known),
        lineStyle: { width: 3, color: '#4f46e5' },
        itemStyle: { color: '#4f46e5' },
      },
    ],
  }
})

const resultOption = computed<EChartsCoreOption>(() => {
  const c = chartPalette()
  const mix = stats.value?.resultMix ?? { KNOW: 0, FUZZY: 0, UNKNOWN: 0 }
  const total = mix.KNOW + mix.FUZZY + mix.UNKNOWN
  return {
    tooltip: { trigger: 'item', backgroundColor: '#101828', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
    legend: {
      show: total > 0,
      bottom: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: '#667085', fontSize: 10 },
    },
    series: [
      {
        type: 'pie',
        radius: ['54%', '74%'],
        center: ['50%', '44%'],
        avoidLabelOverlap: true,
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
    grid: { left: 6, right: 16, top: 6, bottom: 0, containLabel: true },
    tooltip: { trigger: 'axis', backgroundColor: '#101828', borderWidth: 0, textStyle: { color: '#fff', fontSize: 11 } },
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
        barWidth: 9,
        itemStyle: { color: '#06b6d4', borderRadius: [0, 6, 6, 0] },
      },
    ],
  }
})

const quickLinks = [
  { path: '/study', icon: '词', title: '背词卡', desc: '翻面记忆，进入 FSRS 队列' },
  { path: '/typing', icon: '打', title: '打字听写', desc: '看词打字或听音拼写' },
  { path: '/review', icon: '错', title: '错词本', desc: '按错误次数优先复习' },
  { path: '/modules', icon: '路', title: '学习路径', desc: '查看综合平台模块地图' },
]
</script>

<template>
  <SkeletonPage v-if="!study.ready && !study.error" variant="hero" />
  <div v-else class="page">
    <section class="hero">
      <div class="hero-copy">
        <span class="hero-kicker">TODAY'S FOCUS</span>
        <h2>今天先完成 {{ dailyGoal }} 次复习</h2>
        <p>
          已完成 {{ stats?.todayReviews ?? 0 }} 次，还剩 {{ remaining }} 次。
          当前有 {{ dueToday.toLocaleString() }} 个词按 FSRS 到期，建议先处理到期词，再做新词。
        </p>
        <div class="hero-actions">
          <el-button type="primary" size="large" @click="router.push('/study')">开始背词</el-button>
          <el-button size="large" @click="router.push('/typing')">打字听写</el-button>
        </div>
      </div>
      <div class="hero-ring" :style="{ '--pct': `${todayProgress}%` }">
        <div class="ring-inner">
          <strong>{{ todayProgress }}%</strong>
          <span>今日目标</span>
        </div>
      </div>
    </section>

    <section class="metric-grid">
      <article
        v-for="item in metrics"
        :key="item.label"
        class="metric-card"
        :style="{ '--metric-color': item.color, '--metric-glow': item.glow }"
      >
        <div class="metric-label">{{ item.label }}</div>
        <div class="metric-value">{{ item.value }}</div>
        <div class="metric-note">{{ item.note }}</div>
      </article>
    </section>

    <section class="chart-grid">
      <article class="chart-card">
        <h3>近 14 天学习趋势</h3>
        <p>柱状为复习次数，折线为认识次数。</p>
        <BaseChart :option="trendOption" height="270px" />
      </article>
      <article class="chart-card">
        <h3>复习结果分布</h3>
        <p>认识、模糊、不认识的比例。</p>
        <BaseChart :option="resultOption" height="270px" />
      </article>
    </section>

    <section class="lower-grid">
      <article class="panel">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">继续学习</h3>
            <p class="panel-sub">从当前最需要的环节进入。</p>
          </div>
          <router-link to="/modules" class="text-link">全部模块</router-link>
        </div>
        <div class="quick-grid">
          <router-link v-for="item in quickLinks" :key="item.path" :to="item.path" class="quick-card">
            <span class="quick-icon">{{ item.icon }}</span>
            <span>
              <strong>{{ item.title }}</strong>
              <small>{{ item.desc }}</small>
            </span>
          </router-link>
        </div>
      </article>

      <article class="panel">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">词库分类</h3>
            <p class="panel-sub">按 CETVocabulary 分类统计，取前 8 类。</p>
          </div>
        </div>
        <BaseChart :option="categoryOption" height="250px" />
      </article>
    </section>
  </div>
</template>

<style scoped>
.hero {
  position: relative;
  display: flex;
  gap: 28px;
  align-items: center;
  justify-content: space-between;
  padding: 28px 30px;
  overflow: hidden;
  color: #fff;
  background:
    radial-gradient(circle at 88% 10%, rgba(6, 182, 212, 0.45), transparent 34%),
    linear-gradient(120deg, #1e1b4b 0%, #312e81 48%, #0e7490 100%);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.hero::before {
  position: absolute;
  top: -90px;
  right: 12%;
  width: 260px;
  height: 260px;
  content: "";
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 50%;
}

.hero::after {
  position: absolute;
  right: -70px;
  bottom: -120px;
  width: 300px;
  height: 300px;
  content: "";
  background: rgba(255, 255, 255, 0.05);
  border-radius: 50%;
}

.hero-copy {
  position: relative;
  z-index: 1;
  max-width: 680px;
}

.hero-kicker {
  color: #a5b4fc;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.18em;
}

.hero h2 {
  margin: 8px 0 0;
  font-size: clamp(25px, 3.2vw, 38px);
  letter-spacing: -0.04em;
  line-height: 1.15;
}

.hero p {
  max-width: 560px;
  margin: 12px 0 0;
  color: #c7d2fe;
  font-size: 12px;
  line-height: 1.8;
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 20px;
}

.hero-actions :deep(.el-button:not(.el-button--primary)) {
  color: #e0e7ff;
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.22);
}

.hero-ring {
  position: relative;
  z-index: 1;
  display: grid;
  flex: 0 0 150px;
  width: 150px;
  height: 150px;
  background: conic-gradient(#67e8f9 var(--pct), rgba(255, 255, 255, 0.16) 0);
  border-radius: 50%;
  place-items: center;
}

.ring-inner {
  display: grid;
  width: 116px;
  height: 116px;
  text-align: center;
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.15);
  border-radius: 50%;
  place-content: center;
}

.ring-inner strong {
  font-size: 28px;
  letter-spacing: -0.04em;
}

.ring-inner span {
  margin-top: 3px;
  color: #a5b4fc;
  font-size: 10px;
}

.lower-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(320px, 0.85fr);
  gap: 16px;
}

.text-link {
  color: var(--brand);
  font-size: 11px;
  font-weight: 700;
}

.quick-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.quick-card {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 13px;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 13px;
  transition: 160ms ease;
}

.quick-card:hover {
  background: var(--surface);
  border-color: #c7d2fe;
  box-shadow: var(--shadow-sm);
  transform: translateY(-1px);
}

.quick-icon {
  display: grid;
  flex: 0 0 30px;
  width: 30px;
  height: 30px;
  color: var(--brand);
  font-size: 11px;
  font-weight: 800;
  background: var(--brand-soft);
  border-radius: 9px;
  place-items: center;
}

.quick-card strong {
  display: block;
  font-size: 12px;
}

.quick-card small {
  display: block;
  margin-top: 3px;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.5;
}

@media (max-width: 1100px) {
  .lower-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 760px) {
  .hero {
    align-items: flex-start;
    flex-direction: column;
    padding: 24px;
  }

  .hero-ring {
    flex-basis: 120px;
    width: 120px;
    height: 120px;
  }

  .ring-inner {
    width: 92px;
    height: 92px;
  }

  .quick-grid {
    grid-template-columns: 1fr;
  }
}
</style>
