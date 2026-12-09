<script setup lang="ts">
withDefaults(
  defineProps<{
    /** hero：顶部大块 + 4 张指标卡；grid：卡片网格；list：行列表 */
    variant?: 'hero' | 'grid' | 'list'
    /** grid / list 的行数 */
    rows?: number
    /** grid 的列数，窄屏自动降为 1 */
    cols?: number
  }>(),
  { variant: 'hero', rows: 4, cols: 2 },
)
</script>

<template>
  <div class="skeleton-page" aria-busy="true" aria-live="polite">
    <template v-if="variant === 'hero'">
      <div class="skeleton skeleton-hero"></div>
      <div class="skeleton-metrics">
        <div v-for="i in 4" :key="i" class="skeleton skeleton-metric"></div>
      </div>
      <div class="skeleton-split">
        <div class="skeleton skeleton-block"></div>
        <div class="skeleton skeleton-block"></div>
      </div>
    </template>

    <template v-else-if="variant === 'grid'">
      <div class="skeleton-grid" :style="{ '--cols': cols }">
        <div v-for="i in rows" :key="i" class="skeleton skeleton-card"></div>
      </div>
    </template>

    <template v-else>
      <div class="skeleton-list">
        <div v-for="i in rows" :key="i" class="skeleton skeleton-row"></div>
      </div>
    </template>

    <span class="skeleton-hint">正在载入数据…</span>
  </div>
</template>

<style scoped>
.skeleton-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.skeleton-hero {
  height: 178px;
  border-radius: var(--radius-lg);
}

.skeleton-metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 14px;
}

.skeleton-metric {
  height: 106px;
  border-radius: var(--radius-md);
}

.skeleton-split {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(260px, 0.9fr);
  gap: 16px;
}

.skeleton-block {
  height: 300px;
  border-radius: var(--radius-md);
}

.skeleton-grid {
  display: grid;
  grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr));
  gap: 12px;
}

.skeleton-card {
  height: 168px;
  border-radius: 15px;
}

.skeleton-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.skeleton-row {
  height: 62px;
  border-radius: 12px;
}

.skeleton-hint {
  color: var(--muted);
  font-size: 11px;
  text-align: center;
}

@media (max-width: 900px) {
  .skeleton-split {
    grid-template-columns: 1fr;
  }

  .skeleton-grid {
    grid-template-columns: 1fr;
  }
}
</style>
