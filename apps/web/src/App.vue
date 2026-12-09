<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useStudyStore } from './stores/study'

const study = useStudyStore()
const route = useRoute()

const navGroups = [
  {
    label: '学习',
    items: [
      { path: '/', label: '总览', icon: '总' },
      { path: '/modules', label: '学习路径', icon: '路' },
      { path: '/study', label: '背词卡', icon: '词' },
      { path: '/plan', label: '学习计划', icon: '划' },
      { path: '/wordbook', label: '词库浏览', icon: '库' },
      { path: '/phrases', label: '短语与搭配', icon: '搭' },
      { path: '/sentences', label: '好句库', icon: '句' },
      { path: '/grammar', label: '语法句式', icon: '法' },
    ],
  },
  {
    label: '技能训练',
    items: [
      { path: '/typing', label: '打字听写', icon: '打' },
      { path: '/listening', label: '精听训练', icon: '听' },
      { path: '/reading', label: '阅读精读', icon: '读' },
      { path: '/translation', label: '翻译训练', icon: '译' },
      { path: '/writing', label: '写作训练', icon: '写' },
      { path: '/pronounce', label: '发音跟读', icon: '音' },
    ],
  },
  {
    label: '考试',
    items: [
      { path: '/exam', label: '模考中心', icon: '考' },
      { path: '/papers', label: '真题模拟', icon: '卷' },
      { path: '/questions', label: '本地题库', icon: '题' },
      { path: '/review', label: '错词本', icon: '错' },
    ],
  },
  {
    label: '数据',
    items: [
      { path: '/stats', label: '学习统计', icon: '图' },
      { path: '/settings', label: '设置与备份', icon: '设' },
    ],
  },
]

const title = computed(() => (route.meta.title as string) || '四六级学习台')
const subtitle = computed(() => (route.meta.subtitle as string) || '把词库、记忆、训练和统计放在同一个学习台里。')
const group = computed(() => (route.meta.group as string) || '学习台')
const modeText = computed(() => (study.mode === 'api' ? '本地 API + SQLite' : 'Pages 静态模式'))
const modeHint = computed(() =>
  study.mode === 'api' ? '数据写入本机 SQLite 文件' : '数据保存在当前浏览器 IndexedDB',
)

onMounted(() => study.init())
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <router-link to="/" class="brand">
        <span class="brand-mark">C</span>
        <span class="brand-copy">
          <strong>CET Study</strong>
          <small>四六级综合学习台</small>
        </span>
      </router-link>

      <nav class="nav-groups">
        <div v-for="groupItem in navGroups" :key="groupItem.label" class="nav-group">
          <div class="nav-label">{{ groupItem.label }}</div>
          <router-link
            v-for="item in groupItem.items"
            :key="item.path"
            :to="item.path"
            class="nav-item"
            :class="{ active: route.path === item.path }"
          >
            <span class="nav-icon">{{ item.icon }}</span>
            <span>{{ item.label }}</span>
          </router-link>
        </div>
      </nav>

      <div class="sidebar-footer">
        <div class="mode-card">
          <span class="mode-label">当前数据模式</span>
          <strong>{{ modeText }}</strong>
          <p>{{ modeHint }}</p>
        </div>
        <p class="side-note">词库来自开源数据；不内置版权真题、答案或听力音频。</p>
      </div>
    </aside>

    <div class="workspace">
      <header class="topbar">
        <div class="topbar-copy">
          <div class="breadcrumb">CET STUDY <span>/</span> {{ group }}</div>
          <h1>{{ title }}</h1>
          <p>{{ subtitle }}</p>
        </div>

        <div class="topbar-actions">
          <span class="status-pill"><i class="status-dot"></i>{{ modeText }}</span>
          <span class="status-pill">连续 {{ study.stats?.streakDays ?? 0 }} 天</span>
          <span class="status-pill">今日 {{ study.stats?.todayReviews ?? 0 }} 次</span>
          <router-link to="/settings" class="icon-button" title="设置与备份">设</router-link>
        </div>
      </header>

      <main class="content">
        <el-alert v-if="study.error" :title="study.error" type="error" show-icon class="error-alert" />
        <router-view />
      </main>
    </div>
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  min-height: 100vh;
}

