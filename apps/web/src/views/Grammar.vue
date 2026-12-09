<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { LEVEL_LABEL, loadGrammar, type GrammarTopic } from '../data/grammar'

const topics = ref<GrammarTopic[]>([])
const loading = ref(true)
const error = ref('')
const activeId = ref('')
const picked = ref<Record<string, string>>({})
const revealed = ref(false)

const active = computed(() => topics.value.find((t) => t.id === activeId.value) ?? topics.value[0] ?? null)

const totalDrills = computed(() => topics.value.reduce((n, t) => n + t.drills.length, 0))

function keyOf(t: GrammarTopic, i: number) {
  return `${t.id}-${i}`
}

function pick(t: GrammarTopic, i: number, opt: string) {
  picked.value[keyOf(t, i)] = opt
}

function stateOf(t: GrammarTopic, i: number, answer: string): '' | 'right' | 'wrong' {
  const v = picked.value[keyOf(t, i)]
  if (!v) return ''
  if (!revealed.value) return ''
  return v === answer ? 'right' : 'wrong'
}

function switchTopic(id: string) {
  activeId.value = id
  revealed.value = false
  picked.value = {}
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(async () => {
  try {
    topics.value = await loadGrammar()
    activeId.value = topics.value[0]?.id ?? ''
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="page">
    <div v-if="loading" class="loading-block">正在加载语法专题…</div>
    <el-empty v-else-if="error" :description="error" />

    <template v-else>
      <div class="grammar-head">
        <div>
          <h2 class="grammar-title">语法句式专题</h2>
          <p class="grammar-sub">
            {{ topics.length }} 个专题 · {{ totalDrills }} 道练习 · 覆盖四六级写作与翻译的高频语法点
          </p>
        </div>
        <el-button size="small" :type="revealed ? 'default' : 'primary'" @click="revealed = !revealed">
          {{ revealed ? '隐藏答案' : '显示答案' }}
        </el-button>
      </div>

      <div class="grammar-layout">
        <aside class="topic-list">
          <button
            v-for="t in topics"
            :key="t.id"
            type="button"
            class="topic-item"
            :class="{ active: t.id === active?.id }"
            @click="switchTopic(t.id)"
          >
            <span class="topic-name">{{ t.title }}</span>
            <span class="topic-foot">
              <span class="topic-level">{{ LEVEL_LABEL[t.level] ?? t.level }}</span>
              <span class="topic-count">{{ t.drills.length }} 练</span>
            </span>
          </button>
        </aside>

        <main v-if="active" class="topic-main">
          <header class="topic-head">
            <h3>{{ active.title }}</h3>
            <span class="level-badge">{{ LEVEL_LABEL[active.level] ?? active.level }}</span>
          </header>
          <p class="topic-summary">{{ active.summary }}</p>

          <section v-if="active.points.length" class="block">
            <h4 class="block-title">要点</h4>
            <div v-for="(p, i) in active.points" :key="i" class="point">
              <strong class="point-name">{{ p.name }}</strong>
              <p class="point-text">{{ p.text }}</p>
            </div>
          </section>

          <section v-if="active.contrasts.length" class="block">
            <h4 class="block-title">正误对比</h4>
            <div v-for="(c, i) in active.contrasts" :key="i" class="contrast">
              <p class="line wrong"><span class="mark">✗</span>{{ c.wrong }}</p>
              <p class="line right"><span class="mark">✓</span>{{ c.right }}</p>
              <p class="note">{{ c.note }}</p>
            </div>
          </section>

          <section v-if="active.drills.length" class="block">
            <h4 class="block-title">练习</h4>
            <div v-for="(d, i) in active.drills" :key="i" class="drill" :class="stateOf(active, i, d.answer)">
              <p class="drill-stem">{{ i + 1 }}. {{ d.stem }}</p>
              <div class="drill-options">
                <button
                  v-for="(opt, idx) in d.options"
                  :key="idx"
                  type="button"
                  class="drill-option"
                  :class="{
                    picked: picked[keyOf(active, i)] === 'ABCD'[idx],
                    right: revealed && 'ABCD'[idx] === d.answer,
                    wrong: revealed && picked[keyOf(active, i)] === 'ABCD'[idx] && 'ABCD'[idx] !== d.answer,
                  }"
                  @click="pick(active, i, 'ABCD'[idx])"
                >
                  <span class="opt-key">{{ 'ABCD'[idx] }}</span>
                  <span class="opt-text">{{ opt }}</span>
                </button>
              </div>
              <p v-if="revealed" class="drill-explain">
                <strong>答案 {{ d.answer }}</strong> · {{ d.explain }}
              </p>
            </div>
          </section>
        </main>
      </div>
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

.grammar-head {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-start;
  justify-content: space-between;
}

.grammar-title {
  margin: 0;
  color: var(--text);
  font-size: 17px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.grammar-sub {
  margin: 3px 0 0;
  color: var(--muted);
  font-size: 10px;
}

.grammar-layout {
  display: grid;
  grid-template-columns: 250px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
}

.topic-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: var(--shadow-sm);
}

.topic-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 8px 10px;
  text-align: left;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.14s ease;
}

.topic-item:hover {
  background: var(--surface-soft);
}

.topic-item.active {
  background: var(--brand-soft);
  border-color: var(--brand);
}

.topic-name {
  color: var(--text);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.4;
}

.topic-item.active .topic-name {
  color: var(--brand-strong);
}

.topic-foot {
  display: flex;
  gap: 6px;
  align-items: center;
}

.topic-level,
.topic-count {
  padding: 1px 6px;
  color: var(--muted);
  font-size: 9px;
  font-weight: 700;
  background: var(--line);
  border-radius: 999px;
}

.topic-main {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 18px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
  box-shadow: var(--shadow-sm);
}

.topic-head {
  display: flex;
  gap: 10px;
  align-items: center;
}

.topic-head h3 {
  margin: 0;
  color: var(--text);
  font-size: 15px;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.level-badge {
  padding: 2px 8px;
  color: var(--brand);
  font-size: 9px;
  font-weight: 800;
  background: var(--brand-soft);
  border-radius: 999px;
}

.topic-summary {
  padding: 9px 12px;
  margin: 0;
  color: var(--text-2);
  font-size: 11px;
  line-height: 1.8;
  background: var(--surface-soft);
  border-left: 3px solid var(--brand);
  border-radius: 8px;
}

.block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.block-title {
  margin: 0;
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.point {
  padding: 9px 11px;
  background: var(--surface-soft);
  border-radius: 10px;
}

.point-name {
  color: var(--text);
  font-size: 11px;
  font-weight: 800;
}

.point-text {
  margin: 3px 0 0;
  color: var(--text-2);
  font-size: 11px;
  line-height: 1.8;
}

.contrast {
  padding: 9px 11px;
  background: var(--surface-soft);
  border-radius: 10px;
}

.line {
  display: flex;
  gap: 6px;
  margin: 0;
  font-size: 11px;
  line-height: 1.7;
}

.line.wrong {
  color: var(--red);
}

.line.right {
  color: var(--green);
}

.mark {
  flex: 0 0 auto;
  font-weight: 800;
}

.note {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.6;
}

.drill {
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 11px;
}

.drill.right {
  background: rgb(16 185 129 / 5%);
  border-color: rgb(16 185 129 / 35%);
}

.drill.wrong {
  background: rgb(239 68 68 / 5%);
  border-color: rgb(239 68 68 / 32%);
}

.drill-stem {
  margin: 0 0 7px;
  color: var(--text);
  font-size: 11px;
  font-weight: 700;
  line-height: 1.7;
}

.drill-options {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.drill-option {
  display: flex;
  gap: 6px;
  align-items: center;
  padding: 5px 10px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 9px;
  cursor: pointer;
  transition: all 0.12s ease;
}

.drill-option:hover {
  border-color: var(--brand);
}

.drill-option.picked {
  background: var(--brand-soft);
  border-color: var(--brand);
}

.drill-option.right {
  background: rgb(16 185 129 / 10%);
  border-color: rgb(16 185 129 / 45%);
}

.drill-option.wrong {
  background: rgb(239 68 68 / 8%);
  border-color: rgb(239 68 68 / 40%);
}

.opt-key {
  color: var(--brand);
  font-size: 9px;
  font-weight: 800;
}

.drill-option.right .opt-key {
  color: var(--green);
}

.drill-option.wrong .opt-key {
  color: var(--red);
}

.opt-text {
  color: var(--text-2);
  font-size: 11px;
}

.drill-explain {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.7;
}

.drill-explain strong {
  color: var(--brand);
}

@media (max-width: 900px) {
  .grammar-layout {
    grid-template-columns: 1fr;
  }

  .topic-list {
    flex-direction: row;
    flex-wrap: wrap;
  }

  .topic-item {
    flex: 1 0 140px;
  }
}
</style>
