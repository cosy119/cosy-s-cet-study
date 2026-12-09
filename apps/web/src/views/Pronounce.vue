<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { loadDict, wordsWithExamples } from '../data/dict'
import { canRecognize, canSpeak, cancelSpeech, recognizeOnce, speak } from '../data/speech'
import { scoreSentence, shuffle, type DiffToken } from '../data/text'
import { useStudyStore } from '../stores/study'
import type { Word } from '../data/types'

type Mode = 'word' | 'sentence'

type Attempt = {
  text: string
  percent: number
  at: string
}

const study = useStudyStore()

const mode = ref<Mode>('word')
const queue = ref<Word[]>([])
const index = ref(0)
const loading = ref(true)
const listening = ref(false)
const recognizing = ref(false)
const recording = ref(false)
const audioUrl = ref('')
const resultText = ref('')
const tokens = ref<DiffToken[]>([])
const percent = ref<number | null>(null)
const attempts = ref<Attempt[]>([])
const micError = ref('')

let recorder: MediaRecorder | null = null
let chunks: Blob[] = []
let stream: MediaStream | null = null

const current = computed(() => queue.value[index.value])
const target = computed(() => {
  if (!current.value) return ''
  return mode.value === 'word' ? current.value.word : current.value.examples[0]?.en ?? current.value.word
})
const speakable = computed(() => canSpeak())
const recognizable = computed(() => canRecognize())

const average = computed(() => {
  if (!attempts.value.length) return null
  return Math.round(attempts.value.reduce((s, a) => s + a.percent, 0) / attempts.value.length)
})

const verdict = computed(() => {
  if (percent.value === null) return { label: '', cls: '' }
  if (percent.value >= 90) return { label: '很接近母语发音', cls: 'ok' }
  if (percent.value >= 70) return { label: '基本听清，个别词需要再练', cls: 'mid' }
  if (percent.value >= 40) return { label: '能辨认，但漏词或发音偏差较多', cls: 'warn' }
  return { label: '识别到的内容和目标差距很大', cls: 'bad' }
})

async function loadQueue() {
  loading.value = true
  try {
    const words = await loadDict()
    const pool = mode.value === 'word'
      ? words.filter((w) => w.word.length >= 4 && w.tags.length > 0)
      : wordsWithExamples(words)
    queue.value = shuffle(pool).slice(0, 30)
  } catch (e) {
    ElMessage.error(e instanceof Error ? e.message : String(e))
  } finally {
    loading.value = false
  }
  index.value = 0
  resetAttempt()
}

function resetAttempt() {
  resultText.value = ''
  tokens.value = []
  percent.value = null
  attempts.value = []
  if (audioUrl.value) {
    URL.revokeObjectURL(audioUrl.value)
    audioUrl.value = ''
  }
}

function playTarget() {
  if (!speakable.value || !target.value) return
  void speak(target.value, { rate: mode.value === 'word' ? 0.85 : 0.9 })
}

function changeMode(value: Mode) {
  if (mode.value === value) return
  mode.value = value
  void loadQueue()
}

function next() {
  if (!queue.value.length) return
  index.value = (index.value + 1) % queue.value.length
  resetAttempt()
}

function prev() {
  if (!queue.value.length) return
  index.value = (index.value - 1 + queue.value.length) % queue.value.length
  resetAttempt()
}

async function startRecording() {
  micError.value = ''
  if (!navigator.mediaDevices?.getUserMedia) {
    micError.value = '当前环境不支持录音（需要 HTTPS 或 localhost）'
    return
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    chunks = []
    recorder = new MediaRecorder(stream)
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'audio/webm' })
      if (audioUrl.value) URL.revokeObjectURL(audioUrl.value)
      audioUrl.value = URL.createObjectURL(blob)
      stream?.getTracks().forEach((t) => t.stop())
      stream = null
    }
    recorder.start()
    recording.value = true
  } catch (e) {
    micError.value = e instanceof Error ? e.message : '麦克风不可用'
  }
}

function stopRecording() {
  if (recorder && recorder.state !== 'inactive') {
    recorder.stop()
  }
  recording.value = false
}

