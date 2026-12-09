import { createRouter, createWebHashHistory } from 'vue-router'
import Dashboard from '../views/Dashboard.vue'
import Study from '../views/Study.vue'
import Typing from '../views/Typing.vue'
import Wordbook from '../views/Wordbook.vue'
import Review from '../views/Review.vue'
import Stats from '../views/Stats.vue'
import Questions from '../views/Questions.vue'
import Settings from '../views/Settings.vue'
import Modules from '../views/Modules.vue'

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
      component: Modules,
      meta: { title: '学习路径', subtitle: '先跑通学习闭环，再逐步接入精听、阅读、发音和模考。', group: '学习' },
    },
    {
      path: '/study',
      name: 'study',
      component: Study,
      meta: { title: '背词卡', subtitle: '先回忆，再翻面；认识、模糊、不认识都会进入 FSRS 复习队列。', group: '学习' },
    },
    {
      path: '/typing',
      name: 'typing',
      component: Typing,
      meta: { title: '打字听写', subtitle: '看词打字或听音拼写，拼错自动进入错词本。', group: '训练' },
    },
    {
      path: '/wordbook',
      name: 'wordbook',
      component: Wordbook,
      meta: { title: '词库浏览', subtitle: '搜索 7599 词，按 CET4 / CET6 和掌握状态筛选。', group: '学习' },
    },
    {
      path: '/review',
      name: 'review',
      component: Review,
      meta: { title: '错词本', subtitle: '按错误次数排序，优先处理最容易忘的词。', group: '训练' },
    },
    {
      path: '/questions',
      name: 'questions',
      component: Questions,
      meta: { title: '本地题库', subtitle: '自制示例题，不内置任何版权真题。', group: '训练' },
    },
    {
      path: '/stats',
      name: 'stats',
      component: Stats,
      meta: { title: '学习统计', subtitle: '14 天趋势、结果分布和词库分类，帮你看清薄弱点。', group: '数据' },
    },
    {
      path: '/settings',
      name: 'settings',
      component: Settings,
      meta: { title: '设置与备份', subtitle: '数据来源、许可证、备份导入导出。', group: '数据' },
    },
  ],
})
