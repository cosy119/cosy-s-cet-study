<script setup lang="ts">
import { computed } from 'vue'
import { useStudyStore } from '../stores/study'

const study = useStudyStore()

const activeModules = computed(() => [
  { path: '/study', icon: '词', title: '背词卡', desc: '翻面回忆，结果进入 FSRS 队列', meta: `${study.stats?.total ?? 0} 词可用` },
  { path: '/plan', icon: '划', title: '学习计划', desc: '按剩余词数自动算每日配额，进度滚动重算', meta: '30/60/90 天' },
  { path: '/wordbook', icon: '库', title: '词库浏览', desc: '五档分级筛选，含搭配、辨析、英美音标', meta: '13,696 词' },
  { path: '/phrases', icon: '搭', title: '短语与搭配', desc: '动词短语、介词短语、固定搭配、习语', meta: '23,337 条' },
  { path: '/sentences', icon: '句', title: '好句库', desc: '按 CEFR 与话题筛选，朗读整句', meta: '7,297 句' },
  { path: '/grammar', icon: '法', title: '语法句式', desc: '12 个专题：要点、正误对比、配套练习', meta: '12 专题' },
  { path: '/typing', icon: '打', title: '打字听写', desc: '看词打字、听音拼写、即时纠错', meta: '已上线' },
  { path: '/listening', icon: '听', title: '精听训练', desc: '逐句听写，逐词比对命中率', meta: '可调语速' },
  { path: '/reading', icon: '读', title: '阅读精读', desc: '任意英文按词库标注生词、点词入库', meta: '整库标注' },
  { path: '/translation', icon: '译', title: '翻译训练', desc: '中译英 / 英译中，逐词对照参考译文', meta: '双向' },
  { path: '/writing', icon: '写', title: '写作训练', desc: '三类模板 + 作文万能句 + 六项自查', meta: '150 条万能句' },
  { path: '/pronounce', icon: '音', title: '发音跟读', desc: '录音回放 + 识别评分，逐词比对', meta: '本地录音' },
  { path: '/exam', icon: '考', title: '模考中心', desc: '自动组卷、计时答题卡、交卷判分', meta: '3 种题型' },
  { path: '/papers', icon: '卷', title: '真题模拟', desc: '四级 / 六级完整模拟卷，含解析与范文', meta: '2 套卷' },
  { path: '/questions', icon: '题', title: '本地题库', desc: '自制示例题，客观题自动判分', meta: '5 道示例' },
  { path: '/review', icon: '错', title: '错词本', desc: '按错误次数排序，优先复习', meta: '已上线' },
  { path: '/stats', icon: '图', title: '学习统计', desc: '14 天趋势、结果分布、分类统计', meta: 'ECharts' },
  { path: '/settings', icon: '设', title: '设置与备份', desc: '数据来源、许可证、JSON 备份', meta: '双模式' },
])

const plannedModules = [
  { icon: '档', title: 'PDF / EPUB 导入', desc: '用 pdf.js 直接读本地文件，省掉复制粘贴这一步', tag: '可插拔' },
  { icon: '根', title: '词根词缀', desc: '按构词法串词，配合词库的 category 字段做聚类', tag: '规划中' },
  { icon: '音', title: '音素级评分', desc: '本地 Python 强制对齐服务，替代浏览器识别的粗评', tag: '本地增强' },
  { icon: '出', title: '导出 Anki / CSV', desc: '把错词本和学习记录导出到其他复习工具', tag: '规划中' },
  { icon: '批', title: '作文批改', desc: '接大模型评分；默认关闭，避免作文外发', tag: '需授权' },
]