async function scoreByVoice() {
  if (!target.value) return
  recognizing.value = true
  listening.value = true
  try {
    const heard = await recognizeOnce({ lang: 'en-US', timeoutMs: 12000 })
    resultText.value = heard
    const scored = scoreSentence(target.value, heard)
    tokens.value = scored.tokens
    percent.value = scored.percent
    attempts.value = [{ text: heard, percent: scored.percent, at: new Date().toISOString() }, ...attempts.value].slice(0, 6)
    await study.recordWord(current.value.word, scored.percent >= 80 ? 'KNOW' : 'UNKNOWN')
  } catch (e) {
    micError.value = e instanceof Error ? e.message : String(e)
  } finally {
    recognizing.value = false
    listening.value = false
  }
}

function selfRate(level: 'good' | 'ok' | 'bad') {
  const map = { good: 95, ok: 70, bad: 40 }
  const value = map[level]
  percent.value = value
  attempts.value = [
    { text: `自评 ${level === 'good' ? '流畅' : level === 'ok' ? '一般' : '磕巴'}`, percent: value, at: new Date().toISOString() },
    ...attempts.value,
  ].slice(0, 6)
  if (current.value) void study.recordWord(current.value.word, value >= 80 ? 'KNOW' : 'UNKNOWN')
}

function onKeydown(event: KeyboardEvent) {
  const tag = (event.target as HTMLElement | null)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA') return
  if (event.key.toLowerCase() === 'r') {
    event.preventDefault()
    playTarget()
  }
  if (event.key.toLowerCase() === 'n') {
    event.preventDefault()
    next()
  }
}

onMounted(async () => {
  await loadQueue()
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  cancelSpeech()
  stopRecording()
  if (audioUrl.value) URL.revokeObjectURL(audioUrl.value)
})
</script>

