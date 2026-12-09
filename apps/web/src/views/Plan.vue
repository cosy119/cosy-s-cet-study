<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { store } from '../data'
import { LEVELS, type DailyStat } from '../data/types'

/** 存在 settings 表里的计划配置，键名固定为 studyPlan */
type StudyPlan = {
  level: string
  days: number
  primaryOnly: boolean
  startDate: string
}

const PLAN_KEY = 'studyPlan'

const plan = ref<StudyPlan | null>(null)
const loading = ref(true)
const saving = ref(false)
const error = ref('')

// 向导表单
const draftLevel = ref('CET4')
const draftDays = ref(60)
const draftPrimary = ref(true)

const poolTotal = ref(0)
const learned = ref(0)
const dueToday = ref(0)
const daily = ref<DailyStat[]>([])

const levelOptions = LEVELS

function dateKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function daysBetween(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  const ms = new Date(by, bm - 1, bd).getTime() - new Date(ay, am - 1, ad).getTime()
  return Math.round(ms / 86400000)
}

const today = dateKey(new Date())

const levelLabel = computed(
  () => levelOptions.find((l) => l.key === plan.value?.level)?.label ?? plan.value?.level ?? '',
)

const elapsed = computed(() => {
  if (!plan.value) return 0
  return Math.min(plan.value.days, Math.max(1, daysBetween(plan.value.startDate, today) + 1))
})

const daysLeft = computed(() => {
  if (!plan.value) return 0
  return Math.max(1, plan.value.days - daysBetween(plan.value.startDate, today))
})

const remaining = computed(() => Math.max(0, poolTotal.value - learned.value))

/** 每天要背多少：剩余词数 / 剩余天数，向上取整，并随进度自动重算 */
const dailyNew = computed(() => (remaining.value === 0 ? 0 : Math.ceil(remaining.value / daysLeft.value)))

const progressPct = computed(() =>
  poolTotal.value === 0 ? 0 : Math.min(100, Math.round((learned.value / poolTotal.value) * 100)),
)

const finishDate = computed(() => {
  if (!plan.value || dailyNew.value === 0) return today
  const d = new Date()
  d.setDate(d.getDate() + Math.ceil(remaining.value / dailyNew.value))
  return dateKey(d)
})

/** 日历只覆盖计划已过的天数（至少 14 格，最多 90 格），不铺满整段周期的未来空格 */
const calendar = computed(() => {
  if (!plan.value) return []
  const n = Math.min(90, Math.max(14, elapsed.value))
  const byDate = new Map(daily.value.map((d) => [d.date, d.reviews]))
  const cells: { date: string; reviews: number; level: number }[] = []
  const start = new Date()
  for (let i = 0; i < n; i += 1) {
    const d = new Date(start)
    d.setDate(start.getDate() - (n - 1 - i))
    const key = dateKey(d)
    const reviews = byDate.get(key) ?? 0
    const lv = reviews === 0 ? 0 : reviews < 10 ? 1 : reviews < 30 ? 2 : reviews < 60 ? 3 : 4
    cells.push({ date: key, reviews, level: lv })
  }
  return cells
})

const todayDone = computed(() => daily.value.find((d) => d.date === today)?.reviews ?? 0)
const todayGoal = computed(() => dailyNew.value + dueToday.value)
const todayPct = computed(() =>
  todayGoal.value === 0 ? 0 : Math.min(100, Math.round((todayDone.value / todayGoal.value) * 100)),
)

async function loadCounts() {
  if (!plan.value) return
  const base = {
    level: plan.value.level,
    primary: plan.value.primaryOnly ? 1 : undefined,
  }
  const [all, done, stats] = await Promise.all([
    store.words({ ...base, limit: 1 }),
    store.words({ ...base, status: 'LEARNED', limit: 1 }),
    store.stats(90),
  ])
  poolTotal.value = all.total
  learned.value = done.total
  dueToday.value = stats.dueToday
  daily.value = stats.daily
}

async function createPlan() {
  saving.value = true
  try {
    const next: StudyPlan = {
      level: draftLevel.value,
      days: draftDays.value,
      primaryOnly: draftPrimary.value,
      startDate: today,
    }
    await store.setSetting(PLAN_KEY, JSON.stringify(next))
    plan.value = next
    await loadCounts()
    ElMessage.success('计划已生成')
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    saving.value = false
  }
}

