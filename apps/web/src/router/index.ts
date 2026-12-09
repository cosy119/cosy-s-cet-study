import { createRouter, createWebHashHistory } from 'vue-router'
import Dashboard from '../views/Dashboard.vue'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      name: 'dashboard',
      component: Dashboard,
      meta: { title: '总览', subtitle: '今天的学习节奏、待复习量和近期趋势都在这里。', group: '学习' },
    },
    {
      path: '/modules',
      name: 'modules',
      component: () => import('../views/Modules.vue'),
      meta: { title: '学习路径', subtitle: '18 个模块怎么排优先级，以及每个 GitHub 资源接在哪一层。', group: '学习' },
    },
    {
      path: '/study',
      name: 'study',
      component: () => import('../views/Study.vue'),
      meta: { title: '背词卡', subtitle: '先回忆，再翻面；认识、模糊、不认识都会进入 FSRS 复习队列。', group: '学习' },
    },
    {
      path: '/plan',
      name: 'plan',
      component: () => import('../views/Plan.vue'),
      meta: { title: '学习计划', subtitle: '选目标档位和周期，按剩余词数自动算每日配额，随进度滚动重算。', group: '学习' },
    },
    {
      path: '/wordbook',
      name: 'wordbook',
      component: () => import('../views/Wordbook.vue'),
      meta: { title: '词库浏览', subtitle: '13,696 词，按基础 / 四级 / 六级 / 雅思 / 托福分级筛选，含搭配与辨析。', group: '学习' },
    },
    {
      path: '/phrases',
      name: 'phrases',
      component: () => import('../views/Phrases.vue'),
      meta: { title: '短语与搭配', subtitle: '动词短语、介词短语、固定搭配、过渡连接、习语，含必背精选。', group: '学习' },
    },
    {
      path: '/sentences',
      name: 'sentences',
      component: () => import('../views/Sentences.vue'),
      meta: { title: '好句库', subtitle: '按 CEFR 难度和话题筛选，朗读整句练语感。', group: '学习' },
    },
    {
      path: '/grammar',
      name: 'grammar',
      component: () => import('../views/Grammar.vue'),
      meta: { title: '语法句式', subtitle: '12 个专题：要点、正误对比、配套练习，覆盖写作与翻译高频语法点。', group: '学习' },
    },
    {
      path: '/typing',
      name: 'typing',
      component: () => import('../views/Typing.vue'),
      meta: { title: '打字听写', subtitle: '看词打字或听音拼写，拼错自动进入错词本。', group: '技能训练' },
    },
    {
      path: '/listening',
      name: 'listening',
      component: () => import('../views/Listening.vue'),
      meta: { title: '精听训练', subtitle: '逐句听写，逐词比对命中率，可调 0.6x / 0.8x / 1x 语速。', group: '技能训练' },
    },
    {
      path: '/reading',
      name: 'reading',
      component: () => import('../views/Reading.vue'),
      meta: { title: '阅读精读', subtitle: '粘贴任意英文，按词库标注 CET4 / CET6 / 超纲，点词入库。', group: '技能训练' },
    },
    {
      path: '/translation',
      name: 'translation',
      component: () => import('../views/Translation.vue'),
      meta: { title: '翻译训练', subtitle: '中译英练表达，英译中练理解，提交后逐词对照参考译文。', group: '技能训练' },
    },
    {
      path: '/writing',
      name: 'writing',
      component: () => import('../views/Writing.vue'),
      meta: { title: '写作训练', subtitle: '三类模板 + 作文万能句 + 实时自查：词数、段落、句长、衔接和拼写。', group: '技能训练' },
    },
    {
      path: '/pronounce',
      name: 'pronounce',
      component: () => import('../views/Pronounce.vue'),
      meta: { title: '发音跟读', subtitle: '听标准音、录自己的音、识别后逐词比对；不支持识别时走录音自评。', group: '技能训练' },
    },
    {
      path: '/exam',
      name: 'exam',
      component: () => import('../views/Exam.vue'),
      meta: { title: '模考中心', subtitle: '按级别从 13,696 词自动组卷，计时答题卡、交卷判分、错题自动入库。', group: '考试' },
    },
    {
      path: '/papers',
      name: 'papers',
      component: () => import('../views/Papers.vue'),
      meta: { title: '真题模拟', subtitle: '四级 / 六级各一套完整模拟卷：选词填空、仔细阅读、翻译、写作，含解析。', group: '考试' },
    },
    {
      path: '/questions',
      name: 'questions',
      component: () => import('../views/Questions.vue'),
      meta: { title: '本地题库', subtitle: '自制示例题，不内置任何版权真题。', group: '考试' },
    },
    {
      path: '/review',
      name: 'review',
      component: () => import('../views/Review.vue'),
      meta: { title: '错词本', subtitle: '按错误次数排序，优先处理最容易忘的词。', group: '考试' },
    },
    {
      path: '/stats',
      name: 'stats',
      component: () => import('../views/Stats.vue'),
      meta: { title: '学习统计', subtitle: '14 天趋势、结果分布和词库分类，帮你看清薄弱点。', group: '数据' },
    },
    {
      path: '/settings',
      name: 'settings',
      component: () => import('../views/Settings.vue'),
      meta: { title: '设置与备份', subtitle: '数据来源、许可证、备份导入导出。', group: '数据' },
    },
  ],
})