<template>
  <div class="page">
    <div class="pron-toolbar">
      <span class="muted">R 听标准音 · N 换一个 · 录音只在本机，不上传</span>
      <div class="mode-switch">
        <button :class="{ active: mode === 'word' }" @click="changeMode('word')">单词跟读</button>
        <button :class="{ active: mode === 'sentence' }" @click="changeMode('sentence')">句子跟读</button>
      </div>
    </div>

    <el-alert
      v-if="!recognizable"
      type="info"
      show-icon
      :closable="false"
      title="当前浏览器不支持语音识别，已切到「录音回放自评」模式"
      description="Chrome / Edge 支持 Web Speech Recognition；Firefox 和部分环境不支持。此时仍可录下自己的跟读、回放对照标准音，然后手动选择自评档位。"
    />

    <section v-if="current" class="pron-card">
      <div class="pron-head">
        <span class="mode-badge">{{ mode === 'word' ? '单词跟读' : '句子跟读' }}</span>
        <span class="pron-meta">{{ current.tags.join(' / ') || '词库' }}</span>
      </div>

      <div class="target-block">
        <div class="target-text">{{ target }}</div>
        <div v-if="mode === 'word'" class="target-phonetic">{{ current.phonetic || '暂无音标' }}</div>
        <div v-else class="target-phonetic">{{ current.word }} · {{ current.definition }}</div>
        <div class="target-actions">
          <button class="play-button" type="button" :disabled="!speakable" @click="playTarget">▶ 听标准发音</button>
          <button class="ghost-button" type="button" @click="next">换一个</button>
        </div>
      </div>

      <div class="record-block">
        <div class="record-row">
          <button
            v-if="!recording"
            class="record-button"
            type="button"
            @click="startRecording"
          >
            ● 开始录音
          </button>
          <button v-else class="record-button recording" type="button" @click="stopRecording">
            ■ 停止录音
          </button>

          <el-button
            v-if="recognizable"
            type="primary"
            :loading="recognizing"
            :disabled="recording"
            @click="scoreByVoice"
          >
            {{ recognizing ? '识别中…' : '跟读并自动评分' }}
          </el-button>
        </div>

        <div v-if="audioUrl" class="playback">
          <span class="playback-label">你的录音</span>
          <audio :src="audioUrl" controls class="audio-el" />
        </div>

        <div v-if="micError" class="mic-error">{{ micError }}</div>

        <div v-if="!recognizable" class="self-rate">
          <span class="self-rate-label">自评这一遍：</span>
          <button @click="selfRate('good')">流畅</button>
          <button @click="selfRate('ok')">一般</button>
          <button @click="selfRate('bad')">磕巴</button>
        </div>
      </div>

      <div v-if="percent !== null" class="score-block">
        <div class="score-head">
          <span>识别命中率</span>
          <strong :class="verdict.cls">{{ percent }}%</strong>
        </div>
        <p class="verdict">{{ verdict.label }}</p>
        <p v-if="resultText" class="heard">识别到的内容：{{ resultText }}</p>
        <p v-if="tokens.length" class="diff-text">
          <span v-for="(t, i) in tokens" :key="i" class="diff-token" :class="t.state">{{ t.text }}</span>
        </p>
        <div class="diff-legend">
          <span><i class="dot hit"></i>命中</span>
          <span><i class="dot miss"></i>漏读</span>
          <span><i class="dot extra"></i>多读 / 误识别</span>
        </div>
      </div>

      <div v-if="attempts.length" class="attempts">
        <div class="attempts-head">
          <h4>本词练习记录</h4>
          <span v-if="average !== null">平均 {{ average }}%</span>
        </div>
        <div class="attempt-list">
          <div v-for="(a, i) in attempts" :key="i" class="attempt-item">
            <span class="attempt-score">{{ a.percent }}%</span>
            <span class="attempt-text">{{ a.text }}</span>
          </div>
        </div>
      </div>

      <div class="pron-nav">
        <el-button size="small" @click="prev">上一个</el-button>
        <el-button size="small" @click="next">下一个</el-button>
      </div>
    </section>

    <el-skeleton v-else :rows="6" animated />

    <section class="pron-tips">
      <article class="panel">
        <h3 class="panel-title">这个评分说明什么</h3>
        <p class="panel-sub">
          评分来自浏览器语音识别把你说的话转成文字，再和目标逐词比对。它衡量的是「能不能被听懂」，
          不是音素级准确度——吞音、连读、重音位置它看不出来。要音素级评分需要本地 Python 服务做强制对齐。
        </p>
      </article>
      <article class="panel">
        <h3 class="panel-title">隐私与降级</h3>
        <p class="panel-sub">
          录音用 MediaRecorder 存在浏览器内存里，刷新即丢，不上传任何服务器。
          Chrome 的语音识别会把音频送到在线语音服务；介意的话就用「录音回放 + 自评」这条路径。
        </p>
      </article>
    </section>
  </div>
</template>

<style scoped>
.pron-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.mode-switch {
  display: inline-flex;
  padding: 4px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: var(--shadow-sm);
}

.mode-switch button {
  padding: 8px 14px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  background: transparent;
  border: 0;
  border-radius: 9px;
  cursor: pointer;
}

.mode-switch button.active {
  color: #fff;
  background: var(--brand);
  box-shadow: 0 6px 14px rgba(79, 70, 229, 0.25);
}

.pron-card {
  width: 100%;
  max-width: 880px;
  padding: 26px;
  margin: 0 auto;
  background:
    radial-gradient(circle at 100% 0%, rgba(6, 182, 212, 0.08), transparent 26%),
    var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
}

.pron-head {
  display: flex;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.mode-badge {
  padding: 5px 9px;
  color: var(--brand);
  font-size: 10px;
  font-weight: 800;
  background: var(--brand-soft);
  border-radius: 999px;
}

.pron-meta {
  color: var(--muted);
  font-size: 11px;
}

.target-block {
  padding: 26px 22px;
  margin: 18px 0 16px;
  text-align: center;
  background: linear-gradient(135deg, #eef2ff, #ecfeff);
  border: 1px solid #c7d2fe;
  border-radius: 16px;
}

.target-text {
  font-size: clamp(24px, 4vw, 36px);
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1.35;
}

.target-phonetic {
  margin-top: 8px;
  color: var(--muted);
  font-size: 12px;
}

.target-actions {
  display: flex;
  gap: 10px;
  justify-content: center;
  margin-top: 16px;
}

.play-button {
  padding: 11px 20px;
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  background: var(--brand);
  border: 0;
  border-radius: 999px;
  box-shadow: 0 10px 22px rgba(79, 70, 229, 0.26);
  cursor: pointer;
}

.play-button:disabled {
  background: #94a3b8;
  box-shadow: none;
  cursor: not-allowed;
}

.ghost-button {
  padding: 10px 18px;
  color: var(--brand);
  font-size: 12px;
  font-weight: 700;
  background: var(--surface);
  border: 1px solid #c7d2fe;
  border-radius: 999px;
  cursor: pointer;
}

.record-block {
  padding: 16px;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 14px;
}

.record-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.record-button {
  padding: 11px 20px;
  color: #fff;
  font-size: 12px;
  font-weight: 800;
  background: var(--red);
  border: 0;
  border-radius: 999px;
  box-shadow: 0 10px 22px rgba(239, 68, 68, 0.24);
  cursor: pointer;
}

.record-button.recording {
  background: #b91c1c;
  animation: pulse 1.4s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.42); }
  50% { box-shadow: 0 0 0 10px rgba(239, 68, 68, 0); }
}

