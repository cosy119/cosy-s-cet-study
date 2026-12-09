<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { buildWordMap, loadDict, stemCandidates } from '../data/dict'
import {
  cleanWords,
  countEnglishWords,
  findLinkingWords,
  repeatedWords,
  splitSentences,
} from '../data/text'
import type { Word } from '../data/types'
import { WRITING_CATS, loadWriting, type WritingCat, type WritingItem } from '../data/library'

type Template = {
  key: string
  name: string
  tag: string
  outline: { label: string; hint: string }[]
  phrases: { group: string; items: string[] }[]
}

const TEMPLATES: Template[] = [
  {
    key: 'argument',
    name: '议论文（观点论证）',
    tag: 'CET4 / CET6 最常考',
    outline: [
      { label: '第一段 · 引入', hint: '描述现象或争议，末句给出自己的立场。2-3 句即可，不要铺垫太长。' },
      { label: '第二段 · 主论点', hint: '一个理由 + 一个具体例子或数据。主题句放段首，例子跟一句解释。' },
      { label: '第三段 · 补充论点', hint: '换一个角度（个人 / 社会 / 长远影响），避免和第二段同义重复。' },
      { label: '第四段 · 结论', hint: '先让步（承认对立面有道理），再重申立场，最后给一句建议或展望。' },
    ],
    phrases: [
      { group: '开头', items: [
        'In recent years, ___ has become a topic of heated debate.',
        'There is a growing tendency for people to ___.',
        'Opinions vary widely when it comes to ___.',
        'Few issues are as controversial as ___ today.',
      ] },
      { group: '论证', items: [
        'The primary reason for this is that ___.',
        'A case in point is ___.',
        'This is particularly true when ___.',
        'What makes this convincing is that ___.',
      ] },
      { group: '让步转折', items: [
        'Admittedly, there is some truth in the opposite view.',
        'It is true that ___, but this does not mean ___.',
        'While critics argue that ___, the benefits clearly outweigh the costs.',
      ] },
      { group: '结论', items: [
        'Taking all these factors into account, I firmly believe that ___.',
        'It is high time that we took concrete steps to ___.',
        'Only in this way can we ___.',
      ] },
    ],
  },
  {
    key: 'chart',
    name: '图表作文',
    tag: '数据描述 + 原因分析',
    outline: [
      { label: '第一段 · 描述图表', hint: '一句话说清图表主题，再点出最显著的变化或对比，务必带数字。' },
      { label: '第二段 · 分析原因', hint: '给 2 个原因，一个偏个体（观念、收入），一个偏社会（政策、技术）。' },
      { label: '第三段 · 结论预测', hint: '总结趋势，给出合理预测或建议，不要引入新信息。' },
    ],
    phrases: [
      { group: '描述趋势', items: [
        'As is vividly shown in the chart, the number of ___ rose sharply from ___ to ___.',
        'The past decade has witnessed a steady increase in ___.',
        'There was a marked decline in ___ between ___ and ___.',
        'The figure for ___ nearly doubled over the same period.',
      ] },
      { group: '分析原因', items: [
        'Several factors account for this change.',
        'This trend can be attributed largely to ___.',
        'Another factor that cannot be ignored is ___.',
      ] },
      { group: '预测建议', items: [
        'If this trend continues, ___ is likely to ___.',
        'It is therefore advisable that ___.',
        'The figures suggest that more attention should be paid to ___.',
      ] },
    ],
  },
  {
    key: 'letter',
    name: '书信 / 应用文',
    tag: '格式分不能丢',
    outline: [
      { label: '称呼', hint: '知道姓名用 Dear Mr. Wang,；不知道用 Dear Sir or Madam,' },
      { label: '第一段 · 写信目的', hint: '一句话说明身份和目的，不要寒暄三行才开始说正事。' },
      { label: '第二段 · 主体', hint: '按时间或重要性排序，分点写清具体请求或信息。' },
      { label: '第三段 · 结尾', hint: '表达期待回复，一句即可。' },
      { label: '落款', hint: 'Yours sincerely, / Yours faithfully, 然后署名 Li Ming。' },
    ],
    phrases: [
      { group: '目的', items: [
        'I am writing to inquire about ___.',
        'I am writing to express my sincere gratitude for ___.',
        'I am writing to apply for the position of ___.',
        'I would like to draw your attention to ___.',
      ] },
      { group: '主体', items: [
        'To begin with, ___.',
        'In addition, I would appreciate it if you could ___.',
        'I wonder whether it would be possible to ___.',
      ] },
      { group: '结尾', items: [
        'I look forward to hearing from you at your earliest convenience.',
        'Thank you for your time and consideration.',
        'Please feel free to contact me if you need further information.',
      ] },
    ],
  },
]