.sidebar {
  position: sticky;
  top: 0;
  display: flex;
  flex: 0 0 252px;
  flex-direction: column;
  width: 252px;
  height: 100vh;
  padding: 22px 16px 18px;
  color: #dbe4f0;
  background:
    radial-gradient(circle at 0% 0%, rgba(79, 70, 229, 0.32), transparent 34%),
    linear-gradient(180deg, #0b1220 0%, #101a2f 100%);
  border-right: 1px solid rgba(255, 255, 255, 0.06);
}

.brand {
  display: flex;
  gap: 11px;
  align-items: center;
  padding: 4px 8px 22px;
}

.brand-mark {
  display: grid;
  width: 42px;
  height: 42px;
  color: #fff;
  font-size: 20px;
  font-weight: 900;
  letter-spacing: -0.08em;
  background: linear-gradient(135deg, #6366f1, #06b6d4);
  border-radius: 14px;
  box-shadow: 0 10px 24px rgba(79, 70, 229, 0.34);
  place-items: center;
}

.brand-copy strong {
  display: block;
  color: #fff;
  font-size: 15px;
  letter-spacing: -0.01em;
}

.brand-copy small {
  display: block;
  margin-top: 3px;
  color: #8ea0b8;
  font-size: 10px;
  letter-spacing: 0.04em;
}

.nav-groups {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
  scrollbar-width: none;
}

.nav-groups::-webkit-scrollbar {
  display: none;
}

.nav-group {
  margin-bottom: 18px;
}

.nav-label {
  padding: 0 12px 7px;
  color: #6f819a;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.16em;
}

.nav-item {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 9px 10px;
  margin-bottom: 3px;
  color: #b7c4d6;
  font-size: 13px;
  font-weight: 600;
  border: 1px solid transparent;
  border-radius: 11px;
  transition: 160ms ease;
}

.nav-item:hover {
  color: #fff;
  background: rgba(255, 255, 255, 0.06);
}

.nav-item.active {
  color: #fff;
  background: linear-gradient(90deg, rgba(99, 102, 241, 0.34), rgba(6, 182, 212, 0.13));
  border-color: rgba(129, 140, 248, 0.35);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
}

.nav-icon {
  display: grid;
  width: 24px;
  height: 24px;
  color: #a5b4fc;
  font-size: 10px;
  font-weight: 800;
  background: rgba(255, 255, 255, 0.07);
  border-radius: 8px;
  place-items: center;
}

.nav-item.active .nav-icon {
  color: #fff;
  background: rgba(99, 102, 241, 0.7);
}

.sidebar-footer {
  padding: 12px 6px 0;
}

.mode-card {
  padding: 13px;
  background: rgba(255, 255, 255, 0.055);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 13px;
}

.mode-label {
  display: block;
  color: #7f91aa;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
}

.mode-card strong {
  display: block;
  margin-top: 5px;
  color: #fff;
  font-size: 12px;
}

.mode-card p {
  margin: 5px 0 0;
  color: #8ea0b8;
  font-size: 10px;
  line-height: 1.6;
}

.side-note {
  padding: 10px 4px 0;
  margin: 0;
  color: #64748b;
  font-size: 9px;
  line-height: 1.6;
}

.workspace {
  flex: 1;
  min-width: 0;
}

.topbar {
  display: flex;
  gap: 20px;
  align-items: flex-start;
  justify-content: space-between;
  padding: 28px 32px 18px;
}

.breadcrumb {
  color: #98a2b3;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.14em;
}

.breadcrumb span {
  padding: 0 5px;
  color: #cbd5e1;
}

.topbar h1 {
  margin: 7px 0 0;
  font-size: clamp(24px, 3vw, 32px);
  letter-spacing: -0.035em;
  line-height: 1.12;
}

.topbar-copy p {
  margin: 7px 0 0;
  color: var(--muted);
  font-size: 12px;
}

.topbar-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: flex-end;
}

.status-pill {
  display: inline-flex;
  gap: 7px;
  align-items: center;
  padding: 8px 11px;
  color: var(--text-2);
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
  background: rgba(255, 255, 255, 0.82);
  border: 1px solid var(--line);
  border-radius: 999px;
  box-shadow: var(--shadow-sm);
}

.status-dot {
  width: 7px;
  height: 7px;
  background: var(--green);
  border-radius: 50%;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.13);
}

.icon-button {
  display: grid;
  width: 34px;
  height: 34px;
  color: var(--brand);
  font-size: 11px;
  font-weight: 800;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 11px;
  box-shadow: var(--shadow-sm);
  place-items: center;
}

.content {
  width: 100%;
  max-width: 1440px;
  padding: 0 32px 44px;
  margin: 0 auto;
}

.error-alert {
  margin-bottom: 16px;
}

@media (max-width: 1080px) {
  .sidebar {
    flex-basis: 220px;
    width: 220px;
  }

  .topbar {
    flex-direction: column;
  }

  .topbar-actions {
    justify-content: flex-start;
  }
}

@media (max-width: 760px) {
  .app-shell {
    display: block;
  }

  .sidebar {
    position: static;
    width: 100%;
    height: auto;
    padding: 16px;
    overflow: hidden;
  }

  .brand {
    padding-bottom: 14px;
  }

  .nav-groups {
    display: flex;
    width: 100%;
    max-width: 100%;
    gap: 14px;
    overflow-x: auto;
    overflow-y: hidden;
  }

  .nav-group {
    display: flex;
    flex: 0 0 auto;
    gap: 5px;
    align-items: center;
    margin: 0;
  }

  .nav-label,
  .sidebar-footer {
    display: none;
  }

  .nav-item {
    flex: 0 0 auto;
    margin: 0;
    white-space: nowrap;
  }

  .topbar {
    padding: 22px 18px 14px;
  }

  .content {
    padding: 0 18px 30px;
  }
}
</style>