async function clearPlan() {
  try {
    await store.setSetting(PLAN_KEY, '')
    plan.value = null
    poolTotal.value = 0
    learned.value = 0
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  }
}

function editPlan() {
  if (!plan.value) return
  draftLevel.value = plan.value.level
  draftDays.value = plan.value.days
  draftPrimary.value = plan.value.primaryOnly
  plan.value = null
}

onMounted(async () => {
  try {
    const raw = await store.getSetting(PLAN_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as StudyPlan
      if (parsed?.level && parsed?.days) {
        plan.value = parsed
        draftLevel.value = parsed.level
        draftDays.value = parsed.days
        draftPrimary.value = parsed.primaryOnly
        await loadCounts()
      }
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="page">
    <div v-if="loading" class="loading-block">正在读取学习计划…</div>
    <el-empty v-else-if="error" :description="error" />

    <!-- 未配置：向导 -->
    <template v-else-if="!plan">
      <section class="wizard">
        <div class="wizard-head">
          <div class="eyebrow">STUDY PLAN</div>
          <h2>定一个能执行完的计划</h2>
          <p>
            选目标档位和周期，系统按词库实际规模算出每天要背多少词，之后每天按这个数推进。
            中途落后了也不用改设置，剩余词数除以剩余天数会自动重算。
          </p>
        </div>

        <div class="wizard-body">
          <div class="field">
            <label class="field-label">目标档位</label>
            <div class="chip-row">
              <button
                v-for="l in levelOptions"
                :key="l.key"
                type="button"
                class="chip"
                :class="{ active: draftLevel === l.key }"
                @click="draftLevel = l.key"
              >
                {{ l.label }}
              </button>
            </div>
          </div>

          <div class="field">
            <label class="field-label">周期</label>
            <div class="chip-row">
              <button
                v-for="d in [30, 60, 90]"
                :key="d"
                type="button"
                class="chip"
                :class="{ active: draftDays === d }"
                @click="draftDays = d"
              >
                {{ d }} 天
              </button>
            </div>
          </div>

          <div class="field">
            <label class="field-label">计入范围</label>
            <label class="switch-line">
              <input v-model="draftPrimary" type="checkbox" />
              <span>只算本档新增词（排除四级词在托福里的重复计入）</span>
            </label>
          </div>

          <div class="wizard-actions">
            <el-button type="primary" :loading="saving" @click="createPlan">生成计划</el-button>
          </div>
        </div>
      </section>
    </template>

    <!-- 已配置：看板 -->
    <template v-else>
      <section class="plan-hero">
        <div class="hero-main">
          <div class="eyebrow">STUDY PLAN · {{ levelLabel }}</div>
          <h2>
            {{ remaining === 0 ? '目标档位已经全部过了一遍' : `每天 ${dailyNew} 个新词，${daysLeft} 天收尾` }}
          </h2>
          <p class="hero-sub">
            {{ plan.startDate }} 开始 · 共 {{ plan.days }} 天 · 已过 {{ elapsed }} 天
            <template v-if="plan.primaryOnly"> · 只算本档新增词</template>
          </p>
          <div class="hero-actions">
            <router-link to="/study" class="hero-btn">去背今天的词</router-link>
            <button type="button" class="hero-btn ghost" @click="editPlan">调整计划</button>
            <button type="button" class="hero-btn ghost" @click="clearPlan">清除</button>
          </div>
        </div>
        <div class="hero-ring">
          <div class="ring" :style="{ '--pct': progressPct }">
            <span class="ring-num">{{ progressPct }}%</span>
            <span class="ring-label">档位进度</span>
          </div>
        </div>
      </section>

      <div class="metric-row">
        <article class="metric">
          <span class="metric-label">今日新词</span>
          <strong class="metric-num">{{ dailyNew }}</strong>
          <span class="metric-hint">剩余 {{ remaining.toLocaleString() }} / {{ daysLeft }} 天</span>
        </article>
        <article class="metric">
          <span class="metric-label">待复习</span>
          <strong class="metric-num">{{ dueToday }}</strong>
          <span class="metric-hint">全库到期卡片</span>
        </article>
        <article class="metric">
          <span class="metric-label">今日已学</span>
          <strong class="metric-num">{{ todayDone }}</strong>
          <span class="metric-hint">目标 {{ todayGoal }} 张</span>
        </article>
        <article class="metric">
          <span class="metric-label">预计完成</span>
          <strong class="metric-num small">{{ finishDate }}</strong>
          <span class="metric-hint">{{ remaining === 0 ? '已达成' : `还需 ${Math.ceil(remaining / Math.max(1, dailyNew))} 天` }}</span>
        </article>
      </div>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">今日完成度</h3>
            <p class="panel-sub">新词 {{ dailyNew }} + 复习 {{ dueToday }} = {{ todayGoal }} 张</p>
          </div>
          <span class="today-pct">{{ todayPct }}%</span>
        </div>
        <div class="bar">
          <div class="bar-fill" :style="{ width: `${todayPct}%` }" />
        </div>
        <p class="bar-hint">
          <template v-if="todayPct >= 100">今天的目标已经完成了，剩下的时间可以去做精听或阅读。</template>
          <template v-else-if="todayDone === 0">还没开始，去背词卡过一遍今天的队列。</template>
          <template v-else>还差 {{ Math.max(0, todayGoal - todayDone) }} 张，继续。</template>
        </p>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">近 {{ calendar.length }} 天打卡</h3>
            <p class="panel-sub">每格一天，颜色越深复习量越大。</p>
          </div>
        </div>
        <div class="calendar">
          <span
            v-for="c in calendar"
            :key="c.date"
            class="cell"
            :class="[`lv${c.level}`, { today: c.date === today }]"
            :title="`${c.date} · ${c.reviews} 张`"
          />
        </div>
        <div class="legend">
          <span>少</span>
          <i class="cell lv0" /><i class="cell lv1" /><i class="cell lv2" /><i class="cell lv3" /><i class="cell lv4" />
          <span>多</span>
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <h3 class="panel-title">档位规模</h3>
            <p class="panel-sub">{{ levelLabel }}词库实际词数，已学 = 有任何复习记录的词。</p>
          </div>
        </div>
        <div class="scale">
          <div class="scale-item">
            <span class="scale-num">{{ poolTotal.toLocaleString() }}</span>
            <span class="scale-label">档位词数</span>
          </div>
          <div class="scale-item">
            <span class="scale-num">{{ learned.toLocaleString() }}</span>
            <span class="scale-label">已学</span>
          </div>
          <div class="scale-item">
            <span class="scale-num">{{ remaining.toLocaleString() }}</span>
            <span class="scale-label">剩余</span>
          </div>
          <div class="scale-item">
            <span class="scale-num">{{ elapsed }} / {{ plan.days }}</span>
            <span class="scale-label">已过天数</span>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.loading-block {
  padding: 40px;
  color: var(--muted);
  font-size: 12px;
  text-align: center;
}

.eyebrow {
  color: var(--brand);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.12em;
}

/* ---------- 向导 ---------- */
.wizard {
  padding: 26px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
}

.wizard-head h2 {
  margin: 8px 0 0;
  color: var(--text);
  font-size: clamp(20px, 2.4vw, 27px);
  letter-spacing: -0.03em;
}

.wizard-head p {
  max-width: 640px;
  margin: 10px 0 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.85;
}

.wizard-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin-top: 22px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.field-label {
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  padding: 7px 14px;
  color: var(--text-2);
  font-size: 11px;
  font-weight: 700;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.14s ease;
}

.chip:hover {
  border-color: var(--brand);
}

.chip.active {
  color: #fff;
  background: var(--brand);
  border-color: var(--brand);
}

.switch-line {
  display: flex;
  gap: 8px;
  align-items: center;
  color: var(--text-2);
  font-size: 11px;
  line-height: 1.6;
  cursor: pointer;
}

.switch-line input {
  width: 14px;
  height: 14px;
  accent-color: var(--brand);
}

.wizard-actions {
  padding-top: 4px;
}

/* ---------- 看板 ---------- */
.plan-hero {
  display: flex;
  gap: 24px;
  align-items: center;
  justify-content: space-between;
  padding: 24px 26px;
  color: #fff;
  background:
    radial-gradient(circle at 88% 12%, rgba(6, 182, 212, 0.35), transparent 34%),
    linear-gradient(120deg, #0f172a, #312e81 58%, #155e75);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.plan-hero .eyebrow {
  color: #a5b4fc;
}

.hero-main h2 {
  margin: 8px 0 0;
  font-size: clamp(19px, 2.3vw, 26px);
  letter-spacing: -0.03em;
  line-height: 1.25;
}

.hero-sub {
  margin: 8px 0 0;
  color: #c7d2fe;
  font-size: 11px;
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 16px;
}

.hero-btn {
  padding: 7px 14px;
  color: #0f172a;
  font-size: 11px;
  font-weight: 800;
  background: var(--surface);
  border: 1px solid transparent;
  border-radius: 999px;
  cursor: pointer;
  transition: 140ms ease;
}

.hero-btn:hover {
  transform: translateY(-1px);
}

.hero-btn.ghost {
  color: #e0e7ff;
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.22);
}

.hero-ring {
  flex: 0 0 auto;
}

.ring {
  display: grid;
  width: 116px;
  height: 116px;
  background: conic-gradient(#67e8f9 calc(var(--pct) * 1%), rgba(255, 255, 255, 0.16) 0);
  border-radius: 50%;
  place-items: center;
}

.ring::before {
  position: absolute;
  width: 92px;
  height: 92px;
  content: '';
  background: #131c33;
  border-radius: 50%;
}

.ring {
  position: relative;
}

.ring-num,
.ring-label {
  position: relative;
  z-index: 1;
  display: block;
  text-align: center;
}

.ring-num {
  font-size: 21px;
  font-weight: 800;
  letter-spacing: -0.03em;
}

.ring-label {
  margin-top: 2px;
  color: #a5b4fc;
  font-size: 9px;
}

.metric-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.metric {
  padding: 14px 15px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: var(--shadow-sm);
}

.metric-label {
  display: block;
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.06em;
}

.metric-num {
  display: block;
  margin-top: 5px;
  color: var(--text);
  font-size: 25px;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.1;
}

.metric-num.small {
  font-size: 15px;
  letter-spacing: -0.01em;
}

.metric-hint {
  display: block;
  margin-top: 4px;
  color: var(--muted);
  font-size: 9px;
}

.today-pct {
  color: var(--brand);
  font-size: 15px;
  font-weight: 800;
}

.bar {
  height: 8px;
  margin-top: 10px;
  overflow: hidden;
  background: var(--line);
  border-radius: 999px;
}

.bar-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--brand), var(--cyan));
  border-radius: 999px;
  transition: width 0.4s ease;
}

.bar-hint {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.7;
}

.calendar {
  display: grid;
  grid-template-columns: repeat(15, 1fr);
  gap: 4px;
  margin-top: 10px;
}

.cell {
  display: block;
  aspect-ratio: 1;
  background: var(--line);
  border-radius: 3px;
}

.cell.lv1 {
  background: #c7d2fe;
}

.cell.lv2 {
  background: #818cf8;
}

.cell.lv3 {
  background: #4f46e5;
}

.cell.lv4 {
  background: #312e81;
}

.cell.today {
  outline: 2px solid var(--cyan);
  outline-offset: 1px;
}

.legend {
  display: flex;
  gap: 4px;
  align-items: center;
  justify-content: flex-end;
  margin-top: 8px;
  color: var(--muted);
  font-size: 9px;
}

.legend .cell {
  width: 10px;
  height: 10px;
  aspect-ratio: auto;
}

.scale {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-top: 10px;
}

.scale-item {
  padding: 11px;
  text-align: center;
  background: var(--surface-soft);
  border-radius: 11px;
}

.scale-num {
  display: block;
  color: var(--text);
  font-size: 16px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.scale-label {
  display: block;
  margin-top: 3px;
  color: var(--muted);
  font-size: 9px;
}

@media (max-width: 900px) {
  .metric-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .scale {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .calendar {
    grid-template-columns: repeat(10, 1fr);
  }
}

@media (max-width: 720px) {
  .plan-hero {
    flex-direction: column;
    align-items: flex-start;
  }

  .calendar {
    grid-template-columns: repeat(8, 1fr);
  }
}
</style>