const DRAFT_KEY = 'cet-study-writing-draft'

const activeKey = ref('argument')
const draft = ref('')

/** 作文万能句库：按段落功能分类，点一下插入光标处 */
const writingItems = ref<WritingItem[]>([])
const writingCat = ref<WritingCat>('OPEN')

/** 模板与万能句分类的默认对应关系，切模板时自动跳到相关分类 */
const TEMPLATE_CAT: Record<string, WritingCat> = {
  argument: 'OPEN',
  chart: 'CHART',
  letter: 'LETTER',
}

const catItems = computed(() => writingItems.value.filter((w) => w.cat === writingCat.value))
const dict = ref<Map<string, Word>>(new Map())
/** 拼写自查用的是全量词库（core + advanced），这里显示实际参与比对的词数 */
const dictSize = computed(() => (dict.value.size || 0).toLocaleString())
const loading = ref(true)
const savedAt = ref('')
const areaEl = ref<{ textarea?: HTMLTextAreaElement } | null>(null)

const template = computed(() => TEMPLATES.find((t) => t.key === activeKey.value) ?? TEMPLATES[0])

watch(activeKey, (key) => {
  const cat = TEMPLATE_CAT[key]
  if (cat) writingCat.value = cat
})

const stats = computed(() => {
  const text = draft.value
  const words = countEnglishWords(text)
  const sentences = splitSentences(text)
  const links = findLinkingWords(text)
  const repeats = repeatedWords(text)
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length
  return {
    words,
    sentences: sentences.length,
    avgLen: sentences.length ? Math.round(words / sentences.length) : 0,
    links,
    repeats,
    paragraphs,
  }
})

/** 可疑拼写：不在词库、长度 ≥ 5、且不是常见形态变化 */
const suspicious = computed(() => {
  if (!dict.value.size || !draft.value) return []
  const out = new Set<string>()
  for (const w of cleanWords(draft.value)) {
    if (w.length < 5) continue
    let found = false
    for (const c of stemCandidates(w)) {
      if (dict.value.has(c)) {
        found = true
        break
      }
    }
    if (!found) out.add(w)
  }
  return [...out].slice(0, 12)
})

const checks = computed(() => {
  const s = stats.value
  const list: { label: string; ok: boolean; detail: string }[] = []
  list.push({
    label: '词数',
    ok: s.words >= 120,
    detail: s.words === 0 ? '还没开始写' : `${s.words} 词${s.words < 120 ? '，低于 CET4 常见的 120 词下限' : ''}`,
  })
  list.push({
    label: '段落',
    ok: s.paragraphs >= 3,
    detail: `${s.paragraphs} 段${s.paragraphs < 3 ? '，建议至少分三段' : ''}`,
  })
  list.push({
    label: '平均句长',
    ok: s.avgLen > 0 && s.avgLen <= 25,
    detail: s.avgLen === 0 ? '还没有完整句子' : `${s.avgLen} 词 / 句${s.avgLen > 25 ? '，句子偏长，拆一拆' : ''}`,
  })
  list.push({
    label: '衔接手段',
    ok: s.links.length >= 3,
    detail: s.links.length ? `用到 ${s.links.length} 个：${s.links.slice(0, 5).join(', ')}` : '还没用连接词',
  })
  list.push({
    label: '重复用词',
    ok: s.repeats.length <= 2,
    detail: s.repeats.length ? s.repeats.slice(0, 3).map((r) => `${r.word}×${r.count}`).join('  ') : '没有明显重复',
  })
  list.push({
    label: '拼写可疑',
    ok: suspicious.value.length === 0,
    detail: suspicious.value.length ? suspicious.value.slice(0, 5).join(', ') : '都在词库中',
  })
  return list
})

