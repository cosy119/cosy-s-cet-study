<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useStudyStore } from '../stores/study'

const study = useStudyStore()
const picked = reactive<Record<number, string>>({})
const submitted = ref(false)

onMounted(() => study.loadQuestions())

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
</script>

<template>
  <div>
    <div class="page-head">
      <div>
        <h1>本地题库</h1>
        <p class="muted">这里只放自制示例题，不内置任何版权真题。</p>
      </div>
      <el-button type="primary" :disabled="submitted" @click="submit">交卷</el-button>
    </div>

    <el-alert
      v-if="submitted && study.lastResult"
      :title="`得分：${study.lastResult.score} / ${study.lastResult.total}`"
      type="success"
      show-icon
      class="mb"
    />

    <el-card v-for="q in study.questions" :key="q.id" shadow="never" class="question">
      <div class="stem">{{ q.id }}. {{ q.stem }}</div>
      <el-radio-group v-model="picked[q.id]" :disabled="submitted">
        <el-radio v-for="(opt, i) in q.options" :key="i" :value="opt" class="option">{{ opt }}</el-radio>
      </el-radio-group>
      <div v-if="submitted" class="answer">答案：{{ q.answer }}</div>
    </el-card>

    <el-empty v-if="!study.questions.length" description="题库为空，可在本地数据库添加题目" />
  </div>
</template>

<style scoped>
.question { margin-bottom: 14px; border-radius: 12px; }
.stem { font-weight: 600; margin-bottom: 12px; }
.option { display: block; margin: 6px 0; }
.answer { color: #10b981; margin-top: 10px; }
.mb { margin-bottom: 16px; }
</style>