.playback {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  margin-top: 14px;
}

.playback-label {
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.audio-el {
  flex: 1;
  min-width: 220px;
  height: 34px;
}

.mic-error {
  padding: 9px 12px;
  margin-top: 12px;
  color: #b91c1c;
  font-size: 11px;
  line-height: 1.6;
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 10px;
}

.self-rate {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding-top: 14px;
  margin-top: 14px;
  border-top: 1px solid var(--line);
}

.self-rate-label {
  color: var(--muted);
  font-size: 11px;
}

.self-rate button {
  padding: 7px 13px;
  color: var(--text-2);
  font-size: 11px;
  font-weight: 700;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 9px;
  cursor: pointer;
}

.self-rate button:hover {
  color: var(--brand);
  border-color: #c7d2fe;
}

.score-block {
  padding: 16px;
  margin-top: 16px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 14px;
}

.score-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
}

.score-head strong {
  font-size: 20px;
  letter-spacing: -0.03em;
}

.score-head .ok { color: var(--green); }
.score-head .mid { color: var(--cyan); }
.score-head .warn { color: var(--amber); }
.score-head .bad { color: var(--red); }

.verdict {
  margin: 6px 0 0;
  color: var(--text-2);
  font-size: 12px;
}

.heard {
  margin: 8px 0 0;
  color: var(--muted);
  font-size: 11px;
}

.diff-text {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin: 12px 0 0;
  font-size: 14px;
  line-height: 1.9;
}

.diff-token {
  padding: 1px 4px;
  border-radius: 5px;
}

.diff-token.hit {
  color: #065f46;
  background: #d1fae5;
}

.diff-token.miss {
  color: #b45309;
  background: #fef3c7;
  text-decoration: line-through;
}

.diff-token.extra {
  color: #b91c1c;
  background: #fee2e2;
}

.diff-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin-top: 12px;
  color: var(--muted);
  font-size: 10px;
}

.diff-legend span {
  display: inline-flex;
  gap: 5px;
  align-items: center;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.dot.hit { background: #6ee7b7; }
.dot.miss { background: #fcd34d; }
.dot.extra { background: #fca5a5; }

.attempts {
  padding-top: 14px;
  margin-top: 16px;
  border-top: 1px solid var(--line);
}

.attempts-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.attempts-head h4 {
  margin: 0;
  font-size: 12px;
  font-weight: 800;
}

.attempts-head span {
  color: var(--muted);
  font-size: 10px;
}

.attempt-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.attempt-item {
  display: flex;
  gap: 10px;
  align-items: baseline;
  padding: 6px 10px;
  background: var(--surface-soft);
  border-radius: 9px;
}

.attempt-score {
  flex: 0 0 42px;
  color: var(--brand);
  font-size: 11px;
  font-weight: 800;
}

.attempt-text {
  flex: 1;
  overflow: hidden;
  color: var(--muted);
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pron-nav {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  margin-top: 16px;
}

.pron-tips {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  width: 100%;
  max-width: 880px;
  margin: 0 auto;
}

@media (max-width: 760px) {
  .pron-card {
    padding: 18px;
  }

  .pron-tips {
    grid-template-columns: 1fr;
  }
}
</style>
