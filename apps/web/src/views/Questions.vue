<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useStudyStore } from '../stores/study'

const study = useStudyStore()
const picked = reactive<Record<number, string>>({})
const submitted = ref(false)

onMounted(() => study.loadQuestions())

const answeredCount = computed(() => Object.keys(picked).length)
const scoreText = computed(() =>
  study.lastResult ? `${study.lastResult.score} / ${study.lastResult.total}` : `0 / ${study.questions.length}`,
)

async function submit() {
  const answers = Object.entries(picked).map(([id, answer]) => ({
    questionId: Number(id),
    answer,
  }))
  if (!answers.length) {
    ElMessage.warning('至少选择一道题')
    return
  }
  await study.submit(answers)
  submitted.value = true
}

function reset() {
  for (const key of Object.keys(picked)) delete picked[Number(key)]
  submitted.value = false
}
</script>

<template>
  <div class="page">
    <div class="quiz-toolbar">
      <span class="muted">共 {{ study.questions.length }} 道示例题，已作答 {{ answeredCount }} 道</span>
      <div class="head-actions">
        <el-button v-if="submitted" @click="reset">重新作答</el-button>
        <el-button type="primary" :disabled="submitted" @click="submit">交卷</el-button>
      </div>
    </div>

    <section class="quiz-summary">
      <div>
        <span class="summary-label">题目数量</span>
        <strong>{{ study.questions.length }}</strong>
      </div>
      <div>
        <span class="summary-label">已作答</span>
        <strong>{{ answeredCount }}</strong>
      </div>
      <div>
        <span class="summary-label">当前得分</span>
        <strong>{{ scoreText }}</strong>
      </div>
      <p>自建题库，覆盖词汇辨析、固定搭配与语法；交卷后显示正确答案与解析，不含任何版权真题。</p>
    </section>

    <section class="question-list">
      <article v-for="q in study.questions" :key="q.id" class="question-card">
        <div class="question-head">
          <span class="question-index">{{ String(q.id).padStart(2, '0') }}</span>
          <span class="question-type">{{ q.type === 'SINGLE' ? '单选题' : q.type }}</span>
        </div>
        <h3>{{ q.stem }}</h3>
        <el-radio-group v-model="picked[q.id]" :disabled="submitted" class="option-group">
          <el-radio v-for="(opt, i) in q.options" :key="i" :value="opt" class="option">
            <span class="option-letter">{{ String.fromCharCode(65 + i) }}</span>
            <span>{{ opt }}</span>
          </el-radio>
        </el-radio-group>
        <div v-if="submitted" class="answer-line">
          <span>正确答案</span>
          <strong>{{ q.answer }}</strong>
          <span class="your-answer" :class="picked[q.id] === q.answer ? 'ok' : 'bad'">
            {{ picked[q.id] ? `你选了 ${picked[q.id]}` : '未作答' }}
          </span>
        </div>
        <p v-if="submitted && q.explanation" class="explain">{{ q.explanation }}</p>
      </article>
    </section>

    <el-empty v-if="!study.questions.length" description="题库为空，可在本地数据库添加题目" />
  </div>
</template>

<style scoped>
.quiz-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.head-actions {
  display: flex;
  gap: 8px;
}

.quiz-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(110px, 0.45fr)) minmax(240px, 1.6fr);
  gap: 14px;
  align-items: center;
  padding: 16px 18px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.summary-label {
  display: block;
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
}

.quiz-summary strong {
  display: block;
  margin-top: 3px;
  font-size: 22px;
  letter-spacing: -0.04em;
}

.quiz-summary p {
  margin: 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.7;
}

.question-list {
  display: grid;
  gap: 12px;
}

.question-card {
  padding: 20px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.question-head {
  display: flex;
  gap: 8px;
  align-items: center;
}

.question-index {
  display: grid;
  width: 28px;
  height: 28px;
  color: var(--brand);
  font-size: 10px;
  font-weight: 800;
  background: var(--brand-soft);
  border-radius: 9px;
  place-items: center;
}

.question-type {
  color: var(--muted);
  font-size: 10px;
  font-weight: 700;
}

.question-card h3 {
  margin: 12px 0 14px;
  font-size: 15px;
  line-height: 1.7;
}

.option-group {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.option {
  width: 100%;
  padding: 9px 11px;
  margin: 0;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 10px;
}

.option :deep(.el-radio__label) {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  font-size: 12px;
}

.option-letter {
  display: inline-grid;
  width: 20px;
  height: 20px;
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 6px;
  place-items: center;
}

.answer-line {
  display: flex;
  gap: 8px;
  align-items: center;
  padding-top: 12px;
  margin-top: 12px;
  border-top: 1px solid var(--line);
}

.answer-line span {
  color: var(--muted);
  font-size: 10px;
}

.answer-line strong {
  color: var(--green);
  font-size: 12px;
}

.your-answer {
  margin-left: auto;
  padding: 2px 8px;
  font-size: 10px;
  font-weight: 700;
  border-radius: 999px;
}

.your-answer.ok {
  color: #0f766e;
  background: #ccfbf1;
}

.your-answer.bad {
  color: #b42318;
  background: #fee4e2;
}

.explain {
  padding: 9px 11px;
  margin: 10px 0 0;
  color: var(--text-2);
  font-size: 11px;
  line-height: 1.75;
  background: var(--surface-soft);
  border-left: 3px solid var(--brand);
  border-radius: 0 9px 9px 0;
}

@media (max-width: 800px) {
  .quiz-summary {
    grid-template-columns: repeat(2, 1fr);
  }

  .quiz-summary p {
    grid-column: 1 / -1;
  }
}
</style>