const sources = [
  { name: 'CETVocabulary', type: '词库数据', license: 'CC BY-NC-SA 4.0', status: '已接入' },
  { name: 'KyleBing/english-vocabulary', type: '初中 / 高中 / 托福词表', license: 'BSD-3-Clause', status: '已接入' },
  { name: 'Word Atlas 词光', type: '雅思词库 + 搭配 + 辨析', license: 'CC BY 4.0', status: '已接入' },
  { name: 'ts-fsrs', type: '复习算法', license: 'MIT', status: '已接入' },
  { name: 'Apache ECharts', type: '图表组件', license: 'Apache-2.0', status: '已接入' },
  { name: 'Web Speech API', type: '朗读与识别', license: '浏览器内置', status: '已接入' },
  { name: 'MediaRecorder API', type: '录音回放', license: '浏览器内置', status: '已接入' },
  { name: 'CETPath', type: '本地优先架构', license: 'MIT', status: '参考' },
  { name: 'Qwerty Learner / TypeWords', type: '打字与错词交互', license: 'GPL-3.0', status: '只参考交互' },
  { name: 'OpenPronounce / pronounce-assess', type: '音素级评分', license: 'MIT', status: '待接入' },
  { name: 'mozilla/pdf.js', type: 'PDF 阅读', license: 'Apache-2.0', status: '待接入' },
]
</script>

<template>
  <div class="page">
    <section class="roadmap-hero">
      <div>
        <div class="eyebrow">PLATFORM MAP</div>
        <h2>从一个背词工具，扩成四六级综合学习台</h2>
        <p>
          词库 → 记忆 → 技能训练 → 模考 → 统计，这条链路已经跑通。
          每个 GitHub 项目按数据、算法、组件、服务、参考实现分层整合，不直接堆仓库。
        </p>
      </div>
      <div class="roadmap-stats">
        <div><strong>18</strong><span>已上线模块</span></div>
        <div><strong>5</strong><span>规划模块</span></div>
        <div><strong>11</strong><span>资源接入点</span></div>
      </div>
    </section>

    <section>
      <div class="section-head">
        <div>
          <h3 class="panel-title">已上线</h3>
          <p class="panel-sub">现在就能用的学习闭环。</p>
        </div>
      </div>
      <div class="module-grid">
        <router-link v-for="item in activeModules" :key="item.path" :to="item.path" class="module-card active">
          <span class="module-icon">{{ item.icon }}</span>
          <span class="module-body">
            <strong>{{ item.title }}</strong>
            <small>{{ item.desc }}</small>
            <em>{{ item.meta }}</em>
          </span>
          <span class="module-arrow">进入</span>
        </router-link>
      </div>
    </section>

    <section>
      <div class="section-head">
        <div>
          <h3 class="panel-title">后续规划</h3>
          <p class="panel-sub">按依赖顺序接入，不先做空壳页面。</p>
        </div>
      </div>
      <div class="module-grid">
        <article v-for="item in plannedModules" :key="item.title" class="module-card planned">
          <span class="module-icon">{{ item.icon }}</span>
          <span class="module-body">
            <strong>{{ item.title }}</strong>
            <small>{{ item.desc }}</small>
          </span>
          <span class="module-tag">{{ item.tag }}</span>
        </article>
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <div>
          <h3 class="panel-title">GitHub 资源接入清单</h3>
          <p class="panel-sub">许可证和接入方式一起记录，避免以后版权说不清。</p>
        </div>
      </div>
      <div class="source-table">
        <div class="source-row source-head">
          <span>项目</span>
          <span>用途</span>
          <span>许可</span>
          <span>状态</span>
        </div>
        <div v-for="source in sources" :key="source.name" class="source-row">
          <strong>{{ source.name }}</strong>
          <span>{{ source.type }}</span>
          <span>{{ source.license }}</span>
          <span class="source-status">{{ source.status }}</span>
        </div>
      </div>
      <p class="license-note">
        原则：MIT / Apache / BSD 可直接依赖并保留声明；GPL / AGPL 只参考交互和架构；
        CC BY-NC-SA 数据仅用于非商业版本；真题、答案、听力音频不内置。
      </p>
    </section>
  </div>
</template>