const score = computed(() => {
  const passed = checks.value.filter((c) => c.ok).length
  return Math.round((passed / checks.value.length) * 100)
})

function insert(text: string) {
  const el = areaEl.value?.textarea
  if (!el) {
    draft.value += `${draft.value && !draft.value.endsWith(' ') ? ' ' : ''}${text}`
    return
  }
  const start = el.selectionStart ?? draft.value.length
  const end = el.selectionEnd ?? draft.value.length
  const before = draft.value.slice(0, start)
  const after = draft.value.slice(end)
  draft.value = `${before}${text}${after}`
  nextTick(() => {
    el.focus()
    const pos = start + text.length
    el.setSelectionRange(pos, pos)
  })
}

function saveDraft() {
  try {
    localStorage.setItem(DRAFT_KEY, draft.value)
    savedAt.value = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    ElMessage.success('草稿已保存在本机浏览器')
  } catch {
    ElMessage.error('本地存储不可用，草稿没保存成功')
  }
}

function loadDraft() {
  try {
    const saved = localStorage.getItem(DRAFT_KEY)
    if (saved) {
      draft.value = saved
      ElMessage.success('已载入上次草稿')
    } else {
      ElMessage.info('还没有保存过草稿')
    }
  } catch {
    ElMessage.error('本地存储不可用')
  }
}

function clearDraft() {
  draft.value = ''
  try {
    localStorage.removeItem(DRAFT_KEY)
  } catch {
    /* 忽略 */
  }
  savedAt.value = ''
}

watch(draft, () => {
  if (savedAt.value) savedAt.value = ''
})

onMounted(async () => {
  loading.value = true
  loadWriting()
    .then((items) => (writingItems.value = items))
    .catch(() => (writingItems.value = []))
  try {
    const words = await loadDict()
    dict.value = buildWordMap(words)
  } catch {
    /* 词典加载失败只影响拼写检查，不阻塞写作 */
  } finally {
    loading.value = false
  }
  try {
    const saved = localStorage.getItem(DRAFT_KEY)
    if (saved) draft.value = saved
  } catch {
    /* 忽略 */
  }
})
</script>

