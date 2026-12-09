<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useStudyStore } from './stores/study'

const study = useStudyStore()
const route = useRoute()
const title = computed(() => (route.meta.title as string) || '四六级学习台')
study.init()
</script>

<template>
  <el-container class="app-shell">
    <el-aside width="220px" class="aside">
      <div class="brand">
        <div class="brand-mark">CET</div>
        <div>
          <strong>四六级学习台</strong>
          <span class="subtitle">个人本地 · 双模式</span>
        </div>
      </div>

      <el-menu :default-active="route.path" router class="menu">
        <el-menu-item index="/">总览</el-menu-item>
        <el-menu-item index="/study">背词</el-menu-item>
        <el-menu-item index="/review">错词本</el-menu-item>
        <el-menu-item index="/stats">学习统计</el-menu-item>
        <el-menu-item index="/questions">本地题库</el-menu-item>
        <el-menu-item index="/settings">设置</el-menu-item>
      </el-menu>

      <div class="mode-chip">
        <el-tag :type="study.mode === 'api' ? 'success' : 'warning'" effect="dark">
          {{ study.mode === 'api' ? '本地 API + SQLite' : 'Pages 静态模式' }}
        </el-tag>
      </div>
    </el-aside>

    <el-container>
      <el-header class="header">
        <h2>{{ title }}</h2>
        <span class="hint">数据只保存在你的本机或当前浏览器</span>
      </el-header>
      <el-main class="main">
        <el-alert v-if="study.error" :title="study.error" type="error" show-icon class="mb" />
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<style>
:root {
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Microsoft YaHei', sans-serif;
  color: #1f2937;
  background: #f5f7fb;
}
* { box-sizing: border-box; }
body { margin: 0; }
.app-shell { min-height: 100vh; }
.aside {
  background: #101828;
  color: #fff;
  display: flex;
  flex-direction: column;
  padding: 18px 12px;
}
.brand { display: flex; align-items: center; gap: 10px; padding: 4px 8px 18px; }
.brand-mark {
  width: 42px; height: 42px; border-radius: 12px;
  display: grid; place-items: center;
  background: linear-gradient(135deg, #4f46e5, #06b6d4);
  font-weight: 800; font-size: 14px;
}
.brand strong { display: block; font-size: 15px; }
.subtitle { font-size: 11px; color: #98a2b3; }
.menu { flex: 1; border: none; background: transparent; }
.menu .el-menu-item { color: #cbd5e1; }
.menu .el-menu-item.is-active { color: #fff; background: rgba(79, 70, 229, 0.35); }
.mode-chip { padding: 10px 8px; }
.header {
  background: #fff;
  border-bottom: 1px solid #e5e7eb;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.header h2 { margin: 0; font-size: 18px; }
.hint { color: #6b7280; font-size: 12px; }
.main { padding: 24px; }
.mb { margin-bottom: 16px; }
.card-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; }
.stat-card { border-radius: 14px; }
.stat-value { font-size: 28px; font-weight: 800; color: #4f46e5; }
.stat-label { color: #6b7280; font-size: 13px; }
.page-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; }
.page-head h1 { margin: 0; font-size: 22px; }
.muted { color: #6b7280; font-size: 13px; }
</style>