<style scoped>
.roadmap-hero {
  display: flex;
  gap: 24px;
  align-items: center;
  justify-content: space-between;
  padding: 28px;
  color: #fff;
  background:
    radial-gradient(circle at 90% 10%, rgba(6, 182, 212, 0.35), transparent 32%),
    linear-gradient(120deg, #0f172a, #312e81 60%, #155e75);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.roadmap-hero h2 {
  max-width: 680px;
  margin: 8px 0 0;
  font-size: clamp(24px, 3vw, 34px);
  letter-spacing: -0.04em;
  line-height: 1.2;
}

.roadmap-hero p {
  max-width: 720px;
  margin: 12px 0 0;
  color: #c7d2fe;
  font-size: 12px;
  line-height: 1.8;
}

.roadmap-stats {
  display: flex;
  flex: 0 0 auto;
  gap: 18px;
}

.roadmap-stats div {
  min-width: 82px;
  padding: 12px;
  text-align: center;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.13);
  border-radius: 12px;
}

.roadmap-stats strong {
  display: block;
  font-size: 24px;
  letter-spacing: -0.04em;
}

.roadmap-stats span {
  display: block;
  margin-top: 4px;
  color: #a5b4fc;
  font-size: 9px;
}

.section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 10px;
}

.module-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.module-card {
  display: flex;
  gap: 11px;
  align-items: flex-start;
  padding: 15px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 15px;
  box-shadow: var(--shadow-sm);
}

.module-card.active {
  transition: 160ms ease;
}

.module-card.active:hover {
  border-color: #c7d2fe;
  box-shadow: var(--shadow-md);
  transform: translateY(-2px);
}

.module-card.planned {
  background: var(--surface-soft);
}

.module-icon {
  display: grid;
  flex: 0 0 32px;
  width: 32px;
  height: 32px;
  color: var(--brand);
  font-size: 12px;
  font-weight: 800;
  background: var(--brand-soft);
  border-radius: 10px;
  place-items: center;
}

.module-card.planned .module-icon {
  color: #667085;
  background: #eef2f6;
}

.module-body {
  flex: 1;
  min-width: 0;
}

.module-body strong {
  display: block;
  font-size: 13px;
}

.module-body small {
  display: block;
  margin-top: 4px;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.6;
}

.module-body em {
  display: inline-block;
  margin-top: 8px;
  color: var(--brand);
  font-size: 9px;
  font-style: normal;
  font-weight: 700;
}

.module-arrow {
  color: var(--brand);
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
}

.module-tag {
  padding: 3px 7px;
  color: #667085;
  font-size: 9px;
  font-weight: 700;
  white-space: nowrap;
  background: #eef2f6;
  border-radius: 999px;
}

.source-table {
  overflow-x: auto;
  border: 1px solid var(--line);
  border-radius: 12px;
}

.source-row {
  display: grid;
  grid-template-columns: minmax(190px, 1.2fr) minmax(150px, 1fr) 140px 100px;
  gap: 12px;
  align-items: center;
  padding: 10px 13px;
  font-size: 11px;
  border-bottom: 1px solid var(--line);
}

.source-row:last-child {
  border-bottom: 0;
}

.source-head {
  color: var(--muted);
  font-size: 10px;
  font-weight: 800;
  background: var(--surface-soft);
}

.source-row strong {
  font-size: 11px;
}

.source-row span {
  color: var(--muted);
}

.source-status {
  color: var(--brand) !important;
  font-weight: 700;
}

.license-note {
  margin: 12px 0 0;
  color: var(--muted);
  font-size: 10px;
  line-height: 1.7;
}

@media (max-width: 1000px) {
  .module-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .roadmap-hero {
    align-items: flex-start;
    flex-direction: column;
  }
}

@media (max-width: 680px) {
  .module-grid {
    grid-template-columns: 1fr;
  }

  .roadmap-stats {
    flex-wrap: wrap;
  }

  .source-row {
    grid-template-columns: 1fr;
    gap: 4px;
  }
}
</style>