<template>
  <div class="page">
    <div class="write-toolbar">
      <span class="muted">草稿只存在本机浏览器，不上传；写完可复制到任何地方</span>
      <div class="toolbar-right">
        <el-button size="small" @click="loadDraft">载入草稿</el-button>
        <el-button size="small" type="primary" @click="saveDraft">保存草稿</el-button>
        <el-button size="small" :disabled="!draft" @click="clearDraft">清空</el-button>
      </div>
    </div>

    <section class="template-tabs">
      <button
        v-for="t in TEMPLATES"
        :key="t.key"
        class="template-tab"
        :class="{ active: activeKey === t.key }"
        @click="activeKey = t.key"
      >
        <strong>{{ t.name }}</strong>
        <small>{{ t.tag }}</small>
      </button>
    </section>

    <section class="write-layout">
      <article class="editor-panel">
        <div class="editor-head">
          <h3 class="panel-title">写作区</h3>
          <span class="editor-meta">
            {{ stats.words }} 词 · {{ stats.sentences }} 句 · {{ stats.paragraphs }} 段
            <em v-if="savedAt">已保存 {{ savedAt }}</em>
          </span>
        </div>
        <el-input
          ref="areaEl"
          v-model="draft"
          type="textarea"
          :rows="18"
          resize="none"
          placeholder="在这里写。右侧是结构骨架和实时检查；卡住的时候点下面的句型一键插入。"
          spellcheck="false"
        />
        <div class="editor-foot">
          <span class="score-line">自查得分 <strong>{{ score }}</strong> / 100</span>
          <span class="muted">分数只反映结构完整度，不代表语言质量</span>
        </div>
      </article>

      <aside class="check-panel">
        <div class="panel">
          <h3 class="panel-title">结构骨架</h3>
          <div class="outline-list">
            <div v-for="(o, i) in template.outline" :key="o.label" class="outline-item">
              <span class="outline-no">{{ i + 1 }}</span>
              <div>
                <strong>{{ o.label }}</strong>
                <p>{{ o.hint }}</p>
              </div>
            </div>
          </div>
        </div>

        <div class="panel">
          <h3 class="panel-title">实时自查</h3>
          <div class="check-list">
            <div v-for="c in checks" :key="c.label" class="check-item" :class="c.ok ? 'ok' : 'warn'">
              <span class="check-mark">{{ c.ok ? '✓' : '!' }}</span>
              <div>
                <strong>{{ c.label }}</strong>
                <p>{{ c.detail }}</p>
              </div>
            </div>
          </div>
        </div>


      </aside>
    </section>

    <section class="panel writing-kit">
      <div class="kit-head">
        <div>
          <h3 class="panel-title">作文万能句库</h3>
          <p class="panel-sub">按段落功能分类，点一下插入到光标处；方括号里的内容换成自己的。</p>
        </div>
        <div class="cat-tabs">
          <button
            v-for="c in WRITING_CATS"
            :key="c.key"
            type="button"
            class="cat-tab"
            :class="{ active: writingCat === c.key }"
            :title="c.desc"
            @click="writingCat = c.key"
          >
            {{ c.label }}
            <span class="cat-count">{{ writingItems.filter((w) => w.cat === c.key).length }}</span>
          </button>
        </div>
      </div>
      <p class="cat-desc">{{ WRITING_CATS.find((c) => c.key === writingCat)?.desc }}</p>
      <div class="writing-list">
        <button
          v-for="(item, i) in catItems"
          :key="i"
          type="button"
          class="writing-item"
          @click="insert(item.en)"
        >
          <span class="writing-en">{{ item.en }}</span>
          <span class="writing-zh">{{ item.zh }}</span>
          <span class="writing-fn">{{ item.fn }}</span>
        </button>
      </div>
    </section>

    <section class="panel">
      <h3 class="panel-title">这份自查能做什么、不能做什么</h3>
      <p class="panel-sub">
        能做的：词数、段落、句长、连接词使用、重复词、拼写是否在 {{ dictSize }} 词词库里出现。
        不能做的：语法正确性、搭配地道程度、论证逻辑是否成立。这些需要人看，或者接一个大模型评分服务——
        平台默认不接，避免把你的作文发到第三方。
      </p>
    </section>
  </div>
</template>

<style scoped>
.cat-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.cat-tab {
  padding: 4px 10px;
  font-size: 10px;
  font-weight: 700;
  color: var(--text-2);
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 999px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.cat-tab:hover {
  border-color: var(--brand);
}

.cat-tab.active {
  color: #fff;
  background: var(--brand);
  border-color: var(--brand);
}

.cat-desc {
  margin: 0 0 8px;
  font-size: 10px;
  color: var(--muted);
}

.writing-kit {
  display: flex;
  flex-direction: column;
}

.kit-head {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-start;
  justify-content: space-between;
}

.cat-count {
  margin-left: 3px;
  font-size: 9px;
  color: var(--muted);
}

.cat-tab.active .cat-count {
  color: rgb(255 255 255 / 76%);
}

.writing-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(238px, 1fr));
  gap: 7px;
  max-height: 420px;
  padding-right: 4px;
  overflow-y: auto;
}

.writing-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 10px;
  text-align: left;
  background: var(--surface-2, #f8fafc);
  border: 1px solid var(--line);
  border-radius: 9px;
  cursor: pointer;
  transition: all 0.14s ease;
}

.writing-item:hover {
  background: var(--brand-soft);
  border-color: var(--brand);
}

