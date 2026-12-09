import { createRouter, createWebHashHistory } from 'vue-router'
import Dashboard from '../views/Dashboard.vue'
import Study from '../views/Study.vue'
import Review from '../views/Review.vue'
import Stats from '../views/Stats.vue'
import Questions from '../views/Questions.vue'
import Settings from '../views/Settings.vue'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'dashboard', component: Dashboard, meta: { title: '总览' } },
    { path: '/study', name: 'study', component: Study, meta: { title: '背词' } },
    { path: '/review', name: 'review', component: Review, meta: { title: '错词本' } },
    { path: '/stats', name: 'stats', component: Stats, meta: { title: '统计' } },
    { path: '/questions', name: 'questions', component: Questions, meta: { title: '本地题库' } },
    { path: '/settings', name: 'settings', component: Settings, meta: { title: '设置' } },
  ],
})