.writing-en {
  font-size: 11px;
  line-height: 1.55;
  color: var(--text);
}

.writing-zh {
  font-size: 11px;
  line-height: 1.5;
  color: var(--muted);
}

.writing-fn {
  font-size: 10px;
  font-weight: 700;
  color: var(--brand);
}

.write-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
}

.toolbar-right {
  display: flex;
  gap: 8px;
}

.template-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.template-tab {
  padding: 15px;
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  transition: 140ms ease;
}

.template-tab strong {
  display: block;
  font-size: 13px;
}

.template-tab small {
  display: block;
  margin-top: 5px;
  color: var(--muted);
  font-size: 10px;
}

.template-tab.active {
  background: var(--brand-soft);
  border-color: #a5b4fc;
  box-shadow: 0 10px 24px rgba(79, 70, 229, 0.14);
}

.template-tab.active strong {
  color: var(--brand-strong);
}

.write-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 16px;
  align-items: start;
}

.editor-panel {
  padding: 20px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
}

.editor-head {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.editor-meta {
  color: var(--muted);
  font-size: 11px;
}

.editor-meta em {
  padding-left: 8px;
  color: var(--green);
  font-style: normal;
  font-weight: 700;
}

.editor-panel :deep(.el-textarea__inner) {
  padding: 16px;
  font-size: 14px;
  line-height: 2;
  border-radius: 14px;
  box-shadow: 0 0 0 1px var(--line) inset;
}

.editor-foot {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: space-between;
  margin-top: 12px;
}

.score-line {
  color: var(--muted);
  font-size: 11px;
}

.score-line strong {
  color: var(--brand);
  font-size: 17px;
}

.check-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.outline-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 12px;
}

.outline-item {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}

.outline-no {
  display: grid;
  flex: 0 0 20px;
  width: 20px;
  height: 20px;
  color: var(--brand);
  font-size: 10px;
  font-weight: 800;
  background: var(--brand-soft);
  border-radius: 6px;
  place-items: center;
}

.outline-item strong {
  font-size: 12px;
}

.outline-item p {
  margin: 3px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.65;
}

.check-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.check-item {
  display: flex;
  gap: 9px;
  align-items: flex-start;
  padding: 8px 10px;
  border-radius: 10px;
}

.check-item.ok {
  background: var(--tint-ok);
}

.check-item.warn {
  background: var(--tint-warn);
}

.check-mark {
  display: grid;
  flex: 0 0 16px;
  width: 16px;
  height: 16px;
  margin-top: 1px;
  color: #fff;
  font-size: 9px;
  font-weight: 800;
  border-radius: 5px;
  place-items: center;
}

.check-item.ok .check-mark {
  background: var(--green);
}

.check-item.warn .check-mark {
  background: var(--amber);
}

.check-item strong {
  font-size: 11px;
}

.check-item p {
  margin: 2px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.6;
  word-break: break-word;
}

.phrase-group {
  margin-top: 12px;
}

.phrase-label {
  margin-bottom: 6px;
  color: var(--muted);
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.1em;
}

.phrase-item {
  display: block;
  width: 100%;
  padding: 8px 10px;
  margin-bottom: 5px;
  color: var(--text-2);
  font-size: 11px;
  line-height: 1.6;
  text-align: left;
  background: var(--surface-soft);
  border: 1px solid var(--line);
  border-radius: 9px;
  cursor: pointer;
}

.phrase-item:hover {
  color: var(--brand-strong);
  background: var(--brand-soft);
  border-color: #c7d2fe;
}

@media (max-width: 1100px) {
  .write-layout {
    grid-template-columns: 1fr;
  }

  .template-tabs {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 620px) {
  /* 万能句卡片在窄屏铺满一行，避免长句被压成竖条 */
  .writing-list {
    grid-template-columns: 1fr;
    max-height: none;
  }

  .cat-tabs {
    width: 100%;
  }

  .write-toolbar {
    align-items: flex-start;
    flex-direction: column;
  }

  .editor-panel {
    padding: 16px;
  }
}
</style>
